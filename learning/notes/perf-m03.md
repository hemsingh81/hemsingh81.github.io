---
title: Module 3 answers · Cloud and infrastructure optimisation (Q105–Q156)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 3 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering multi-region, edge and CDN topologies, cold starts and provisioned capacity, autoscaling design, network latency and egress across hybrid and multi-cloud paths, FinOps cost-to-performance, and modernisation bottlenecks, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 3 of the performance engineering interview bank. The scenarios cover multi-region, edge and CDN topologies, cold starts and provisioned capacity, autoscaling design, network latency and egress across hybrid and multi-cloud paths, FinOps cost-to-performance, and modernisation bottlenecks, drawn from banking, e-commerce and social networks.

**All 52 answers are here: Q105–Q156.** 30 are pitched at Solution Architect level and 22 at Enterprise Architect level; each answer says which. The previous module is [Module 2 answers](#perf-m02). The next module continues in [Module 4 answers](#perf-m04). The titles are also listed in the [master index](#perf-index/h-module-3-cloud-and-infrastructure-optimisation-q105-q156).

Product behaviour, defaults, limits, versions and dates were checked against Microsoft Learn and other official documentation in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and snippets marked "shape only" show the idea rather than a tested script. Timings, volumes and ratios not in a scenario are illustrative. No prices are given apart from the scenarios' own figures. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon, then an everyday scene that works the same way, and where that comparison breaks. |
| **1. Root cause / core challenge** | The resource that saturates first, the hidden limit or coupling, and how to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail. Enterprise Architect answers add the standard, funding model or governance that makes it stick across teams. |
| **3. Key trade-offs** | What the fix costs, ending with where it stops working. |
| **Edge cases and exceptions** | The odd inputs, races and platform exceptions that bend the answer, and what to do about each. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example** that puts the scenario's numbers through the sums. Each section ends with a **mini-challenge**, and the page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read. Spend 30 seconds naming the resource that saturates first and putting a number on it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Multi-region, edge and CDN topologies (Q105–Q113)

### Q105. Long-tail video misses drag APAC first frame

> **Scenario.** A short-video social app serves 140 Gbps at peak through Front Door from a single Blob Storage origin in West Europe. Its edge cache-hit ratio is 96% for the top 5% of clips but 41% for the long tail, which makes up 60% of views in South-East Asia, where p95 time to first frame is 2.6 s against a 1 s target. Do you replicate origins regionally, pre-position segments, or change segment size and cache keys, and how do you prove which lever moves first-frame time?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** Viewers in South-East Asia wait more than two seconds for a video to start, mostly when they pick a less popular clip. Those clips live only in Europe, so each first play crosses the world. Viewers facing a black screen swipe away, and watch time goes with them.

**The everyday analogy:** Think of a small-town library branch. Bestsellers sit on its shelves, but an obscure title must be ordered from the national depository in another country, and each branch orders its own copy even if the next branch has one. The regional origin is a depository in the same country; the cache-key fix stops every reader getting a personally labelled copy. Where the analogy breaks: a library tells you a book is on order, while an edge evicts a cold clip silently and you only find out from the next miss.

#### Architectural answer

**1. Root cause / core challenge**

Do the miss arithmetic first. In South-East Asia, 60% of views are long tail at a 41% hit ratio, so about 0.60 × 0.59 = **35% of all views start with an edge miss**. The head adds only about 0.40 × 0.04 = 1.6%. A p95 of 2.6 s is therefore a miss-path number, and every miss travels to West Europe and back.

Three mechanisms make each miss expensive:

- **Each edge site keeps its own cache.** Learn says so plainly, and Front Door documents no shared regional cache tier. A clip watched 30 times a day across a dozen South-East Asian points of presence (illustrative) may never be warm in any of them.
- **First frame is several fetches in series.** Manifest, initialisation segment and first media segment each cross a long-haul round trip on a miss (well over 100 ms; take the real figure from Azure's latency statistics), and a multi-megabyte segment needs more round trips while TCP's window grows.
- **TTL is not the limit.** Learn notes that rarely used content may be evicted before it expires, so longer TTLs move nothing.

**How to prove it:** have the player log time to first frame (TTFF) with the `X-Cache` value of its first segment (`TCP_HIT`, `TCP_REMOTE_HIT` or `TCP_MISS`). Split p95 TTFF by country, head versus tail and hit versus miss. If hit sessions already meet 1 s, the levers are miss rate and miss cost. Then count distinct cache keys per clip and PoP in the Front Door access log.

**2. Production architectural fix**

Apply the levers in order of cost and speed of evidence:

1. **Fix the cache key first: days of work, almost free.** Per-viewer tokens, session IDs or analytics parameters under "Use Query String" give every viewer a private copy. Set **Include Specified Query Strings** with only the rendition and segment parameters, and enforce access on the manifest. Trim the ladder for tail clips (three rungs, not six) so each rung collects more hits.
2. **Cut the cost of the remaining misses with a regional origin.** The transcoder writes every rendition to a second storage account in Southeast Asia, and a clip is published only when both copies exist, so the near origin never 404s a new upload. With latency routing, Asian edges pick it and European edges keep West Europe.
3. **Shrink the critical path.** Start on a low rendition with a 1–2 s first segment, make VOD manifests and init segments long-lived (they never change), and fetch init and first segment in parallel.
4. **Pre-position only what you can predict.** Front Door documents no prefetch API, and a synthetic request warms only the PoP it lands on. When a creator with a large Asian audience publishes, request the first segments from in-region probes; don't try this for the whole tail.

**Illustrative arithmetic for step 2:** if a miss needs about 8 sequential round trips (three requests plus slow start) and each drops from about 170 ms to about 35 ms, each miss saves about 8 × 135 ms ≈ 1.1 s.

```mermaid
flowchart LR
  P["Player in Jakarta"] --> E["Azure Front Door<br/>edge PoP"]
  E -->|"hit"| P
  E -->|"miss today"| WE["Storage Account<br/>West Europe"]
  E -->|"miss after fix"| SEA["Storage Account<br/>Southeast Asia"]
  T["Transcoder"] --> WE
  T --> SEA
```

**Proving which lever moved first-frame time.** Ship one lever at a time to 10% of South-East Asian users, by giving them a different media hostname through remote config. Each lever leaves its own fingerprint: the cache-key fix raises the **hit ratio**; the regional origin cuts **miss-path TTFF** with the hit ratio unchanged; shorter first segments cut **TTFF on hits and misses alike**.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Cache-key clean-up | More hits for every clip, no new infrastructure | Segment URLs stop carrying auth; protect the manifest instead |
| Regional origin | Each miss becomes a regional round trip | A second copy of the catalogue and a dual-write pipeline |
| Short first segment | Fewer bytes before first frame | More requests; slightly worse compression |
| Pre-positioning | Warm start for predictable hits | Synthetic egress; warms only the probed PoPs |

**Where this stops working:** a second full copy pays only while the engagement those seconds buy exceeds its storage and write cost. For clips with almost no Asian audience, copy by predicted audience geography and let the rest pay the long-haul miss.

**Edge cases and exceptions:**

- **Takedowns must hit both origins.** A removal that deletes only the West Europe copy leaves the clip playable from Southeast Asia. Delete from both, then purge, and alert on any clip found in one origin only.
- **Re-encoding under the same URL.** A long-lived init segment from the old ladder paired with media segments from the new one gives decode errors that look like player bugs. Version the path on every re-encode.
- **Viewers who give up never log a first frame.** If TTFF is recorded only on success, sessions abandoned at 4 s vanish and p95 looks better than reality. Log abandonment before first frame as a censored TTFF and keep it in the split.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise segment TTLs to 30 days so the tail stays cached?
>
> **Quick answer:** TTL isn't what removes long-tail clips; eviction under cache pressure does, and Learn says unpopular content can go before it expires. A longer TTL only helps clips that are already hot, which are already at 96%. Raise the tail's hit ratio with fewer cache keys per clip, and cut the miss cost with a nearer origin.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Deep dive 7 · CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door) · [Q188. Fast servers and slow first frames](#perf-m04/h-q188-fast-servers-and-slow-first-frames)

### Q106. Payments traffic flaps between two near regions

> **Scenario.** A retail bank's payments API runs active-active in two Azure regions 11 ms apart behind Front Door, with the origin group's latency sensitivity set to 0 ms. Customers who sit between the regions flip from one to the other several times an hour, so each region's connection pools, token caches and in-memory reference data run half-cold, and p99 rises from 160 ms to 720 ms. How do you tune routing, and when should a customer be pinned to a home region instead?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** Customers who sit between two data centres get bounced from one to the other several times an hour, and each new data centre looks up their details from scratch. A payment that should take a fifth of a second sometimes takes three-quarters of one, and that tail shows up as abandoned transfers and support calls.

**The everyday analogy:** Picture two tailors at opposite ends of your street, equally close. Go to whichever has the shorter queue and neither keeps your measurements, so every visit starts with the tape measure. Choose one and they already know your size. Where the analogy breaks: the spare tailor can't start measuring until you walk in, but your other region can, and must, keep shared reference data warm before anyone fails over.

#### Architectural answer

**1. Root cause / core challenge**

With latency sensitivity at 0 ms, Learn says Front Door always forwards to the fastest available origin, and each Front Door environment measures origin latency on its own from its health probes. For a customer roughly midway between the regions, the two measurements differ by a millisecond or two and swap as probe samples move. Unicast routing adds a second source of flips: the PoP is chosen at DNS resolution from the client's or resolver's IP, so a phone moving between Wi-Fi and mobile data can land on a PoP that prefers the other region.

Each flip sends the customer to a region where their data isn't warm:

- the token and introspection caches hold nothing for them;
- reference data loads lazily on first touch;
- connections to their ledger partition may need opening.

So the 720 ms p99 is the cold path. The routing saves at most 11 ms of geography and pays about 560 ms of cold start for it.

**How to prove it:** from the access log, count origin switches per customer per hour (log a hashed customer ID header). In Application Insights, tag each request with "first request in this region for this customer within 10 minutes". If the p99 tail is mostly first-after-switch requests, the diagnosis holds.

**2. Production architectural fix**

1. **Don't just raise the sensitivity.** Setting it to, say, 20 ms puts both regions inside the acceptable band for almost everyone, and then weights spread requests round-robin. That flips customers on every request, not several times an hour. Sensitivity needs affinity alongside it.
2. **Give each customer a home region.** Make it the region that owns their ledger partition. Store it in the profile, return it at login, and have the app and partner SDKs send it as `x-home-region`. In Front Door, build two origin groups with **priority** routing: `og-home-weu` (West Europe 1, North Europe 2) and its mirror. A rule set matches the header and overrides the origin group. Health probes still move customers to the other region if their home fails.

```bicep
// shape only - check the current docs and API version
resource homeWeu 'Microsoft.Cdn/profiles/ruleSets/rules@2024-02-01' = {
  parent: paymentsRules
  name: 'homeWeu'
  properties: {
    order: 1
    conditions: [ { name: 'RequestHeader', parameters: {
      typeName: 'DeliveryRuleRequestHeaderConditionParameters'
      selector: 'x-home-region'
      operator: 'Equal'
      matchValues: [ 'weu' ] } } ]
    actions: [ { name: 'RouteConfigurationOverride', parameters: {
      typeName: 'DeliveryRuleRouteConfigurationOverrideActionParameters'
      originGroupOverride: {
        originGroup: { id: ogHomeWeu.id }
        forwardingProtocol: 'HttpsOnly' } } } ]
  }
}
```

3. **Treat the header as a routing hint, never as authority.** A customer who forges it only reaches a colder region. Authorisation and data placement still come from the token and the partition map.
4. **Why not Front Door's session affinity?** It uses session cookies (`ASLBSA`), it isn't set on cacheable responses, and it ends with the session. Browsers keep it; many mobile and partner clients don't, and it doesn't survive an app restart. A home region is deterministic across devices.
5. **Keep the other region warm enough for failover.** Load reference data at start-up behind the readiness probe, set minimum pool sizes, and cache token-signing keys in both regions. A failover must not bring the 720 ms tail back.

**When to pin.** Pin when a request's cost depends on per-customer state held in one region: write ownership, session state or per-customer caches. Don't pin anonymous, read-only APIs such as FX rates or the branch finder; keep latency routing for those. The break-even is easy: a customer pinned to the farther region pays at most 11 ms per call, while one cold request costs about 560 ms. Pinning wins if it prevents more than one cold request in every 50.

**Guardrail and evidence.** Make "origin switches per customer-hour" an SLI with a target near zero outside failovers. Then run a game day: fail one region at peak load and measure the survivor's p99 for the first 10 minutes.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Latency routing, 0 ms | Lowest network latency per request | Flapping and cold caches near the midpoint |
| Sensitivity plus weights | Even load | Per-request flipping; worse for stateful paths |
| Home region by header | Warm caches, single writer per customer | Up to 11 ms extra for some customers; SDK change |

**Where this stops working:** a home region concentrates load. Each region still needs headroom for the other's customers during failover. Adding a third region turns re-homing into a data migration, not a routing change.

**Edge cases and exceptions:**

- **One customer, accounts in two partitions.** A business with entities whose ledgers live in different regions has no single home. Send the hint per account acted on, not per login.
- **Clients that drop the header.** Older SDKs and some proxies never send `x-home-region`, so their traffic falls back to latency routing and keeps flapping. Track the hint-less share per client version.
- **Failback that is too eager.** Once the home region's probes turn healthy, priority routing moves its customers straight back, onto caches that emptied during the outage. Keep the health endpoint failing until warm-up completes.

#### Follow-up question and quick answer

> **Follow-up:** A customer travels to Singapore for a month. Do you re-home them?
>
> **Quick answer:** No. They pay the long path on each call, but their ledger, caches and session stay in one place, and Front Door carries the traffic from a nearby PoP. Re-homing moves write ownership, so do it only for a permanent move, as a planned migration with a fenced cut-over.

> 🔗 **Go deeper:** [Global traffic routing: getting users to a healthy region](#sd-multi-region/h-global-traffic-routing-getting-users-to-a-healthy-region) · [Front Door: origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes) · [Q44. Home-region writes slow travelling messengers](#perf-m01/h-q44-home-region-writes-slow-travelling-messengers)

### Q107. Three CDNs and fourteen sites with uneven hits

> **Scenario.** A global fashion retailer runs 14 country storefronts across three CDN contracts inherited from regional acquisitions, plus Front Door for its newest markets. Cache-hit ratios range from 55% to 93%, mobile p75 Largest Contentful Paint differs by 1.9 s between countries serving identical pages, and each team sets its own cache keys and TTLs. The board asks whether to consolidate onto one edge. What evidence settles it, and which edge standards would you make mandatory for every team?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** Fourteen online shops serve identical pages, yet shoppers in some countries wait nearly two seconds longer to see the main product picture. The board wants to know whether moving to one delivery network fixes it. A wrong guess costs a migration and the sales anyway.

**The everyday analogy:** Think of a restaurant chain with 14 franchises serving one menu, where each kitchen wrote its own recipe cards and buys from its own supplier. One supplier for all helps only if the supplier was the slow part; if cooks prepare everything from scratch per order, a new supplier delivers to the same muddle. The edge standards are the shared recipe card. Where the analogy breaks: diners differ little from town to town, but phones and mobile networks differ a lot, so part of any country gap belongs to neither supplier nor kitchen.

#### Architectural answer

**1. Root cause / core challenge**

The board's question assumes the edge network causes the 1.9 s gap. Identical pages can differ in LCP for three different reasons:

- **Edge footprint:** the CDN is slow or poorly connected in that country.
- **Configuration:** cache keys, TTLs, compression, image handling and where the origin sits.
- **Population:** cheaper phones and slower mobile networks in some markets.

Hit ratios from 55% to 93%, with every team setting its own keys and TTLs, point at configuration. Consolidation fixes footprint only if the chosen edge is better in those countries. It fixes configuration only if standards come with it; otherwise you move four sets of bad keys onto one vendor.

**How to prove it:** split mobile p75 LCP per country into its four parts: time to first byte, resource load delay, resource load duration and element render delay. If the gap sits in TTFB and load duration, and tracks cache status, it's the edge or its configuration. If it sits in render delay, it's the front end and the devices, and no CDN decision will fix it.

**Worked example:** the miss rate, not the hit ratio, drives origin trips. At 55% hits, 450 of every 1,000 requests go to the origin; at 93%, only 70 do, so the worst storefront makes about 6.4 times as many trips. If an origin trip adds about 150 ms (illustrative), that is about 0.45 × 150 ≈ 68 ms of average added wait against 0.07 × 150 ≈ 11 ms. Misses alone explain tens of milliseconds, not 1.9 s, unless HTML and LCP image both miss in series against a slow origin: decompose LCP before you blame the CDN.

**2. Production architectural fix**

**The evidence that settles it**, gathered in about six weeks:

1. **RUM decomposition**, as above, for all 14 countries over a full trading cycle.
2. **Normalised hit ratio** by content class (immutable assets, images, HTML, APIs), by requests and by bytes. A storefront at 55% that caches no HTML isn't comparable with one at 93% that does.
3. **A head-to-head on the same configuration.** In the three worst countries, apply the standard cache policy on the incumbent CDN and on the candidate edge, then split users between them through client-side bucketing or weighted DNS for two to four weeks, including one promotion. Compare mobile p75 LCP, TTFB on misses and origin offload.
4. **Total cost of ownership:** price per TB and per request, contract minimums and exit dates, origin egress, and the people cost of four configurations, four WAF rule sets and four purge APIs. Also check for retiring products: Azure CDN Standard from Microsoft (classic) retires on 30 September 2027.

**The decision rule.** Consolidate if, with the standards applied, the single edge is within an agreed tolerance in every country (for example, no more than 100 ms worse at p75 LCP, illustrative) and costs no more in total. Keep a second CDN only by exception, for a country where the measured gap exceeds the tolerance. Migrate in waves aligned to contract exit dates, low-risk markets first, never inside a peak-season freeze.

**The mandatory edge standards**, owned by the platform team as one infrastructure-as-code module:

- **Cache key:** an allow-list of query parameters (drop `utm_*` and click IDs), no cookies in the key, normalised case.
- **Static assets:** content-hashed file names, a one-year TTL with `immutable`, and no purges for releases.
- **HTML:** cache the anonymous shell with a short `s-maxage`; personalise elsewhere.
- **Bytes:** compression on all text types, and responsive images in AVIF or WebP from a fixed width ladder.
- **Origin:** reachable only through the edge, for example through Private Link on Front Door Premium.
- **Purge:** by API from the pipeline only, never by hand in a portal.
- **Measurement:** RUM on every storefront, and a per-country SLO of mobile p75 LCP at or below 2.5 s, the Core Web Vitals "good" threshold.

**Enforcement.** A conformance test in every storefront pipeline requests sample URLs and fails the build on a missing `Cache-Control`, a cookie in a cacheable response, or a query parameter outside the allow-list.

**Who decides and how success is measured.** The architecture board recommends, procurement and the CFO own the contracts, and the digital director owns the LCP SLO. Success means the LCP gap between countries narrows to under 0.5 s (illustrative), every content class meets its hit-ratio target, and delivery cost per order falls.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Standards only, keep three CDNs | Fast, no migration risk | Four configs and WAFs to keep in step |
| One edge with standards | One policy, one WAF, one bill | Migration effort; vendor concentration |
| Multi-CDN with steering | Best edge per country; outage cover | Steering logic, double config, lower volume discounts |

**Where this stops working:** if a market's best local edge beats the consolidated one by more than the tolerance, or a regulator requires in-country delivery, one edge loses there. Multi-CDN by exception then wins for that country.

**Edge cases and exceptions:**

- **"Hit" means different things per vendor.** One CDN counts a revalidated `304` as a hit, another as a miss, and some leave errors out. Recompute every hit ratio from raw logs under one definition before you compare 55% with 93%.
- **Consent banners bias RUM.** Where more shoppers decline analytics cookies, the sessions you keep may lean towards newer, faster devices. Compare sample sizes per country before comparing medians.
- **Multi-CDN multiplies certificates.** With steering, every hostname needs a valid certificate on every vendor. One missed renewal breaks one country only, the outage nobody notices first. Automate renewals and probe each edge directly.

#### Follow-up question and quick answer

> **Follow-up:** A vendor offers a large discount for a three-year, all-countries contract if you sign this quarter. Do you?
>
> **Quick answer:** Not before the head-to-head. Write per-country performance terms into the contract, such as p75 TTFB on misses and an exit clause, because once you're consolidated, performance is the one thing you can't negotiate back.

> 🔗 **Go deeper:** [Q83. Twenty-five brands and two CDNs purge at different speeds](#perf-m02/h-q83-twenty-five-brands-and-two-cdns-purge-at-different-speeds) · [Q156. Migrating classic Front Door and CDN before retirement](#sa-m04/h-q156-migrating-classic-front-door-and-cdn-before-retirement) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q108. Personalised product pages defeat the edge at 60x

> **Scenario.** A marketplace's product pages are fully personalised, carrying price, stock, recommendations and the shopper's name, so the edge caches nothing and the origins take every request. The next flash sale is forecast at 60 times normal traffic, about 300,000 page views a second, against a 400 ms p99 page budget. Where do you cut each page into an edge-cacheable shell and small dynamic fragments, and how do you make sure a cached shell can never show a wrong price?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** Every product page is built from scratch for every shopper, because a small part of it, such as their name and the price they see, is personal. On sale day that means building 300,000 pages a second, which the servers can't do. A careless shortcut shows someone the wrong price.

**The everyday analogy:** Think of a sweet shop at Diwali. Identical boxes are packed the night before with no price on them. The price lives on a chalkboard by the till, and the assistant writes your name on the box as you collect it. Boxes are the shell, the chalkboard the live fragment, the name the client-side value. Where the analogy breaks: everyone reads the chalkboard at the same instant, but a micro-cached fragment can be up to a second old at an edge, which is why the till, the checkout, re-prices.

#### Architectural answer

**1. Root cause / core challenge**

A few hundred bytes of personal data make a 100 KB page uncacheable. Today every one of the 300,000 views a second runs a full server render, and each render calls price, stock, recommendations and profile: about 1.2 million internal calls a second, against origins sized for about 5,000 views a second (300,000 ÷ 60).

Front Door's rules decide where the cut falls: `private` and `no-store` responses are never cached, requests with an `Authorization` header are cached only if the response explicitly allows it, and `Set-Cookie` is stripped from cacheable responses. So the shell must carry no user state. Classify each element by who it varies for and how fast it changes:

| Element | Varies by | Changes | Where it lives |
|---|---|---|---|
| Layout, images, title, specs | Product | Daily | Shell, cached at the edge |
| Price | Product, plus a few segments | At scheduled times; rare corrections | Live fragment, micro-cached |
| Stock | Product | Every second in a sale | Live fragment, as bands |
| Recommendations | User | Minutes | Loaded after LCP; can be dropped |
| Name | User | Rarely | Client-side only |

**How to prove it:** trace one page and count bytes and calls per element; typically under 3% of the HTML depends on the user.

**2. Production architectural fix**

1. **Cache the shell.** Render it anonymously, with no price and no name, with `Cache-Control: public, s-maxage=300` and versioned asset URLs. Front Door does no edge-side includes, so compose on the client. The hero image and title, which LCP measures, paint straight from the edge.
2. **One batched live fragment.** The shell calls `GET /pdp-live?sku=…&seg=…` once, which returns price, price version and a stock band ("in stock", "few left", "sold out"). Each pod serves it from an in-memory price book and stock view, both fed by events. Each call is then a hash lookup: 300,000 calls a second at about 0.2 ms of CPU each is about 60 cores (illustrative), against thousands for full renders.
3. **Recommendations off the critical path.** Serve precomputed top-N from cache after first paint; under load, show "popular in this category".
4. **The name never touches the server render.** Read it on the client from a display cookie or local storage.

**Making a wrong price impossible:**

- **The shell carries no price, ever.** A template lint in CI fails the build if the shell binds to a price field.
- **No cached fragment outlives a scheduled change.** The price service knows each sale's effective times, so it sets `s-maxage` to the smaller of 1 s and the seconds until the next scheduled change. Front Door reads `s-maxage` before `max-age`. Load sale prices into the pods before the start time so nothing needs fetching at T0.
- **The basket is authoritative; the page is advisory.** Basket and checkout always re-price from the source of truth and show any changed price before payment. Purge after an emergency correction, but never rely on purge timing.
- **Segments go in the key; users never do.** A member price uses one include-listed parameter (`seg`) with a handful of values.

```csharp
// shape only - check the current docs
app.MapGet("/pdp-live", (string sku, string seg, PriceBook book,
    StockView stock, HttpContext ctx) =>
{
    var now = DateTimeOffset.UtcNow;
    var p = book.Current(sku, seg, now);        // in-memory, event-fed
    var secs = p.NextChangeAt is { } t ? (t - now).TotalSeconds : 1;
    var ttl = (int)Math.Clamp(Math.Floor(secs), 0, 1);
    ctx.Response.Headers.CacheControl = ttl > 0
        ? $"public, s-maxage={ttl}, max-age=0" : "no-store";
    return Results.Ok(new { sku, p.Amount, p.Currency, p.Version,
        band = stock.Band(sku) });
});
```

**Budget check.** Shell from the edge plus one origin round trip with a sub-millisecond lookup fits 400 ms p99 comfortably. Prove it with a load test at 300,000 views a second that includes T0, when every micro-cached fragment expires at once.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Client-side composition | Works with any edge; shell fully cacheable | Price paints a moment after the shell; needs JavaScript |
| Micro-cached price fragment | Origin load set by products, not views | Up to 1 s of staleness for unscheduled changes; checkout must re-price |
| Stock as bands | Cacheable, stable | Shoppers see "few left", not an exact count |

**Where this stops working:** if prices become truly per-user (individual dynamic pricing), the price fragment can't be shared at all. The origin then needs regional capacity for 300,000 uncached price calls a second, or the business accepts segment-level pricing.

**Edge cases and exceptions:**

- **Tabs left open across T0.** A shopper who loaded the page before the sale still sees the old price. Re-request the fragment on `visibilitychange` or `pageshow` when its price version is out of date; checkout catches the rest.
- **Clock skew at the boundary.** Each pod computes the TTL from its own clock, so a pod a few hundred milliseconds slow can serve the pre-sale price just after T0. Keep clocks synchronised and switch to `no-store` a couple of seconds before each change, not one.
- **No JavaScript, no price.** Shoppers with scripts blocked, and some price-comparison crawlers, see no price. Offer a server-rendered fallback on a separate, uncached route, for example behind a `<noscript>` link.

#### Follow-up question and quick answer

> **Follow-up:** Marketing wants the shopper's name in the header at first paint. Can the shell include it?
>
> **Quick answer:** No: one bug that puts a name into cached HTML shows that name to everyone at that PoP. Paint it from a client-side value in the same frame. Add a synthetic test that fetches the shell as two different users and fails if the bodies differ.

> 🔗 **Go deeper:** [Q86. Personalisation drops the edge hit ratio to 31 percent](#perf-m02/h-q86-personalisation-drops-the-edge-hit-ratio-to-31-percent) · [Q80. Four stacked TTLs delay price changes 41 minutes](#perf-m02/h-q80-four-stacked-ttls-delay-price-changes-41-minutes) · [Q3. CDNs and Cache-Control headers](#sd-interview-tier1/h-q3-what-does-a-cdn-do-and-how-do-cache-control-headers-decide-what-it-caches)

### Q109. Four million live viewers on one region

> **Scenario.** A social app runs live reactions and chat for a global awards show with 4 million concurrent WebSocket connections, all terminated in one European region. Viewers in Australia see reactions 2.8 s after they happen, against 0.6 s in Europe, and the reconnect storm after a brief regional blip took 11 minutes to settle. How do you distribute connection termination and fan-out across regions, and what does that cost you in message ordering and duplicate delivery?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** During a global awards show, fans in Australia see everyone's reactions nearly three seconds late, because every viewer is connected to one place in Europe. After a brief hiccup there, getting everyone back in took eleven minutes, long enough to miss several awards.

**The everyday analogy:** Imagine one announcer at a cricket ground in London reading out every cheer, by phone, to grounds around the world. Australia hears the roar late, and the phone line jams. Better: each ground has its own public-address system, and the scoreboard shows a running crowd count instead of reciting every cheer. Where the analogy breaks: cheers can be added up in any order, but chat messages can't, so a chat room still needs one ground that keeps the official order.

#### Architectural answer

**1. Root cause / core challenge**

Distance explains only part of the gap. Australia to Europe is a few hundred milliseconds round trip, but the gap is 2.2 s, so most of it is **queueing**:

- **One fleet writes every frame**, and sending each reaction as its own message multiplies frames by the reaction rate.
- **Long, lossy paths fill send buffers.** With packet loss TCP's window stays small, so frames for distant viewers queue behind earlier ones.

The 11-minute reconnect storm is arithmetic too. Four million clients reconnecting in about 660 s is about 6,000 successful connections a second. Each one costs a TLS handshake, token validation, group joins and a backfill. Clients that retry on short, fixed timers keep the handshake path saturated.

**How to prove it:** stamp each message with its server publish time and measure receive lag on clients by country, correcting with a measured round-trip estimate. On the server, chart per-connection send-queue depth and connection attempts against successes per second during the blip.

**2. Production architectural fix**

1. **Batch before you distribute.** Reactions are counters, not conversations. Aggregate them per stream every 100–250 ms and send "+12,431 hearts" instead of 12,431 messages. For huge chat rooms, sample or rate-limit what each viewer receives. This alone can cut frame volume by orders of magnitude.
2. **Terminate connections near viewers.** Two options:
   - **Managed:** Azure Web PubSub Premium with geo-replication. The service's name resolves through Traffic Manager to the nearest replica, and the service synchronises messages between replicas over Microsoft's backbone. Each replica has its own units and is billed separately, cross-region transfers incur egress, and a primary allows up to eight replicas.
   - **Self-managed:** regional WebSocket tiers on AKS, each subscribed once to a regional copy of the event stream.

   Either way, the publisher sends each batch once per region, and fan-out to connections happens locally.
3. **Size it.** Learn lists 1,000 concurrent connections per unit, and up to 1,000 units per instance on Premium_P2. So one replica tops out near 1 million connections. Split 4 million viewers by audience share across replicas or sharded resources, and leave headroom so one region's viewers can fail over to their neighbours. Check the current limits page before you commit.
4. **Tame reconnects.** Clients back off exponentially with full jitter (for example a 1 s base and a 30 s cap). Pre-issue connection tokens so a reconnect doesn't call the identity service. Send current counters on reconnect, not history. A regional blip now reconnects about a quarter of the audience, spread over a minute: roughly 17,000 connections a second in that region.

```mermaid
flowchart LR
  S["Reaction and chat producers"] --> A["Aggregator<br/>100 to 250 ms batches"]
  A --> EU["Replica<br/>West Europe"]
  A --> AU["Replica<br/>Australia East"]
  A --> US["Replica<br/>East US"]
  EU --> V1["EU viewers"]
  AU --> V2["AU viewers"]
  US --> V3["US viewers"]
```

**What it costs in ordering and duplicates.**

- **No global order for free.** A Sydney post and a London post can arrive in different orders in different regions. A single global sequencer would put the long trip back. So order only what needs order:
  - **Reactions** are commutative counters, so arrival order doesn't matter.
  - **Each chat room** gets one owning region that assigns sequence numbers. Remote senders pay one round trip to post, but readers everywhere stay local.
- **Duplicates on recovery.** Web PubSub's reliable subprotocols use ack IDs and per-connection sequence IDs, so a recovered client can be sent again what it missed. Check their current status in the docs. Delivery after any reconnect or failover is at least once, so give every message an ID and have clients drop anything at or below the last sequence they rendered for that stream.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Batching reactions | Huge cut in frames and CPU | Up to 250 ms of added delay; counts, not individual events |
| Managed geo-replicas | No relay code; DNS-based failover | Per-replica units, cross-region egress, Premium tier |
| Self-hosted regional tiers | Full control of fan-out and ordering | You run the relay, scaling and failover |
| Room-owner sequencing | Consistent chat order everywhere | Remote senders pay one long trip per post |

**Where this stops working:** when every interaction needs one global order with fairness, such as a live quiz judged on who answered first, regional termination can't remove the trip to the judge. Distribute the read side and keep the decision in one region.

**Edge cases and exceptions:**

- **A hot room for posting, not just reading.** One main chat room means its owning region takes every post from every country. Shard big rooms by language or region and rate-limit posting per user.
- **Ad breaks are scheduled reconnect storms.** Mobile operating systems suspend an app's sockets in the background. When millions return as the show resumes, you get a reconnect surge with no outage at all. Keep the jittered backoff and have headroom ready for each break's end.
- **Deltas double-count on redelivery.** A "+12,431 hearts" batch delivered twice after a reconnect adds 24,862. Send absolute running totals with a version number, so a duplicate overwrites instead of adding.

#### Follow-up question and quick answer

> **Follow-up:** During a replica failover, DNS sends Australian viewers to Singapore. How long until they're back to normal?
>
> **Quick answer:** Learn gives a 90-second DNS TTL for replica failover, and client DNS caches can add minutes. Existing connections stay where they are until they drop. Plan for a few minutes of degraded latency, size the neighbour replica for the extra viewers, and keep jittered reconnects so the move doesn't become a second storm.

> 🔗 **Go deeper:** [Q159. Award show needs connections not requests modelled](#perf-m04/h-q159-award-show-needs-connections-not-requests-modelled) · [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service)

### Q110. Instant payments choose active-active or cells

> **Scenario.** A pan-European instant-payments processor must complete each payment within its scheme's 10-second limit and runs active-passive across two regions. In the last failover test, 31% of in-flight payments timed out and the passive region took 14 minutes to reach full throughput. Six product teams want active-active, while the risk function prefers deterministic cells that each own a set of participant banks. Which topology do you standardise on, and how do you prove it meets the limit during a regional loss?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** A payments processor must finish every instant payment within ten seconds. When it rehearsed losing a data centre, almost a third of the payments in progress missed that deadline, and the backup took fourteen minutes to reach full speed. Missed deadlines mean rejected payments and regulators asking questions.

**The everyday analogy:** Think of a hospital where each ward owns its patients' charts and a partner ward on another floor keeps a live copy. If one ward floods, the partner already has staff on shift. Today's setup is a closed hospital across town that needs fourteen minutes to switch the lights on. And two doctors never write on one chart at once, or a patient gets a double dose. Where the analogy breaks: a nurse can walk to the bed and check what was given, while a payment caught mid-flight needs the scheme's status inquiry to find out.

#### Architectural answer

**1. Root cause / core challenge**

The failover test exposed two separate failures:

- **Cold standby.** Fourteen minutes is warm-up, not data: nodes scale out, runtimes JIT-compile, pools and caches fill and the database is promoted while payments wait.
- **In-flight state with nowhere to go.** The 31% lived only in the lost region, or in a replica that hadn't caught up, so the passive side couldn't finish them inside the 10-second maximum execution time that SCT Inst sets (with a time-out deadline and a status-inquiry procedure for uncertain payments).

A regional loss will always hit some payments in flight. The goal is a small number and a deterministic outcome for each: completed or cleanly rejected, never debited twice. **Active-active "any payment anywhere"** needs one consistent view of each participant's liquidity and duplicate checks in both regions: a cross-region synchronous write per payment, or conflict resolution applied to money. **Cells** give one writer per participant at any moment, which is what risk wants.

**Worked example:** fourteen minutes is 840 s, the scheme's 10-second limit 84 times over. Using the illustrative load in section 2 (2,000 payments a second, about 3,000 in flight), 31% of in-flight payments is about 930 payments, each needing a status inquiry and a definitive outcome. Every second below full throughput puts more of the next 2,000 arrivals at risk.

**2. Production architectural fix**

**Standardise on cells, with both regions active.** Each cell owns a set of participant banks and runs in one region at a time. Half the cells are primary in each region, and each has a hot partner in the other. Both regions carry live traffic, which gives the teams their active-active, and every key still has a single writer, which gives risk its determinism.

```mermaid
flowchart LR
  IN["Scheme gateway"] --> R["Cell router<br/>participant to cell map"]
  R --> C1["Cell 1 primary<br/>Region A"]
  R --> C2["Cell 2 primary<br/>Region B"]
  C1 -. "journal replication" .-> C1B["Cell 1 standby<br/>Region B"]
  C2 -. "journal replication" .-> C2B["Cell 2 standby<br/>Region A"]
```

1. **Inside each cell:** a zone-redundant state store with synchronous replication across zones, and an append-only payment journal replicated to the partner region. Every payment carries an idempotency key, so a retry or a status inquiry never executes it twice.
2. **Failover per cell, with fencing.** The partner takes over only when the primary's lease has expired (for example 5 s, illustrative), so two writers can never run at once. Promotion is automated from a cell-level health model. Humans approve failback, not failover.
3. **Warm by design.** The partner region already runs live cells, so its runtimes, pools and nodes are warm. Each region runs at no more than about 50% of its capacity so it can absorb its partner's cells. That headroom is the price of the standard.
4. **In-flight handling.** For payments in flight when a region dies, the partner replays the journal. Anything whose state is uncertain goes through the scheme's status inquiry before any retry.

**Proving it meets the limit.** Fix the pass criteria before the test: (a) payments arriving after the failure complete within 10 s at p99.9, measured at the scheme gateway; (b) every payment in flight at the failure reaches a definitive state with zero duplicates; (c) the survivor reaches full throughput within the agreed time.

**Arithmetic (illustrative):** at 2,000 payments a second with a 1.5 s median completion, about 3,000 payments are in flight at any moment. Half sit in the failed region's cells, so about 1,500 are at risk. With 15 s from detection to promotion, about 2,000 × 0.5 × 15 = 15,000 new payments arrive at affected cells during the gap. Reject them cleanly if they can't start within about 8 s rather than letting them time out. Compare that with 14 minutes of degraded throughput today.

Run it quarterly as a regional-loss game day under peak-like load, with Azure Chaos Studio faults and network isolation; the evidence also serves the resilience testing that EU rules such as DORA expect.

**Governance.** A payments design authority, co-chaired by the CTO and the chief risk officer, owns the standard. The platform team ships the cell router, journal library, failover automation and a game-day kit. The six teams adopt in waves (participant routing, then per-cell state, then automated failover), each passing a game day before the next. Success: game-day pass rate, share of cells with a failover tested last quarter, and in-flight timeouts during failover under 0.5% (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Active-passive (today) | Cheapest steady state | Cold standby, 14-minute recovery |
| Active-active, any payment anywhere | Simple routing | Cross-region consistency on every payment, or conflicts on money |
| Cells, both regions active | Single writer, small blast radius, warm partner | About 2x capacity, a cell router, per-cell operations |

**Where this stops working:** if one participant bank is too large for a cell to fit in a region's spare capacity, the cell standard needs a second level of sharding, by account range within that participant.

**Edge cases and exceptions:**

- **A paused primary that wakes up.** A process frozen by a long garbage-collection pause or VM freeze can wake and write after its lease has gone and the partner has taken over. Give each promotion a rising epoch number, and make the journal and state store reject writes that carry an older one.
- **Payments that span two cells.** When debtor and creditor banks sit in different cells, one payment touches both. Let the debtor's cell own it, send the creditor leg as an idempotent message, and reject cleanly within the limit if the creditor's cell is mid-failover.
- **A stale routing map.** If the router in one region still sends a participant to its old primary, payments hit a fenced cell. Fencing stops duplicates, but those payments fail. Version the map and alert when any router lags.

#### Follow-up question and quick answer

> **Follow-up:** Why not let both regions write any payment through a multi-region-write database and resolve conflicts?
>
> **Quick answer:** Conflict resolution such as last writer wins is fine for a profile picture and wrong for a liquidity position or a duplicate check: two regions could each accept a payment that, together, overdraws or executes twice. Money needs one writer per key. Cells give you that while still using both regions.

> 🔗 **Go deeper:** [Q175. Cold secondary region breaks the instant-payment deadline](#perf-m04/h-q175-cold-secondary-region-breaks-the-instant-payment-deadline) · [Q16. Zero data loss halves instant-payment throughput](#perf-m01/h-q16-zero-data-loss-halves-instant-payment-throughput) · [Q52. Microservices or a cell-based architecture?](#sd-interview-tier3/h-q52-when-would-you-say-no-to-microservices-for-a-new-pulsestream-product-and-when-would-you-use-a-cell-based-architecture)

### Q111. Tokyo clients wait 230 ms for London matching

> **Scenario.** An FX prime broker hosts order entry and matching in one London Azure region. Clients in Tokyo and Singapore see 230 ms round trips, and their fill rates are 18% lower than London clients' because prices move before their orders arrive. Do you deploy regional order gateways that forward to central matching, run regional matching engines with a shared credit check, or leave the topology alone, and what happens to fairness, credit risk and p99.9 in each case?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** Clients in Tokyo and Singapore trade currencies through a system in London, so their orders take almost a quarter of a second to get there and back. By the time an order arrives, the price has often moved, so they get fewer of the trades they wanted. Clients with worse fills move to a rival.

**The everyday analogy:** Picture a London auction house with overseas bidders on the phone. The auctioneer calls a price, the bidder in Tokyo hears it late, and their shout arrives after the hammer. A representative in the room holding a clean line, the gateway, removes the crackle but not the distance. A second auction in Tokyo, regional matching, removes the distance but splits the bidders. Where the analogy breaks: an auction sells one lot at a time, while FX prices stream continuously and liquidity providers can pull their quotes at any moment.

#### Architectural answer

**1. Root cause / core challenge**

The lower fill rate comes from **quote age**. A Tokyo client sees a price that left London about 115 ms earlier, and the order needs about another 115 ms to get back. By the time it reaches the matcher, the price is at least 230 ms old plus processing. In a fast market, the quote has moved and the order is rejected or filled worse.

Physics sets a floor. London to Tokyo is about 9,600 km, and light in fibre covers about 200 km per millisecond, so the best possible round trip is about 96 ms. Real cable routes are much longer than the great circle. Better infrastructure can remove jitter and some path inefficiency, but not most of the 230 ms.

**How to prove it:** stamp every order with the ID and publish time of the quote it acts on. Plot fill rate against quote age at arrival, by client region. If Tokyo fills match London fills at equal quote age, the cause is purely latency. Then split the 230 ms into client-to-edge (public internet) and edge-to-London (backbone) using gateway timestamps, and record p99.9, not just the mean.

**2. Production architectural fix**

**Option A: leave the topology alone.**

- **Fairness:** one book and one time priority, so it's simple to explain.
- **Credit:** central and exact.
- **p99.9:** poor for Asia. The long leg runs over the public internet, so loss and rerouting create a tail.
- **Business cost:** Asian clients pay the 18% in fill rate.

**Option B: regional order gateways, central matching.** Put gateways in Japan East and Southeast Asia. They terminate the client's FIX or TLS session close to the client, validate and throttle there, and forward over persistent, pre-warmed connections on the Azure backbone.

- **Mean latency:** improves only by whatever the internet path wasted.
- **p99.9:** improves markedly, because the long leg is now on a managed path with no per-order handshakes.
- **Fairness:** intact, with one book. Gateways also stream prices regionally, so you can measure quote age exactly.
- **Credit:** still checked centrally, exact, with no new risk.

**Option C: regional matching engines.**

- **Latency:** Tokyo orders match locally in a few milliseconds.
- **Fairness and liquidity:** you now run two books. Liquidity fragments, Asian prices in a thin book may be worse, and fast traders can arbitrage between the books.
- **Credit:** a single shared synchronous credit check puts the London round trip back on every order, which defeats the point. So partition credit instead: give each client a regional sub-limit (for example 30% Tokyo, 70% London) whose sum never exceeds the total, and rebalance asynchronously. The risk becomes a client blocked in one region while headroom sits idle in the other. It is never an over-limit exposure, provided sub-limits are only ever moved, never copied.
- **p99.9:** best for local orders. Hedging the Asian book's net position back to London adds a second, slower risk loop.

**Recommendation.** Do B now. Add a **published, symmetric price-tolerance policy**: an order carries its quote ID and is accepted within a tolerance based on measured quote age, under the same rule for every client. Consider C only for an Asia-hours session once Asian flow can sustain its own book, with partitioned credit. In London, keep the matcher and its hot dependencies close together, for example in a proximity placement group, so central processing time doesn't add to the tail.

| Option | Tokyo latency to match | p99.9 | Fairness | Credit risk |
|---|---|---|---|---|
| A. Leave alone | Long, internet path | Worst | One book | Exact |
| B. Regional gateways | Long, backbone path | Much better | One book | Exact |
| C. Regional matching | Local | Best locally | Two books | Partitioned limits |

**Evidence.** Roll B out to a slice of Asian clients first. Compare fill rate at equal quote age, p99.9 order-to-ack, and reject reasons, before and after. Mark-outs (price movement after a fill) show whether the tolerance policy is costing liquidity providers.

**3. Key trade-offs**

- B costs two regional deployments, plus a gateway hop of a millisecond or so that must not add jitter.
- C costs a second matching engine, credit partitioning, and a harder fairness story for regulators and clients.
- A tolerance policy improves Asian fills, but the liquidity providers pay for it in adverse selection, so they must agree to it.

**Where this stops working:** if the business must give Asian clients London-equal fills on short-lived quotes, only local matching does it, and B is just a better pipe. Once Asian flow is large enough to sustain its own book, C wins.

**Edge cases and exceptions:**

- **Quote age needs trustworthy clocks.** A London stamp compared with a Tokyo stamp is only as good as both clocks. Stamp on your own gateways from disciplined time sources and record the error bound with each measurement.
- **Fast markets distort the comparison.** A central-bank announcement during the rollout lifts rejects everywhere, and B can look worse by bad luck alone. Compare fill rates within matched volatility buckets, not over raw calendar weeks.
- **Sub-limits strand at session hand-offs.** Under option C, a client's Tokyo sub-limit sits idle once Tokyo trading quietens while London is busy. Move headroom to each session before it opens.

#### Follow-up question and quick answer

> **Follow-up:** Can you simply give Tokyo clients a 200 ms last-look tolerance and call it fixed?
>
> **Quick answer:** That moves the cost to liquidity providers through adverse selection, and an unequal rule is a fairness and conduct problem. Make the tolerance symmetric, based on measured quote age, disclosed to all clients, and monitored with mark-outs.

> 🔗 **Go deeper:** [Q46. Pre-trade credit check pays a transatlantic trip](#perf-m01/h-q46-pre-trade-credit-check-pays-a-transatlantic-trip) · [Data in many regions: the speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline)

### Q112. How many regional stamps a social network needs

> **Scenario.** A social network in 40 countries runs four regional stamps, and new data-residency laws in three markets would force in-country regions. Each extra stamp costs about 7% of the platform budget and adds a deployment ring, while every 30 ms of feed latency removed has historically lifted session length by 2%. How do you decide how many stamps to run and where, and which workloads may stay global while personal data stays in-country?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** A social network in 40 countries must, by law, keep some users' personal data inside three of them. A full platform copy per country costs about 7% of the budget each. The skill is to move only what each law requires.

**The everyday analogy:** Think of a bank that must keep local customers' valuables inside the country. It doesn't build a full branch with a mortgage desk in every town; it builds a vault with a counter, and everything else runs from head office. The vault is the residency cell; the full branch is a stamp. Where the analogy breaks: a vault only stores, but if a law also localises processing, your cell must run services too and grows towards a full stamp.

#### Architectural answer

**1. Root cause / core challenge**

Two decisions are tangled together. One is a **must**: the law. The other is a **should**: latency value. Treating every new market as a full stamp adds 3 × 7% = **21% to the platform budget** and three more deployment rings, which slows every release.

The way out is to read what each law actually localises. Some require in-country **storage** of personal data. Some also require in-country **processing** or access controls. Few require that every stateless service, every model and every non-personal dataset run in-country. Legal counsel must classify each law before architects size anything.

Be careful with the latency number too. "30 ms = 2% session length" is a historical average. Applied linearly to a 100 ms saving it promises 6.7%, but the real curve probably flattens. Measure it rather than extrapolate.

**How to prove it:** run latency hold-back experiments. Add 30, 60 and 120 ms to a small random cohort in a far-from-stamp market for two weeks, and fit the session-length curve. Combine it with per-market session share and revenue per session.

**2. Production architectural fix**

**Step 1: classify workloads by data, not by service.**

| Class | Examples | Placement |
|---|---|---|
| Personal data at rest | Profile, graph edges, posts and media of local users, messages, backups | In-country |
| Processing of personal data (if the law localises it) | Feed assembly for local users, search over their content | In-country |
| Telemetry that holds personal data | Logs, traces, support tooling | In-country, or scrubbed before export |
| Non-personal or aggregated | Ranking models trained on approved features, trends from aggregates, ads catalogue | Global |
| Control plane | Code, images, configuration, feature flags | Global |

**Step 2: build "residency cells", not full stamps.** A residency cell holds the in-country data and the services that must touch it. It calls global stamps for everything else, through an API that returns no personal data from abroad. Its cost is set by what it holds. If it holds a third of a stamp's services, it may cost 2–3% of the budget rather than 7% (illustrative; cost it from the classification).

**Step 3: decide the "should" markets with a value model.**

- Value = latency saved × measured session lift per ms × the market's share of sessions × revenue per session-percent.
- Cost = stamp cost + ring cost + operations.
- **Example (illustrative):** a market with 6% of sessions, 120 ms from its nearest stamp and 20 ms from an in-country one. If the measured curve gives +5% session length for that 100 ms, platform sessions rise by about 0.3%. That rarely beats 7% of budget. Edge caching of feed pages and media usually captures most of the gain for far less.

**Step 4: keep the ring count flat.** A residency cell deploys in the same ring as its parent stamp, as part of that stamp's release, rather than as a new ring. Pin it to its country with Azure Policy allowed-locations on its management group, and add a pipeline check that rejects any data store outside the permitted region.

**Who decides.**

- Legal and the DPO decide the musts.
- The EA board and the CFO decide the shoulds, using the value model.
- Product owns the session-lift measurement.

Review stamp placement once a year, and whenever a law changes.

**Success measures:**

- residency attestations pass;
- feed p95 per market meets its target;
- cost per daily active user per market, against the global average;
- release lead time doesn't grow with the number of cells.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Full stamp per law | Simple legal story | About 7% each plus a ring |
| Residency cell | Compliant at a fraction of the cost | Careful data classification; cross-cell APIs |
| Latency-driven stamp | Session lift in that market | Usually not repaid by session gain alone |
| Edge caching instead | Most of the perceived gain, cheaply | Doesn't help writes or uncached reads |

**Where this stops working:** if a law localises all processing derived from local users, including ranking and model training, the residency cell grows into a full stamp, and 7% per market is the honest price. Then decide market by market whether to stay at that price.

**Edge cases and exceptions:**

- **Users who travel or move.** A user on holiday abroad still reads through the home residency cell. A user who emigrates is a planned migration with a trigger legal defines, never inferred from IP addresses.
- **Disaster recovery must stay in-country too.** If the country has one Azure region, its paired region may sit across the border. You may be limited to zone redundancy plus in-country backups, and your recovery objectives should say so.
- **Conversations that cross borders.** A direct message between a local user and a foreign one holds personal data of both. Where its copy lives is a legal classification, not a storage default.

#### Follow-up question and quick answer

> **Follow-up:** Local users' feeds include posts from authors abroad. Does that break residency?
>
> **Quick answer:** Reading foreign authors' public posts into a local feed is usually fine. The question is the reverse flow: local users' personal data shown or processed abroad. That is a legal classification, often handled through consent or transfer mechanisms, so build the cross-cell API to say which way the data goes.

> 🔗 **Go deeper:** [Q204. Residency split erodes ranking economies of scale](#perf-m04/h-q204-residency-split-erodes-ranking-economies-of-scale) · [Q49. EU residency versus one global social graph](#perf-m01/h-q49-eu-residency-versus-one-global-social-graph) · [Deployment stamps](#arch-change-scale-patterns/h-deployment-stamps)

### Q113. Product images vary by device and split the cache

> **Scenario.** A home-goods marketplace serves product images averaging 2.8 MB, and its mobile p75 Largest Contentful Paint is 4.1 s. A team added edge image transformation that varies by device width and Accept header, and the image cache-hit ratio fell from 88% to 52% while origin egress doubled. How do you choose between pre-generated variants, normalised transformation keys and client hints, and which cache key protects both hit ratio and image quality?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** Product photos are huge, so pages load slowly on phones. Resizing them on the fly for each phone left the delivery network with so many slightly different copies that it rarely has the right one ready. Repeated fetches of full-size originals doubled origin traffic.

**The everyday analogy:** A shoe shop that stocks every foot length to the millimetre needs thousands of boxes and is always out of yours. Stock sizes 6 to 11 and nearly everyone walks out today with a pair that fits. The width ladder is the shoe sizes. Where the analogy breaks: a shoe one size too big gives you blisters, while an image one rung too big costs only a few extra kilobytes, so always round up the ladder, never down.

#### Architectural answer

**1. Root cause / core challenge**

The problem is **cache-key cardinality**. Keying on exact device width and the raw `Accept` header multiplies every image by hundreds of widths and dozens of `Accept` strings: each browser, version and in-app WebView sends a slightly different one. Each combination is a separate object, so traffic that used to hit one copy is spread across many and the hit ratio collapses from 88% to 52%. Each miss makes the transformer fetch the 2.8 MB original from the origin, which is why origin egress doubled.

On Front Door there is a second trap. Learn says `Accept` and `Vary` request headers aren't forwarded to the origin when caching is enabled, and the cache key is the URL plus whichever query parameters you configure. So format negotiation by `Accept` behind a cached Front Door route isn't dependable. **The variant has to be in the URL.**

Meanwhile the real LCP problem is bytes. A 2.8 MB hero image over a mobile connection of about 10 Mbps (illustrative) takes over 2 s to transfer on its own.

**How to prove it:** count distinct cache keys per image path in the access log, and plot hit ratio against keys per image. Check how much origin egress comes from original-image fetches by the transformer.

**2. Production architectural fix**

**Compare the three options:**

1. **Pre-generated variants.** A fixed ladder, for example widths 320, 480, 750, 1080 and 1500, times AVIF, WebP and JPEG: 15 files per image, generated at upload, immutable and cached for a year. The browser picks one through `srcset`, `sizes` and `<picture>` `type`.
   - **For:** bounded keys, quality approved before publishing, no transform on the hot path.
   - **Against:** 15 times the storage, and backfilling the catalogue when a new format arrives.
2. **Normalised transformation keys.** Transform lazily, but only into a bounded set. The page emits URLs whose width is snapped up to the ladder and whose format comes from a fixed list, for example `?w=750&fmt=avif&q=hi`. The route uses **Include Specified Query Strings** for `w`, `fmt` and `q` only.
   - **For:** the same bounded keys, with no backfill.
   - **Against:** the first request for each variant pays the transform.
3. **Client hints** (`Sec-CH-DPR`, `Sec-CH-Viewport-Width`). The server must opt in with `Accept-CH`, support differs between browser engines (check current compatibility tables), and MDN warns that varying on high-variance hints makes a resource effectively uncacheable. Front Door keys on the URL anyway. Use hints, where present, to tune the `srcset` the HTML emits, never as part of the image cache key.

**Choose a hybrid.** Pre-generate variants for the images that drive LCP: hero and first-gallery images for the top 20% of products by traffic (illustrative). Use normalised lazy transformation for the long tail. Never key on headers.

**The cache key:** `path` (with a content hash) + `w` (ladder bucket) + `fmt` (`avif`, `webp` or `jpg`) + `q` (two presets). That is at most 5 × 3 × 2 = 30 objects per image, against hundreds today.

```html
<picture>
  <source type="image/avif" srcset="/img/ab12/sofa.jpg?w=750&fmt=avif&q=hi 750w,
          /img/ab12/sofa.jpg?w=1080&fmt=avif&q=hi 1080w" sizes="100vw">
  <source type="image/webp" srcset="/img/ab12/sofa.jpg?w=750&fmt=webp&q=hi 750w,
          /img/ab12/sofa.jpg?w=1080&fmt=webp&q=hi 1080w" sizes="100vw">
  <img src="/img/ab12/sofa.jpg?w=750&fmt=jpg&q=hi" width="750" height="500"
       fetchpriority="high" alt="Grey three-seat sofa">
</picture>
```

**Protecting quality.**

- Set quality presets per format against a perceptual metric. Run a visual regression on a sample of the catalogue before changing a preset.
- Cap device pixel ratio at 2x, since above that the extra bytes buy little visible detail.
- Let merchandising mark hero images for art-directed crops instead of automatic resizing.

**Protecting the origin.** Run the transformer in the origin's region with its own cache of originals, so each original crosses the origin boundary once per change, not once per variant miss.

**Proving it:**

- distinct keys per image fall to 30 or fewer;
- the image hit ratio returns towards 88% or better;
- origin egress drops below its level before the change;
- mobile p75 LCP falls in RUM, segmented by device class. The LCP image drops from 2.8 MB to a few hundred kilobytes (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Pre-generated ladder | Predictable hits and quality | Storage and backfill |
| Normalised lazy keys | No backfill; bounded keys | First-request transform latency |
| Client hints | Precise sizing where supported | Not universal; header variance fragments caches |

**Where this stops working:** for a catalogue that churns millions of seller images a day, pre-generating every variant costs more than it saves. Then use lazy normalised keys only, and pre-generate just the LCP images of top sellers.

**Edge cases and exceptions:**

- **Arbitrary widths are a cache-busting attack.** Anyone can request `?w=751` or `?w=99999`, forcing a fresh transform and a new key each time. Make the transformer reject or redirect any value off the ladder, so keys stay at 30 per image.
- **Transparency and animation.** A JPEG fallback flattens a transparent cut-out onto a background, and an animated image becomes one still frame. Give each image class its own format list, for example PNG as the fallback for cut-outs.
- **The hit ratio recovers slowly.** The old, fragmented keys don't vanish when you switch; they sit until evicted, and the new keys start cold. Judge the change over a week or two, not on day one.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on Front Door compression for images?
>
> **Quick answer:** Front Door's compression targets text MIME types such as HTML, CSS, JavaScript and SVG; JPEG, WebP and AVIF are already compressed. The bytes come down only by resizing and re-encoding, which is what the ladder does.

> 🔗 **Go deeper:** [Q91. Two-megabyte feed pages on 3G networks](#perf-m02/h-q91-two-megabyte-feed-pages-on-3g-networks) · [Q18. Flex concurrency versus instance memory for images](#sa-m01/h-q18-flex-concurrency-versus-instance-memory-for-images) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

> **Mini-challenge:** A marketplace serves product images to shoppers in India through Front Door from one origin in UK South. Each image has a ladder of 4 widths × 3 formats, and a mid-tail image gets about 36 views a day at a Mumbai point of presence. To sharpen pictures on high-density phones, a developer adds a `dpr` query parameter with 6 values to the cache key, and raises the TTL from 7 to 30 days "to compensate". Predict the hit ratio before and after. What would you ship instead?

<details><summary>Answer</summary>

Assume views spread evenly across keys and each key's first view of the day is a miss (illustrative). Today, 36 views ÷ 12 keys = 3 views per key: one miss and two hits, so about **67%**. With `dpr` in the key, the image has 12 × 6 = 72 keys for 36 views, half a view per key. Nearly every view is now a first view, so the hit ratio heads towards **zero**, and every miss makes the round trip to UK South.

The longer TTL buys nothing. As [Q105](#perf-m03/h-q105-long-tail-video-misses-drag-apac-first-frame) explains, rarely used objects are evicted before they expire, so TTL isn't what the tail is short of.

Ship the [Q113](#perf-m03/h-q113-product-images-vary-by-device-and-split-the-cache) pattern instead: **Include Specified Query Strings** for ladder width, format and quality only, and let the pixel ratio choose a wider rung through `srcset`, never a new key. Then add a second origin nearer India for the misses that remain.

</details>

## Cold starts versus provisioned capacity (Q114–Q121)

### Q114. Fraud model load outruns the lunchtime burst

> **Scenario.** A card issuer's real-time fraud scorer on Flex Consumption uses 4,096 MB instances and loads a 1.2 GB model at start-up, so a new instance needs about 25 s before it can score, close to the host's 30-second start-up limit. The authorisation budget is 150 ms at p99.9, and the lunchtime peak climbs eightfold in three minutes. How many always-ready instances do you hold, would an Azure Files mount or a smaller model help, and when does this stop being a serverless workload?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** A bank's fraud checker must approve or decline a card payment in a fraction of a second. Each new copy spends about 25 seconds loading a large model before it can work, while lunchtime traffic jumps eightfold in three minutes. Copies that start too late mean slow or wrongly declined payments at the till.

**The everyday analogy:** Picture a toll plaza where each attendant needs 25 minutes to count in a cash float, and any booth not open within 30 minutes stays shut for the day. When lunchtime traffic surges in three minutes, opening booths on demand is hopeless; you staff them before the rush. Nor do you let 32 cars queue at one booth. Where the analogy breaks: an attendant works at the same pace however long the queue, but an instance slows as more requests run inside it at once, which is why concurrency comes down.

#### Architectural answer

**1. Root cause / core challenge**

The limit is real: Learn says Flex Consumption app initialisation times out after 30 seconds, isn't configurable, and logs gRPC `System.TimeoutException` entries when exceeded. Three effects stack on it:

- **A cliff, not a slope.** 25 s of load leaves 5 s of margin. At the ramp many instances read the same 1.2 GB at once, load times stretch, some starts cross 30 s, fail and retry, and capacity arrives later still.
- **On-demand instances arrive too late.** An instance needs about 35 s to be useful (load plus allocation, illustrative), so it always lags an eightfold rise in 180 s. Learn recommends always-ready instances for predictable bursts because they bypass the platform-managed scale-out rate.
- **Default concurrency fights the tail.** A 4,096 MB instance has about 2 cores and a default HTTP concurrency of 32. At 8 ms of CPU per score (illustrative) it does about 250 scores a second, so 32 in flight means about 32 ÷ 250 = 128 ms in the system by Little's law: most of the 150 ms p99.9 budget.

**How to prove it:** emit "model load seconds" and host start-up time per instance, alert on initialisation timeouts, and replay the three-minute eightfold ramp while plotting p99.9 against instance count and in-flight requests.

**2. Production architectural fix**

1. **Lower concurrency to protect p99.9.** Measure the knee of the latency-against-concurrency curve. Assume it's about 6 in flight (illustrative), which at 60% CPU gives about 150 scores a second per instance at the target.
2. **Size always-ready capacity for the peak, not the average.** With a lunchtime base of 300 and a peak of 2,400 authorisations a second (illustrative), the peak needs 2,400 ÷ 150 = **16 instances**. Add 2 for zone redundancy and the loss of one instance, giving **18 always-ready instances** for the HTTP group through the lunch window.
   Always-ready instances don't count against the maximum instance count, and Learn requires at least two per group with zone redundancy. Drop to about 4 overnight on a schedule, changing it well before the ramp (check whether the change recycles instances).

```bash
# shape only - check the current docs
az functionapp scale config always-ready set \
  -g rg-fraud -n fn-fraud-score --settings http=18
az functionapp scale config set \
  -g rg-fraud -n fn-fraud-score \
  --trigger-type http --trigger-settings perInstanceConcurrency=6
```

3. **An Azure Files mount helps only partly.** Flex supports Azure Files and read-only Blob mounts, and Learn suggests them to keep large models out of the package, so deployment and package fetch get faster. But every weight is still read into memory before the first score: at 150 MB/s over SMB (illustrative) that is about 8 s, and new instances share the share's throughput at the ramp.
4. **A smaller model helps much more.** INT8 quantisation makes it about 4x smaller (roughly 300 MB) and speeds inference, so the 5 s margin becomes about 20 s. Quantisation changes scores, so the fraud and model-risk teams must re-validate catch and false-positive rates before release.
5. **Fail safe.** Load the model before the host reports ready, and keep a rules-only fallback, with its fraud loss accepted by risk, as a safety net rather than a capacity plan.

**When it stops being serverless.** Move when always-ready instances cover most of the business day at high utilisation (provisioned cost with serverless constraints), when load plus start exceeds about half the 30-second limit even after quantisation, or when you need node-local model caches or GPUs. A Container Apps dedicated workload profile or AKS removes the fixed initialisation cap and lets readiness gating do the waiting; Functions Premium is the in-family option (check its start-up limits).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| 18 always-ready at lunch | Ramp met with no cold starts | Always-ready baseline billing through the window |
| Lower concurrency | Protects p99.9 | More instances for the same traffic |
| Quantised model | Faster load and inference | Model-risk re-validation; small accuracy change |
| Files or Blob mount | Smaller package, shared model | Load time still bounded by read throughput |

**Where this stops working:** if the peak becomes unpredictable, such as a fraud attack at 03:00, scheduled always-ready capacity is in the wrong place. A provisioned platform with a standing floor, plus a fast-loading model, becomes the right answer.

**Edge cases and exceptions:**

- **Deployments in the lunch window.** A change that restarts instances makes every always-ready instance reload 1.2 GB at once. Freeze releases for the window and deploy well before it.
- **Peak memory during load.** Deserialising a model can briefly hold the file buffer and the in-memory weights together, so a 1.2 GB file may need noticeably more memory while loading. Measure it; an out-of-memory restart at the ramp costs another 25 s.
- **Two model versions mid-ramp.** A model published mid-ramp means older and newer instances score with different versions, so one card can be approved and declined minutes apart. Pin the model version in configuration and roll it like code.

#### Follow-up question and quick answer

> **Follow-up:** Why not hold 6 always-ready and let on-demand instances cover the rest of the ramp?
>
> **Quick answer:** Each on-demand instance needs about 35 s to be useful, and the ramp adds about 12 authorisations a second every second. The gap stays open throughout the climb, and any start that crosses 30 s fails outright. That's affordable only if the rules-only fallback's fraud loss for those minutes is smaller than the cost of the always-ready capacity.

> 🔗 **Go deeper:** [Q14. Flex always-ready versus Premium pre-warmed](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed) · [Q58. Fraud model overruns a 40 ms authorisation slice](#perf-m02/h-q58-fraud-model-overruns-a-40-ms-authorisation-slice) · [Q120. Cold start is mostly dependency handshakes](#perf-m03/h-q120-cold-start-is-mostly-dependency-handshakes)

### Q115. Slow node start-up meets a flash-sale drop

> **Scenario.** A fashion retailer's limited-edition drop on AKS takes traffic from 2,000 to 100,000 RPS in under a minute. Pods schedule within seconds, but new nodes take four to six minutes to provision and pull a 1.8 GB image, and checkout returns 503s throughout. Compare low-priority placeholder pods, the Deallocate scale-down mode, pre-scaled node pools and smaller images. Which would you combine, and what does each cost while it sits idle?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** A fashion retailer releases a limited edition, and within a minute fifty times the usual shoppers arrive. The software is ready in seconds, but the extra servers take four to six minutes to appear, so shoppers see error pages instead of a checkout, and the season's biggest moment turns into complaints.

**The everyday analogy:** Think of a railway on a festival weekend. Extra coaches are coupled before the train leaves, not once the platform is full. Coaches cleaned and parked in the siding are deallocated nodes; staff in reserved seats who stand up as ticket holders board are placeholder pods; a lighter coach design, the smaller image, shortens every shunt. Where the analogy breaks: a parked coach is reliably ready in minutes, but a deallocated node still has to boot, so measure its start time rather than trusting the siding.

#### Architectural answer

**1. Root cause / core challenge**

"Pods schedule within seconds" hides the real issue: they're created, but they stay **Pending** until a node exists. The cluster autoscaler reacts to pending pods, then waits through VM provisioning, node bootstrap and a 1.8 GB image pull, which takes four to six minutes. The traffic arrives in under one. Any capacity that starts after the drop begins arrives after the drop is over, so all the extra capacity must exist before it starts.

**Arithmetic (illustrative):** at 250 RPS per pod at target latency, 100,000 RPS needs 400 pods. At 8 pods per 16-vCPU node, that's **50 nodes**. The everyday 2,000 RPS needs 8 pods on 2–3 nodes.

**How to prove it:** read the cluster autoscaler events and pod `PodScheduled`-to-`Ready` times during the last drop. Chart pending pods, ready endpoints and 503s on one timeline. The 503s should end when the new nodes become Ready.

**2. Production architectural fix**

Compare the four levers, including their idle cost:

1. **Pre-scaled node pools.** The drop time is known, so at T minus 30 minutes, set the node pool minimum to 50 and the HPA minimum to 400. Pods warm up (JIT, connection pools) behind a readiness probe before traffic arrives.
   - **Idle cost:** 50 nodes at full price for the window, perhaps two hours.
   - **Risk:** the region may not have the capacity when you ask, so pair this with on-demand capacity reservations for big drops.
2. **Placeholder (pause) pods.** Learn's pattern uses a PriorityClass of -1. Real pods pre-empt placeholders instantly, and the evicted placeholders then make the autoscaler add nodes behind you. The autoscaler ignores pods below priority -10 for scale-up, so keep the placeholder class between -10 and 0.
   - **Idle cost:** the full price of every buffer node, all the time.
   - **Fit:** a small buffer (about 10–20%) against forecast error during the drop window, not your peak.
3. **Deallocate scale-down mode.** Scaled-down nodes are stopped, not deleted. Learn says you then pay for OS and data disks, not compute, and container images stay cached. On scale-up, deallocated nodes start first, which skips both provisioning and the image pull. Measure the start time in your region rather than assuming it.
   - **Requirements:** managed OS disks (ephemeral OS disks aren't supported). Deallocated nodes stay registered as `NotReady` and can count towards the autoscaler's unready threshold.
   - **Idle cost:** disks only.
4. **Smaller images.** Rebuild on a chiseled .NET runtime base so the image is a few hundred megabytes, not 1.8 GB. Add Artifact Streaming, which pulls only the layers needed for start-up. It needs a Premium ACR, Linux node pools and pulls by tag, not digest.
   - **Idle cost:** none; it's engineering effort.

**Combine them:** pre-scale to 100% of forecast at T minus 30, add a placeholder buffer of 20% only for the drop window, give the drop pool Deallocate mode for a second wave above forecast, and always ship the smaller image. In front of it all, put an admission queue or waiting room at the edge, so demand above capacity waits in line instead of seeing 503s.

```bash
# shape only - check the current docs
az aks nodepool add -g rg-shop --cluster-name aks-shop -n drop \
  --node-osdisk-type Managed --scale-down-mode Deallocate \
  --enable-cluster-autoscaler --min-count 3 --max-count 70
# T-30 min: raise the floors for the drop window
az aks nodepool update -g rg-shop --cluster-name aks-shop -n drop \
  --update-cluster-autoscaler --min-count 50 --max-count 70
kubectl -n checkout patch hpa checkout -p '{"spec":{"minReplicas":400}}'
kubectl -n kube-system scale deploy overprovisioning --replicas=80
```

**Evidence.** Rehearse with a drop-shaped load test, from 0 to 100,000 RPS in 45 s, against the production-like cluster. Pass criteria: zero pending checkout pods after T0, 503s under 0.1% (illustrative), and p99 within budget. Replay after any image or node-pool change.

**3. Key trade-offs**

| Lever | What it fixes | Idle cost |
|---|---|---|
| Pre-scaled pool | Everything, for known times | Full nodes for the window |
| Placeholder pods | Seconds-fast absorption of a small surprise | Full buffer nodes, always |
| Deallocate mode | Skips provisioning and image pull | OS and data disks only |
| Smaller image | Pull time on every new node | None |

**Where this stops working:** when the drop isn't scheduled, for example a viral moment, there is nothing to pre-scale for. Placeholders, Deallocate and the waiting room are then your only levers, and the waiting room becomes the real capacity plan.

**Edge cases and exceptions:**

- **A new image on drop day empties the cache.** Deallocate keeps the images a node pulled before it stopped. Ship a release that morning and every restarted node pulls from scratch. Freeze the image a day ahead.
- **Downstream connections multiply.** At 400 pods with a pool of 20 connections each (illustrative), checkout opens 8,000 connections to its database and payment provider. Check those limits before T0 and size pools per pod.
- **Floors left raised.** If nobody reverts the node-pool minimum and the HPA `minReplicas` after the drop, you pay for 50 nodes for days. Schedule the revert at T plus two hours in the same pipeline that raised them.

#### Follow-up question and quick answer

> **Follow-up:** Would Node Auto Provisioning fix this instead of the cluster autoscaler?
>
> **Quick answer:** It chooses better VM sizes and packs nodes more efficiently, but it still creates VMs after pods go pending. It can't beat a ramp that's over in 60 seconds. You still need capacity in place before T0.

> 🔗 **Go deeper:** [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room) · [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images) · [Q123. Goal spikes outrun reactive autoscaling](#perf-m03/h-q123-goal-spikes-outrun-reactive-autoscaling)

### Q116. Blanket warm minimum costs a bank millions

> **Scenario.** After three cold-start incidents, a banking group's platform board mandated at least one warm instance for all 900 function apps and 300 container apps. Idle capacity now costs about 1.9 million a year, yet usage data shows only 70 of those apps serve a customer-facing latency SLO. How do you replace the blanket rule with latency classes, who signs off each class, and how do you stop a team downgrading a payment path to save money?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** After a few slow-start incidents, a bank told all 1,200 of its apps to keep a server running at all times. That costs about 1.9 million a year, yet only 70 apps serve customers who would notice. The hard part is cutting waste without a team quietly downgrading a payment app.

**The everyday analogy:** Picture a hotel that keeps the air-conditioning running in all 1,200 rooms all summer because three guests once checked into a hot room. Most are storerooms. Cool the rooms guests book and the corridors leading to them. Where the analogy breaks: hotel rooms don't depend on each other, but apps do, so a storeroom can sit on the path to the suite, which is why classes are computed from traces.

#### Architectural answer

**1. Root cause / core challenge**

The rule bought warm capacity as a blanket safety control instead of buying it per latency SLO. Across 1,200 apps, 1.9 million is about 1,580 per app per year. Only 70 apps (6%) have an SLO that cold starts can break, so about 94% of the spend buys nothing you can measure.

Simply reverting the rule would be wrong. Three incidents happened somewhere, most likely in apps that sit **synchronously behind** a customer journey without anyone recognising it. And one warm instance isn't a resilient floor: on Flex Consumption with zone redundancy, Learn requires at least two always-ready instances per group.

**How to prove it:** join three datasets. Take the app inventory, the SLO register and the distributed-trace dependency map from Application Insights (who calls whom synchronously on which journey). Every app that a customer-facing app calls synchronously inherits its latency need. Expect the real hot set to be about two to three times the 70 declared apps.

**2. Production architectural fix**

1. **Define three latency classes.**
   - **L0, hot path.** On a synchronous customer or payment journey with a p99 SLO. At least 2 warm instances across zones, a scheduled uplift before known peaks, and no cold starts on the request path.
   - **L1, interactive and tolerant.** Customer-facing, but with an SLO that tolerates an occasional cold start, for example p95 of 2 s. One warm instance in business hours on a schedule, and zero overnight.
   - **L2, background.** Events, batch and internal tools. Scale to zero, and let queues absorb the cold start.
2. **Make class inheritance automatic.** A nightly job computes each app's class from the trace graph: anything called synchronously by an L0 app is L0. The declared class is a tag (`latency-class`). A mismatch between declared and computed class opens a ticket with the journey owner, and the higher class wins until it's resolved.
3. **Set sign-off per class.**
   - **L0:** the journey's business owner, the SRE lead and the service owner sign. A downgrade **from** L0 also needs operational-risk sign-off, because these apps support important business services under operational-resilience rules.
   - **L1 and L2:** the service owner self-certifies, and the platform team audits quarterly.
4. **Enforce it in the platform.** Only the pipeline identity can write the tag, and changing it needs a pull request approved by code owners for the journey. An Azure Policy rule denies an L0 container app with fewer than 2 minimum replicas. The alias below is shape only; check that it exists, or put the same check in the pipeline:

```json
{
  "if": { "allOf": [
    { "field": "type", "equals": "Microsoft.App/containerApps" },
    { "field": "tags['latency-class']", "equals": "L0" },
    { "field": "Microsoft.App/containerApps/template.scale.minReplicas",
      "less": 2 } ] },
  "then": { "effect": "deny" }
}
```

5. **Remove the money motive.** Charge L0 warm capacity to the **journey's** budget, for example the payments business line, not to the team. A team saves nothing by downgrading, so the incentive disappears. Use cheaper floors where you can: Container Apps bills minimum replicas at a reduced idle rate while they're idle.

**Savings estimate (illustrative):** 130 L0 apps × 2 warm × 1,580 ≈ 0.41 million, plus 200 L1 apps warm about a third of the time ≈ 0.11 million, gives about 0.52 million a year. That's a saving of about **1.4 million**.

**Phased rollout.**

1. **Weeks 1–4:** inventory, trace graph and computed classes.
2. **Pilot:** remove floors from L2 apps in two domains, with a cold-start SLI and one-day rollback.
3. **Waves:** roll out by domain, each with its own cold-start incident review.
4. **Ongoing:** quarterly re-classification.

**Who decides and how success is measured.** The platform board owns the standard, the COO approves the risk position, and FinOps reports monthly. Measure:

- idle cost per class;
- cold starts observed on L0 request paths (target zero);
- incidents attributed to cold start;
- the percentage of apps whose declared class matches the computed class.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Blanket warm floor | Simple, no classification work | About 1.9 million a year, mostly wasted |
| Classes declared by teams | Cheap to run | Teams under-declare; hidden hot paths |
| Classes computed from traces | Catches hidden dependencies | Needs trace coverage and a nightly job |
| Journey-funded L0 | No incentive to downgrade | Cross-charging between business lines |

**Where this stops working:** if most apps turn out to sit in synchronous chains behind customer journeys, the classes collapse back into a near-blanket rule. The fix is then architectural: make more of those calls asynchronous instead of paying to keep them warm.

**Edge cases and exceptions:**

- **Sampling hides rare paths.** A month-end-only dependency may never appear in a week of sampled traces. Compute classes over a long window, such as 90 days, and union the result with dependencies declared in code.
- **Asynchronous in name only.** A request-reply over a queue, where the caller waits for the answer, looks like messaging in a trace but behaves like a synchronous call. Classify by whether a customer is waiting, not by the transport.
- **One app, two classes.** A function app hosting both a payment endpoint and a nightly batch inherits L0 for both. Split it, so the batch can scale to zero.

#### Follow-up question and quick answer

> **Follow-up:** A team says its L2 batch must finish by 06:00 for regulatory reporting, so it can't risk cold starts.
>
> **Quick answer:** That is a throughput deadline, not a latency SLO. Schedule a warm-up before the batch window and measure completion time against the deadline, rather than holding a warm instance around the clock.

> 🔗 **Go deeper:** [Q119. One hosting standard for 200 retail APIs](#perf-m03/h-q119-one-hosting-standard-for-200-retail-apis) · [Q64. Scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q117. Celebrity post needs 400 workers from zero

> **Scenario.** When a creator with 30 million followers posts, a short-video app's notification workers on Container Apps scale from zero to 400 replicas, which takes about six minutes, while the product promises push delivery to 95% of followers within 90 seconds. The follower count is known the moment the post is published. How do you pre-scale from the event itself instead of from queue depth, and what idle floor, if any, do you keep?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** When a creator with 30 million followers posts, the app promises to notify almost all of them within a minute and a half. The sending workers start from zero and need about six minutes, so most fans hear about the post late, if at all. Yet the job's size is known the moment the post goes live.

**The everyday analogy:** Think of a wedding caterer. The guest count is known when the invitations go out, so you book 400 waiters for the day. You don't wait for plates to pile up, then ring an agency that only doubles your staff every half-hour. Booking from the guest list is scaling from the post event. Where the analogy breaks: wedding guests drift in over an hour, while a fan-out must run at full speed at once, and the push providers' quotas are a second kitchen you don't control.

#### Architectural answer

**1. Root cause / core challenge**

The six minutes are written in the Container Apps scaling rules:

- custom (KEDA) rules poll every **30 seconds** by default;
- each scale-up step is capped at `min(maxReplicas, desired, max(4, 2 × current))`, so replicas can at most double per poll.

From zero, that's 1 → 4 → 8 → 16 → 32 → 64 → 128 → 256 → 400. Nine polls is about 4.5 minutes, plus replica start-up: about six minutes. The queue depth correctly says "400 now", but the step rule won't let the app get there faster.

**The required rate:** 95% of 30 million in 90 s is 28.5 million ÷ 90 ≈ **317,000 pushes a second**. At about 1,000 pushes a second per replica (illustrative), that's about 320 replicas, so 400 leaves headroom. Check that the push providers' quotas can take it too.

**How to prove it:** chart replica count against time and queue depth for the last mega-post. The staircase of doublings 30 s apart is the signature.

**2. Production architectural fix**

1. **Don't change `minReplicas` per post.** Scale settings sit under `properties.template`, so changing them is a revision-scope change that creates a new revision. Doing that on every post is slow and churns revisions. Keep it for planned events.
2. **Treat a mega-post as a batch, not a service load.** Fanning out one post is finite work, so model it as a **Container Apps job**:
   - At publish time, a fan-out planner splits the follower list into pre-computed shards of 10,000, which is 3,000 shard tasks, and enqueues them.
   - The planner computes R = ceil(30M × 0.95 ÷ (90 s × 1,000/s)) + headroom ≈ 400.
   - It starts ceil(R ÷ 50) = 8 executions of a manual job with **parallelism 50**. Each replica pulls shard tasks until the queue is empty.
   - Job executions are started by API, so the app's poll-and-double rule doesn't gate them. Measure replica start-up time in your environment, and keep the image small.
3. **Keep the standing service for ordinary posts.** A normal post goes to the queue-scaled app, which never needs more than a few dozen replicas.
4. **Choose the idle floor from the doubling arithmetic.**

| Floor | Doublings to 400 | Time at 30 s per poll |
|---|---|---|
| 0 | 9 | about 4.5 min plus start |
| 25 | 4 (50, 100, 200, 400) | about 2 min |
| 50 | 3 (100, 200, 400) | about 1.5 min |
| 100 | 2 (200, 400) | about 1 min |

   With jobs taking the mega-posts, the app's floor only has to cover everyday posts: about 10 replicas (illustrative). Container Apps bills replicas sitting idle at the minimum at a reduced idle rate.
5. **Shrink the work for the biggest accounts.** For creators above, say, 5 million followers, consider topic-based fan-out at the push provider: one API call per topic instead of 30 million device calls. Check each provider's topic limits and delivery guarantees.

```mermaid
sequenceDiagram
  participant P as Post service
  participant F as Fan-out planner
  participant Q as Shard queue
  participant J as Notification job
  participant N as Push provider
  P->>F: post published, followers 30M
  F->>Q: enqueue 3,000 shard tasks
  F->>J: start 8 executions, parallelism 50
  J->>Q: pull shard task
  J->>N: send batch of pushes
  J->>Q: pull next until empty
```

**Proving it.** Run a synthetic mega-post drill monthly to a test audience routed to the providers' sandboxes. Measure the time for 95% of sends to be accepted by the provider, replica count against time, and queue age. The pass mark is 95% accepted within 75 s, which leaves margin under the 90 s promise.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Queue-scaled app only | Simple | Six-minute ramp from zero |
| High standing floor | Fast for any post | Idle replicas around the clock |
| Jobs started from the event | Capacity sized from the follower count | Planner, shard pre-computation, job quota |
| Provider topics | Removes most of the work | Provider-specific limits; less per-user control |

**Where this stops working:** when several mega-posts land in the same minute, their jobs compete for the environment's capacity and the provider's quota. You then need a global fan-out budget with priorities, for example delivering to the most engaged followers first.

**Edge cases and exceptions:**

- **Followers change during the fan-out.** Shards are computed at publish time, so someone who blocked the creator a minute later can still get the push. Check the block list at send time.
- **A crashed replica resends a shard.** If a replica dies halfway through a shard, the task is redelivered and the first half goes out twice. Checkpoint progress within each shard, and use the providers' collapse identifiers so a duplicate replaces rather than stacks.
- **Not every follower is deliverable now.** Quiet hours, disabled notifications and stale device tokens shrink the real audience. Agree with product whether the 95% counts deliverable followers, and size R from that.

#### Follow-up question and quick answer

> **Follow-up:** Why not simply keep 400 replicas warm all the time?
>
> **Quick answer:** The 90-second promise matters for a few hundred posts a day. Holding 400 replicas around the clock, even at the idle rate, costs far more than a small floor plus jobs started from the event. Compare cost per delivered notification, not cost per replica.

> 🔗 **Go deeper:** [Q70. Breaking-news pushes that arrive 40 minutes late](#perf-m02/h-q70-breaking-news-pushes-that-arrive-40-minutes-late) · [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum) · [Q63. KEDA asks for 600 pods that stay Pending](#sa-m02/h-q63-keda-asks-for-600-pods-that-stay-pending)

### Q118. Java pricing engines run cold for five minutes

> **Scenario.** A bank's derivatives pricing grid runs Java engines on a Flexible VM Scale Set. A new instance boots in 90 s, then runs at three times its steady p99 for another four minutes while the JIT compiler warms up, so every scale-out during volatile markets degrades quotes. Would standby pools of running, deallocated or hibernated (still in preview) VMs fix this, what does each state cost, and what warm-up must finish before an instance takes traffic?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** each new pricing server is slow for its first few minutes because it is still learning the job. Traders get slow, wide quotes exactly when the market moves, and the desk loses deals.

**The everyday analogy:** a restaurant kitchen at Friday rush sends tickets to a new cook the moment the apron is on. The cook doesn't yet know where anything lives, so every dish takes three times as long; a good head chef sends tickets only once the station is prepped. Where the analogy breaks: a cook remembers the kitchen tomorrow, but a JVM forgets everything on restart unless you hibernate it or give it an AOT cache.

#### Architectural answer

**1. Root cause / core challenge**

There are two cold phases, and a standby pool only removes one of them.

- **Infrastructure cold (90 s):** allocate, boot, run extensions, start the JVM.
- **Runtime cold (about 4 minutes):** classes load, the JIT profiles hot methods and recompiles them, the heap and code cache settle, and pricing caches (curves, volatility surfaces, reference data) fill on first use.

The real defect is that the instance takes traffic **after phase one**. The health probe answers "process up", not "process fast". So every scale-out adds capacity that prices at three times the steady p99 for four minutes. During a volatile burst, that slow capacity can be a large share of the fleet. Add 20 instances to a grid of 40, and a third of quotes come from cold engines.

**How to prove it:** split p99 by instance age (under 1, 1–5 and over 5 minutes), and plot the JVM's JIT compilation time against latency for one new instance. Latency should flatten when compilation tails off.

**2. Production architectural fix**

1. **Gate traffic on warmth, not liveness.** Point the Application Health extension (or the load balancer probe) at a `/ready` endpoint that returns healthy only after warm-up passes. Until then, the instance is in the scale set but receives no quotes.
2. **Make warm-up explicit and measurable.** On start-up, the engine loads curves, surfaces and static data, opens its market-data connections, and replays a captured mix of pricing requests against itself. It reports ready when its p99 over the last 500 replayed requests is within 1.2 times the fleet's steady p99 (illustrative).
3. **Shorten the JIT phase.** On JDK 25, use the AOT cache from a training run. JEP 483 caches loaded and linked classes, and JEP 515 adds the method profiles, so the JIT compiles hot code sooner. Measure the gain; it is workload-specific.
4. **Add a standby pool and choose the state by phase.** Learn's standby pool page lists three states. Pool VMs finish their provisioning steps before they are parked.

| Pool state | What you pay while parked | What it removes |
|---|---|---|
| Running | Compute, disks and networking | Both phases, if the VM warmed in the pool |
| Deallocated | Disks and static IPs only | Provisioning; boot and JIT remain |
| Hibernated (preview) | Disks and static IPs only | Boot and JIT; memory resumes from the OS disk |

   - **Running** is the only state that removes the four minutes today. Learn warns that running pool VMs count in autoscale calculations, so keep the pool small.
   - **Deallocated** saves allocation time but leaves the JIT cold: it fixes about 90 s of 5.5 minutes.
   - **Hibernated** fits best on paper, because warmed JIT code returns with memory. But it is preview, limited to listed sizes (up to 64 GB of RAM on the listed D and E v5 families), has no capacity guarantee on resume, and capacity reservations don't cover it. On resume, the engine must reconnect market data and refresh stale curves before pricing.
5. **Size the pool from the burst.** If a burst needs 20 extra instances within two minutes, keep about 6 running and warmed (illustrative) and 14 hibernated or deallocated for the second wave. Shrink the pool outside trading hours with automation.
6. **Scale earlier.** Trigger scale-out on pricing-queue depth or request rate rather than average CPU. Also add a scheduled minimum before known events such as data releases.

```mermaid
stateDiagram-v2
    Pooled --> Booting: scale-out takes a pool VM
    Booting --> Warming: JVM up, caches loading
    Warming --> Warming: replay until p99 within 1.2x
    Warming --> Ready: ready probe passes
    Ready --> Serving: health extension reports healthy
    Serving --> [*]: scale-in
```

**3. Key trade-offs**

- A running pool of 6 on a 40-instance grid is 15% more compute in trading hours; compare it with the desk's cost of wide quotes.
- Replay warm-up delays new capacity, so it needs a pool or earlier scaling.
- Hibernation is cheap but preview and can't be reserved; don't make it the only layer.

**Where this stops working:** if bursts arrive faster than the running pool can cover and the second wave still needs four minutes, the answer is a permanently larger warm fleet sized for the volatility you must quote through.

**Edge cases and exceptions:**

- **The AOT cache is silently ignored** when the JDK build or class path differs from the training run, and the engine starts cold. Build the cache in the same pipeline step as the image, and alert on the JVM's mismatch warning.
- **A ready probe that keeps re-judging.** If `/ready` recomputes p99 for ever, one GC pause pulls a warm engine out and pushes its load onto the rest. Latch readiness once warm-up passes; keep liveness separate.
- **Replay on the wrong mix.** A capture from a quiet day trains the JIT on vanilla swaps, so it deoptimises when exotics arrive. Replay a volatile day, into a sink that publishes nothing.

#### Follow-up question and quick answer

> **Follow-up:** Why not just keep the whole grid at peak size during trading hours and skip the pool?
>
> **Quick answer:** That is right if peak is close to average. When bursts are three or four times normal and come a few times a day, a small running pool plus a parked second wave costs far less. Do the sum with your own utilisation curve.

> 🔗 **Go deeper:** [Q36. Flexible or Uniform for new scale sets](#sa-m01/h-q36-flexible-or-uniform-for-new-scale-sets) · [Q37. Zonal allocation failure blocks a scale-out](#sa-m01/h-q37-zonal-allocation-failure-blocks-a-scale-out) · [Q115. Slow node start-up meets a flash-sale drop](#perf-m03/h-q115-slow-node-start-up-meets-a-flash-sale-drop)

### Q119. One hosting standard for 200 retail APIs

> **Scenario.** A retail group is choosing one hosting standard for 200 APIs built by 25 teams: Flex Consumption, Container Apps or AKS. Half the APIs see under 5 RPS overnight, 30 sit on the checkout path with a 300 ms p99 budget, and a handful need 40,000 RPS on peak days. How do you define performance classes that map workloads to platforms, and what evidence must a team bring to win an exception?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group wants one way to host 200 APIs that behave very differently. Any single choice either wastes money on quiet APIs or slows the ones that take customers' money.

**The everyday analogy:** a city rules that every journey must use one vehicle. A bus is wasteful for a lone night-shift worker, and an auto-rickshaw can't move a stadium crowd, so a sensible city sets journey classes and lets each use the vehicle that fits. Where the analogy breaks: a passenger can switch vehicles tomorrow for free, but moving an API between platforms is a migration, so the class must be right at design time.

#### Architectural answer

**1. Root cause / core challenge**

"One platform" is the wrong unit of standardisation. These 200 APIs have three different performance shapes, and each platform is cheapest for one of them:

- **Idle most of the time** (about 100 APIs under 5 RPS overnight): scale to zero matters most.
- **Latency-critical** (30 checkout APIs, 300 ms p99): warm capacity and predictable tails matter most.
- **Very high throughput** (a handful at 40,000 RPS): node-level control, connection reuse and quota planning matter most.

Two platform facts shape the mapping:

- **Flex Consumption** scales to zero, offers 512, 2,048 and 4,096 MB instances, allows up to 1,000 instances, and has always-ready instances for warm capacity. But all Flex apps in a subscription and region share one compute quota, **250 cores by default** (raisable on request). One 4,096 MB app at 125 instances uses all of it.
- **Container Apps** scales replicas from 0 to 1,000 per revision, and its HTTP rule adds replicas from concurrent requests. Minimum replicas keep it warm.

Do the arithmetic for the big APIs. At 40,000 RPS and an illustrative 5 ms of CPU per request, you need 200 busy cores, about 330 at a 60% target. On Flex, that one API would exceed the default regional quota and starve every other Flex app in the subscription.

**2. Production architectural fix**

1. **Define classes by behaviour, not by team preference.**

| Class | Entry test | Default platform | Mandatory settings |
|---|---|---|---|
| P1 Latency-critical | On a revenue path with p99 of 500 ms or less | Container Apps on dedicated workload profiles | Minimum replicas at or above zone count; no scale to zero |
| P2 Standard | Steady daytime traffic, p99 SLO above 500 ms | Container Apps (consumption) | Minimum 1 in business hours |
| P3 Idle and event-driven | Under 5 RPS for long periods, tolerates cold start | Flex Consumption | Always ready 0; maximum instances capped |
| P4 Extreme throughput | Over 10,000 RPS or special networking | AKS on the shared platform | Load-test evidence; capacity reservation plan |

   The thresholds are illustrative; set yours from measured curves.
2. **Make P1 a latency budget, not a platform.** A checkout API gets its share of the 300 ms budget (for example 60 ms p99) and must prove it under load at forecast peak.
3. **Govern the shared quota.** The platform team owns the regional Flex quota and allocates it per app through maximum instance counts, because one runaway app can throttle the rest.
4. **Exception evidence pack.** A team that wants a different platform brings:
   - a load-test curve (p50, p99, CPU and memory against RPS) up to 1.5 times forecast peak;
   - its cold-start distribution from traces, if it asks for scale to zero on a P1 or P2 path;
   - cost per 1,000 requests at forecast volume, on both the default and the requested platform;
   - the named on-call owner for the extra operational surface (AKS means node pools and upgrades).
5. **Who decides.** The architecture review board approves classes and exceptions monthly. The platform team publishes the scorecard. Finance co-signs only exceptions that raise cost per 1,000 requests by more than an agreed margin.
6. **Roll out in phases.** New APIs get classified at design review. Existing APIs move at their next major release, worst SLO misses first.

**Success measures:** SLO attainment per class, cost per 1,000 requests per class, and the share of APIs running in their default class (target 90%).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Three platforms, one class model | Each workload on its cheapest fit | Three runbooks and skill sets |
| Container Apps as the default | Low ops; warm floors; KEDA scalers | Less node control than AKS |
| Flex for idle APIs | Near-zero idle cost | Cold starts; shared regional quota |

**Where this stops working:** if the group has too few platform engineers to run three platforms well, pick two (Container Apps and AKS) and accept higher idle cost for the 100 quiet APIs.

**Edge cases and exceptions:**

- **An API that changes class quietly.** A P3 lookup gets called from checkout and now scales from zero on a 300 ms path. Scan traces weekly for P2 and P3 services on a P1 critical path, and reclassify them.
- **Seasonal giants.** A gift-card API idles for eleven months and needs P4 throughput in December. Classify it by its worst month, or run it on Container Apps with a high floor only for the season.
- **A quota you can't afford to share.** Because Flex quota is per subscription and region, put P3 apps that must never be throttled in their own subscription; the quota then becomes a blast-radius boundary.

#### Follow-up question and quick answer

> **Follow-up:** A P1 team wants Flex with always-ready instances. Do you allow it?
>
> **Quick answer:** Yes, if the evidence holds. Always-ready instances bypass the on-demand scale-out curve, so a P1 API with a stable floor can meet its p99 on Flex. The team must show the p99 at forecast peak, including the instances added on demand above the floor, and fit its peak inside the shared quota allocation.

> 🔗 **Go deeper:** [Q14. Flex always-ready versus Premium pre-warmed](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed) · [AKS vs Azure Container Apps lens](#k8s-autoscaling/h-aks-vs-azure-container-apps-lens) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q120. Cold start is mostly dependency handshakes

> **Scenario.** A grocery app's basket API on Flex Consumption takes 3.1 s on a cold instance and 90 ms when warm. Tracing shows the platform start accounts for only 0.5 s; the rest is DNS resolution through private endpoints, Entra ID token acquisition, Key Vault reads and opening an Azure SQL connection pool, all done eagerly on the first request. How do you prove where the cold time goes, and which initialisation do you move, defer or cache?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the first shopper on a fresh server waits over three seconds, because the app only starts getting ready when that shopper arrives. Most of the wait is the app's own set-up, so the team can fix it.

**The everyday analogy:** a bank branch opens at 10:00, and the cashier unlocks the safe, counts the float and logs in only when the first customer reaches the window, one job after another. A better branch does those jobs side by side at 09:30. Where the analogy breaks: a branch opens once a day at a known time, but instances start at moments nobody chooses, so preparation must run by itself and must not keep the doors shut if one job is slow.

#### Architectural answer

**1. Root cause / core challenge**

The platform is not the problem: 0.5 s of 3.1 s is the host. The other **2.6 s is the app's own start-up**, paid by a shopper because it runs **serially, inside the first request**. A typical breakdown looks like this (illustrative until you measure):

- DNS for four private-endpoint names, each through a forwarder chain: about 0.4 s.
- A first token through `DefaultAzureCredential`, which tries Environment and Workload Identity credentials before Managed Identity: about 0.5 s. Learn recommends a specific credential such as `ManagedIdentityCredential` in production, partly for this performance overhead.
- Several Key Vault secret reads in sequence, each with its own token and TLS handshake: about 0.6 s.
- The first SQL connection: TCP, TLS, Entra authentication and login: about 1.1 s.

Two design faults make it worse: everything is **sequential**, and everything is **lazy on the request path**.

**How to prove it:** wrap each initialisation step in an OpenTelemetry span with an attribute such as `init.phase`, and tag the first request on each instance as cold. Then compare cold and warm traces:

```kusto
// shape only - check table and column names
dependencies
| where timestamp > ago(1d)
| extend cold = tobool(customDimensions["cold_start"])
| summarize p50 = percentile(duration, 50),
            p95 = percentile(duration, 95)
    by cold, type, target
| order by cold desc, p95 desc
```

**2. Production architectural fix**

Sort each step into move, defer or cache.

1. **Move it off the request and run it in parallel.** Do initialisation in a hosted service at start-up, with `Task.WhenAll` over the independent steps. The cold cost becomes the slowest step (about 1.1 s), not the sum (2.6 s). Keep it well inside the 30-second host initialisation limit that Learn documents for Flex, and make it fail-soft: a slow Key Vault must not stop the host from starting. A warmup trigger can run this work on scale-out; check the current docs for Flex support.
2. **Fix the credential.** Use `ManagedIdentityCredential` directly, or set `AZURE_TOKEN_CREDENTIALS` so the chain skips credentials that can't succeed. Register one credential instance as a singleton, so all clients share its token cache.
3. **Remove the Key Vault reads you don't need.**
   - Connect to Azure SQL with Microsoft Entra authentication, so there is no password to fetch.
   - Turn the remaining secrets into Key Vault references in app settings, which the platform resolves and caches (check Flex support for network-restricted vaults in the current docs).
   - Defer secrets that the basket path never uses.
4. **Cut DNS cost.** Link the private DNS zones to the app's VNet so names resolve in Azure DNS, not through an on-premises forwarder. Reuse connections (`SocketsHttpHandler` pooling), because you pay for DNS on every new connection.
5. **Pre-open the SQL pool.** Set `Min Pool Size` to a small number, such as 2, so the pool opens connections at start-up, not on the first basket.
6. **Keep a warm floor for the HTTP group.** Set always-ready instances (at least two if zone redundancy is on) so most shoppers never meet a cold instance.
7. **Guardrail.** Add a CI test that starts the app cold against the real network path and fails if the ready time grows by more than 20% (illustrative).

**Expected result:** about 0.5 s of host start plus about 1.1 s of parallel initialisation, before any request arrives. The first shopper on a new instance then sees close to the warm 90 ms.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Parallel start-up initialisation | Cold cost becomes the slowest step, not the sum | Start-up code to own; failures need a fallback |
| Key Vault references | Fewer runtime calls | Values refresh on the platform's schedule, not instantly |
| Always-ready instances | Shoppers rarely see a cold instance | Baseline billing, no free grant |
| Pre-opened SQL pool | No login on the first request | Idle connections held per instance |

**Where this stops working:** if most traffic lands on new instances, for example a burst from zero many times a day, start-up must stay under the scale curve. Then hold a bigger always-ready floor or move the API to a platform with permanent replicas.

**Edge cases and exceptions:**

- **One private DNS zone isn't linked.** That name resolves to the public endpoint, the network drops it, and the connection waits for its full timeout. Make the CI cold-start test resolve every dependency name and fail on a public address.
- **The identity endpoint lags at start-up.** A first token request on a new instance can fail or stall briefly. Retry it with a short backoff inside the start-up budget instead of failing the host.
- **A warm pool multiplied by scale-out.** `Min Pool Size` of 2 is nothing on five instances and hundreds of idle sessions on a big burst. Multiply it by your maximum instance count and check the database tier's limits (check the current docs).

#### Follow-up question and quick answer

> **Follow-up:** The team proposes caching the SQL access token for 24 hours to save the token call. Good idea?
>
> **Quick answer:** It already is cached: the credential caches tokens and refreshes them before expiry, so one shared credential instance is enough. A hand-rolled 24-hour cache risks using an expired token and adds no speed after the first call.

> 🔗 **Go deeper:** [Q64. Scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost) · [Q14. Flex always-ready versus Premium pre-warmed](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed)

### Q121. Feed ranking GPUs take 12 minutes to join

> **Scenario.** A social platform's feed-ranking GPU nodes take 12 minutes to join the cluster while drivers load and a 20 GB model is copied in, so evening peaks are met by falling back to a cheaper ranker for the first quarter-hour. Six product teams share the GPU budget and each wants guaranteed capacity. Do you buy on-demand capacity reservations, keep a warm pool or accept the fallback, and how do you price the engagement lost in those 12 minutes?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the GPU servers that rank the feed take 12 minutes to get ready, so every evening peak starts with a worse feed. Six teams share the budget, so the question is who pays for readiness and what the worse feed costs.

**The everyday analogy:** a cricket captain wants a fast bowler for the final overs. Booking a dressing-room seat (a reservation) means the bowler can be there, but one who arrives from home still needs twelve minutes to warm up, and bowling a part-timer meanwhile (the fallback ranker) costs runs. Where the analogy breaks: you can always book a seat, but some GPU series can't be reserved at all.

#### Architectural answer

**1. Root cause / core challenge**

Three different problems are tangled together:

- **Availability:** will Azure give you GPUs at 19:00? Only a capacity reservation guarantees that.
- **Warmth:** once allocated, a node still needs 12 minutes for drivers and a 20 GB model. A reservation does nothing for this.
- **Allocation between teams:** six teams each want a guarantee from one shared budget, so you need a priority model, not six private pools.

Check the reservation option before you design around it. Learn's capacity reservation page lists GPU series that support reservations (for example NC A100 v4) and series that **don't** (ND-series and NCads H100 v5). Reservations bill at the VM rate whether or not a VM runs, though reserved-instance and savings-plan discounts still apply.

**How to prove where the 12 minutes go:** log timestamps for node provisioned, driver ready, image pulled, model on disk, model loaded and first ranked request. Most teams find most of the 12 minutes is the model copy and load, not the driver.

**Worked example:** at an illustrative single-stream 40 MB/s, copying 20 GB (20,000 MB) takes 500 s, about 8.3 of the 12 minutes. That leaves about 3.7 minutes for provisioning, drivers and load. At the 1 GB/s of step 1, the same copy takes about 20 s.

**2. Production architectural fix**

1. **Shrink the 12 minutes first; it is the cheapest lever.**
   - Use the AKS-managed GPU driver installation or a pinned operator version, so drivers don't compile at join time.
   - Stop copying 20 GB at join. Keep the model on a persistent data disk or node-local cache that survives scale-down. Or pull it in parallel ranged reads from Blob Storage into local NVMe; at about 1 GB/s (illustrative), that takes about 20 s.
2. **Park nodes deallocated instead of deleting them.** With Scale-down Mode `Deallocate`, AKS keeps the OS disk and cached images and starts deallocated nodes before creating new ones. You pay only for disks while parked. There is no capacity guarantee, so combine it with step 3 for the guaranteed tier.
3. **Reserve only the guaranteed tier.** Put a capacity reservation group on the node pool for the GPUs that must exist at peak, if the SKU supports reservations. Learn says to attach the group when you create the node pool (check the current docs for an update path). Keep the reservation for the evening window only if you can delete and recreate it reliably; otherwise hold it all day and price that in.
4. **Run one shared GPU pool with priorities, not six pools.**
   - Each team gets a guaranteed share (quota on GPU requests) plus burst access at lower priority.
   - Feed ranking at peak is the top class. Batch jobs and experiments run at low priority and are preempted when ranking needs the GPUs.
5. **Keep the fallback ranker as the safety net**, and measure its cost.

**Pricing the 12 minutes.** Use a controlled holdback, not a guess:

- Run the cheap ranker for a small random share of users for a week. Measure the difference in session length, interactions and ad impressions per session.
- Value = sessions that start in the fallback window × engagement drop per session × value per unit of engagement.
- Illustrative: if 6% of daily sessions start in that window and the cheap ranker cuts their engagement by 3%, the daily loss is about 0.18% of engagement. Multiply by revenue per engagement point and compare with the yearly cost of the warm or reserved nodes.

**Who decides:** a GPU capacity council (platform lead, the six product leads and a finance partner) owns the shares and the reservation budget. Success is measured by minutes on the fallback ranker per peak, GPU utilisation and cost per thousand ranked feeds.

**3. Key trade-offs**

| Option | Guarantees | Idle cost | Remaining delay |
|---|---|---|---|
| Capacity reservation only | Capacity exists | Full VM rate per reserved GPU | 12 minutes unless you also fix warm-up |
| Deallocated pool | Nothing | Disks only | Start time plus model load |
| Running warm pool | Everything | Full VM rate | None |
| Accept the fallback | Nothing | None | 12 minutes of lower engagement |

**Where this stops working:** if the GPU SKU you need can't be reserved and the region is short of it, no pool design guarantees peak. Then the fallback ranker must become good enough, or ranking must spill to a second region.

**Edge cases and exceptions:**

- **A model release on peak night.** A new version empties the cache, and every node copies 20 GB at once. Ship models in the afternoon, pre-stage them on the persistent disks before 19:00, and keep the old version for rollback.
- **Preempted batch jobs lose their work.** Experiments killed at 19:00 can lose hours. Make frequent checkpointing a condition of joining the burst tier.
- **The holdback overstates the loss.** Some users who meet the cheap ranker just come back later. Randomise by user, run across weekends, and count next-day return.

#### Follow-up question and quick answer

> **Follow-up:** One team says its experiments need guaranteed GPUs too. How do you answer?
>
> **Quick answer:** Guarantees are priced by the latency they protect. Experiments get a guaranteed share off-peak and burst access at low priority; they are preempted at 19:00. If the team wants peak guarantees, it pays for its own reserved capacity from its own budget.

> 🔗 **Go deeper:** [Nodes: the cluster autoscaler versus Node Auto Provisioning](#k8s-autoscaling/h-nodes-the-cluster-autoscaler-versus-node-auto-provisioning) · [Q161. Peak compute that regions could not supply](#perf-m04/h-q161-peak-compute-that-regions-could-not-supply)

> **Mini-challenge:** A bank's platform team proposes one rule to cut compute cost: apps tagged customer-facing keep 2 warm replicas, and everything else scales to zero. The mobile account-overview journey (p99 target 800 ms) is customer-facing, but it calls a card-controls service synchronously, and card-controls is tagged internal. After the change, about 2% of overview calls land on a cold card-controls instance that takes 3.4 s to start, mostly Key Vault, token, DNS and SQL set-up run one after another. What happens to p99, and what standard fixes it?

<details><summary>Answer</summary>

The p99 is the boundary of the slowest 1% of calls. If 2% of overview calls wait for a cold start, that whole slowest 1% sits inside the cold group, so the journey's p99 is at least **3.4 s** against an 800 ms target, even though 98% of calls are fine.

The tag was wrong, not the team. As [Q116](#perf-m03/h-q116-blanket-warm-minimum-costs-a-bank-millions) argues, an app inherits the latency class of whatever calls it synchronously, and a declared tag can't see that. Compute the class instead: a nightly job walks the trace dependency graph and marks card-controls L0, and a policy denies any L0 app fewer than 2 minimum replicas. Charge that warm floor to the journey's budget, so no team saves money by downgrading.

Then shrink the cold start anyway, as in [Q120](#perf-m03/h-q120-cold-start-is-mostly-dependency-handshakes): run the independent set-up steps in parallel at start-up, so the cost is the slowest step, not the sum.

</details>

## Autoscaling strategy design (Q122–Q130)

### Q122. Scaling checkout out only hammers the gateway

> **Scenario.** A retailer's checkout pods autoscale on CPU, and the payment gateway behind them accepts 2,000 transactions a second. On sale day, checkout scales from 40 to 220 pods, each opening its own connections and retries; the gateway starts returning 429s, and successful payments fall by 18% while the cluster looks healthy. When should autoscaling stop, and how do you tie a service's scale ceiling and concurrency to what its downstream can absorb?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** on sale day the shop adds ever more checkout servers, but they all funnel into one payment provider that takes 2,000 payments a second. The extra servers flood it, it refuses requests, and fewer shoppers pay, while the shop's dashboards look fine.

**The everyday analogy:** a toll plaza opens 20 booths in front of a two-lane bridge. More booths only fire cars faster into the jam, and drivers turned back loop round and rejoin the queue; a metering light at the bridge's real rate moves more traffic. Where the analogy breaks: a jammed bridge still crawls, but an overloaded gateway spends capacity rejecting work, so throughput falls below what it could carry.

#### Architectural answer

**1. Root cause / core challenge**

The HPA scales on what checkout pods feel (CPU), but checkout's real capacity is the gateway's **2,000 transactions a second**. Above the point where pods can already offer 2,000 TPS, each new pod adds no payment capacity. It only adds connections, in-flight requests and retries.

Use Little's law to see the overload. With an illustrative gateway latency of 250 ms, 2,000 TPS needs about **500 requests in flight**. If each of 220 pods allows 10 concurrent payment calls, the fleet can offer 2,200 in flight, more than four times what the gateway serves. The gateway queues, then rejects with 429. Each pod then retries, often three times, so the offered load can approach four times the real demand. The gateway spends its capacity refusing work, and good throughput falls: the 18% drop.

The cluster looks healthy because the pods are fine. The failure is in a shared downstream that no pod-level metric sees.

**How to prove it:** on one chart, plot gateway calls a second (attempts and successes), 429 rate, the retry share of calls, and checkout replicas. Successes should flatten near 2,000, then fall as replicas and retries rise.

**2. Production architectural fix**

1. **Stop the retry storm today.**
   - Never retry a 429 faster than its `Retry-After`, and never after the checkout's own deadline.
   - Add a retry budget: retries may be at most 10% of first attempts (illustrative). Beyond that, fail fast.
2. **Derive the scale ceiling from the downstream.** If one pod can drive 25 payments a second at its CPU target (measure it), then 2,000 ÷ 25 = 80 pods saturate the gateway. Set `maxReplicas` to about 90 for the payment path. Scaling further is wasted money and harm.
3. **Make the gateway contract a single, shared budget.** Route all payment calls through one payment adapter (a small service, or an egress gateway) that owns:
   - a token bucket at the contracted 2,000 TPS, with some margin below it;
   - a global in-flight cap of about 500, from Little's law;
   - the only retry policy for the gateway.

   Per-pod limits alone don't work, because the per-pod share changes every time the HPA scales. If you must use per-pod limits, set them to the global cap divided by `maxReplicas`.
4. **Queue the overflow instead of rejecting it.** When the bucket is empty, checkout writes the order as "payment pending" and returns a confirmation page. A worker drains pending payments at the contracted rate. Shoppers wait seconds for confirmation instead of seeing errors.
5. **Scale on the right signal.** Scale payment workers on pending-payment queue depth, capped at the contract rate. Scale checkout front ends on request concurrency, not CPU.
6. **Guardrails.**
   - Alert when the 429 rate goes above 1% or the retry share goes above 5%.
   - Load-test against a gateway simulator that enforces 2,000 TPS, so the ceiling is tested before sale day.

```mermaid
flowchart LR
    pods["Checkout pods<br/>HPA max 90"] --> adapter["Payment adapter<br/>2,000 TPS bucket<br/>500 in flight"]
    adapter --> gw["Payment gateway<br/>contract 2,000 TPS"]
    adapter -- "bucket empty" --> q["Service Bus<br/>pending payments"]
    q --> worker["Payment worker<br/>drains at contract rate"]
    worker --> adapter
```

```csharp
// shape only - check the current docs
services.AddHttpClient("gateway")
  .AddResilienceHandler("pay", b => {
    b.AddConcurrencyLimiter(permitLimit: 5, queueLimit: 0);
    b.AddRetry(new HttpRetryStrategyOptions {
      MaxRetryAttempts = 1,
      ShouldRetryAfterHeader = true });
  });
// 5 = global cap of 500 / maxReplicas of 90, rounded down
// (90 pods x 5 = 450 in flight, under the cap)
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Ceiling from downstream | No self-inflicted overload | Some shoppers queue at peak |
| Central payment adapter | One budget, one retry policy | Another hop and a component to make highly available |
| Pending-payment queue | Orders accepted at any rate | Asynchronous confirmation; more states to handle |

**Where this stops working:** if the business can't accept delayed confirmation, the only fix is more gateway capacity: a higher contract or a second acquirer with routing between them.

**Edge cases and exceptions:**

- **Several adapter replicas, several buckets.** Three replicas each holding a 2,000 TPS bucket send up to 6,000. Divide the contract rate by the replica count, or use a shared limiter.
- **A payment drained twice.** A shopper refreshes while the order is pending, and both attempts reach the gateway. Send one idempotency key per order with every attempt.
- **Someone else spends your budget.** If the limit counts every call on one merchant account, a staging load test eats production's 2,000 TPS. Use separate non-production credentials, and confirm what the limit counts.

#### Follow-up question and quick answer

> **Follow-up:** The gateway raises the limit to 3,000 TPS for the next sale. What changes?
>
> **Quick answer:** Update the bucket, the in-flight cap (about 750 at the same latency) and `maxReplicas` together, from one configuration value. Then re-run the load test at 3,000, because the gateway's latency at its new limit may differ.

> 🔗 **Go deeper:** [Q76. Hidden SDK retries turn throttling into 28-second checkouts](#perf-m02/h-q76-hidden-sdk-retries-turn-throttling-into-28-second-checkouts) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)

### Q123. Goal spikes outrun reactive autoscaling

> **Scenario.** A live-sports social app sees traffic jump 20-fold within 90 s of a goal in a big match, and reactive autoscaling on AKS needs about four minutes to catch up, so timelines show stale scores and posting fails for a minute after every goal. Fixtures and kick-off times are known weeks ahead. How do you combine scheduled pre-scaling, headroom during live matches and reactive rules, and how do you avoid paying peak rates for the whole 90 minutes?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a goal brings twenty times normal traffic within 90 seconds, but the servers take four minutes to grow. Fans see old scores and can't post at the moment they care most.

**The everyday analogy:** a wedding caterer knows dessert will be announced at some point and every guest will rush the counter. Not knowing the minute, they keep extra hands in the room all evening and pre-plate trays of the same gulab jamun, because everyone wants the same thing. Where the analogy breaks: guests eat dessert once, but fans refresh again and again, and a second goal can come two minutes later.

#### Architectural answer

**1. Root cause / core challenge**

A reactive loop can't win a 90-second race. Add up the chain:

- The HPA reads metrics every 15 s by default, and its default scale-up adds at most 4 pods or 100% of current replicas per 15 s.
- New pods that need new nodes wait for the cluster autoscaler (scan every 10 s) and then for the nodes to provision and pull images.

That is where the four minutes go. A goal is **unknown in time** but **known in shape**: within a match window, it will happen, and it will look the same each time.

The bigger mistake is assuming that the 20-fold spike is all compute. Most of it is people reading the same thing: the score, the goal clip, the trending posts. Only a small part is unique work, such as posting.

**How to prove it:** split the goal spike by endpoint. In most apps, score and timeline reads dominate; posts are a minority.

**Worked example:** from an illustrative 20 pods, a 20-fold spike needs 400. At most doubling per 15 s, the HPA goes 20, 40, 80, 160, 320, 400: about 75 s, and only if nodes exist. The rest of the four minutes is node provisioning and image pulls, which no HPA setting shortens.

**2. Production architectural fix**

1. **Shrink the spike before you scale for it.**
   - Serve scores and "goal" cards from the edge or from a shared cache with a TTL of a few seconds, and push score changes over the real-time channel instead of letting clients poll.
   - Accept posts into a queue and acknowledge them at once; fan out asynchronously.

   Worked example (illustrative): if 80% of spike traffic is reads and the cache answers 95% of them, origin load during a goal is 20 × (0.8 × 0.05 + 0.2) = **4.8 times** baseline, not 20 times.
2. **Pre-scale by schedule.** Use a KEDA `cron` trigger per match window to raise the minimum replicas from 30 minutes before kick-off until 20 minutes after full time. Generate the schedule from the fixtures feed, not by hand.
3. **Hold pod headroom for one goal.** During the window, keep minimum replicas at the post-cache goal level (about 5 times baseline in the example). A goal then lands on pods that already exist.
4. **Hold node headroom with placeholder pods.** Run low-priority placeholder pods sized for a second burst (for example a quick second goal or a penalty). Real pods preempt them in seconds; the cluster autoscaler then replaces the placeholders in the background.
5. **Tune reactive rules for the rest.** Scale up on requests per second or concurrency, with a policy that allows 100% growth per 15 s. Use a scale-down stabilisation window of about 10 minutes, so pods survive the replay, the VAR check and the celebrations.
6. **Tier matches by forecast audience.** Only the biggest fixtures get the full floor. A small match gets a lower floor and relies on reactive scaling.

```yaml
# shape only - check the current KEDA docs
triggers:
- type: cron
  metadata:
    timezone: Europe/London
    start: 30 19 * * 6      # kick-off 20:00, minus 30 min
    end: 10 22 * * 6
    desiredReplicas: "240"
```

**What you pay.** You pay the goal floor only during match windows, not all week. Within a match, you pay about 5 times baseline rather than 20 times. Placeholder nodes are the main extra cost; size them for one extra burst, not for the worst case.

**3. Key trade-offs**

- **Edge caching of scores** gives cheap, huge headroom, but scores can be a few seconds stale; keep the push channel authoritative.
- **A scheduled floor** is predictable but costs money even if nobody scores; tier it by audience.
- **Placeholder nodes** buy seconds of reaction, but they are idle nodes you pay for.

**Where this stops working:** if the spike is mostly unique work, such as personalised feeds rebuilt per user, caching can't shrink it. Then the floor must cover the full spike, or you degrade features (for example, pause recommendations) for the first minutes after a goal.

**Edge cases and exceptions:**

- **A fixture moves at short notice.** A schedule generated last week pre-scales the wrong evening. Regenerate it daily from the fixtures feed, and give the on-call engineer a manual "match on" switch.
- **A goal overturned by VAR.** Cached goal cards show the old score until the TTL expires. Push corrections as their own event; never rely on expiry to un-say a goal.
- **Your own push causes the herd.** Millions of clients fetch the clip in the same second after the push. Add client-side jitter to push-triggered fetches (for example over 2 s, illustrative).

#### Follow-up question and quick answer

> **Follow-up:** Extra time is added and the cron window ends at the planned time. What happens?
>
> **Quick answer:** Don't let a timer end a live event. Drive the window end from the match-state feed ("full time" plus 20 minutes), and keep the cron end only as a fallback that is later than any realistic finish.

> 🔗 **Go deeper:** [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room) · [The HPA: a controller with a formula](#k8s-autoscaling/h-the-hpa-a-controller-with-a-formula) · [Q163. Minimum capacity for an 08:00 fivefold surge](#sa-m04/h-q163-minimum-capacity-for-an-08-00-fivefold-surge)

### Q124. Market open defeats predictive autoscale

> **Scenario.** A retail brokerage's order router on a VM Scale Set sees load jump 30-fold in the first second after market open. The team enabled predictive autoscale, but it forecasts only average CPU, needs at least seven days of history and is thrown by holiday-shortened weeks, so on some mornings it scales too late. When is predictive autoscale the right tool, and what would you use instead for a peak whose timing is known to the second?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** at the market open, the order router gets thirty times its normal load in one second. The tool that predicts load from past weeks is wrong after holidays and always a little late, so some mornings orders are slow at the day's most valuable moment.

**The everyday analogy:** a station master doesn't study last week's average crowd to guess when the 08:12 arrives; he reads the timetable and has staff on the platform before the doors open. Guessing from habit fails after every bank holiday. Where the analogy breaks: a platform crowd builds visibly before the train, but orders at the open arrive in the first second with no build-up to watch.

#### Architectural answer

**1. Root cause / core challenge**

The team's reading of predictive autoscale is correct. Learn says it:

- supports only VM scale sets, and only the `Percentage CPU` metric with `Average` aggregation;
- needs at least seven days of history, and reaches best accuracy over a rolling 15 days;
- is designed for cyclical patterns, and suggests schedule-based autoscale for monthly or yearly patterns;
- scales out only, and can pre-launch instances 5 to 60 minutes before the predicted need.

So it is a **forecaster of habits**. Market open is not a habit; it is an **appointment**: a known time, on known days, with known exceptions (holidays, half days). A model that learns weekdays will be wrong after every shortened week. Even when it's right, average CPU is a lagging, smoothed signal for a load that jumps 30 times in one second.

The deeper point: **no autoscaler can react within one second.** The capacity for the first second must already be running and warm before the bell.

**How to prove it:** overlay the predictive chart's forecast on actual CPU for the mornings after each holiday, and plot instance count against order arrivals for the first 60 seconds after the open.

**Worked example (illustrative):** 10 s at 30 times baseline, then 50 s at 3 times, averages (10 × 30 + 50 × 3) ÷ 60 = 7.5 times over the minute. The smoothed signal understates the first seconds fourfold, and arrives after they are over.

**2. Production architectural fix**

1. **Replace the forecast with a calendar.** Use autoscale profiles:
   - a recurring profile for trading days that raises the minimum instance count to the open-peak level from 45 minutes before the open (illustrative lead time; it must cover provisioning plus warm-up);
   - fixed-date profiles for holidays, half days and special sessions, generated each quarter from the exchange calendar by a pipeline, not typed by hand;
   - the normal reactive CPU rules as the fallback for surprises.
2. **Size the floor from arithmetic, not CPU.** If one warm instance routes 400 orders a second at its p99 target, and the first second brings 30 times the baseline of 1,000 orders a second, you need 30,000 ÷ 400 = 75 instances, plus a zone's worth of spare (illustrative numbers).
3. **Warm what the instance needs before the open.** Instances must have:
   - FIX or API sessions to venues logged on;
   - reference data and risk limits loaded;
   - the runtime warmed by replaying recorded pre-open traffic.

   Gate traffic on a ready probe, as in [Q118](#perf-m03/h-q118-java-pricing-engines-run-cold-for-five-minutes).
4. **Smooth the first second where the market allows.** Orders entered pre-open go to the opening auction anyway. Accept and persist them early, then release them in a paced stream at the open instead of all at once.
5. **Keep a standby pool for the reactive layer.** A small deallocated pool shortens surprise scale-outs later in the day.
6. **Scale in deliberately.** Hold the open floor until the opening burst has passed (for example 15 minutes), then let reactive rules take over.

**When predictive autoscale is the right tool:** steady daily or weekly cycles that change slowly, where being a few minutes early is enough, such as back-office services or a research portal. Start in forecast-only mode and compare the forecast with reality before you let it scale.

Session boundaries matter too: with US 23/5 trading live since 6 December 2026, a broker that routes there has more known boundaries each day. A calendar handles that; a habit model doesn't.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Calendar profiles | Exact timing; handles holidays | A pipeline to own; a missed calendar entry hurts |
| Floor sized for the first second | Meets p99 at the open | Idle capacity before the bell |
| Pre-open acceptance and pacing | Flattens the spike | Must respect auction rules and fairness |

**Where this stops working:** if an unscheduled event (a market-wide halt lifting, or major news) creates an open-sized spike at an unknown time, only standing headroom or admission control will protect p99.

**Edge cases and exceptions:**

- **Clock changes on different dates.** The US and the UK change clocks on different weekends, so a profile in the wrong time zone is an hour out for a week or two. Set each profile's time zone to the exchange's.
- **Warm too early, stale at the bell.** Instances warmed 45 minutes ahead can miss risk limits changed at 09:20. Refresh reference data and limits a few minutes before the open.
- **A burst that outlasts the hold.** If news keeps load high, a fixed 15-minute hold hands over to reactive rules at the worst moment. End the hold on a load condition, with the timer as a fallback.

#### Follow-up question and quick answer

> **Follow-up:** The calendar pipeline fails and a holiday profile is missing. What protects you?
>
> **Quick answer:** Make the default safe: the recurring profile raises capacity on every weekday unless a holiday entry removes it. A missing entry then costs money, not orders. Alert if next month's calendar hasn't been published by a set date.

> 🔗 **Go deeper:** [Q2. Autoscale flapping during a ticket on-sale](#sa-m01/h-q2-autoscale-flapping-during-a-ticket-on-sale) · [Q163. Minimum capacity for an 08:00 fivefold surge](#sa-m04/h-q163-minimum-capacity-for-an-08-00-fivefold-surge)

### Q125. Sixty teams exceed the regional vCPU quota

> **Scenario.** On Black Friday, a retailer's AKS estate stopped scaling at 70% of its planned peak because the region's vCPU quota ran out: the maximum replica counts set by 60 teams added up to three times the quota, and nobody owned the sum. How do you govern autoscaling limits across teams, reconcile them with regional quota and capacity reservations, and decide whose service gets capacity first when the ceiling is reached?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** sixty teams each set a maximum size, and nobody added them up. The region refused more servers at 70% of the planned peak, and whoever scaled first got capacity, not whoever mattered most.

**The everyday analogy:** on a major-incident day, a hospital finds its departments booked beds that add up to three times the building. When beds run out, triage decides: red cases first, amber next, green waits. Where the analogy breaks: a triage nurse decides case by case, but a cluster can't, so priorities must be written into `PriorityClass` objects and quotas before the day.

#### Architectural answer

**1. Root cause / core challenge**

Each team set `maxReplicas` as a local safety margin. Together they wrote **cheques worth three times the account**, and nobody checked the balance. Do the sums:

- The estate stopped at 70% of planned peak, so planned peak needed about 1 ÷ 0.7 = **1.43 times** the quota that existed. The plan itself was never reconciled with quota.
- The maximum replica sum was three times quota, so even a quota that matched the plan would have covered only a third of the summed worst case.

There are three different limits, and the estate only managed one of them:

- **Quota** is permission to deploy, per subscription, region and VM family.
- **Capacity** is whether the region actually has the hardware. Learn is explicit that quota and capacity are separate checks. Only an on-demand capacity reservation guarantees capacity, and it consumes quota too.
- **Allocation** is which team gets what. Nobody owned it.

When the shared ceiling arrived, capacity went to whoever scaled first, not to whoever mattered most. Recommendation widgets could take nodes that checkout needed.

**2. Production architectural fix**

1. **Create a capacity ledger with one owner per region.** The platform capacity manager owns it. Every service registers:
   - its tier;
   - its forecast peak in vCPU (replicas at peak × requests);
   - its `maxReplicas` × requests (the worst case).

   The ledger's sums are compared with quota and reservations every day in peak season.
2. **Tier the services and guarantee only what must be guaranteed.**

| Tier | Examples | Capacity rule | At the ceiling |
|---|---|---|---|
| T0 | Checkout, payment, basket, search | Capacity reservations per zone, plus quota | Never preempted |
| T1 | Catalogue, accounts, order history | Inside quota, not reserved | Held at forecast |
| T2 | Recommendations, reviews, analytics | Best effort, low priority | Preempted and switched off |

3. **Enforce it in the clusters.**
   - A `ResourceQuota` per namespace equal to the team's allocation.
   - `PriorityClass` per tier, so T0 pods preempt T2 pods when nodes run out.
   - Node pool maximum counts that add up to no more than quota.
   - An admission policy that rejects a scaling object whose `maxReplicas` × pod requests exceeds the namespace allocation.
4. **Reconcile with Azure early.**
   - File quota increases for the planned peak plus failover headroom, weeks ahead, per VM family.
   - Use Quota Groups to move unused quota between subscriptions without support tickets (Enterprise Agreement and Microsoft Customer Agreement only, IaaS compute only).
   - Put T0 node pools on capacity reservation groups for the peak window. They bill at the VM rate whether used or not, so reserve the T0 forecast, not the T0 worst case.
5. **Rehearse the ceiling.** Before Black Friday, run a game day where T2 is preempted and switched off, and prove that T0 scales to forecast inside reserved capacity.

**Who decides who goes first:** a peak capacity council (platform, SRE, the business owners of each customer journey and finance) sets the tiers before the season. The rule is **revenue and customer harm per vCPU at peak**, decided in advance. On the day, the incident commander applies the order; nobody negotiates during the incident.

**How success is measured:**

- T0 forecast covered by reservations: 100%.
- Ledger worst case covered by quota for T0 plus T1: at least 100%.
- Minutes at the quota ceiling during peak: zero for T0.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Central ledger and allocations | The sum is owned and visible | Teams lose unlimited self-service |
| Reservations for T0 | Guaranteed peak for revenue paths | Paid whether used or not |
| Preemptible T2 | Capacity frees up in seconds | Visible features vanish at peak |

**Where this stops working:** if the region can't supply even the T0 reservation, governance can't create hardware. Split peak traffic across two regions, or change VM family to one with capacity.

**Edge cases and exceptions:**

- **Preemption that frees the wrong nodes.** T0 pods can only use what T2 vacates if they fit there: same pool, VM family, zone and node selectors. Run T2 on T0's pools, or the freed capacity is useless to checkout.
- **Teams that shrink their requests.** `ResourceQuota` counts requests, not real use. Set minimum requests with a `LimitRange`, and compare requests with VPA recommendations in the ledger.
- **One zone's reservation runs dry.** With strict topology spread, a T0 pod stays pending even if other zones have room. Reserve per zone in proportion to your spread, and allow some skew at peak.

#### Follow-up question and quick answer

> **Follow-up:** A T1 team argues its service is on the checkout path after all. How do you settle it?
>
> **Quick answer:** With a trace, not a meeting. If the service sits synchronously on the checkout critical path, it is T0 and pays its share of reservations. If it is called asynchronously or can be degraded, it stays T1 and gets a fallback.

> 🔗 **Go deeper:** [Q164. Capacity requests by email across 300 teams](#perf-m04/h-q164-capacity-requests-by-email-across-300-teams) · [Q37. Zonal allocation failure blocks a scale-out](#sa-m01/h-q37-zonal-allocation-failure-blocks-a-scale-out) · [Q104. Black Friday kill switches nobody has tested](#perf-m02/h-q104-black-friday-kill-switches-nobody-has-tested)

### Q126. Every scale step pauses fan-out for a rebalance

> **Scenario.** A social network's fan-out workers consume a 64-partition event stream and autoscale on consumer lag. Each scale step triggers a consumer-group rebalance that pauses consumption for about 20 s, so lag spikes, the scaler adds more consumers, and one celebrity post leaves follower timelines four minutes behind. How do you design the scaling steps, rebalance strategy and partition count so that scaling reduces lag instead of causing it?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every time the system adds workers to catch up, all workers stop for about 20 seconds to share out the work again. So adding help grows the backlog, and one celebrity post leaves timelines four minutes late.

**The everyday analogy:** at a post office at Diwali, the supervisor stops every sorter whenever a new one joins, gathers all 64 pigeonholes and deals them out again. The pile grows while nobody sorts, so more sorters are called, and everyone stops again. Where the analogy breaks: any sorter can take any letter, but each partition has exactly one consumer in the group, so a 65th consumer stands idle.

#### Architectural answer

**1. Root cause / core challenge**

This is a **positive feedback loop**. Lag triggers scale-out, scale-out triggers a rebalance, the rebalance stops consumption, and lag grows, which triggers more scale-out.

The timing makes it worse. The HPA behind the scaler can act every 15 s, but each rebalance pauses work for about 20 s. With the classic, eager protocol, **every** consumer gives up **all** its partitions during a rebalance, not just the ones that move. Back-to-back steps can keep the group rebalancing for most of a minute, consuming almost nothing.

Two more design faults:

- **Lag is the wrong signal on its own.** Lag says how far behind you are, not whether you are catching up.
- **The celebrity post is one giant job on the same path as ordinary posts.** Thirty million follower writes from one event will always build lag, whatever the scaler does.

**How to prove it:** plot consumer count, rebalance events (the client's join and sync metrics) and records consumed per second on one timeline. Consumption should drop to zero for each rebalance, and the drops should line up with scale steps.

```mermaid
flowchart LR
    lag["Lag rises"] --> scale["Scaler adds consumers"]
    scale --> reb["Eager rebalance<br/>all partitions revoked"]
    reb --> pause["20 s with no consumption"]
    pause --> lag
```

**Worked example (illustrative):** producers write 40,000 events a second; the running group consumes 50,000, a surplus of 10,000. One 20 s pause adds 800,000 events of lag, 80 s to drain. Three rebalances in a minute add 2.4 million, which takes 240 s to drain: the four-minute delay.

**2. Production architectural fix**

1. **Make rebalances cheap.**
   - Move to incremental rebalancing: the `cooperative-sticky` assignor, or the new consumer group protocol from KIP-848, which is generally available in Apache Kafka 4.0 (opt in with `group.protocol=consumer`). Only the partitions that move pause.
   - Use static membership (`group.instance.id`), so a restarted consumer gets its partitions back without a group-wide rebalance.
   - If the stream is on the Event Hubs Kafka endpoint, check which protocols it supports in the current docs.
2. **Scale in fewer, larger, even steps.** With 64 partitions, use 8, 16, 32 and 64 consumers so each owns the same number of partitions. The KEDA Kafka scaler has `ensureEvenDistributionOfPartitions` for this, and by default it never scales beyond the partition count.
3. **Slow the loop below the rebalance time.** Set the HPA scale-up policy period to at least the rebalance time plus catch-up time (for example 60 s), so the next decision sees the effect of the last one.
4. **Scale on time to drain, not raw lag.** Estimated drain time = lag ÷ (consume rate − produce rate). Scale up only if the drain time exceeds the freshness target (for example 30 s), and never because lag rose during a rebalance.
5. **Take the celebrity out of the queue.** Use hybrid fan-out: accounts above a follower threshold aren't pushed to every timeline; their posts are merged in at read time. The scaler then handles ordinary posts only.
6. **Pre-scale from the event itself.** When a high-follower account posts, raise the floor immediately, as in [Q117](#perf-m03/h-q117-celebrity-post-needs-400-workers-from-zero).
7. **Get more from each consumer.** Batch timeline writes and pipeline them asynchronously inside each consumer. Doubling throughput per consumer beats doubling consumers.

**Partition count.** 64 partitions cap parallelism at 64 consumers. If steady peak already needs about 40, headroom is thin. Raise it at a planned moment, for example to 128 on a new topic with a migration, because adding partitions to a keyed topic remaps keys and breaks per-key ordering during the change. Don't go much higher than you need: each partition adds broker and client overhead.

**3. Key trade-offs**

- Incremental rebalancing removes the stop-the-world pause, but needs current clients and, for KIP-848, broker support.
- Larger, slower steps can briefly over-provision; that is cheaper than four minutes of stale timelines.
- Hybrid fan-out moves work to read time, so celebrity followers pay a few milliseconds per feed read.

**Where this stops working:** if one partition is hot (one key carries the celebrity's events), no number of consumers helps; that partition's single consumer is the limit, so split the key or the job.

**Edge cases and exceptions:**

- **Switching assignors in one step.** Going straight from an eager assignor to `cooperative-sticky` breaks a running group. Do two rolling restarts: first list both assignors, then drop the eager one.
- **Static membership hides a dead pod.** With `group.instance.id`, a crashed consumer's partitions wait until its session timeout expires. Set it to cover a normal restart and little more.
- **Scale-in rebalances too.** A group that shrinks between bursts rebalances again when the next post lands. Add a scale-down stabilisation window (for example 5 minutes, illustrative).

#### Follow-up question and quick answer

> **Follow-up:** Why not just pin the worker count at 64 permanently?
>
> **Quick answer:** It removes rebalances and is often the right answer if the workers are cheap. Compare 64 idle-most-of-the-day workers with the cost of the scaler's complexity. Many teams pin a floor (for example 32) and scale only the last step.

> 🔗 **Go deeper:** [Rebalancing — when the team changes](#messaging-kafka/h-rebalancing-when-the-team-changes) · [Deep dive 1 · Fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Q29. Celebrity post stalls one projector partition](#perf-m01/h-q29-celebrity-post-stalls-one-projector-partition)

### Q127. Salary-day pods outscale the ledger database

> **Scenario.** A neobank's API tier autoscales from 20 to 140 pods on salary day, but its ledger database on fixed provisioned vCores saturates at about 60 pods. Beyond that point, extra pods only add connections and lock waits, and p99 rises from 120 ms to 3 s. How do you design scaling across tiers so the bottleneck tier leads, and what connection and concurrency budgets do you set for the stateless tier?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** on salary day the bank adds servers in front of a ledger database that can only do so much. Past about 60 servers, the extras just queue and fight over the same records, and payments slow from a tenth of a second to three seconds.

**The everyday analogy:** a petrol station with six pumps gains nothing from letting 140 cars onto the forecourt; they block each other. A marshal at the gate who admits one car per free pump keeps the forecourt moving and the queue on the road, where everyone can see it. Where the analogy breaks: a pump doesn't slow down because cars are waiting, but a database does, as lock waits grow with concurrency.

#### Architectural answer

**1. Root cause / core challenge**

The stateless tier scales on its own signal, but the system's throughput is set by the ledger. Once the database is saturated, each extra pod adds **waiting**, not work:

- Each pod has its own connection pool. With the SqlClient default `Max Pool Size` of 100, 140 pods could open **14,000 connections** to a database that does its best work with a few dozen active queries.
- More concurrent transactions mean more lock waits on shared rows. On salary day, the hottest rows are usually the bank's own settlement or suspense accounts that every salary credit touches.
- Queueing inside the database grows faster than throughput, so p99 jumps from 120 ms to 3 s while transactions a second stay flat or fall.

Little's law shows the target. If the ledger peaks at, say, 6,000 transactions a second at a 10 ms service time, it needs only about **60 transactions in flight**. Everything above that waits in a queue somewhere. Better that queue sits in front of the API, where you control it, than inside the database as lock waits.

**How to prove it:** plot database transactions a second, active sessions, lock-wait time and app pool-wait time against API pod count. Throughput should flatten near 60 pods while waits climb.

**2. Production architectural fix**

1. **Find the database's concurrency budget by load test.** Step up concurrent ledger transactions and record throughput and p99. The knee (for example 64 active transactions) is the budget. Don't guess it from the vCore count.
2. **Split the budget across pods, and cap the pods.**
   - Ledger-write deployment: `maxReplicas` 60. Pool size per pod = budget ÷ max pods, so 1 here, with `Min Pool Size` equal to it so the connection is ready. If you prefer fewer, fatter pods, 32 pods with 2 connections each spend the same budget.
   - Add a per-pod semaphore in front of the write path. If a request waits more than 50 ms for a slot, return `503` with `Retry-After` or queue the work.
3. **Let the bottleneck tier lead.**
   - The evening before salary day, scale the ledger's vCores up on a schedule. Scaling ends with a brief reconnect, so do it off-peak and check the current docs for your service tier.
   - One automation reads the database size and recalculates the budget, `maxReplicas` and pool sizes together. The app tier's ceiling follows the database, never the other way round.
4. **Separate what doesn't need the ledger primary.**
   - Serve balance and history reads from a readable replica or a cache with clear freshness rules. That read deployment can scale well beyond 60 pods.
   - Accept salary-credit files into a queue, and post them with ledger workers at exactly the database's budget.
5. **Remove the hot rows.** Split settlement and suspense accounts into sub-accounts, or aggregate postings to them per batch, so thousands of credits don't queue on one row lock.
6. **Guardrails.** Alert when active sessions exceed 90% of the budget, when pool wait p99 exceeds 20 ms, and when anyone raises `maxReplicas` without raising the database.

| Budget item | Rule | Example value |
|---|---|---|
| DB concurrency | Knee from load test | 64 |
| Write pods | DB budget ÷ per-pod slots, less headroom | 60 |
| Pool per write pod | Budget ÷ write pods, Min equals Max | 1 |
| Read pods | Scale freely on RPS | 20–140 |

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Capped write tier | p99 holds near 120 ms | Some requests queue or get 503 at peak |
| Scheduled DB scale-up | More budget on salary day | Extra vCore cost; brief reconnect |
| Read replica or cache | Reads scale independently | Staleness to manage |

**Where this stops working:** if salary-day write volume exceeds what the largest single database can commit, scaling up stops helping; shard the ledger by account range or move posting to a partitioned ledger.

**Edge cases and exceptions:**

- **A pool of one deadlocks itself.** With one connection per pod, any request that opens a second connection (a nested call, an escalating transaction) waits on its own pool. Run integration tests with `Max Pool Size` of 1 first.
- **Read-your-writes on the replica.** A customer sees "salary credited", opens the app and gets the old balance from a lagging replica. Show recent postings as pending, or read from the primary briefly after a posting.
- **Clients that ignore `Retry-After`.** An app that retries a `503` at once turns back-pressure into a storm. Enforce the delay at the gateway, and fix the client.

#### Follow-up question and quick answer

> **Follow-up:** Why not just put a connection pooler in front of the database and let all 140 pods connect?
>
> **Quick answer:** A pooler caps connections, which helps, but it doesn't cap work in progress per pod. Requests still queue, now invisibly inside the pooler, and time out. Keep the budget explicit in the app tier, so overload turns into fast, visible back-pressure.

> 🔗 **Go deeper:** [Q20. Payroll funding account locks up salary day](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day) · [Q63. Queue-depth autoscaling overruns a core banking ceiling](#perf-m02/h-q63-queue-depth-autoscaling-overruns-a-core-banking-ceiling) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

### Q128. Forty percent CPU target across a banking group

> **Scenario.** A banking group's autoscaling standard targets 40% CPU for every service, so average utilisation across 4,000 vCPUs is 18%. Finance wants a 70% target; the SRE lead warns that p99 on the payment services will collapse. How do you set target utilisation per service from measured latency-versus-load curves, which services earn low targets, and how do you get 30 teams to accept different numbers?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** every service grows at 40% busy, so most paid-for computers sit idle. Finance wants them busier; the reliability lead fears slow payments. Each service has its own safe level, and you measure it rather than argue.

**The everyday analogy:** a supermarket with one queue feeding twelve tills can run them almost flat out and still move the line. A corner shop with one till builds a queue as soon as it gets fairly busy. A rule of "every till 40% busy" wastes the supermarket and still isn't safe for the corner shop. Where the analogy breaks: a manager opens a till as soon as a queue forms, while an autoscaler adds capacity minutes late.

#### Architectural answer

**1. Root cause / core challenge**

Both sides are partly right, because the right target is a property of each service, not of the group.

- **Queueing explains the SRE lead's fear.** For a simple single-server queue, response time grows with 1 ÷ (1 − utilisation). Going from 40% to 70% roughly doubles the queueing factor (1.7 to 3.3), and p99 grows the same way. A service with a single-threaded hot path, long GC pauses or lock contention behaves like that.
- **Queueing also explains finance's case.** A service with many workers sharing one queue (many cores, many pods behind one balancer) keeps low waits at much higher utilisation. For those services, 40% is waste.

There is a second reason the target must sit below the knee: **the autoscaler is late.** Capacity arrives minutes after load. The target must leave room for the growth that happens during that reaction time.

Why is real utilisation 18%, not 40%? The HPA measures CPU against **requests**, not against node capacity. Over-sized requests, minimum replica floors, zone spreading and quiet nights all pull the real figure down. Fixing the target alone won't fix that.

**2. Production architectural fix**

1. **Replace the number with a method.** The standard says: "Set each service's target from its measured latency curve." It does not say "40%".
2. **Give every team the same curve kit.** The platform team provides a step-load test that, for each service:
   - raises load in steps to past the SLO breach;
   - records p99 and CPU (as a share of requests) at each step;
   - finds the **knee**: the utilisation at which p99 reaches the SLO.
3. **Compute the target with a published formula.** Target = knee ÷ (1 + g), where g is the traffic growth the service sees during one scaling reaction time, taken from production history. Example: knee at 75% and 25% growth in a three-minute reaction window gives 60%.
4. **Set classes with defaults and limits.**

| Class | Examples | Typical target | Why |
|---|---|---|---|
| Tail-critical | Card authorisation, payment initiation, fraud scoring | 40–50% | Sharp knee; a breached p99 costs scheme penalties or customer harm |
| Standard online | Accounts, statements, onboarding | 55–65% | Moderate knee; SLO has slack |
| Asynchronous and batch | Statement generation, reconciliation | 75–85%, or scale on queue | Throughput matters, latency doesn't |

   Tail-critical services earn low targets only with a curve that proves the knee. Without evidence, a service gets the standard class.
5. **Fix requests before targets.** Right-size CPU requests from VPA recommendations, so the percentage means something.
6. **Roll out carefully.** Change one service at a time, starting with the biggest spenders in the standard and batch classes. Guard each change with SLO burn-rate alerts and an automatic rollback.

**Getting 30 teams to accept different numbers:**

- **Make the number the team's, and the method the group's.** Teams own their curve; the standards forum owns the method and the classes.
- **Show the money per team.** Showback of the cost of their idle capacity makes the choice concrete.
- **Protect the critical few.** The payment teams keep low targets without argument, with evidence. That earns the SRE lead's support for raising everyone else.
- **Who decides:** the architecture standards forum approves the method; service owners set their numbers; the SRE lead can veto any target above the measured knee.

**What success looks like (illustrative):** 4,000 vCPUs at 18% means about 720 vCPUs of real work. If better requests and per-class targets lift real utilisation to 30%, the same work needs about 2,400 vCPUs, a 40% cut, with payment p99 unchanged.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Per-service targets | Spend follows evidence | Curves to maintain; re-test after big releases |
| One group-wide 70% | Simple; cheap | Tail-critical services breach at peaks |
| One group-wide 40% | Safe | About half the fleet idles |

**Where this stops working:** a service whose load can jump faster than any autoscaler (a market open, a failover) needs a scheduled or failover floor; its utilisation target alone can't protect p99.

**Edge cases and exceptions:**

- **A knee that is really throttling.** A pod with a CPU limit can be throttled by the CFS quota at a modest average, giving a false knee. Check the throttled-periods metric before trusting a curve.
- **Hyper-threaded hosts.** On SMT cores, the second half of reported CPU delivers much less work than the first. Measure on the VM family you run; never extrapolate from 40% to 80%.
- **The HPA's dead band.** By default the HPA ignores deviations within 10% of target, so an 80% target adds pods only near 88%. Allow for it against the knee.

#### Follow-up question and quick answer

> **Follow-up:** A team's curve shows no knee before 90% CPU. Do you let it run at 85%?
>
> **Quick answer:** Check what else saturates first: memory bandwidth, network, connections or a downstream. CPU may not be the bottleneck. If nothing else saturates and failover headroom is covered elsewhere, yes; otherwise, the target must also leave room for the failover load.

> 🔗 **Go deeper:** [Q65. Fraud workers at 92 percent utilisation and a 2-second queue](#perf-m02/h-q65-fraud-workers-at-92-percent-utilisation-and-a-2-second-queue) · [VPA: right-sizing the requests](#k8s-autoscaling/h-vpa-right-sizing-the-requests) · [Q208. Rightsizing savings that tripled peak incidents](#perf-m04/h-q208-rightsizing-savings-that-tripled-peak-incidents)

### Q129. Autoscaler quietly absorbs a search regression

> **Scenario.** A marketplace's search service autoscaled from 30 to 410 pods over nine days, and nobody noticed until the monthly bill arrived. A release had doubled CPU per query, and the HPA quietly absorbed it while p99 stayed flat. How do you make autoscaling surface efficiency regressions instead of hiding them, and which unit metric and release gate would have caught this on day one?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a release doubled the computing cost of every search, and the system quietly added servers to keep searches fast. Nobody noticed for nine days, until the bill arrived.

**The everyday analogy:** a car develops a fuel leak, and the driver tops up at every station without thinking. Every trip still arrives on time, so nothing looks wrong until the fuel-card statement lands; only litres per hundred kilometres would have shown it. Where the analogy breaks: a leak loses fuel steadily, but the fleet's cost compounded, because more pods diluted each pod's cache.

#### Architectural answer

**1. Root cause / core challenge**

The autoscaler did its job: it kept p99 flat. The monitoring had the gap. Latency and error SLOs are **effectiveness** signals. Nobody watched an **efficiency** signal, so a regression that the HPA could pay for became invisible.

Look closely at the numbers. Doubling CPU per query explains **2 times** the pods. The fleet grew by about **13.7 times** (30 to 410). Unless traffic grew six-fold in nine days, a second effect is compounding. Common candidates:

- **Per-pod caches get diluted.** Each pod's in-memory cache sees a smaller share of queries as pods multiply, so its hit ratio falls, CPU per query rises again, and the HPA adds more pods. That is a feedback loop.
- **The regression grows with data,** for example a query path that now scans more as the index grows.

So the fix must catch the first effect on day one, and the investigation must find the second.

**2. Production architectural fix**

1. **Pick unit metrics that measure work, not load.**
   - **CPU core-seconds per 1,000 queries**, by release version. This is the primary one.
   - Pods per 1,000 RPS (the autoscaler's response to that efficiency).
   - Cost per 1,000 searches, reviewed weekly. AKS cost analysis data typically lands 8 to 24 hours later, so it suits reviews, not gates.
2. **Gate the release on efficiency.** In the canary stage, compare the canary with the baseline at the same traffic mix. Fail the release if CPU per query or memory per query rises more than 10% (illustrative), unless the change is approved and the cost is accepted.

   Azure Load Testing can fail a run on client metrics from a pipeline, for example `p99(response_time_ms)`. Learn says server-side metric criteria can't be set from pipelines, so compute CPU per query in a pipeline step from your monitoring data:

```kusto
// shape only - check table, metric and dimension names
let win = 30m;
let cpu = AppMetrics
  | where TimeGenerated > ago(win) and Name == "process.cpu.time"
  | summarize cpuSec = sum(Sum) by ver = tostring(Properties["service.version"]);
let qps = AppRequests
  | where TimeGenerated > ago(win) and Name == "GET /search"
  | summarize q = count() by ver = AppVersion;
cpu | join kind=inner qps on ver
| project ver, cpuSecPer1k = 1000.0 * cpuSec / q
```

3. **Make the autoscaler report its own anomalies.**
   - Alert when pods per 1,000 RPS rise more than 20% above the seven-day baseline at the same hour.
   - Treat `maxReplicas` as a tripwire, not only a cap. Alert when replicas pass 50% of it, and set it near two times normal peak, so a runaway hits a human before a bill.
   - Alert on daily cost anomalies for the cluster's resource group.
4. **Show the efficiency next to the SLO.** Put CPU per query and pods per 1,000 RPS on the service's SLO dashboard, so a flat p99 with a rising cost line is visible at a glance.
5. **Close the loop with ownership.** The team that shipped the change gets the alert. Its error budget policy treats a 2 times efficiency regression like a reliability incident: fix or accept, with a named owner, within a set time.

**What would have caught it on day one:** the canary gate. Doubled CPU per query fails the 10% threshold within the first 30 minutes of canary traffic, before the release reaches all pods.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Efficiency gate in canary | Catches regressions in minutes | Noise; needs a stable baseline and traffic mix |
| Pods per RPS alert | Catches what the gate missed, such as data growth | Needs seasonal baselines |
| Tight `maxReplicas` | Hard stop on runaway spend | A real surge can hit the cap; it needs a fast override |

**Where this stops working:** when a release legitimately adds work (a richer ranking model), the gate will always fire. Then the decision is a product trade-off: approve the higher cost per query explicitly and reset the baseline.

**Edge cases and exceptions:**

- **A mix that shifts without a release.** A sale weekend brings more filtered, long-tail queries, and CPU per query rises with no code change. Break the metric down by query class, or the alert blames the last team to ship.
- **A canary with a cold cache.** A fresh canary pod looks expensive until its in-memory cache fills. Compare after warm-up, or against a baseline pod restarted at the same time.
- **Cost alerts during real growth.** Absolute cost alerts fire every peak season. Alert on cost per 1,000 searches, which moves only when efficiency does.

#### Follow-up question and quick answer

> **Follow-up:** Product says the release improved relevance and is worth the CPU. How do you decide?
>
> **Quick answer:** Price both sides. Compare the extra cost per 1,000 searches with the conversion lift per 1,000 searches from the A/B test. If the lift pays for the cost, approve it and record the new baseline; if not, ship the relevance change behind a cheaper implementation.

> 🔗 **Go deeper:** [Q170. Noisy pipeline gates miss a real regression](#perf-m04/h-q170-noisy-pipeline-gates-miss-a-real-regression) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts)

### Q130. Three regions cannot absorb losing one

> **Scenario.** A social platform runs active-active in three regions, each autoscaled to a 65% CPU target. When one region failed, the other two needed 50% more capacity at once; autoscaling took six minutes, and both browned out with 9% errors. The CFO asks why the platform should carry a third more idle capacity. How do you set failover headroom, which features do you shed instead of scaling, and how do you present the cost of N+1 against the cost of an outage?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** three regions each ran fairly busy to save money. When one failed, the other two got half as much work again, ran out of room before they could grow, and showed users errors. Spare room costs money every day; lacking it costs users on the worst day.

**The everyday analogy:** a cricket ground has three gates, each at 65% of turnstile capacity. One jams, stewards send its fans to the other two, and queues spill onto the road; closing the programme stall (shedding) helps faster than new turnstiles. Where the analogy breaks: diverted fans walk over in minutes, but failed-over users arrive almost at once, with retries on top.

#### Architectural answer

**1. Root cause / core challenge**

The autoscaling target was set for a normal day, not for the day a region is lost. With three regions, losing one moves each survivor's load to 1.5 times. At a 65% target, that is **97.5% CPU** for six minutes until capacity arrives: past every knee, hence 9% errors.

The general rule for surviving the loss of one region out of N:

- Target utilisation ≤ safe ceiling × (N − 1) ÷ N.
- With a measured safe ceiling of 75% and N = 3, the target is **50%**.
- Moving from 65% to 50% needs 65 ÷ 50 = **1.3 times** the capacity. That is the CFO's "third more".

But full N+1 headroom is only one way to pay. Two other levers cut the bill:

- **Shed load during failover.** If the survivors drop a share s of the load, the condition becomes target ≤ ceiling ÷ (1.5 × (1 − s)). With an 80% emergency ceiling and 20% shed, the target can be 0.8 ÷ 1.2 = **67%**. The current 65% would survive, if shedding works instantly.
- **Make capacity arrive faster** than six minutes.

**2. Production architectural fix**

1. **Measure two ceilings per critical service:** the SLO knee (normal) and the "degraded but serving" limit (emergency, for 30 minutes).
2. **Define shed tiers and wire them to the failover signal.** When the edge reports a region lost, survivors switch on degraded mode automatically:

| Shed tier | Examples | Load saved (illustrative) |
|---|---|---|
| First | Analytics beacons batched, prefetch and autoplay previews off | 8% |
| Second | Recommendations served from cache only, "people you may know" off | 7% |
| Third | Lower image and video quality, delayed non-urgent notifications | 5% |
| Never | Posting, messaging, login, timelines, safety and moderation | 0% |

   These switches must be tested each quarter; an untested kill switch is not capacity.
3. **Shorten the six minutes.** Keep placeholder pods and a small warm node buffer in each region for the first minutes. Keep failover node pools that start deallocated nodes before creating new ones.
4. **Reserve the part you can't shed.** In a real regional outage, other tenants fail over too. Put the post-shed failover delta for tier-zero services on capacity reservations, at least for peak hours.
5. **Choose the mix.** For example: target 58%, shedding of 15%, and reservations for the core services. Check it against both ceilings, then prove it.
6. **Prove it with a drill.** Each quarter, evacuate one region at a busy time by shifting edge traffic, and measure errors, p99 and time to steady state.

```mermaid
flowchart LR
    fail["Region A lost"] --> edge["Azure Front Door<br/>moves A's users"]
    edge --> b["Region B<br/>load x1.5"]
    edge --> c["Region C<br/>load x1.5"]
    b --> shed["Shed tiers on<br/>about 20% less load"]
    c --> shed
    shed --> warm["Warm buffer covers<br/>first minutes"]
    warm --> scale["Autoscale adds<br/>capacity"]
```

**Presenting N+1 to the CFO.** Frame headroom as an insurance premium:

- **Premium:** headroom compute per year. For example, 30% more compute when compute is 40% of the platform bill is 12% of the bill. The mixed plan in step 5 costs well under half that before reservations (illustrative).
- **Expected loss without it:** likelihood of losing a region per year × typical duration × (revenue and engagement lost per minute at 9% errors + recovery and reputational cost).
- **The choice:** show three options side by side (full N+1, the mixed plan, status quo), each with its yearly cost, its expected error rate in a regional loss, and its drill result.

**Who decides:** the CFO and CTO set the risk appetite (for example, "under 1% errors for under 5 minutes after a regional loss"); the architecture forum picks the cheapest plan that meets it; the quarterly drill is the evidence.

**3. Key trade-offs**

| Option | Annual cost | Failover outcome |
|---|---|---|
| Full N+1 at 50% target | Highest | No visible degradation |
| Mixed: 58%, shedding, reservations | Medium | Degraded features, core journeys healthy |
| Status quo at 65% | Lowest | 9% errors for six minutes |

**Where this stops working:** if shedding can't reach its share (for example, most load is posting and messaging, which you never shed), the only answers are more headroom or more regions. With five regions, each survivor takes only 1.25 times the load.

**Edge cases and exceptions:**

- **A region that is sick, not dead.** A region with slow databases can pass shallow probes, so the edge keeps sending users. Probe a real journey with a latency threshold, and give the incident commander a manual evacuate switch.
- **Compute survives, data doesn't.** Headroom in B and C won't help if the lost region held a key database's write primary. Drill to "posting works", not "pods are up".
- **Everyone fails over at once.** Other tenants chase the same surviving regions, so unreserved headroom may not be there. That is why the core sits on reservations.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add a fourth region instead of headroom?
>
> **Quick answer:** It can be cheaper: with four regions, the target can be 75% × 3 ÷ 4, about 56%. But each region adds fixed costs, a deployment ring and replication. Model both.

> 🔗 **Go deeper:** [Q99. Two regions at 65 percent cannot absorb each other](#perf-m02/h-q99-two-regions-at-65-percent-cannot-absorb-each-other) · [Q181. Region evacuation capacity that was never funded](#perf-m04/h-q181-region-evacuation-capacity-that-was-never-funded) · [Load shedding and degradation](#sd-resilience/h-load-shedding-and-degradation)

> **Mini-challenge:** A social network's comment-write service autoscales on CPU from 20 to 240 pods, each with a connection pool of 8. Load tests put the comments database's knee at 96 concurrent transactions of 4 ms each. A cup final pushes comment writes from 4,000 to 32,000 a second, and the team's plan is "the HPA will cope". Predict how many writes a second the database can serve, what happens to the rest, and what you would change before the next final.

<details><summary>Answer</summary>

By Little's law the knee serves 96 ÷ 0.004 s = **24,000 writes a second**, whatever the HPA does. Demand is 32,000, so 8,000 a second must wait somewhere. At 240 pods × 8, the pods can hold 1,920 connections, 20 times the knee. As in [Q127](#perf-m03/h-q127-salary-day-pods-outscale-the-ledger-database), extra pods add lock waits, not work: with 1,920 in flight at 24,000 a second, each write spends 1,920 ÷ 24,000 = **80 ms** in the system, 20 times its service time, and throughput often falls as locks pile up.

Let the bottleneck set the ceiling, as in [Q122](#perf-m03/h-q122-scaling-checkout-out-only-hammers-the-gateway): at 2 connections a pod, 96 ÷ 2 = **48 pods** is the useful maximum. Put the overflow on a queue, show each comment to its author at once, and drain just under the knee. The backlog grows during the surge and clears after it. Scale the drain workers on estimated drain time, not raw lag ([Q126](#perf-m03/h-q126-every-scale-step-pauses-fan-out-for-a-rebalance)).

</details>

## Network latency, egress and hybrid or multi-cloud paths (Q131–Q139)

### Q131. Four firewall hops eat a fraud latency budget

> **Scenario.** A card issuer's authorisation path calls a fraud scorer, a limits service and a tokenisation service in three separate spokes, and each call crosses the hub firewall twice, adding about 6 ms of p99 per traversal against a 50 ms budget. Security will not drop inspection between zones of different trust. Which flows would you redesign, co-locate or route differently, and how do you keep the security control while recovering the budget?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** Every card payment must be approved in a blink, and this one spends most of its blink at security checkpoints between the bank's own systems. Slow approvals turn into declines at the till, and each one is a lost sale for the issuer.

**The everyday analogy:** Picture a short drive with a toll plaza at every district line, when only the state border needs a check. Each plaza adds a queue, and at rush hour the queues are the journey. Keep the border plaza, remove the rest, and you get home on time. Where the analogy breaks: toll plazas only collect money, so the NSGs and mTLS that replace a firewall hop must be shown to do the checking.

#### Architectural answer

**1. Root cause / core challenge**

Do the sum first. Three sequential calls × two traversals × about 6 ms = **36 ms of p99 on the firewall alone**, out of 50 ms. That leaves 14 ms for the authorisation logic, the three services and the scheme leg. Summing p99s overstates the true p99 a little, but sequential calls make the tail compound, so it is the right planning number.

The hidden problem is that the topology was drawn by **team**, not by **trust zone**. Three spokes means three firewall crossings, but there may be only one real trust boundary on this path. Fraud scoring and limits handle the same data class as the authorisation service. Tokenisation is different: it holds PANs and sits in the cardholder data environment. Security's rule ("inspect between zones of different trust") is satisfied by inspecting **one** crossing, not three.

Two second-order effects make the 6 ms worse than it needs to be:

- **New connections.** If clients open a fresh TCP and TLS connection per call, the handshake packets cross the firewall too. A cold connection costs several traversals, not two.
- **Scale lag.** Azure Firewall scales out when average throughput or CPU reaches 60%, and scale-out takes five to seven minutes (Learn, Azure Firewall performance). The p99 spikes during that window.

**How to prove it:** compare the firewall's **Latency Probe** metric (Learn puts typical average firewall latency at 1 to 10 ms, and says the metric measures inside the firewall, not the end-to-end path) with client spans for each call. Split spans by "new connection" versus "reused". Check **Observed Capacity** against traffic peaks.

**2. Production architectural fix**

1. **Reuse connections now.** Pool HTTP/2 connections from the authorisation service to each dependency, with keep-alive. This removes handshake traversals at no security cost.
2. **Parallelise.** Fraud and limits don't depend on each other. Run them concurrently after tokenisation returns the token. The critical path drops from three calls to two.
3. **Re-draw spokes by trust zone.** Move fraud scoring and limits into the authorisation spoke, or one "authorisation zone" spoke. Inside it, segment with NSGs and application security groups, plus mTLS with workload identity, so each service still accepts only named callers. No firewall hop is needed, because no trust boundary is crossed.
4. **Keep the firewall where trust changes.** The tokenisation call still crosses the hub firewall, with full inspection. That is one call, two traversals, about 12 ms at p99.
5. **Remove scale lag.** Set firewall prescaling (`minCapacity`) to cover the normal peak, so scale events don't land on the authorisation path. Prescaling adds a capacity-unit-hour meter, so size it from the Observed Capacity history.
6. **Guardrail.** Add an Azure Policy or pipeline check: a new spoke on the authorisation path needs a trust-zone classification. A latency budget table per hop goes into the design review.

The result (illustrative): about 12 ms of firewall time instead of 36 ms, and the remaining hop sits on the only boundary that matters.

```mermaid
flowchart LR
  subgraph az["Authorisation zone spoke"]
    A["Authorisation service"]
    F["Fraud scorer"]
    L["Limits service"]
  end
  FW["Azure Firewall"]
  subgraph cde["Cardholder data spoke"]
    T["Tokenisation service"]
  end
  A -->|"mTLS, NSG only"| F
  A -->|"mTLS, NSG only"| L
  A -->|"inspected crossing"| FW
  FW --> T
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Co-locate same-trust services | Removes 24 ms of p99 | Shared spoke; segmentation moves to NSGs and mTLS, which security must accept as equivalent |
| Parallel calls | One fewer serial hop | Fraud may run on a request that limits would reject; a little wasted compute |
| Prescaling | Flat p99 during peaks | Capacity units billed while idle |

**Where this stops working:** if fraud scoring is reclassified as a separate trust zone (for example, it starts receiving PAN or third-party data), its hop must be inspected again. Then the next lever is to inspect asynchronously (score on a copy of the request) or to move the decision onto the authorisation side with a locally cached model.

**Edge cases and exceptions:**

- **Asymmetric routes after the move.** If an old user-defined route still sends one direction of the traffic through the firewall, the stateful firewall sees half a conversation and drops it. Check effective routes on both sides before cutover.
- **Pooled connections versus idle timeouts.** A pooled connection left idle longer than the firewall's TCP idle timeout is dropped silently, and the next authorisation hangs. Send keep-alives more often than that timeout (check the current value in the docs).
- **One HTTP/2 connection is one queue.** If the pool collapses to a single multiplexed connection, one lost packet stalls every call on it. Keep a small pool per dependency.

#### Follow-up question and quick answer

> **Follow-up:** Security says NSGs aren't "inspection". How do you get them to accept the co-located design?
>
> **Quick answer:** Agree the control objective, not the device: authenticated, least-privilege, encrypted, logged, with anomalies detected. Show mTLS identity checks, default-deny NSG rules, VNet flow logs into the SIEM and a purple-team test proving lateral movement is blocked. The firewall stays on every cross-trust path.

> 🔗 **Go deeper:** [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [Q144. Peering route bypasses the hub firewall](#sa-m03/h-q144-peering-route-bypasses-the-hub-firewall)

### Q132. Fourteen hops zigzag across availability zones

> **Scenario.** A retailer's checkout makes 14 sequential service calls on an AKS cluster spread across three availability zones. Each hop lands on a pod in a random zone, and tracing shows cross-zone hops adding 20 to 35 ms to every checkout at p99. Would you use zone-aware routing, zonal stamps or fewer hops, and how do you keep zone resilience when one zone ends up holding most of a service's healthy pods?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** A shopper presses Pay, and the request bounces between three buildings about nine times before it finishes. Each trip adds a sliver of delay, and together they make checkout feel sticky just when people decide whether to buy.

**The everyday analogy:** Think of a hospital with three wings, where a patient's fourteen tests each go to whichever wing's lab is free, so the porter crosses the courtyard about nine times. Fewer tests, and the lab in the patient's own wing, both shorten the stay. Where the analogy breaks: a crossing takes milliseconds, not minutes, so it only hurts because the trips are sequential and repeat on every checkout.

#### Architectural answer

**1. Root cause / core challenge**

With three zones and random endpoint choice, each hop has a two-in-three chance of leaving the caller's zone. Over 14 sequential hops that is about **9 cross-zone hops per checkout**. Learn says Microsoft aims for inter-zone round trips under about 2 ms, and warns that what you observe depends on protocol and hops. At p99, with TLS, kube-proxy and a loaded node, 2 to 4 ms per crossing is normal. Nine crossings × 2.2 to 3.8 ms gives the observed **20 to 35 ms**.

Money is not the driver: Azure doesn't charge for data transfer between zones in the same region. Latency is.

But zone routing treats the symptom. The real cost is **14 sequential hops**. Each hop adds its own serialisation, queueing and tail. Fourteen calls at a 1% tail each means about 13% of checkouts hit at least one slow hop (1 − 0.99^14).

**How to prove it:** add the `cloud.availability_zone` attribute (from node labels via the downward API) to every span. Then compare the duration of same-zone and cross-zone hops for the same caller and callee pair.

**2. Production architectural fix**

1. **Cut hops first.** Map the 14 calls on the trace waterfall. Typically:
   - some are independent reads (stock, price, promotions, delivery slots) that can run in parallel;
   - some are tiny services that always run together and can be merged into one in-process module;
   - some are reference data that can be cached in the caller.

   Getting from 14 serial hops to about 5 on the critical path is common (illustrative) and pays twice: fewer zone crossings and less tail amplification.
2. **Prefer same-zone endpoints.** Set `spec.trafficDistribution: PreferSameZone` on the Services on the checkout path. (Kubernetes 1.37 lists `PreferSameZone` and `PreferSameNode`; `PreferClose` is the deprecated alias. Check that your AKS data plane honours it.)
3. **Make each zone able to carry its own traffic.** The Kubernetes docs are blunt: with `PreferSameZone`, if a zone has endpoints, they get **all** that zone's traffic, and you are responsible for avoiding overload. So:
   - spread pods evenly with topology spread constraints (`maxSkew: 1` on `topology.kubernetes.io/zone`);
   - for the busiest services, run **one Deployment per zone**, each with its own HPA, so each zone scales with its own load. That is a zonal stamp inside one cluster.
4. **Plan for the skew case.** If one zone holds most healthy pods (zone B has one pod left, while zones A and C have ten each), the docs warn that endpoints may be overloaded. Zone B's callers would all hit one pod. Two options:
   - use **Topology Aware Routing** (`service.kubernetes.io/topology-mode: Auto`) instead for that service. Its controller allocates endpoints in proportion to each zone's allocatable CPU and falls back to cluster-wide routing when allocation would overload a zone;
   - or alert when any zone's ready-pod share for a checkout service drops below about 25% (illustrative), and drain that zone at the ingress so its callers move with it.
5. **Zone-align the entry point.** Use a zone-redundant ingress, so a request entering zone A stays in A for its whole path.

```yaml
# shape only - check the current docs
apiVersion: v1
kind: Service
metadata: { name: pricing }
spec:
  selector: { app: pricing }
  ports: [{ port: 80, targetPort: 8080 }]
  trafficDistribution: PreferSameZone
---
# in the pricing Deployment's pod spec
topologySpreadConstraints:
- maxSkew: 1
  topologyKey: topology.kubernetes.io/zone
  whenUnsatisfiable: DoNotSchedule
  labelSelector: { matchLabels: { app: pricing } }
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Fewer hops | Cuts zone crossings and tail compounding | Code change; merged services lose separate deploys |
| `PreferSameZone` | Removes most crossings; cheap | You own per-zone capacity; overload risk on skew |
| Topology Aware Routing | Proportional and self-protecting | Falls back silently, so latency returns when you most need it |
| Zonal stamps | Clean isolation per zone | Each zone needs N+1 capacity; three HPAs to tune |

**Where this stops working:** if a zone fails, its traffic must move to the other two, and they now need 50% more capacity each. Zone affinity does not create that headroom. If you can't fund it, prefer cluster-wide routing for that service and accept the latency.

**Edge cases and exceptions:**

- **Small services get no local endpoint.** With two replicas and `PreferSameZone`, one zone has no endpoint, and its callers cross zones anyway. Topology Aware Routing assigns no hints at all when a service has fewer endpoints than zones. Run at least one replica per zone.
- **Zone numbers are per subscription.** Azure maps logical zone 1 to a physical zone separately for each subscription. If the ingress and the cluster sit in different subscriptions, "zone 1" to "zone 1" can still cross zones. Check the mapping before you trust the labels.
- **Rollouts reshape zones.** A rolling update can briefly leave a zone with no ready pods, so p99 jumps on every deploy. With per-zone Deployments, roll one zone at a time.

#### Follow-up question and quick answer

> **Follow-up:** Why not pin the whole cluster to one zone and avoid crossings entirely?
>
> **Quick answer:** A single-zone checkout loses the zone failure protection the business is paying for. Keep three zones, make each request stay in its entry zone, and keep 50% headroom per zone (or shed features) for the day one zone goes.

> 🔗 **Go deeper:** [Services: a stable name in front of moving pods](#k8s-networking/h-services-a-stable-name-in-front-of-moving-pods) · [Q195. Cross-zone hops double chat delivery p99](#perf-m04/h-q195-cross-zone-hops-double-chat-delivery-p99)

### Q133. Origin egress to a third-party CDN hits 38 percent

> **Scenario.** A short-video platform serves 9 PB a month from Azure origins to a third-party CDN, and origin egress is now 38% of its cloud bill. Engineering proposes moving hot content into the CDN's own storage, finance wants a cheaper egress routing option, and the product team fears slower start-up for long-tail videos. How do you model egress cost against p95 start-up time, and which change would you make first?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** A video app pays a fee each time its delivery partner fetches a video from the cloud, and those fees are now over a third of the bill. Most fetches are repeats: the same clip pulled again by different delivery sites.

**The everyday analogy:** At a wedding buffet, imagine every table sending its own waiter to the kitchen across town whenever a dish runs out. Put one well-stocked side table by the door, and only that table goes to the kitchen. Where the analogy breaks: food gets eaten but bytes don't, so the side table (the shield) keeps its copy for every later miss.

#### Architectural answer

**1. Root cause / core challenge**

Each proposal attacks a different term of one equation:

**origin egress cost = (bytes the CDN fetches from origin) × (price per GB on that path)**

- Engineering's plan changes **where** bytes come from.
- Finance's plan changes the **price per GB**.
- Neither asks the first question: **why does the CDN fetch 9 PB?**

The trap in engineering's plan is the word "hot". Hot clips already sit in the CDN cache, so they cause very little origin egress. The 9 PB is mostly **misses**: long-tail clips, plus the same object fetched again by many edge locations that each missed on their own. Moving hot content saves little. The long tail and duplicate fills are where the bytes are.

So the model needs two measures from CDN logs:

- **Fill amplification:** origin bytes ÷ unique origin bytes per day. A ratio of 2.5 (illustrative) means each object is fetched 2.5 times from Azure.
- **Miss cost to start-up:** p95 time to first frame for requests whose first segment was a miss, versus a hit.

**How to prove it:** join CDN access logs (cache status, edge location, bytes) with player start-up telemetry by session. Plot origin GB and p95 start-up against title popularity decile.

**Worked example:** with a fill amplification of 2.5 (illustrative), the 9 PB holds only 3.6 PB of unique content. A shield with request collapsing at an amplification of 1.1 (illustrative) needs 3.6 × 1.1, about 4 PB: about 56% less egress. At 38% of the bill, that is roughly a fifth of total cloud spend (38% × 56% ≈ 21%).

**2. Production architectural fix**

1. **First change: collapse duplicate fills.** Turn on the CDN's tiered caching or origin shield, in one shield location near the Azure origin region, and enable request collapsing. Every edge miss then goes to the shield, and only the shield's miss reaches Azure. This cuts egress by up to the fill amplification factor. It also **helps** long-tail start-up, because a shield hit is closer and faster than an Azure origin fetch. That's why it goes first: it is the only lever that improves cost and p95 together.
2. **Then the price per GB.** Learn's routing preference lets traffic leave the Microsoft network near the region ("Internet" routing, hot-potato) at a different egress price. For Blob Storage, primary endpoints always use the Microsoft network; routing preference applies to the secondary "internet" endpoint. Some CDN vendors also run discounted-egress arrangements with Azure. Check eligibility, regions and prices with both parties. Model the latency cost: fills now cross the public internet, so watch long-tail p95 on the canary.
3. **Then placement, by title, not by "hot".** For each title, compare:
   - monthly origin bytes × egress price; against
   - size × CDN storage price, plus the one-off copy egress.

   Titles that keep missing at the shield (mid-tail with steady views) are worth placing in CDN storage. Truly cold clips aren't: they're cheaper to fetch once a quarter.
4. **Make start-up robust to misses.** Keep the first segment of every clip small and cacheable, and prefetch segment 2 on play. Then a long-tail miss costs one small fetch, not a large one.
5. **Govern.** Publish **cost per thousand play-starts** and **p95 start-up** per popularity decile in the monthly FinOps review. The CTO and CFO jointly own the target; the media platform team owns the levers.

**3. Key trade-offs**

| Lever | Egress effect | Start-up effect | Risk |
|---|---|---|---|
| Shield and collapsing | Down by the fill-amplification factor | Better for the long tail | Shield location becomes a dependency |
| Internet routing preference | Lower price per GB | Possible variance on fills | Public-internet path, vendor terms change |
| CDN storage for mid-tail | Removes those bytes | Better | Second copy, lock-in, migration egress |

**Where this stops working:** if fill amplification is already near 1, shielding saves little. Then the decision is purely price and placement, and moving the whole catalogue to one provider's storage becomes a strategic lock-in decision for the board, not a tuning step.

**Edge cases and exceptions:**

- **Tokens in the cache key.** Per-viewer tokens in signed URLs make every request a unique cache key, so the shield always misses. Validate the token at the edge and leave it out of the key.
- **Purge storms.** A catalogue-wide purge, or a re-encode that changes every segment URL, empties every cache at once, and egress spikes for days. Version URLs per title and re-warm the top deciles gradually.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for one number: what does 100 ms of long-tail start-up cost?
>
> **Quick answer:** Run a holdback: serve 5% of long-tail sessions with an added 100 ms and measure abandon rate and watch time. Convert lost watch time to ad revenue. That gives a money value per millisecond to set against each GB saved.

> 🔗 **Go deeper:** [The data-transfer map: which arrows have meters](#az-cost/h-the-data-transfer-map-which-arrows-have-meters) · [Deep dive 7 · CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door)

### Q134. Card APIs call another cloud on the hot path

> **Scenario.** A bank's card-transaction APIs run on Azure, but after an acquisition its customer risk-profile service runs on another cloud. Every authorisation calls it synchronously over an internet VPN, adding 35 ms at p50 and 210 ms at p99, and the regulator expects the bank to explain its dependency on two providers. Do you build a private cross-cloud interconnect, replicate risk profiles into Azure or move the service, and what enterprise rule would you set for cross-cloud calls on a hot path?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** Every time a customer taps a card, the bank first asks a system in another company's cloud a question. Usually it's quick, sometimes very slow, and if either cloud or the link between them has a bad day, card payments stall.

**The everyday analogy:** A ration-shop clerk phones the district office to check each family's entitlement before handing over rice. When the line crackles the queue waits; when it's down, nobody gets rice. A printed list refreshed every half hour lets the clerk phone only for new families. Where the analogy breaks: entitlements rarely change within the hour, but a fraud block placed seconds ago can't wait for the next printout.

#### Architectural answer

**1. Root cause / core challenge**

There are two problems, and only one is latency.

- **Latency.** A p50 of 35 ms against a p99 of 210 ms is a 6x tail. That shape is typical of an internet VPN: variable routing, loss and retransmits, and a VPN gateway in the path. A private link fixes the **tail**, but not the distance. If the two clouds' regions are far apart, the p50 stays.
- **Availability and regulation.** A synchronous call means card authorisation depends on both providers and the link between them being up at the same moment. Availabilities multiply: 99.95% × 99.95% × 99.9% (illustrative) is about 99.8%, worse than either cloud alone. Under the EU's Digital Operational Resilience Act (DORA, applicable since 17 January 2025), the bank must manage ICT third-party risk, keep a register of its ICT arrangements and have exit plans. "Every authorisation needs two clouds" is a hard story to tell a supervisor.

**How to prove it:** trace the risk-profile span, splitting VPN time from service time, and count authorisations whose p99 breach is caused by that one span.

**2. Production architectural fix**

1. **Replicate first (weeks).** Risk profiles change far less often than they are read. Stream profile changes from the other cloud (outbox plus events) into a read model in Azure, in the authorisation region. The authorisation reads locally, in about 1 to 3 ms (illustrative). Set rules for:
   - a **staleness budget** (for example, profile changes visible within 30 s, illustrative);
   - a **fallback** if the feed lags beyond budget (use the last profile plus a conservative rule, or route to step-up checks).

   Now the other cloud is off the synchronous path. An outage there delays profile updates; it doesn't stop card payments.
2. **Private connectivity for what remains (weeks to months).** Replication traffic and any non-hot-path calls should not ride an internet VPN. Azure Multicloud Interconnect reached GA with one major provider in November 2026, per Azure Updates; otherwise use ExpressRoute plus the other cloud's dedicated connection at a shared colocation. Check current provider support and regions.
3. **Decide the end state (quarters).** Moving the service into Azure removes the second provider from this journey. Do it if the acquired team's roadmap allows. If the bank wants deliberate multi-cloud, keep the split but document it as a designed resilience choice, not an accident.
4. **The enterprise rule.** Publish it as a standard, owned by the architecture board with the operational-resilience function:
   - **No synchronous cross-cloud call on a hot path.** A hot path is any customer-facing flow with a p99 budget under 300 ms (illustrative threshold).
   - Hot-path data owned in another cloud must be **replicated** to the caller's cloud, with a declared staleness budget and fallback.
   - Any exception needs private connectivity, a timeout below the caller's budget, a tested fallback, and an entry in the ICT register.
   - Success measures: the number of hot-path cross-cloud calls (target zero), authorisation p99, and exceptions open.

**3. Key trade-offs**

| Option | Latency | Resilience | Cost and effort |
|---|---|---|---|
| Private interconnect only | Fixes tail, not p50 | Still two providers in series | Port and circuit costs; fast to do |
| Replicate into Azure | 1 to 3 ms local reads | Other cloud off the hot path | Feed to run; staleness rules to agree |
| Move the service | Best | One provider | Migration programme; acquired team's buy-in |

**Where this stops working:** replication fails for data that must be **strongly consistent** at decision time, such as a live fraud block placed seconds ago. For that narrow slice, push the change as a priority event, or keep a single owner in the same region as the caller.

**Edge cases and exceptions:**

- **Out-of-order events.** If a downgrade and a later upgrade arrive reversed, the read model keeps the stale one. Version each profile and apply only newer events.
- **Catch-up after a feed outage.** "Connected" is not "current" while hours of backlog replay. Trigger the fallback from measured lag, not from connection status.
- **Brand-new customers.** A profile created seconds before the first tap may not have arrived yet. Treat a miss as its own path: a fetch with a tight timeout or a step-up check, never an automatic approval.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks whether replication just copies the concentration risk into Azure.
>
> **Quick answer:** It reduces runtime dependency: an outage at either provider no longer stops authorisations. The data copy is listed in the register, with its owner, lineage and exit plan. Concentration on Azure for authorisation already exists; replication doesn't add a new provider dependency.

> 🔗 **Go deeper:** [Q200. Inter-cloud hop dominates product page tail](#perf-m04/h-q200-inter-cloud-hop-dominates-product-page-tail) · [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute)

### Q135. Eleven sequential mainframe calls per authorisation

> **Scenario.** A payments processor moved its authorisation front end to Azure, but each authorisation still makes 11 sequential calls to an on-premises mainframe transaction system over ExpressRoute, at about 2.5 ms of round trip each. The network alone takes 28 ms of a 60 ms budget, and peak p99 reaches 140 ms. How would you cut round trips without a mainframe rewrite, and what would you cache or co-locate on each side of the link?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** Each card payment makes eleven trips, one after another, between the cloud and the old mainframe. Each trip is quick, but together they use half the time allowed, and on busy evenings approvals get slow enough to fail.

**The everyday analogy:** Think of a post office counter at Diwali: the clerk walks to the back room for stamps, then the scales, then the rate book, eleven trips per parcel while the queue reaches the street. Keep the rate book on the counter (the cache) and hand the back room one slip listing everything (the compound transaction). Where the analogy breaks: the back room still does every step, but side by side, so the walking, not the work, was the cost.

#### Architectural answer

**1. Root cause / core challenge**

11 × 2.5 ms = 27.5 ms, so the scenario's 28 ms is pure distance. No network setting removes it. The migration kept the old **chatty** call pattern, which was harmless when the front end sat in the same data centre (round trips well under 1 ms).

The p99 of 140 ms has two more causes:

- **Tail compounding.** With 11 serial calls, the chance that at least one hits its own p99 is 1 − 0.99^11, about 10%. So each call's p99 shows up in about the p90 of the whole authorisation.
- **Held connections at peak.** Little's law: connections in use = authorisations per second × time each authorisation holds a connection. If each authorisation holds a mainframe connection for about 40 ms, then 2,000 authorisations a second (illustrative) need about 80 busy connections. A pool sized for the old in-DC timing queues at peak.

**How to prove it:** trace each of the 11 calls as a span. Tag each call as read-reference, read-customer or write. Graph pool wait time against throughput.

**2. Production architectural fix**

1. **Classify the 11 calls.** A typical split (illustrative):
   - 4 reads of reference data: BIN ranges, product rules, merchant category rules, currency tables;
   - 4 reads of customer data: card status, account, limits, open-to-buy;
   - 3 writes: hold, counters, log.
2. **Azure side: cache the reference data.** It changes rarely. Load it in memory in the front end, refreshed by a change feed from the mainframe (CDC or a nightly extract plus change events). That's 4 round trips gone, with a version check on every authorisation so a stale table is detected.
3. **Mainframe side: one compound transaction.** Ask the mainframe team for a thin wrapper program, not a rewrite. It takes one request, calls the existing customer-read and write programs locally in sequence, and returns one response. The loop moves to the data: 7 round trips become 1. This is usually days of mainframe work, because it reuses existing programs.
4. **Parallelise what's left.** If a read must stay separate (for example, a tokenisation lookup on the Azure side), run it alongside the compound call.
5. **Tune the link.** Enable ExpressRoute FastPath, so traffic bypasses the gateway on the data path. It needs an Ultra Performance, ErGw3AZ or ErGwScale gateway with at least 10 scale units. Keep long-lived, pre-warmed connections, and size the pool from Little's law with the new timing.
6. **Guardrail.** A latency budget per authorisation: at most 2 cross-link round trips, enforced by a trace-based test in the pipeline.

Result: about 1 to 2 round trips (2.5 to 5 ms) instead of 11, and p99 limited by mainframe service time, not the network.

```mermaid
sequenceDiagram
  participant FE as Authorisation front end
  participant C as Reference cache
  participant MF as Mainframe wrapper
  participant P as Existing programs
  FE->>C: BIN, product, MCC, currency rules
  C-->>FE: local, under 1 ms
  FE->>MF: one compound request over ExpressRoute
  MF->>P: read card, account, limits
  MF->>P: hold, counters, log
  P-->>MF: results
  MF-->>FE: one response, about 2.5 ms of network
```

**3. Key trade-offs**

| Change | Saves | Cost |
|---|---|---|
| Reference cache | 4 round trips | Freshness rules; must reject stale versions |
| Compound wrapper | 6 more round trips | Mainframe change and test cycle; one more program to own |
| FastPath | Gateway jitter | Gateway SKU requirements |

**Where this stops working:** if the mainframe itself is the peak bottleneck (CPU or lock contention), cutting round trips exposes that limit, and p99 stays high. Then the next step is offloading reads to a cloud read model, which brings staleness rules the regulator must accept.

**Edge cases and exceptions:**

- **Partial writes in the wrapper.** If the hold succeeds and the counter update fails, don't return half a result. Run the writes in one mainframe unit of work, and key the request by authorisation ID so a retry can't place a second hold.
- **Cold caches on new instances.** A front end that takes traffic before its reference tables load adds back four round trips on every scale-out. Gate the readiness probe on a loaded cache.
- **Programs written for screens.** Programs built for a terminal flow may keep state between calls. Check that each is callable as a subroutine before promising days of work.

#### Follow-up question and quick answer

> **Follow-up:** Why not move the front end back on-premises next to the mainframe?
>
> **Quick answer:** It fixes latency but undoes the cloud elasticity and resilience the migration paid for. The compound transaction gives the same round-trip count with the front end staying in Azure. Revisit placement only if the mainframe will stay for many years and the cloud adds nothing to authorisation.

> 🔗 **Go deeper:** [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times) · [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)

### Q136. Creator uploads crawl over a 220 ms path

> **Scenario.** A video platform's creators in South America upload 4 GB files to a single ingest region in Europe over paths with 220 ms round trips. Single-stream uploads average 40 minutes and 12% fail and restart from zero, while creators in Europe finish in six. Would you add regional ingest endpoints, switch to parallel chunked uploads, or both, and how do you get the media to the processing region without paying for the long path twice?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** Creators far from the upload site wait 40 minutes for what takes six minutes nearby, and one upload in eight fails and restarts from nothing. Frustrated creators post less, or post elsewhere, and their internet plan isn't the problem.

**The everyday analogy:** Imagine moving house with one van that must drive back for a signed receipt after every load. Across town, loads fly; across the country, you crawl, however big the van. Eight vans at once (parallel blocks) helps, and a local storage unit plus one lorry overnight (regional ingest) helps more. Where the analogy breaks: TCP's allowance grows as receipts flow back, but loss shrinks it, and long routes lose more.

#### Architectural answer

**1. Root cause / core challenge**

This is the bandwidth-delay product, not the creators' bandwidth.

- 4 GB in 40 minutes is about 1.7 MB/s, or about 13 Mbit/s.
- 4 GB in 6 minutes is about 11 MB/s, or about 90 Mbit/s.

A single TCP stream moves at most one window per round trip. With an effective window of about 380 KB, 380 KB ÷ 0.22 s ≈ 1.7 MB/s. Same window, a 35 ms European path: about 11 MB/s. The 6.7x ratio matches the RTT ratio. Packet loss makes it worse, because TCP throughput falls with RTT × √loss, and long intercontinental paths lose more.

The 12% failure rate compounds it. A 40-minute single PUT that fails at minute 30 has wasted 30 minutes, and restarts from zero.

**How to prove it:** client telemetry with RTT, throughput per stream and failure point. Then run a test upload with 8 parallel streams over the same path: if throughput rises about 8x, the window was the limit.

**2. Production architectural fix**

1. **Chunked, parallel, resumable uploads (do this first).** The client splits the file into blocks (for example, 8 MiB, giving about 500 blocks), uploads 8 blocks at a time with `Put Block`, and commits them with `Put Block List`. Learn's limits leave plenty of room: up to 50,000 blocks per blob, blocks of up to 4,000 MiB.
   - Throughput rises roughly with stream count, until the creator's uplink is full.
   - A failure costs one block, not the file. On reconnect, the client calls `Get Block List` for uncommitted blocks and continues. Uncommitted blocks are kept for a week.
2. **Regional ingest (do this too).** Add an ingest storage account in Brazil South. The upload service returns a short-lived, write-only user delegation SAS for the nearest ingest account. With an RTT of tens of milliseconds instead of 220 ms (illustrative), each stream is several times faster, and fewer streams fill the uplink.
3. **Move media once, server to server.** When the blob is committed, an Event Grid `BlobCreated` event triggers a copy job into the European processing account, using `Put Block From URL` or a blob copy. Learn notes that cross-region bandwidth for this is charged **once**, as egress on the source account. The bytes never pass through a VM, so you don't pay for a download and re-upload. That is how you avoid paying for the long path twice.
4. **Or process in-region.** If transcoding can run in Brazil South, transcode there and send only renditions, or serve them from there. Do this only if renditions are smaller than the mezzanine file, and if residency or catalogue design doesn't require one region.
5. **Guardrail.** Track upload p95 duration and failure rate per country. Alert when any market's per-stream throughput drops below a set floor.

```mermaid
flowchart LR
  C["Creator app"]
  API["Upload service"]
  subgraph sa["Brazil South"]
    IN["Storage Account"]
  end
  EG["Event Grid"]
  subgraph eu["West Europe"]
    PR["Storage Account"]
    TX["Transcode workers"]
  end
  C -->|"1. request SAS"| API
  C -->|"2. 8 parallel blocks"| IN
  IN -->|"3. BlobCreated"| EG
  EG -->|"4. copy job"| PR
  PR --> TX
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Parallel chunks only | 5 to 8x faster, resumable | Client work; uplink still crosses 220 ms per block |
| Regional ingest | Faster per stream, fewer failures | Extra account, a copy job and its monitoring |
| Both | Near-European experience | Cross-region transfer charged once per file |

**Where this stops working:** if creators' own uplinks are the limit (for example, 20 Mbit/s mobile connections), no server design fixes it. Then offer background, resumable upload with notifications, and accept the time.

**Edge cases and exceptions:**

- **Block IDs must match in length.** All block IDs in one blob must be Base64 strings of equal length, so encoding block 9 as "9" and block 10 as "10" fails at commit. Zero-pad the counter before encoding.
- **SAS expiry mid-upload.** A short-lived SAS can expire during a slow upload, and the remaining blocks get 403s. Let the client fetch a fresh SAS and resume, rather than stretching the SAS to hours.

#### Follow-up question and quick answer

> **Follow-up:** Why not just put Front Door in front of the European ingest and let the edge handle it?
>
> **Quick answer:** An edge can terminate TCP close to the creator, which helps the window problem, but very large request bodies through a global edge bring their own size, timeout and cost limits. Check them against 4 GB files before relying on it. Direct-to-storage chunked uploads with a regional account are simpler, resumable and cheaper.

> 🔗 **Go deeper:** [Deep dive 1 · Resumable, chunked uploads straight to Blob Storage](#sd-case-video/h-deep-dive-1-resumable-chunked-uploads-straight-to-blob-storage) · [Q159. Slow mobile uploads time out at the edge](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge)

### Q137. Inspection mandate doubles east-west processing cost

> **Scenario.** A retail group's security standard sends all east-west traffic through private endpoints and a central firewall. Checkout and inventory now exchange 400 TB a month through two inspection layers, paying per-GB processing charges on both, and the path adds 4 ms of p99 to every call. How do you weigh this against the threat it addresses, which flows deserve a different control, and how do you change a security standard without weakening it?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** Every conversation between the company's own shopping systems goes through two security checkpoints, each charging by the gigabyte. For two systems that talk constantly and trust each other, that means a big bill and a slower checkout.

**The everyday analogy:** At a cricket ground, fans are searched at the main gate. Now imagine every fan walking from the pavilion to the food court being marched out and searched again. That adds queues, not safety, because nobody new came in; tickets, stewards and CCTV handle the inside. Where the analogy breaks: a compromised workload looks exactly like a legitimate caller, so identity checks and logs must be watched, not just collected.

#### Architectural answer

**1. Root cause / core challenge**

The standard prescribes a **mechanism** (private endpoint plus central firewall) instead of a **control objective**. So it applies the same heavy path to every flow, whatever the risk.

The money has two meters, both per GB:

- **Private Link** bills each endpoint per hour, plus per GB **inbound and outbound** processed, in volume tiers (0 to 1 PB, 1 to 5 PB, over 5 PB).
- **Azure Firewall** bills per deployment hour plus per GB processed.

So 400,000 GB a month pays two or three per-GB meters, every month. The latency is 4 ms of p99 per call. If a checkout makes six inventory calls (illustrative), that's up to 24 ms of the checkout budget.

What threat does it address? East-west inspection exists to stop **lateral movement** and **data exfiltration** from a compromised workload, and to give detection a place to look. For checkout and inventory, two services owned by the same group, in the same trust zone, with known APIs, the residual risk the firewall reduces is small. The firewall's IDPS signatures mostly target attacks that mTLS and allow-listing already block.

**How to prove it:** pull the per-GB meters for this flow from Cost Management. Then pull the firewall's hits for checkout to inventory traffic (`AZFWNetworkRule`, `AZFWIdpsSignature`). If 12 months show zero IDPS hits on this flow, the control is buying latency, not detection.

**2. Production architectural fix**

1. **Rewrite the standard as outcomes.** Every east-west flow must be:
   - **authenticated** (workload identity, mTLS);
   - **authorised** (default-deny at layer 4, allow-listed callers);
   - **encrypted**;
   - **logged** (flow logs to the SIEM); and
   - **monitored** (anomaly detection within an agreed time).

   Then list **approved patterns** that meet them.
2. **Tier the flows.**
   - **Same trust zone, high volume** (checkout and inventory): co-locate in one VNet or cluster, use NSGs with application security groups or Virtual Network Manager security admin rules, mTLS, and VNet flow logs. No firewall and no Private Link processing.
   - **Cross trust zone** (to the payment environment, to partners, to the internet): central firewall with full inspection, unchanged.
   - **PaaS data stores:** keep private endpoints. That is about removing public exposure, not inspection.
3. **Prove the compensating control.** Before switching, run a purple-team exercise: a compromised checkout pod tries to reach other services and exfiltrate data. The new pattern must block and alert at least as well as the old one.
4. **Phase it.** Pilot on checkout and inventory, measure cost and p99, then open the pattern to other same-zone pairs through the security architecture board.
5. **Governance.** The CISO owns the control objectives. The security architecture board approves patterns and exceptions, each with a review date. The platform team ships the patterns as paved-road modules. Measures: inspection cost per order, east-west p99, and detection test pass rate.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Keep the mandate | One simple rule | Two or three per-GB meters on 400 TB; 4 ms per call |
| Tiered patterns | Most of the meter and latency gone on same-zone flows | More patterns to govern; security must trust identity-based controls |
| Inspect asynchronously (mirror or sample) | Detection kept, no inline latency | Detection, not prevention |

**Where this stops working:** if checkout or inventory handles cardholder data or regulated personal data, it's a different trust zone, and inline inspection may be a compliance requirement, not a choice. Then reduce the cost by co-locating the two services inside that zone instead.

**Edge cases and exceptions:**

- **NSGs can't see between pods.** In AKS, NSGs filter at the node's NIC and subnet, so pods on the same node talk without any NSG decision. Add Kubernetes network policies for pod-to-pod default-deny.
- **The saving moves, it doesn't vanish.** Flow logs for 400 TB of traffic have their own storage and analytics meters. Size them before you quote the saving.
- **TLS inspection ends, so say so.** If the firewall was decrypting this flow for IDPS, end-to-end mTLS stops that. Record it as an accepted trade, with detection moved to the workload and the SIEM.

#### Follow-up question and quick answer

> **Follow-up:** An auditor says, "You removed a firewall." What do you show them?
>
> **Quick answer:** The control objectives, mapped to the evidence for each: mTLS identity logs, default-deny rule sets, flow logs in the SIEM, and the purple-team report. Show that the firewall still guards every cross-trust path. A standard that names outcomes is stricter, not weaker, because every pattern must prove them.

> 🔗 **Go deeper:** [The processing meters architects forget](#az-cost/h-the-processing-meters-architects-forget) · [Q206. Mandated mesh sidecars break low-latency budgets](#perf-m04/h-q206-mandated-mesh-sidecars-break-low-latency-budgets)

### Q138. Silent cross-region reads after a missed fail-back

> **Scenario.** Three months after a regional failover drill, a catalogue API in West Europe is still reading from a database replica that was promoted in North Europe. Each page makes 40 database round trips at about 18 ms instead of 1 ms, and p95 has crept from 300 ms to 1.1 s without any alert firing. How do you detect silent cross-region dependencies, and which fail-back checks would have caught this one?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** After a practice emergency, a shop's website kept reading its product data from a faraway backup for three months. Nothing broke, so nobody noticed, but pages got nearly four times slower. Nobody owned switching back.

**The everyday analogy:** A school bus is diverted for roadworks. The roadworks finish, nobody tells the driver, and for three months every child arrives twenty minutes late. No parent complains, because the children still arrive. Where the analogy breaks: a driver might spot the reopened road, but the listener faithfully follows the primary wherever it is, so something else must ask whether that's where it should be.

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic explains the whole regression: 40 × (18 − 1) ms = **680 ms** added per page, on top of 300 ms. Extra queueing from longer-held connections takes it to 1.1 s.

It stayed silent because the platform did its job. With an Azure SQL failover group (the same pattern applies to other engines), the app connects to the **read-write listener**, a DNS CNAME that follows the current primary. After the drill, the listener pointed at North Europe, and the app followed without an error. Learn warns about exactly this: after a failover, latency between dependent components can rise unless you fail over the application components together with the database. Learn also says fail-back is a separate, deliberate action. Nobody owned it, so the drill never really ended.

No alert fired for three reasons:

- Alerts watched **errors and availability**, which stayed green.
- Any latency threshold was a fixed number above 1.1 s, or a p95 that crept slowly enough to never trip it.
- Nothing asserted **where** each dependency should be.

**How to prove it:** resolve the listener name from a West Europe pod and check the region of the address. Dependency telemetry shows SQL call durations stepping from about 1 ms to about 18 ms on the drill date.

**2. Production architectural fix**

1. **Fail back now.** Run a **planned** failover (full synchronisation, no data loss) back to West Europe in a quiet window. The listener's DNS TTL is 30 s. Confirm the p95 returns to about 300 ms.
2. **Alert on dependency latency per hop, not just page latency.** A same-region database call has a stable median of about 1 ms. Alert when a dependency's **median** exceeds 3x its 7-day baseline for 30 minutes. A region change shows up as a step in the median, which page-level percentiles blur.

```kusto
// shape only - check table and column names in your workspace
AppDependencies
| where TimeGenerated > ago(1d) and DependencyType == "SQL"
| summarize p50 = percentile(DurationMs, 50), calls = count()
    by AppRoleName, Target, bin(TimeGenerated, 1h)
| join kind=inner (
    AppDependencies
    | where TimeGenerated between (ago(8d) .. ago(1d))
    | summarize base = percentile(DurationMs, 50) by AppRoleName, Target
  ) on AppRoleName, Target
| where p50 > 3 * base and calls > 100
```

3. **Assert placement as configuration.** Tag every stateful resource and app with its `home-region`. A scheduled Azure Resource Graph check compares each failover group's current primary location with that tag, and opens an incident on any mismatch older than 24 hours.
4. **Use a latency SLO with burn-rate alerts.** "95% of catalogue pages under 400 ms" would have burned its error budget within days, not months.
5. **Fail-back exit criteria for every drill.** A drill isn't closed until:
   - every failover group is back in its home region, or a named owner has signed off the new home;
   - the dependency map shows no cross-region hop on a hot path;
   - p95 and p99 per journey are within 10% of the pre-drill baseline for 24 hours;
   - the drill record states the end state and who checked it.
6. **Fail over as a unit.** Group the app tier and its database in one recovery plan, so they move and return together.

**3. Key trade-offs**

| Control | Catches | Cost |
|---|---|---|
| Per-dependency median alert | Any region or path change | Baseline tuning; noisy for new dependencies |
| Placement check against tags | Drift after drills and incidents | Tag discipline; owners for exceptions |
| Drill exit criteria | Missed fail-backs | Drills run longer, by a day |

**Where this stops working:** in a deliberate active-active design, where a service legitimately reads cross-region (for example, a global reference table), a placement rule raises false alarms. Then record the hop as an approved dependency with its own latency budget, and alert only on budget breaches.

**Edge cases and exceptions:**

- **A stale baseline never trips.** The KQL compares with the past seven days. Add it three weeks after the drift and the slow median *is* the baseline. Back it with a fixed expected median, or with the `home-region` check.
- **Clients that ignore DNS TTL.** Runtimes that cache DNS, or pools that hold connections for hours, keep using the old address after fail-back. Set a pool connection lifetime.
- **The read-only listener moves too.** After fail-back it points at the secondary in North Europe, as designed. Teach the placement check which listener is which, or it flags the correct state.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the failover group to fail back automatically?
>
> **Quick answer:** Learn recommends customer-managed failover, and fail-back is manual either way. Automatic flip-back can move a database while its region is still unstable or before replication has caught up. Keep fail-back a decision, but make it a tracked step with an owner, a deadline and an automated check.

> 🔗 **Go deeper:** [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [Q183. Automatic failback loses two hours of orders](#sa-m04/h-q183-automatic-failback-loses-two-hours-of-orders)

### Q139. Replicating every post to six regions

> **Scenario.** A social network replicates every post, like and comment to all six of its regions, and its inter-region transfer costs have grown four times faster than its user base. Analysis shows 85% of reads for a typical post come from the author's own region and its neighbours, although celebrity posts are read everywhere. How do you design selective replication by audience, what latency must remote readers accept, and how do you govern the policy across product teams?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** A social network copies every post, like and comment to all six regions, though most posts are read only near where they were written. The copying bill is growing four times faster than the user base.

**The everyday analogy:** A newspaper that printed every village notice in all six regional editions would drown in paper. Sensible papers print local notices locally, national news everywhere, and post a copy to the odd distant reader. Where the analogy breaks: posts change after publishing, likes keep ticking and posts get deleted, so every copy is one you must keep in step.

#### Architectural answer

**1. Root cause / core challenge**

Full replication makes transfer cost **writes × (regions − 1)**: every post, like and comment crosses five region boundaries, whether anyone there reads it or not. It grows faster than users for two reasons:

- **engagement per user** (likes and comments per post) is growing; and
- every new feature that writes events inherits "replicate everywhere" by default.

If 85% of reads come from the home region and its neighbours, most of the five remote copies of a typical post are never read. The copies that matter are for the minority of posts with a global audience.

There's a product constraint too. Many managed databases replicate per **account**, not per item: Azure Cosmos DB, for example, replicates data to every region associated with the account. So "selective" cannot be a setting on the existing store. It needs a design.

**How to prove it:** sample read logs, and for each post compute the share of reads by region against the regions holding copies. Report "bytes replicated but never read" per data type (posts, likes, comments, media metadata).

**Worked example:** full replication ships every write five times. If 99% of posts are Audience class with two neighbour copies and 1% are Global (illustrative), the average is 0.99 × 2 + 0.01 × 5 ≈ 2.03 copies: about 59% less post transfer. Likes and comments outnumber posts, so counter deltas cut more still.

**2. Production architectural fix**

1. **Replication classes, set by the platform.**
   - **Local:** stays in the home region; remote readers fetch on demand.
   - **Audience:** eagerly copied to regions holding at least 5% of the author's followers (illustrative threshold), which is usually the home region plus neighbours.
   - **Global:** copied everywhere. Applies to posts whose author is above a follower threshold, or that trend past a read-rate trigger.
2. **Store per geography.** One store (for example, one database account) per region or region group, plus a **replicator** service that reads each store's change feed and copies items according to their class. It keeps a **replica registry** per post, so deletes, edits and legal takedowns reach every copy.
3. **Remote reads on demand.** A reader in a region without a copy goes through a regional read-through cache. The first read pays one cross-region fetch. Promote a post from Local or Audience to Global automatically when its remote read rate crosses a trigger.
4. **Aggregate engagement before you ship it.** Don't replicate every like. Replicate **counter deltas** per post every few seconds, and copy comments only to regions holding the post. That alone usually removes most of the transfer volume.
5. **Latency contract for remote readers.** Publish it: home and neighbour readers get local latency; a distant reader's first view of a non-global post costs one cross-region fetch, about 100 to 250 ms extra (illustrative, by distance); later views hit the regional cache. Counts may be a few seconds behind.
6. **Governance.** The data platform team owns the replicator and the classes. Product teams declare a class per data type in the schema registry. Anything that wants Global by default goes to the architecture council with FinOps and privacy (residency rules can forbid some copies). Success measures: inter-region GB per daily active user (target: flat or falling), p95 remote first-view latency, and the share of remote reads served on demand.

```mermaid
flowchart LR
  W["Post written in home region"]
  CF["Change feed"]
  R["Replicator"]
  D{"Class"}
  N["Neighbour regions"]
  G["All regions"]
  H["Home only"]
  X["Remote reader cache"]
  W --> CF --> R --> D
  D -->|"Audience"| N
  D -->|"Global"| G
  D -->|"Local"| H
  H -->|"fetch on first read"| X
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Classes and audience copies | Transfer grows with real audience, not region count | Replicator and registry to build and run |
| On-demand remote reads | No copy for unread posts | 100 to 250 ms extra on a first remote view |
| Counter deltas | Large cut in event volume | Counts lag by seconds |

**Where this stops working:** if posts go viral faster than promotion reacts, a sudden global audience hammers one home region with on-demand fetches. Protect it with request collapsing in the regional caches and a fast promotion trigger. If virality is the norm rather than the exception, full replication becomes the cheaper design again.

**Edge cases and exceptions:**

- **A delete races a cache fill.** A remote cache can fetch a post just before it's deleted, then serve it for its whole TTL. Use versioned tombstones, and send deletes to every cache on the registry.
- **Comments from regions without a copy.** Route the write to the post's home region and let it assign comment order, or two regions show different threads.

#### Follow-up question and quick answer

> **Follow-up:** A user travels from Brazil to Japan. Do their own posts now load slowly?
>
> **Quick answer:** Their writes still go to their home region, and their own recent posts come through the read-through cache after the first fetch. If travel is common, add the user's current region to their posts' audience set for the duration of the trip.

> 🔗 **Go deeper:** [Q52. Writing every clip to seven regions](#perf-m01/h-q52-writing-every-clip-to-seven-regions) · [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)

> **Mini-challenge:** A retailer's checkout in Azure still calls an on-premises stock service 6 times in sequence per order over a VPN, at p50 9 ms and p99 40 ms per call. Two proposals reach the architecture board. Design A buys a private circuit that cuts each call's p99 to 15 ms. Design B keeps the VPN for now, replicates stock levels into an Azure read model, and replaces the 6 calls with one compound reserve call. Which do you back, and with what numbers?

<details><summary>Answer</summary>

Back B, and do the tail sum first. With 6 serial calls, the chance that an order meets at least one call's p99 is 1 − 0.99^6, about **6%**. Summing p99s overstates a little, but it's the right planning number ([Q131](#perf-m03/h-q131-four-firewall-hops-eat-a-fraud-latency-budget)).

- **A:** 6 × 15 = **90 ms** of worst-case crossing time, and the same 6% exposure. It fixes each call's tail, not the count ([Q134](#perf-m03/h-q134-card-apis-call-another-cloud-on-the-hot-path)).
- **B:** local reads take a millisecond or two, and one crossing remains: about **40 ms** worst case, with exposure down to 1%. Checkout now depends on one remote call, not six.

This is the [Q135](#perf-m03/h-q135-eleven-sequential-mainframe-calls-per-authorisation) move: cache what changes rarely and send the loop to the data. Buy the circuit later for replication traffic. Then make it a standard: a crossing budget per tier-1 path, checked by trace tests in the pipeline ([Q155](#perf-m03/h-q155-half-migrated-call-graph-straddles-two-sites)).

</details>

## FinOps: cost-to-performance at enterprise scale (Q140–Q148)

### Q140. Cloud bill outgrows orders four to one

> **Scenario.** A global retailer's cloud bill grew 46% in a year while orders grew 12%. A third of spend is untagged, shared AKS clusters cannot be split by service, and every team argues that its p99 work justifies its costs. How do you build cost per order by service and customer journey, link it to latency SLOs, and run the review that decides which teams must cut and which may spend more?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** The cloud bill grew almost four times faster than sales, and nobody can say which team or which part of the site caused it. Without a cost per order, nobody can tell good spending from waste.

**The everyday analogy:** A housing society splits one electricity bill equally across forty flats, while one flat runs three air conditioners all summer. The arguments never end until sub-meters arrive (the AKS cost add-on), with a separate line for the corridor lights (shared platforms). Where the analogy breaks: flats don't earn money from their air conditioners, but services do, so the measure is cost per order, not cost alone.

#### Architectural answer

**1. Root cause / core challenge**

1.46 ÷ 1.12 = 1.30, so **cost per order rose about 30%** in a year. Nobody can say where, because the bill can't be joined to the work.

- A third of spend is untagged.
- Shared clusters show up as one line of VMs.
- Latency claims have no price attached.

So every argument is an opinion. The "p99 work" claim isn't wrong. Headroom does protect tail latency. But until each service's cost is set against its SLO and its share of orders, you can't tell a well-spent millisecond from an idle node.

**How to prove the starting point:** a Cost Management export grouped by tag shows the untagged share. The AKS node pools' utilisation (requested versus used CPU) shows how much of the cluster line is idle.

**2. Production architectural fix**

1. **Make allocation complete (weeks 1 to 6).**
   - Require `service` and `owner` tags on resource groups with Azure Policy (deny), and inherit them down.
   - Turn on Cost Management **tag inheritance**. It applies subscription and resource-group tags to usage records (not to the resources), so the untagged third shrinks without touching every resource.
   - Export costs in the FOCUS format, so cloud, marketplace and SaaS lines share one schema.
2. **Split the shared clusters.** Enable the **AKS cost analysis add-on**. It's built on OpenCost, reconciles with the invoice, and shows cost by namespace, along with idle, system and unallocated charges. It needs Standard or Premium tier clusters and an EA or MCA agreement. Make **namespace = service**, and charge idle capacity to services in proportion to their requests. That makes over-requesting visible.
3. **From service to journey.** Use distributed traces to get each journey's share of each service: browse, search, basket, checkout, returns. Allocate service cost to journeys by request share (or CPU time where calls differ a lot). Then **cost per order = sum of journey costs ÷ orders**, with checkout and search broken out.
4. **Price the latency.** For each service, plot unit cost against its SLO attainment:
   - a service far inside its p99 target with an unspent error budget is **over-provisioned**;
   - a service burning its error budget on a revenue journey is **under-funded**.

   Load tests at lower headroom give a **cost per p99 millisecond** for the top services.
5. **Run the review monthly.** The CFO's delegate and the CTO co-chair, with the FinOps lead running it. Inputs per service: cost per order trend, SLO attainment, efficiency (CPU per request), and growth versus order growth. Rules agreed in advance:
   - **Must cut:** cost per order up more than orders, and the SLO comfortably met. Give a target and a date.
   - **May spend more:** a revenue journey with a burning error budget and evidence that spend fixes it.
   - **Explain:** anything in between, with a written case at the next review.
6. **Measure success:** cost per order flat or falling within two quarters, untagged spend under 5% (illustrative), and every exception tied to an SLO.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Showback first, chargeback later | Trust in the numbers before money moves | Slower behaviour change |
| Idle charged by requests | Ends free over-requesting | Teams fight the allocation key |
| Journey-level unit cost | Links spend to revenue | Depends on trace coverage and sampling |

**Where this stops working:** for heavily shared platforms (identity, observability, the edge), request share is a poor proxy and allocation fights never end. Fund those centrally as a platform tax, with their own unit-cost targets, and keep the per-order review for product services.

**Edge cases and exceptions:**

- **Commitments distort the month.** Under actual cost, an upfront reservation lands as one huge line in its purchase month. Use the amortised cost view for unit economics.
- **Pods with no requests pay no idle.** If idle is charged by requests, a team that sets no CPU requests rides free. Enforce requests with Azure Policy for AKS first.
- **The denominator moves.** In a quiet month orders fall while baseline cost doesn't. Agree the order definition, and compare with the same month last year.

#### Follow-up question and quick answer

> **Follow-up:** A team says its p99 target forces the headroom. How do you test the claim?
>
> **Quick answer:** Run a step-load test at its current and proposed requests, and plot p99 against load. If p99 holds to 70% utilisation, the headroom above that is insurance nobody priced. Agree the target utilisation from the curve, not from opinion.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q141. Ledger pays all day for a nine-minute peak

> **Scenario.** A payments ledger on Cosmos DB is provisioned at 400,000 RU/s for a nine-minute settlement peak each evening, and its average use is 14% of that. The team fears 429s if it changes anything. Compare autoscale throughput, scheduled throughput changes and moving the settlement workload into its own container, and show how you would size the maximum so cost falls without raising p99 during the peak.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** A payments database is paid for at full power all day, but needs full power for nine minutes each evening. The team fears that if it runs short at that moment, payments slow down or fail.

**The everyday analogy:** Picture a railway running a 24-coach train every hour because the 6 pm commuter needs 24 coaches. Off-peak, the coaches rattle along empty. And at 6 pm everyone squeezes into the two coaches by the stairs while twenty have seats: that's the hot partition. Where the analogy breaks: autoscale bills each hour at its busiest moment, so a nine-minute peak that crosses the hour bills two.

#### Architectural answer

**1. Root cause / core challenge**

Manual throughput bills the provisioned RU/s every hour, used or not. So the ledger pays 400,000 RU/s × 24 hours for a peak that lasts 9 minutes. Average use is 14%, or about 56,000 RU/s. The peak itself is only about 0.6% of the day (9 ÷ 1,440).

The fear of change is partly misplaced. A container provisioned at 400,000 RU/s already has at least 40 physical partitions, because each partition serves up to 10,000 RU/s. Learn says a scale-up within the existing layout is **instant**. Only going above that layout triggers splits, which take four to six hours. So scaling back to 400,000 RU/s needs no split.

The real 429 risk is somewhere else: **per-partition heat**. RU/s are spread evenly across partitions. If settlement writes concentrate on a few partition keys (one settlement batch, one date), those partitions hit 10,000 RU/s and throttle while the container average looks fine.

**How to prove it:** Normalized RU Consumption by PartitionKeyRangeId during the peak, at 1-minute grain, and the per-second request charge from diagnostic logs.

**2. Production architectural fix**

Cost arithmetic in "RU-hours per day" (multiply by your rate; autoscale's rate is **1.5x** the manual rate for single-write-region accounts, per Learn). Assume off-peak hours peak at about 80,000 RU/s (illustrative; read it from the hourly maximum).

| Option | RU-hours per day | vs today |
|---|---|---|
| Manual 400,000 RU/s | 400k × 24 = 9.6M | baseline |
| Autoscale, max 400,000 | 2 peak hours × 400k × 1.5 + 22 × 80k × 1.5 = 3.84M | about 60% lower |
| Scheduled manual: 400k for 1 hour, 100k otherwise | 400k + 23 × 100k = 2.7M | about 72% lower |

Autoscale bills each hour at the **highest** RU/s it reached, with a floor of 10% of the maximum. The peak may straddle two clock hours, so plan for two.

1. **Switch to autoscale first.** It removes the 429 risk of a missed schedule, and the switch itself causes no downtime. Learn's rule of thumb: autoscale saves money when the maximum is used for 66% of hours or fewer. Here it's one or two hours in 24.
2. **Separate settlement into its own container.** Settlement is a batch; ledger reads are customer-facing. Give each its own throughput:
   - the online ledger gets autoscale sized to its own daytime peak;
   - settlement gets its own autoscale maximum.

   Settlement can no longer steal RU/s from customer reads, which protects the online p99.
3. **Flatten the batch.** Make the settlement writer a client-side rate-limited bulk job, spreading 9 minutes of work over 20 (if the settlement window allows). The peak RU/s falls by about half, and so does the maximum you pay for in the peak hours.
4. **Size the maximum from evidence.** Maximum = per-second peak demand at p99.9 × 1.2 headroom, rounded to the 1,000 RU/s step. Then check the hottest partition: per-partition demand must stay under 10,000 RU/s. If it doesn't, fix the key (for example, add a batch-bucket suffix) before buying throughput.
5. **Prove it.** Replay one evening's settlement against a copy in a test account. Pass criteria: zero sustained 429s, and online ledger p99 unchanged.
6. **Consider dynamic scaling.** Per-partition, per-region autoscale is on by default for accounts created after 25 September 2024. Enable it on older accounts so a hot partition doesn't scale every partition up.

```bash
# shape only - check the current docs
az cosmosdb sql container throughput migrate -g rg-ledger \
  -a acct-ledger -d ledger -n settlement -t autoscale
az cosmosdb sql container throughput update -g rg-ledger \
  -a acct-ledger -d ledger -n settlement --max-throughput 200000
```

**3. Key trade-offs**

| Option | Saves | Risk |
|---|---|---|
| Autoscale | About 60% here | 1.5x rate in busy hours |
| Scheduled manual | Most, about 72% | A failed or late job means 429s at settlement |
| Split container | Isolates p99 | Two throughputs to size; cross-container consistency is your code's job |

**Where this stops working:** if the online ledger is itself busy all day (above about 66% of its maximum most hours), autoscale's 1.5x rate costs more than manual for that container. Keep manual for it, and autoscale only the settlement container.

**Edge cases and exceptions:**

- **Throttling hides as latency.** The Cosmos DB SDKs retry 429s themselves, so a hot partition shows first as a slower p99, not as errors. Watch the 429 metric, not app exceptions.
- **The biggest night isn't a normal night.** Month-end and year-end settlements can be several times a normal evening (illustrative). Size the maximum from the largest of the last 12 months.
- **Clocks change twice a year.** A UTC schedule drifts an hour from the local settlement time after a daylight-saving change, one more reason scheduled changes are fragile.

#### Follow-up question and quick answer

> **Follow-up:** Can you lower the maximum to 50,000 RU/s outside the peak and raise it back each evening?
>
> **Quick answer:** Yes, within the existing partition layout raising it is instant. But a scheduled change reintroduces the failure mode you removed. Autoscale already bills the off-peak hours at what they actually reach (at least 10% of the maximum), so the extra saving is small.

> 🔗 **Go deeper:** [Throughput modes: manual, autoscale and serverless](#db-cosmos-partitioning/h-throughput-modes-manual-autoscale-and-serverless) · [Q7. Sale-morning RU scale-up still splitting at noon](#perf-m01/h-q7-sale-morning-ru-scale-up-still-splitting-at-noon)

### Q142. Three-year reservations block faster VM families

> **Scenario.** In 2025 a bank bought three-year reservations for 6,000 vCPUs of an older general-purpose VM family. Benchmarks now show that newer families and Arm-based Cobalt 100 VMs would cut cost per transaction by a quarter, but the reservations would sit unused if workloads moved. How do you structure commitments so they fund performance upgrades rather than block them, and how do you decide which workloads move first?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** In 2025 the bank committed to three years of one kind of server. Newer servers now do the same work for a quarter less, but moving would leave the paid-for commitment idle.

**The everyday analogy:** It's a three-year lease on diesel taxis, signed just before electric ones got cheaper to run. Keep the diesels busy on airport runs (backfill) while city routes switch, then use the dealer's last trade-in when it's worth most. Where the analogy breaks: a reservation is a billing discount, so idle hours are just lost value, and the provider is changing the trade-in rules.

#### Architectural answer

**1. Root cause / core challenge**

The commitment was bought as a **forecast of hardware**, not of spend. A reservation covers a specific family in a specific region. Instance size flexibility works only within a family group, so it won't follow a workload onto Arm.

Check what the contract actually allows today. Learn's exchange page (updated 7 December 2026) says:

- compute reservations can still be **exchanged** under a grace period "until further notice", including to a different family, series, region or term;
- **from 1 February 2027**, reservations bought after that date can't be exchanged if savings plans cover the service, and reservations bought before it **retain one final exchange**;
- you can **trade in** reservations for a savings plan, and that policy isn't changing;
- refunds are capped by a rolling 12-month allowance.

So this bank has options, but its last exchange is a one-shot decision. Spend it wisely.

The market has also moved since the benchmark: Cobalt 200 VMs went GA in November 2026, claiming up to 50% better performance than Cobalt 100, in 14 regions at launch. A benchmark from early 2026 is already out of date.

**Worked example (illustrative):** wave 1 moves the work from 2,000 of the 6,000 reserved vCPUs onto Arm at 75% of its old cost. With no backfill, that slice costs 100% + 75% = 175% of before: a 25% saving became a 75% overspend. Backfill 1,700 freed vCPUs with pay-as-you-go batch and test work, and utilisation is back to (4,000 + 1,700) ÷ 6,000 = 95%.

**2. Production architectural fix**

1. **Rebuild the evidence.** Benchmark at **cost per transaction at the p99 target** on the current x86 generation, Cobalt 100 and Cobalt 200 where the region has it. Use the bank's real workloads, not vendor numbers.
2. **Rank workloads to move first.** Score each by (saving per vCPU × vCPUs) ÷ (effort × risk):
   - **First:** Linux, managed runtimes (.NET, Java), no native x86 dependencies, stateless, good test coverage.
   - **Later:** anything with x86-only native libraries, Windows (AKS doesn't support Arm64 for Windows node pools), per-core licensed software, or regulated systems in a change freeze.
3. **Keep the reservations full while you move.** As wave 1 leaves the old family, backfill the freed reserved vCPUs with workloads that don't care about the family: batch, dev and test, non-critical internal apps. Track reservation utilisation weekly; a target of 95% (illustrative).
4. **Use the final exchange late and big.** When most movable workloads have moved, exchange the leftover old-family reservation in one transaction:
   - into reservations for the new families, for the steady baseline; or
   - trade it in for a compute savings plan, which follows workloads across families and regions.

   Exchanges are a refund plus a new purchase: the term restarts, and the new commitment must be at least the remaining value. Confirm terms with your account team before 1 February 2027.
5. **Change the commitment policy.** Put it in the FinOps standard:
   - reservations only for baseline that won't change family within their term;
   - savings plans for anything on a modernisation roadmap;
   - stagger purchases quarterly (a commitment ladder), so some capacity comes up for renewal every quarter;
   - every three-year purchase needs a hardware-roadmap check, signed off by the cloud platform lead and the CFO's delegate.
6. **Measure success:** cost per transaction (target 25% lower), reservation and savings plan utilisation, and the share of compute on current-generation families.

**3. Key trade-offs**

| Commitment | Discount | Flexibility |
|---|---|---|
| Reservation | Deepest | One family and region; exchange rights narrowing |
| Savings plan | Lower | Any eligible compute, any region |
| Pay-as-you-go | None | Full; use it for the moving workloads during the migration |

**Where this stops working:** if most workloads can't move (native x86 code, licences, change freezes), backfilling and the final exchange won't recover much. Then hold the reservations to term, and spend the effort on making the remaining x86 workloads more efficient instead.

**Edge cases and exceptions:**

- **Scope blocks the backfill.** A reservation scoped to one subscription won't discount backfill in another. Change it to shared or management-group scope (allowed after purchase) first.
- **Savings plans apply second.** Reservations are applied first and the savings plan covers what's left, so size any savings plan on the post-migration baseline, or both end up under-used.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why not simply refund the reservations now.
>
> **Quick answer:** Refunds are capped by a rolling annual allowance, and Learn notes an early termination fee may apply in future. An exchange or savings-plan trade-in keeps the commitment's value working, so it usually beats a refund for a bank that will keep running compute.

> 🔗 **Go deeper:** [Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) · [Q208. Rightsizing savings that tripled peak incidents](#perf-m04/h-q208-rightsizing-savings-that-tripled-peak-incidents)

### Q143. Moving feed ranking to Arm on evidence

> **Scenario.** A social app's feed-ranking service runs on 2,400 x86 vCPUs, and the vendor claims up to 50% better price-performance for Cobalt 100 Arm VMs than its previous Arm generation. The service is .NET, but one scoring step calls a native library with no Arm build. How do you run a fair bake-off, which metric decides it, such as cost per million ranked feeds at the p99 target, and how do you run mixed architectures during the move?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** A social app could run its feed ranking on a newer, cheaper chip, and the brochure promises a big saving. But it compares against the maker's own older chip, and one piece of the software won't run on the new chip at all.

**The everyday analogy:** A restaurant kitchen is weighing induction against gas. The brochure says the new induction range beats last year's induction range, which tells you nothing about your gas. So you cook your own menu on both during a Friday rush, and keep one gas burner for the wok that won't sit on induction. Where the analogy breaks: nobody tastes a feed, so small ranking changes need parity checks and A/B tests.

#### Architectural answer

**1. Root cause / core challenge**

Read the claim carefully. "Up to 50% better price-performance" is measured against the **previous Arm generation**, not against your x86 fleet. It's a vendor maximum. And it's already a generation old: Cobalt 200 went GA in November 2026, claiming up to 50% better performance than Cobalt 100. So the only number that counts is your own.

Three things can make an Arm result unfair or wrong:

- **Hidden x86 code paths.** .NET runs natively on Linux Arm64. But code that uses x86-only intrinsics (`Avx2`, `Sse42`) silently falls back to a scalar path on Arm, unless it uses the cross-platform vector APIs (`Vector128<T>`, `Vector256<T>`). A ranking hot loop can lose several times its speed.
- **The native library.** An x64 native library can't load into an Arm64 process. That step must be ported, replaced or moved out of process.
- **Numerical drift.** Different SIMD paths and floating-point instruction order can change scores slightly. In ranking, tiny differences re-order items. The feed is then measurably different, not just faster or slower.

**Worked example (illustrative):** if the native step is 20% of CPU time, 480 of the 2,400 vCPUs stay on x86 and 1,920 move to Arm at 30% lower cost per feed. The service saves 0.8 × 30% = 24%, minus the side hop and a second fleet to run. At 60% native, the same gain is worth only 12%.

**2. Production architectural fix**

1. **Design the bake-off.**
   - Same build (.NET 10, ReadyToRun per architecture, same GC and tiered-compilation settings).
   - Three pools in the same region and zone: current x86 generation (the real competitor), Cobalt 100, and Cobalt 200 if available.
   - Equal vCPU counts per pod, and the same node count.
   - Real traffic: replay or shadow production requests, with the same feature-store and cache state.
2. **Find each pool's knee.** Step load until p99 breaks the target (say 80 ms, illustrative). Record the **highest sustainable throughput at the p99 target**, not at average latency.
3. **The deciding metric.** Cost per million ranked feeds at the p99 target = (pool hourly cost ÷ feeds per hour at the knee) × 1,000,000. Add two guards:
   - **Ranking parity:** top-10 overlap and NDCG versus x86 on the same inputs must be within an agreed tolerance;
   - **p99.9:** must not regress by more than 10% (illustrative).
4. **Fix the native step, in order of preference:**
   - get or build an Arm64 version from source;
   - replace it with managed code (often possible for scoring maths);
   - move it into a small x86 service, called with **batched** requests (one call per feed, not per item). That adds a same-zone hop of about a millisecond (illustrative), so measure it inside the bake-off.
5. **Run mixed architectures.**
   - Build multi-arch images (one manifest, `linux/amd64` and `linux/arm64`).
   - AKS supports Arm64 node pools alongside x86 pools in one cluster. Run two Deployments, one per architecture, pinned with `kubernetes.io/arch` node affinity, each with its own HPA, since they scale differently.
   - Shift traffic by weight (5%, 25%, 50%, 100%), watching per-architecture p99, error rate and ranking parity at each step.
6. **Guardrail.** Run CI tests on both architectures, plus a nightly parity job that scores a fixed sample on both and fails on drift.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Per-architecture Deployments | Clean rollback, separate scaling | Two HPAs and dashboards during the move |
| x86 side service for the native step | Unblocks the move | A network hop; two fleets to run |
| Include Cobalt 200 | Tests the best current option | Fewer regions; capacity to confirm |

**Where this stops working:** if the native step dominates CPU time and can only run on x86, most cycles stay on x86 and the Arm saving shrinks to the managed part. Then a newer x86 generation may win on cost per million feeds, and the evidence should say so.

**Edge cases and exceptions:**

- **The wrong image on the wrong node.** An `amd64`-only image on an Arm node fails with `exec format error`. Check in CI that every manifest lists both platforms.
- **Sidecars count too.** A log shipper, security agent or mesh proxy with no arm64 build blocks the Arm pool as surely as the native library. Inventory every container on the node.

#### Follow-up question and quick answer

> **Follow-up:** Arm wins by 30% on cost, but the parity check shows 0.3% of feeds re-ordered. Ship it?
>
> **Quick answer:** Run an online A/B test on engagement. If the re-ordering doesn't move session length or click-through beyond noise, accept it and set the new baseline. If it does, fix the numerical path first (deterministic summation order, same vector width) and re-run.

> 🔗 **Go deeper:** [Q168. Shadow traffic proves ranking at three times](#perf-m04/h-q168-shadow-traffic-proves-ranking-at-three-times) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q144. Teams over-request CPU to protect p99

> **Scenario.** A social platform's 70 teams share AKS clusters, and costs are charged back by CPU requests. To protect p99, teams request three times the CPU they use, so the clusters run at 21% utilisation and the platform keeps adding nodes. How do you change the chargeback model and guardrails so teams size for their real latency needs, and how do you show a team that lower requests will not hurt its tail latency?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** Seventy teams each ask for three times the computing power they actually use, just in case. The platform has to buy machines for what is booked, not what is used, so four out of five paid-for processors sit idle. The business pays for that fear every month.

**The everyday analogy:** Picture a hospital where every consultant blocks three times the beds their patients ever fill. The bed manager sees full wards and opens a new wing, while two in every three blocked beds hold nobody. The cure is a small pool of shared overflow beds, and a bill for beds blocked but left empty. Where the analogy breaks: an empty blocked bed is lost to everyone, but requested-yet-idle CPU can be borrowed by neighbours on the node; the real waste is the extra nodes the bookings force you to buy.

#### Architectural answer

**1. Root cause / core challenge**

The scheduler places pods by **requests**, not by use. With requests at three times use, the clusters look about 63% booked while only 21% busy. Add system reservations, DaemonSets and bin-packing gaps, and the cluster autoscaler sees full nodes and buys more.

Charging by request doesn't stop it, because each team is buying private insurance: under contention a container's CPU share follows its request (its CFS weight). Seventy private buffers are the most expensive way to buy headroom, because 70 teams' peaks don't coincide; one pooled buffer sized for the aggregate peak needs a fraction of their sum.

Two things often hide behind "we need 3×":

- **CPU limits.** A limit near the request throttles the container in 100 ms CFS periods. The tail suffers, and the team raises both numbers. That is throttling, not a shortage of request.
- **The wrong grain.** One-minute averages hide 100 ms bursts such as garbage collection or cache refreshes. The need is real but measured at the wrong resolution.

**How to prove it:** per namespace, plot request ÷ p95 use over 30 days, the throttled ratio (`container_cpu_cfs_throttled_periods_total` ÷ `container_cpu_cfs_periods_total`) and node CPU pressure at the feed peak. If p99 spikes follow throttling, not node pressure, bigger requests aren't the cure.

**2. Production architectural fix**

1. **Make the slack visible first (one quarter of showback).** Turn on the AKS cost analysis add-on. It needs the Standard or Premium tier, is built on OpenCost and reports idle charges by namespace. Learn documents a ceiling of about 7,000 containers per cluster at the current memory limit, so very large shared clusters may need OpenCost data pulled separately. Publish, per team: requested cores, p95 used cores and the idle cost of the gap.
2. **Change the price, not just the meter.** Charge `max(request, p95 use)` at the base rate, plus a share of cluster idle in proportion to each team's slack (request minus p95 use). A team that sizes to need stops paying for everyone else's padding.
3. **Sell headroom as a platform product.** The platform keeps a pooled buffer of low-priority placeholder pods that are pre-empted as soon as real pods need room, sized from the aggregate peak (illustrative: 15–20% of allocatable). Teams pay a small flat insurance rate instead of 200% padding. The latency promise moves from 70 teams' YAML to one platform capability.
4. **Guardrails.**
   - Azure Policy for AKS (built-in or custom Gatekeeper constraints): requests are mandatory, and CPU limits are disallowed or set well above the request on the latency tier, so nobody pays the throttling tax.
   - VPA in recommendation mode (`updateMode: "Off"`) on every workload. A weekly report flags any request above 2× the VPA target for 14 days.
   - In-place pod resize has been stable since Kubernetes 1.35, so right-sizing no longer means restarts. Check the current AKS docs on VPA's in-place mode before automating it.
5. **Governance.** The platform FinOps forum owns the rate card and the CTO approves it; latency-critical tiers move to chargeback last.

**Showing a team its tail is safe.** Run a canary inside the same Deployment: 10% of replicas at the VPA target, 90% at today's request, behind the same Service. Compare server-side p99 and throttled periods over a week that includes a real peak, then replay that peak at 1.5× (illustrative). If the canary's p99 sits inside the team's normal SLO noise, widen to 50% and then 100%, with automatic rollback on SLO burn rate.

**Success measures:** utilisation from 21% towards 45–55% (illustrative), nodes per 1,000 feed requests a second, and unchanged SLO attainment.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Charge `max(request, p95)` plus a slack share | Padding becomes visible money | A harder bill to explain; disputes in month one |
| Pooled platform headroom | One buffer instead of 70 | The platform owns the latency promise; pre-emption must be fast |
| No CPU limits on the latency tier | No CFS throttling | A runaway pod can take idle CPU, so you need quotas and alerts |

**Where this stops working:** services whose bursts are real at sub-second grain and which run on contended nodes. Give them a dedicated node pool with Guaranteed QoS and the static CPU manager, priced as such, instead of squeezing them into the shared pool.

**Edge cases and exceptions:**

- **HPA targets are a percentage of the request.** Cut a request from 3 cores to 1 and the same use reads as triple the utilisation, so the HorizontalPodAutoscaler triples the replicas. Rebase the HPA target in the same change as the request.
- **Removing CPU limits changes what the runtime sees.** .NET and current JVMs size thread pools and GC from the CPU quota; with no limit they see every core on a 32-core node and oversize themselves. Pin the count explicitly (`DOTNET_PROCESSOR_COUNT`, `-XX:ActiveProcessorCount`).

#### Follow-up question and quick answer

> **Follow-up:** A team cut its requests to the VPA target and its p99 rose 30%. Do you let it go back to 3×?
>
> **Quick answer:** Not until you know why. If the team cut its CPU limit along with the request, that is CFS throttling, and removing the limit fixes it. If node CPU pressure rose, the scheduler packed the pods next to heavy neighbours; topology spread and the pooled buffer fix that for everyone, whereas 3× padding fixes it for one team at everyone else's cost.

> 🔗 **Go deeper:** [VPA: right-sizing the requests](#k8s-autoscaling/h-vpa-right-sizing-the-requests) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) · [Q193. CPU limit throttling at 35 percent use](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use)

### Q145. Right-sizing on average CPU doubles p99.9

> **Scenario.** A FinOps tool recommended downsizing 300 VMs behind a retailer's checkout because their average CPU was 12%. After the change, average latency barely moved, but p99.9 doubled during promotions, and the network team saw packet drops on the smaller sizes. What did the averages hide, which per-size limits besides CPU matter, and what evidence should a right-sizing change carry before it touches a latency-critical tier?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** A cost tool looked at a month of server activity, saw machines mostly idle, and swapped them for smaller ones. During a promotion the busiest moments, the ones where customers actually buy, became twice as slow, and the smaller machines started dropping network traffic.

**The everyday analogy:** A highway authority counts cars at a toll plaza for a month, sees the booths 12% busy and closes half of them. On the festival weekend the queue stretches back for kilometres, and the slip road narrowed at the same time turns out to be a second limit. Where the analogy breaks: a car in a toll queue eventually gets through, but a dropped packet is simply gone, and the sender waits out a retransmission timeout before it even tries again.

#### Architectural answer

**1. Root cause / core challenge**

An average answers "how much did we pay for idle?", not "how close were we to the edge?". It hid three things.

- **Time.** 12% over a month includes every night. Right-sizing tools look at a lookback window: Azure Advisor's default is 7 days, with samples rolled up into 30-minute buckets. A promotion outside the window doesn't exist for the tool, and a 5-minute surge inside a 30-minute bucket is diluted.
- **Queueing is not linear.** Say the promotion peak ran at 45% on the old size (illustrative). Halve the vCPUs and the same work runs at 90%. Queueing delay grows with ρ ÷ (1 − ρ): 0.82 at 45%, 9 at 90%, so about 11 times more waiting. The average barely moves, because most requests arrive off-peak. p99.9 lives inside the peak.
- **CPU is one limit among several.** Every VM size also has its own expected network bandwidth (measured on egress, across all NICs), uncached disk IOPS and MB/s caps, a maximum NIC count and memory. Learn also gives recommended connection limits by vCPU count: 500,000 for 8–15 vCPUs but 100,000 for 2–7, and above them "connections may be dropped". A checkout VM holds keep-alive pools to payment, fraud, Redis and SQL as well as inbound load-balancer connections, and a promotion multiplies both. Dropped packets mean TCP retransmissions, and Linux's default minimum retransmission timeout of 200 ms lands squarely in p99.9.

**How to prove it:** compare, at 1-minute grain during the last promotion, the VM metrics Inbound Flows and Outbound Flows (and the flow creation rate) with the size's guidance; outbound network against expected bandwidth; per-core CPU rather than the VM average; and guest TCP retransmission counters (`nstat`). Drops that start as flows cross the guidance are the smoking gun.

**2. Production architectural fix**

1. **Mitigate before the next promotion.** Move the checkout scale set back to the previous size, or scale out so each VM carries its old share.
2. **Re-derive the size from peak evidence.** For the last three promotions, compute per-instance p95 and p99 of 1-minute CPU, egress Mbps, flows, disk IOPS and MB/s, and memory. Each must fit under a target on the candidate size. Advisor's own target for user-facing workloads is P95 CPU and outbound network at 40% or lower and P99 memory at 60% or lower on the recommended size; add flows at no more than 70% of the guidance (illustrative).
3. **Consider the shape, not just the size.** More, smaller VMs multiply the fleet's flow and bandwidth allowance but add backend connections; a newer family may give the same vCPUs with more bandwidth. Choose with numbers.
4. **Prove it under load.** Replay promotion traffic at 1.2× on the candidate size, then canary 10% of the scale set on it through a real promotion, with alerts on p99.9, flows and retransmits.
5. **Guardrail.** Tag latency-critical tiers so automated right-sizing skips them, and allow size changes on those scale sets only through the change pipeline. Advisor itself warns that its resize logic ignores "metrics other than CPU, Memory and Network", such as disk and flows.

```kusto
// shape only - check table and counter names in your workspace
let promo = datetime(2026-11-27);   // illustrative promotion start
InsightsMetrics
| where TimeGenerated between (promo .. promo + 2d)
| where Namespace == "Processor" and Name == "UtilizationPercentage"
| summarize cpu = avg(Val) by Computer, bin(TimeGenerated, 1m)
| summarize p95 = percentile(cpu, 95), p99 = percentile(cpu, 99) by Computer
| order by p99 desc
```

**The evidence a right-sizing change must carry before it touches a latency-critical tier:**

- peak-window percentiles, not averages, for CPU per core, egress, flows, disk and memory;
- headroom against every per-size limit on the candidate size, not just vCPUs;
- a load test at replayed peak showing p99 and p99.9 within the SLO;
- a canary result through at least one real peak;
- a named owner, a rollback step and the saving net of any reservation it strands.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Size to peak percentiles | Tail protected | Smaller savings than the tool promised |
| Keep small sizes, pre-scale for promotions | Most savings kept off-peak | Calendar discipline; a surprise surge still hurts |
| Evidence pack for critical tiers | No repeat incident | Slower FinOps cycle for about 10% of the estate |

**Where this stops working:** when traffic has no predictable peaks (viral surges, bot storms), peak-percentile sizing is always backward-looking; then the protection has to come from fast scale-out and admission control, not from the size of each VM.

**Edge cases and exceptions:**

- **Burstable sizes hide a cliff.** If the candidate is a burstable size, a 12% average can sit under its baseline while a two-day promotion drains the CPU credits; then the VM is held at baseline mid-peak. Check the credit balance through the last promotion, or keep burstable sizes off latency-critical tiers.
- **One hot core, a calm average.** Fewer vCPUs usually means fewer NIC receive queues to spread network interrupts over. One core can sit at 100% on packets while the average reads 40%; check per-core CPU and softirq time.

#### Follow-up question and quick answer

> **Follow-up:** Finance points out the downsizing saved 40% of the tier's compute. Can you keep that saving?
>
> **Quick answer:** Most of it. Keep the small size off-peak and pre-scale the scale set on the promotion calendar so per-instance load at peak matches the old size, with flows checked against the guidance. Reactive autoscaling alone won't do it, because new VMs arrive minutes after the surge has already caused the drops.

> 🔗 **Go deeper:** [Q208. Rightsizing savings that tripled peak incidents](#perf-m04/h-q208-rightsizing-savings-that-tripled-peak-incidents) · [Q128. Forty percent CPU target across a banking group](#perf-m03/h-q128-forty-percent-cpu-target-across-a-banking-group) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q146. Paying for guaranteed capacity for a four-day peak

> **Scenario.** A retailer needs 6,000 extra vCPUs in one region for a four-day peak, and last year its scale-outs failed for 40 minutes with allocation errors. On-demand capacity reservations would guarantee the capacity, but they bill whether or not the VMs run. How do you decide how much to reserve, for how long and in which zones, and how do you present the cost of certainty against the revenue at risk?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** Last year the cloud ran out of machines for 40 minutes at the retailer's busiest moment. You can pay to have hardware held for you, but you pay whether you use it or not. The question is what that certainty is worth against the sales a shortage would lose.

**The everyday analogy:** An exhibitor booking a block of hotel rooms for a four-day trade fair. The hotel holds 50 rooms and bills the block; staff who sleep in a block room don't pay twice, so the only real cost is the rooms left empty. Booking three days early costs three nights of empty rooms. Where the analogy breaks: a hotel may quietly release unclaimed rooms after a cut-off date, while a capacity reservation holds until you delete it.

#### Architectural answer

**1. Root cause / core challenge**

Quota and capacity are separate checks. Quota is permission to deploy; capacity is whether the region or zone has the hardware at that moment. Last year's 40 minutes were a capacity failure, and Reserved Instances would not have helped: they are a billing discount with no capacity guarantee.

An on-demand capacity reservation is the only product here that sets hardware aside. Its billing is the key to the decision. A reservation is charged at the same rate as the VM size whether used or not, but **a VM that runs on it is billed once, not twice**, and Reserved Instance and savings plan discounts apply to used and unused reservations alike. So the real price of certainty is not "6,000 vCPUs for N days". It is only the **reserved-but-unused vCPU-hours**.

Two more facts shape the plan. **Creating the reservation can itself fail** if the capacity isn't there, which moves the risk from peak morning to a day you choose. And **each reservation is one VM size in one region, optionally one zone**; Spot VMs, availability sets, proximity placement groups, Ultra Disk and single-placement-group scale sets can't use it.

**Worked example:** across the four peak days, 6,000 reserved vCPUs are 6,000 × 96 hours = 576,000 reserved vCPU-hours. If the VMs on the reservation run 18 hours a day and are scaled in for the 6 quietest hours (illustrative), they use 432,000 of them. The premium is only the 144,000 unused hours, a quarter of the block, because a running VM is billed once.

**2. Production architectural fix**

1. **Split the 6,000 vCPUs by how they behave.** Capacity you would run continuously from day one to day four costs the same as an unused reservation if you simply pre-scale it early, and once allocated it stays yours until you deallocate it. A reservation earns its keep on capacity you **scale in overnight and need back next morning**, and on the first-hour surge that autoscaling must get in minutes. Reserve those layers; pre-scale the flat base.
2. **Size the lead time to your recovery options, not to comfort.** Create reservations early enough to react if creation fails (try another size, zone or the second region), for example 3 days ahead (illustrative). Every extra day is pure premium.
3. **Diversify sizes.** Two or three supported sizes from different families, each with its own reservation per zone, so one scarce size can't sink the plan.
4. **Choose the zone posture explicitly.**
   - 2,000 vCPUs per zone: no zone tolerance. If a zone fails mid-peak you lose a third and shed load.
   - 3,000 per zone (9,000 in total): you survive a zone loss at full capacity, for 50% more premium.
   - Middle path: 2,000 per zone plus tested load shedding of non-critical features. For most retailers this is the rational choice unless these four days carry a large share of the year's revenue.
5. **Run it, then measure it.** During the peak, track each reservation's `virtualMachinesAllocated` against `capacity`; overallocation beyond the reserved quantity is not covered by the SLA and is subject to quota and capacity. Delete the reservations the day the peak ends (after disassociating VMs), and publish reserved utilisation in the post-peak review.

**Illustrative premium ledger:** 3 days' lead × 6,000 = 18,000 unused vCPU-days. Across the four peak days the reserved layer averages 75% use, so 4 × 1,500 = 6,000 unused. The premium is 24,000 vCPU-days at the size's rate, less any matching RI or savings plan coverage.

**Presenting cost against risk.** Put three numbers in front of the CFO, using finance's own figures:

| Number | How it is built |
|---|---|
| Revenue at risk | Peak revenue per minute × minutes of shortfall (last year: 40) × share of traffic not served |
| Premium | Unused reserved vCPU-hours × rate, net of commitment discounts |
| Break-even probability | Premium ÷ revenue at risk |

If the chance of a repeat is above the break-even probability, buy. Express the premium as a percentage of peak-week revenue, the language boards use for insurance.

**Enterprise lever.** Make this a platform service: a **peak capacity booking** standard with a lead-time calendar and validated sizes, with business units charged for unused reserved hours. The commerce P&L owner decides the zone posture with the CFO; success is zero allocation failures and reserved utilisation above an agreed floor.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Reserve the scale-in layer only | Small premium | Base capacity relies on early pre-scaling succeeding |
| Zone-tolerant 9,000 vCPUs | Full capacity through a zone loss | 50% more premium for a low-probability event |
| Second region for burst | Less dependence on one region | Data locality, failover and latency work |

**Where this stops working:** if the peak needs a size the reservation feature doesn't support, or the region simply can't supply the hardware even weeks ahead, no reservation helps; then the answer is a multi-region peak design or a smaller footprint per order.

**Edge cases and exceptions:**

- **The scale set's size must match the reservation.** If autoscaling picks size A while the reservation holds size B, you pay for both and the guarantee does nothing. Three reserved sizes need a scale set, or size profile, each.
- **Hardware isn't readiness.** The reservation guarantees the hosts, not boot time, extensions, image pulls or a warm cache. If the first-hour surge needs instances in two minutes, pre-warm a slice the night before.

#### Follow-up question and quick answer

> **Follow-up:** Why not simply start all 6,000 vCPUs of VMs a week early and leave them running?
>
> **Quick answer:** It gives the same guarantee at the same compute price as a reservation held that long, plus disks and patching. The reservation is cheaper only because you can scale in during the four days and still get the capacity back, and because the lead time can be days rather than a week.

> 🔗 **Go deeper:** [Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) · [Q161. Peak compute that regions could not supply](#perf-m04/h-q161-peak-compute-that-regions-could-not-supply) · [Q125. Sixty teams exceed the regional vCPU quota](#perf-m03/h-q125-sixty-teams-exceed-the-regional-vcpu-quota)

### Q147. Is 29 ms of fraud latency worth triple cost

> **Scenario.** A card issuer can cut its fraud model's p99 from 38 ms to 9 ms by moving inference from CPU to GPU, at 3.2 times the compute cost. The authorisation budget is 100 ms end to end, and the fraud team says the time saved could fund a richer model that catches more fraud. How do you work out what those 29 ms are worth, and what would make you choose the cheaper, slower option?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** A faster, pricier setup could make the fraud check answer in a quarter of the time. Customers won't notice the difference at the till, so the saving only matters if it changes something: fewer checks that time out, or room for a smarter model that stops more fraud.

**The everyday analogy:** Paying triple for two-hour courier delivery. Worth it for a spare part that has stopped a factory line; pure waste for a novel you'll read on Sunday. And if the parcel sits an hour in the warehouse before the van arrives, the faster van saves little: check where the time actually goes. Where the analogy breaks: the faster van carries the same parcel, whereas the saved milliseconds here can buy a smarter model, so speed can also change what arrives.

#### Architectural answer

**1. Root cause / core challenge**

Milliseconds have no value of their own in card authorisation. A cardholder can't tell 70 ms from 100 ms. The 29 ms are worth exactly what they change in **outcomes**, and there are only three ways they can:

1. **Timeouts today.** If the fraud call has a fixed slice of the 100 ms (say 45 ms, illustrative), a 38 ms p99 means the p99.9 may already exceed it. Every timeout falls back to stand-in rules, which catch less fraud and decline more good customers.
2. **A richer model.** The freed time is only worth something if it is spent on a model that catches more fraud at the same decline rate.
3. **Headroom for everything else.** Other steps (HSM, ledger, network) get budget back, which reduces timeouts elsewhere.

Before any of that, check where the 38 ms actually goes. In many fraud services half the time is feature retrieval, not inference. If inference is 15 ms of the 38, a GPU can save at most 15 ms, and the 9 ms quote is for a different thing.

**How to prove it:** trace spans split into feature fetch, inference and serialisation; the fraud-call timeout rate and the stand-in decision rate today; and the 9 ms GPU figure measured at peak concurrency, not on an idle node.

**2. Production architectural fix**

1. **Price the outcome per million authorisations.** Use one unit for everything:

   Value = (extra fraud caught by the richer model) + (false declines avoided) + (stand-in losses avoided) − (extra compute)

   Extra compute is 2.2 × today's inference cost per million authorisations (3.2× minus the 1× you already pay), plus the GPU resilience premium below. FinOps supplies the unit cost; the fraud team supplies loss rates; the business supplies the value of a false decline.
2. **Run champion and challenger offline.** Score 90 days of labelled transactions with both models. Compare recall at a **fixed** decline rate, for example 0.2% (illustrative); a model that catches more fraud only by declining more customers hasn't improved. Turn the uplift into basis points of card volume per million authorisations.
3. **Measure the GPU path honestly.** Load-test the richer model on GPU at peak authorisations a second. GPU serving batches requests, and the batch window is queueing time, so read p99 and p99.9 under load. Include model load time on scale-out.
4. **Add the resilience cost.** GPU nodes are few and large. To survive one zone, provision about 1.5× the peak across three zones, so the real multiplier is above 3.2×. Check regional GPU capacity before you depend on it.
5. **Try the cheap path in parallel.** INT8 quantisation, an optimised runtime and precomputed features often take a CPU model from 38 ms to about 20 ms for little cost. That may free enough budget for a moderately richer model.
6. **Decide and keep measuring.** Ship to 5% of traffic, compare fraud-loss and decline rates, then widen. Report cost per million authorisations and fraud basis points side by side every month.

**When the cheaper, slower option wins:**

- the offline uplift per million authorisations is smaller than the extra compute and resilience cost;
- inference is not the dominant span, so the GPU removes less than claimed;
- volume is too low or too spiky to keep GPUs busy, so cost per inference climbs;
- the current p99.9 already sits comfortably inside the fraud slice, so there are no timeouts to remove.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| GPU plus richer model | Most fraud caught, fewer timeouts | 3.2× compute before resilience; GPU capacity risk |
| Optimised CPU model | Cheap, simple to scale | Smaller latency gain; richer models may not fit |
| Two-stage cascade | Rich model only on risky traffic | Two models to govern and explain |

**Where this stops working:** if the richer model's value comes from features that take longer to fetch than to score, faster inference buys nothing; the fix moves to the feature store and precomputation.

**Edge cases and exceptions:**

- **Labels arrive late.** Chargebacks land weeks after the transaction, so the newest slice of your 90 days is under-labelled and flatters whichever model declines less. Score only transactions old enough for their labels to have matured.
- **The fallback must fit the slice.** If the GPU pool fails and the rich model falls back to CPU, it takes 70 ms and blows the budget. Keep today's fast CPU model as the fallback, not the rich one on slower hardware.

#### Follow-up question and quick answer

> **Follow-up:** The richer model takes 70 ms on CPU. Is the GPU now mandatory?
>
> **Quick answer:** Not necessarily. Run a cascade: the fast model scores every authorisation, and only the riskiest 5–10% (illustrative) go to the rich model, within a budget that allows it. Average compute stays low and the latency cost falls only on the transactions most likely to be fraud.

> 🔗 **Go deeper:** [Q58. Fraud model overruns a 40 ms authorisation slice](#perf-m02/h-q58-fraud-model-overruns-a-40-ms-authorisation-slice) · [Q180. Losing one fraud-scoring replica breaks the budget](#perf-m04/h-q180-losing-one-fraud-scoring-replica-breaks-the-budget) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q148. Old clips go viral from the archive tier

> **Scenario.** A video platform stores 60 PB of clips, and 80% are never watched again after 30 days. Moving them to the archive tier would cut storage cost sharply, but old clips regularly go viral again, and rehydrating an archived blob can take hours while the cool tier serves in milliseconds. How do you design tiering by access pattern, decide what may be archived, and protect playback when a five-year-old clip suddenly trends?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** Most old videos are never watched again, so the cheapest, slowest storage saves a lot of money. But any old clip can go viral, and fetching it back can take hours while viewers stare at a spinner.

**The everyday analogy:** A city library keeps popular books on open shelves and sends first editions to an offsite depository a van's trip away. When a film makes a forgotten 1950s novel a sensation, the library that kept a paperback on the open shelf lends it at once and fetches the first edition at leisure. Where the analogy breaks: a library copy serves one reader at a time, but the online rendition serves millions at once, so the real constraint is the depository's van, a fixed amount it can carry per hour per account.

#### Architectural answer

**1. Root cause / core challenge**

The archive tier is **offline**. An archived blob can't be read until it is rehydrated to hot, cool or cold. Learn gives standard priority up to 15 hours and high priority possibly under one hour for objects under 10 GB, with no guarantee. The hidden limit is that priority retrieval is capped at **10 GiB per storage account per hour**, shared by every blob in that account. One trending clip fits; a news event that resurfaces 500 old clips at once does not.

Archive also carries rules that interact with a viral pattern:

- a 180-day minimum, with an early-deletion charge if a blob leaves sooner;
- only LRS, GRS and RA-GRS accounts, not ZRS or GZRS;
- lifecycle policies can archive but **can't rehydrate**, and a set-tier rehydration keeps the old last-modified time, so a policy can push the blob straight back to archive.

So the question isn't "archive or not". It is **which bytes** may go offline, given that 80% are cold but no single clip is safe.

**Worked example:** a news event resurfaces 500 old clips at once. If each archived master is 4 GiB (illustrative), that is 2,000 GiB to bring back. At the priority cap of 10 GiB per account per hour, one account needs 200 hours, more than eight days. Even 20 accounts need 10 hours, so the online 720p rendition has to carry the trend.

**2. Production architectural fix**

1. **Split each clip by the bytes playback needs first.** Keep online, forever, the poster, the first few segments and a mid-bitrate rendition (for example 720p). Archive only the high-bitrate renditions and the master. Illustrative: if the online set is 15% of a clip's bytes, then of the 48 PB of cold clips about 7 PB stays online and about 41 PB goes to archive.
2. **Use smart tier for everything online.** Smart tier is GA. It moves objects from hot to cool after 30 days without access and to cold after 90, returns them to hot on the next read, and charges no early-deletion, tier-transition or retrieval fees; there is a monitoring fee per object over 128 KiB. It needs a ZRS, GZRS or RA-GZRS account and doesn't include archive, so the design uses two accounts: a zone-redundant smart-tier account for online renditions and a GRS archive account for masters. Copying from an archived blob to another account in the same region is supported.
3. **Decide archive eligibility by rule, as a platform standard:**
   - older than 180 days, and no reads for 180 days (last access tracking);
   - only the high-bitrate renditions and master, which are large objects (Learn advises archiving larger blobs for faster rehydration);
   - exclusions: clips from accounts above a follower threshold, clips with recent shares or embeds, and anything under legal hold.
4. **Protect playback when a clip trends.**
   - Playback starts at once from the online rendition, through Azure Front Door, so first frame is unaffected; the bitrate ladder is simply capped.
   - A trend detector (share velocity, embed loads, search spikes) starts a **copy** rehydration at high priority into the online account. Copying avoids the early-deletion charge and the re-archive trap.
   - The `Microsoft.Storage.BlobTierChanged` event restores the full ladder.
   - Spread archived masters across several storage accounts so the 10 GiB-per-hour priority budget multiplies; agree the account layout with support first.
5. **Measure.** Storage cost per 1,000 views, first-frame time for resurrected clips, and "time to full quality" against an agreed objective (for example 2 hours, illustrative).

```mermaid
flowchart LR
    V["Viewer"] --> FD["Azure Front Door"]
    FD --> ON["Online account<br/>smart tier, ZRS"]
    ON --> R["Poster, first segments<br/>and 720p rendition"]
    T["Trend detector<br/>shares, embeds, searches"] --> C["Copy rehydration<br/>high priority"]
    AR["Archive account<br/>masters and high bitrate, GRS"] --> C
    C --> ON
    C -.->|"BlobTierChanged event"| L["Full bitrate ladder<br/>restored"]
```

**Enterprise lever.** The storage platform owns the tiering standard and the rendition split; the content product lead owns the exclusion list and the time-to-full-quality objective; the FinOps forum tracks storage cost per 1,000 views each quarter. Roll out by cohort: one year of clips first, measure resurrection rates and costs, then extend.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Archive masters only | Most of the saving, no playback stall | About 15% of cold bytes stay online (illustrative) |
| Smart tier for online renditions | No tiering rules to tune; no retrieval fees | Monitoring fee per object; needs zone-redundant accounts |
| Many archive accounts | More priority rehydration per hour | More accounts to govern and secure |

**Where this stops working:** if the recommender resurfaces long-tail clips continuously rather than in spikes, archived masters churn through rehydration and early-deletion charges; then keep everything in smart tier and accept a smaller saving.

**Edge cases and exceptions:**

- **A clip trends while a standard copy is already running.** Don't start a second copy: Learn lets you raise a pending standard rehydration to high (never lower it), and the upgrade still draws on the account's hourly budget.
- **A codec change touches everything.** Re-encoding every clip from masters for a new device format would rehydrate all 41 PB. Re-encode from the online rendition where quality allows, or run standard-priority cohorts over months.

#### Follow-up question and quick answer

> **Follow-up:** Why not archive everything older than 30 days and rely on high-priority rehydration?
>
> **Quick answer:** Archive's 180-day minimum makes any blob that comes back before then pay early deletion, and high priority is capped at 10 GiB per account per hour with no guaranteed time. A single viral wave would leave users staring at a spinner for hours. Archive only bytes playback can live without.

> 🔗 **Go deeper:** [Q105. Long-tail video misses drag APAC first frame](#perf-m03/h-q105-long-tail-video-misses-drag-apac-first-frame) · [Q52. Writing every clip to seven regions](#perf-m01/h-q52-writing-every-clip-to-seven-regions)

> **Mini-challenge:** A social network's notification store on Azure Cosmos DB runs manual throughput at 200,000 RU/s. It uses about 60,000 RU/s for 20 hours a day and 200,000 for the 4 evening hours. A FinOps review proposes autoscale with a maximum of 100,000 RU/s, "because average use is only about 83,000". Check their average, compare daily cost in RU/s-hours, and spot the flaw.

<details><summary>Answer</summary>

The average is right: (20 × 60,000 + 4 × 200,000) ÷ 24 = 2,000,000 ÷ 24 ≈ 83,000 RU/s. Manual bills 200,000 × 24 = **4.8 million** RU/s-hours. Autoscale bills each hour at 1.5 times the highest RU/s reached, with a floor of 10% of the maximum ([Q141](#perf-m03/h-q141-ledger-pays-all-day-for-a-nine-minute-peak)).

The flaw is sizing to the average, the [Q145](#perf-m03/h-q145-right-sizing-on-average-cpu-doubles-p99-9) mistake: the evening needs 200,000, so a 100,000 maximum throws 429s every night. If 200,000 is the per-second p99.9 peak, size the maximum at that plus 20%: **240,000**. Daily cost: 20 × 60,000 × 1.5 + 4 × 200,000 × 1.5 = 1.8M + 1.2M = **3.0 million**, 37.5% below manual. The generous maximum costs nothing in quiet hours, because its 10% floor (24,000) sits below the 60,000 actually used. Check first that no partition needs more than 10,000 RU/s.

</details>

## Legacy-to-cloud modernisation bottlenecks (Q149–Q156)

### Q149. Rehosted COBOL batch overruns the night

> **Scenario.** A bank rehosted its COBOL core-banking batch from the mainframe onto Azure VMs with an emulation layer. The nightly run, which took 5.5 hours on the mainframe, now takes 9, overrunning the window before branches and online banking open, and most of the extra time sits in sequential file I/O and checkpoint writes. Where does the time go, what would you change first, and when must the programme re-architect the batch rather than tune it?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** The bank's nightly number-crunching moved from its old mainframe to cloud servers, and it now runs 3.5 hours longer than the time it has. Branches and online banking then open with yesterday's balances. Almost all the extra time is the program waiting for its own files to be read and saved.

**The everyday analogy:** A sorting office in the Diwali rush, where a clerk stamps letters one at a time and walks to the safe after every 100 to record progress. In the old building the safe was beside the desk; in the new one it's across the car park. Same clerk, same letters, nearly double the shift, because the walks, not the stamping, set the pace. The fixes: bigger bundles, fewer trips to the safe, a second counter. Where the analogy breaks: a clerk would notice the long walk and adapt on day one, whereas the COBOL program keeps its habits until someone changes its block size and checkpoint interval.

#### Architectural answer

**1. Root cause / core challenge**

The batch was written for an I/O subsystem that no longer exists. On the mainframe, sequential reads use large blocks with deep read-ahead across many channels, and checkpoint writes land in the storage controller's non-volatile cache in a fraction of a millisecond. After rehosting, the emulation layer turns the same file operations into many small, **synchronous** I/Os against network-attached managed disks, often through a single file system per VM.

A serial batch step's elapsed time is simply **I/O count × latency per I/O**, and the arithmetic is brutal. A posting job that checkpoints every 100 records across 2 billion records makes 20 million synchronous writes (illustrative). At 0.2 ms each that is about 1.1 hours; at 1.2 ms it is about 6.7 hours. Nothing in the code changed; only the latency did.

Three amplifiers sit on top:

- **The wrong disk tier.** Premium SSD is designed for single-digit millisecond latency; Premium SSD v2 and Ultra Disk are designed for sub-millisecond latency, and neither supports host caching.
- **Per-VM caps.** Every VM size has its own uncached IOPS and MB/s ceiling; striping more disks doesn't help once the VM is the limit.
- **Lost parallelism.** The mainframe scheduler ran job chains side by side; the rehosted scheduler often runs them in a single stream.

**How to prove it:** take the critical path from the batch scheduler (which steps gate the end time), then for those steps split CPU time from I/O wait, read disk latency and queue depth, and compare VM-level consumed-IOPS percentages with the size's limits (check the current metric names).

**2. Production architectural fix**

Tune the critical path only; nothing else moves the end time.

1. **Move re-creatable intermediates to local NVMe.** Sort work files and temporary datasets that the job can regenerate on restart belong on the VM's local temporary disk, which avoids the network round trip entirely. Never put a dataset there that you can't rebuild.
2. **Put persistent datasets on sub-millisecond storage** (Premium SSD v2 or Ultra Disk) with IOPS and throughput provisioned for the peak step, on a VM size whose uncached limits exceed them.
3. **Raise the block size and buffering** in the emulation layer's file handler, so one I/O moves hundreds of records. This is vendor-specific; check the emulator's own documentation.
4. **Lengthen the checkpoint interval** where restart time allows. Moving from every 100 to every 10,000 records cuts checkpoint writes 100-fold, at the price of reprocessing up to 10,000 records after a failure.
5. **Restore parallelism.** Split posting by account range into independent streams, and run independent job chains concurrently. Keep every tier of a stream in one availability zone, so each I/O and call avoids the inter-zone hop, which Learn targets at under about 2 ms round trip.
6. **Guardrail.** A **batch window budget**: the critical path must finish with 25% margin (illustrative) at next year's volume, with an alert if any step grows more than 10% week on week.

**When to stop tuning and re-architect.** Model the critical path as the sum of (I/O count × best achievable latency) + CPU for each step. Re-architect if any of these hold:

- the best-case tuned model still uses more than about 80% of the window;
- volume growth will consume the remaining margin within the programme's planning horizon;
- the business is shrinking or removing the window: real-time payments and 24/7 digital banking need balances current during the night, not after it.

Re-architecture means leaving record-at-a-time sequential files: set-based processing, partitioned parallel jobs, or continuous intraday posting.

**Enterprise lever.** The modernisation board treats the batch window as a non-functional requirement with a stage gate: no wave is signed off without the tuned model showing margin. The head of operations owns the window; success is end time with margin at forecast volume, not "migrated".

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Local NVMe for intermediates | Large latency cut, no extra spend | Lost on VM failure; restart must rebuild them |
| Longer checkpoint interval | Far fewer synchronous writes | More rework after a failure |
| Partitioned streams | Wall-clock time divided | Retesting of job dependencies and restart logic |
| Re-architecture | Removes the window problem | Months of work and regression testing |

**Where this stops working:** once a critical-path step is single-threaded and the I/O count is fixed by the data, even sub-millisecond storage leaves count × latency above the window; tuning has nothing left to buy, and only a different processing model will fit.

**Edge cases and exceptions:**

- **Restart must not re-post.** A longer checkpoint interval is safe only if restart truly repositions to the last checkpoint. If a step re-applies interest or fees for records already posted, a failure double-charges customers. Kill a step mid-run in test before changing the interval.
- **Partitions by key range skew.** One account range holding large corporate or payroll accounts can carry most of the transactions, and the slowest stream sets the end time. Partition by measured volume, not by account-number arithmetic.

#### Follow-up question and quick answer

> **Follow-up:** The vendor suggests a bigger VM. Will that fix it?
>
> **Quick answer:** Only if the VM's uncached IOPS or throughput cap is the bottleneck, which the consumed-percentage metrics will show. If the time is per-I/O latency in a serial step, a bigger VM runs the same number of round trips at the same latency and finishes at the same time.

> 🔗 **Go deeper:** [Q61. Overnight post-trade batch meets a T+1 cutoff](#perf-m02/h-q61-overnight-post-trade-batch-meets-a-t-1-cutoff) · [Q556. DTU Premium to vCore sizing for IO-bound batches](#sa-m12/h-q556-dtu-premium-to-vcore-sizing-for-io-bound-batches)

### Q150. Strangler facade adds 140 ms for 18 months

> **Scenario.** A lender is strangling a legacy loan-servicing system. A new facade on Azure routes migrated products to new services and proxies the rest to the legacy system, but for reconciliation it also calls the legacy system on every migrated request. p99 has risen by 140 ms and will stay there for the 18 months of migration. How do you cut the facade's overhead without losing the reconciliation safety net?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** During a migration, every answer from the lender's new system is double-checked against the old one before the customer sees it. So every customer waits for the slow old system. That wait will last 18 months unless the check moves out of the way.

**The everyday analogy:** A trainee pharmacist whose supervisor checks every prescription before the patient can leave the counter: the queue moves at the supervisor's speed. Better: hand over routine items, let the supervisor review the log within minutes and phone anyone with a mistake, and keep the check-first rule for controlled drugs only. Where the analogy breaks: the supervisor re-reads the same prescription, but here the legacy system calculates its own answer independently, so a mismatch can mean either side is wrong.

#### Architectural answer

**1. Root cause / core challenge**

The safety net sits on the **critical path**. For every migrated request the facade calls the new service, then waits for the legacy system so it can compare, then responds. The user pays new service plus legacy service plus comparison, in sequence, and the legacy system's tail (its p99 is probably close to the 140 ms) becomes the facade's tail.

There is a second, quieter problem. For **writes**, calling the legacy system on every request either applies the change twice or calls a read-only path that doesn't prove the write was right. Replaying calls is the wrong tool for reconciling state.

Reconciliation doesn't need to happen before the response. It needs to happen **reliably, soon and visibly**, with a fast route back if it fails.

**How to prove it:** trace spans on the facade split new-service time, legacy-call time and compare time. If the legacy span's p99 roughly equals the 140 ms rise, the diagnosis is confirmed.

**Worked example:** with the check in series, a migrated request costs new service + legacy call + compare, for example 60 + 140 + 3 = 203 ms (illustrative; p99s don't add exactly, but the shape holds). Respond first and it costs about 60 ms; the checking still happens, just after the customer has the answer.

**2. Production architectural fix**

1. **Respond first, reconcile asynchronously.** The facade returns the new service's answer immediately, and writes the request, response and correlation ID to an outbox in the same transaction as the new service's state. A relay publishes it to Service Bus, and a reconciler calls the legacy system's read path (or reads its data) and compares. The response path no longer waits on legacy at all.
2. **Reconcile writes by state, not by replay.** For commands, compare resulting state: change data capture or a scheduled extract from the legacy ledger against the new store, keyed by loan and effective date. For queries, replay the read against legacy and compare the answer.
3. **Sample by risk, not uniformly.** Compare 100% of requests for the first weeks of each product and for money-moving operations (payoff quotes, payments, interest accrual); after a clean period, sample 10% of low-risk reads (illustrative). This also cuts the load the strangler puts on the legacy system it is trying to retire.
4. **Keep the net taut.** Alert on mismatch rate per product and on reconciliation lag (request to compare, for example under 5 minutes). Above a threshold, an automated switch routes that product back to legacy while you investigate. The safety net is now a control loop, not a latency tax.
5. **Trim the facade itself.** With the legacy call gone, what remains is the facade hop. Reuse pooled connections to both back ends, keep the facade in the same region and zone as the new services, and keep routing decisions in memory rather than looking them up per request.
6. **Guardrail.** A load test in the pipeline fails if facade overhead (facade span minus back-end span) exceeds an agreed budget, for example 10 ms at p99 (illustrative).

```mermaid
flowchart LR
    C["Client"] --> F["Facade"]
    F --> N["New loan service"]
    N --> F
    F -->|"respond at once"| C
    N -.->|"outbox event"| Q["Service Bus"]
    Q --> R["Reconciler"]
    R --> L["Legacy loan system<br/>read path or CDC"]
    R --> M["Mismatch store<br/>and alerts"]
    M -.->|"threshold breached"| K["Route product<br/>back to legacy"]
```

**Arithmetic.** If the legacy call's p99 is about 140 ms, the async design removes about 140 ms from the user's p99. A hedged middle option (call legacy in parallel and respond as soon as the new service answers) also removes most of it, but still loads legacy with 100% of traffic and needs care with timeouts; it is a stepping stone, not the destination.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Async reconciliation | p99 back to new-service speed | A wrong answer reaches a customer before it is caught; needs fast rollback |
| State comparison for writes | No double-applied changes | CDC or extract pipeline to build and run |
| Risk-based sampling | Less legacy load, less noise | A rare low-risk defect may take longer to surface |

**Where this stops working:** for an operation where a wrong answer is irreversible and customer-facing, such as a payoff figure used to close a loan, catching it minutes later is too late. Keep a synchronous comparison for that narrow operation, with a tight timeout, and accept its latency there only.

**Edge cases and exceptions:**

- **False mismatches from timing.** If legacy accrues interest overnight and the new service in real time, a midday comparison reports differences that are only timing. Compare at a matching effective date, or after the legacy batch cut-off for that loan.
- **Routing back after writes.** Switching back is safe for reads, but legacy knows nothing of payments made on the new service meanwhile. Route back reads only, or replay the new service's writes into legacy before switching commands.

#### Follow-up question and quick answer

> **Follow-up:** The risk team insists that every response is compared before the customer sees it. What do you say?
>
> **Quick answer:** Ask which harm they fear. For most reads, a mismatch caught in under 5 minutes with automatic fallback is lower risk than 18 months of slower service and higher timeout rates. For the few irreversible operations, agree a synchronous check there only, and publish the mismatch and lag metrics so the risk team can see the net working.

> 🔗 **Go deeper:** [Strangler fig: How It Works (The Flow)](#arch-change-scale-patterns/h-strangler-fig-how-it-works-the-flow) · [Q234. Legacy endpoint bypasses the strangler facade](#sa-m05/h-q234-legacy-endpoint-bypasses-the-strangler-facade) · [Q235. Stalled strangler at 70 percent](#sa-m05/h-q235-stalled-strangler-at-70-percent)

### Q151. Migration wave regresses one app in three

> **Scenario.** A retailer's first migration wave lifted and shifted 120 applications onto Azure VMs, and 40 now run slower than they did on-premises. The worst, a commerce monolith, issues 300 queries per page; each took 0.2 ms on the old SAN-backed network and now takes over 1 ms across zones. How do you triage the regressed applications, and what performance assessment would you make every later wave pass before it moves?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** A retailer moved 120 applications to the cloud unchanged, and one in three now runs slower. The worst one asks its database 300 questions for every web page, and each question now takes five times longer to travel. Every later wave will repeat the damage unless each app is checked before it moves.

**The everyday analogy:** An accounts team moves to a new office, but the filing cabinets end up on a different floor. Each file fetch now means a lift ride, and the team fetches 300 files a day, one at a time. Where the analogy breaks: in an office the floors are labelled, but two VMs in different zones look identical in the portal, and nothing tells you the cabinets moved until you count the trips.

#### Architectural answer

**1. Root cause / core challenge**

Lift and shift moves the servers but not the distances between them. The monolith's arithmetic is the whole story: 300 queries × 0.2 ms = 60 ms per page on-premises; 300 × 1 ms or more = at least 300 ms now. The code is identical; each round trip got five times longer, and the page pays for all 300 in series.

The inter-zone part is expected. Learn says Microsoft strives for inter-zone round-trip latency under about 2 ms, and notes that a chatty workload may choose to keep its VMs in one zone. The wave placed the app tier and database in different zones, or as nonzonal VMs that Azure spread across zones, so every query crosses.

The other 39 applications won't all share this cause. Regressions after a lift and shift cluster into a few buckets:

| Bucket | Typical sign |
|---|---|
| Chatty network | Many round trips per transaction; time scales with RTT |
| Left-behind dependency | Calls back on-premises (directory, file shares, a database not yet moved) over the hybrid link |
| Storage latency | SAN cache replaced by network disk; I/O wait up |
| Undersized VM | CPU, bandwidth or disk caps hit at peak |
| Extra hops | Firewall or NVA inserted between tiers |

**2. Production architectural fix**

**Triage the 40.**

1. **Rank by business impact × regression size.** Use revenue or user count for impact and p95 change for size. Fix the top 10 first; some of the 40 may be slower but still inside their SLO.
2. **Classify each with one trace.** For the top transaction of each app, count round trips per dependency and multiply by the observed RTT. If count × RTT explains the regression, it is placement; if not, look at storage, size and hops.
3. **Apply the bucket fix.**
   - Chatty: deploy the app and its database zonally in the same zone, with a standby in a second zone for resilience. Enable accelerated networking. Take NVAs out of intra-application paths.
   - Left-behind dependency: move the dependency (or a replica of it) into Azure, or move the app back until it can travel with its group.
   - Storage or size: change the disk tier or VM size on evidence.
4. **Fix the monolith's code path in parallel.** 300 queries per page is an N+1 pattern; batching into a handful of set-based queries and caching reference data cuts the page to tens of milliseconds wherever it runs.

**The gate for every later wave.**

1. **Baseline before the move.** Record on-premises p50, p95 and p99 for each app's top three transactions, plus round trips per transaction to each dependency.
2. **Latency-sensitivity score.** Round trips per transaction × 2 ms (the inter-zone target) as a worst case. Above an agreed budget (for example 50 ms, illustrative), the app must be placed zonally with its dependencies or remediated before it moves.
3. **Move groups by dependency.** Use Azure Catalyst (formerly Azure Migrate) dependency analysis to build move groups, so an application never travels without the servers it talks to.
4. **Post-move acceptance test.** Replay the baseline transactions in Azure; p95 must be within 10% of the baseline (illustrative), or the wave doesn't cut over.

**Enterprise lever.** The migration factory owns the gate and its tooling; each application owner signs the baseline; the cloud architecture board approves exceptions. A performance regression is a migration defect, fixed out of the wave's remediation budget, not a ticket for the application team to absorb. Success is the share of migrated apps within 10% of baseline, reported per wave.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Zonal placement for chatty apps | Same-zone latency | Zone resilience needs a standby and tested failover |
| Dependency-group waves | No straddled call graphs | Larger, slower waves |
| Pre-move baselines | Regressions caught as defects | Effort per app before every wave |

**Where this stops working:** when an application is chatty and also needs zone-redundant synchronous replication, same-zone placement and zero data loss pull in opposite directions; then the code (fewer round trips) has to change, because placement alone can't satisfy both.

**Edge cases and exceptions:**

- **Zone 1 is not the same place in every subscription.** Azure maps logical zones to physical zones per subscription, so an app VM in zone 1 of one subscription and its database in zone 1 of another may sit in different physical zones. Check the physical mapping before calling two tiers co-located.
- **DNS is a left-behind dependency too.** An app that opens a new connection per query resolves the database name each time; if DNS still forwards to on-premises servers, every lookup crosses the hybrid link. Pool connections and give Azure workloads a resolver in Azure.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add proximity placement groups everywhere?
>
> **Quick answer:** They help only the apps whose regression is round trips between VMs, and they narrow where Azure can place your VMs, which raises the risk of allocation failures. Use them, or simple zonal pinning, for the chatty bucket only, after the trace shows count × RTT is the problem.

> 🔗 **Go deeper:** [Q132. Fourteen hops zigzag across availability zones](#perf-m03/h-q132-fourteen-hops-zigzag-across-availability-zones) · [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times) · [How AetherCorp got there: the migration waves](#az-hub-spoke/h-how-aethercorp-got-there-the-migration-waves)

### Q152. ERP caps flash-sale reservations at 300 TPS

> **Scenario.** An electronics retailer's legacy ERP is the system of record for stock and handles at most 300 reservation transactions a second. Its new Azure storefront expects 9,000 add-to-basket reservations a second at the next console launch. How do you hold reservations in the cloud without overselling, sync them back to the ERP within its ceiling, and what happens to customers when the two systems disagree?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** A console launch will send 30 times more "put this in my basket" requests than the old stock system can handle. If the shop lets the cloud and the old system both hand out the same consoles, it sells stock it doesn't have and disappoints customers on launch day.

**The everyday analogy:** A cricket board selling final-day tickets: instead of phoning head office for every seat, each turnstile gets its own roll of tickets in advance. A turnstile can never sell more than its roll, so the ground can't be oversold, and head office learns the totals every few minutes rather than seat by seat. A gate that runs low asks head office for another roll, or says sold out. Where the analogy breaks: a fan at an empty turnstile has to walk to the next gate, while the reservation gate tries another bucket in microseconds.

#### Architectural answer

**1. Root cause / core challenge**

The demand is 30 times the ERP's ceiling (9,000 ÷ 300), so the ERP can't sit on the reservation path. But it is still the system of record, and other channels (stores, call centre, marketplaces) draw on the same stock. Overselling happens when the cloud and the ERP each believe the same unit is theirs to give.

The way out is to change **what** the cloud reserves. The cloud shouldn't reserve against the ERP's live stock; it should reserve against a **ring-fenced allocation** that the ERP has already handed to the online channel. Inside that allocation the cloud is authoritative, and syncing back becomes bookkeeping, not permission.

It also helps that a console launch has a handful of SKUs, so 9,000 reservations a second collapse to very few writes when aggregated per SKU.

**2. Production architectural fix**

1. **Ring-fence an allocation in the ERP before the launch.** For example 60,000 units across the launch SKUs (illustrative), moved in the ERP from general stock to an online-channel location. One ERP transaction per SKU, done the day before.
2. **Reserve against the allocation in the cloud.** A reservation gate holds per-SKU counters. A single counter at 9,000 decrements a second is a hot key, so split each SKU's allocation into buckets (for example 32) and route each request to a random bucket, trying another when one is empty. Each decrement is atomic and conditional on stock remaining, so a bucket can never go below zero. Every reservation is also appended to Event Hubs as the durable log the counters can be rebuilt from.
3. **Aggregate before the ERP.** A consumer folds reservations, expiries and cancellations into **one net movement per SKU per second**. With 6 launch SKUs, 9,000 reservations a second become about 6 ERP transactions a second.
4. **Write within the ceiling.** Net movements go through Service Bus to a writer capped at, say, 200 TPS (illustrative), leaving a third of the ERP's 300 for stores and back office. Even if aggregation breaks down, the queue absorbs the burst and the ERP never sees more than the cap.
5. **Top up rather than overshoot.** When a SKU's remaining allocation falls below a threshold, the gate asks the ERP for more stock as one transaction. If the ERP has none, the SKU shows sold out; there is no path where the cloud invents stock.
6. **Expire basket holds in the cloud.** Abandoned baskets return units to the buckets after a hold time (illustrative: 10 minutes); the ERP sees only the net.

```mermaid
flowchart LR
    B["Basket service"] --> G["Reservation gate<br/>bucketed SKU counters"]
    G --> E["Event Hubs<br/>reservation log"]
    E --> A["Aggregator<br/>net per SKU per second"]
    A --> Q["Service Bus"]
    Q --> W["ERP writer<br/>capped at 200 TPS"]
    W --> ERP["Legacy ERP<br/>300 TPS ceiling"]
    ERP -.->|"allocation top-up"| G
    W -.->|"commit rejected"| X["Compensation<br/>notify and waitlist"]
```

**When the two systems disagree.** Disagreement now has only two causes: the ERP adjusted the ring-fenced allocation (a damaged-stock write-off, a manual move), or a commit was rejected. Handle it in the customer journey, not in a log file:

- A reservation is shown as **held**, and payment is authorised but not captured, until the ERP commit for that second succeeds, typically within seconds.
- If a commit is rejected, release the **latest** reservations first (last in, first out by timestamp), so the earliest customers keep their units.
- Affected customers get an immediate message, the authorisation is voided, and they go to the top of the restock waitlist.
- Every 5 minutes, check that cloud reserved plus remaining equals the ERP allocation; drift pages the on-call engineer.

**Prove it before launch:** load-test the gate at 1.5× (13,500 reservations a second) with the real SKU mix, and inject an ERP rejection mid-test to exercise compensation.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Ring-fenced allocation | No oversell; ERP off the hot path | Stock stranded online while stores run short |
| Per-SKU per-second netting | 9,000/s becomes single digits | Up to a second of sync lag |
| Hold, then confirm | Honest promise to the customer | A "confirming" state the UX must explain |

**Where this stops working:** when stock is too scarce to ring-fence by channel, for example 2,000 units shared live across stores and online, the allocation model strands units where demand isn't; then you need one shared reservation service that stores also call, which means moving the system of record for stock out of the ERP.

**Edge cases and exceptions:**

- **Bots hold the stock.** Scripts can fill baskets and sit on holds, draining the allocation without buying. Add a per-customer limit, a queue or challenge before the gate, and a shorter hold for accounts with no purchase history.
- **Hold expiry races payment.** The hold expires at 10:00 while the payment authorises at 10:01, and the unit has already been resold. Extend the hold when checkout starts, and check it is still valid before capture, voiding the authorisation if not.

#### Follow-up question and quick answer

> **Follow-up:** The cloud gate's region fails mid-launch. Does the stock disappear?
>
> **Quick answer:** No. The counters are rebuilt from the Event Hubs log, and the ERP still holds the full allocation, so nothing is lost or double-sold. Reservations pause for the minutes the rebuild takes; to go further, split the allocation between two regional gates so each can only sell its share.

> 🔗 **Go deeper:** [Deep dive 3: the inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim) · [Q22. Sneaker drop outruns a single stock row](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row) · [Q60. Checkout waits on an on-premises ERP six times](#perf-m02/h-q60-checkout-waits-on-an-on-premises-erp-six-times)

### Q153. Decomposed feed now fans out to 22 calls

> **Scenario.** A social app split its monolith into 40 services, and a single feed request now fans out to 22 calls. p99 has risen from 300 ms to 1.4 s, serialisation takes 18% of CPU, and in-process calls that cost microseconds now cost milliseconds. How do you decide which boundaries to merge back and which calls to parallelise or precompute, and how do you measure the latency each service boundary costs?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** One big program was split into 40 smaller ones, and building a single feed now takes 22 conversations between them instead of one. Each conversation adds a little delay and a little chance of being slow, so the slowest feeds became nearly five times slower.

**The everyday analogy:** Building one plate at a wedding buffet with 22 counters, one dish each. The plate is ready only when the slowest queue is done, and some counters won't serve until you show them your rice. The fixes: merge counters run by the same cook, send cousins to queue at several counters at once, and pre-plate thalis for the regular guests. Where the analogy breaks: a guest queues at one counter at a time, while a service can call many at once, so parallel calls hide the depth but never the slowest queue.

#### Architectural answer

**1. Root cause / core challenge**

Three effects stack.

- **Tail amplification.** If a request waits for 22 calls and each has a 1% chance of being slow, the chance that at least one is slow is 1 − 0.99^22, about 20%. The feed's p80 now inherits every dependency's p99.
- **Depth.** Some calls depend on others (fetch the follow list, then the posts, then their authors, then counters). Each sequential level adds its own tail, so the critical path is longer than any single call.
- **The boundary tax.** Each hop pays serialisation on both sides, a network round trip (sub-millisecond within a zone, up to about 2 ms across zones), connection-pool queueing and, with a mesh, two sidecar traversals. That 18% of CPU on serialisation also means fewer requests per core and more queueing at peak.

A function call that took microseconds now costs a millisecond or more, and the feed makes 22 of them, some in series.

**How to measure the cost of each boundary.** Trace every feed request with OpenTelemetry and tail-sample the slow ones. For each edge, the **boundary cost is the client span minus the matching server span**: everything the hop adds beyond the work itself. Then find the critical path through each slow trace.

```kusto
// shape only - check column names in your workspace
let deps = AppDependencies | where TimeGenerated > ago(1h)
    | project OperationId, Id, Target, ClientMs = DurationMs;
let reqs = AppRequests | where TimeGenerated > ago(1h)
    | project OperationId, ParentId, AppRoleName, ServerMs = DurationMs;
deps
| join kind=inner reqs
    on $left.OperationId == $right.OperationId, $left.Id == $right.ParentId
| extend BoundaryMs = ClientMs - ServerMs
| summarize calls = count(), p50 = percentile(BoundaryMs, 50),
    p99 = percentile(BoundaryMs, 99) by AppRoleName
| order by p99 desc
```

**2. Production architectural fix**

1. **Build the decision table from the traces.** For each edge record: calls per feed request, bytes per call, whether it is on the critical path, and its boundary cost at p99. Add two non-latency columns: do the two services always deploy together, and does one team own both?
2. **Merge back where the boundary buys nothing.** Candidates are edges with many calls per request, on the critical path, between services owned by one team that deploy together and scale together. Typical examples are thin entity services (post metadata, author card, counters) carved out of one data model. Merging them turns several network hops into function calls.
3. **Parallelise what stays remote.** Calls with no data dependency go out concurrently under one deadline. Replace per-item calls with batch endpoints: fetch 50 posts in one call, not 50 calls.
4. **Precompute the rest.** Materialise each user's candidate feed and fully hydrated post views at write time for most users (fan-out on write), with fan-out on read for celebrity accounts. The read path then becomes about 4 calls: timeline, hydrated posts, viewer-specific state and ranking.
5. **Cut the serialisation tax.** Use a binary protocol such as gRPC with Protobuf for internal hops, pass payloads through untouched instead of deserialising and re-serialising, and in .NET use `System.Text.Json` source generation for the JSON that remains.
6. **Guard the tail that remains.** Give each remaining call a deadline from the request's budget, hedge idempotent reads after their p95, and return a partial feed rather than wait for a straggler.
7. **Guardrail.** A per-request budget: at most 6 remote calls on the feed's critical path, with the trace-based report run in CI against a recorded load test.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Merge services | Removes hops and serialisation | Larger deployable; one team coordinates releases |
| Batch and parallelise | Fewer round trips; depth shrinks | New batch APIs; one slow item can delay a batch |
| Precompute views | Read path becomes cheap | Write amplification and storage; staleness |

**Where this stops working:** merging fails when two services genuinely scale or fail differently, for example a GPU ranking service and a CPU hydration service; keep that boundary, and pay for it once per request with a batch call.

**Edge cases and exceptions:**

- **Independent sampling breaks the join.** If client and server services sample traces independently, many client spans have no matching server span, and the inner join silently drops them. Use parent-based sampling so both sides keep the same traces.
- **Batch calls meet message size caps.** Folding 50 per-item calls into one can push a response past the gRPC stack's default maximum message size, which fails rather than slows. Bound the batch by bytes as well as by count, and page large results.

#### Follow-up question and quick answer

> **Follow-up:** Isn't merging services a step back from microservices?
>
> **Quick answer:** Service boundaries exist for team autonomy and independent scaling, not for their own sake. If two services always ship together, scale together and are called together, the boundary costs latency and buys nothing. Merging them is just fixing a cut made in the wrong place.

> 🔗 **Go deeper:** [Fan-out amplification](#sd-case-news-feed/h-fan-out-amplification) · [Q103. Sixty-four services on the critical path of one post](#perf-m02/h-q103-sixty-four-services-on-the-critical-path-of-one-post) · [Q192. Eighty-shard fan-out turns p99 into p50](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50)

### Q154. Offloading balance enquiries from the mainframe

> **Scenario.** A bank wants to offload balance and transaction enquiries, 70% of its mainframe transaction volume, to a cloud read model fed by change data capture, cutting capacity charges by a forecast 30%. At month-end peaks the capture lag reaches 4 s, and the conduct regulator expects customers to see an accurate available balance. What may the read model serve, what must still go to the mainframe, and how do you prove the business case survives the lag?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** The bank wants most balance lookups answered by a cheaper cloud copy of its data, but the copy can run seconds behind, so a customer who just paid a bill may see the wrong amount available. And the saving needs the mainframe's busiest hours to get quieter, exactly when the copy lags most.

**The everyday analogy:** A railway station's departure board is a copy of the signalling system, a few seconds behind. It's perfect for planning, but the platform guard checks the live signal before waving a train out. Where the analogy breaks: the station doesn't pay for its signaller by the busiest four hours of the month; the bank pays for its mainframe that way, so moving readers saves money only if they move at the peak.

#### Architectural answer

**1. Root cause / core challenge**

Two separate problems hide in this scenario.

**Correctness.** A read model fed by CDC is always behind the mainframe by the capture lag. "Available balance" is the riskiest number a bank shows: it includes pending card authorisations, holds and same-day payments, and customers act on it. A 4-second lag is harmless for last month's statement and harmful for the balance a customer checks straight after paying a bill.

**Economics.** Mainframe software is commonly billed on the **monthly peak rolling four-hour average** of capacity used (sub-capacity pricing), though some contracts bill total consumption instead; check yours. On a peak-based contract, the bill is set by the busiest four hours of the month, which for a bank is usually month-end. If the read model's lag forces enquiries back to the mainframe exactly then, the peak barely moves and the forecast 30% saving evaporates, even if 70% of enquiries are offloaded on an average day. The CDC capture process also runs on the mainframe and adds to that peak.

**Worked example:** say the month-end peak four-hour average is 1,000 capacity units, of which enquiries use 350 (illustrative). Offload all of them and the peak falls to 650, a 35% cut. If lag pushes 40% of month-end enquiries back to the mainframe (140 units) and the capture process adds 30, the peak is 650 + 140 + 30 = 820: an 18% saving, not the forecast 30%.

**2. Production architectural fix**

1. **Classify every enquiry by what it is used for.**

| Read model may serve | Must still go to the mainframe |
|---|---|
| Transaction history, statements and search | Any balance check used for a decision: payments, transfers, overdraft limits |
| Ledger (booked) balance, shown with an "as at" time | Available balance in the seconds after the customer's own transaction |
| Available balance when the account is quiet and the read model is fresh | Accounts with in-flight holds or disputes the read model can't see |
| Analytics, insights and spending categories | Anything when the freshness watermark is breached |

2. **Make freshness measurable per read.** The read model records, for each account, the mainframe commit position it has applied, plus a global watermark. Every response carries an "as at" timestamp, and the channel shows it.
3. **Read your own writes.** When a customer makes a payment in a digital channel, the session holds the commit position returned by the mainframe. Their balance reads go to the mainframe until the read model's watermark passes that position, usually within a few seconds.
4. **Degrade by rule, not by accident.** If the watermark lag exceeds a threshold (for example 2 s, illustrative), the read model keeps serving history and statements but routes available-balance reads for recently active accounts to the mainframe, under an admission limit so the fallback can't itself set a new peak.
5. **Attack the month-end lag at its source.** Split end-to-end lag into capture, transport and apply. Month-end lag is usually apply-side, so partition the apply by account number to run in parallel while keeping per-account order, and size the read store for month-end write volume rather than average.
6. **Prove the business case at the peak, not on average.** Model the four-hour window at month-end: enquiries offloaded minus fallbacks, plus the capture process's own consumption. Then run one month-end with the read model serving live in a pilot segment and measure the actual peak. The business case is approved on that measured peak, not the forecast.

**Enterprise lever.** Define "accurate available balance" with compliance and the conduct risk owner as a written standard: a maximum staleness, an "as at" disclosure and the rules for read-your-writes. Take it to the architecture board and the risk committee, and give the regulator-facing evidence (freshness metrics, fallback rates) a monthly report. The CIO owns the business case; success is the measured month-end peak reduction and zero complaints attributable to stale balances.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Serve only quiet, fresh accounts from the read model | Accuracy defensible to the regulator | Lower offload at exactly the busiest times |
| Read-your-writes routing | Customer sees their own payment at once | Session state and mainframe reads after every action |
| Parallel apply | Month-end lag falls | Ordering logic per account to build and test |

**Where this stops working:** if the contract bills total consumption rather than peak, the business case improves; but if the month-end peak is driven by batch rather than enquiries, offloading enquiries moves the peak very little, and the saving has to come from rescheduling or modernising the batch instead.

**Edge cases and exceptions:**

- **Read-your-writes protects the person, not the account.** A partner's card payment on a joint account isn't in your session. Key the quiet-account rule on the account's own applied position, not on the session's.
- **Card holds may not be in the core ledger.** Pending card authorisations often live in a separate authorisation system, so CDC from the core ledger alone gives a wrong available balance even with zero lag. Feed the holds in too, or don't serve available balance from the read model.

#### Follow-up question and quick answer

> **Follow-up:** Why not just show every balance from the read model with an "as at" timestamp and let customers judge?
>
> **Quick answer:** Because customers act on the available balance, and a 4-second-old figure right after their own payment looks wrong and can drive a duplicate payment or an unarranged overdraft. A timestamp is fine for history and quiet accounts; after a customer's own action, read-your-writes routing is the honest answer.

> 🔗 **Go deeper:** [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips) · [Q531. Regulated tariff freshness beyond CDC lag](#sa-m11/h-q531-regulated-tariff-freshness-beyond-cdc-lag) · [Q135. Eleven sequential mainframe calls per authorisation](#perf-m03/h-q135-eleven-sequential-mainframe-calls-per-authorisation)

### Q155. Half-migrated call graph straddles two sites

> **Scenario.** A social network is leaving its own two data centres for Azure over 18 months. Halfway through, services have been split between sites by team rather than by call pattern, and the feed path now crosses the 9 ms hybrid link up to 30 times per request, pushing p99 from 280 ms to 900 ms and saturating the link at peak. How do you resequence the migration by call-graph affinity, and what do you do about the services already split?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** Halfway through leaving its own data centres, a social network moved services by which team owned them, not by which services talk to each other. Now one feed request bounces between the old site and the cloud up to 30 times, and the link between them is jammed at peak. Feeds are three times slower.

**The everyday analogy:** A restaurant moving to new premises across the road over 18 months, moving chefs by seniority. The sous-chefs are in the new kitchen and the pastry section is still in the old one, so every dessert crosses the road with a single waiter, and at Friday rush the zebra crossing jams. Where the analogy breaks: the waiter's walk is the same every time, whereas a saturated link gets slower the more you use it, so each extra crossing also slows every other one.

#### Architectural answer

**1. Root cause / core challenge**

The migration plan followed the org chart; latency follows the call graph. Thirty crossings of a 9 ms link cost 270 ms if they happen in series, before any queueing. That explains much of the 620 ms rise. The rest is the link itself: at peak it is saturated, so packets queue and drop, and every retransmission adds a timeout to the tail.

The two problems feed each other. Chatty cross-site calls fill the link, and a full link makes each crossing slower. Sequencing by team guarantees this halfway point, because teams own services that call each other constantly.

```mermaid
flowchart LR
    subgraph DC["Own data centre"]
        FA["Feed assembly"]
        PS["Post store"]
    end
    subgraph AZ["Azure region"]
        RK["Ranking"]
        GR["Social graph"]
    end
    FA -->|"12 calls per request"| RK
    RK -->|"10 calls"| PS
    FA -->|"8 calls"| GR
```

**How to prove it:** from distributed traces (or flow logs where tracing is missing), build a weighted call graph: calls per feed request and bytes per call on every edge, tagged by site. Sum the cut edges per request; that number, multiplied by 9 ms, should match the latency rise.

**2. Production architectural fix**

**For the services already split (weeks, not months):**

1. **Relieve the link.** If the hybrid link is ExpressRoute, an in-place bandwidth increase succeeds only if the physical port has capacity, and bandwidth can't be reduced later without a new circuit. The second link can carry extra traffic only temporarily; Learn says it isn't guaranteed and shouldn't carry sustained load. Treat this as breathing room, not the fix.
2. **Collapse chatty crossings at the boundary.** Put an aggregator on the far side of the busiest edges, so feed assembly makes one call to "ranking plus post hydration" instead of 22. Batch per-item calls into batch requests.
3. **Replicate read-mostly data to the side that reads it.** A read replica or cache of the post store in Azure turns 10 crossings into local reads, with CDC keeping it current.
4. **Move stragglers, in either direction.** For each tight cluster, moving the one or two services still on the wrong side is usually faster than re-engineering the calls. Occasionally moving one back is the cheapest temporary fix.

**Resequence the rest by affinity:**

1. **Cluster the call graph.** Group services by edge weight (calls × bytes on the hot path), using community detection or a minimum-cut heuristic; data stores belong to the cluster of their heaviest callers.
2. **Order the waves by cut size.** Each wave moves a whole cluster, choosing next the cluster whose move most reduces the cross-site calls left on tier-1 paths.
3. **Set a crossing budget.** No wave may leave a tier-1 path with more than 3 crossings per request (3 × 9 ms is about 27 ms, illustrative), checked against traces in a pre-move rehearsal.

**Enterprise lever.** The migration steering group owns the wave plan, and the call-graph map becomes its primary input; team dates follow clusters, not reporting lines. The chief architect owns the crossing budget, the network lead owns link utilisation, and success is measured weekly as crossings per feed request, link utilisation at peak and feed p99 against the pre-migration 280 ms.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Boundary aggregator | Many crossings become one | A temporary service to build and later delete |
| Read replicas across the link | Local reads, less link traffic | Replication lag and consistency rules |
| Cluster-based waves | Latency stays flat through migration | Teams move on the graph's timetable, not their own |

**Where this stops working:** when a tightly coupled cluster includes a component that can't move for months, such as a licensed appliance or regulated data store, affinity sequencing can't avoid the cut; then the boundary must become asynchronous or the component must be replaced before the cluster moves.

**Edge cases and exceptions:**

- **Shared plumbing is everyone's neighbour.** DNS, directory services and logging agents are called by every service and won't fall neatly into one cluster. Run them on both sides first, or every wave keeps a hidden crossing.
- **Bytes and latency are different budgets.** An asynchronous analytics export may add no latency to the feed but still fill the link at peak. Weight edges for link capacity as well as critical-path latency, and schedule or throttle bulk flows away from peak.

#### Follow-up question and quick answer

> **Follow-up:** Why not just finish the migration faster, so the half-way state ends sooner?
>
> **Quick answer:** Speed doesn't help if the remaining waves are still sequenced by team: each one creates new cuts as it removes old ones. Halving the duration halves the pain only if each wave moves whole clusters; otherwise you are fast and slow at the same time.

> 🔗 **Go deeper:** [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times) · [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Q153. Decomposed feed now fans out to 22 calls](#perf-m03/h-q153-decomposed-feed-now-fans-out-to-22-calls)

### Q156. Nightly price import hits the log-rate ceiling

> **Scenario.** A retailer moved its pricing database from on-premises SQL Server to Azure SQL Hyperscale. The nightly import of 40 million price rows took 1.5 hours on-premises and now takes 6, with waits that point to log-rate governance, so the morning price publish is late. Why does a bulk load that was disk-bound become log-bound, and how would you redesign the load and its batching?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** A nightly job that loads 40 million prices now takes four times longer since the database moved to the cloud, so the morning price update is late. The cloud database records every change in full in its journal, and it limits how fast that journal can be written. The load has to write far less, not just faster.

**The everyday analogy:** A land registry office where a clerk must record every page you file, and the office lets the clerk stamp only so many pages a minute. At your old office you filed one summary note for a box of 40 million receipts; here every receipt gets its own stamp. And you're re-filing every unchanged receipt, plus a copy for each index card. Where the analogy breaks: a clerk would refuse a duplicate, but the database happily logs a row rewritten with identical values, so the waste stays invisible until you measure log bytes per row.

#### Architectural answer

**1. Root cause / core challenge**

On-premises, the import almost certainly ran with **minimal logging**: simple or bulk-logged recovery, a table lock and an empty or heap target, so the log recorded page allocations rather than rows. The bottleneck was writing data pages to disk.

Azure SQL Database supports only the full recovery model and doesn't support minimal logging in bulk import, so every row, and every index entry, is fully logged. Then the log is **governed**: a Hyperscale database's log generation is capped at 100 MiB/s on standard-series hardware and 150 MiB/s on premium-series, whatever the vCore count. Above that, the log service can throttle further if a page server or replica falls behind.

Now check the arithmetic, because it shows the cap isn't the whole story. Six hours at 100 MiB/s is about 2 TiB of log, or roughly 54 KB per row for 40 million rows. A price row is a few hundred bytes. So either the load isn't at the cap most of the time, or it writes each row many times over. Typical culprits:

- a `DELETE` of all rows instead of `TRUNCATE`, logging every deleted row;
- several nonclustered indexes, each logged per row;
- a row-by-row `MERGE` that rewrites unchanged rows, or triggers and history tables;
- a random clustered key causing page splits, each logged;
- index rebuilds after the load, which are fully logged too.

**How to prove it:**

```sql
-- shape only - check the current docs
SELECT primary_max_log_rate FROM sys.dm_user_db_resource_governance
WHERE database_id = DB_ID();
SELECT TOP (60) end_time, avg_log_write_percent
FROM sys.dm_db_resource_stats ORDER BY end_time DESC;
SELECT wait_type, wait_time_ms FROM sys.dm_os_wait_stats
WHERE wait_type IN ('LOG_RATE_GOVERNOR', 'WRITELOG')
   OR wait_type LIKE 'RBIO_RG%';
```

`LOG_RATE_GOVERNOR` means the cap; `RBIO_RG_*` waits mean a lagging component is throttling you, and `sys.dm_hs_database_log_rate()` names it. Then measure log bytes per row on a 100,000-row sample batch (`sys.dm_tran_database_transactions`).

**2. Production architectural fix**

1. **Load only what changed.** Most prices don't change every night. Land the 40 million rows in `tempdb`, which is minimally logged, compute a hash per row and compare with the current table, and apply only changed rows. At 5% changed (illustrative), that is 2 million rows.
2. **Make each logged row cheap.** Replace delete-and-reload with updates and inserts of changed rows; drop indexes nothing reads; use an ever-increasing clustered key so inserts append rather than split; consider page compression, which Learn lists as a way to reduce the log rate needed (at some CPU cost).
3. **Batch for throughput, not for comfort.** Commit in batches of 10,000–100,000 rows so log flushes are large and few, and run a few parallel streams until `avg_log_write_percent` approaches 100. Beyond that point, more parallelism just queues on the governor.
4. **Protect the publish with a switch.** Apply changes to a staging copy and switch it in, or publish from a version column, so readers see one consistent price set and a late run never shows half-updated prices.
5. **Remove self-inflicted throttling.** Size HA and named replicas at least as large as the primary so their redo keeps up and doesn't trigger `RBIO_RG_REPLICA` waits.
6. **Buy headroom only after the redesign.** Premium-series raises the cap to 150 MiB/s, 50% more, but it can't fix a load that writes 54 KB per row.

**Illustrative result:** 2 million changed rows × about 1 KB of log each, with two indexes, is about 2 GB, or under a minute at the cap. Even all 40 million rows at that efficiency would take about 7 minutes. The target is minutes, not hours.

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Delta load via `tempdb` | Log volume falls by the share unchanged | Hash comparison logic and `tempdb` sizing |
| Fewer indexes and compression | Fewer, smaller log records | Some queries slower; more CPU |
| Premium-series hardware | 50% more log rate | Higher price; doesn't fix waste |

**Where this stops working:** if the business needs every price rewritten nightly (for example a full repricing run) and the volume keeps growing, one primary's log rate is a hard wall; then stream price changes through the day so there is no nightly burst, or shard the price book across databases.

**Edge cases and exceptions:**

- **Columnstore changes the batch rule.** If the price table is a clustered columnstore, bulk batches of at least 102,400 rows go straight into compressed rowgroups with much less log, while smaller batches go to the delta store fully logged. Size batches above that threshold.
- **The night everything changes.** A VAT change touches every price, so the 5% delta becomes 100%. Stage it as a daytime run or split it over nights by category.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop all the indexes before the load and rebuild them afterwards, as you did on-premises?
>
> **Quick answer:** On-premises the rebuild could be minimally logged; in Azure SQL it is fully logged, so you pay for the index twice: once to rebuild it and once in the time it was missing. Keep only the indexes you need and load into them.

> 🔗 **Go deeper:** [Q561. Log rate ceiling throttles a call-record loader](#sa-m12/h-q561-log-rate-ceiling-throttles-a-call-record-loader) · [The transaction log: the ledger](#db-storage-internals/h-the-transaction-log-the-ledger) · [Q157. Designer drop exhausts SQL log throughput first](#perf-m04/h-q157-designer-drop-exhausts-sql-log-throughput-first)

> **Mini-challenge:** A bank's migration programme proposes wave 1: move the mortgage-servicing web tier to Azure and leave its database on-premises for six months, behind a hybrid link with 9 ms round trips. The account page makes 120 sequential SQL queries at 0.3 ms each today. To de-risk the new payoff-quote service, a strangler facade will also call the legacy system synchronously on every request and compare answers. Spot both flaws and redraw the wave.

<details><summary>Answer</summary>

Flaw one is count × distance, as in [Q151](#perf-m03/h-q151-migration-wave-regresses-one-app-in-three): 120 × 0.3 ms = 36 ms of database time today becomes 120 × 9 ms = **1,080 ms** once every query crosses the link. That's an extra second per page with identical code. Flaw two: a synchronous compare adds the legacy call's p99 to every request for the life of the migration ([Q150](#perf-m03/h-q150-strangler-facade-adds-140-ms-for-18-months)).

Redraw it. Move the web tier and its database together as one move group. Set a crossing budget per tier-1 path, for example 3 crossings, or 27 ms at 9 ms each ([Q155](#perf-m03/h-q155-half-migrated-call-graph-straddles-two-sites)), and cut the wave over only if replayed p95 is within 10% of the on-premises baseline. In parallel, batch the 120 queries: that N+1 pattern is slow anywhere. In the facade, reconcile asynchronously through an outbox, and keep a synchronous compare only for payoff quotes, because a wrong figure used to close a loan can't be fixed minutes later.

</details>

## Check your understanding

1. **On salary day a neobank's API tier scales from 20 to 140 pods on CPU. What saturates first, and how would you show it?**

<details><summary>Answer</summary>

The ledger database, not the pods. At about 60 pods it reaches its concurrency limit, and every extra pod adds connections and lock waits on hot rows, such as settlement accounts, instead of work. Plot transactions a second, active sessions, lock waits and pool waits against pod count: throughput flattens near 60 pods while waits climb and p99 jumps from 120 ms to 3 s ([Q127](#perf-m03/h-q127-salary-day-pods-outscale-the-ledger-database)).

</details>

2. **A rehosted COBOL posting job used to finish in about 1.1 hours and now takes about 6.7, with no code change. What is the limiting resource?**

<details><summary>Answer</summary>

Per-I/O latency on a serial step. Elapsed time is I/O count × latency per I/O: 20 million synchronous checkpoint writes at 0.2 ms is about 1.1 hours, and at 1.2 ms about 6.7 hours. A bigger VM runs the same round trips at the same latency. Fix it with sub-millisecond disks, bigger blocks, longer checkpoint intervals and restored parallelism ([Q149](#perf-m03/h-q149-rehosted-cobol-batch-overruns-the-night)).

</details>

3. **Two payment regions sit 11 ms apart behind Front Door. What happens if you raise the origin group's latency sensitivity from 0 ms to 20 ms to stop customers flapping?**

<details><summary>Answer</summary>

Flapping gets worse. Both regions now sit inside the acceptable band for almost everyone, so Front Door spreads requests between them by weight, and customers switch region on every request instead of a few times an hour. Caches and pools stay half-cold in both. Sensitivity needs affinity alongside it: give each customer a home region, sent as a header and matched by a rule set to a priority origin group ([Q106](#perf-m03/h-q106-payments-traffic-flaps-between-two-near-regions)).

</details>

4. **A video platform archives every clip older than 30 days. What happens if a news story resurfaces 500 old clips in the same hour?**

<details><summary>Answer</summary>

Most of them can't play for hours. Archive is offline: a blob must be rehydrated before anyone can read it, and high-priority retrieval is capped at 10 GiB per storage account per hour, shared by every blob, with no guaranteed time. One trending clip fits; 500 don't. Any blob that leaves archive inside 180 days also pays early deletion. Keep the poster, first segments and a mid-bitrate rendition online, and archive only high-bitrate renditions and masters ([Q148](#perf-m03/h-q148-old-clips-go-viral-from-the-archive-tier)).

</details>

5. **A drop takes an AKS checkout from 2,000 to 100,000 RPS in under a minute, and new nodes take four to six minutes. Would you choose Node Auto Provisioning, or pre-scaled pools plus placeholder pods? Why?**

<details><summary>Answer</summary>

Pre-scaled pools plus placeholders. Node Auto Provisioning chooses better VM sizes and packs nodes well, but it still creates VMs after pods go pending, so it can't beat a ramp that's over in a minute. Raise the node pool and HPA minimums 30 minutes before the drop, and keep placeholder pods at a priority between -10 and 0 so real pods pre-empt them instantly. Deallocate scale-down mode restarts parked nodes with images cached ([Q115](#perf-m03/h-q115-slow-node-start-up-meets-a-flash-sale-drop)).

</details>

6. **Fraud scoring takes 38 ms on CPU. A GPU running a richer model takes 9 ms but needs 3.2 times the compute. Would you move every authorisation to the GPU?**

<details><summary>Answer</summary>

Not by default. Price the outcome per million authorisations: extra compute, plus about 1.5 times peak across three zones for resilience, against extra fraud caught at a **fixed** decline rate. Try the cheap path in parallel, since quantisation and precomputed features can bring the CPU model to about 20 ms. If the richer model wins, consider a cascade: the fast model scores everything, and only the riskiest 5–10% (illustrative) go to the rich one ([Q147](#perf-m03/h-q147-is-29-ms-of-fraud-latency-worth-triple-cost)).

</details>

7. **A scoring instance completes 200 requests a second at its target CPU, and its platform allows 40 requests in flight on it. How long does each request spend in the instance, and what would you change to fit a 150 ms p99.9 budget?**

<details><summary>Answer</summary>

Little's law: time in system = requests in flight ÷ throughput = 40 ÷ 200 = 0.2 s, or **200 ms**, over budget before any network time. Lower the per-instance concurrency to the knee of the latency curve. At 6 in flight, 6 ÷ 200 = **30 ms**. Then size the instance count from peak throughput per instance at that concurrency, not from the platform's default ([Q114](#perf-m03/h-q114-fraud-model-load-outruns-the-lunchtime-burst)).

</details>

8. **A feed request waits for 15 downstream calls, each with a 1% chance of being slower than its own p99. What share of feed requests meets at least one slow call?**

<details><summary>Answer</summary>

1 − 0.99^15 ≈ 1 − 0.86 = **14%**, about one feed request in seven. So the feed's p86 already inherits its dependencies' worst 1%. Cut the count by merging thin entity services and batching per-item calls, give each remaining call a deadline from the request's budget, hedge idempotent reads after their p95, and return a partial feed rather than wait for a straggler ([Q153](#perf-m03/h-q153-decomposed-feed-now-fans-out-to-22-calls)).

</details>

> **Module 3 is complete.** The answers continue in [Module 4 answers](#perf-m04).

## Sources

- [Front Door caching: object chunking, query strings, cache expiry, request headers not forwarded](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [Front Door traffic routing methods: latency sensitivity, weights, session affinity](https://learn.microsoft.com/en-us/azure/frontdoor/routing-methods)
- [Front Door routing architecture: unicast PoP selection at DNS time](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-routing-architecture)
- [Front Door rule set actions: route configuration override and cache key](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-rules-engine-actions)
- [Front Door rule set match conditions: request header, cookies, device type](https://learn.microsoft.com/en-us/azure/frontdoor/rules-match-conditions)
- [Azure Functions Flex Consumption plan: instance sizes, always ready, scale curve, 30-second initialisation timeout, storage mounts](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan)
- [Azure Functions concurrency: Flex HTTP concurrency defaults by instance size](https://learn.microsoft.com/en-us/azure/azure-functions/functions-concurrency)
- [Azure Web PubSub geo-replication: Premium replicas, Traffic Manager routing, 90-second DNS TTL, eight replicas](https://learn.microsoft.com/en-us/azure/azure-web-pubsub/howto-enable-geo-replication)
- [Azure Web PubSub service internals: groups, 1 MB message limit](https://learn.microsoft.com/en-us/azure/azure-web-pubsub/concept-service-internals)
- [Azure Web PubSub reliable clients: ack IDs, sequence IDs and recovery](https://learn.microsoft.com/azure/azure-web-pubsub/howto-develop-reliable-clients)
- [Azure subscription and service limits: Web PubSub connections per unit and units per instance](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Azure Container Apps scaling: limits, polling interval, scale-up step rule](https://learn.microsoft.com/en-us/azure/container-apps/scale-app)
- [Azure Container Apps revisions: scale rules are revision-scope changes](https://learn.microsoft.com/en-us/azure/container-apps/revisions)
- [Azure Container Apps billing: idle rate for minimum replicas](https://learn.microsoft.com/en-us/azure/container-apps/billing)
- [Azure Container Apps jobs: manual, scheduled and event-driven jobs, parallelism](https://learn.microsoft.com/en-us/azure/container-apps/jobs)
- [AKS Scale-down Mode: Deallocate, disk-only billing, cached images](https://learn.microsoft.com/en-us/azure/aks/scale-down-mode)
- [AKS Artifact Streaming: prerequisites and limitations](https://learn.microsoft.com/en-us/azure/aks/artifact-streaming)
- [AKS Artifact Streaming overview](https://learn.microsoft.com/en-us/azure/aks/artifact-streaming-overview)
- [AKS performance and scaling best practices: pause-pod overprovisioning](https://learn.microsoft.com/en-us/azure/aks/best-practices-performance-scale)
- [AKS cluster autoscaler overview: PriorityClass cut-off and backoff](https://learn.microsoft.com/en-us/azure/aks/cluster-autoscaler-overview)
- [Azure Blob Storage scalability and performance targets](https://learn.microsoft.com/en-us/azure/storage/common/scalability-targets-standard-account)
- [EPC: SEPA Instant Credit Transfer scheme (10-second maximum execution time)](https://www.europeanpaymentscouncil.eu/what-we-do/sepa-instant-credit-transfer)
- [MDN: HTTP client hints, Accept-CH and Vary](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Client_hints)
- [Standby pools for Virtual Machine Scale Sets](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/standby-pools-overview)
- [VM hibernation overview](https://learn.microsoft.com/en-us/azure/virtual-machines/hibernate-resume)
- [JEP 515: Ahead-of-Time Method Profiling](https://openjdk.org/jeps/515)
- [Azure Functions warmup trigger](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-warmup)
- [Credential chains in Azure Identity for .NET](https://learn.microsoft.com/en-us/dotnet/azure/sdk/authentication/credential-chains)
- [Key Vault references for App Service and Functions](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references)
- [On-demand capacity reservation](https://learn.microsoft.com/en-us/azure/virtual-machines/capacity-reservation-overview)
- [Capacity reservation groups for AKS node pools](https://learn.microsoft.com/azure/aks/use-capacity-reservation-groups)
- [AKS cluster autoscaler and profile settings](https://learn.microsoft.com/en-us/azure/aks/cluster-autoscaler)
- [Kubernetes Horizontal Pod Autoscaling](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [Predictive autoscale for VM scale sets](https://learn.microsoft.com/en-us/azure/azure-monitor/autoscale/autoscale-predictive)
- [Azure Quota Groups](https://learn.microsoft.com/en-us/azure/quotas/quota-groups)
- [KEDA Apache Kafka scaler](https://keda.sh/docs/2.18/scalers/apache-kafka/)
- [Kafka consumer rebalance protocol (KIP-848)](https://kafka.apache.org/41/operations/consumer-rebalance-protocol/)
- [Apache Kafka 4.0.0 release announcement](https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/)
- [Azure Load Testing fail criteria](https://learn.microsoft.com/en-us/azure/load-testing/how-to-define-test-criteria)
- [AKS cost analysis add-on](https://learn.microsoft.com/en-us/azure/aks/cost-analysis)
- [Azure Firewall performance](https://learn.microsoft.com/en-us/azure/firewall/firewall-performance)
- [Azure Firewall monitoring data reference: Latency Probe](https://learn.microsoft.com/en-us/azure/firewall/monitor-firewall-reference)
- [Azure Firewall prescaling](https://learn.microsoft.com/en-us/azure/firewall/prescaling)
- [Azure Firewall pricing](https://azure.microsoft.com/en-us/pricing/details/azure-firewall/)
- [Azure Private Link pricing](https://azure.microsoft.com/en-us/pricing/details/private-link/)
- [What are Azure availability zones](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview)
- [Kubernetes Service: traffic distribution control](https://kubernetes.io/docs/concepts/services-networking/service/)
- [Kubernetes virtual IPs: traffic distribution and overload](https://kubernetes.io/docs/reference/networking/virtual-ips/)
- [Kubernetes topology aware routing](https://kubernetes.io/docs/concepts/services-networking/topology-aware-routing/)
- [Routing preference in Azure](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/routing-preference-overview)
- [Azure Multicloud Interconnect GA with AWS (Azure Updates mirror)](https://mc.merill.net/message/AZ579766)
- [AWS Interconnect multicloud with Azure, preview announcement](https://aws.amazon.com/about-aws/whats-new/2026/08/aws-announces-AWS-interconnect-multicloud-microsoft-azure-preview/)
- [DORA summary (EUR-Lex)](https://eur-lex.europa.eu/EN/legal-content/summary/digital-operational-resilience-for-the-financial-sector.html)
- [ExpressRoute FastPath](https://learn.microsoft.com/en-us/azure/expressroute/about-fastpath)
- [Blob Storage scalability targets and block sizes](https://learn.microsoft.com/en-us/azure/storage/blobs/scalability-targets)
- [Put Block From URL](https://learn.microsoft.com/en-us/rest/api/storageservices/put-block-from-url)
- [Azure SQL Database failover groups](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db)
- [Azure Cosmos DB global distribution](https://learn.microsoft.com/en-us/azure/cosmos-db/distribute-data-globally)
- [Cost Management tag inheritance](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/enable-tag-inheritance)
- [Cosmos DB autoscale throughput](https://learn.microsoft.com/en-us/azure/cosmos-db/provision-throughput-autoscale)
- [Cosmos DB: choose manual or autoscale](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-choose-offer)
- [Cosmos DB: scaling provisioned throughput best practices](https://learn.microsoft.com/en-us/azure/cosmos-db/scaling-provisioned-throughput-best-practices)
- [Reservation exchanges and refunds](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/exchange-and-refund-azure-reservations)
- [Savings plan versus reservations](https://learn.microsoft.com/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation)
- [Cobalt 100 VMs generally available](https://azure.microsoft.com/en-us/blog/azure-cobalt-100-based-virtual-machines-are-now-generally-available/)
- [Cobalt 200 VMs now available](https://azure.microsoft.com/en-us/blog/azure-cobalt-200-vms-now-available-proven-on-real-workloads-and-built-for-the-agentic-era/)
- [Arm64 node pools in AKS](https://learn.microsoft.com/en-us/azure/aks/use-arm64-vms)
- [Hyperscale architecture](https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-architecture)
- [Single database vCore resource limits (Hyperscale log rate, write IO latency)](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-vcore-single-databases)
- [Performance diagnostics in Hyperscale (log rate waits)](https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-performance-diagnostics)
- [Resource management in Azure SQL Database (log rate governance)](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-logical-server)
- [Blob rehydration from the archive tier](https://learn.microsoft.com/en-us/azure/storage/blobs/archive-rehydrate-overview)
- [Access tiers for blob data](https://learn.microsoft.com/en-us/azure/storage/blobs/access-tiers-overview)
- [Blob smart tier](https://learn.microsoft.com/en-us/azure/storage/blobs/access-tiers-smart)
- [Blob lifecycle management overview](https://learn.microsoft.com/en-us/azure/storage/blobs/lifecycle-management-overview)
- [VM network throughput and flow limits](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-machine-network-throughput)
- [Azure Advisor VM right-sizing recommendations](https://learn.microsoft.com/en-us/azure/advisor/advisor-cost-recommendations)
- [Kubernetes 1.35: in-place pod resize graduates to stable](https://kubernetes.io/blog/2025/12/19/kubernetes-v1-35-in-place-pod-resize-ga/)
- [About Azure Catalyst (formerly Azure Migrate)](https://learn.microsoft.com/en-us/azure/migrate/migrate-services-overview)
- [Managed disk types (Ultra Disk, Premium SSD v2 latency and caching)](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-types)
- [ExpressRoute FAQ (bandwidth increase, oversubscription)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-faqs)
- [Rolling four-hour average and sub-capacity charges](https://www.ibm.com/support/pages/are-you-using-right-4-hour-rolling-average)
- [Features comparison: Azure SQL Database and Managed Instance (full recovery only, no minimal logging)](https://learn.microsoft.com/en-us/azure/azure-sql/database/features-comparison)
