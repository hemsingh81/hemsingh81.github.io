---
title: Module 4 answers · Edge Delivery, Load Balancing & API Gateways (Q151–Q200)
track: Solution Architect Interview Encyclopedia
date: 2026-12-09
summary: Full architect answers to the Module 4 scenarios on Azure Front Door, Application Gateway, Azure Load Balancer, Traffic Manager and API Management. Each has the root cause, the production fix, the trade-offs and a harder follow-up question.
---

This page answers 50 interview cases about getting traffic to your apps in Azure. The edge and gateway decide what users reach, how fast, and what happens when something fails.

## Learning objectives

After reading this page, you'll be able to:

- Choose between Front Door, Application Gateway, Load Balancer and Traffic Manager
- Explain how health probes, caching, timeouts and DNS affect failover
- Lock down origins and admin paths so callers can't skip your protection
- Design API Management policies for limits, caching and safe releases

## In short

This page has the full answers to Module 4 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover:

- Azure Front Door: global routing, caching and Private Link origins (the origin is your backend server).
- Application Gateway as the regional layer 7 (HTTP level) tier.
- Azure Load Balancer and zone resilience (surviving the loss of one data-centre zone).
- Traffic Manager and DNS-based entry.
- API Management topology (how it is laid out) and policies.

**All 50 answers are here: Q151–Q200.** The titles are also listed in [Index Part 1](#sa-index-1/h-module-4-edge-delivery-load-balancing-api-gateways-q151-q200). The next module continues in [Module 5 answers](#sa-m05). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers) and [Module 3 answers](#sa-m03) (cloud networking and hybrid).

We checked product behaviour, settings and limits against Microsoft Learn in December 2026. The pages we used are listed under Sources. Anything we could not confirm is marked "check the current docs" or "shape only". All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening. The hidden limit or dependency. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the damage. Then the lasting fix. Then the guardrail (a check that stops it happening again). Exact Azure settings, and a short code sample where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose something else. |
| **Follow-up** | The interviewer's next, harder question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, in order. Spend 30 seconds on trade-offs. Interviewers notice when you ask for a bigger SKU (size or tier) before you name the real limit.

## Azure Front Door: global routing, caching and Private Link origins (Q151–Q161)

**Azure Front Door** is a global entry point that routes and caches web traffic close to users. An **origin** is the backend it sends requests to.

### Q151. Probe path hides a failing region during an on-sale

> **Scenario.** A global ticket-selling site runs Azure Front Door Premium over two regional App Service setups. During a ticket sale at 40,000 RPS, one region returns 30% 5xx errors. Yet Front Door keeps sending it half the traffic for four minutes. Which health check and load balancing settings explain this? What do you change?

> **The idea:** Front Door judges health only by its **probes**, never by real user traffic. A simple probe can return 200 while real requests are failing.

#### Architectural answer

**1. Root cause / core challenge**

Front Door never uses your real traffic to decide health. It only uses **health probes** (small test requests it sends on a schedule):

- A 200 OK means healthy.
- Anything else, or no valid response, means failure.

Your probe path may be a simple `/health`. It can still return 200 when the database connection pool is used up. Then Front Door cannot see the 30% 5xx errors on checkout.

Three settings then explain the four minutes:

- **Health evaluation.** Each edge location (a Front Door site near users) looks at the last *n* probes (**SampleSize**). It needs *x* of them to succeed (**SuccessfulSamplesRequired**).
  - With 4 and 3, an origin becomes unhealthy only after two failed probes.
  - So detection takes about two probe intervals.
  - The ARM (Azure Resource Manager) reference lists 240 seconds as the default for `probeIntervalInSeconds` when it isn't set (range 1–255).
  - Illustrative: at 120 seconds, two failures take about four minutes.
- **Latency sensitivity** (`additionalLatencyInMilliseconds`). This is how much slower than the fastest origin another origin may be and still get traffic. Both regions are within this limit, so both can be chosen.
- **Weights** (the share of traffic for each origin). Both weights are equal, so the split is 50/50.

How to prove it:

- The **Origin Health Percentage** metric stayed near 100% for the sick origin.
- At the same time, **Origin Request Count**, split by `HttpStatusGroup` and `Origin`, shows its 5xx errors.
- The **health probe log** records only *failed* probes. It is empty for that time.
- `az afd origin-group show` shows the probe path, interval and sample settings.

**2. Production architectural fix**

1. **Reduce the damage now.** First confirm that the healthy region can take all 40,000 RPS (requests per second). If not, you only move the outage (see [Q2](#sa-m01/h-q2-autoscale-flapping-during-a-ticket-on-sale)). Then run `az afd origin update --enabled-state Disabled` on the sick origin. Learn says a disabled origin gets no traffic and no probes.
2. **Make the probe tell the truth.** Add a special readiness path (a URL that says "I can serve users"), for example `/health/ready`. It returns 503 when the region cannot serve the important requests. Base this on two signals:
   - Important dependencies in the region. Check them in the background every few seconds, and answer from the saved result.
   - The app's own recent 5xx rate on checkout routes.

   Every edge location probes you, so the endpoint must be cheap. Use **HEAD** (a request with no response body). Learn recommends it to reduce probe load.
3. **Keep shared dependencies out of the probe.** Suppose a global payment provider fails. A deep check then marks *both* regions unhealthy. Learn says that when every origin is unhealthy, Front Door sends requests to all of them in turn. So you are back at 50/50. Instead, keep the app working with fewer features.
4. **Separate instance health from region health.** App Service health check removes bad *instances* (single servers), as in [Q9](#sa-m01/h-q9-health-check-evicting-healthy-instances). Give it a local liveness path (a URL that says "this process is alive"). Give Front Door the regional readiness path.
5. **Detect failures faster.** Use a shorter interval, so that two failures take well under a minute. Learn estimates that a 30 second interval means about two probes per minute from each edge location. A shorter interval means more probe traffic.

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

6. **Add a safety check outside Front Door.** Alert on **Percentage of 5XX** and on 5xx counts per origin. Add an automation runbook (a script that runs on an alert). It disables an origin when its 5xx rate stays above a limit for two minutes. This is a circuit breaker (an automatic cut-off) that the probe cannot give you. Before every ticket sale, create a failure in one region and time how long traffic takes to move away.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Deep readiness probe | Fails over when something really breaks | Health may switch back and forth, or both regions fail on a shared dependency. Needs saved results and delay before switching back |
| Short interval | Detects problems in tens of seconds | More probe traffic from every edge location |
| Wide latency band | Both regions share the load | Each region must be big enough to take 100% at peak |
| External breaker | Reacts to real 5xx errors | One more part to test and own |

#### Follow-up question and quick answer

> **Follow-up:** Why not just let Front Door retry the failed requests on the other region?
>

> **Quick answer:** Learn describes retry mainly for connection failures. It is best effort, and only for requests that are safe to retry, before headers are sent. A 503 is an answer, not a connection failure, so you cannot depend on retry. Also, retrying checkout POSTs that are not idempotent (safe to repeat) is dangerous. So health must come from the probe or from an outside circuit breaker.

> 🔗 **Go deeper:** [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors) · [Azure Front Door: the anycast edge](#az-load-balancing/h-azure-front-door-the-anycast-edge)

### Q152. Stale European prices after a successful purge

> **Scenario.** A media streaming service caches its catalogue API on Front Door. After a price change, viewers in Europe see old prices for 40 minutes, but US viewers see new ones. The purge (cache clear) reported success. Which cache key, query string and Cache-Control mistakes explain this, and what is the fix?

> **The idea:** A purge clears only the edge copies in Front Door. Old content can return from other caches, so check every place that stores the response.

#### Architectural answer

**1. Root cause / core challenge**

The purge (cache clear) did exactly what it says. It removed Front Door's edge copies for the domains and paths you named. Learn says purge ignores upper and lower case, and **ignores query strings**. So the `?currency=EUR` versions were removed too. The old prices came back from somewhere else. The likely causes, in order:

- **The edge filled up again from an out-of-date origin.** Latency routing sends European edges to the European origin. That origin may serve from its own app cache, or from a database read copy that is behind. Then the first miss (request not in cache) after the purge got the *old* prices. Front Door cached them again for the full TTL (time to live, how long a copy is kept). With `max-age=2400`, that is 40 minutes (illustrative).
- **The purge ran before the data changed.** A purge takes up to 10 minutes to reach all PoPs (points of presence, the edge sites). The pipeline may have purged before the European database had the new prices. Then the edges filled up with old data.
- **The purge did not cover everything.** A purge applies per endpoint and **per selected domain**. Suppose European apps call `api-eu.example.com` and only the main domain was purged. Then Europe never got the purge.
- **Caches you cannot purge.** A `max-age` meant for the edge also lets browsers and shared proxies keep copies.

How to prove it:

- The access log shows the first `MISS` after the purge time for each `Pop` and `OriginName`. Compare the price version in that response with the origin database.
- The activity log entry for the purge lists the domains and content paths it covered.
- `curl -I` from a European client shows `X-Cache` and the `Cache-Control` header that the origin sent.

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

1. **Reduce the damage now.** First clear or refresh the European app cache. Confirm that the origin returns new prices. Then purge `/catalogue/*` on *every* domain on the route.
2. **Put a version on the data, so you don't depend on purges.**
   - Call prices by catalogue version, for example `/catalogue/prices?pv=1842`.
   - Set the route to **Include Specified Query Strings** with `pv,currency`. Then extra parameters cannot create many separate cache entries.
   - A small `/catalogue/current` document with a short TTL points to the live version.
   - A price change then publishes a new URL. There is no purge and no timing problem, and each version is consistent with itself.
3. **Use different lifetimes for the edge and the browser.** For example, `Cache-Control: public, s-maxage=300, max-age=0` (illustrative). Front Door reads `s-maxage` before `max-age`. So the edge caches, and browsers check again each time. Front Door checks with the origin only using `Last-Modified` (not ETag). So make sure the origin always sends it.
4. **Put the pipeline steps in order.**
   - Write the prices.
   - Wait until the version endpoint of every regional origin reports the new version.
   - Purge all domains.
   - Wait for the purge to reach all edges.
   - Run test requests from Europe and the US that check the version in the response body.
5. **Guardrails.** Build the purge's domain list from the route's custom domains (`az afd route show`), not by hand. Alert when any PoP serves an old version for more than a set number of minutes.

**3. Key trade-offs**

- **Versioned URLs:** no need to purge, and everything switches at once. But clients must fetch the pointer first, and the pointer's TTL limits how old the data can be.
- **Short `s-maxage`:** old data lasts for less time, but the origin gets more load. Size the origin for the rush after a change.
- **Purge to keep data fresh:** simple. But it takes time, depends on choosing the right domains, and does not see origin caches.
- **`max-age=0` for browsers:** data stays fresh, but the edge gets more "has it changed?" requests.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the catalogue API to no-store and forget caching?
>

> **Quick answer:** Then every view goes to the origin, and you pay for origin capacity to serve traffic the edge could handle. Cache the large catalogue details that change slowly. Keep the fast-changing price fields behind a versioned pointer. A price endpoint with a short TTL is the middle choice.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Q3. CDNs and Cache-Control](#sd-interview-tier1/h-q3-what-does-a-cdn-do-and-how-do-cache-control-headers-decide-what-it-caches) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database)

### Q153. UTM tags and a consent cookie collapse the hit ratio

> **Scenario.** A news site's Front Door cache hit rate drops from 92% to 31% overnight. Origin CPU triples, but traffic did not rise. The only change was that marketing added UTM tracking tags and a consent cookie. What is the root cause? How do you restore the hit rate without showing anyone the wrong content?

> **The idea:** The **cache key** decides which requests share a copy. Tracking tags and cookies can split one page into many copies, or stop caching it.

#### Architectural answer

**1. Root cause / core challenge**

Two separate changes split the cache into many small pieces.

- **Query strings.** The article route uses **Use Query String**. So every different URL is a separate cache entry. Campaign links add `utm_source`, `utm_medium`, `utm_campaign` and `utm_content` in endless combinations. So most requests are first-time misses. Each PoP keeps its own cache, which makes this worse.
- **The consent cookie.** The consent code runs on the origin. When it sees the cookie, it changes the page (it adds tags). It also marks the response `Cache-Control: private` with a `Set-Cookie`. Learn says Front Door obeys `private`, `no-cache` and `no-store`, even if a rules engine rule tries to override them. So those responses become `PRIVATE_NOSTORE`.

The origin was right to do that. The cache key is what Front Door uses to decide if two requests can share one copy. Front Door documents only the path and query string as parts of this key, not cookies.

It also doesn't document using the `Vary` header. So it is not safe to cache a page that changes with a cookie.

How to prove it:

- In `FrontDoorAccessLog`, group by whether `RequestUri` contains `utm_`. Compare the cache status results and the number of different URIs per path. Look for many cache keys per article and a jump in `PRIVATE_NOSTORE`.
- The **Byte Hit Ratio** metric (share of bytes served from cache) falls at the time of the marketing release.
- `curl` the origin with and without the consent cookie. Compare the `Cache-Control` and `Set-Cookie` headers.

**2. Production architectural fix**

1. **Control what goes into the cache key.** On article routes, use **Include Specified Query Strings**. List only the parameters that change the content, for example `page,edition`.
   - An allow list (keep only these) still works when marketing invents a new tag.
   - A block list (**Ignore Specified Query Strings** with the `utm_*` names) breaks again.

   Marketing tracking still works, because analytics reads UTM values from the browser's URL.

   The risk is the other way round. A new parameter that really changes the content is ignored without any warning. Then someone gets page 1 instead of page 2. Protect against that with a contract test (step 5).
2. **Make the HTML for anonymous (not logged in) readers the same with or without consent.** Move the consent logic to the browser. The consent script reads the cookie and loads tags there. The origin must never send `Set-Cookie` or `private` on anonymous article responses. (Learn says Front Door removes `Set-Cookie` from cacheable responses anyway.)
3. **Enforce it at the edge with the rules engine.**
   - If the subscriber session cookie is **absent**, delete the `Cookie` request header. Then the origin cannot change the page by accident. Also apply the cache key setting.
   - If it is **present**, set caching to Disabled, so personal pages are never cached.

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

4. **Release it in steps.** Changing the key creates new cache entries, and the old ones expire over time. Release to one section first. Watch Byte Hit Ratio and origin CPU recover before you do more.
5. **Guardrails.**
   - A test requests the same article twice, with different UTM values and a consent cookie. The second response must show `X-Cache: TCP_HIT` with the same body.
   - A request with a subscriber cookie must never show a hit.
   - Alert when Byte Hit Ratio drops below a normal level (for example 80%, tuned from history).
   - New query parameters on cached routes need a short review.

**3. Key trade-offs**

- **Allow list or block list:** the allow list handles new tags well but can drop a real parameter. The block list is safer for content but you must keep updating it.
- **Consent in the browser:** the HTML stays cacheable. But tags load a little later, and the front-end team now owns the consent logic.
- **Deleting `Cookie` at the edge:** everyone gets the same content. But any origin feature that quietly used cookies will break. List those features first.
- **No cache for subscribers:** correct, but those users always reach the origin. Size the origin for that group.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't the origin just send `Vary: Cookie` and let Front Door keep one copy per consent state?
>

> **Quick answer:** Front Door doesn't document `Vary` or cookies as parts of the cache key, so I won't risk privacy on it. Some CDNs do obey `Vary: Cookie`. Even there, every different cookie text becomes its own copy, so the cache splits up again. Keep the page the same for everyone and make the differences in the browser.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Deep dive 7 · CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door)

### Q154. Private Link origin 502s with silent origin logs

> **Scenario.** A UK insurer puts its quote API behind Front Door Premium with a Private Link origin, so the origin has no public address. For a day after launch, every request returns 502 and the origin logs are empty. Explain how you investigate. What check in the release pipeline would have caught it?

> **The idea:** Silent origin logs mean the request never reached the app. So look at each step between the edge and the origin, including the private connection.

#### Architectural answer

**1. Root cause / core challenge**

The origin logs are empty. This tells you the request never reached the app's worker processes. The failure is on the path after the Front Door PoP.

That path goes to Front Door's regional managed network, then through its private endpoint (a private network connection) to App Service. Possible causes, in the order I would check them:

- **The private endpoint connection is still Pending.** Front Door creates the private endpoint in its own managed network. It leaves a request on the App Service for you to approve.
  - Learn says traffic cannot pass until you approve it.
  - The IaC (infrastructure as code) deployment still "succeeds". Creating the origin and approving the connection are separate actions, often owned by different teams.
  - Health probes use the same path, so **Origin Health Percentage** stays at 0.
- **TLS to the origin fails.** Front Door checks that the origin's certificate matches the **origin host name**, with a complete certificate chain. The host name may be a custom domain with no matching certificate on the app. Then the access log shows `CertificateNameCheckFailed` or `SSLHandshakeError`.
- **The origin host header is blank.** If the IaC leaves it out, Front Door sends on the client's host name (the public domain). App Service rejects a host name that is not added to the app. That is usually a 4xx error, and often the *next* failure after you fix the first one.
- **Setups that are not supported.** Deployment slots are not supported. Public and private origins cannot be in the same origin group. The Private Link region must be one that Front Door supports.
- **Rule out throttling (request limiting).** The limit of 7,200 RPS per profile per regional cluster returns 429, not 502.

**2. Production architectural fix**

1. **Read what the edge says first.** In `FrontDoorAccessLog`, group the 502s by `ErrorInfo`, `OriginName` and `OriginIP`.
   - Origin connection errors point to the private endpoint path.
   - `CertificateNameCheckFailed` or `SSLHandshakeError` point to TLS.
2. **Check the approval state.** Run `az network private-endpoint-connection list --name quote-api -g rg-quote --type Microsoft.Web/sites` and look for `Pending`. Approve it with `az network private-endpoint-connection approve --id …`. Then wait a few minutes for the connection to start.
3. **Check the origin settings.** `az afd origin show` shows the host name, the origin host header, the certificate check and the shared Private Link resource.
   - Set the origin host header **explicitly** to a host name that is added to the app and has a valid certificate.
   - Keep the certificate subject name check on. Learn advises you not to turn it off.
4. **Confirm with probes.** The health probe log records the result of each failed probe. Origin Health Percentage should then go up.
5. **Pipeline checks that would have caught it:**
   - **Settings check:** the origin host header is not empty, the certificate check is on, the Private Link location is supported, and origin groups are not mixed.
   - **Approval in code:** if one team owns both sides, the pipeline approves the connection. It finds it by the request message the pipeline set. If not, it is a manual step with a named owner.
   - **Real traffic check:** wait for `Approved`, then call the API *through Front Door*. Only then change DNS. So the old path keeps serving until the check passes.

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

6. **Alerts, because this problem lasted a whole day.** Alert on Percentage of 5XX. Also alert when Origin Health Percentage is below 100 for any private origin.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Private Link origin | No public endpoint at all | Premium tier, an approval step, limits per regional cluster |
| Pipeline does the approval | No forgotten step | The pipeline identity needs rights on the app. Give it only what it needs |
| Manual approval | A different person approves | Slower releases. Needs an owner and a time limit |
| Traffic check before DNS | Catches every failure above | Adds a few minutes to each release |

#### Follow-up question and quick answer

> **Follow-up:** The quote API must handle 15,000 RPS for renewals at month end. Does Private Link change your design?
>

> **Quick answer:** Yes. Learn limits Private Link traffic to 7,200 RPS per profile per regional cluster. It recommends several origins in the same origin group, each with a different Private Link region. That spreads the load across clusters and also protects against losing a region. Each extra endpoint needs its own approval, so the check above must test all of them.

> 🔗 **Go deeper:** [Front Door Premium with a WAF policy and a Private Link origin (Bicep)](#az-load-balancing/h-front-door-premium-with-a-waf-policy-and-a-private-link-origin-bicep) · [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round)

### Q155. Locking an App Service origin to one Front Door profile

> **Scenario.** A B2B software company finds attackers skipping Front Door and its WAF. They call the App Service origin's default host name directly at 3,000 RPS. How do you allow only your own Front Door profile to reach it? Why is allowing the Front Door service tag alone not enough?

> **The idea:** A service tag allows traffic from Front Door in general, including other people's profiles. The origin must also check that it came from **your** profile.

#### Architectural answer

**1. Root cause / core challenge**

An App Service app has a public entry point by default. So anyone can reach the default host name. The WAF (web application firewall), rate limits and bot rules are all at Front Door. A direct call skips all of them.

A common partial fix is an access restriction that allows the **AzureFrontDoor.Backend** service tag (a named list of Azure IP addresses). This tag covers the IP addresses that *every* customer's Front Door uses. Learn says clearly that IP filtering alone is not enough, because other Azure customers use the same addresses.

An attacker can create their own Front Door Standard profile with no WAF. They point it at your default host name and arrive from allowed IPs. This is the same "shared tag" problem as [Q114](#sa-m03/h-q114-exfiltration-through-the-storage-service-tag).

How to prove it:

- App Service HTTP logs show requests to the default host name with no matching entry in the Front Door access log (match them on `X-Azure-Ref`).
- Request counts at the app are much higher than Front Door's origin request count.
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

1. **Block the direct path now.** Add one rule that needs **both** conditions: the `AzureFrontDoor.Backend` service tag **and** an `X-Azure-FDID` header equal to your profile's Front Door ID. Deny anything that does not match.
   - A direct attacker can fake the header but fails the IP check.
   - Another Front Door profile passes the IP check, but Front Door adds *its own* ID. `X-Azure-FDID` is a reserved header that rules engines cannot change.
   - Each header filter takes up to eight values. So you can also allow a second profile for blue-green releases.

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

2. **Don't forget the SCM site** (the Kudu admin site of the app). It has its own separate rule list. Front Door rules do not belong there. Allow only build agents, or deploy through a private endpoint (see [Q7](#sa-m01/h-q7-exposed-kudu-site-and-basic-auth-publishing)).
3. **The lasting fix on Premium: a Private Link origin.**
   - Learn says App Service turns off public access automatically when a private endpoint exists, *if* `publicNetworkAccess` is not set. Set it to `Disabled` yourself, so a later template cannot open it again.
   - Access restrictions do not apply to private endpoint traffic. So this replaces the header rule and does not add to it.
   - Plan for the approval step and the RPS limit per cluster from [Q154](#sa-m04/h-q154-private-link-origin-502s-with-silent-origin-logs).
4. **Add a second layer of protection.** Add app middleware that rejects a missing or wrong `X-Azure-FDID`, in case the platform rules change by mistake. The ID is not a secret. Anyone who sees your traffic can read it, which is why you also check the IP.
5. **Guardrails.**
   - A test from outside calls the default host name and must get 403.
   - A custom Azure Policy (start in audit mode) flags apps behind Front Door with no Deny default action or no FDID rule.
   - Alert on sudden rises in denied requests in the IPSecurity audit logs.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Service tag only | One rule | Anyone can get round it with another Front Door profile |
| Tag plus FDID header | Stops the bypass. Works on Standard | Rules can change over time. The 3,000 RPS still reaches App Service front ends and gets 403 |
| Private Link origin | No public entry point at all | Premium tier, approvals, RPS limit per cluster |
| Header check in the app | Still works if the platform is set up wrongly | Code in every service. Useless if someone leaves out the middleware |

#### Follow-up question and quick answer

> **Follow-up:** The origin is Application Gateway, not App Service. What changes?
>

> **Quick answer:** Use an NSG (network security group, a firewall rule list) on the gateway subnet. Allow ports 80 and 443 only from `AzureFrontDoor.Backend` and deny the `Internet` tag. Add a WAF custom rule on the gateway that blocks requests with the wrong `X-Azure-FDID`. On Premium, a Private Link origin to the gateway removes the public listener completely.

> 🔗 **Go deeper:** [Q48. Edge design and stopping Front Door bypass](#az-interview-tier3/h-q48-design-the-edge-for-aethercorp-s-customer-portal-azure-front-door-application-gateway-and-aks-where-does-the-waf-go-and-how-do-you-stop-people-bypassing-front-door) · [Chaining Front Door and Application Gateway](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste)

### Q156. Migrating classic Front Door and CDN before retirement

> **Scenario.** A shop group still runs Azure Front Door (classic) with 140 custom domains, plus a classic CDN profile. Leaders want to wait until the 2027 retirement deadlines. What is your migration plan, and which risks do you remove first? What can break with managed certificates and the DNS switch?

> **The idea:** Retirement is a series of dates, not one. Find what has already stopped working, and move the riskiest parts first.

#### Architectural answer

**1. Root cause / core challenge**

"Wait for the deadline" treats retirement as one date. It is really a series of dates, and several have already passed:

- **Front Door (classic) retires on 31 March 2027. CDN Standard from Microsoft (classic) retires on 30 September 2027.** After that there is no management, no API access and no support.
- You could not create new classic Front Door resources after 1 April 2025. Since 15 August 2025, neither classic product accepts new domains or supports managed certificates (certificates that Azure creates and renews for you). **Domain 141 cannot be added today**, so the business is already blocked.
- Classic managed certificates stopped renewing on 15 August 2025. Learn says they stayed valid only until 14 April 2026.
- Classic reads BYOC (bring your own certificate) certificates from Key Vault through a **service principal** (an app identity). That access method retires on 30 September 2027. Classic cannot use managed identities.

The hidden limit is the migration tool itself:

- Once **Prepare** starts, the classic profile is read-only.
- Once you **commit**, you cannot go back.
- 140 domains are more than Standard's limit of 100 custom domains. So the tool moves the profile to **Premium** (500 domains).

To prove the risk, make a list of hosts and certificate sources with Resource Graph (a query tool for your Azure resources). Check Key Vault expiry dates. Run the tool's **Validate** step on each profile. It changes nothing.

**2. Production architectural fix**

1. In week 1, **list everything and sort by certificate risk**:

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

2. **Fix certificates before anything else.** The migration steps *Enable managed identity* and *Grant managed identity to Key Vault* replace the service principal. Some domains move to Front Door managed certificates. Learn warns that already-expired ones go to **Pending revalidation** (waiting for you to prove ownership again). Each one then needs a new `_dnsauth` TXT token. So plan for up to 140 DNS changes with the DNS team.
3. **Decide the target setup.**
   - A classic WAF policy with managed rules forces Premium anyway.
   - Without managed rules or Private Link, two Standard profiles of up to 100 domains each also work.
   - Check the **composite route limit** of 5,000 (domains × paths per route). Also check that domains sharing a backend pool have the same session affinity (sticky session) setting. Validation fails on either problem.
4. **Try one first, then move in groups.** Run Validate, then Prepare while other changes are frozen. Review the read-only copy, and **Abort** if anything is wrong. Then run Migrate. Learn says this changes the control plane (management settings) only. The data plane (traffic handling) is unchanged. So traffic moves to the new profile when it finishes. Billing for the new tier also starts then.
5. **Switch DNS one domain at a time.** The classic endpoint keeps forwarding traffic. So you can point each CNAME to the new `<name>-<hash>.z01.azurefd.net` endpoint at your own speed. Lower the TTLs first. Classic endpoints are supported only until **31 March 2028**. Don't wait: automatic renewal of managed certificates expects the domain to resolve to the Front Door endpoint. Apex domains (root domains like `example.com`) need alias records or CNAME flattening.
6. **Rebuild your operations setup.**
   - IaC moves from the `Microsoft.Network` namespace to `Microsoft.Cdn`.
   - Logs and metrics are not migrated. So create the diagnostic settings again, including health probe logs.
   - Azure Policy for WAF is not available on Standard or Premium. Replace that guardrail with pipeline checks.
7. **Migrate CDN classic in the second group**, not "after Front Door". It has its own tool with no downtime, and a September 2027 date.
8. **Guardrail:** from day one, on every profile, alert on the Resource Health event `CertificateExpiresSoon`. It fires 30 days before expiry.

**3. Key trade-offs**

| Decision | Gain | Cost or risk |
|---|---|---|
| Migrate now in groups | New domains can be added. DNS work is spread over months | A change freeze for each group. Premium's base fee starts at commit |
| One Premium profile | One WAF and one place to look | You pay per request at the Premium price. A mistake affects more |
| Split into Standard profiles | Cheaper per request. A mistake affects less | No managed WAF rules or Private Link. More profiles to run |

Run Learn's cost estimate first, using classic's Request Count and Billable Response Size metrics. Classic did not charge per request. The new tiers do.

#### Follow-up question and quick answer

> **Follow-up:** Can't we just move everything to BYOC on classic and wait?
>

> **Quick answer:** That keeps today's domains working. But you still cannot add domains, and service principal access to Key Vault ends in September 2027. Waiting turns a planned migration that you can cancel into an emergency with no way back.

> 🔗 **Go deeper:** [Front Door Standard vs Premium](#az-load-balancing/h-front-door-standard-vs-premium) · [Hard boundaries, quotas and limits](#az-load-balancing/h-hard-boundaries-quotas-and-limits) · [Front Door Premium with a WAF policy (Bicep)](#az-load-balancing/h-front-door-premium-with-a-waf-policy-and-a-private-link-origin-bicep)

### Q157. Apex certificate fails after a DNS provider move

> **Scenario.** A travel booking site's root domain suddenly shows certificate errors on Front Door, but www works. Six weeks earlier, the DNS team moved the zone to a new provider. What broke in domain checks and certificate renewal? How do you stop it happening again across 60 domains?

> **The idea:** A root domain can't use a normal CNAME, so certificate checks can work differently. A DNS move can silently break the next renewal.

#### Architectural answer

**1. Root cause / core challenge**

An apex (root) domain cannot have a CNAME (a DNS alias record). So the old zone pointed it at Front Door with an alias record (Azure DNS) or the provider's CNAME flattening (which gives the same effect). This matters for renewal:

- Front Door starts renewing managed certificates **45 days before expiry**. Before it replaces one, it checks that the domain's CNAME still points to the Front Door endpoint.
- Learn's apex page says apex domains have no such CNAME. So **automatic renewal fails until you prove domain ownership again**. The domain stays in **Pending revalidation** until someone creates a new token and publishes a new `_dnsauth` TXT record.
- **www kept working** because its CNAME points straight to the endpoint. It was renewed by HTTP file token validation, with no human action.

Six weeks is about 42 days, very close to the 45-day renewal window. Renewal became due just as the zone moved. The `_dnsauth` record was either not copied, or copied with an old value. (Learn says you may delete it after the first validation.) Nobody watched the status, and the certificate expired.

A provider move often brings two other changes:

- **A CAA record** (says which companies may issue certificates) that does not allow `digicert.com`. Then issuing fails with **Rejected**.
- **An apex A record** fixed to a Front Door IP address. Learn clearly warns against this, because the IP can change.

How to prove it:

- The domain's validation state is `PendingRevalidation` and the certificate has expired. Resource Health shows `CertificateExpired`.
- `dig TXT _dnsauth.example.com` at the new provider returns nothing, or the old token.
- `dig CAA example.com` and `dig A example.com` show what the new zone really returns.

**2. Production architectural fix**

1. **Restore the service now.**
   - Select **Pending revalidation**, then **Regenerate**. Publish the new TXT value with a 1-hour TTL. Wait for the old record's TTL to end, or validation keeps failing.
   - Issuing the certificate can take minutes to an hour.
   - If that is too slow, attach a **BYOC** certificate from Key Vault that covers the apex. Front Door approves ownership when the certificate's CN or SAN (the names inside it) matches the domain.
2. **Fix the apex record.** Use the provider's alias, ANAME or flattening record that points to the endpoint host name. Never use an IP. Learn recommends Azure DNS for apex domains.
3. **Choose a certificate rule for each domain type**, across all 60 domains:
   - **Subdomains with direct CNAMEs:** Front Door managed certificates. They renew themselves.
   - **Apex and wildcard domains:** BYOC from Key Vault with an issuer that renews automatically. Set the secret version to **Latest**. Front Door then picks up new versions, but Learn says it can take up to 72 hours. Wildcard domains get no automatic renewal of managed certificates at all.
   - For apex domains, another choice is a revalidation task every three months. That depends on a person, so BYOC is better.
4. **Keep DNS as code, not clicks in a console.** Keep every zone in IaC. Include the apex alias, the CAA record (`0 issue digicert.com`, plus your BYOC certificate authority) and any current `_dnsauth` records. Then any provider move is a change that someone reviews.
5. **Add guardrails:**
   - Send Resource Health certificate alerts (`CertificateExpiresSoon` 30 days before, and `CertificateExpired`) and Azure Advisor recommendations to the on-call person.
   - Run a separate outside check of TLS expiry for each host name.
   - Run a daily check for any domain that is not Approved:

```bash
# Shape only — check property names against the current az afd output
for p in $(az afd profile list -g rg-edge --query "[].name" -o tsv); do
  az afd custom-domain list -g rg-edge --profile-name "$p" \
    --query "[?domainValidationState!='Approved'].{host:hostName,state:domainValidationState}" -o tsv
done
# For each hit: az afd custom-domain regenerate-validation-token, then publish the TXT
```

6. **Checklist for DNS moves:** copy the validation and CAA records. Keep the old provider live until the TTLs pass. Revalidate every apex domain in the same change.

**3. Key trade-offs**

| Option for apex domains | Gain | Cost |
|---|---|---|
| Managed certificate plus a revalidation task | Free. Issued by DigiCert | A task a person must repeat, and the exact failure seen here |
| BYOC from Key Vault | Renewal that you control and can predict | Certificate authority cost. Key Vault access and managed identity to maintain |
| Redirect the apex to www | Simpler content routing | The apex still needs a valid certificate to send the redirect |
| Azure DNS alias records | Built-in apex support for Front Door | The zone moves to Azure DNS, which other teams may not like |

#### Follow-up question and quick answer

> **Follow-up:** Why didn't the 45-day window warn anyone?
>

> **Quick answer:** It did warn. The domain stayed in Pending revalidation for weeks, and Resource Health raised `CertificateExpiresSoon` 30 days before expiry. But nothing sent those signals to a person. A renewal process only works if its failure pages someone. So alert on any validation state other than Approved, not only on expiry.

> 🔗 **Go deeper:** [TLS from end to end](#az-load-balancing/h-tls-from-end-to-end) · [Making sure a certificate never expires again](#k8s-interview-tier2/h-q25-how-does-cert-manager-work-and-how-do-you-make-sure-a-certificate-never-expires-in-production-again) · [Azure Front Door (Standard or Premium)](#sd-networking/h-azure-front-door-standard-or-premium)

### Q158. Patch downloads starve a latency-sensitive login API

> **Scenario.** A game company serves 2 TB a day of game updates and a speed-sensitive login API from one Front Door profile. On update days, login p95 jumps from 120 ms to 900 ms and the edge bill doubles. How do you separate the two workloads' origins, caching, rules and WAF?

> **The idea:** Two very different workloads are sharing one path. Separate them, so large downloads can't slow or raise the cost of sign-ins.

#### Architectural answer

**1. Root cause / core challenge**

Two very different workloads share everything: the profile, the routes, the WAF policy and usually the origin. 2 TB a day is only about 185 Mbps on average (2 × 10¹² × 8 ÷ 86,400).

But patch day is a sudden peak on a **cold cache** (empty cache). Every new file is a miss at every PoP.

For large files, Front Door uses **object chunking** (it fetches the file in pieces). It gets 8 MB pieces from the origin and fetches one piece ahead. Hundreds of PoPs asking for many pieces hit the origin at the same time.

Suppose patches come from the same App Service or cluster as login. Then login waits in line behind them, and that is the 900 ms.

Things that often make it worse:

- A download token for each user in the query string, while the route uses **Use Query String**. Then every user gets their own cache key.
- No `Cache-Control` header. Then Front Door picks a random time of 1–3 days.
- An origin that handles `Range` requests wrongly. It must return 206 with a correct `Content-Range`. If not, chunking stops working.

The profile limits are shared too. Learn's limits list a bandwidth limit and a requests-per-second limit for each profile. Check the current page.

**The bill.** Data sent from the edge to users is charged by size, so part of the doubling is fair. The part you can avoid:

- On **Premium**, every request is billed at Premium's higher price. That includes each range request from download tools.
- Premium WAF checks run on static files that do not need them.

Data moved from an Azure origin to the edge is free. Cache misses cost you origin capacity, not Front Door charges.

How to prove it: split the access log by route, and compare it with origin CPU.

```kusto
// Shape only — column names vary between AzureDiagnostics and resource-specific tables
AzureDiagnostics
| where Category == "FrontDoorAccessLog" and TimeGenerated > ago(2d)
| summarize p95 = percentile(todouble(timeTaken_s), 95),
            missRatio = countif(cacheStatus_s in ("MISS","PARTIAL_HIT")) * 1.0 / count(),
            reqs = count()
          by routeName_s, originName_s, bin(TimeGenerated, 5m)
```

If login p95 rises at the same time as patch route misses on the same `originName_s`, the two are competing for the origin.

**2. Production architectural fix**

1. **Stop the damage.**
   - On the patch route, change to **Ignore Query String**, or **Include Specified** with only the version parameter.
   - Add a rules engine cache setting for `/patch/*`.
   - Turn off compression for binary files.
2. **Use separate host names.** Serve patches from `dl.` and login from `auth.` or `api.`. A WAF is attached per domain through a security policy. Also, cookies are no longer sent with downloads.
3. **Use separate profiles:**
   - **Downloads profile: Standard.** Only custom WAF rules (rate limit, and country filter if needed). Caching on. The origin is a Storage account.
   - **Login profile: Premium.** Managed DRS (Default Rule Set) rules, bot protection and a rate limit on the token endpoints. Turn **caching off** on the route.
   - Separate profiles mean separate limits, separate damage from mistakes and separate bills. A second base fee is small compared with terabytes of data transfer.
4. **Use separate origins.**
   - Publish patches to paths that include the version and never change, for example `/patch/1.42.0/...`, with `Cache-Control: public, max-age=31536000, immutable`. Blob Storage supports range requests itself.
   - Learn notes that different `Last-Modified` values on different copies can break large file checks. With URLs that never change, no checks are needed.
   - Login gets its own origin group, health probe and capacity plan. It shares nothing with patch serving.
5. **Release process.** Upload the files before you announce the patch. Then release by region or user group, so the misses do not all come at once.
6. **Guardrails:**
   - An alert on the login route's p95 from the access log, based on your SLO (service level target).
   - Byte hit ratio on the download profile.
   - A cost budget for each profile.
   - A pipeline check that rejects caching on routes under `/auth`.

**3. Key trade-offs**

- **Two profiles:** they are kept apart and costs are clear. But you pay two base fees and keep two sets of IaC.
- **Standard for downloads:** cheaper requests, but no managed WAF rules. That is fine for public files that never change.
- **URLs that never change:** perfect caching. But the game launcher must learn new URLs for each release, and old versions need clean-up.
- **Release in steps:** smoother load on the origin, but some players wait longer for the patch.
- If you must check that a user may download, keep the token **out of the cache key**. Check it before you give out the URL.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you keep one profile and just give login its own origin group?
>

> **Quick answer:** That fixes the fight for the origin, which is most of the delay. But login would still share the profile's limits, WAF policy, price tier and risk from changes with a 2 TB a day download service. A separate profile costs one base fee and removes every link between them, so I would pay it.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door) · [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score)

### Q159. Slow mobile uploads time out at the edge

> **Scenario.** A delivery company's proof-of-delivery photo upload sits behind Front Door. Photos over 20 MB from drivers on slow mobile networks fail with 504 errors at the edge. The origin logs show no errors. Which timeouts and limits apply? Do you change them or redesign the upload?

> **The idea:** A slow upload uses up the time allowed for one request. Change the limit, or better, let the client upload straight to storage.

#### Architectural answer

**1. Root cause / core challenge**

A slow upload uses up all of Front Door's time limit for one request before the app can answer.

- **Origin response timeout** (how long Front Door waits for the origin). Learn's limits page gives a default of 60 seconds on Standard and Premium (30 s on classic). You can set it from 16 to 240 s. Learn's troubleshooting article lists one cause of a 504 with `ErrorInfo: OriginTimeout`: the origin takes longer than the timeout "to receive the request" from Front Door.
- **Illustrative maths.** A 20 MB photo on a 0.5 Mbps upload link:
  - 20 × 8 ÷ 0.5 = 320 s.
  - This is more than even the 240 s maximum.
  - At 1 Mbps it takes 160 s. That is under 240 but far over 60.
- **Clean origin logs:** the request is cancelled in the middle of the body. So the app code never finishes and never logs an error.

Other limits on the path:

- **Client idle keep-alive** of 90 s (you cannot change it). Phones in tunnels stop sending.
- **App Service front end request timeout**, about 230 s according to Learn's troubleshooting guide.
- **Kestrel's `MinRequestBodyDataRate`** (Kestrel is the ASP.NET web server): 240 bytes/s after a 5 s grace period. It can cut off a stuck phone too.
- **Not the cause:** the 2 GB upload limit, or the WAF's 128 KB limit for checking the request body.

How to prove it:

- In the access log, failed uploads show `ErrorInfo = OriginTimeout`.
- `HttpStatusCode` is **0**, which Learn defines as an origin timeout. The client saw 504.
- `RequestBytes` is large, and `TimeTaken` is at your timeout value.
- Match the entries using `X-Azure-Ref`.

**2. Production architectural fix**

1. **Short-term fix.** Raise the origin response timeout to 240 s. It applies to the **whole profile**, so every slow origin now takes four minutes to fail. Also make photos smaller on the phone.
2. **Redesign with the Valet Key pattern** (give the client a limited key so it uploads straight to storage).
   - The API, still behind Front Door, returns a **user delegation SAS** (a short-lived signed link). It allows only create and write on one blob (file).
   - The API signs it with its managed identity.
   - Learn limits the delegation key to 7 days. Give the SAS a short life and let the app ask for another.
3. **Upload in pieces.** The app sends blocks with **Put Block**, for example 1 MiB each, about 17 s per block at 0.5 Mbps. Then it joins them with **Put Block List**. After a dropped connection, it sends only the missing blocks again. Blocks never joined are deleted after a week, so unfinished uploads are cleaned up for you.
4. **Do the follow-up work later, in the background.** An Event Grid `BlobCreated` event starts a function. The function checks size and type, scans for malware and attaches the photo to the delivery record. On the phone, a local queue retries when the driver has no signal.
5. **Secure the storage:** turn off shared key access, give no list permission, and add a lifecycle rule to remove old photos.
6. **Guardrails:** alert on `OriginTimeout` for each route. Collect upload time and retry counts from the app. In the pipeline, test a 25 MB upload over a slow link.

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
| Only raise the timeout | One setting, no app change | Still fails below about 0.7 Mbps. Every origin on the profile fails slowly |
| Upload direct to Blob with SAS | Can resume. No proxy timeouts. Less app compute | Storage has a public endpoint. No WAF on uploads. Client code to write |
| Upload in pieces through the API | Everything stays behind Front Door | You must build the resume feature. Each piece still goes through the proxy |
| Make photos smaller on the phone | The biggest single gain | You need agreed quality rules for proof photos |

#### Follow-up question and quick answer

> **Follow-up:** Security says the storage account must not be reachable from the internet. Now what?
>

> **Quick answer:** Keep uploads behind Front Door but make each request small. Send pieces to the API, each well within the timeout, and let the API write the blocks to a private storage account. You can still resume, and you keep the WAF. The cost is app compute and code that you own.

> 🔗 **Go deeper:** [Large file uploads directly to Blob with SAS](#sd-interview-tier2/h-q37-how-do-you-design-large-file-uploads-why-upload-directly-to-blob-storage-with-sas) · [Pattern: Valet Key](#dp-claim-check-async/h-pattern-valet-key) · [A resumable block upload in C#](#sd-data-pipelines/h-a-resumable-block-upload-in-c)

### Q160. Redirect loops to the azurewebsites.net hostname

> **Scenario.** A university's admissions website moves from Application Gateway to Front Door. Sign-in then loops between redirects to the origin's azurewebsites.net host name. The app builds its redirect URLs from the incoming request. What is the root cause? How do you fix it at the edge and in the app?

> **The idea:** The `Host` header tells the app which address the user asked for. If the proxy changes it, the app builds redirects to the wrong host.

#### Architectural answer

**1. Root cause / core challenge**

The `Host` header changed. When you add an App Service origin in the portal, Front Door **fills in the origin host header** with the origin's host name, `admissions-prod.azurewebsites.net`. The old Application Gateway most likely kept the original host.

Now the app sees `Host: admissions-prod.azurewebsites.net`. It builds its OpenID Connect (sign-in protocol) `redirect_uri` (the return address after sign-in) from it.

The loop then works like this:

- Entra ID sends the user back to the azurewebsites.net URL.
- The sign-in cookie is set for that host, not for the portal's host.
- The next request to the portal arrives without the cookie, so the app asks for sign-in again.

If the origin only accepts Front Door traffic, the browser gets a 403 instead. If the azurewebsites.net redirect URI was never registered, Entra ID shows a redirect URI mismatch error.

There is a second, related cause. Front Door ends the user's TLS at the edge. If the app ignores the `X-Forwarded-Proto` header, it thinks the request was HTTP. It then keeps redirecting to HTTPS. Learn's guide on keeping the host name calls this the most common cause of endless redirect loops.

Platform features read `Host` too: App Service authentication, HTTPS Only and the ARR affinity cookie (the sticky session cookie, see [Q10](#sa-m01/h-q10-arr-affinity-pins-traffic-to-one-instance)).

How to prove it:

- The browser's network trace shows `Location` headers that point to azurewebsites.net.
- The `OriginURL` field in Front Door's access log shows the host header really sent.
- App Service HTTP logs show `CsHost` with the azurewebsites.net name.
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

1. **Keep the original host at the edge.** Clear the origin host header, which is `originHostHeader: null` in Bicep. Front Door then sends on the host it received. Keep the origin *host name* as azurewebsites.net. Front Door uses it only to find the IP address.
2. **Tell App Service the public name.**
   - Add the custom domain, verified with the `asuid` TXT record. DNS still points to Front Door.
   - Add a certificate for it, imported from Key Vault, or an App Service Certificate. Learn notes that the free App Service managed certificate will not work, because the name does not resolve to App Service.
   - Front Door checks the origin certificate against the origin host name. Before you switch, test the TLS handshake in staging and confirm that health probes stay green.
3. **Fix how the app sees HTTP or HTTPS.** Run the Forwarded Headers middleware before `UseHsts`, the HTTPS redirect and authentication:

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

4. **Don't use `X-Forwarded-Host` as the main fix.** It helps your own code, but App Service platform features still read `Host`. If you must use it, set `AllowedHosts`. If not, attackers can create fake links.
5. **Clean up the identity settings.** Remove azurewebsites.net redirect URIs from the app registration. Then if the problem returns, it fails clearly and does not half work.
6. **Lock the origin to your Front Door profile** with the `AzureFrontDoor.Backend` service tag and an `X-Azure-FDID` check. Then any leftover direct URL fails and does not skip the WAF.
7. **Add guardrails:**
   - A pipeline check that `originHostHeader` is empty for web app origins.
   - A test sign-in through Front Door that fails if any `Location` header contains `azurewebsites.net`.

**3. Key trade-offs**

| Approach | Gain | Cost |
|---|---|---|
| Keep the host (recommended) | Cookies, redirects and platform features all just work | A custom domain and certificate on every origin. You must manage renewal |
| Change the host and read `X-Forwarded-Host` in the app | No certificate work on the origin | Platform features still break. Risk from trusting headers |
| A fixed public URL in app settings | Simple for one domain | Breaks sites with many domains or tenants. Settings differ between environments |

#### Follow-up question and quick answer

> **Follow-up:** The portal also serves the `apply.` and `clearing.` subdomains from one deployment. Does that change anything?
>

> **Quick answer:** It means you must keep the original host. One replaced host, or one fixed base URL, cannot stand for three domains. Add all three on App Service, keep the origin host header blank, and register all three redirect URIs.

> 🔗 **Go deeper:** [Chaining Front Door and locking down the origin](#az-interview-tier2/h-q27-when-and-how-do-you-chain-front-door-with-application-gateway-and-how-do-you-lock-down-the-origin) · [Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins) · [Pattern: Gateway Offloading](#dp-gateway-bff/h-pattern-gateway-offloading)

### Q161. WAF geo-filter and rate limit block monitors and partner

> **Scenario.** A government benefits website adds a Front Door WAF country filter and a rate limit rule. The next morning, its own test monitors and a partner's nightly batch job are blocked with 403 errors. How do you set WAF policies per route and per caller so a security rule never causes an outage?

> **The idea:** A broad security rule applies to every request, including your own tests and partners. Scope rules by route and caller, and try them before blocking.

#### Architectural answer

**1. Root cause / core challenge**

Two rough rules apply to every request on the domain:

- **The country filter.** "Block unless the country is GB" hits any test that runs from outside the UK. It also hits any address that the country database cannot place. Learn says to always include `ZZ` (unknown country) to avoid blocking good users by mistake.
- **The rate limit.** By default, a rate limit rule counts per **socket IP** (the address that connected to Front Door). It counts in a fixed one or five minute window, and each edge location keeps its own count. A partner batch job sends thousands of calls from one shared address. When it passes the limit, that edge blocks the IP for the rest of the window. Then it blocks it again in the next window.
- **The scope.** One policy covers citizen pages, the health endpoint and the partner API. Custom rules run before the managed rule set. The first rule that matches and ends the check wins. So no later rule can save the request.

How to prove it: WAF logs (`FrontDoorWebApplicationFirewallLog`) show `Block` with the new rule names, and the `socketIP` values of the monitors and the partner.

```kusto
// Shape only — check the current docs for column names
AzureDiagnostics
| where Category == "FrontDoorWebApplicationFirewallLog" and action_s == "Block"
| where TimeGenerated > ago(1d)
| summarize hits = count() by ruleName_s, socketIP_s, host_s, policy_s
| order by hits desc
```

**2. Production architectural fix**

1. **Reduce the damage in minutes.** Change the action of the two new rules to **Log**. Don't switch the whole policy to Detection mode, because that also stops the managed rules from blocking. WAF changes reach the edge within minutes.
2. **Set the policy by route and by caller.** Front Door attaches WAF policies at profile, domain or route level, and the most specific level wins.
   - Give the partner its own host name or route, such as `/partner/*`, with its own policy.
   - That policy has no country rule, a rate limit based on the partner's real peak, and the Default Rule Set still on.
   - Citizen routes keep the country and rate rules.
3. **Make exceptions inside the block rule, not with an Allow rule.**
   - All conditions in a rule must match. So add a reversed `IPMatch` condition to the country rule for the addresses of the monitors and the partner.
   - An **Allow** action ends the check, so the managed rules never look at that traffic. Learn's own fallback text says such requests "bypass all WAF inspection".
   - Match on `SocketAddr`, not `RemoteAddr`. `RemoteAddr` comes from the `X-Forwarded-For` header, which the client controls.
   - A rule can hold at most ten country codes.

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

4. **Make the rate limit narrower.** Apply it to the costly paths, such as sign-in and the claim form. Choose the limit from the p99 per edge location, using Learn's KQL query that groups requests by `pop_s`. Five minute windows, and limits above about 200, are enforced more accurately.
5. **Make monitors honest.** Run test requests from UK locations through the real WAF path. Alert on 403s separately from 5xx.
6. **Add a safe rollout rule.**
   - Every new custom rule starts with the **Log** action for a set time, for example seven days.
   - A "would have blocked" report lists the top socket IPs and paths. The service owner approves it before the rule changes to Block.
   - Alert on the **Web Application Firewall Request Count** metric, filtered to `Action = Block` and split by rule.

**3. Key trade-offs**

- **A policy per route:** exact, but more policies to keep the same. Learn suggests one base policy for the profile plus a few changes.
- **IP exceptions:** cheap and quick, but they break when the partner's addresses change. Identity, such as mTLS (both sides show certificates) or tokens, works better.
- **Log first:** protection starts days later. If you are under attack now, block one narrow path at once, and know the risk.
- **Counting by socket IP:** fair to normal users but weak against botnets (many attacking machines). Grouping by country, ASN (network owner) or JA4 (TLS fingerprint) is Premium and in preview. It punishes every good client in the group.

#### Follow-up question and quick answer

> **Follow-up:** The partner moves to a cloud platform where its outgoing IP addresses change. Your IP exception breaks again. Now what?
>

> **Quick answer:** Stop using the IP to identify them. Put the partner on its own custom domain with mutual TLS, which is GA (generally available) on Front Door Premium. Check the partner's client certificate at the edge. Keep a generous rate limit per IP on that route as a backup.

> 🔗 **Go deeper:** [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score) · [The WAF that blocked the payouts it was meant to protect](#sec-zero-trust/h-the-waf-that-blocked-the-payouts-it-was-meant-to-protect) · [Rate limiting: the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer)

## Application Gateway: the regional layer-7 tier (Q162–Q170)

**Application Gateway** is a regional load balancer that understands web requests (**layer 7**). These cases cover certificates, scaling, listeners and releases.

### Q162. Private CA end-to-end TLS 502s behind a green probe

> **Scenario.** A UK retail bank turns on TLS to its backend App Service Environment using its own internal certificate authority. Application Gateway v2 then returns 502 errors for 8% of requests, but the health check stays green. What is the root cause? How do you fix certificate trust and keep encryption all the way?

> **The idea:** A health probe and real traffic can do different TLS handshakes. A green probe doesn't prove that real requests can verify the certificate.

#### Architectural answer

**1. Root cause / core challenge**

The health probe and real traffic do not do the same TLS handshake. For an HTTPS backend, Application Gateway v2 checks three things:

- The certificate chain must lead to a **trusted root**. This is a well-known CA (certificate authority), or a root you uploaded to the backend setting.
- The name in the certificate must match the **SNI** (server name indication, the host name the client asks for during TLS).
- The certificate must be within its valid dates.

The SNI comes from different places:

- **Probe:** first the custom probe's host name, then the backend setting's host name.
- **Real traffic:** the backend setting's host name. If that is not set, it is the `Host` header of the incoming request.

So the probe checks one name, say `health.ase.internal`, and that name's certificate is perfect. The 8% are requests for other host names on the same ASE (App Service Environment, a private App Service). The ASE answers each one with the certificate for that name, and one of three things is wrong:

1. The name does not match. The access log shows `ERRORINFO_UPSTREAM_SSL_CERT_MISMATCH`.
2. The PFX (certificate file) was added without its intermediate certificate. Learn requires the backend to send the leaf (server) certificate, then the intermediates. Uploading only the root does not fill the gap.
3. A newer issuing CA or root signed some certificates, and only the old root is uploaded.

Cases 2 and 3 show `ERRORINFO_UPSTREAM_SSL_CERT_VERIFY_ERROR`.

```kusto
AGWAccessLogs
| where TimeGenerated > ago(1h) and HttpStatus == 502
| summarize n = count() by ErrorInfo, OriginalHost, RuleName, BackendSettingName
| order by n desc
```

Then compare the certificate chains for each name from a VM in the gateway's VNet (virtual network): `openssl s_client -connect 10.1.2.4:443 -servername <host> -showcerts`.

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

1. **Limit the damage without turning off trust checks.** Find the failing hosts with the KQL (Azure log query). If one host has a name mismatch, set a **specific SNI** (`sniName`) on its backend setting for a short time. Chain and expiry checks stay on. Don't set `validateCertChainAndExpiry` to false. That keeps encryption but no longer proves who the server is.
2. **Fix the chain at the source.** Create each ASE certificate again as a PFX with the leaf and the intermediates in order. Each one must have a SAN (subject alternative name) for every host name that Application Gateway sends as SNI. Learn checks the SAN first. It uses the CN (common name) only when there is no SAN.
3. **Upload every root that is in use.** Add the internal root `.cer` to each HTTPS backend setting. When you change to a new CA, upload **both** the old and new roots before you create any new certificate.
4. **Make the probe test what customers use.** Use one backend setting and one custom probe for each host name that has its own certificate. Set the probe to take its host name from the backend setting. Then the probe SNI equals the real SNI, and a green probe means something.
5. **Keep the host name.** Learn recommends keeping the same host name from client to backend. So add certificates for the public names on the ASE, rather than replacing the host name. Replacing it breaks redirects and cookies.
6. **Add guardrails.**
   - The certificate pipeline checks the full chain and SANs before it installs, for example with `openssl verify -untrusted`.
   - An alert fires on any `ErrorInfo` that starts with `ERRORINFO_UPSTREAM_SSL`.
   - The CA team's change guide includes "upload the new root to the gateway first".

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| A probe per host name | The probe proves what users see | More probes and backend settings to manage |
| Specific SNI as a short-term fix | Traffic works again, chain checks stay on | Hides a certificate that is still wrong. Remove it later |
| Weaker checking | Instant fix | Any machine on the internal load balancer IP can pretend to be the backend. Auditors will flag it |
| Public CA for backends | No roots to upload | Does not work for internal-only names. More cost and process |

#### Follow-up question and quick answer

> **Follow-up:** After a move from V1 to V2, you find backend TLS checking turned off on several settings. Who did that, and is it safe to turn it on again?
>

> **Quick answer:** The enhanced cloning script turns off chain, expiry and SNI checks by default for HTTPS backends. Turn them on again one backend setting at a time. First upload the right roots and run the openssl check for each host name. Check backend health before each step.

> 🔗 **Go deeper:** [TLS from end to end](#az-load-balancing/h-tls-from-end-to-end) · [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors) · [The certificate problem, fixed at the root](#dp-gateway-bff/h-the-certificate-problem-fixed-at-the-root)

### Q163. Minimum capacity for an 08:00 fivefold surge

> **Scenario.** A telecom's customer self-service site on an autoscaling Application Gateway v2 returns 503 errors for about 90 seconds every weekday at 08:00. Traffic grows five times in under a minute, and autoscale catches up late. How do you set minimum capacity, and how do you explain its constant cost to finance?

> **The idea:** Autoscale reacts after load rises, and new instances take minutes. For a sudden surge, the capacity must already be there.

#### Architectural answer

**1. Root cause / core challenge**

Autoscale only reacts after load rises, and new instances take time to start. On the Standard and Network Isolated tiers, Learn says a new instance takes **about three to five minutes**. A fivefold rise in under a minute is much faster than that.

The running instances become full, and requests fail until new capacity arrives. With a minimum instance count near zero, the gateway reaches 08:00 with the size it needed at 07:59.

Each instance gives at least **10 capacity units (CU)**. One CU is the highest of three measures:

- one compute unit;
- 2,500 open connections that stay alive;
- 2.22 Mbps of throughput.

On WAF_v2 (the tier with the firewall), one compute unit handles only about 10 requests per second at the same time (Learn's guidance). So a WAF gateway fills up much sooner than a simple request count suggests.

How to prove it:

- Split the 503s. If `ServerStatus` is also 503, the **backend** is the slow part, not the gateway.
- Chart `CapacityUnits`, `ComputeUnits` and `FixedBillableCapacityUnits` for 07:50–08:10.
- Check the maximum instance count. It is 10 if you do not set it.

```kusto
AGWAccessLogs
| where TimeGenerated between (datetime(2026-12-08 07:55) .. datetime(2026-12-08 08:10))
| where HttpStatus >= 500
| summarize n = count() by bin(TimeGenerated, 30s), HttpStatus, ServerStatus, ErrorInfo
```

**2. Production architectural fix**

1. **Choose the minimum from real data.** Illustrative numbers:
   - The 08:00–08:05 peak needs 45 CU.
   - Add 25% spare room, which gives 56 CU.
   - Round up to **6 instances**, or 60 CU.

   Learn allows a minimum of 0–100 and a maximum of 0–125.
2. **Choose a permanent or a scheduled minimum.**
   - Permanent: set minimum = 6.
   - Scheduled: keep a small permanent minimum, for example 2. Raise it to 6 at **07:40** on weekdays. That leaves time for the three to five minute start. Lower it again at 10:00. There is no built-in schedule. Use an Automation runbook (a scheduled script) or a timer Function with managed identity.

```bash
# Shape only — check the current docs
az network application-gateway update -g rg-selfcare -n agw-selfcare \
  --set autoscaleConfiguration.minCapacity=6
```

3. **Test that the scheduled change does no harm.** Learn notes that a configuration change closes open connections when the connection draining timeout (time allowed to finish) ends. Run the change in a test environment first. Set draining longer than your longest download.
4. **Use fewer CU per request.** Cache static files at Front Door. Reuse TLS sessions. Keep WAF exclusions small and exact, so the gateway does less work per request.
5. **Watch the newer platform.** The **Accelerated** deployment tier (preview) adds capacity in under a minute. During preview it has no WAF or Private Link, it is only in some regions, and you cannot change an existing gateway to it. Note it for the future, not for this quarter.
6. **Add a guardrail.** Alert when `CapacityUnits` reaches 80% of `FixedBillableCapacityUnits` at 07:55. Then you resize the minimum before business growth reaches it.

**Explaining the cost to finance.** The bill is a fixed charge per hour plus CU-hours. The CU-hours billed each hour are the higher of reserved and used. A part hour counts as a full hour.

Multiply the extra CU-hours below by the current WAF_v2 CU-hour price for your region from the [pricing page](https://azure.microsoft.com/pricing/details/application-gateway/). Learn's pricing guide has worked examples.

| Option | Extra CU-hours per month (illustrative) | Cost compared |
|---|---|---|
| Permanent minimum of 6, about 12 CU used at quiet times | (60 − 12) × 730 = 35,040 | about 18 times the scheduled minimum |
| Scheduled minimum, 07:00–10:00 on 22 weekdays, about 30 CU used in that time | (60 − 30) × 3 × 22 = 1,980 | 1 |

Compare that with about **33 minutes a month** of 503 errors (90 s × 22 days) at the busiest time of the day. Each failed self-service visit that becomes a call to the call centre has a cost that finance already knows.

**3. Key trade-offs**

- **Permanent minimum.** Simple, and it also covers surprise peaks, such as a network outage that sends customers to the portal. It is the most expensive choice.
- **Scheduled minimum.** Cheap, but it only covers peaks you know about. It also adds a script that can fail, so alert when it does not run.
- **Manual scaling.** Predictable. But Learn warns that traffic above the set capacity is lost. It also removes spare capacity for losing a zone.
- **Caching at the edge.** Lowers CU use for good, but you must design cache keys carefully.

#### Follow-up question and quick answer

> **Follow-up:** A mobile network problem at 14:00 raises traffic tenfold with no warning. Your scheduled minimum is at 2. What protects you?
>

> **Quick answer:** A permanent minimum big enough for a reasonable surprise peak, not 2. Also a higher maximum, so autoscale is not blocked. At the edge, use Front Door rules to drop or delay less important routes. Show a cached status page. Then the portal fails in a controlled way while new instances start.

> 🔗 **Go deeper:** [Application Gateway v2: the regional reverse proxy](#az-load-balancing/h-application-gateway-v2-the-regional-reverse-proxy) · [Hard boundaries, quotas and limits](#az-load-balancing/h-hard-boundaries-quotas-and-limits)

### Q164. Zero-downtime move from a retired v1 gateway

> **Scenario.** An insurer finds an Application Gateway v1 still holding 35 listeners and custom URL changes. v1 was retired in April 2026, so it is unsupported and may be stopped. Explain a move to v2 with no downtime, including the new public IP, DNS TTLs and tests before the switch.

> **The idea:** A retired gateway has no support and can be stopped. Build the new one beside it, test it, then move traffic with DNS.

#### Architectural answer

**1. Root cause / core challenge**

Application Gateway v1 **retired on 28 April 2026**. It has no SLA and no support. Learn warns that remaining v1 gateways can lose traffic, because Microsoft blocks the data path and deletes the resources after telling the owner. Every day it runs is a risk that nobody controls.

The technical traps:

- **New IP and subnet.** V2 needs its own subnet, because the scripts cannot put it in the v1 subnet. It also gets a new frontend IP. Anything that only allows the old gateway's address will break, on both sides.
- **Rewrites.** Header and URL rewrite sets exist **only in v2**. So the "custom rewrites" on v1 are really redirect settings, path maps, backend path overrides, or logic in the backends. List them before you try to copy the behaviour.
- **Different behaviour.**
   - V2 needs **trusted root certificates** instead of v1 authentication certificates.
   - When the client sends no SNI, v2 returns the certificate of the HTTPS rule with the highest priority, not the basic listener's.
   - Support for TLS 1.0 and 1.1 ended on 31 August 2025.
   - The default CRS 3.0 WAF rule set should move to DRS 2.2.

**2. Production architectural fix**

1. **Stop changes and list everything.**
   - Export the v1 configuration (`Get-AzApplicationGateway`, saved as JSON in Git).
   - List the 35 listeners (the port and host name entries), their certificates, probes, redirects, path maps and WAF settings.
   - Find every IP allow list that names the old gateway: backend NSGs, App Service access restrictions, partner firewalls.
2. **Copy the configuration.**
   - Run the **enhanced cloning script** (`AzureAppGWClone`, PowerShell Gallery) into a new subnet, with autoscale on and a WAF policy name.
   - Check if the VNet forces outgoing traffic through a firewall. If it does, use the **Network Isolated** tier. It supports an NSG that denies all outbound traffic, and a UDR (custom route) to a firewall or NVA (network virtual appliance).
   - The script **turns off backend TLS checks** by default. Upload the roots and turn the checks on before you switch (see [Q162](#sa-m04/h-q162-private-ca-end-to-end-tls-502s-behind-a-green-probe)).
3. **First match, then improve.** Move the WAF to DRS 2.2 in Detection mode, and tune it from the logs. Rebuild the redirects exactly. Add rewrite sets only after the switch.
4. **Open the new path.** Add the v2 subnet to every backend allow list. Weeks before, ask partners to allow the new public IP **as well as** the old one.
5. **Test before you switch.** Send every listener's requests to both gateways and compare the results. Also check behaviour without SNI, using `openssl s_client` without `-servername`.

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

6. **Switch with DNS, so both gateways stay live.**
   - Lower the DNS record TTLs to 60–300 s at least one old TTL period before. 48 hours is safer.
   - For CNAME records, Learn suggests **weighted Traffic Manager** over the DNS names of both gateways. Move 5%, then 25%, then 100%.
   - Watch the v1 access logs fall towards zero, because some DNS resolvers ignore TTLs.
7. **Use the public IP keeping script only when you must.** `AzureAppGWIPMigrate` moves the v1 Basic IP, changed to Standard, onto v2. It is for clients that have the IP written into their code. Learn says:
   - it causes about **one to five minutes of downtime**;
   - it **cannot be undone**;
   - it needs both gateways in one subscription;
   - it fails on DNS labels that start with a digit.

   That is not zero downtime, so plan it in a change window.
8. **Plan the rollback.** Until v1 has had no traffic for a week, rollback means changing the DNS records back. After an IP move, rollback is impossible. Remember that v1 may be stopped at any time, so keep the rollback period short.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Switch with DNS | No downtime, and you can go back | Some resolvers are slow, and partner allow lists need the new IP |
| Script that keeps the IP | No client changes | Up to about 5 minutes of downtime, no way back |
| Match first, new features later | Fewer things change at the switch | Two change windows |
| Joining gateways now | Lower fixed cost (Learn suggests 3:1) | A mistake affects more, during a risky move |

#### Follow-up question and quick answer

> **Follow-up:** Leaders ask you to skip v2 and go straight to Front Door, since you are moving anyway. Do you agree?
>

> **Quick answer:** Not with a retirement deadline. First move to v2 with the same behaviour, because v1 can be stopped at any time. Later, decide for each app whether Front Door can go straight to the origin. Make that a separate change that you can undo, using the test in [Q165](#sa-m04/h-q165-when-front-door-to-application-gateway-chaining-pays).

> 🔗 **Go deeper:** [Application Gateway v2: the regional reverse proxy](#az-load-balancing/h-application-gateway-v2-the-regional-reverse-proxy) · [Guardrails checklist](#az-load-balancing/h-guardrails-checklist)

### Q165. When Front Door to Application Gateway chaining pays

> **Scenario.** A software company has Front Door in front of an Application Gateway in each of three regions. It pays for two WAFs, and two TLS handshakes add 40 ms at p50. When is this two-layer design right? When would you remove Application Gateway completely?

> **The idea:** Two layers cost two inspections and more delay. Keep the second layer only if it does something the first can't.

#### Architectural answer

**1. Root cause / core challenge**

Each request passes through **two layer 7 proxies**. That means TLS ends twice, two WAFs check the request, and you run three WAF_v2 gateways, each with a fixed charge plus capacity units. The real question is not "are two layers of defence good?". It is **what does Application Gateway do that Front Door Premium cannot?**

Front Door Premium now covers most of the old reasons for using both:

- **Private Link origins** for App Service, Blob Storage, static websites, internal load balancers (including AKS, Azure Kubernetes Service), API Management, Application Gateway and Container Apps;
- **client mTLS** (the client also shows a certificate), now GA;
- **path-based routes and rule sets**;
- the **full WAF**, with DRS, bot rules and rate limits.

How to prove where the 40 ms goes:

- Compare Front Door's origin latency with the gateway's own `TimeTaken`, `ServerResponseLatency` and `WafEvaluationTime` in `AGWAccessLogs`.
- The gateway's own time is about `TimeTaken − ServerResponseLatency`.
- Count WAF blocks at each layer. If the regional WAF almost never blocks anything that the edge let through, it is a second copy, not extra protection.

**2. Production architectural fix**

**Keep both layers when at least one of these is true:**

1. **The origins cannot use Private Link.** For example, VMs or scale sets with many pools chosen by path inside a VNet. Then one regional layer 7 entry point is simpler than an internal load balancer plus Private Link service for each pool.
2. **The same gateway serves private traffic.** Company or on-premises users reach it through a private listener that does not go through Front Door. There, the regional WAF does real work.
3. **You need regional layer 7 features that the edge does not have.** Examples:
   - NTLM or Kerberos (Windows sign-in) passed through, which needs a dedicated backend connection.
   - Very long requests (Learn allows up to 24 hours to private backends).
   - Another way to check revoked certificates. Front Door checks only OCSP (online certificate status).

**Remove Application Gateway when the origins can be Private Link targets.** This is the common SaaS case. Examples are App Service, Container Apps, APIM (API Management), or AKS behind an internal load balancer.

1. Add a **new origin group** of Private Link origins in each region, and approve each private endpoint. Learn does not allow public and private origins in the same group.
2. Move one route at a time. Keep the old origin group as a backup for a trial period.
3. Run **one WAF**, at the edge. First copy any custom rules and exclusions that exist only on the gateway.
4. **Watch the limits.**
   - Each Front Door regional Private Link cluster allows **7,200 RPS per profile**. Above that, add origins that use different Private Link regions.
   - Private Link is only offered in regions with availability zones.
   - Behind an internal load balancer and Private Link service, the TCP source address is replaced (NAT). So read the caller from `X-Forwarded-For` (see [Q117](#sa-m03/h-q117-recovering-caller-identity-behind-private-link-service)).
5. **Remove the gateways** after the trial period, and delete their public IPs.

**If you keep both layers, make it cheaper.** Change the gateways to **Standard_v2**, with no second WAF. Connect Front Door to them through **Private Link**, so there is no public listener to protect. Keep a WAF policy only on a private listener that internal users reach directly.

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
| Front Door straight to Private Link | One TLS hop, one WAF, origin cannot be reached from the internet | RPS limit per regional cluster. You lose regional layer 7 features |
| Both layers with Standard_v2 | Keeps regional layer 7, one WAF | Still an extra hop and gateway cost |
| Both layers with two WAFs | A WAF on internal paths too | Two WAFs to tune, two sets of false alarms, highest cost |

#### Follow-up question and quick answer

> **Follow-up:** Security says two WAFs give layers of defence and refuses to remove one. How do you answer?
>

> **Quick answer:** Two copies of the same managed rule set, one hop apart, check the same decrypted request. They add cost and false alarms, not separate protection. Real layers are: an edge WAF, an origin reachable only through Private Link, permission checks in the app, and rate limits per tenant in the API gateway.

> 🔗 **Go deeper:** [Chaining: when Front Door to Application Gateway is right, and when it's waste](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste) · [Choosing the chain](#az-load-balancing/h-choosing-the-chain) · [Front Door in front of AGC, or of any gateway](#k8s-ingress-gateway/h-front-door-in-front-of-agc-or-of-any-gateway)

### Q166. Mutual TLS for 200 partners without header spoofing

> **Scenario.** A payments company must require certificates from both sides (mutual TLS) for 200 partner systems. It must pass each checked client identity to its backends. Where do you end mTLS? How do you handle cancelled and renewed certificates? What fake-header gap must you close behind the gateway?

> **The idea:** **Mutual TLS** means both sides show a certificate. If identity is passed on in a header, the backend must only trust headers set by the gateway.

#### Architectural answer

**1. Root cause / core challenge**

One requirement hides three separate problems:

- **Where trust is decided.** Application Gateway v2 in **strict mode** checks the client certificate against trusted CA chains in an **SSL profile** (a group of TLS settings). It returns 400 if the certificate is missing or not valid. Limits: **100 chains per SSL profile, 200 per gateway**, and each file at most **25 KB** including the root.
- **How the number of trusted CAs grows.** If each partner brings its own CA, 200 partners use the whole chain limit of the gateway. There is no room for the time when an old and new CA overlap.
- **How identity passes through the proxy.** The backend never sees the certificate. It only sees headers that the gateway writes from these server variables: `client_certificate` (PEM), `client_certificate_fingerprint` (SHA1), `client_certificate_subject`, `client_certificate_issuer`, `client_certificate_serial` and `client_certificate_verification`.

That last point is the spoofing (faking) gap. Front Door removes `X-Azure-ClientCert*` headers sent by clients. But Learn does not say that Application Gateway removes your own header names, so assume they can be faked.

If one rule is missing the rewrite, a partner can send `X-Client-Cert-Subject: CN=partner-007` and the backend believes it. So can anyone who reaches the backend directly.

How to prove it:

- The access log fields `sslClientVerify`, `sslClientCertificateFingerprint` and `sslClientCertificateIssuerName` show what was checked, and how many different issuers you trust.
- Send a fake header through every listener and directly to the backend IP. See what the app logs as the caller.

```mermaid
flowchart LR
    P["Partner system<br/>client certificate"] --> AGW["Application Gateway<br/>strict mTLS plus OCSP"]
    AGW --> RW["Rewrite set:<br/>overwrite identity headers"]
    RW --> API["Payments API<br/>maps fingerprint to partner"]
    X["Forged header,<br/>direct to backend"] -.->|"blocked by NSG"| API
    AGW -.->|"OCSP lookup"| OC["Partner CA<br/>OCSP responder"]
```

**2. Production architectural fix**

1. **End mTLS at Application Gateway v2 in strict mode** for a regional payments API. Choose **Front Door Premium** mTLS instead only if you need a global edge ([Q165](#sa-m04/h-q165-when-front-door-to-application-gateway-chaining-pays) explains that choice). Front Door mTLS is GA. It allows two CA certificates for changeover, checks OCSP by default and removes fake headers, but it turns off caching on mTLS routes. **APIM** can check certificates with `validate-client-certificate`, but behind Application Gateway it only gets the forwarded header.
2. **Own the CA that you trust.** Run your own issuing CA only for partners. Each partner sends a CSR (certificate signing request) and gets a client certificate. The SSL profile then holds one or two chains instead of 200. Turn on **verify client certificate issuer DN** (the issuer's full name), and upload one chain per file, as Learn advises.
3. **Revocation (cancelling a certificate).** Turn on OCSP (`verify-client-revocation=OCSP`). CRL (revocation lists) are not supported. Each certificate names its OCSP server in the AIA field. That server must be highly available and reachable from the gateway subnet. If it is not, Learn says every request fails with 400. The first request can fail while the OCSP cache is empty, so partners need a retry. To remove a partner at once, also keep a block list of fingerprints in the app or APIM.
4. **Renewal.** Issue short-lived certificates, for example 180 days (illustrative). Accept both the old and new fingerprints for a 30 day overlap. Alert on `notAfter` (expiry) dates from your list of issued certificates.
5. **Close the faking gap.** Attach one rewrite set to every mTLS rule, with **unconditional** actions (they always run) that overwrite the headers with the server variables. Lock the backend to the gateway subnet (NSG or access restrictions). The app rejects any request whose `X-Client-Cert-Verify` is not `SUCCESS`. It maps the **fingerprint** to a partner ID, never the subject text alone.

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

6. **Add guardrails.** CI (the build pipeline) fails any listener with an SSL profile but no identity rewrite set. A weekly test sends a fake header and expects a rejection.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Your own partner CA | One or two trusted CAs, revocation you control | You run certificate infrastructure (PKI) and an OCSP server |
| Partners' own CAs | No setup work for partners | Uses the 200 chain limit. Their outages become yours |
| Front Door Premium | mTLS at the edge, fake headers removed | No caching on mTLS routes. Downtime to turn it on for existing domains |

#### Follow-up question and quick answer

> **Follow-up:** A partner's private key leaks on a Friday night, and OCSP will not show the revocation for hours. What do you do?
>

> **Quick answer:** Add the fingerprint to the block list in the app or APIM. This works at once. Then revoke the certificate at your CA and issue a new one with a new key pair. Owning the CA is what makes revocation fast.

> 🔗 **Go deeper:** [TLS from end to end](#az-load-balancing/h-tls-from-end-to-end) · [mTLS: when it beats managed identity, and when it's overkill](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill) · [The certificate problem, fixed at the root](#dp-gateway-bff/h-the-certificate-problem-fixed-at-the-root)

### Q167. Key Vault rotation stalls after a vault rebuild

> **Scenario.** An airline's Application Gateway still serves an expiring certificate two days after the new version arrived in Key Vault. The vault was rebuilt recently, and new vaults now use Azure RBAC by default. Explain the chain of failures, and a renewal design that warns long before expiry.

> **The idea:** The gateway checks Key Vault on a schedule, so two days isn't a timing problem. Check the reference, the permissions and the network path.

#### Architectural answer

**1. Root cause / core challenge**

Timing is not the cause. Gateway instances check Key Vault **every four hours**, and any change to the gateway forces a check at once. Two days is about 12 checks, so something is broken:

1. **The reference points to the wrong thing.** The listener's `keyVaultSecretId` still names the **old** vault, or it includes a **version** part. Either way the gateway reads the old certificate again and again. The renewal pipeline now writes to the rebuilt vault. So nothing new ever appears where the gateway looks.
2. **Pointing to the new vault would fail on permissions.**
   - A vault created with management API version **2026-02-01** or later uses **Azure RBAC** (role-based access) by default (`enableRbacAuthorization = true`).
   - The IaC still sets access policies (the older permission method) for the gateway's user-assigned identity. On an RBAC vault they give no access.
   - The identity needs the **Key Vault Secrets User** role.
   - If the vault was rebuilt by recovering a soft-deleted vault, Learn notes that role assignments are not kept.
3. **The network may block it too.** A private endpoint needs the `privatelink.vaultcore.azure.net` DNS zone linked to the gateway's VNet. A vault firewall needs the "trusted services" exception.
4. **The alerts watch the wrong thing.** The expiry alert watches the vault, where the new certificate is fine. It does not watch the certificate that the gateway sends.

The warning sign is that an old certificate is still served. Learn says that when the gateway cannot read the vault or find the object, it **disables the listener**, and clients see `ERR_SSL_UNRECOGNIZED_NAME_ALERT`. So if you point to the new vault before the role exists, an expiry problem becomes an outage.

How to prove it:

- `az network application-gateway ssl-cert list --query "[].{n:name,id:keyVaultSecretId}"` shows which vault the reference names, and if it has a version.
- `az keyvault show --query properties.enableRbacAuthorization` on the new vault.
- `az role assignment list --assignee <identity principal ID> --scope <new vault ID>`.
- Azure Advisor's **Resolve Azure Key Vault issue for your Application Gateway** recommendation, and Resource Health.

**2. Production architectural fix**

1. **Give permission first.** Give the gateway identity the Key Vault Secrets User role on the new vault (access to the one secret is enough). Role changes take minutes to apply, so wait.
2. **Then point to the new vault.** Point the listener at the secret ID **without a version** in the new vault. The change forces a read, so the new certificate is served at once. Do not change the old vault until the check below passes. It is your rollback.
3. **Put it in code.** One Bicep deployment sets `enableRbacAuthorization: true` and creates the role assignment, the private DNS zone link and the gateway reference. CI fails any `keyVaultSecretId` that contains a version.
4. **Alert on what is really served, long before expiry.**
   - Use Event Grid for `Microsoft.KeyVault.CertificateNearExpiry` (fires 30 days before expiry) and `CertificateNewVersionCreated`.
   - On a new version, a Function waits more than four hours. Then it pages someone if the served certificate is not the latest.
   - An outside check alerts when the served certificate has 30, 14 and 7 days left.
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

5. **Set rules.** Assign the built-in Azure Policy "Azure Key Vault should use Azure RBAC" (in preview at the time of writing). Add a step to any vault rebuild guide: "give gateway identities access before you change the reference". See [Q8](#sa-m01/h-q8-moving-40-apps-to-key-vault-references) for the same lesson with App Service references.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Reference with no version | Renewal is automatic | Up to four hours delay. A bad certificate goes live by itself |
| Versioned reference, changed by the pipeline | You choose when it changes | Someone must run it, which is how certificates expire |
| PFX uploaded to the gateway | Vault problems never disable it | Manual renewal. People handle secrets |
| Role on one secret only | Least permission | One role assignment per certificate to manage |

#### Follow-up question and quick answer

> **Follow-up:** Security wants each new certificate to go live in a change window, not whenever the four hour check runs. How?
>

> **Quick answer:** Use a secret ID with a version, and have the pipeline change it to the new version inside the window. Any gateway update forces a read at once, so the certificate goes live when the change is applied. Keep the check for differences, because a versioned reference never renews by itself.

> 🔗 **Go deeper:** [5. Near-expiry events to a rotation Function](#sec-managed-identity/h-5-near-expiry-events-to-a-rotation-function) · [Q32. Key Vault: Azure RBAC or access policies?](#sec-interview-tier2/h-q32-key-vault-azure-rbac-or-access-policies-what-changed-recently) · [Key Vault certificates: when the certificate must live in Azure](#k8s-ingress-gateway/h-key-vault-certificates-when-the-certificate-must-live-in-azure)

### Q168. Oversized SSO cookies and group overage 400s

> **Scenario.** A clinic scheduling platform behind Application Gateway with WAF starts returning some 400 errors. This began after a single sign-on change made session cookies much larger. Only users in many groups are affected. What is the root cause? Do you fix it at the gateway, the identity provider or the app?

> **The idea:** Cookies travel in request headers, and headers have size limits. A sign-in that stores many group IDs can grow past them.

#### Architectural answer

**1. Root cause / core challenge**

The SSO (single sign-on) change put every group ID into the sign-in cookie. For example, someone changed the groups claim to **All groups** and saved tokens in the session. ASP.NET Core cookie authentication stores the whole ticket: the claims (facts about the user), plus tokens when `SaveTokens` is on.

It splits the ticket into cookie pieces of about 4 KB each. The browser sends **all of them with every request**.

Illustrative maths:

- 180 groups × about 39 bytes per quoted GUID (long ID) ≈ 7 KB of group IDs.
- That appears in the claims and again in the saved ID token.
- Add encryption and base64 encoding, and the `Cookie` header passes 20–30 KB, before any analytics or affinity cookies.

Then you hit limits. They are fixed, and the WAF is not the cause:

| Hop | Limit (Learn) |
|---|---|
| Application Gateway, all request headers together | **32 KB**, fixed. Logged as `ERRORINFO_REQUEST_HEADER_TOO_LARGE` |
| Application Gateway over HTTP/2 | **16 KB** of headers, **8 KB** per field |
| WAF policy | Only limits for body and file upload. No setting for header size |
| Kestrel `MaxRequestHeadersTotalSize` | 32 KB by default |

This table explains why it happens only sometimes. It depends on:

- how many groups the user has;
- whether the browser chose HTTP/2;
- which other cookies are there;
- whether a token refresh just added tokens.

There is one surprise. Users with **more than 200 groups** (150 for SAML) get no `groups` claim at all. Entra sends an overage (too many) marker instead: `_claim_names` pointing at `_claim_sources`.

So the users with the most groups have *small* cookies. The 400s hit users just under the limit. And if the app ignores the overage claim, users above the limit lose their permissions without any error.

How to prove it:

```kusto
AGWAccessLogs
| where TimeGenerated > ago(24h) and HttpStatus == 400
| summarize n = count(), p50 = percentile(ReceivedBytes, 50), p95 = percentile(ReceivedBytes, 95)
    by ErrorInfo, ServerStatus, HttpVersion
```

- No `ServerStatus` (null or 0) with the header error means the **gateway** rejected the request.
- A `ServerStatus` of 400 means the **backend** rejected it.
- A HAR file (browser network record) from an affected clinician shows the cookie sizes.

**2. Production architectural fix**

You cannot change the gateway limits, so fix this at the identity provider and in the app.

1. **Reduce the damage today.** Set `SaveTokens = false` if the app does not call APIs with the user's token. If the logs show most 400s on HTTP/2, turn off HTTP/2 on the listener for a short time. That moves those users from the 16 KB limit to the 32 KB limit (check the current docs, and turn it on again after the fix).
2. **Fix it at the identity provider.** Define **app roles** (Scheduler, ClinicManager, Auditor) and assign groups to them. The token then has a `roles` claim with a few values, not hundreds of GUIDs. A quicker choice is **Groups assigned to the application**. It counts only direct membership and needs a P1 licence.
3. **Fix it in the app.**
   - Keep the session on the server, so the cookie only holds a reference.
   - Look for `_claim_names` or `hasgroups`, and get the groups from Microsoft Graph (`transitiveMemberOf`). Cache them on the server.
   - Check permissions using roles, not group GUIDs.

```csharp
// Shape only — check the current docs
builder.Services.AddStackExchangeRedisCache(o => o.Configuration = redisConnection);
builder.Services.AddSingleton<ITicketStore, DistributedCacheTicketStore>(); // your class
builder.Services.AddOptions<CookieAuthenticationOptions>(CookieAuthenticationDefaults.AuthenticationScheme)
    .Configure<ITicketStore>((o, store) => o.SessionStore = store);  // cookie = session key only
builder.Services.Configure<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme,
    o => o.SaveTokens = false);
```

4. **Use the gateway only to see the problem.** Alert on `ERRORINFO_REQUEST_HEADER_TOO_LARGE`. Add a custom 400 error page that tells users to sign out and sign in again.
5. **Add guardrails.**
   - Test users in pre-production with 0, 150, 199 and 250 groups.
   - A CI test fails if the biggest user's `Cookie` header is over a limit you choose, for example 8 KB (illustrative).
   - The identity team must review any change to token settings.

**3. Key trade-offs**

- **App roles.** Small tokens and clear names. But someone must assign and manage roles, and changes appear only at the next sign-in.
- **Session on the server.** Very small cookies. But sign-in now depends on Redis. Size it, and make it zone-redundant (spread across zones).
- **Graph lookups for overage.** Always correct. But they add delay, and Graph may throttle (limit) you, so cache the results.
- **Turning off HTTP/2.** A quick short-term fix, but every page loses multiplexing (many requests on one connection). Treat it as temporary.

#### Follow-up question and quick answer

> **Follow-up:** After the fix, a clinician with 260 groups cannot open the admin screen, but a colleague with 190 can. Is it a bug or expected?
>

> **Quick answer:** It is the overage. Above 200 groups the token has `_claim_names` instead of `groups`, and the app treated "no groups" as "no access". Check permissions with app roles, or detect the overage and ask Graph. Never guess membership from a missing claim.

> 🔗 **Go deeper:** [Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat) · [Scopes, app roles and groups: three different questions](#sec-entra-authz/h-scopes-app-roles-and-groups-three-different-questions) · [Hard boundaries, quotas and limits](#az-load-balancing/h-hard-boundaries-quotas-and-limits)

### Q169. Checkout resets when VMs leave the pool

> **Scenario.** An online grocer removes VMs from an Application Gateway backend pool during each deployment. About 1% of checkouts in progress fail with connection resets. What part do connection draining, health check timing and deployment order each play? How do you make releases invisible to shoppers?

> **The idea:** Removing a server changes the gateway's settings. **Connection draining** lets open requests finish, and deployment order decides whether users notice.

#### Architectural answer

**1. Root cause / core challenge**

Removing a VM from the pool looks like a small action, but it is a **gateway configuration update**. Then several things go wrong together:

- **Connection draining** (letting open connections finish). A VM being removed gets no new connections, and open ones are kept until the timeout.
  - The timeout is **30 seconds** when draining is not turned on, or **1–3,600 seconds** when it is.
  - Learn documents one exception. Requests tied by **gateway-managed session affinity** (sticky sessions) keep going to the VM being removed.
  - So a checkout that uses an affinity cookie keeps reaching the VM that the script is about to stop.
- **Deployment order.** The script removes the VM, then stops the app a few seconds later. It does not wait for draining or for payment calls in progress. Those requests fail with `ERRORINFO_UPSTREAM_CLOSED_CONNECTION`.
- **The configuration update rule.** Learn notes that a configuration update ends open connections when the draining timeout ends. With two pool changes per VM per release, long requests on *other* VMs are cut too ([Q163](#sa-m04/h-q163-minimum-capacity-for-an-08-00-fivefold-surge) has the same rule).
- **Probe timing when the VM comes back.** A v2 gateway treats a new member as unhealthy until its first good probe. That is only safe if the probe path proves the app is ready. A fixed `/` can return 200 while the payment client is still warming up (starting). Then the first checkouts go to a cold VM.

Illustrative maths: with 10 VMs, each release takes each VM out once. Suppose a small share of a VM's users are in checkout, or stuck to that VM, when it stops. Then about 1% of checkouts fail.

How to prove it:

- Chart `AGWAccessLogs` 502s and resets by `ServerRouted` and `ErrorInfo`.
- Add the gateway's Activity Log write operations on the chart, one for each pool change.
- Check `connectionDraining` on the backend settings, and whether cookie-based affinity is on.

**2. Production architectural fix**

1. **Reduce the damage.** Turn on draining, longer than the longest checkout, for example 120 seconds (illustrative). The script waits that long and checks that the app's count of open requests is zero before it stops the app.
2. **Stop changing the pool.** Let the app drain itself:
   - A readiness endpoint returns 503 when the deploy tool sets "draining".
   - A custom probe with a short interval and an unhealthy threshold of 2 (two failures) stops sending traffic to the VM within seconds.
   - Graceful shutdown (finish current work, then stop) completes open requests.
   - After deployment and warm-up, readiness returns 200. One good probe brings the VM back.
   - There is no configuration update, so no connections are cut across the gateway.
3. **Remove the need for affinity.** Move the cart and checkout state to Redis or the database, then turn off cookie-based affinity. Until then, test how affinity treats a member that fails its probe. Learn documents the exception only for removed members.
4. **Make checkout safe to repeat (idempotent).** The client sends a unique idempotency key with the payment POST. Then a retry after a reset is safe.
5. **Use a rolling or blue-green release.**
   - Scale sets: rolling upgrades with the Application Health extension and small batches (see [Q34](#sa-m01/h-q34-health-signal-that-lets-a-bad-image-roll)).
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

6. **Add a guardrail.** The pipeline checks 5xx and reset counts in the access log before each batch, and stops by itself if they rise.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Longer draining | Fewer cut requests | Slower releases. Every config change waits longer |
| App drains itself through the probe | No gateway config updates | You must build and test readiness logic and shutdown steps |
| Short probe interval | VMs leave and join fast | More probe traffic from every gateway instance |
| Checkout with no local state | Any VM can serve anyone | Depends on Redis or a database, plus migration work |

#### Follow-up question and quick answer

> **Follow-up:** Draining is now 120 seconds, but another team's listener change at 14:00 still cut 20 minute report downloads. Why?
>

> **Quick answer:** Learn notes that a configuration update ends open connections when the draining timeout ends, whatever setting changed. Either set draining longer than the longest transfer, or move long downloads off the gateway. For example, use Blob Storage with a short-lived SAS.

> 🔗 **Go deeper:** [Health checks, draining and slow start](#sd-load-balancing/h-health-checks-draining-and-slow-start) · [Session affinity: avoid it, then do it properly](#az-load-balancing/h-session-affinity-avoid-it-then-do-it-properly) · [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors)

### Q170. New tenant hostname lands on another tenant's pool

> **Scenario.** An HR software service shared by many companies adds a new customer host name to Application Gateway. That customer's traffic goes to another customer's backend pool. The new multi-site listener shares a port with an older basic listener. What went wrong in listener and rule order? What check stops this reaching production?

> **The idea:** **Rule priority** decides which listener wins when several match. A basic listener matches every host name, so it can take another site's traffic.

#### Architectural answer

**1. Root cause / core challenge**

On v2, the **rule priority** decides which listener wins when several match. It is a number from 1 to 20,000, different for each rule, and 1 is checked first. A **basic listener** matches *every* host name on its IP and port.

So if the basic listener's rule has a lower number than a multi-site rule, the basic rule takes that tenant's (customer's) traffic.

How it happened:

- The gateway's first customer was behind a basic listener.
- On the first update with API version 2021-08-01 or later, priorities were filled in automatically from the old order. Earlier tenants got 10–90 and the basic rule got 100.
- The pipeline numbers new rules "highest priority plus 10". The new tenant got **110**, so the basic rule at 100 wins.
- Suppose the basic HTTPS listener uses a wildcard certificate (`*.domain`) that also covers the new host name. Then TLS works, and nobody sees that the traffic went to the wrong place.

Wildcard listeners have the same problem. If `*.hr.example.com` is checked before `tenant-b.hr.example.com`, it takes all its traffic. Learn says clearly: give **wildcard and basic listeners higher priority numbers** than listeners for one exact site.

This is a **data isolation incident** (one customer's data reached another), not just a routing bug. Tenant A's backend received tenant B's requests, and maybe their sign-ins.

How to prove it:

```kusto
AGWAccessLogs
| where TimeGenerated > ago(24h) and OriginalHost == "tenant-b.hr.example.com"
| summarize n = count(), first = min(TimeGenerated) by ListenerName, RuleName, BackendPoolName
```

Then list the rules in the order they are checked: `az network application-gateway rule list -g rg-hr --gateway-name agw-hr --query "sort_by(@,&priority)[].{p:priority,rule:name}" -o table`.

**2. Production architectural fix**

1. **Contain the problem.**
   - Move the basic rule to 20,000. This takes one update.
   - Then check every tenant host with the test below.
   - Open a security incident. Find the time the data was exposed from `first` above. Check what tenant A's app logged or stored for tenant B's users. Follow your contract duties to tell customers.
2. **Remove the catch-all rule that sends traffic to a customer.** Delete the basic listener. Learn says that with no basic listener and no matching host, the gateway rejects the request (`ERRORINFO_INVALID_HOST`). Or point the catch-all at a neutral "unknown tenant" pool that returns 404, at priority 20,000.
3. **Use priority ranges in IaC, never "max plus 10".** Illustrative:
   - 1–9,999 for exact tenant host names, worked out from the tenant ID;
   - 10,000–18,999 for wildcards;
   - 19,000–19,999 for shared sites;
   - 20,000 for the catch-all.
4. **Protect in the app too.** Each backend checks `Host` against the tenants it serves, and rejects others with **421 Misdirected Request**. Session cookies are for one host only. Then a wrong route fails safely and does not leak data.
5. **Add checks before production.**
   - A CI check on the final configuration: every basic or wildcard rule has a higher priority number than every exact host rule that it could match.
   - A test in pre-production sends every tenant host name to the gateway with `curl --resolve`, the same method as the comparison test in [Q164](#sa-m04/h-q164-zero-downtime-move-from-a-retired-v1-gateway). It checks that a tenant ID header from the backend matches.
   - Run the same script as a production monitor after every change.

```bash
GW=203.0.113.30    # pre-production gateway IP, illustrative
while IFS=, read host tenant; do
  got=$(curl -s -o /dev/null -D - --resolve "$host:443:$GW" "https://$host/health/tenant" \
    | awk -F': ' 'tolower($1)=="x-tenant-id"{print $2}' | tr -d '\r')
  [ "$got" = "$tenant" ] || { echo "MISROUTE $host -> ${got:-none}"; fail=1; }
done < tenants.csv
exit ${fail:-0}
```

6. **Plan for growth.** Learn allows 200 listeners, of which **100 can be active**. With hundreds of tenants, use one wildcard listener and find the tenant in the app, or use Front Door. One listener per tenant does not scale.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Delete the basic listener | Unknown hosts are rejected safely | Old bookmarks or clients that use the IP break. Tell them first |
| Neutral catch-all pool | A friendly 404, and you keep logs | One more pool to run |
| A listener per tenant | A certificate and WAF settings per tenant | Limit of 100 active listeners |
| Wildcard plus routing in the app | Works for thousands of tenants | Keeping tenants apart now depends fully on code |

#### Follow-up question and quick answer

> **Follow-up:** Could Azure Policy have blocked this deployment?
>

> **Quick answer:** Only partly. Policy can require fields and block some setups. But comparing priorities across rules and listeners is logic between resources, which is hard to write in policy (check the current docs). A CI check on the what-if (preview) output, plus the `curl --resolve` test before release, catches it reliably.

> 🔗 **Go deeper:** [Application Gateway v2: the regional reverse proxy](#az-load-balancing/h-application-gateway-v2-the-regional-reverse-proxy) · [Guardrails checklist](#az-load-balancing/h-guardrails-checklist) · [Pattern: Gateway Routing](#dp-gateway-bff/h-pattern-gateway-routing)

## Azure Load Balancer: layer-4 traffic and zone resilience (Q171–Q177)

**Azure Load Balancer** works at the connection level (**layer 4**): it passes TCP and UDP traffic without reading the content.

### Q171. Database-coupled probe drops new connections

> **Scenario.** A stock broker's order gateway runs on a VM scale set behind Standard Load Balancer. It drops about 2% of new TCP connections in short bursts every few minutes. The health check calls an HTTP endpoint that also checks the database. What is the root cause? How should a layer 4 balancer check health?

> **The idea:** A layer 4 probe answers one question: should this server get new connections? Checking a shared database can mark every server down at once.

#### Architectural answer

**1. Root cause / core challenge**

The probe asks the wrong question. A layer 4 (TCP level) load balancer can only decide one thing: should this instance get **new** connections? If you include the database in that answer, every instance has the same weak point. So a short database problem marks them all down **at the same time**.

Three facts from Learn explain how a short problem becomes dropped connections:

- **HTTP probes do not wait for a threshold** (a number of failures in a row). Any answer other than 200 marks the instance down at once. The threshold only applies when a probe **times out**. So one slow or failed database check means one 503, and the instance is out.
- **All down means no new connections.** When every instance is down, "no new flows are sent to the backend pool". Open connections continue, which is why only *new* connections fail.
- **Switching up and down is punished.** If a probe keeps changing, the load balancer waits longer on purpose before it marks the instance healthy again. So the outage lasts longer than the database problem.

Illustrative maths:

- A database job runs every 5 minutes and blocks the check for about 6 seconds.
- With a 5 second interval, the whole pool is down for about 6 s out of every 300 s.
- That is 2% of new connections.

If only *some* instances failed, the others would take the load. So bursts of drops mean that instances are marked down **together**.

How to prove it:

- **Health Probe Status** (Average), split by backend IP, drops on every instance in the same minute.
- **Data Path Availability** (can traffic pass through) falls in that same minute, because no healthy instance is left.
- **SYN Count** (new connection requests) stays flat, while the app logs show no accepted connections. The drops match database waits, failovers or job times.

**2. Production architectural fix**

1. **Reduce the damage now.** Point the probe at a simple liveness path, or use a TCP probe on the order port.
2. **Make the probe answer "can this instance take a connection?"**
   - Base it only on things inside this instance. The process is running and accepts connections. Warm-up is done. The thread pool is not out of free threads.
   - Answer from memory in under a second. The HTTP timeout is the smaller of the interval and 30 seconds.
   - [Q34](#sa-m01/h-q34-health-signal-that-lets-a-bad-image-roll) shows how to block traffic until warm-up is done.
   - Use the same local signal for the scale set's Application Health extension and automatic repairs. If not, repairs start restarting healthy VMs during a database problem.
3. **Handle dependency checks inside the app.** Put a circuit breaker on the database (it stops calls when the database keeps failing). When it is open, accept the connection and reject the order quickly, with a clear "temporarily unavailable" answer. The client can handle that much better than a connection timeout and many retries. Send dependency health to alerts.
4. **Make decisions about the whole region at the global level.** Can the *region* trade? That belongs in a regional readiness signal used by the global tier, as in [Q151](#sa-m04/h-q151-probe-path-hides-a-failing-region-during-an-on-sale). It does not belong in the layer 4 probe of every VM.
5. **Drain on purpose.** For maintenance, use the load balancer's **Admin State** setting, or make one instance fail its probe on purpose. Don't let a shared dependency decide for you.
6. **Add guardrails.**
   - Alert when Health Probe Status is below 100% for any backend for 2 minutes.
   - Page on Data Path Availability.
   - Run a failure test: block the database from one VM, then from all of them. Check that the load balancer keeps sending traffic while the app rejects orders cleanly.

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
| Simple layer 4 probe | Instances are not all marked down together | A running but broken instance still gets traffic, so the app must fail fast |
| TCP probe instead of HTTP | The threshold smooths out single failures | Cannot signal warm-up or draining |
| Circuit breaker in the app | Clear, fast rejections | More code paths to test |
| Deep regional check at the global tier | Real failover | Needs a delay before switching back, to avoid switching up and down |

#### Follow-up question and quick answer

> **Follow-up:** If the database really is down, isn't it better to stop accepting connections at the load balancer?
>

> **Quick answer:** No. A connection request with no answer looks like a network fault. So clients time out and retry, and when the database returns, they all arrive at once. Accepting the connection and rejecting it at once, clearly, is faster and safer. If the whole region cannot trade, move traffic at the global tier. Don't turn off every instance.

> 🔗 **Go deeper:** [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors) · [Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down)

### Q172. Hairpin calls to an internal load balancer frontend

> **Scenario.** A factory's production control system runs on VMs behind an internal load balancer. Calls between services sometimes hang, but only when the caller is in the same backend pool as the target. What is happening, and what are your design choices?

> **The idea:** A server calling its own load balancer's internal address can be sent back to itself. That path isn't supported, so calls sometimes hang.

#### Architectural answer

**1. Root cause / core challenge**

This pattern is documented as not supported. It is called hairpinning: traffic goes out to a load balancer and comes back to the same network or machine. Learn's list of limits says clearly that an "outbound flow from a backend VM to a frontend of an internal load balancer fails". The troubleshooting guide explains why it fails *only sometimes*.

An internal load balancer does not change the source address of connections that start inside its own backend pool. Each connection is assigned by a hash of its 5-tuple (source and destination IP and port, plus protocol):

- If it goes to **another** VM, both directions match and the call works.
- If it goes back to the **caller**, the outgoing side looks like VM1 to the frontend, and the incoming side looks like VM1 to itself. The operating system's TCP cannot match them. So the SYN (first connection message) gets no answer, and the call hangs until it times out.

Illustrative maths: with 4 healthy VMs, about 1 in 4 calls from a pool member goes back to itself. Calls from outside the pool never fail.

A related case, Learn's "Cause 3", is also not supported: an app that reaches another app on the **same network card (NIC)** through the load balancer.

How to prove it:

- Only pool members see hangs. Connection Monitor from a VM outside the pool to the frontend shows no failures.
- A packet capture on a hanging caller shows a SYN with its own IP as both source and destination, and no SYN-ACK (reply).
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

1. **Reduce the damage now.** In each service's settings, stop pool members from calling the frontend IP. If the target service is on the same VM, call it locally, in the same process or over loopback (the machine's own address). If not, call a named other VM directly. Shorten the connect timeout and retry on a different VM. Then one bad hash costs milliseconds, not a stuck work order.
2. **Choose a lasting design.**
   - **Separate the pools.** Put the caller and the called service on different VM sets, each with its own internal load balancer. Then the caller is never in the pool it calls. A second load balancer only helps if its pool **does not include** the caller. Two load balancers over the same VMs still hairpin.
   - **Add a proxy.** Learn's suggested fix is a proxy layer: an internal Application Gateway v2, or nginx or HAProxy. The proxy ends the connection and opens a new one from its own IP, so both directions match. Application Gateway also has TCP and TLS proxy listeners for protocols other than HTTP. On WAF_v2, the WAF does not check those listeners.
   - **Use service discovery** (a list of where each instance is). Register each instance in DNS or a registry, and let the client choose one, skipping itself. This removes a hop, but you now must check health and remove old entries.
3. **Avoid the public load balancer workaround.** Learn mentions it, but warns that it can easily run out of SNAT ports (ports for outbound connections). It also sends factory traffic out to public IPs.
4. **Add guardrails.**
   - An IaC check that fails when a VM's app settings use the frontend IP of a pool that the VM belongs to.
   - From every pool member, run a test call to each frontend after each deployment.
   - Write the rule into the platform's network standards.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Separate pools | Built in, nothing new to run | More VMs. Services can no longer share machines |
| Application Gateway or nginx | Works for any caller. Layer 7 features | An extra hop, an hourly cost, one more thing to patch |
| Service discovery | Lowest delay | You must check health and remove old entries |
| Local call | Free and instant | Only fixes calls to services on the same VM |

#### Follow-up question and quick answer

> **Follow-up:** Would turning on floating IP on the rule fix the hairpin?
>

> **Quick answer:** Don't count on it. Floating IP changes which destination address the backend sees, and it needs a loopback address on every VM. It does not make it supported for a pool member to call its own internal load balancer frontend. The documented ways are separate pools, a proxy or direct calls.

> 🔗 **Go deeper:** [Service discovery on each Azure platform](#services-gateways/h-service-discovery-on-each-azure-platform) · [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate)

### Q173. Silent idle timeout drops lobby connections

> **Scenario.** An online game's player matching service keeps long TCP connections behind Azure Load Balancer. Players waiting in lobbies are silently disconnected after a few minutes. The server only notices when its next write fails. What is the root cause? Which settings and protocol changes fix it?

> **The idea:** The load balancer removes connections that stay silent too long. Keep-alive messages or a reset signal stop the surprise.

#### Architectural answer

**1. Root cause / core challenge**

The load balancer's **TCP idle timeout** (how long a silent connection is kept) is removing the connections. Learn gives a default of **4 minutes** for every rule type. Load balancing and inbound NAT rules can be set from 4 to 100 minutes, and outbound rules from 4 to 120.

When the time ends, by default the connection is **dropped silently**, and neither side is told.

That explains why the two sides see different things:

- The player's client and the server both still think the connection is open.
- When matchmaking finds a game and the server writes, the data reaches a load balancer that has no record of the connection, so it is dropped. Learn says that without TCP reset, packets are dropped silently.
- The server keeps sending again, with longer waits each time. With default operating system settings, it can take many minutes before the write fails. Meanwhile, a place in a match is held for a player who will never come.

There is a second setting that is easy to miss. Learn says that if an inbound rule's idle timeout is different from that of the **frontend public IP** it uses, the **frontend IP's value wins**.

A public IP's inbound idle timeout can be 4 to 30 minutes and is 4 by default. So changing only the rule does nothing.

How to prove it:

- In a packet capture on the server, the last packet on a dropped connection is about 240 seconds before the failed write. Then the server sends again with no ACK (reply).
- Check `az network lb rule show --query "{idle:idleTimeoutInMinutes,rst:enableTcpReset}"` and the public IP's `idleTimeoutInMinutes`. Both are 4, and reset is off.

**2. Production architectural fix**

1. **Turn on TCP reset on idle** on the load balancing rule, and on any inbound NAT rules. Then the load balancer sends a RST (reset message) to **both** sides when the connection times out. The server frees the lobby place at once, and the client can connect again at once. Learn notes that resets are sent only for connections in the ESTABLISHED (open) state.
2. **Raise the timeout to match how long players really wait, on both resources.** For example, set 30 minutes on the rule *and* on the frontend public IP. Longer timeouts keep connection records longer, so don't treat this as the main fix.
3. **Add a heartbeat in the app** (a small "I am here" message). Send a small lobby ping every 60–120 seconds, well under 4 minutes. Then the design still works if someone resets a timeout. The ping also shows who is online. It catches dead mobile clients and timeouts in the phone company's NAT, which a load balancer reset cannot see. Remove a player after two or three missed heartbeats.
4. **Use TCP keepalive on the server as a backup**, with the first check sooner than the idle timeout. Learn advises against keepalives from mobile clients because they use battery, so let the server send them.
5. **Make reconnecting cheap.** Give a session token that can resume, so a reset does not cost the player their place in the queue.
6. **Add a guardrail.** In pre-production, run a test that stays idle longer than the timeout. Use policy as code to require TCP reset on every rule.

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

- **TCP reset.** Free, and makes problems clear at once. Clients must handle RST well. Learn suggests keepalives instead if an app behaves badly with resets.
- **Longer timeouts.** Fewer drops, but dead connections stay longer, and the public IP allows at most 30 minutes inbound.
- **Heartbeats.** The strongest choice, and they show who is online. Illustrative cost: 100,000 idle players × 1 ping a minute ≈ 1,700 messages a second, which is small but not zero.
- **Keepalive only.** The app does not see it, but it cannot detect a client that has stopped working above the TCP level.

#### Follow-up question and quick answer

> **Follow-up:** Part of the lobby protocol is UDP. Does any of this apply?
>

> **Quick answer:** Not the timeout settings. Learn says idle timeout is not supported for UDP load balancing rules, and TCP reset is only for TCP. Keep UDP connections alive in the app, with heartbeats and session tokens. Give UDP rules a TCP or HTTP health probe that shows the health of the UDP service.

> 🔗 **Go deeper:** [The long-lived connection problem (PulseStream's month 8)](#sd-load-balancing/h-the-long-lived-connection-problem-pulsestream-s-month-8) · [Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling)

### Q174. Basic Load Balancer workloads after retirement

> **Scenario.** A government agency finds three old VM workloads still on Basic Load Balancer and Basic public IPs, months after they retired in September 2025. How do you move them to Standard without downtime? Why does traffic stop when you switch if the NSGs are not ready?

> **The idea:** Retired **Basic** resources keep running without support. Standard is closed by default, so allow the traffic before you switch.

#### Architectural answer

**1. Root cause / core challenge**

Both SKUs (versions) retired on **30 September 2025**. Learn says Basic load balancers and Basic public IPs keep running, but they are **not supported and have no SLA** (service level promise). So the agency is running without support or SLA. The move also hides three changes in behaviour:

- **Secure by default.** Basic was open to the internet. Standard load balancers and Standard public IPs are **closed to incoming connections**. Learn's overview says traffic is blocked if there is no NSG on the subnet or network card (NIC).
  - Once a NIC joins a Standard pool, every connection that the NSGs do not allow stops.
  - The upgrade module creates an NSG for *public* load balancers when none exists.
  - It **does not set up NSGs for internal ones**.
- **No default outbound access.** Standard blocks default outbound internet access for backend members. Backends behind an internal load balancer lose patching, licence and CRL (certificate revocation list) traffic unless you give them a path out.
- **No mixing, and no upgrade in place without downtime.** You cannot attach Basic and Standard resources to the same VMs at the same time. The `AzureBasicLoadBalancerUpgrade` module deletes the Basic load balancer before it creates the Standard one. Learn says this means downtime, normally a few minutes, and you cannot go back.

To measure the job, list the resources with Resource Graph. For each workload, write down:

- public or internal;
- VMs, availability set or scale set;
- whether NSGs exist;
- whether clients or partners have the IP address written into their settings;
- what outbound access it needs.

```kusto
Resources
| where type in~ ('microsoft.network/loadbalancers','microsoft.network/publicipaddresses')
| where sku.name =~ 'Basic'
| project name, type, resourceGroup, subscriptionId
```

**2. Production architectural fix**

1. **Test the NSGs while you are still on Basic.** Basic obeys NSGs, so attach them now. Allow each rule's ports from the real client address ranges, and keep the default `AzureLoadBalancer` rule that allows probes. Watch for a week. Then the SKU change happens with no security change at the same time.
2. **Prepare outbound access.** For internal load balancers, Learn suggests one of three paths:
   - an external Standard load balancer only for outbound traffic, moved together with the internal one using `-MultiLBConfig`;
   - a route through the central (hub) firewall;
   - NAT Gateway (shared outbound address), *after* the migration. A NAT Gateway cannot attach to a subnet that still has Basic resources.

   See [Q136](#sa-m03/h-q136-late-2026-vnet-with-no-outbound-path) for the outbound choices.
3. **Choose the method for each workload.**
   - **Really zero downtime: blue-green.** Build a second copy. Use new VMs from the same image, ideally in different zones, behind a new Standard load balancer with a new Standard IP. Test it. Lower the DNS TTL days before. Move DNS, let the old copy empty, then delete it. This only works if clients use a name, not a fixed IP.
   - **IP fixed in partner firewalls: use the module, in a short window.** It keeps the frontend IP. Public IPs are changed to static, then to Standard. Validate first, and keep the backup files. If there is an error, fix it and continue forward.
4. **Check and protect the result.**
   - Run the module's check that the migration is complete.
   - Test incoming and outgoing traffic.
   - Alert on Data Path Availability.
   - Add an Azure Policy that blocks the Basic SKU for load balancers and public IPs.

```powershell
Install-Module -Name AzureBasicLoadBalancerUpgrade -Scope CurrentUser -Repository PSGallery -Force
Start-AzBasicLoadBalancerUpgrade -ResourceGroupName rg-legacy `
  -BasicLoadBalancerName lb-permits -validateScenarioOnly:$true
# In the window, after NSGs and outbound are proven:
Start-AzBasicLoadBalancerUpgrade -ResourceGroupName rg-legacy `
  -BasicLoadBalancerName lb-permits -RecoveryBackupPath ./lb-backup -FollowLog
```

**3. Key trade-offs**

| Method | Downtime | Cost or risk |
|---|---|---|
| Blue-green second copy | None | Two sets of costs for some days. A new IP. Old VMs may not rebuild cleanly |
| Upgrade module | Minutes, by design | Cannot go back. Some setups, such as IPv6 frontends, are not supported and need a manual rebuild |
| Stay on Basic | None today | No SLA and no support. Blocks NAT Gateway and zone redundancy |

#### Follow-up question and quick answer

> **Follow-up:** One workload is a scale set whose instances each have their own Basic public IP, and a partner allows only those addresses.
>

> **Quick answer:** Learn says public IPs on individual scale set instances cannot be upgraded, only replaced. So the addresses will change. First move the traffic to the partner through a NAT Gateway with a Standard IP prefix (a fixed block of addresses), in a subnet with no Basic resources. Ask the partner to allow that block. Then migrate, and the partner will not notice any IP change.

> 🔗 **Go deeper:** [Retirement and date watchlist](#az-cheatsheet/h-retirement-and-date-watchlist) · [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate)

### Q175. One static IP for global TCP and UDP

> **Scenario.** A telecom signalling service needs one fixed IP for TCP and UDP clients all over the world, with failover between regions in under a minute. Do you choose the cross-region Load Balancer, Front Door or Traffic Manager? Where is each weak for traffic that is not HTTP?

> **The idea:** Start with the hard requirements: one fixed address, raw TCP and UDP, and fast failover. Each one rules options out.

#### Architectural answer

**1. Root cause / core challenge**

Three requirements remove most choices: one static (fixed) IP, raw TCP and UDP, and failover in under a minute.

- **Front Door** is ruled out at once. Microsoft's Architecture Center lists it as global, for **HTTP(S)** traffic only. So it cannot carry raw SIP (a call setup protocol) over UDP or TCP.
- **Traffic Manager** works with any protocol, but it works through **DNS**. It gives out a *different* IP for each region, so there is no single static IP. Failover time is probe detection plus TTL plus any caches that ignore TTL.
  - Illustrative best case: fast probing every 10 s with 1 allowed failure detects in about 20 s.
  - Add a 30 s TTL, and it is about 50 s.
  - Signalling devices that look up the name only once at start-up never move at all.
- **The global tier of Azure Load Balancer** (the cross-region load balancer) is the right one:
  - a static anycast IP (one address announced from many places), IPv4 or IPv6;
  - layer 4 pass-through for TCP and UDP;
  - the client's IP is kept;
  - it sends each client to the nearest regional Standard Load Balancer.

  Learn says it checks each regional load balancer's availability **every 5 seconds**. It removes a region when that availability **drops to 0**.

That last phrase is the problem. The global tier moves traffic away from a region only when *every* backend there is down. A half-broken region still gets traffic.

```mermaid
flowchart LR
    CL["Signalling clients<br/>worldwide"] --> GIP["Global anycast IP<br/>Load Balancer global tier"]
    GIP -->|"nearest healthy region"| R1["Load Balancer<br/>UK South"]
    GIP -->|"when UK South availability is 0"| R2["Load Balancer<br/>West Europe"]
    R1 --> S1["SIP servers<br/>scale set"]
    R2 --> S2["SIP servers<br/>scale set"]
```

**2. Production architectural fix**

1. **Build a full copy of the stack in each region.** Use a public Standard Load Balancer in each region, with TCP and UDP rules. Learn does not allow internal load balancers as global backends. UDP has no built-in probe, so add a TCP or HTTP health endpoint that shows whether the UDP service works. Use signals from inside each instance, as in [Q171](#sa-m04/h-q171-database-coupled-probe-drops-new-connections).
2. **Create the global tier in a home region.**
   - Learn lists the allowed home regions, including UK South, West Europe and North Europe.
   - If the home region goes down, traffic is not affected. The IP is announced from the **participating** regions, and the backends can be in any public region.
   - Use a Standard (not v2) public IP on the Global tier. Learn says Standard v2 does not support it yet.
3. **Match the ports.** The global rule's backend port must equal the regional rule's frontend port.
4. **Plan carefully to get under a minute.**
   - Regional probes every 5 s with a threshold of 2 take about 10 s to mark backends down.
   - The global check adds up to 5 s.
   - For a partly failed region, add a manual off switch. A runbook started by signalling service level alerts either sets every backend's **Admin State** to down, or removes the regional load balancer from the global pool. Learn says you can add or remove regions without interruption.
5. **Deal with the kept client IP.** Backends see real client IPs, so NSGs must allow client ranges on the signalling ports. Open TCP sessions to a failed region still break, so clients must register again.
6. **Know the limits.**
   - Frontends are public only.
   - Outbound rules are not supported, so use NAT Gateway for outgoing traffic.
   - There is no NAT64 (IPv6 to IPv4 translation) and no ICMP ping.
   - UDP on port 3 is not supported.
   - You cannot upgrade a regional load balancer into the global tier.

**3. Key trade-offs**

| Option | Static IP | TCP and UDP | Failover |
|---|---|---|---|
| Global tier of Load Balancer | One anycast IP | Yes | Seconds, but only when a region reaches 0 |
| Traffic Manager | No, one per region | Any, through DNS | Probes plus TTL plus caches |
| Front Door | Not for this | HTTP(S) only | Fast, but not useful here |

Choose Traffic Manager only if clients look up DNS again and one IP per region is acceptable.

#### Follow-up question and quick answer

> **Follow-up:** Half the signalling is Diameter over SCTP. Does the design still work?
>

> **Quick answer:** Not through Azure Load Balancer. Learn says its rules support only TCP and UDP, not other IP protocols, and SCTP is its own IP protocol. End SCTP on a signalling gateway or SBC (session border controller) from a vendor, which has its own multiple network paths and failover. Keep the global tier for SIP over TCP and UDP.

> 🔗 **Go deeper:** [Non-HTTP workloads](#az-load-balancing/h-non-http-workloads) · [Traffic Manager: the phone book](#az-load-balancing/h-traffic-manager-the-phone-book) · [Load Balancer Standard and the cross-region tier (Terraform)](#az-load-balancing/h-load-balancer-standard-and-the-cross-region-tier-terraform)

### Q176. Zonal frontend takes down a three-zone API

> **Scenario.** One availability zone failed, and a delivery tracking API behind Standard Load Balancer went completely down. VMs in the other two zones were healthy. What was wrong in the zone design of the frontend and backend? How do you prove the fix with a failure drill?

> **The idea:** Zone safety must cover the **front** address as well as the servers. An address tied to one zone fails with that zone.

#### Architectural answer

**1. Root cause / core challenge**

A Standard Load Balancer gets its zone behaviour from its **frontend**, and a public frontend takes the zone of its public IP. Learn says a zonal IP (tied to one zone) "shares fate with the health of the zone".

That means it fails when the zone fails. The API's IP was tied to zone 1, maybe copied from a tutorial about zonal setup. When zone 1 failed, the only way in failed with it.

The healthy VMs in zones 2 and 3 could not be reached.

Where the backends are placed does not depend on the frontend, so spreading the backends was correct. But the same review usually finds two more problems:

- a zonal internal load balancer frontend for the next layer, or a zonal NAT Gateway for outgoing traffic, as in [Q139](#sa-m03/h-q139-zonal-nat-to-standardv2-without-breaking-allowlists);
- capacity planned for three zones, so the two left would be overloaded even with a working frontend.

How to prove it:

- `az network public-ip show --query zones` returns `["1"]`.
- **Data Path Availability** (`VipAvailability`) fell to 0, while **Health Probe Status** (`DipAvailability`) for backends in zones 2 and 3 stayed at 100. The path to them failed. The backends did not.

**2. Production architectural fix**

1. **Reduce the damage now.** You cannot change a public IP's zone after you create it. Create a **zone-redundant** (spread across zones) Standard public IP. Add it as a second frontend with the same rules and probes. Change the API's DNS record to it. Clients must move to the new IP, so first warn partners that use allow lists.
2. **Fix every layer.** Replace zonal internal frontends (this means a new private IP, so update callers or private DNS) and zonal NAT.
3. **Plan capacity to lose one zone (N−1).** Illustrative:
   - Peak needs 12 instances.
   - Three zones of 4 leave only 8 after losing a zone.
   - Run 6 per zone (18 in total), so any two zones have 12.

   Use a zone-balanced scale set. Read [Q37](#sa-m01/h-q37-zonal-allocation-failure-blocks-a-scale-out) about failing to get new VMs in a zone that is still up.
4. **Keep probes local.** A probe that checks a database primary in zone 1 marks zones 2 and 3 unhealthy too. Probe the instance, not what it depends on.
5. **Find the next problem.** Run this query across all subscriptions. Add a custom policy that blocks single-zone IPs and frontends in production (first confirm the `zones` alias).

```kusto
// Azure Resource Graph (shape only — check the current docs)
resources
| where type =~ 'microsoft.network/publicipaddresses' and array_length(zones) == 1
| where tostring(properties.ipConfiguration.id) has '/loadBalancers/'
| project name, resourceGroup, zone = tostring(zones[0])
```

6. **Prove it with a failure test.** The Chaos Studio **Compute Zone Down** scenario shuts down VMs and scale set instances in one zone. (Workspaces is generally available as of November 2026.) Run it under load and measure:
   - how long clients see errors (about probe interval × unhealthy threshold);
   - CPU and response time in the other zones;
   - client retries of broken connections;
   - recovery.

   Know the limit of the test. It fails *your VMs*, not the load balancer's path in that zone. You prove the frontend part by checking the configuration (the query plus the blocking policy), not with the failure test.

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

- **Zone-redundant frontend.** Zone settings do not change the load balancer price. The cost is the IP change and working with partners.
- **Capacity to lose one zone.** About 50% more instances in a three-zone design. This is the real price of surviving a zone failure. Data transfer between zones has been free since May 2024.
- **One zone on purpose.** Learn suggests a zonal frontend only when the backend is in one zone on purpose. Then run one stack per zone behind a zone-redundant entry point.
- **Failure tests.** They hurt real customers if capacity is wrong. Start in pre-production. Then run limited tests in production, with some resources excluded.

#### Follow-up question and quick answer

> **Follow-up:** Twenty partners have the old IP written into their code and cannot change it for six months. What now?
>

> **Quick answer:** Run both frontends side by side with the same rules. Publish the new IP now, and tell partners to use only the host name. Until partners move, their traffic still depends on zone 1. Record that as an accepted risk with a date. Alert on `VipAvailability` for the old frontend, so a zone problem pages you at once.

> 🔗 **Go deeper:** [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate) · [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio)

### Q177. Inbound NAT rules exposing RDP and SSH

> **Scenario.** A security audit at an education group finds remote login ports (RDP and SSH) open on a public Load Balancer for 40 VMs. The logs show password guessing attempts. How do you close this without blocking the operations team? What stops it being created again?

> **The idea:** An **inbound NAT rule** sends one public port to one server. Each admin port opened this way can be attacked from the internet.

#### Architectural answer

**1. Root cause / core challenge**

An inbound NAT rule sends one frontend IP and port to **one specific VM**. Forty rules such as `50001 → vm01:3389` put forty admin ports on the internet. Using high port numbers only slows attackers' scans a little.

The rules are on the load balancer, not on a network card. So policies that only look for public IPs on network cards miss them. That is why they survived earlier clean-ups.

There are two questions, and they need different answers:

- **Exposure.** List every NAT rule and NAT pool with a backend port of 22 (SSH) or 3389 (RDP, remote desktop). Check the NSGs. If they allow 22 or 3389 from `Internet`, the rules are active.
- **Break-in.** Some attempts may have worked.
  - On Windows, look for Security event 4624 with logon type 10 from public IPs.
  - On Linux, look for `Accepted password` or `Accepted publickey` from public addresses in the auth log.

  One successful login makes this a security incident, and you rebuild the VM.

**2. Production architectural fix**

1. **Set up the replacement first.** Deploy Azure Bastion (a managed, safe way in to VMs) in the hub. It needs an `AzureBastionSubnet` of /26 or larger, peered to the spokes. Choose the SKU from Learn's comparison:
   - **Basic:** 2 fixed instances, 40 RDP or 80 SSH sessions at the same time, portal only.
   - **Standard:** 2–50 instances, your own client (`az network bastion rdp` and `ssh`), file transfer, connect by IP.
   - **Premium:** Standard plus **session recording** and private-only deployment. Learn says the price difference is small and recommends it for production. The auditor will want recordings.
   - **Developer:** one VM at a time, no peering. Not for production.
2. **Open the Bastion path, then practise it.** Allow 22 and 3389 to the VMs only from the Bastion subnet. Every on-call engineer connects through Bastion before you remove anything. This is the "without blocking the operations team" step.
3. **Remove the exposure.** Add a highest-priority NSG deny rule for 22 and 3389 from `Internet`. It takes minutes and is easy to undo. Then delete the NAT rules and NAT pools. Keep the load balancer if it still has rules for the app or for outbound traffic, or outgoing traffic changes.
4. **Clean up.** Change local admin passwords and keys on all 40 VMs. Then move to Entra ID sign-in, as in [Q41](#sa-m01/h-q41-purging-a-contractor-s-ssh-key-from-200-vms).
5. **Just-in-time (JIT) access for exceptions only.** JIT opens access for a short time. It needs Defender for Servers Plan 2 and writes time-limited allow rules into NSGs or Azure Firewall (classic rules only). Use it for the rare tool that cannot go through Bastion.
6. **Guardrails.**
   - **Azure Policy:** assign the built-in "Network interfaces should not have public IPs" (Deny). Add a custom Deny for NAT rules and NAT pools with backend port 22 or 3389. Run it in Audit for a week, then change it to Deny.
   - **AVNM (Azure Virtual Network Manager) security admin rule:** deny inbound TCP 22 and 3389 from `Internet` (not `*`, so Bastion traffic still works). Apply it to the landing zone network group. It is checked before NSGs, so no team can open the ports again. See [Q108](#sa-m03/h-q108-guardrails-against-hub-bypass-for-25-teams) for the rollout.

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

Treat that as shape only. Confirm the aliases (property names for policy) with `az provider show --namespace Microsoft.Network --expand "resourceTypes/aliases"`. Add the matching `inboundNatPools` rules for Uniform scale sets.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Bastion Premium | No public admin ports. Recordings for audit | Hourly cost per hub plus data transfer. A /26 subnet |
| Bastion Basic | Cheapest dedicated option | No own client or recording. Fixed limit of 40 RDP sessions |
| JIT | A time-limited direct path for exceptions | Plan 2 licence. A public port is still open while in use |
| AVNM Deny | Teams cannot override it | Decided centrally. One security admin configuration per region |
| Policy Deny on NAT rules | Stops them being created again | You need exemptions for NAT rules that are not for admin access |

#### Follow-up question and quick answer

> **Follow-up:** Bastion is down in the hub during an incident. How do engineers reach a VM?
>

> **Quick answer:** Run Command, through the VM agent, needs no inbound port. For interactive work, a JIT request approved in advance opens access for a few hours, only from your IP, with an alert each time it is used. Test both ways every quarter.

> 🔗 **Go deeper:** [Bastion: nobody needs a public IP to log in](#az-hub-spoke/h-bastion-nobody-needs-a-public-ip-to-log-in) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

## Traffic Manager and DNS-based multi-region entry (Q178–Q183)

**Traffic Manager** steers users by answering DNS queries. Traffic doesn't pass through it, so caching of DNS answers matters.

### Q178. Clients ignore a 30-second TTL during failover

> **Scenario.** A retail bank's mobile app uses Traffic Manager priority routing with a 30-second TTL (cache time). During a regional failover, 35% of users keep calling the dead region for 20 minutes. Why does the TTL not work as expected? What do you change in the app, DNS path and design?

> **The idea:** A DNS **TTL** says how long an answer may be cached. Failover also needs probe time, and clients may keep old connections or answers.

#### Architectural answer

**1. Root cause / core challenge**

The TTL is only the last step. With the default settings (30 second interval, 10 second timeout, 3 allowed failures), Learn's timeline marks an endpoint **Degraded** (unhealthy) after the fourth failure in a row. That is about two minutes.

Add the 30 second TTL, and a well-behaved client moves in about 2.5 minutes. Twenty minutes means something is still holding the old IP. Learn says clearly that Traffic Manager "cannot influence existing connections".

Three things can hold it, usually in this order of importance:

1. **Connection pools** (open connections kept for reuse). .NET's `HttpClient` looks up DNS only when it opens a connection, and ignores TTL. Mobile libraries are similar. Suppose the "dead" region still accepts TCP (the gateway is up and the backend returns 502). Then the app reuses an open connection to the broken region and never looks up DNS again.
2. **DNS caches on the client.** Operating system and runtime caches can keep an answer longer than the TTL. In Java, `networkaddress.cache.ttl` depends on the implementation, and it means "forever" when a security manager is installed.
3. **Resolvers** (the DNS servers that answer clients, often the mobile carrier's). Learn notes that resolvers "aren't guaranteed" to cache the way you expect. Some use a minimum TTL for very low values (check how your main carriers behave).

How to prove it:

- **Queries by Endpoint Returned** shows when Traffic Manager stopped giving out the dead endpoint. If that was 2 minutes after the failure, the other 18 minutes were on the client side.
- Log the server IP for each request in the app's telemetry. Split the stuck 35% by operating system, app version and carrier.
- If the front of the dead region was still reachable, its logs show the same connections getting 5xx errors for minutes.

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

1. **Make the dead region refuse requests, not half work.** The failover runbook should stop the failed region's entry point. Or it should return 503 with `Connection: close` or HTTP/2 GOAWAY (a "close this connection" message). Clients then connect again and look up DNS again. A clear failure recovers faster than a partial one.
2. **Client: limit how long a connection lives, and react to failures.**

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

   On Android and iOS, use the matching settings on those platforms (check their docs). Old app versions stay in use for months. For Java backends, set `networkaddress.cache.ttl` yourself in `java.security`.

3. **Detect failures faster, not just lower the TTL.** Use fast probing (every 10 seconds, which costs more), a 5 second timeout and 1 allowed failure. The FAQ says these settings can give failover in under 10 seconds after an endpoint is unhealthy and a query arrives. A TTL below 30 seconds adds query cost and does nothing against resolvers that use a minimum.
4. **Design so you don't depend on clients looking up DNS again.** Put one global entry point in front of the regions.
   - With **Azure Front Door** (HTTP), DNS returns a PoP address chosen from the client or resolver IP. Since May 2026 that is a unicast PoP VIP (an address of one site), not anycast.
   - Switching between regional origins happens behind the PoP. So a cached DNS answer stays valid when a region fails.
   - The **global (cross-region) Load Balancer** (TCP or UDP) gives one static anycast IP.
   - Front Door's probe tuning is covered in [Q151](#sa-m04/h-q151-probe-path-hides-a-failing-region-during-an-on-sale).
   - Keep Traffic Manager only as an outer backup if leaders want one.

**3. Key trade-offs**

- **Short connection lifetime.** More TLS handshakes and battery use. Measure the handshake cost before you go below a minute.
- **Fast probing.** A higher Traffic Manager bill and more probe load. It only speeds up detection, not caching.
- **Front Door.** One more hop, plus a WAF and a cache to manage, and a new dependency. In return, failover no longer depends on phones behaving well.
- **Backup host names in the client.** It works, but the app now has routing logic. Keep the list in remote configuration.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the TTL to 0?
>

> **Quick answer:** Then every lookup goes to Traffic Manager, which raises query cost and adds delay. It still does not help with open connections, runtime caches or resolvers that use a minimum. Fix detection, connection lifetime and the entry point instead.

> 🔗 **Go deeper:** [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [Traffic Manager: the phone book](#az-load-balancing/h-traffic-manager-the-phone-book)

### Q179. All endpoints Degraded yet traffic still flows

> **Scenario.** An insurer changes the Traffic Manager health check path. Both regional endpoints then show Degraded for a week. Traffic keeps going to both, and nobody is alerted. Why did traffic keep flowing? How do you monitor so this state can never hide a real outage?

> **The idea:** When every endpoint looks unhealthy, Traffic Manager still answers with them. Users carry on, but failover protection is gone, so alert on it.

#### Architectural answer

**1. Root cause / core challenge**

This is documented behaviour, not a bug. When **all** endpoints that could be used are Degraded, Traffic Manager does its "best effort" and answers as if they were all Online. The other choice would be to return nothing. So DNS kept answering, users kept working, and the dashboards looked fine.

The cost is hidden. For that week, **failover was turned off**. If one region had really failed, Traffic Manager would still have given out its address, because it could no longer tell healthy from broken. Learn names the usual causes: an access list that blocks the probes, or a wrong port, protocol or path.

A changed path fails in predictable ways:

- **The path is not deployed yet.** A 404 counts as a failure.
- **A redirect.** For example, `/healthz` redirects to `/healthz/`. Learn counts 301 and 302, and any 2xx code that you did not configure, as failures. By default only 200 is accepted.
- **A wrong host header** on a shared backend such as App Service. Without a custom header, the probe sends the endpoint's DNS name as the host.
- **The probe is blocked** by an NSG, firewall or WAF that does not allow the `AzureTrafficManager` service tag.

Nobody was paged because Traffic Manager is not an alerting system. The **Endpoint Status by Endpoint** metric existed, but no alert rule watched it.

How to prove it:

- `az network traffic-manager endpoint list -g rg-edge --profile-name tm-claims -o table` shows `endpointMonitorStatus` as Degraded for both endpoints.
- From outside Azure, run `curl -sv -H "Host: <probe host>" https://<endpoint>/<new path>`. Read the status code and any `Location` header.
- The metric history shows both endpoints at 0 since the change.

**2. Production architectural fix**

1. **Get detection working again now.** Fix the path, the expected status codes, the custom `Host` header or the allow list. Then confirm that both endpoints show **Online** and the profile status is Online. In pre-production, fail one region on purpose and check that Traffic Manager stops returning it.
2. **Alert on the health of each endpoint.** Split by `EndpointName`. Learn's alert guide uses an average below 0.5, so one unreliable probe location does not page anyone.

```bash
# Shape only — check the current docs
TM=$(az network traffic-manager profile show -g rg-edge -n tm-claims --query id -o tsv)
az monitor metrics alert create -g rg-edge -n tm-endpoint-degraded \
  --scopes "$TM" --severity 2 --window-size 5m --evaluation-frequency 1m \
  --condition "avg ProbeAgentCurrentEndpointStateByProfileResourceId < 0.5 where EndpointName includes *" \
  --action ag-network-oncall
```

3. **Treat "all endpoints down" as severity 1 (the most serious).** Add a second rule for when the average across the profile is 0 for 10 minutes. It means failover is off, even if users are fine.
4. **Watch the regions separately.** Add Application Insights availability tests that call each region's host name directly, not through Traffic Manager. Then you see a real outage even if the probe health is wrong either way.
5. **Check probe changes in CI.** The pipeline that changes `monitorConfig`:
   - first calls the new path on every endpoint, with the same host header, and requires an accepted status code before it applies the change;
   - after applying, checks `endpointMonitorStatus` until every endpoint is Online within a few minutes. If not, it undoes the monitor change.
6. **Design the probe for its job.** Use a special readiness path with no login, that returns 200 when the region can serve users. It must not be behind redirects or WAF rules, as in [Q151](#sa-m04/h-q151-probe-path-hides-a-failing-region-during-an-on-sale).

**3. Key trade-offs**

- **Best effort answers.** Users keep working even when probes are set up wrongly, which is a good default. The price is that failover stops without any message. So the alert is required.
- **Alert sensitivity.** Learn's 0.5 average avoids pages for one bad probe location, but it reacts more slowly. Use it together with the separate tests.
- **CI check.** It adds a few minutes to profile changes. That is a small price for a control that only matters on the worst day.
- **Nested profiles** (a profile inside a profile). These allow separate monitoring settings. Use them only if regions need different probe paths, because they add one more layer to debug.

#### Follow-up question and quick answer

> **Follow-up:** Would "Always serve traffic" have been safer during the change?
>

> **Quick answer:** No. It turns off health checks for that endpoint, so failover is off by design, and the status shows Unmonitored. Use it only for endpoints that Traffic Manager cannot probe, such as private addresses, and accept that they never fail over.

> 🔗 **Go deeper:** [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors) · [Traffic Manager as a fallback layer](#sd-multi-region/h-traffic-manager-as-a-fallback-layer)

### Q180. Routing EU tenants to EU regions only

> **Scenario.** An HR software company promises EU customers that their requests are handled only in EU regions, while US users go to US regions. Do you use Traffic Manager geographic routing, Front Door rules or customer-based routing in the app? What happens to a traveller or a company VPN user?

> **The idea:** The promise is about the **customer**, but DNS and edge routing only see a network location. Residency must be enforced where the tenant is known.

#### Architectural answer

**1. Root cause / core challenge**

The promise is about the **customer** (the tenant), but all three tools can only see a **network location**. And each one sees a different location:

- **Traffic Manager geographic routing** sees the source IP of the DNS query. That is usually the user's **resolver** (DNS server), or the client's subnet if the resolver sends EDNS Client Subnet (part of the client's address). The FAQ says it cannot guarantee the location is right. A public resolver in another country gives a different answer.
- **Front Door rules** can match the remote address with `GeoMatch`. That is the client IP, taken from the connection, or behind a proxy usually from `X-Forwarded-For`. Treat it as a routing hint, not a security control.
- Neither one knows which **tenant** the user belongs to.

So unusual cases break the promise:

- A German employee visiting New York uses a US resolver. Traffic Manager sends an EU tenant's request to a US region.
- A French company's VPN that reaches the internet in Virginia does the same for every employee.
- A US contractor working for an EU customer is sent to the US.

A second trap: geographic routing links each area to **one** endpoint and returns it "whether the endpoint is healthy or not". A careless **World** catch-all sends all other traffic to the US.

**2. Production architectural fix**

1. **Route by the tenant's home region.** Keep a small global list (tenant ID to EU or US, with no HR data). Give each tenant a regional host name, such as `acme.eu.hr.example.com`. After sign-in, the client uses the tenant's regional base URL. A traveller or VPN user is then routed by **who they work for**, not where their data leaves the network.
2. **Route by host name at the edge.** In Front Door, EU host names map to a route whose origin group has **only EU origins**. For example, use two EU regions for failover. US host names map to US origins. No origin group mixes areas, so even failover cannot cross the line.
3. **Enforce it in the application. This is the control that really decides.** Each regional stack rejects tenants whose home is not there, before it reads or writes anything:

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

4. **Use location only before you know the tenant.** A Front Door `GeoMatch` rule that changes the route can send anonymous traffic to a nearby origin. An example is the first login page. Home realm discovery (finding the user's organisation at sign-in) then redirects the user to the tenant's regional host name.
5. **If you keep Traffic Manager**, use nested profiles with two EU endpoints for the EU mapping. For an EU-only service, never map **World** to a US endpoint.
6. **Routing is not the same as data residency** (where data is stored and handled). Get each of these approved:
   - storage copies that stay inside the EU;
   - Log Analytics and Application Insights workspaces in EU regions, because telemetry (logs and metrics) contains personal data;
   - an **Allowed locations** policy on the EU management group;
   - access paths for support and emergencies (break-glass);
   - every background pipeline, queue and AI service that the request touches.

   Front Door ends TLS at a PoP chosen from the client's or resolver's IP. So a traveller's request is decrypted in the US. Whether that is "processing" is a legal question. Check Microsoft's EU Data Boundary documents for edge services. If the contract is strict, use a regional Application Gateway entry point for EU host names.

**3. Key trade-offs**

| Option | Strength | Weakness |
|---|---|---|
| Traffic Manager geographic | Simple, works with any protocol | Sees the resolver's location, not the user or tenant. No health failover per region without nested profiles |
| Front Door `GeoMatch` | Client IP, checked per request | Still location, not tenant. VPNs and travel break it |
| Tenant host names plus app check | Matches the contract. Travel does not break it | A tenant list to run. Moving a tenant between areas needs a migration |
| Regional entry point for EU | TLS never ends outside the EU | EU users lose the global edge, its caching and failover between PoPs |

#### Follow-up question and quick answer

> **Follow-up:** An EU customer buys a US company and wants its US staff on the same tenant. Where do they go?
>

> **Quick answer:** To the EU stack. The tenant's home decides, not the user's location, so US staff accept the delay across the Atlantic. If that delay is not acceptable, the honest answer is a second tenant based in the US, with an agreed limit on data sharing. It is not a routing exception.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Multi-region, tenancy and residency](#dp-interview-principal/h-multi-region-tenancy-and-residency)

### Q181. Foreign ISP resolvers misroute Indian users

> **Scenario.** An Indian online learning company uses Traffic Manager performance routing. Many users go to West Europe instead of Central India, which adds 150 ms. Their internet providers' DNS servers send lookups out from other countries. What is the root cause? Which routing method or edge design fixes it?

> **The idea:** Traffic Manager sees the user's **DNS resolver**, not the user. A far-away resolver can send users to a far-away region.

#### Architectural answer

**1. Root cause / core challenge**

Traffic Manager never sees the student. It only sees the **recursive resolver** (the DNS server that asks for the student). Performance routing looks up the *source IP of the DNS query* in its table of internet delays, and that IP is the resolver's.

Suppose a large ISP (internet provider) sends its DNS queries through resolvers in Europe. Then Traffic Manager correctly answers "West Europe is closest". It is closest to the resolver.

There is one way around this. Some resolvers add **EDNS Client Subnet (ECS)**, which carries part of the client's address. Then Traffic Manager also uses it for performance, geographic and subnet routing (FAQ, RFC 7871). These ISPs' resolvers clearly do not send it.

How to prove it:

- Turn on **Traffic View**. It groups queries by resolver IP and location, so European resolvers with a lot of Indian traffic stand out. Learn notes that Traffic View uses only the resolver IP, never ECS. That is exactly the view you want here.
- In the West Europe app logs, find the location of the real client address (`X-Forwarded-For`, or the TCP source behind Traffic Manager). Indian addresses there confirm wrong routing, not real European users.

**2. Production architectural fix**

First, reject the tempting fixes that do not work:

- **Geographic routing** uses the same resolver IP, so India is still "seen" as Europe.
- **Real User Measurements** (delay data sent by real users) improve the delay table for user networks. But routing still uses the resolver IP or ECS. Learn does not say that this fixes a foreign resolver, so don't promise it.
- **Front Door alone.** Since May 2026 Front Door uses **unicast** routing and chooses the PoP during DNS lookup. Learn warns that without the client's location in the query, it uses the *resolver's* location. A European PoP then picks the fastest origin from Europe, which is West Europe. You would only move the error.

What does work, in order:

1. **Handle the known resolvers now (subnet routing).** Make the parent profile use **Subnet** routing.
   - Link the resolver address ranges you found in Traffic View to a Central India endpoint.
   - Add one endpoint with no ranges, as the default, that points to your current performance child profile.
   - Subnet routing uses ECS when present, and the resolver IP if not. So those foreign resolvers now go to India.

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

2. **Choose the region in the app, where you see the real IP.** The first API call returns a suggested region, based on the client address. The mobile app and web client then call a regional host name directly, such as `in.api.example.com`. That name always points to Central India, with West Europe only for failover. This does not depend on any resolver.
3. **Use a global entry point that routes each connection, for stacks that can work at layer 4.** The **global (cross-region) Load Balancer** has a static anycast IP. It sends each *connection* to the nearest participating region, and Central India is one. It suits AKS or VM entry points behind regional Standard Load Balancers. It gives no WAF and no TLS handling, so the regional layer must provide them.
4. **Work with the resolver owners.** Ask the two or three biggest ISPs if their resolvers can send ECS, or connect to the internet in India. Learn's Front Door guidance gives the same advice: get the client subnet into the query, or put resolvers near users.
5. **Add a guardrail.** Alert when the share of Indian client IPs served by West Europe goes above a normal level. Review Traffic View again every month, because ISPs move resolvers.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Subnet rules | Works today, no client change | A list of ranges that goes out of date. May wrongly send non-Indian users of those resolvers to India |
| Regional host names in the app | Accurate, not affected by resolvers | A client release, more certificates and DNS names |
| Global Load Balancer | Uses the real client path, fast failover | Layer 4 only. WAF and TLS move to the regions |
| ECS from ISPs | Fixes the root cause | You cannot control it. Needs a privacy review |

#### Follow-up question and quick answer

> **Follow-up:** Would moving every Indian user to a public resolver that sends ECS fix it?
>

> **Quick answer:** For those users, yes. Traffic Manager and Front Door both use ECS when it is there. But you cannot control users' DNS settings, and company VPNs and secure web gateways use their own remote resolvers. So the regional host name in the app is still the reliable fix.

> 🔗 **Go deeper:** [Traffic Manager: the phone book](#az-load-balancing/h-traffic-manager-the-phone-book) · [Traffic Manager vs Front Door](#sd-networking/h-traffic-manager-vs-front-door)

### Q182. Plan B for a global Front Door outage

> **Scenario.** After a well-known global edge outage, an online shop's board asks for a backup plan in case Azure Front Door itself fails. Do you put Traffic Manager in front of Front Door and an Application Gateway path? What does it cost in certificates, caching, matching WAF rules and drills?

> **The idea:** A backup entry path adds parts that can fail and drift. It helps only if you keep it matched and practise using it.

#### Architectural answer

**1. Root cause / core challenge**

Front Door is the only entry point. So if it fails, you have a full outage, even if the origins are healthy. The board's concern is reasonable. But Learn's guidance starts with a warning: **in most situations you won't need this design**, and a badly run second path can *reduce* availability.

The real challenge is that plan B is a second product with its own TLS, WAF, routing, capacity and DNS setup. All of it must stay correct for months while it carries no traffic.

Prove you need it before you build it:

- **Put a price on the outage.** Revenue per hour at peak, times the expected hours of edge outage per year. Compare that with the yearly cost and engineering time of the second path.
- **Set the target.** Agree an RTO (recovery time objective, how fast you must recover) for "the edge is gone". Minutes means automatic detection. An hour means a manual switch is enough.
- **List what Front Door does today:** caching, rule sets, custom WAF rules, Private Link origins, managed certificates. For each one, decide if plan B must match it.

**2. Production architectural fix**

Use Learn's pattern. Its parts fit this scenario directly:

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

1. **DNS.** Host the DNS zone on Azure DNS. Point the apex (root domain) at the parent profile with an **alias record**, because a CNAME is not allowed at the apex.
   - The parent uses **weighted** routing with both endpoints set to **Always serve traffic**. Learn recommends turning off its monitoring and switching by hand.
   - The child profile uses performance routing with monitoring across the regional gateways.
2. **Certificates: bring your own.** Learn says Front Door managed certificates expect your CNAME to point straight at Front Door. That is no longer true, so issuing and renewal can fail. Put one certificate in Key Vault and attach it on Front Door *and* on every Application Gateway. Alert on expiry for each place (see [Q157](#sa-m04/h-q157-apex-certificate-fails-after-a-dns-provider-move)).
3. **Origins accept both paths, and only these.**
   - Front Door arrives over Private Link.
   - Application Gateway reaches the same origins through a private endpoint in its VNet.
   - Update the origin's checks, such as `X-Azure-FDID` and access restrictions. Then test that no third path has opened (see [Q155](#sa-m04/h-q155-locking-an-app-service-origin-to-one-front-door-profile)).
4. **Keep the two WAFs equal, in code.** Create both WAF policies from one source. DRS 2.2 is available on both products. But custom rules, rate limits and exclusions are written and counted differently, so tune and test each path separately. Never run plan B without a WAF. Learn advises against it, because attackers will find the unprotected path.
5. **Caching.** Application Gateway has no cache.
   - Suppose 85% of requests are cache hits (illustrative).
   - Then on failover, origins get about 1 ÷ (1 − 0.85) ≈ **6.7 times** their normal request load.
   - Either size the origins and the gateway minimum capacity for that (see [Q163](#sa-m04/h-q163-minimum-capacity-for-an-08-00-fivefold-surge)). Or use Learn's other pattern: a second CDN as the backup for content that relies on caching.
6. **Detection and switch.** Run test requests from the places where shoppers are, not from one region. The switch is one scripted command from the CLI, so it never depends on the portal:

```bash
az network traffic-manager endpoint update -g rg-edge --profile-name tm-parent \
  -n afd --type externalEndpoints --endpoint-status Disabled
```

7. **Practice.** With weighted routing you can always keep a small share, say 1% (illustrative), on plan B. Then certificates, WAF and capacity are tested every day. Do a full switch every quarter, and return to Front Door when it is healthy.

**3. Key trade-offs**

| Cost | What it means |
|---|---|
| Money | WAF_v2 gateways in every region, idle for most of the year, plus Traffic Manager queries |
| Operations | Every Front Door change needs the same change on plan B, and a test |
| Risk | You now also depend on Traffic Manager, and the chain of CNAMEs gets longer |
| Performance | Plan B has no TLS handling or caching at the edge, so more delay and origin load |

Choose a cheaper plan B, or none, when most traffic relies on caching, or the business accepts a rare outage of about an hour.

#### Follow-up question and quick answer

> **Follow-up:** What if Traffic Manager is the part that fails?
>

> **Quick answer:** Resolvers keep cached answers for the TTL time, so short problems are covered. For a long outage, keep a runbook that points the apex alias record in Azure DNS straight at Front Door, or at a regional gateway. Practise it like the main switch.

> 🔗 **Go deeper:** [Traffic Manager as a fallback layer](#sd-multi-region/h-traffic-manager-as-a-fallback-layer) · [Chaining: when Front Door to Application Gateway is right, and when it's waste](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste)

### Q183. Automatic failback loses two hours of orders

> **Scenario.** A manufacturer uses Traffic Manager to fail over its supplier website from on-premises to Azure. When the on-premises site recovered, Traffic Manager switched back by itself. Two hours of orders written in Azure were then missing on-premises. What design mistake caused this? How do you control failback?

> **The idea:** DNS failback follows health checks, not data. A server can answer the probe before it has the orders written elsewhere.

#### Architectural answer

**1. Root cause / core challenge**

Traffic Manager routes on **probe health, not on the state of the data**. With priority routing, Learn says the first *available* endpoint is always returned. It keeps probing a degraded (unhealthy) endpoint and "brings it back into rotation" as soon as the probe passes.

So when the on-premises web server (IIS) answered 200 again, DNS started giving out the on-premises address again. Nobody decided to fail back. The probe did.

The data layer was never told. Replication (copying data) went one way, from on-premises to Azure. During the outage, the Azure copy became writable and took two hours of orders.

Nothing copied them back. Failback sent suppliers to a database that had stopped two hours earlier. Because of DNS TTLs and open connections, both sites took writes for a while. So the two copies became different in both directions.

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

- The **Endpoint status by endpoint** metric shows the on-premises endpoint going back to 1 at the minute of failback.
- **Queries by endpoint returned** shows the answers switching back.
- In the data, list order IDs created in Azure between failover and failback that are not on-premises. Also check for **ID collisions** (the same ID used twice). If both sites number orders on their own, one order number may now mean two different orders.

**2. Production architectural fix**

1. **Fix the data now.** Stop writes in Azure. Export the orders that exist only in Azure for that time. Send them again to on-premises through the normal order API. Use a business key so that sending twice does no harm. Fix ID collisions by hand and tell the affected suppliers.
2. **Make failback a human decision.** When the on-premises endpoint status drops, an alert starts the failover runbook. It also **disables** that endpoint. Learn says a disabled endpoint is not probed and not returned, so recovery cannot pull traffic back.

```bash
# Run as the last step of failover: on-premises cannot come back on its own
az network traffic-manager endpoint update -g rg-portal --profile-name tm-supplier \
  -n onprem --type externalEndpoints --endpoint-status Disabled
```

3. **Make the probe check the data role too.** The on-premises `/health/ready` returns 200 only when that site holds the **writable primary role** for the database. Even if someone enables the endpoint too early, it stays out until the data role moves.
4. **Fix the copy direction.** After failover, Azure is the primary. Set up copying from Azure back to on-premises before any failback. If your database cannot reverse the direction, plan to export and import only the changes. Check what your database supports.
5. **Write the failback runbook:**
   - confirm on-premises is stable;
   - copy data back until the delay is zero;
   - stop writes for a short time, with a maintenance message on screen;
   - check row counts and checksums;
   - move the primary role to on-premises;
   - enable the on-premises endpoint and disable Azure;
   - wait for the TTL and for open connections to finish, then allow writes again.
6. **Add guardrails.** Use order IDs that are unique everywhere, such as GUIDs or IDs that start with the site name. Add **write fencing**: a site without the primary role rejects writes with 503. Practise failover *and* failback twice a year.

**3. Key trade-offs**

- **Manual failback.** The portal stays on Azure longer. This costs more and adds delay to on-premises systems. In return, you lose no data without knowing it.
- **Stopping writes.** The portal is read-only for a few minutes at each failback. Suppliers accept this much better than lost orders.
- **Probe that checks the data role.** It stops an early failback. But a bug in the check can keep a healthy site out, so alert on "healthy but not primary".
- **Active-active** (both sites take writes). No failback at all, but you need rules to solve conflicting orders. That is rarely worth it for one portal.

#### Follow-up question and quick answer

> **Follow-up:** Should failover be manual too?
>

> **Quick answer:** For a site that takes writes, detection should be automatic, and promotion to primary should be fenced (the old primary blocked). On-premises may only be cut off from the network and still taking local writes. Then automatic failover creates the same split brain (two sites both acting as primary) in the other direction. Automate the alert and the runbook. Let the on-call person confirm the old primary is blocked before promotion.

> 🔗 **Go deeper:** [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days)

## API Management topology: tiers, workspaces and the self-hosted gateway (Q184–Q192)

**API Management** is a gateway in front of your APIs. These cases help you choose its tier and layout.

### Q184. Premium classic or Premium v2 at 6,000 RPS

> **Scenario.** A finance company is building a new multi-region API platform for 6,000 RPS with private backends. Do you choose API Management Premium (classic) or Premium v2? How do networking, scaling, multiple regions and missing features affect the choice? What would make you review it in a year?

> **The idea:** Start from the must-haves and see which tier lacks which. A newer tier can be simpler yet miss a feature you need, such as multi-region.

#### Architectural answer

**1. Root cause / core challenge**

Each of the two tiers fails part of the requirements. **Premium (classic)** is the only tier with built-in **multi-region deployment**, but its VNet injection (placing the service inside your network) is the older and heavier model.

**Premium v2** (GA November 2025) has simpler networking and more units. But Learn lists **multi-region deployment as not available** in the v2 tiers. So the real question is: one instance spread over regions, or one instance per region that you connect yourself?

Facts that shape the answer, from Learn's tier comparison and v2 overview:

| | Premium (classic) | Premium v2 |
|---|---|---|
| Multi-region | Yes, gateways only. Management plane (configuration and portal) stays in the primary region | No. One region per instance |
| Scale units | 12 per region | 30 |
| VNet | Injection, external or internal mode | Simpler injection or integration, chosen at creation, cannot switch |
| Inbound private endpoint | Yes. But Front Door Private Link needs a classic instance in public mode | Yes |
| Self-hosted gateway (runs on your own servers) | Yes | No |
| Backup and restore, static IP, DDoS Protection, Git config | Yes | No |
| Availability zones, workspaces | Yes | Yes |

For capacity, Learn says the throughput per unit is only an estimate for rough planning, not a limit. Load test your own mix of policies. Learn's rule is to add units when capacity stays above **60–70%** for about 30 minutes. Illustrative:

- One unit carries 1,000 RPS of your traffic at 65% CPU.
- Then each region needs **6 units** to carry all 6,000 RPS alone after a failover.
- Both tiers can do that.

**2. Production architectural fix**

**My default for a new system is Premium v2, one instance per region, unless a firm requirement forces classic.**

1. **Deploy two separate Premium v2 instances**, one per region, each **injected into a VNet**. Give each its own subnet delegated to `Microsoft.ApiManagement/service`. Learn's minimum is /27 and it recommends /24. A /25 already reaches the 30 unit limit. Backends stay private in peered spoke networks.
2. **Put Front Door Premium in front, with a Private Link origin to each gateway** (subresource `Gateway`). Learn limits each Front Door regional Private Link cluster to **7,200 RPS per profile**. After a failover, all 6,000 RPS go through one cluster, which leaves only 20% spare. So give each instance a second origin that uses a different Private Link region.

```bash
# Shape only — check the current docs
az afd origin create -g rg-edge --profile-name afd-api --origin-group-name apim \
  --origin-name apim-uks --host-name apim-uks.azure-api.net \
  --origin-host-header apim-uks.azure-api.net --priority 1 --weight 500 \
  --enable-private-link true --private-link-location uksouth \
  --private-link-resource $APIM_UKS_ID --private-link-sub-resource-type Gateway \
  --private-link-request-message "afd-api"
```

3. **APIOps (API settings managed in Git) is the source of truth.** Every API, policy, product and named value is deployed to both instances from Git. This also replaces the missing backup and restore. Rate limit counts are kept per gateway in both tiers: Learn says classic multi-region also counts per region. Design quotas per region, or keep quota counts in a shared store.
4. **Plan for identity being duplicated.** Subscription keys, developer portal users and products now exist twice. Use OAuth with `validate-jwt` (token check) instead of subscription keys, so there is nothing to keep in step.
5. **Add guardrails.** Alert on **CPU Percentage of Gateway** above 65% for each instance. Practise emptying one region every quarter.

**Choose Premium (classic) instead when** you need any of these:

- the self-hosted gateway for on-premises or other clouds;
- one developer portal and one set of keys for all regions;
- static IPs for partner allow lists;
- backup and restore required by a regulator.

Then accept internal mode with your own routing between regions, and a control plane tied to the primary region.

**3. Key trade-offs**

- **Two v2 instances.** Two control planes, so no single management region. But you keep twice the configuration in step.
- **Classic multi-region.** One configuration and one portal, but management lives in one region. Infrastructure changes also take longer, and Learn notes classic autoscale can take about 30 minutes.

**What would make you look again in a year:**

- multi-region or the self-hosted gateway arrives in Premium v2 (Microsoft says both are planned, with no date);
- a tool to move from classic to v2;
- Premium v2 reaches the regions you want;
- changes to Front Door's Private Link limits.

#### Follow-up question and quick answer

> **Follow-up:** Can you start on classic Premium and move to Premium v2 later?
>

> **Quick answer:** Learn says there is no automatic migration from classic to v2 today. So it would be a new instance plus a switch over. That is only cheap if APIOps already holds all the configuration, and clients use OAuth, not keys tied to one instance. Build that habit from the first day, whichever tier you choose.

> 🔗 **Go deeper:** [Q29. Which API Management tier would you choose for HorizonCloud, and what changed with the v2 tiers?](#azs-interview-tier2/h-q29-which-api-management-tier-would-you-choose-for-horizoncloud-and-what-changed-with-the-v2-tiers) · [Azure API Management](#azs-integration/h-azure-api-management)

### Q185. Standard v2 at its scale ceiling on Black Friday

> **Scenario.** A clothing shop's API platform on API Management Standard v2 reaches its maximum scale units on Black Friday. Gateway latency rises from 20 ms to 900 ms. What can you do in the next hour? What do you change before next year?

> **The idea:** A gateway tier has a maximum number of units. Once full, requests queue and fail, so reduce the work and plan the tier early.

#### Architectural answer

**1. Root cause / core challenge**

Standard v2 allows at most **10 units** (Learn). When they are full, Learn says API Management does not slow callers down gently. It behaves "like an overloaded web server": requests wait in a queue, delay grows, connections drop and requests time out.

The service limits page adds that protection of gateway capacity can also return 429s. So the 900 ms is waiting inside the gateway. You have only two options left: **less work per request** and **fewer requests reaching it**.

Gateway CPU does not depend only on the number of requests. Learn lists the causes: complex transformation policies, TLS handshakes on new connections, large bodies, and **slow backends**, because slow responses hold resources longer.

How to prove it is the gateway and not the backends:

- **CPU Percentage of Gateway** (the v2 metric, Max and Avg) stays near 100% at 10 units.
- In `ApiManagementGatewayLogs`, the gateway's own time is about `TotalTime − BackendTime`. Find which operations use it:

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

1. **Drop low-value traffic before it reaches API Management.** At Front Door, add WAF custom rules that limit or block less important routes. Examples are recommendations, analytics pings and wish list sync. Set the policy's custom block response to a 429 or 503 that clients already retry on (shape only — check the current docs). Dropping at the edge uses no gateway CPU at all. A `rate-limit-by-key` inside API Management still uses CPU for every rejected call.
2. **Cache the popular reads.** GETs for catalogue, price and stock level are usually most of the traffic.
   - At Front Door, cache them for 30–60 seconds (illustrative) with a narrow cache key (see [Q152](#sa-m04/h-q152-stale-european-prices-after-a-successful-purge)). Those requests then never reach API Management.
   - Inside API Management, `cache-lookup` and `cache-store` use the built-in cache (1 GB on Standard v2). Learn warns that this cache can lose data at any time, so keep a rate limit behind it.
3. **Reduce the work per request.** Turn off body logging and detailed tracing for the day. Lower Application Insights sampling. Pause heavy transformation policies where clients can accept the raw data.
4. **Protect checkout.** Give checkout and payment operations their own `rate-limit-by-key` limits, and never drop them. Set short backend timeouts, so a slow backend cannot hold gateway resources.
5. **Do this only if your APIOps pipeline can build an instance in minutes.** Create a second Standard v2 instance and deploy only the checkout API to it. Send `/checkout/*` there with a Front Door route. Learn says v2 instances deploy in minutes. But a pipeline never tested before, on Black Friday, can cause a new outage.

Changing tier will not help in this hour. Learn documents changing tier in place only between Basic v2 and Standard v2. So moving to **Premium v2** (30 units) means a new instance. Check the current docs before you depend on any other way.

**Before next year:**

1. **Measure capacity per unit** with a load test of your real policy mix. Size for peak using Learn's **60–70%** rule: on Standard v2, peak traffic should use no more than about 60–70% of what 10 units can carry.
2. **Split or move up.** Either split by business area (catalogue, checkout, partner) over several Standard v2 instances behind Front Door. Or build a Premium v2 instance and move to it with APIOps. Premium v2 also brings availability zones and workspace gateways, so checkout gets its own capacity.
3. **Add units before the peak.** Schedule the scale-out for the day before. Also run a load test in October with data like production.
4. **Add guardrails.** Alert at 65% gateway CPU for 20 minutes, as in Learn's example. Add a "units at maximum" alert that pages a person.

**3. Key trade-offs**

| Action | Gain | Cost |
|---|---|---|
| Dropping traffic at the edge | CPU relief at once | Some features stop. You need a priority list agreed before |
| Caching at edge and gateway | Much less load | Prices can be old. Cache key mistakes are seen by customers |
| Several Standard v2 instances | Kept apart, cheaper than one big tier | More instances, keys and pipelines |
| Premium v2 | 30 units, zones, workspace gateways | Higher fixed cost, and a move to a new instance |

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on autoscale and set the maximum higher?
>

> **Quick answer:** Autoscale cannot pass the tier's limit of 10 units, and adding units takes time while the queue grows. It helps you reach 10 units sooner, not go above them. The lasting fixes are fewer requests at the gateway, a bigger tier, or more instances.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [API Management response caching](#sd-caching/h-api-management-response-caching) · [Gateway: API Management policies](#sd-resilience/h-gateway-api-management-policies)

### Q186. One global policy edit takes down 30 teams

> **Scenario.** A bank's 30 product teams share one API Management instance. One team's change to the global policy took every API down for 25 minutes. Do you split into several instances, use workspaces or federate with APIOps (manage API settings through code)? How do you control the result?

> **The idea:** A **global policy** runs for every API, so one bad edit affects everyone. Separate who can change what, and test changes before they reach all.

#### Architectural answer

**1. Root cause / core challenge**

The global (all APIs) level is at the top of a five-level chain: global, workspace, product, API, operation. Every lower level that includes `<base/>` (run the parent policy), as Learn recommends, runs the global policy first. So all 30 teams shared one XML document. Learn says configuration normally reaches the gateways in under 10 seconds. Nothing stood between "saved" and "every API".

The deeper problem is permissions. A product team that can edit the global policy almost certainly has **API Management Service Contributor**, the role Learn calls a "super user". The engineer used the access that the platform gave them.

Workspaces (separate areas for teams inside one instance) would not have stopped this by themselves. Learn says workspace gateways "execute the full policy chain, including the service-level global policy". Workspaces separate **administration** and **runtime capacity**. They do not separate the global level.

How to prove it:

- In the Activity Log, find the change to the service-level policy resource (`Microsoft.ApiManagement/service/policies`), with who did it and when.
- In `ApiManagementGatewayLogs`, failures start in the same minute on every API, and `LastErrorScope` points to the global level:

```kusto
ApiManagementGatewayLogs
| where TimeGenerated between (datetime(2026-12-01 09:50) .. datetime(2026-12-01 10:30))
| where IsRequestSuccess == false
| summarize failures = count(), apis = dcount(ApiId)
    by bin(TimeGenerated, 1m), LastErrorScope, LastErrorReason
```

**2. Production architectural fix**

1. **Reduce the damage.** Publish the last good global policy from Git again, and freeze changes at global level. If much of the 25 minutes went on finding the old XML, then Git was not yet the source of truth.
2. **Use workspaces, not 30 instances.** Put the teams into business workspaces, such as payments, cards and lending. Learn lists workspaces in Basic v2, Standard v2, Premium and Premium v2. **Workspace gateways**, which give separate runtime capacity, exist only in **Premium and Premium v2**. [Q184](#sa-m04/h-q184-premium-classic-or-premium-v2-at-6-000-rps) compares those two tiers.
3. **Place gateways by how critical the work is.** Learn's advice:
   - Give each business-critical workspace, such as payments, its own workspace gateway.
   - Spread the others over **at least two** shared gateways.

   A gateway takes up to 30 workspaces, must be in the primary region, and has no custom host name or inbound private endpoint. Put Application Gateway or Front Door in front. That adds your host name, and lets you move a noisy workspace to another gateway.
4. **Use separate instances only for firm boundaries:** a separate regulated area, a network setup that one instance cannot support, or features that workspaces lack. Learn lists self-hosted gateways, external cache, credential manager and MCP servers among the missing features. Defender for APIs also does not cover workspace APIs.
5. **Redesign the roles (RBAC).** Remove Service Contributor from product teams. Give them **API Management Workspace API Developer** or **Workspace API Product Manager** at workspace level, plus the matching service-level role that Learn requires. Platform admins get Service Contributor only through PIM (temporary, approved access).
6. **Make APIOps (changes through Git and a pipeline) the only way to write.** Use APIOps CLI (`extract`, then `publish`). The older toolkit had separate Extractor and Publisher programs.
   - Make the platform team the owner of the global policy file in CODEOWNERS, with two approvers.
   - Check each release with `apiops publish --dry-run`, then move the same commit through each environment. Learn notes that workspace child overrides are not applied at publish yet.
7. **Test global changes on a small part first (canary).** Learn suggests using `choose` on `context.Deployment.Gateway.Id` to behave differently per gateway. Use it to apply a global change on one low-risk workspace gateway first:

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

8. **Add guardrails.** Assign the built-in Azure Policy `API Management policies should inherit parent scope policies using <base/>`. Alert on any global policy change not made by the pipeline identity. Keep the global policy small.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Workspaces with shared gateways | One portal, central control, cheap | Capacity is shared. The global level still covers everything |
| Separate workspace gateways | Each business area runs apart | Extra cost per gateway, fewer regions, no custom host names |
| Separate instances | Fully apart, including the control plane | Many portals and key sets, and base settings that become different over time |

#### Follow-up question and quick answer

> **Follow-up:** Why not give each of the 30 teams its own Standard v2 instance and be done with it?
>

> **Quick answer:** That separates everything, including the control plane. But you get 30 developer portals, 30 sets of keys and 30 copies of the security base settings, which become different over time. Choose it only when teams have separate users and do not need to find each other's APIs. For a bank, one well-run instance with workspaces is usually better, plus a second instance for a truly separate regulated area.

> 🔗 **Go deeper:** [Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk) · [Policy as code: rules in a repository, with a pipeline](#ea-governance/h-policy-as-code-rules-in-a-repository-with-a-pipeline) · [PIM: Owner on request, not on payroll](#az-governance-policy/h-pim-owner-on-request-not-on-payroll)

### Q187. Primary region outage freezes the management plane

> **Scenario.** A multi-region API Management Premium setup loses its main region. Gateways in other regions keep serving traffic. But for three hours nobody can publish a policy fix, change a subscription key or add a partner. What depends on the management layer (control plane)? How do you design around it?

> **The idea:** The **gateway** serves traffic and the **control plane** changes settings. Extra regions copy the gateway, but not the control plane.

#### Architectural answer

**1. Root cause / core challenge**

Classic Premium with several regions copies **only the gateway**. Learn says clearly that the management plane (the part where you change settings) and the developer portal stay in the primary region, where you first deployed.

If the primary region goes down, both are unavailable. Secondary regions "continue to serve API requests by using the most recent gateway configuration".

Each task in the scenario is a change through the management plane: publish a policy, create a new key, add a user or subscription. So the platform worked as documented. The design wrongly treated "the gateway is up" as "the service is up".

Side effects that surprise teams:

- **Capacity cannot change.** Learn says autoscaling applies only to the primary region. Adding units to a secondary is a management action, so you cannot do it during the outage.
- **Recent changes can be lost.** Changes reach the regions in about 10 seconds. So a change made just before the outage may never arrive.
- **State stays in each region.** Rate limit counters and the internal cache are not copied between regions.

How to prove it:

- Azure Resource Manager calls (`az apim show`, any API update) fail or time out.
- Azure Service Health shows the incident in the primary region.
- At the same time, `ApiManagementGatewayLogs` shows successful requests with `Region` set to the secondary.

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

1. **Set two RTOs** (recovery time objectives). Write one for the data plane (traffic), near zero for gateways, and a separate one for the control plane (changes). Without a design, the control plane RTO equals the time Microsoft takes to recover the region, which you cannot predict.
2. **Move daily tasks away from API Management's control plane.**
   - **Adding partners:** move partners to Entra ID client credentials (app sign-in). API Management checks the token and the partner's role claims. Then adding a partner means an app registration and a role in Entra ID, which does not depend on your primary region.
   - **Removing access:** remove the role or turn off the service principal (app identity) in Entra ID, with no change in API Management.
   - **Request limits:** limit each partner by the token's `azp` claim (which app is calling), so this also needs no change in API Management.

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

3. **Keep emergency controls in front.** Front Door's WAF and rules engine do not depend on your primary region. Use them to block an abusive client, turn off a broken route, or block a leaked subscription key by matching its header value. [Q182](#sa-m04/h-q182-plan-b-for-a-global-front-door-outage) covers a failure of Front Door itself.
4. **Give the secondary regions extra capacity** for the full load, because you cannot add units during the outage.
5. **Build a backup control plane.** Choose one:
   - **Warm:** a second, separate instance in another region, published by the same APIOps pipeline on every merge. Give it the minimum units and make it a lower priority Front Door origin. It has its own management plane and portal. Its keys are different, but step 2 makes that harmless.
   - **Cold:** scheduled classic backups, restored into a new instance. A backup includes users and subscriptions, so keys are kept. But backups expire after 30 days, and v2 tiers have no backup and restore. Creating a classic instance is slow: Learn says 30–40 minutes to create a Developer tier instance in a VNet. Expect an RTO of hours, and test it.
6. **Write the runbook and practise it.** Name who decides that the control plane is lost, and the trigger, for example 30 minutes without Azure Resource Manager (illustrative). Every quarter, publish to the backup and send a small share of traffic to it.

**3. Key trade-offs**

- **Accept the dependency.** It costs nothing. But you have no fixes, keys or new partners for as long as the region is down. That is fine for internal APIs that change slowly.
- **Entra ID first for identity.** It removes most needs for the control plane. It costs partner migration work and changes how you measure usage.
- **Warm backup or restore from backup.** The warm instance recovers fastest but adds a fixed cost and a second portal. Backups are cheap, but recovery takes hours and only classic tiers have them.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just make a secondary region the primary during the outage?
>

> **Quick answer:** I don't know of a documented action for this. I mean moving the management plane to a secondary region during an outage. Learn describes the primary as fixed to where you first deployed, so check the current docs. Treat recovery of the primary as Microsoft's job. Design so you don't need it: Entra ID for identity, Front Door for emergency controls, and a backup instance for configuration.

> 🔗 **Go deeper:** [Control plane vs data plane for operations](#az-ops-hybrid/h-control-plane-vs-data-plane-for-operations) · [The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof) · [Azure API Management](#azs-integration/h-azure-api-management)

### Q188. Portal and management endpoint exposed through Application Gateway

> **Scenario.** An insurer runs API Management in internal VNet mode behind Application Gateway. A security tester reaches the developer portal and management address from the internet through the gateway. How do you expose only the gateway host name? What do you check in listeners, paths and DNS?

> **The idea:** Internal mode hides API Management, but the gateway in front decides what is public again. Publish only the host name callers need.

#### Architectural answer

**1. Root cause / core challenge**

Internal mode makes API Management private. Application Gateway then decides what becomes public again. The exposure usually comes from one of three setups:

- **The tutorial was copied completely.** Learn's integration article on purpose publishes three host names on **public listeners**: gateway, developer portal and management endpoint. Each has its own probe and rule. Teams use it as a template.
- **A catch-all public listener.** A **basic** listener on the public frontend accepts any host name. The backend pool is the API Management private VIP (virtual IP), and the backend settings keep the host header. Learn notes the gateway also uses the incoming host as the SNI by default. An attacker sends `Host: portal.<domain>` to the public IP, and API Management serves the portal, because it routes by host name. [Q170](#sa-m04/h-q170-new-tenant-hostname-lands-on-another-tenant-s-pool) covers the priority problem with basic listeners.
- **The gateway host name exposes everything.** Even with one listener, internal-only APIs on the same host name can be reached unless you limit paths.

The management host name is the **direct management API** (`<service>.management.azure-api.net` or its custom name). Learn says it was retired on **15 March 2025** and should be turned off. Real administration goes through Azure Resource Manager and never needs your gateway.

DNS does not control access. An attacker does not need public DNS to send a made-up `Host` header to your IP.

How to prove it:

```kusto
AGWAccessLogs
| where TimeGenerated > ago(30d)
| summarize hits = count(), ips = dcount(ClientIp)
    by ListenerName, RuleName, OriginalHost, BackendPoolName
| order by hits desc
```

Any public listener that serves a host other than `api.<domain>` is the problem. Confirm from outside with `curl --resolve portal.<domain>:443:<public-ip> https://portal.<domain>/`.

**2. Production architectural fix**

1. **Close it now.** Delete the public listeners and rules for the portal and management host names. Keep listeners on the private frontend if staff need the portal inside the company. Turn off the direct management API if it is still on.
2. **Allow only one host name on the public side.**
   - Use one **multi-site** HTTPS listener for `api.<domain>`, with SNI required. Have no basic listener on the public frontend.
   - In the backend settings, set **host name override** to `api.<domain>`. Then a faked host header cannot reach another API Management endpoint.
   - Attach a WAF policy to this listener that blocks any other host:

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

3. **Limit paths.** Publish only the external API path prefixes. Use a path-based rule, or a WAF rule that blocks any `RequestUri` outside an allow list such as `/partner/claims/v1/`. Keep internal APIs on a separate host name that only a private listener serves.
4. **Split DNS.**
   - Public DNS holds only `api.<domain>`, pointing to the gateway's public IP.
   - The private DNS zone holds the gateway, portal and management names, pointing to the API Management private VIP or the gateway's private frontend.
   - Remove any old public records.
5. **If partners need the portal,** give it its own listener and WAF policy. Then rule exclusions for the portal do not weaken the API listener. Learn lists rules that break the portal, such as 942200. Use Entra External ID sign-in, and never publish management.
6. **Add guardrails.**
   - A pipeline test that sends the portal and management host headers to the public IP and expects 403.
   - A policy check that flags public listeners whose host name is not on an allow list.
   - Test again after every gateway change.

**3. Key trade-offs**

- **Host name override.** It stops faked hosts. But redirects and cookies must use the API host name, which is fine for APIs and wrong for the portal.
- **Path allow list.** It is strict, but each new external API needs a gateway change. Automate the change from APIOps data.
- **Separate portal listener.** Partners keep self-service, but you get a second place that attackers can try, which you must tune and monitor.
- **No public portal at all.** This is the safest choice. Add partners through an internal or partner network channel instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not just remove the portal and management records from public DNS?
>

> **Quick answer:** DNS hides names. It does not enforce anything. The tester can send any host header to the gateway's public IP. Only the set of listeners, the backend host override and a WAF host check decide what can be reached.

> 🔗 **Go deeper:** [Application Gateway v2: the regional reverse proxy](#az-load-balancing/h-application-gateway-v2-the-regional-reverse-proxy) · [The gateway: APIM as a policy enforcement point](#sec-zero-trust/h-the-gateway-apim-as-a-policy-enforcement-point) · [Q20. How do Private DNS zones make private endpoints work, and what is the split-horizon DNS trap?](#az-interview-tier2/h-q20-how-do-private-dns-zones-make-private-endpoints-work-and-what-is-the-split-horizon-dns-trap)

### Q189. Does a six-person team need API Management

> **Scenario.** A software team of six asks if it needs API Management at all. Front Door and code inside the app already handle sign-in checks, rate limits and versions for 40 endpoints. What do you advise? When is a separate gateway worth its cost and delay?

> **The idea:** API Management mainly helps you manage the **users** of your APIs. If you don't need that yet, its cost and delay may not pay off.

#### Architectural answer

**1. Root cause / core challenge**

This is a decision about the cost of owning something, not a fault. API Management mainly helps you **manage the users of your APIs**: products, subscriptions, limits per user, a developer portal, versions and revisions, and shared policies over many backends.

A small team with one codebase and its own clients may need none of that yet. It would pay a fixed unit cost, add a hop and learn a new service to run.

But "Front Door plus middleware already does it" hides two gaps that you should check:

- **Request limits are not per customer.** Learn says the ASP.NET Core rate limiter counts **in each app instance**. Three instances at 100 per minute allow 300. Front Door WAF rate limits count per socket IP and **per edge location**, and are only approximate below about 200 requests per minute. Neither one gives "tenant X gets 10,000 calls a day".
- **Keeping services the same depends on discipline.** Sign-in checks, versioning and limits are written again in each service. Six people can keep them the same. Fifteen people with two technology stacks usually cannot.

How to decide with data, not opinion:

- Count the different external users of your APIs. Ask if they need to get keys and docs by themselves.
- List the policies that are copied across services.
- Measure the delay a gateway would add, with a two week trial. In `ApiManagementGatewayLogs`, `TotalTime − BackendTime` is the gateway's own time. Don't accept anyone's guessed number, including Microsoft's.

**2. Production architectural fix**

**My advice today: don't add API Management. Strengthen what you have, and agree in writing on the signals that would make you add it.**

1. **Strengthen the edge.**
   - Keep Front Door WAF rate limit rules per IP against abuse.
   - Front Door Premium also offers JWT (token) checks through an authentication policy. It is in public preview, so don't use it for production sign-in yet.
2. **Put the middleware in one place.** Ship one internal package with the JWT checks, the `Asp.Versioning` rules, problem details (a standard error format) and the rate limit policy. Then every service behaves the same.
3. **Make request limits real.**
   - For quotas per tenant, keep counters in a shared store, such as Redis, with the tenant as the key.
   - Or accept limits per instance, and write down that the real limit is the configured limit times the number of instances.
4. **Publish an OpenAPI contract (API description) per version** and check for breaking changes in CI. This is the part of API governance you need now.
5. **Agree the signals.** When one happens, add API Management:

| Signal | Why a gateway is then worth it |
|---|---|
| External developers or partners need to sign up by themselves | Developer portal, products and subscriptions |
| Quotas, price tiers or billing by usage per customer | `quota-by-key` and analytics per subscription |
| A second team or technology stack, or APIs from a bought company | One policy layer instead of writing it many times |
| Changing messages: SOAP to REST, combining calls, mock answers, revisions | Policy and revision features |
| Shared AI model (LLM) backends that need token limits | AI gateway policies such as `llm-token-limit` |
| A regulator wants one audited entry point | Central logs and policy |

6. **Plan how to add it now, so it is cheap later.**
   - Start behind Front Door on **Standard v2**. Learn calls Basic v2 a development and test tier, although it has an SLA.
   - Manage it with APIOps from the first day.
   - Move rate limits and versioning into policies only when a user of the API needs that.

No prices here. Estimate the units on the [pricing page](https://azure.microsoft.com/pricing/details/api-management/) for your region. Compare that with the weeks of engineering time it would take to build a portal and quota system yourself.

**3. Key trade-offs**

- **Stay as you are.** Cheapest and fewest hops, but the team must manage API users in its own code.
- **API Management now.** You can manage API users from the first day. The costs are fixed spending, an extra delay you must measure, and one more system for six people to run.
- **Build your own portal and quotas.** It looks cheap, but becomes the expensive choice once partners arrive.
- **Choose differently** if the first large customer requires, by contract, keys per client, quotas and a portal. Then the signal has already happened.

#### Follow-up question and quick answer

> **Follow-up:** The CTO worries that API Management becomes a single point of failure. Is that fair?
>

> **Quick answer:** It is a new dependency on the request path. So it must be zone-redundant (Learn's reliability guide lists zone support for Standard v2, Premium v2 and Premium), have spare capacity and be monitored like any other layer. You keep the option to route around it with Front Door in an emergency, and you practise that route. A single point of failure comes from how you design, not from the product.

> 🔗 **Go deeper:** [What to offload, and what never to offload](#dp-gateway-bff/h-what-to-offload-and-what-never-to-offload) · [Rate limiting inside a service](#services-gateways/h-rate-limiting-inside-a-service) · [Q33. What should you offload to API Management (auth, TLS, rate limiting), and what must stay in the services?](#dp-interview-senior/h-q33-what-should-you-offload-to-api-management-auth-tls-rate-limiting-and-what-must-stay-in-the-services)

### Q190. Self-hosted gateways restart empty after a WAN outage

> **Scenario.** A manufacturer runs the API Management self-hosted gateway on Kubernetes at each plant. After a three-day network outage, restarted pods came back with no settings and refused all traffic. This stopped the production line. Why, and how do you design for working while offline?

> **The idea:** A self-hosted gateway keeps serving its last settings while running. To restart during an outage, it also needs a local backup of them.

#### Architectural answer

**1. Root cause / core challenge**

The self-hosted gateway is an API Management gateway that runs on your own servers. It is designed to keep working with its last settings, but only for pods that keep running. Learn describes two modes:

- **Without configuration backup:** running gateways keep serving from a copy in memory, but stopped gateways "won't be able to start".
- **With backup:** a stopped gateway starts from the copy that it saved to a persistent volume (disk that survives restarts).

The plants ran without backup. Over 72 hours some pods restarted: a node reboot, an eviction, a liveness kill or a rollout. Each came back empty. The readiness probe on `/status-0123456789abcdef` kept it out of service, and the production line stopped.

Three side links make this worse:

- **Downloading images needs the WAN** (the wide area network link to Azure). Pods pull from `mcr.microsoft.com`. A pod moved to a node that does not have the image cannot even start. Learn's production page says the YAML from the portal uses the `latest` tag, and with that tag Kubernetes pulls the image every time by default.
- **The token expires.** The default access token lasts at most **30 days**. If it expires during or just after the outage, Learn says "the gateway loses connectivity" when the WAN returns. So the outage continues after the WAN is back.

How to prove it:

- `kubectl describe pod` shows the restart reasons and any `ImagePullBackOff`.
- The logs show failures to reach the configuration endpoint.
- The deployment has no volume mounted at `/apim/config`.
- The gateway view in the portal shows the last heartbeat (alive signal), which normally arrives every minute.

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

1. **Reduce the damage.** While the WAN is down, don't drain nodes, roll out or restart gateways. If pods are already empty, the only fast way is a bypass that was approved before. Point the production line systems straight at the backends and record the decision.
2. **Turn on configuration backup.**
   - Learn requires a volume mounted at `/apim/config`, owned by group ID 1001 (set `fsGroup`).
   - The Helm chart has `gateway.configuration.backup.enabled` and a PVC (volume request) that is 50Mi `ReadWriteMany` (RWX) by default. The chart comment says to use RWX for several replicas.
   - The storage class must be **local to the plant**. A cloud volume fails in exactly the outage you are designing for.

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

3. **Keep images locally.** Use a fixed version tag, which Learn recommends for production. Copy it into a registry at the plant, and set `imagePullPolicy: IfNotPresent`.
4. **Run for availability.** Learn's production minimum is three replicas. Add topology spread (pods on different nodes) and a PodDisruptionBudget (limit on how many may stop at once). Start with requests of two cores and 2 GiB, then load test. Open UDP 4290 and 4291 so that local pods can share rate limit counts.
5. **Fix how long the credential lasts.**
   - Automate token renewal with the Gateway - Generate Token operation, started by the token expiry events.
   - Renew often enough that the time left is always longer than your longest likely outage. For example, renew every week so at least three weeks remain (illustrative).
   - Or use Entra ID sign-in with a certificate (`config.service.auth.azureAd.certificatePath`). Learn describes the workload identity option as native to AKS, so check if it supports clusters on your own premises.
6. **Monitor locally.** Learn notes that telemetry to Azure is lost while disconnected. So send logs and metrics to a collector at the plant (`telemetry.logs.local`, StatsD or OpenTelemetry).
7. **Prove it.** In a test area, block outbound 443 for 72 hours, delete every pod, and confirm they start from backup. Repeat with an expired token.

**3. Key trade-offs**

- **Backup.** It makes restarts safe. But a pod restarts with the last configuration it saw, including a bad change pushed just before the outage. So keep APIOps checks strict. Local RWX storage is also one more thing to run.
- **Plant registry.** Removes a need for the WAN, but adds work to copy images.
- **Bypass.** It keeps the line running, but removes sign-in checks and limits. Use it for minutes, with approval.
- **Entra ID certificate sign-in.** It removes the renewal every 30 days, but you must manage certificates and reach the Entra endpoints.

#### Follow-up question and quick answer

> **Follow-up:** Could the plants move to Premium v2 to get the newer platform?
>

> **Quick answer:** Not for this design. Learn lists the self-hosted gateway as not available in the v2 tiers. It needs Developer (one gateway node and no SLA) or Premium (classic). Plants that depend on local gateways keep that instance on classic Premium until v2 has the feature. [Q184](#sa-m04/h-q184-premium-classic-or-premium-v2-at-6-000-rps) covers the wider tier choice.

> 🔗 **Go deeper:** [PodDisruptionBudgets: how many may leave at once](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) · [Azure Arc: bringing Leeds into ARM](#az-ops-hybrid/h-azure-arc-bringing-leeds-into-arm) · [Q118. Single-region DNS resolver takes down plants](#sa-m03/h-q118-single-region-dns-resolver-takes-down-plants)

### Q191. Expired gateway token stalls 400 store gateways

> **Scenario.** Six weeks after rollout, every self-hosted gateway in a shop chain's 400 stores stops getting new API versions on the same day. Traffic keeps flowing. What expired, and why did nobody notice? How do you move to Entra ID sign-in with automatic key renewal?

> **The idea:** Access tokens expire. Existing traffic can carry on while updates silently stop, so watch expiry and use sign-in that renews itself.

#### Architectural answer

**1. Root cause / core challenge**

The **gateway access token** expired. By default, a self-hosted gateway signs in to the configuration endpoint (`<name>.configuration.azure-api.net`) with a shared access token. Learn says the token is valid for **at most 30 days**, and the Generate Token API limits `expiry` to 30 days. You must create a new one and send it to every cluster before then.

All 400 stores failed on the same day because they shared **one Gateway resource and one token**, copied into every store's deployment files. Six weeks rather than 30 days usually means someone created the token again once during the rollout, and nothing scheduled the next one.

Traffic kept flowing because the gateway is designed to **keep its last settings** when something fails. Learn says a running gateway keeps serving from the configuration in memory when it cannot reach Azure. It checks for new configuration every 10 seconds and sends a heartbeat every minute, and both now fail silently. Nobody noticed because:

- readiness probes on `/status-0123456789abcdef` test that the gateway runs, not how new its configuration is;
- the Event Grid events `GatewayTokenNearExpiry` and `GatewayTokenExpired` (preview) existed, but nobody subscribed to them;
- the gateway's Azure Monitor metrics stopped arriving, and missing data raised no alert.

It is also a hidden danger. Without configuration backup, a restarted pod cannot start. With backup, it starts with old configuration.

How to prove it:

- check the gateway's status and last heartbeat in the portal;
- look in the activity log for when the token was last created;
- read `kubectl logs` for sign-in failures against the configuration endpoint.

**2. Production architectural fix**

1. **Get updates working today.** Create a new token from the **secondary** gateway key. Send it as a Kubernetes Secret through the stores' GitOps (deploy from Git) process. Restart pods in groups of about 10%, with a pod disruption budget, and confirm heartbeats before each next group. Don't create a new gateway key as a "reset": Learn says that cancels every token.
2. **Choose the Entra option for each type of cluster.** Learn lists two:
   - **Workload identity.** There is no secret: a federated credential (a trust link) connects a Kubernetes service account to an Entra app.
     - It needs gateway image 2.11.0 or later, and a cluster with an OIDC issuer (a service that issues identity tokens).
     - Learn focuses on AKS and says other Kubernetes systems with OIDC support work.
     - There is a limit at store scale: Entra allows **20 federated credentials per app**, and each cluster has its own issuer. So 400 stores need at least 20 apps.
   - **Entra app with a client secret or certificate.** This needs image 2.2 or later and works on any cluster. Use a **certificate** held in Key Vault.
3. **Give the two custom roles from Learn.** Assign *API Management Configuration API Access Validator Service Role* to the instance's **system-assigned** managed identity. Learn supports only that identity type. Assign *API Management Gateway Configuration Reader Role* to each app.
4. **Automate renewal with an overlap.** An Entra app can hold two certificates at once. Issue the new one and send it through GitOps or the Secrets Store CSI driver. First, every store must send a heartbeat with the new one. Only then remove the old one.
5. **Monitor how new the settings are, not just that it runs.**
   - Add a small `/ops/config-release` operation that returns a named value set by every APIOps release.
   - A probe in each store compares it with the latest release ID. It pages someone if a store is more than 15 minutes behind.
   - Subscribe to the token events while any token is still in use.
   - Turn on configuration backup (`/apim/config`, group ID 1001).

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

- **Workload identity.** No secrets, and Entra tokens are short-lived. But clusters must support OIDC, and you need about 20 apps for 400 issuers.
- **Entra certificate.** Works on any store hardware, and you choose how long it lasts. You still renew it, but renewal is planned and overlapping, with no sudden end.
- **Access token.** Simplest, but a firm 30 day limit that hits all stores together.
- **More Gateway resources** (for example, one per group of stores in a region). A bad credential or policy then affects fewer stores, but you have more resources to manage. First check your tier's limit on self-hosted gateways.

#### Follow-up question and quick answer

> **Follow-up:** A store's WAN link is down on the day its certificate is replaced. What happens?
>

> **Quick answer:** Nothing you can see. The gateway keeps serving from the configuration in memory or its backup. When the link returns, it signs in with whichever credential is still valid. That is why the old certificate stays registered until every store has reported in. It is also why the overlap must be longer than your worst expected outage.

> 🔗 **Go deeper:** [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) · [Azure API Management](#azs-integration/h-azure-api-management) · [Q65. Dead KEDA scalers after pod identity removal](#sa-m02/h-q65-dead-keda-scalers-after-pod-identity-removal)

### Q192. Self-hosted gateway beside on-premises core banking

> **Scenario.** A bank with cloud and on-premises systems keeps its core banking APIs on-premises. Sending partner calls through cloud API Management and back over ExpressRoute adds 70 ms. Do you run the self-hosted gateway in your own data centre? What do you give up in SLA, patching, monitoring and security duties?

> **The idea:** Sending a local call through a cloud gateway and back is a **hairpin** (a detour). Running the gateway locally removes it, but you operate it.

#### Architectural answer

**1. Root cause / core challenge**

The 70 ms is a **hairpin** (a detour out and back). The call goes from the partner to the cloud gateway. Then it goes over ExpressRoute (private line to Azure) to the data centre, and back the same way. Learn describes exactly this trade-off.

Keeping every gateway in Azure is simple to run, but costs delay, compliance and data transfer. A self-hosted gateway next to the backends removes the detour.

The price is ownership. The self-hosted gateway is Microsoft's container running on **your** platform. Learn's support policy makes the customer responsible for:

- hosting the gateway;
- network settings;
- the **gateway SLA**: capacity, scaling and uptime;
- diagnostics.

Keeping the gateway up to date is a **shared** job. Microsoft owns the configuration endpoint and the container image. The feature exists only in the **Developer** and **Premium (classic)** tiers.

The pricing page lists it as not available in all v2 tiers. On Premium it costs extra. Developer is free but allows only one replica per deployment, so it is not for production.

Before you decide, prove where the 70 ms comes from:

- compare `TotalTime` with `BackendTime` in `ApiManagementGatewayLogs`;
- find where partners really connect from.

If partners reach Azure over the internet, moving the gateway on-premises also means opening a new entry from the internet into the data centre.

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

My answer is **yes**, on two conditions. **Partners can reach the data centre directly** (an extranet, private lines or the bank's DMZ, the protected outer network). **And the 70 ms breaks a partner SLO** (speed promise). One argument settles most of the risk debate: the backends already live in that data centre.

A gateway there fails when they fail, so it adds little new availability risk.

1. **Run it as a production system.**
   - Learn's production minimum is **three replicas**, spread over zones or racks, with pod disruption budgets.
   - Start at **2 cores and 2 GiB** per replica, then load test.
   - Turn on configuration backup.
   - Use Entra sign-in, not 30 day tokens (see [Q191](#sa-m04/h-q191-expired-gateway-token-stalls-400-store-gateways)).
   - Give it outbound 443 to the configuration endpoint over ExpressRoute, with private DNS for that endpoint.
2. **You own patching.** Use a fixed `{major}.{minor}.{patch}` image tag. Learn says the `latest` and `v2` tags are not supported in production. Support covers only the **latest major version and its last three minor releases**. Each month, try the new version in test, then on one site, then the rest.
3. **Rebuild monitoring.** Learn says the self-hosted gateway does not send resource logs to Azure Monitor. Application Insights keeps data in memory with no promise of delivery, and telemetry is lost while Azure cannot be reached. Set up local metrics and logs, or the OpenTelemetry Collector, and send them to the bank's SIEM (security log system). Send metrics to Azure Monitor only as a second view.
4. **You own the security edge.**
   - Partner traffic now reaches your WAF, your DDoS (flood attack) protection and your certificates.
   - CA certificates are managed for each gateway.
   - Learn lists no TLS session resumption and no client certificate renegotiation. For partner mTLS, turn on *Negotiate client certificate* on the custom host name.
   - Defender for APIs and credential manager are not available on the self-hosted gateway.
5. **Check the features you lose.**
   - There is no built-in cache, so use an external Redis near the gateway.
   - Rate limit counts are shared only inside the cluster, never with the cloud gateway. So a partner's limit differs by path.

**3. Key trade-offs**

| Area | Managed gateway over ExpressRoute | Self-hosted in the data centre |
|---|---|---|
| Delay | +70 ms detour | Only a local hop |
| SLA | Microsoft's, by tier | Yours: capacity, uptime and on-call |
| Patching | Automatic | You roll out images and stay within supported versions |
| Monitoring | Resource logs in Log Analytics | Local tools. Azure telemetry is best effort |
| Security | Azure edge, Defender for APIs | Your DMZ, certificates and server hardening |

Choose differently when partners only reach you through Azure. In that case, first try an Azure region or ExpressRoute location closer to the data centre.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks if partner data ever leaves the data centre after the self-hosted gateway goes live. What do you say?
>

> **Quick answer:** Requests and responses stay on-premises. Only the configuration download, heartbeats and any telemetry that you choose to send go to Azure. Turn off body logging to Application Insights and keep request logs local. Show the outbound allow list (the configuration endpoint on port 443) as proof.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Azure API Management](#azs-integration/h-azure-api-management) · [Q184. Premium classic or Premium v2 at 6,000 RPS](#sa-m04/h-q184-premium-classic-or-premium-v2-at-6-000-rps)

## API Management policies: caching, rate limiting and token buckets (Q193–Q200)

A **policy** is a rule the gateway runs on each request or response, such as a limit or a cache lookup.

### Q193. Cached quotes leak between brokers

> **Scenario.** An insurer turns on API Management response caching for a quote lookup API. A broker then sees another broker's quotes for an hour. What did the cache policy use to separate entries? How do you design cache keys and caching rules for signed-in, per-caller responses?

> **The idea:** A cache key decides who shares an answer. If it doesn't include the caller, one caller can receive another's data.

#### Architectural answer

**1. Root cause / core challenge**

`cache-lookup` builds its cache key from the operation plus whatever you tell it to vary by (keep separate copies for). Learn's defaults are **`vary-by-developer="false"`** and **`vary-by-developer-groups="false"`**. Unless you add `vary-by-header` or `vary-by-query-parameter`, two brokers who ask for the same quote URL share one cache entry. The hour is just `cache-store duration="3600"`.

There is one more default to check. **`allow-private-response-caching`** is `false` by default, so requests with an `Authorization` header are not cached at all. So the leak needed one of two things:

- Brokers sign in with a subscription key only, so there is no `Authorization` header. Caching applies, and nothing in the key is different per caller.
- Someone set `allow-private-response-caching="true"` to "make caching work", without adding `<vary-by-header>Authorization</vary-by-header>`, which Learn's sample marks as required then.

A third, quieter leak is `downstream-caching-type="public"`. It invites shared proxies and CDNs to cache the response too.

How to prove it:

- Use **Calculate effective policy** on the operation, because a `cache-lookup` at global or product level is easy to miss.
- Find cache hits that went to more than one subscription for the same URL. The result also shows the size of the data breach, for the data protection officer:

```kusto
ApiManagementGatewayLogs
| where TimeGenerated > ago(2d) and OperationId == "get-quote" and Cache == "hit"
| summarize callers = dcount(ApimSubscriptionId), first = min(TimeGenerated) by Url
| where callers > 1
```

**2. Production architectural fix**

1. **Stop the leak now.** Remove `cache-lookup` and `cache-store` from every level that covers the quote API. Treat it as a personal data incident, and use the query above to list the affected brokers.
2. **Decide what may be cached before you cache.** Data that needs sign-in and is different per caller is **not safe to cache at a shared gateway by default**. Learn's caching overview says to avoid caching sensitive or personal information. A cache per broker is only worth it if you measure many repeat reads. Quote lookups often have few.
3. **If it is worth it, build the key from a checked identity, not from credentials.**
   - Run `validate-jwt` (token check) **before** any cache lookup.
   - Take the broker ID from a checked claim.
   - Use `cache-lookup-value` and `cache-store-value` with a key that you write yourself. Do not cache when the claim is missing.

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
   - `vary-by-developer` works only if each broker has its own subscription. A middle platform that shares one subscription across brokers breaks it.
   - `vary-by-developer-groups` suits data that is really the same within a group, such as a price table per broker level.
   - Keep `vary-by-query-parameter` for the quote reference.
   - Add `vary-by-header` only for headers that really change the response, such as `Accept`.
5. **Close the path to other caches.** Set `downstream-caching-type="none"`, or `private` at most, and have the backend send `Cache-Control: private, no-store`. Never let Front Door cache routes that need sign-in. See [Q152](#sa-m04/h-q152-stale-european-prices-after-a-successful-purge) for care with edge cache keys.
6. **Use a short TTL and remove old entries.** Use a short TTL (60 seconds, illustrative), and call `cache-remove-value` when a quote is priced again.
7. **Add guardrails in APIOps.**
   - A policy checker fails any pull request that adds `cache-lookup` to an API marked *per-caller* without a key built from identity.
   - A test calls the API as two brokers and checks that the bodies are different.
   - The KQL above runs as a scheduled alert.

**3. Key trade-offs**

- **No caching.** No leak risk, and the backend takes the full load. It is the right default for data that needs sign-in.
- **Your own identity key.** Safe if you can trust the claim. Fewer cache hits, and memory grows with brokers × quotes.
- **`vary-by-header Authorization`.** Every new token creates a new key. So hits drop and copies pile up, and the key is based on a credential, not on who the caller is.
- **Caching per group.** Efficient, but only correct while the data really is the same within the group.

#### Follow-up question and quick answer

> **Follow-up:** A developer suggests using an `X-Broker-Id` header from the broker platform as the cache key. Why not?
>

> **Quick answer:** The caller controls it. So anyone can put another broker's ID and read their cached quotes. Build the key only from a checked token claim or the subscription. If you must send a broker header to the backend, overwrite it at the gateway with `set-header exists-action="override"`.

> 🔗 **Go deeper:** [API Management response caching](#sd-caching/h-api-management-response-caching) · [APIM: the gateway's share of the work](#sec-owasp-web-api/h-apim-the-gateway-s-share-of-the-work)

### Q194. Cold gateway cache floods a fragile fare engine

> **Scenario.** A travel API's API Management cache hit rate drops every time the gateway scales out or is redeployed. Each empty cache sends a burst of 12,000 RPS to a weak fare engine. Do you move to an external Azure Managed Redis cache? What do you gain and risk?

> **The idea:** The built-in cache makes no promise to keep its data. A backend that only survives because of it is at risk after every scale or update.

#### Architectural answer

**1. Root cause / core challenge**

The fare engine survives because of a cache that the platform only treats as **best effort** (no promise). Learn says the built-in cache can lose data at any time. In the **classic tiers**, its contents are not kept across service updates, and an update empties it step by step, up to **50% at a time**.

Learn also says all units in a region share the built-in cache. So scale-out alone should not empty it. You need to prove which event does: a platform update, a scale action or a redeploy onto a new instance.

Whatever the cause, the next effect is a **stampede** (everyone hits the backend at once). Every miss is sent on immediately. Learn documents no joining of identical requests in `cache-lookup`.

Learn's own advice is to put a rate limit straight after any cache lookup, in case the cache is not available. Here that protection is missing.

How to prove it: chart the hit ratio per minute and compare it with scale, update and deployment events in the activity log.

```kusto
ApiManagementGatewayLogs
| where ApiId == "fares" and TimeGenerated > ago(7d)
| summarize hit = countif(Cache == "hit"), total = count(), p95Backend = percentile(BackendTime, 95)
    by bin(TimeGenerated, 1m)
| extend hitRatio = round(100.0 * hit / total, 1)
```

**2. Production architectural fix**

1. **Protect the engine first, whatever cache you use.**
   - Wrap `forward-request` in `limit-concurrency` (a limit on requests running at the same time), set to what the fare engine can take.
   - Add an API-wide `rate-limit-by-key` with one fixed key.
   - Return `503` with `Retry-After`, or a fallback "prices from" answer.

   Learn notes that both limits apply per gateway, and that with several units `limit-concurrency` gives a lower real maximum. So set them per region.
2. **Move to an external cache.** Use **Azure Managed Redis** in the gateway's region, with high availability on. Learn says nodes are spread over zones by default where the region supports it. Connect through a private endpoint.
   - Add it under **External cache**, with *Use from* set to that region.
   - Set `caching-type="external"` on the cache policies.
   - Learn says API Management connects with a connection string, so **access key sign-in must be on**. Entra ID is not supported for this link today. The key is stored in a secret named value, so schedule key changes.
   - The page I checked does not say which clustering policy API Management needs. Check the current docs before you choose OSS or Enterprise clustering.
3. **Fill the cache before it is needed.** Learn lists preloading and purging as things an external cache can do.
   - A timer Azure Function refreshes the most used fare keys through a private gateway operation, before they expire, at a speed the engine can handle.
   - Use `cache-lookup-value` and `cache-store-value` with your own keys, so the warmer and the real requests share them.
   - Fill the cache before every planned switch.
4. **Vary the TTLs (jitter)** so keys do not all expire together (shape only): `duration="@(300 + new Random().Next(0, 60))"`.
5. **Add guardrails.**
   - Alert when the hit ratio falls below an agreed level.
   - Alert on Redis server load and errors.
   - Every quarter, practise: empty Redis in staging and confirm that the engine gets at most the protection limit, not 12,000 RPS.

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
| Keeps data through service updates, scale-out and redeploys | A network round trip for each lookup. Measure p99 before go-live |
| No cache size limit per tier, and you can preload and purge | A Redis outage means misses, not errors: Learn says requests go on to the backend, so the protection is required |
| One cache can serve several instances (*Use from* Default) | A cache shared across regions adds delay between regions |
| You control eviction, saving to disk and scale | A new paid resource, access key changes and one more part for on-call |

If you were moving to a v2 tier anyway, note that Learn calls the v2 built-in cache **persistent** (it keeps data). That may be enough without Redis, but keep the protection either way.

#### Follow-up question and quick answer

> **Follow-up:** Azure Managed Redis fails over during a sale. What does the fare engine see?
>

> **Quick answer:** A short burst of misses, because API Management raises no error when it cannot reach the cache. Traffic goes on to the backend. That is exactly why the concurrency and rate limits sit after the lookup, set to what the engine can take. Customers above that limit get a `Retry-After` or a cached "from" price, and the fare engine stays up.

> 🔗 **Go deeper:** [Stampede fixes](#sd-caching/h-stampede-fixes) · [Azure Managed Redis](#sd-caching/h-azure-managed-redis) · [Q185. Standard v2 at its scale ceiling on Black Friday](#sa-m04/h-q185-standard-v2-at-its-scale-ceiling-on-black-friday)

### Q195. Top-of-minute bursts under a per-minute limit

> **Scenario.** A weather data API sells 100 calls per minute per key. Customers send all 100 in the first second, and the backend fails at the start of every minute. How do you spread the calls with token bucket style limits? How do you explain the change to paying customers?

> **The idea:** A per-minute limit controls how many calls, not how they're spread. A **token bucket** lets a small burst through and then paces the rest.

#### Architectural answer

**1. Root cause / core challenge**

A per-minute limit controls the **amount**, not the **shape** (how calls are spread over time). Learn documents two ways it works:

- **Classic tiers** use a **sliding window** of `renewal-period` seconds. Nothing stops 100 calls arriving in one second.
- **v2 tiers** use a **token bucket** (each call takes a token, and tokens refill over time). The bucket starts with `calls` tokens, and refills at `calls` per `renewal-period`. With `calls="100" renewal-period="60"`, it holds 100 and refills at about 1.67 calls per second. So a full burst of 100 calls is allowed on purpose.

The next effect is that customers act **at the same time**. Their schedulers fire at second :00. Illustrative:

- 400 keys × 100 calls means 40,000 requests in the first second.
- The backend is sized for the average of about 667 RPS (40,000 ÷ 60).

Quotas don't help here. Learn describes them as long period controls, such as calls per month, with one counter for the whole instance. Rate limits are also counted per gateway, so with several regions they apply per region.

How to prove the shape, not only the amount:

```kusto
ApiManagementGatewayLogs
| where ApiId == "weather" and TimeGenerated > ago(1d)
| summarize calls = count() by sec = datetime_part("second", TimeGenerated)
| order by sec asc
```

**2. Production architectural fix**

1. **Protect the backend from the total load.** Wrap `forward-request` in `limit-concurrency`, plus an API-wide `rate-limit-by-key` on one fixed key, both sized to the backend. This works however many customers call at once.
2. **Keep the contract limit and add a short window limit.** Keep 100 per 60 seconds. Add 5 per 3 seconds: the same average of 100 a minute, with a burst of only 5.
   - On v2, the second limit is a bucket of 5 that refills at about 1.67 per second. That is real token bucket smoothing.
   - On classic, it limits any 3 second sliding window.
   - Use **different counter keys** for the two limits. Learn warns that on v2, all policies that share a counter key must use the same values.
   - Learn sets a **maximum** of 300 seconds for `renewal-period` and documents no minimum. So load test very short windows before you depend on them.
3. **Tell clients their position.** Use `remaining-calls-header-name`, `total-calls-header-name` and the default `Retry-After` on 429s.
4. **Reduce demand at the source.** Weather for one map square and time is the same for every customer, so it is safe to cache by query parameters. This is different from the per-broker quotes in Q193. Also offer a batch endpoint, so 100 locations cost one call.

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

1. **Measure the effect first.** From the logs, work out each key's highest number of calls in any 3 second window. Find who would be limited.
2. **Explain that it protects what they buy.** The 100 calls a minute do not change. A burst limit keeps the service up at :00 for everyone.
3. **Give notice.** Announce it with a notice period that fits the contract (for example 60 days). Publish the headers and SDK (client library) changes, with random delays in scheduling and handling of `Retry-After`. Contact the most affected customers directly.
4. **Introduce it in steps.** Start with a generous burst, such as 20 per 12 seconds, then make it tighter. Offer a bigger burst as a paid product level.

**3. Key trade-offs**

- **Short window limit.** Smooths load cheaply. But customers who send bursts see 429s they never saw before. Counts are approximate. Learn says limiting is never fully exact.
- **Backend concurrency limit.** Protects against everyone calling at once, but rejects honest paying customers at random. Keep it as the last defence, not the product limit.
- **Shared caching and batch endpoints.** Cut load the most, but clients must change.
- **Counters per region.** A customer using several regions gets more burst room. Accept this, or send each key to one region.

#### Follow-up question and quick answer

> **Follow-up:** A large customer says the contract says "100 per minute" and your burst limit breaks it. Who is right?
>

> **Quick answer:** Read the exact words. If it promises 100 calls in any minute, a limit of 5 per 3 seconds still gives 100 a minute on average, but not 100 in one second. Make the next contract clear ("up to 100 per minute, at most 5 in any 3 seconds"). Until then, give that customer their own product with a bigger bucket, priced for the backend capacity it uses.

> 🔗 **Go deeper:** [Algorithm 1: Token bucket](#sd-resilience/h-algorithm-1-token-bucket) · [Q29. Compare token bucket, leaky bucket, fixed window and sliding window rate limiting.](#sd-interview-tier2/h-q29-compare-token-bucket-leaky-bucket-fixed-window-and-sliding-window-rate-limiting) · [Gateway: API Management policies](#sd-resilience/h-gateway-api-management-policies)

### Q196. Three regional gateways triple a partner's limit

> **Scenario.** A delivery partner's contract allows 1,000 requests per minute. After API Management grows to three regions, they can send nearly 3,000 before seeing a 429 (too many requests). Why? How do you enforce the exact contract limit without adding a cross-region step to every call?

> **The idea:** Each regional gateway counts limits on its own. So a caller who reaches several regions gets the allowance several times.

#### Architectural answer

**1. Root cause / core challenge**

Only Premium (classic) supports several regions, and there the **rate limit counters are kept in each regional gateway**. Learn says clearly: `rate-limit` and `rate-limit-by-key` count calls separately at each regional gateway and do not add them up for the instance.

So each region gives its own 1,000. By default, each caller goes to the gateway with the lowest delay. A partner with workers on three continents, or who spreads load on purpose, gets 3 × 1,000 ≈ 3,000 before any gateway says 429.

Two more facts shape the fix:

- **Quotas are global.** Learn says `quota` and `quota-by-key` use one counter for the whole instance. But `quota-by-key` has a **minimum renewal period of 300 seconds**, uses a fixed window and returns **403**, not 429. It applies to the classic tiers only.
- **Rate limits are approximate.** Learn warns that rate limiting is "never completely accurate" because it is spread over many servers. A contract should state an allowed margin.

How to prove it: add up the partner's calls per minute across regions.

```kusto
ApiManagementGatewayLogs
| where ApimSubscriptionId == "partner-logistics"
| summarize calls = count() by bin(TimeGenerated, 1m), Region
| summarize total = sum(calls), regions = make_bag(pack(Region, calls)) by TimeGenerated
| where total > 1000
```

Each region reaches about 1,000, and the total is near 3,000.

**2. Production architectural fix**

1. **Give the partner a home region.** Allow the full amount in one region and a small extra amount elsewhere.
   - `calls` accepts a policy expression, and `context.Deployment.Region` tells the policy which region it runs in.
   - Ask the partner to call that region's gateway host name (`<service>-<region>-01.regional.azure-api.net`), or route them there yourself. Learn's multi-region page documents both regional host names and custom routing.
2. **Add a global safety limit for the contract volume.** `quota-by-key` with 5,000 calls per 300 seconds (1,000 × 5) limits the five-minute total across all regions with one counter. The per-region rate limit then controls bursts. The quota enforces the contract.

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

3. **Plan for failover.** If the home region fails, Learn says requests go to the next closest gateway, where the partner only has the extra amount. Keep the home region in a named value, and change it as part of the regional runbook. The quota keeps the total correct while you do. The extra amount of 100 is illustrative: size it from the partner's real mix of regions.
4. **If the contract needs it, enforce an exact per-minute limit at the backend.** If "1,000 per minute" must be exact, the main system that stores the records must enforce it. Use local token buckets in each region. They sync with a shared store every few seconds, not on every call. That gives a near-exact global limit without a trip between regions for each request. See [Q184](#sa-m04/h-q184-premium-classic-or-premium-v2-at-6-000-rps) for why counters are also per gateway in Premium v2 designs.
5. **Fix the contract and add a guardrail.** Write "1,000 per minute, enforced per region within a stated margin, with a total limit of 5,000 per five minutes". Alert when the total across regions from the query above is over the contract for three minutes in a row.

**3. Key trade-offs**

- **Home region.** Exact and cheap. But it ties the partner to one region and needs a runbook step on failover.
- **Equal split (334 per region).** Simple. But a partner whose traffic is mostly in one region gets too little, which breaks the contract the other way.
- **Global quota.** Correct over five minutes. But it allows most calls in the first minute, answers 403 rather than 429, and Learn notes it can go over briefly when servers restart.
- **Shared counter store.** Closest to exact, but it is state that you build, run and pay for.

#### Follow-up question and quick answer

> **Follow-up:** The partner runs active-active in two regions for their own resilience, and wants the full 1,000 from either one.
>

> **Quick answer:** Give both regions 1,000 per minute and let the global quota keep the five-minute total at 5,000. Their worst minute is then about 2,000, which you state in the contract. The backend still gets no more than the volume it was sized for.

> 🔗 **Go deeper:** [Distributed rate limiting with Redis](#sd-resilience/h-distributed-rate-limiting-with-redis) · [Azure API Management](#azs-integration/h-azure-api-management)

### Q197. Rate-limit keys behind CGNAT and rotating proxies

> **Scenario.** A ticket-selling site limits request rates by client IP in API Management. On sale day, a mobile network puts 50,000 fans behind a few shared IPs. Ticket-buying bots with changing home IPs are not limited. What should the limit be counted by? How do you set limits at both edge and gateway?

> **The idea:** An IP address is a network path, not a person. Many people can share one, and one attacker can use many. Count by identity where you can.

#### Architectural answer

**1. Root cause / core challenge**

An IP address describes a network path, not a person. So the same key fails in both directions:

- **Blocking good users.** CGNAT (carrier-grade NAT) lets thousands of phone users share one public IPv4 address. Fifty thousand fans behind a few IPs quickly pass any per-IP limit sized for one person.
- **Missing bad users.** Residential proxy networks send each request through a different home's IP, so every IP stays under the limit.

Learn's throttling guide says the same: per-IP keys assume each user has their own address, and NAT breaks that. There is also a hidden trap. `context.Request.IpAddress` is the machine directly connected to you.

If API Management sits behind Front Door, that is the edge, not the fan, unless you read the client IP header. That header can only be trusted if the origin only accepts your profile ([Q155](#sa-m04/h-q155-locking-an-app-service-origin-to-one-front-door-profile)).

How to prove it:

- In `ApiManagementGatewayLogs`, count different `UserId` values or token users per `CallerIpAddress` among the 429s. Hundreds of signed-in accounts behind one IP means CGNAT.
- In the Front Door access log, group purchase routes by `clientJA4FingerPrint_s` (a TLS fingerprint of the client software). A few fingerprints over thousands of IPs means a proxy farm.

**2. Production architectural fix**

Give each layer a key based on what that layer can really see.

```mermaid
flowchart LR
    F["Fans and bots"] --> AFD["Azure Front Door<br/>WAF Premium"]
    AFD -->|"bot rules, per-IP flood cap,<br/>JA4 and ASN caps"| WR["Waiting room<br/>admission tokens"]
    WR --> APIM["API Management"]
    APIM -->|"limit per fan, per app,<br/>per device"| BE["Ticketing backend"]
    BE -->|"caps per verified buyer<br/>and payment instrument"| DB["Azure SQL Database"]
```

1. **Edge: stop floods, not people.**
   - Keep a rate limit per socket IP, but set it high enough for a busy shared address, so it only catches floods.
   - Turn on the Bot Manager rule set on Front Door Premium: block Bad bots, log Unknown ones and review them.
   - On Premium, add rules grouped by **JA4 fingerprint** or **ASN** (network owner) to limit proxy farms and hosting networks. Both groupings are **preview**.
   - Learn notes that counts are kept **per edge location**, so a group's total can be several times the limit.
   - The JavaScript challenge (a browser test) protects web pages. But Learn says it does not apply to AJAX or API calls, so it cannot protect the mobile app's API.
   - [Q161](#sa-m04/h-q161-waf-geo-filter-and-rate-limit-block-monitors-and-partner) covers how to set these rules so they don't block your own monitors.
2. **Gateway: use identity as the key.** Check the token first. Then limit per fan (`sub`, the user ID claim), per client app (subscription) and, for the phone app, per verified device ID claim.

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

   The numbers are illustrative. Anonymous browsing can still be cached, with a generous limit per IP.

3. **Ticket sale: control the flow, don't just reject.** Put purchase routes behind a waiting room with a queue. It gives out signed entry tokens at the speed the ticket stock service can handle. API Management requires that claim on hold and checkout routes. So a bot without an entry token never reaches the stock. The ticket sale in [Q151](#sa-m04/h-q151-probe-path-hides-a-failing-region-during-an-on-sale) shows what an uncontrolled peak does to a region.
4. **Backend: enforce business limits.** Limit tickets per event per verified buyer and per payment card. Scalpers (people who buy to resell) can get many IPs and accounts much more cheaply than many cards.
5. **Add a guardrail.** Alert on 429s for accounts that behave normally. A rising number means a limit is hitting fans, not bots.

**3. Key trade-offs**

- **Identity keys** need sign-in before the limit. Checking tokens locally with `validate-jwt` is cheap. But bots can still create many accounts, which is why step 4 exists.
- **Grouping by JA4 and ASN** is in preview, and it hits real users who share a browser version or carrier. Start them in Log mode.
- **A waiting room** adds a part to run and some annoyance for users. But it turns an uncontrolled peak into a steady flow.
- **Device attestation** (proof that the device and app are real) is strong on phone apps. But it needs client work and does not cover the web.

#### Follow-up question and quick answer

> **Follow-up:** Scalpers buy old accounts with verified phone numbers. What now?
>

> **Quick answer:** Make the scarce thing expensive to fake. Limit per payment card and billing identity. Run a lottery with registration in advance, instead of first come, first served. Score purchases for strange patterns, such as many accounts sharing a device or card. Rate limits give you time. Business rules decide what is fair.

> 🔗 **Go deeper:** [Deep dive 2: the virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery) · [Deep dive 5: bots, scalpers and fairness](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness) · [Rate limiting: the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer)

### Q198. Token introspection on every call inflates p99

> **Scenario.** A shipping API's p99 rises from 80 ms to 1.4 s. A team added a send-request policy that calls a token checking endpoint on every request. That endpoint itself reports 40 ms. What is really happening, and how do you redesign the policy?

> **The idea:** A check on every request adds the whole round trip, not just the server time. Cache the result, or check the token locally.

#### Architectural answer

**1. Root cause / core challenge**

The 40 ms is only the endpoint's own **server time**. The gateway pays for everything around it, on the main request path, for every request:

- `send-request` runs inside the inbound steps and holds the request until it gets an answer.
- Every API call now also calls introspection (asking the sign-in server if a token is still valid). The sign-in server suddenly gets the API's full request rate, so it queues, limits or must scale.
- Each call pays the network path: DNS, maybe new TCP and TLS setup, and maybe a trip out through a central firewall or NAT. It is not documented whether `send-request` reuses connections, so measure it, don't assume.
- The default `timeout` is **60 seconds**, so slow calls are waited for in full. Learn's sample also sets `ignore-error="true"` and then reads the response body. A failed call leaves the variable empty, and that expression throws an error.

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

How to prove it:

- The time spent in policies is `TotalTime − BackendTime − ClientTime` in `ApiManagementGatewayLogs`.
- Chart its p50 and p99 per minute. If it rises with the p99 jump while `BackendTime` stays flat, the policy is the cause.
- A `trace` of `context.Elapsed` before and after `send-request` confirms it.

**2. Production architectural fix**

1. **Stop the damage.**
   - Set `timeout` to a small value, such as 2 seconds (illustrative).
   - Set `ignore-error="false"`. Fail closed (reject when unsure) with a clear 503 from `on-error`. Never fail open (allow when unsure) on permission checks.
   - Cache introspection results with a hash of the token as the key, never the raw token. Use a TTL no longer than the token's remaining life, such as 60 seconds (illustrative).
   - Cache "inactive" answers for a short time too, so a flood of bad tokens cannot overload the server.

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

2. **Check tokens locally where you can (the lasting fix).** The sign-in server may be able to issue JWT access tokens (tokens you can check yourself). If so, use `validate-jwt`, or `validate-azure-ad-token` for Microsoft Entra. The signature check happens locally. Learn says signing keys are read from the OpenID configuration and cached, and refreshed every hour. Keep introspection only for risky actions, such as refunds or address changes. There, a cancelled token must stop working almost at once.
3. **Choose the cache on purpose.** The built-in cache can lose data at any time and is shared by all units in a region. An external Redis-compatible cache keeps data through redeploys, but adds one hop inside the region. That is still much cheaper than introspection.
4. **Shorten the path.** Keep the introspection endpoint in the gateway's region behind a private endpoint, and don't send it through the central firewall. If outgoing traffic is shared, check SNAT port use ([Q135](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls)).
5. **Add a guardrail.** Set a p99 target (SLO) for policy time (`TotalTime − BackendTime − ClientTime`). Load test any policy that calls another service before you release it.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Cache results | Removes most calls | A cancelled token keeps working up to the TTL |
| Check JWT locally | No extra call per request | A token stops only when it expires, so keep token lives short |
| Short timeout, reject on failure | Limits the slowest requests | A sign-in server outage becomes an API outage |
| External cache | Keeps data through scale-out | One more service to run and secure |

#### Follow-up question and quick answer

> **Follow-up:** Security insists that a cancelled token must stop working within 5 seconds.
>

> **Quick answer:** Use short-lived JWTs checked locally, plus a block list that is pushed to the gateway. The sign-in server publishes cancelled tokens. The gateway checks the token's `jti` (token ID) against a cached block list entry. That is a cache read, not a network call. If you must keep introspection, a 5 second cache TTL still removes most calls for busy tokens.

> 🔗 **Go deeper:** [Opaque tokens and introspection](#sec-tokens/h-opaque-tokens-and-introspection) · [The JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root) · [Q39. How should JWT validation work across many services?](#services-interview-senior/h-q39-how-should-jwt-validation-work-across-many-services)

### Q199. Oversized nested JSON bodies under the rate limit

> **Scenario.** A public open data API behind API Management receives 50 MB JSON bodies with very deep nesting. Backend CPU stays at 100%, but the requests are under the rate limit. Which gateway policies and limits stop this heavy use of resources? What do they cost in latency?

> **The idea:** A rate limit counts requests, not the work each one costs. Limit body size and shape as well.

#### Architectural answer

**1. Root cause / core challenge**

A rate limit counts **requests, not how much work each one costs**. Ten 50 MB requests cost the backend more than ten thousand small ones. Reading a deeply nested document uses CPU and memory, and large buffers give the garbage collector (memory clean-up) more work. OWASP calls this **API4:2023 Unrestricted Resource Consumption**.

Nothing on the path limits the body size:

- Learn's gateway limits list request body size as **unlimited on the classic tiers** and **1 GiB on v2**. Without a validation policy, 50 MB goes straight through.
- API Management has **no JSON depth setting for REST APIs**. `max-depth` exists only on `validate-graphql-request`.
- If the backend is ASP.NET Core, Kestrel's default `MaxRequestBodySize` is 30,000,000 bytes (about 28.6 MB), which would reject 50 MB. So someone raised it, or the backend uses something else. Check.
- System.Text.Json allows a depth of 64 by default. A parser with a higher limit, or none, makes deep nesting worse.

How to prove it: from `ApiManagementGatewayLogs`, chart `RequestSize` percentiles by caller and operation next to backend CPU. Then check if `BackendTime` rises with `RequestSize`.

**2. Production architectural fix**

1. **Reject by size before anything reads the body.**
   - `validate-content` has `max-size`, checked against `Content-Length` (the header that states the body size).
   - For compressed bodies it uses the size after decompression, which stops compression bombs (tiny files that expand hugely).
   - The policy reference allows up to 4 MB. Learn's runtime limits table lists 100 KiB as the body size for this policy, so test which one applies to your tier.
   - Chunked uploads (sent in pieces) have no `Content-Length`. So for this API require it, and return 411 when it is missing.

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

2. **Limit the shape with the schema** (the description of allowed data).
   - In the OpenAPI schema set `maxItems`, `maxLength` and `additionalProperties: false`, with no recursive `$ref` (a type that contains itself). Then a document nested deeper than the schema allows fails validation.
   - Validate in the gateway with `action="prevent"`.
   - Set the backend parser's maximum depth yourself, for example `MaxDepth = 16` (illustrative), as a second layer of protection.
3. **Charge by cost, not by count.** The `increment-count` above adds one unit for every 100 KB. Learn notes that a count written as an expression is worked out at the end of the outbound steps. So the limit blocks from the *next* call. On classic tiers, `quota-by-key` can also limit bandwidth in kilobytes per period.
4. **Protect the backend's capacity.** Add `limit-concurrency` on the costly operations and a short `timeout` on `forward-request`. Learn recommends both for API4.
5. **Edge and guardrail.**
   - A Front Door WAF custom rule on size can drop large requests early.
   - Learn's FAQ says Front Door WAF does not decompress compressed bodies. So the gateway's decompressed check is the one that counts.
   - Add tests that send bodies that are too large and too deep, and alert on `RequestSize` p99.

**Delay added.** The `Content-Length` check is almost free. Schema validation must read and parse the body. Learn says throughput falls as the schema and body grow, and schema size matters more.

Schemas of several megabytes can cause timeouts. Checking size first keeps the parsing limited. Load test with bodies like real ones before you switch to prevent.

**3. Key trade-offs**

- **A strict `max-size`** blocks real users who send large batches. Give them a separate bulk route that uploads to storage and processes later.
- **`prevent` on schema validation** turns small schema differences into 400 errors. Run `detect` first and watch the logged errors.
- **Limits based on size** are fairer but harder to explain. Publish how cost is counted.
- **Requiring `Content-Length`** rejects clients that send in pieces. Apply it to this API only.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just let the WAF handle it?
>

> **Quick answer:** Only partly. On Application Gateway WAF (CRS 3.2 or later, and DRS) you can set the maximum body size and the inspection limit separately, so it can reject large bodies. But it does not know your schema, your nesting rules or the cost per caller. Use the WAF as a rough outer filter, and API Management as the one that knows the API contract.

> 🔗 **Go deeper:** [OWASP API Security Top 10 2023](#sec-cheatsheet/h-owasp-api-security-top-10-2023) · [What to offload, and what never to offload](#dp-gateway-bff/h-what-to-offload-and-what-never-to-offload)

### Q200. Revision made current breaks older mobile clients

> **Scenario.** A telecom team makes a new API Management revision current to ship a bug fix. Then 200,000 mobile users on an older app version start getting data format (schema) errors. What difference between revisions and versions caused this? What release process do you enforce?

> **The idea:** A **revision** changes the same API for all callers. A **version** lets callers choose. Breaking changes need a new version.

#### Architectural answer

**1. Root cause / core challenge**

The two features do different jobs:

- **A revision** is a change to the *same* API on the *same* URL. Learn says the current revision serves every request that does not name a revision with `;rev=n`. So making a revision current switches every caller at once. Callers cannot choose, and there is no gradual release.
- **A version** is a separate API resource in a **version set**, chosen by path, header or query string. An old app keeps calling v1 while new apps call v2.

Learn's advice is clear. Use versions for breaking changes (changes that break old clients) and revisions for small, safe changes. The "bug fix" changed the contract. It could be a renamed field, a changed type or a new enum value (a new option in a fixed list). Or it could be a field that can now be empty.

The old app reads responses strictly and rejected it. The newer app was built with the new shape, so it passed testing.

How to prove it:

- `ApiManagementGatewayLogs` has an `ApiRevision` column. Errors should start in the minute the new revision became current.
- Split failures by the app version header in `RequestHeaders`.
- Compare the OpenAPI descriptions of the two revisions with a tool that finds breaking changes.

**2. Production architectural fix**

1. **Go back now.** Set the previous revision as current. Learn documents this as the way to roll back, through the portal or `New-AzApiManagementApiRelease`. It takes minutes. Confirm that errors fall, checking by `ApiRevision`.
2. **Release the fix again without breaking anyone.**
   - Only add things: a new field next to the old one, keep old enum values, and use safe defaults.
   - If it must break, create **v2** in a version set with the version in the path (`/v2/`), which is easiest for mobile clients and caches. Learn supports "Create Version from Revision".
   - Old apps stay on v1. A `set-body` change in API Management, or a backend adapter, keeps v1's shape while one backend serves both.
3. **Test revisions before they become current.**
   - Call the new revision with `;rev=n` from CI.
   - Learn notes that a revision that is not current has the same security settings by default, so add an `ip-filter` to keep it internal.
   - Replay recorded requests from every supported app version against it. These are contract tests from the client's side.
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

   - A breaking change fails the revision path and forces a new version.
   - The release note becomes the change log, which Learn says is shown in the developer portal.
5. **Manage versions over their whole life.**
   - Publish how long versions are supported, such as the current one and two before it. Learn's OWASP guidance suggests promising at most two or three older versions.
   - Announce retirement with a `Sunset` header (RFC 8594).
   - Have the app check an endpoint that gives the oldest supported version. Then you can ask users to upgrade before you retire anything.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Only revisions | One URL, instant rollback | Every change reaches every client at once |
| New version for each breaking change | Old apps are not affected | Two contracts to secure, monitor and retire |
| Gateway changes that keep the old shape | The backend can move forward | Policy code that you must test and delete later |
| Contract tests per app version | Finds this before release | Test data to maintain for each supported version |

#### Follow-up question and quick answer

> **Follow-up:** Why not release every change as a new version and never use revisions?
>

> **Quick answer:** Too many versions is a risk too. Each live version needs patches, security controls and monitoring. OWASP API9 (improper inventory management, meaning you lose track of your APIs) is about exactly those forgotten old versions. Keep versions for contract changes, and revisions for internal fixes and small policy changes.

> 🔗 **Go deeper:** [Designing APIs that don't break your customers' phones](#services-gateways/h-designing-apis-that-don-t-break-your-customers-phones) · [Versioning: web and mobile are not the same problem](#dp-gateway-bff/h-versioning-web-and-mobile-are-not-the-same-problem) · [API versioning in ASP.NET Core](#services-gateways/h-api-versioning-in-asp-net-core)

> **Module 4 is complete.** The answers continue in [Module 5 answers · Microservices & Distributed System Patterns](#sa-m05).

## Summary

- Health probes decide failover, so make them test what matters without sinking every server.
- Protect the origin as well as the edge, or callers can go around it.
- Check timeouts, size limits and cache keys for each kind of traffic.
- DNS-based failover is slowed by caching and doesn't know about your data.
- In API Management, control who can change shared policies, and release breaking changes as new versions.

## Next steps

- [Module 5 answers, microservices patterns](#sa-m05)
- [Index Part 1, Modules 1 to 5](#sa-index-1)
- [API gateway and backend-for-frontend](#arch-gateway-bff)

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
