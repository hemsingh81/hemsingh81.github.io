---
title: Module 3 answers · Cloud and infrastructure optimisation (Q105–Q156)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architecture answers to the Module 3 performance engineering scenarios, at Solution Architect and Enterprise Architect level. The topics are multi-region, edge and CDN designs, cold starts and provisioned capacity, autoscaling design, network latency and egress across hybrid and multi-cloud paths, FinOps cost against performance, and modernisation bottlenecks. Each answer gives the root cause, the production fix, the trade-offs, where the fix stops working, and a harder follow-up question.
---

This page answers 52 questions about speed and cost in the cloud. You'll look at regions, caches, start-up time, scaling, networks and the bill. Each problem gets easier when you know whether you're paying for distance, waiting or unused capacity.

## Learning objectives

After reading this page, you'll be able to:

- Explain how distance, cache hits and network paths affect response time.
- Choose what to keep warm and how to scale before and during a peak.
- Link cloud cost to work done, so cost and speed can be compared.
- Spot the bottlenecks that appear when an old system moves to the cloud.

## In short

This page has the full answers to Module 3 of the performance engineering interview bank. The scenarios come from banking, e-commerce and social networks. They cover these topics:

- multi-region, edge and CDN (content delivery network) designs
- cold starts (slow first start of a new copy) and provisioned (paid for in advance) capacity
- autoscaling design (adding and removing copies automatically)
- network latency (delay) and egress (data sent out) across hybrid and multi-cloud paths
- FinOps (managing cloud cost as a team habit): cost against performance
- bottlenecks when you modernise old systems

**All 52 answers are here: Q105–Q156.** 30 are at Solution Architect level and 22 are at Enterprise Architect level. Each answer says which level it is. The previous module is [Module 2 answers](#perf-m02). The next module is [Module 4 answers](#perf-m04). The titles are also in the [master index](#perf-index/h-module-3-cloud-and-infrastructure-optimisation-q105-q156).

Product behaviour, defaults, limits, versions and dates were checked in December 2026. The checks used Microsoft Learn and other official documentation. The pages used are listed under Sources. Sometimes a scenario assumes something that the documentation does not confirm. The answer then says so.

Anything that could not be confirmed is marked "check the current docs". Code marked "shape only" shows the idea. It is not a tested script.

Timings, volumes and ratios that are not in a scenario are illustrative (examples only). There are no prices, except the figures in the scenarios. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production problem from the index, in simple words. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon. Then an everyday scene that works the same way. Then where that comparison is not true. |
| **1. Root cause / core challenge** | The resource that runs out first. The hidden limit or dependency. How to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | First reduce the harm. Then fix it for the long term. Then add a guardrail (an automatic safety check). Enterprise Architect answers also say how all teams keep following it: the standard, the funding or the rules. |
| **3. Key trade-offs** | What the fix costs. The last point says where it stops working. |
| **Edge cases and exceptions** | Unusual inputs, timing clashes and platform exceptions that change the answer. What to do about each. |
| **Follow-up** | The interviewer's next, harder question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example**. It puts the scenario's numbers into the sums. Each section ends with a **mini-challenge**. The page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read. Spend 30 seconds naming the resource that runs out first, and give a number for it. Spend two minutes on the fix, step by step. Spend 30 seconds on trade-offs. Interviewers notice when you ask for a bigger SKU (server size) before you name the real limit.

## Multi-region, edge and CDN topologies (Q105–Q113)

### Q105. Long-tail video misses drag APAC first frame

> **Scenario.** A short-video social app serves 140 Gbps at peak through Front Door from one Blob Storage origin in West Europe. The edge cache-hit ratio is 96% for the top 5% of clips. For the long tail (all the less popular clips) it is 41%. The long tail is 60% of views in South-East Asia, where p95 time to the first video frame is 2.6 s against a 1 s target. Do you copy origins to more regions, place video pieces in advance, or change piece size and cache keys? How do you prove which change improves first-frame time?

> **The idea:** A cache at the network edge only helps popular files. Videos that few people watch often miss, so the miss itself must be made cheaper.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** viewers in South-East Asia wait more than two seconds for a video to start. This happens mostly when they pick a less popular clip. Those clips are stored only in Europe. So each first play must travel across the world. Viewers who see a black screen swipe away. The app then loses watch time.

**The everyday analogy:** think of a small-town library. Popular books are on its shelves. A rare book must be ordered from the national store in another country. Each branch orders its own copy, even if the next branch already has one.

A regional origin is like a store in the same country. The cache-key fix stops every reader getting a copy with their own name on it. Where the analogy breaks: a library tells you a book is on order.

An edge cache removes a rarely used clip silently. You only find out at the next miss.

#### Architectural answer

**1. Root cause / core challenge**

First, do the maths for cache misses. In South-East Asia:

- 60% of views are long tail.
- The long-tail hit ratio is 41%, so the miss ratio is 59%.
- 0.60 × 0.59 = about **35% of all views start with an edge miss**.
- The popular clips add only about 0.40 × 0.04 = 1.6%.

So a p95 of 2.6 s is a number from the miss path. Every miss travels to West Europe and back.

Three things make each miss expensive:

- **Each edge site has its own cache.** Microsoft Learn says this clearly. Front Door documents no shared regional cache layer. Say a clip is watched 30 times a day across a dozen South-East Asian points of presence (PoPs, edge sites) (illustrative). It may never be stored in any of them.
- **The first frame needs several downloads, one after another.** These are the manifest (list of segments), the initialisation segment and the first media segment. On a miss, each one crosses a long round trip (there and back). That is well over 100 ms. Take the real figure from Azure's latency statistics. A segment of several megabytes needs more round trips, while the TCP window (data sent before waiting) grows.
- **TTL (time to live, how long a copy is kept) is not the limit.** Learn says rarely used content may be removed before it expires. So longer TTLs change nothing.

**How to prove it:** have the video player log the time to first frame (TTFF). Log it together with the `X-Cache` value of the first segment (`TCP_HIT`, `TCP_REMOTE_HIT` or `TCP_MISS`). Split p95 TTFF by country, popular against long tail, and hit against miss.

If sessions with a hit already meet 1 s, then you must reduce misses and the cost of a miss. Then count different cache keys per clip and PoP in the Front Door access log.

**2. Production architectural fix**

Make the changes in order of cost, and of how fast they give evidence:

1. **Fix the cache key first: days of work, almost free.** The cache key decides which requests share one copy. If per-viewer tokens, session IDs or analytics parameters are part of it ("Use Query String"), every viewer gets a private copy. Set **Include Specified Query Strings** with only the rendition (video quality) and segment parameters. Enforce access control on the manifest. For long-tail clips, offer fewer qualities (three, not six). Then each one gets more hits.
2. **Make the remaining misses cheaper with a regional origin.** The transcoder (video converter) writes every rendition to a second storage account in Southeast Asia. A clip is published only when both copies exist. So the near origin never returns 404 (not found) for a new upload. With latency routing, Asian edges pick the near origin. European edges keep using West Europe.
3. **Make the start-up path shorter.** Start at low quality, with a first segment of 1–2 s. Give VOD (video on demand) manifests and init segments a long life, because they never change. Download the init segment and the first segment at the same time.
4. **Load in advance only what you can predict.** Front Door documents no prefetch API (way to load a cache early). A fake request warms only the PoP it reaches. When a creator with many Asian followers publishes, request the first segments from test machines in the region. Do not try this for the whole long tail.

**Illustrative maths for step 2:**

- A miss needs about 8 round trips in a row (three requests plus TCP slow start).
- Each round trip drops from about 170 ms to about 35 ms. That saves 135 ms.
- About 8 × 135 ms ≈ 1.1 s is saved on each miss.

```mermaid
flowchart LR
  P["Player in Jakarta"] --> E["Azure Front Door<br/>edge PoP"]
  E -->|"hit"| P
  E -->|"miss today"| WE["Storage Account<br/>West Europe"]
  E -->|"miss after fix"| SEA["Storage Account<br/>Southeast Asia"]
  T["Transcoder"] --> WE
  T --> SEA
```

**Proving which change improved first-frame time.** Release one change at a time to 10% of South-East Asian users. Give those users a different media hostname through remote config (settings the app reads from a server). Each change leaves its own sign:

- The cache-key fix raises the **hit ratio**.
- The regional origin lowers **TTFF on misses**, and the hit ratio stays the same.
- Shorter first segments lower **TTFF on both hits and misses**.

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Cache-key clean-up | More hits for every clip. No new infrastructure. | Segment URLs no longer carry the login proof. Protect the manifest instead. |
| Regional origin | Each miss becomes a short regional round trip | A second copy of all videos, and a pipeline that writes twice |
| Short first segment | Fewer bytes before the first frame | More requests. Slightly worse compression. |
| Loading in advance | Fast start for clips you can predict | Extra egress for the fake requests. Warms only the PoPs you called. |

**Where this stops working:** a second full copy is worth it only while the extra viewing it brings is worth more than the storage and write cost. Some clips have almost no Asian viewers. Copy clips based on where the audience is expected to be. Let the rest pay the long trip on a miss.

**Edge cases and exceptions:**

- **Takedowns must remove both copies.** If you delete only the West Europe copy, the clip still plays from Southeast Asia. Delete from both, then purge (clear the cache). Raise an alert for any clip found in only one origin.
- **Re-encoding under the same URL.** An old init segment may still be cached and get paired with new media segments. This causes decode errors that look like player bugs. Change the path version on every re-encode.
- **Viewers who give up never log a first frame.** If you record TTFF only on success, sessions that leave at 4 s disappear. p95 then looks better than it really is. Log every exit before the first frame as "at least this long", and keep it in the numbers.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise segment TTLs to 30 days so the long tail stays cached?
>
> **Quick answer:** TTL is not what removes long-tail clips. They are removed when the cache needs space, and Learn says unpopular content can go before it expires. A longer TTL helps only popular clips, and they are already at 96%. Raise the long tail's hit ratio with fewer cache keys per clip, and make misses cheaper with a nearer origin.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Deep dive 7 · CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door) · [Q188. Fast servers and slow first frames](#perf-m04/h-q188-fast-servers-and-slow-first-frames)

### Q106. Payments traffic flaps between two near regions

> **Scenario.** A retail bank's payments API runs active-active in two Azure regions 11 ms apart, behind Front Door. The origin group's latency sensitivity is set to 0 ms. Customers between the two regions switch from one to the other several times an hour. So each region's connection pools, token caches and reference data in memory are only half warm, and p99 rises from 160 ms to 720 ms. How do you tune routing, and when should a customer instead stay with one home region?

> **The idea:** If two regions are almost equally fast, traffic can jump between them. A stable home region keeps connections and caches warm.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** some customers are between two data centres. They are moved from one to the other several times an hour. Each new data centre must look up their details from the start. A payment that should take a fifth of a second sometimes takes three-quarters of a second. This slow tail shows up as abandoned transfers and support calls.

**The everyday analogy:** think of two tailors, one at each end of your street, both equally near. You always go to the one with the shorter queue. Then neither keeps your measurements, and every visit starts with the tape measure. If you choose one, they already know your size. Where the analogy breaks: the second tailor cannot measure you until you walk in. Your other region can, and must, keep shared reference data ready before any failover (switching to the other region).

#### Architectural answer

**1. Root cause / core challenge**

With latency sensitivity at 0 ms, Learn says Front Door always sends to the fastest available origin. Each Front Door environment measures origin latency by itself, using its health probes (test requests). Take a customer about halfway between the regions.

The two measurements differ by only a millisecond or two, and the winner changes as the samples change.

Unicast routing adds a second cause of flips. The PoP is chosen at DNS lookup time, from the IP address of the client or its resolver. So a phone that moves between Wi-Fi and mobile data can reach a PoP that prefers the other region.

Each flip sends the customer to a region that does not have their data ready:

- the token and introspection (token check) caches have nothing for them;
- reference data is loaded only when first needed;
- connections to their ledger partition (their part of the account database) may need opening.

So the 720 ms p99 is the cold path. The routing saves at most 11 ms of distance. It pays about 560 ms of cold start for that.

**How to prove it:** from the access log, count how often each customer changes origin per hour. Log a hashed (scrambled) customer ID header. In Application Insights, tag each request with "first request in this region for this customer within 10 minutes".

If most of the p99 tail is first requests after a switch, you are right.

**2. Production architectural fix**

1. **Do not just raise the sensitivity.** If you set it to, say, 20 ms, both regions fall inside the accepted range for almost everyone. Weights then spread requests in turn between them (round-robin). Customers then flip on every request, not several times an hour. Sensitivity needs affinity (keeping a user on one server) with it.
2. **Give each customer a home region.** Use the region that owns their ledger partition. Store it in their profile and return it at login. The app and partner SDKs (software kits) then send it as `x-home-region`. In Front Door, build two origin groups with **priority** routing: `og-home-weu` (West Europe 1, North Europe 2) and its mirror. A rule set matches the header and switches the origin group. Health probes still move customers to the other region if their home region fails.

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

3. **Use the header only as a routing hint, never as proof of anything.** A customer who fakes it only reaches a colder region. Authorisation and data placement still come from the token and the partition map (the list of which region holds which data).
4. **Why not use Front Door's session affinity?** It uses session cookies (`ASLBSA`). It is not set on responses that can be cached. It ends with the session. Browsers keep it, but many mobile and partner clients do not. It is also lost when an app restarts. A home region gives the same result on every device.
5. **Keep the other region warm enough for failover.** Load reference data at start-up, before the readiness probe (the "ready for traffic" check) passes. Set minimum pool sizes. Cache token-signing keys in both regions. A failover must not bring back the 720 ms tail.

**When to fix a customer to a region.** Do it when the cost of a request depends on per-customer data held in one region. Examples are write ownership, session state or per-customer caches. Do not do it for anonymous, read-only APIs, such as FX (currency exchange) rates or the branch finder. Keep latency routing for those.

The break-even point is easy:

- A customer fixed to the farther region pays at most 11 ms extra per call.
- One cold request costs about 560 ms.
- So fixing wins if it prevents more than one cold request in every 50.

**Guardrail and evidence.** Make "origin switches per customer-hour" an SLI (service level indicator, a measured signal). Aim for near zero, except during failovers. Then run a game day (a planned practice failure). Fail one region at peak load. Measure the other region's p99 for the first 10 minutes.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Latency routing, 0 ms | Lowest network delay per request | Flipping and cold caches near the midpoint |
| Sensitivity plus weights | Even load | Flips on every request. Worse for paths that keep state. |
| Home region by header | Warm caches. One writer per customer. | Up to 11 ms extra for some customers. SDK change needed. |

**Where this stops working:** home regions can put uneven load on a region. Each region still needs spare capacity for the other's customers during failover. With a third region, moving a customer's home means moving data, not just changing routing.

**Edge cases and exceptions:**

- **One customer with accounts in two partitions.** A business may have units whose ledgers are in different regions. It has no single home. Send the hint for each account being used, not for each login.
- **Clients that drop the header.** Older SDKs and some proxies never send `x-home-region`. Their traffic uses latency routing and keeps flipping. Track the share of requests with no hint, per client version.
- **Failing back too early.** When the home region's probes turn healthy again, priority routing moves its customers straight back. Its caches emptied during the outage. Keep the health endpoint failing until warm-up is complete.

#### Follow-up question and quick answer

> **Follow-up:** A customer travels to Singapore for a month. Do you move their home region?
>
> **Quick answer:** No. They pay the long path on each call, but their ledger, caches and session stay in one place. Front Door carries the traffic from a nearby PoP. Moving a home region moves write ownership. Do that only for a permanent move, as a planned migration with a protected switch-over.

> 🔗 **Go deeper:** [Global traffic routing: getting users to a healthy region](#sd-multi-region/h-global-traffic-routing-getting-users-to-a-healthy-region) · [Front Door: origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes) · [Q44. Home-region writes slow travelling messengers](#perf-m01/h-q44-home-region-writes-slow-travelling-messengers)

### Q107. Three CDNs and fourteen sites with uneven hits

> **Scenario.** A global fashion shop runs 14 country sites on three CDN contracts that came from buying regional companies, plus Front Door for its newest markets. Cache-hit ratios range from 55% to 93%. Mobile p75 Largest Contentful Paint (time to show the biggest item) differs by 1.9 s between countries with identical pages. Each team sets its own cache keys and TTLs. The board asks whether to move to one edge supplier. What evidence decides it, and which edge rules would you make every team follow?

> **The idea:** Identical pages can be slow for different reasons, such as the network, the settings or the users' phones. Measure each one before changing supplier.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** fourteen online shops serve identical pages. Yet shoppers in some countries wait nearly two seconds longer to see the main product picture. The board wants to know if moving to one delivery network will fix it. A wrong guess means paying for a migration and still losing the sales.

**The everyday analogy:** think of a restaurant chain with 14 franchises and one menu. Each kitchen wrote its own recipe cards and buys from its own supplier. One supplier for all helps only if the supplier was the slow part. If cooks make everything from the start for each order, a new supplier delivers to the same mess.

The edge standards are the shared recipe card. Where the analogy breaks: diners are similar from town to town. Phones and mobile networks are very different. So part of any country gap belongs to neither the supplier nor the kitchen.

#### Architectural answer

**1. Root cause / core challenge**

The board's question assumes that the edge network causes the 1.9 s gap. Identical pages can have different LCP for three reasons:

- **Edge coverage:** the CDN is slow or badly connected in that country.
- **Configuration (settings):** cache keys, TTLs, compression, image handling and where the origin is.
- **Users:** cheaper phones and slower mobile networks in some markets.

Hit ratios go from 55% to 93%, and every team sets its own keys and TTLs. This points to configuration. Moving to one CDN fixes coverage only if that CDN is better in those countries.

It fixes configuration only if you add standards. Without them, you move four sets of bad cache keys to one vendor.

**How to prove it:** split mobile p75 LCP per country into its four parts:

- time to first byte (TTFB);
- resource load delay;
- resource load duration;
- element render delay.

If the gap is in TTFB and load duration, and follows cache status, the cause is the edge or its settings. If the gap is in render delay, the cause is the front-end code and the devices. No CDN decision will fix that.

**Worked example:** the miss rate, not the hit ratio, decides how often you go to the origin.

- At 55% hits, 450 of every 1,000 requests go to the origin.
- At 93% hits, only 70 do.
- So the worst shop makes about 6.4 times as many origin trips.

Say one origin trip adds about 150 ms (illustrative):

- 0.45 × 150 ≈ 68 ms of average extra wait.
- 0.07 × 150 ≈ 11 ms.

So misses alone explain tens of milliseconds, not 1.9 s. The exception is when the HTML and the LCP image both miss, one after the other, against a slow origin. Break LCP into its parts before you blame the CDN.

**2. Production architectural fix**

**The evidence that decides it.** You can collect it in about six weeks:

1. **RUM (real user monitoring) data split into parts**, as above, for all 14 countries over a full trading cycle.
2. **A fair hit ratio** for each content type (files that never change, images, HTML, APIs), by requests and by bytes. A shop at 55% that caches no HTML cannot be compared with a shop at 93% that does.
3. **A direct comparison with the same settings.** In the three worst countries, apply the standard cache policy on the current CDN and on the candidate edge. Then split users between them for two to four weeks, including one sale. Split them with client-side bucketing (the app chooses a group) or weighted DNS. Compare mobile p75 LCP, TTFB on misses and origin offload (share the origin does not serve).
4. **Total cost of ownership:**
   - price per TB and per request;
   - contract minimum spend and end dates;
   - origin egress;
   - staff cost for four configurations, four WAF (web application firewall) rule sets and four purge APIs.

   Also check for products that are being retired. Azure CDN Standard from Microsoft (classic) retires on 30 September 2027.

**The decision rule.** With the standards applied, move to one edge if it passes two tests:

- In every country it is within an agreed limit. For example, p75 LCP is no more than 100 ms worse (illustrative).
- It costs no more in total.

Keep a second CDN only as an exception, for a country where the measured gap is over the limit. Move in waves that match contract end dates. Start with low-risk markets. Never move during a busy-season change freeze.

**The compulsory edge standards.** The platform team owns them as one infrastructure-as-code (settings written as code) module:

- **Cache key:** a list of allowed query parameters (drop `utm_*` and click IDs), no cookies in the key, and one letter case.
- **Static files:** file names that include a hash of the content, a one-year TTL with `immutable`, and no purges for releases.
- **HTML:** cache the anonymous page frame with a short `s-maxage`. Add personal parts somewhere else.
- **Size:** compression on all text types. Images in several sizes, in AVIF or WebP, from a fixed list of widths.
- **Origin:** reachable only through the edge, for example through Private Link on Front Door Premium.
- **Purge:** only by API from the pipeline, never by hand in a portal.
- **Measurement:** RUM on every shop. A per-country SLO (service level objective, a target) of mobile p75 LCP at or below 2.5 s. That is the Core Web Vitals "good" limit.

**Making teams follow it.** Each shop's pipeline has a test that requests sample URLs. It fails the build for any of these:

- a missing `Cache-Control`;
- a cookie in a response that can be cached;
- a query parameter that is not in the allowed list.

**Who decides, and how you measure success.** The architecture board recommends. Procurement and the CFO (finance chief) own the contracts. The digital director owns the LCP SLO. Success means:

- the LCP gap between countries falls to under 0.5 s (illustrative);
- every content type meets its hit-ratio target;
- delivery cost per order falls.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Standards only, keep three CDNs | Fast. No migration risk. | Four sets of settings and WAFs to keep the same |
| One edge with standards | One policy, one WAF, one bill | Migration work. You depend on one vendor. |
| Several CDNs with traffic steering | Best edge per country. Cover during an outage. | Steering logic, double setup, smaller volume discounts |

**Where this stops working:** a market's best local edge may beat the single edge by more than the limit. Or a regulator may require delivery from inside the country. One edge then loses there. A second CDN as an exception then wins for that country.

**Edge cases and exceptions:**

- **"Hit" means different things for different vendors.** One CDN counts a revalidated `304` (checked, not changed) as a hit, another as a miss. Some leave errors out. Calculate every hit ratio again from raw logs, with one definition, before you compare 55% with 93%.
- **Consent banners can distort RUM.** In some places more shoppers refuse analytics cookies. The sessions you keep may then lean towards newer, faster devices. Compare the number of samples per country before you compare medians.
- **Several CDNs means many certificates.** With steering, every hostname needs a valid certificate on every vendor. One missed renewal breaks one country only, and nobody notices that outage first. Automate renewals and test each edge directly.

#### Follow-up question and quick answer

> **Follow-up:** A vendor offers a large discount for a three-year contract for all countries, if you sign this quarter. Do you sign?
>
> **Quick answer:** Not before the direct comparison. Write performance terms for each country into the contract, such as p75 TTFB on misses, and a right to leave. After you move everything to one vendor, performance is the one thing you cannot negotiate back.

> 🔗 **Go deeper:** [Q83. Twenty-five brands and two CDNs purge at different speeds](#perf-m02/h-q83-twenty-five-brands-and-two-cdns-purge-at-different-speeds) · [Q156. Migrating classic Front Door and CDN before retirement](#sa-m04/h-q156-migrating-classic-front-door-and-cdn-before-retirement) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q108. Personalised product pages defeat the edge at 60x

> **Scenario.** A marketplace's product pages are fully personal: price, stock, recommendations and the shopper's name. So the edge caches nothing and the origins handle every request. The next flash sale is expected to bring 60 times normal traffic, about 300,000 page views a second, with a 400 ms p99 page budget. Where do you split each page into a shared part the edge can cache and small changing parts? How do you make sure a cached part can never show a wrong price?

> **The idea:** A small personal part can stop a whole page from being cached. Cache the shared part, and fetch the personal parts separately.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every product page is built from nothing for every shopper. This is because a small part of it is personal, such as their name and the price they see. On sale day that means building 300,000 pages a second, and the servers cannot do that. A careless shortcut shows someone the wrong price.

**The everyday analogy:** think of a sweet shop at Diwali. Identical boxes are packed the night before, with no price on them. The price is written on a board by the till. The assistant writes your name on the box when you collect it.

The boxes are the shell. The board is the live fragment (small part fetched fresh). The name is the value added on your device.

Where the analogy breaks: everyone reads the board at the same moment. A micro-cached fragment (kept for about a second) can be up to one second old at an edge. So the till, which is the checkout, checks the price again.

#### Architectural answer

**1. Root cause / core challenge**

A few hundred bytes of personal data stop a 100 KB page from being cached. Today each of the 300,000 views a second builds the full page on the server. Each build calls price, stock, recommendations and profile.

That is about 1.2 million internal calls a second. The origins are sized for about 5,000 views a second (300,000 ÷ 60).

Front Door's rules decide where to cut:

- responses marked `private` or `no-store` are never cached;
- requests with an `Authorization` header are cached only if the response clearly allows it;
- `Set-Cookie` is removed from responses that can be cached.

So the shell must carry no user state. Sort each element by who it differs for and how fast it changes:

| Element | Differs by | Changes | Where it lives |
|---|---|---|---|
| Layout, images, title, specs | Product | Daily | Shell, cached at the edge |
| Price | Product, plus a few customer groups | At planned times. Rare corrections. | Live fragment, micro-cached |
| Stock | Product | Every second in a sale | Live fragment, as levels |
| Recommendations | User | Minutes | Loaded after LCP. Can be dropped. |
| Name | User | Rarely | Only on the user's device |

**How to prove it:** trace one page and count bytes and calls for each element. Usually under 3% of the HTML depends on the user.

**2. Production architectural fix**

1. **Cache the shell.** Build it for an unknown user, with no price and no name. Send `Cache-Control: public, s-maxage=300` and asset URLs that include a version. Front Door does not assemble pages at the edge (no edge-side includes), so join the parts in the browser. The main image and title, which LCP measures, show straight from the edge.
2. **One combined live fragment.** The shell calls `GET /pdp-live?sku=…&seg=…` once. It returns the price, the price version and a stock level ("in stock", "few left", "sold out"). Each pod answers from a price list and a stock view held in memory. Events keep both up to date. So each call is one quick lookup by key.
   - 300,000 calls a second at about 0.2 ms of CPU each is about 60 cores (illustrative).
   - Full page builds would need thousands.
3. **Move recommendations off the critical path.** Show a ready-made top list from cache after the page first appears. Under heavy load, show "popular in this category".
4. **The server never renders the name.** The browser reads it from a display cookie or local storage.

**Making a wrong price impossible:**

- **The shell never contains a price.** A check in CI (the build pipeline) fails the build if the shell uses a price field.
- **No cached fragment lasts past a planned price change.** The price service knows when each sale starts and ends. It sets `s-maxage` to the smaller of 1 s and the seconds until the next planned change. Front Door reads `s-maxage` before `max-age`. Load sale prices into the pods before the start time, so nothing needs fetching at the start moment (T0).
- **The basket is the truth. The page is only information.** Basket and checkout always price again from the source of truth. They show any changed price before payment. Purge after an urgent correction, but never depend on how fast the purge works.
- **Customer groups go in the cache key. Single users never do.** A member price uses one allowed parameter (`seg`) with only a few values.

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

**Budget check.** The shell comes from the edge. Then there is one round trip to the origin, with a lookup under 1 ms. This fits easily into 400 ms p99. Prove it with a load test at 300,000 views a second. Include T0, when every micro-cached fragment expires at once.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Join parts in the browser | Works with any edge. The shell can be fully cached. | The price appears a moment after the shell. Needs JavaScript. |
| Micro-cached price fragment | Origin load depends on the number of products, not views | Up to 1 s old for unplanned changes. Checkout must price again. |
| Stock as levels | Easy to cache, changes less | Shoppers see "few left", not an exact count |

**Where this stops working:** prices may become truly different for each user (individual pricing). Then the price fragment cannot be shared at all. The origin then needs regional capacity for 300,000 uncached price calls a second. Or the business accepts prices by customer group.

**Edge cases and exceptions:**

- **Browser tabs left open across the sale start.** A shopper who loaded the page before the sale still sees the old price. Request the fragment again on `visibilitychange` or `pageshow` if its price version is old. Checkout catches the rest.
- **Clocks that differ at the change time.** Each pod calculates the TTL from its own clock. A pod that is a few hundred milliseconds slow can serve the old price just after T0. Keep clocks synchronised. Switch to `no-store` a couple of seconds before each change, not one.
- **No JavaScript, no price.** Shoppers who block scripts, and some price-comparison crawlers (bots), see no price. Offer a server-built version on a separate, uncached address, for example behind a `<noscript>` link.

#### Follow-up question and quick answer

> **Follow-up:** Marketing wants the shopper's name in the header when the page first appears. Can the shell include it?
>
> **Quick answer:** No. One bug that puts a name into cached HTML shows that name to everyone at that PoP. Add the name from a value on the device, in the same screen frame. Add an automated test that fetches the shell as two different users and fails if the two bodies differ.

> 🔗 **Go deeper:** [Q86. Personalisation drops the edge hit ratio to 31 percent](#perf-m02/h-q86-personalisation-drops-the-edge-hit-ratio-to-31-percent) · [Q80. Four stacked TTLs delay price changes 41 minutes](#perf-m02/h-q80-four-stacked-ttls-delay-price-changes-41-minutes) · [Q3. CDNs and Cache-Control headers](#sd-interview-tier1/h-q3-what-does-a-cdn-do-and-how-do-cache-control-headers-decide-what-it-caches)

### Q109. Four million live viewers on one region

> **Scenario.** A social app runs live reactions and chat for a global awards show, with 4 million open WebSocket connections, all ending in one European region. Viewers in Australia see reactions 2.8 s after they happen, against 0.6 s in Europe. After a short regional fault, the rush to reconnect took 11 minutes to settle. How do you spread connections and message sending across regions? What does it cost in message order and duplicate messages?

> **The idea:** Far users wait because of distance and also because of queues. Group messages and end connections near the viewers.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** during a global awards show, fans in Australia see reactions nearly three seconds late. This is because every viewer is connected to one place in Europe. After a short fault there, it took eleven minutes to get everyone back in. That is long enough to miss several awards.

**The everyday analogy:** think of one announcer at a cricket ground in London. He reads out every cheer by phone to grounds around the world. Australia hears the roar late, and the phone line gets blocked. It is better if each ground has its own speakers, and the scoreboard shows a running count instead of reading every cheer.

Where the analogy breaks: cheers can be added in any order, but chat messages cannot. So a chat room still needs one ground that keeps the official order.

#### Architectural answer

**1. Root cause / core challenge**

Distance explains only part of the gap. The round trip from Australia to Europe is a few hundred milliseconds. But the gap is 2.2 s. So most of it is **waiting in queues**:

- **One set of servers writes every frame (network message).** If each reaction is sent as its own message, the number of frames grows with the reaction rate.
- **Long paths that lose packets fill send buffers.** When packets are lost, TCP's window stays small. So frames for far viewers wait behind earlier ones.

The 11-minute reconnect storm can also be calculated:

- 4 million clients reconnect in about 660 s.
- That is about 6,000 successful connections a second.
- Each one needs a TLS handshake (secure set-up), a token check, joining groups and a backfill (catching up on missed data).

Clients that retry on short, fixed timers keep the handshake path full.

**How to prove it:** put the server's publish time on each message. Measure the delay when each client receives it, by country, and correct it with a measured round-trip estimate. On the server, chart two things during the fault: the send-queue length per connection, and connection attempts against successes per second.

**2. Production architectural fix**

1. **Group messages before you send them.** Reactions are counts, not conversations. Add them up per stream every 100–250 ms. Send "+12,431 hearts", not 12,431 messages. For very large chat rooms, send each viewer only a sample, or limit the rate. This alone can cut the number of frames by hundreds of times or more.
2. **End connections near viewers.** There are two options:
   - **Managed service:** Azure Web PubSub Premium with geo-replication (copies in several regions). The service name resolves through Traffic Manager to the nearest copy. The service syncs messages between copies over Microsoft's own network. Each replica has its own units and is billed separately. Data between regions costs egress. A primary can have up to eight replicas.
   - **Run it yourself:** WebSocket servers on AKS in each region. Each subscribes once to a regional copy of the event stream.

   In both cases, the publisher sends each group of messages once per region. Sending to each connection happens locally.
3. **Size it.** Learn lists 1,000 concurrent connections per unit, and up to 1,000 units per instance on Premium_P2. So one replica holds at most about 1 million connections. Split the 4 million viewers by where they are, across replicas or separate resources. Leave spare room so one region's viewers can move to a neighbour region. Check the current limits page before you commit.
4. **Control reconnects.**
   - Clients wait longer after each failure (exponential backoff), with full jitter (a random delay). For example, start at 1 s with a 30 s maximum.
   - Give out connection tokens in advance, so a reconnect does not call the identity service.
   - On reconnect, send the current counts, not the history.

   A regional fault now reconnects about a quarter of the audience, spread over a minute. That is roughly 17,000 connections a second in that region.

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

**What it costs in order and duplicates.**

- **You do not get one global order for free.** A Sydney post and a London post can arrive in a different order in different regions. One global sequencer (order number giver) would bring back the long trip. So order only what needs order:
  - **Reactions** are counts that can be added in any order. So arrival order does not matter.
  - **Each chat room** has one owner region that gives sequence numbers. Far senders pay one round trip to post. Readers everywhere still read locally.
- **Duplicates after recovery.** Web PubSub's reliable subprotocols use ack IDs (acknowledgement numbers) and sequence IDs per connection. So a recovered client can get missed messages again. Check their current status in the docs. After any reconnect or failover, a message is delivered at least once. So give every message an ID. Clients drop anything at or below the last sequence number they showed for that stream.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Grouping reactions | Far fewer frames and much less CPU | Up to 250 ms extra delay. Counts, not single events. |
| Managed regional replicas | No relay code. Failover by DNS. | Units per replica, cross-region egress, Premium tier |
| Your own regional servers | Full control of fan-out and order | You run the relay, scaling and failover |
| Room owner gives the order | Same chat order everywhere | Far senders pay one long trip per post |

**Where this stops working:** sometimes every action needs one global order for fairness, such as a live quiz that rewards who answered first. Then regional connections cannot remove the trip to the judge. Spread the reading side, and keep the decision in one region.

**Edge cases and exceptions:**

- **A room with many posters, not only many readers.** With one main chat room, its owner region takes every post from every country. Split big rooms by language or region, and limit how fast each user can post.
- **Ad breaks are planned reconnect storms.** Mobile operating systems pause an app's connections when it is in the background. When millions return as the show restarts, you get a rush of reconnects with no outage at all. Keep the random backoff, and have capacity ready for the end of each break.
- **Added amounts are counted twice on redelivery.** A "+12,431 hearts" message that arrives twice after a reconnect adds 24,862. Send the running total with a version number. Then a duplicate replaces the value instead of adding to it.

#### Follow-up question and quick answer

> **Follow-up:** A replica fails over, and DNS sends Australian viewers to Singapore. How long until they are back to normal?
>
> **Quick answer:** Learn gives a DNS TTL of 90 seconds for replica failover, and DNS caches on clients can add minutes. Existing connections stay where they are until they drop. Plan for a few minutes of higher delay, size the neighbour replica for the extra viewers. Keep random reconnect delays so the move does not become a second storm.

> 🔗 **Go deeper:** [Q159. Award show needs connections not requests modelled](#perf-m04/h-q159-award-show-needs-connections-not-requests-modelled) · [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service)

### Q110. Instant payments choose active-active or cells

> **Scenario.** A pan-European instant-payments processor must complete each payment within its scheme's 10-second limit. It runs active-passive (one region waits as backup) across two regions. In the last failover test, 31% of payments in progress timed out, and the backup region took 14 minutes to reach full speed. Six product teams want active-active. The risk team prefers fixed cells, each owning a set of member banks. Which design do you make the standard, and how do you prove it meets the limit when a region is lost?

> **The idea:** A backup region that is switched off or idle takes time to warm up. Small, already warm cells limit how much one failure affects.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a payments processor must finish every instant payment within ten seconds. It practised losing a data centre. Almost a third of the payments in progress missed the deadline, and the backup took fourteen minutes to reach full speed. A missed deadline means a rejected payment and questions from regulators.

**The everyday analogy:** think of a hospital where each ward keeps its own patients' records. A partner ward on another floor keeps a live copy. If one ward floods, the partner already has staff working. Today's setup is like a closed hospital across town that needs fourteen minutes to switch on the lights.

Also, two doctors must never write on one record at the same time, or a patient gets a double dose. Where the analogy breaks: a nurse can walk to the bed and check what was given. A payment stopped halfway needs the scheme's status inquiry (a "what happened?" request) to find out.

#### Architectural answer

**1. Root cause / core challenge**

The failover test showed two separate problems:

- **Cold standby.** The fourteen minutes is warm-up time, not data copying. Servers are added, the runtime compiles code as it goes (JIT), connection pools and caches fill, and the database is promoted to main. Payments wait during all of this.
- **Payments in progress have nowhere to go.** The 31% existed only in the lost region, or in a copy that was behind. So the passive side could not finish them within the 10-second maximum execution time of SCT Inst (the euro instant-payment scheme). The scheme also has a time-out deadline and a status-inquiry procedure for uncertain payments.

Losing a region will always hit some payments in progress. The goal is a small number, with a clear result for each one. Each is either completed or cleanly rejected, and never taken from the account twice.

**Active-active "any payment anywhere"** needs both regions to see the same data for each participant's liquidity (money available) and for duplicate checks. That needs either a synchronous write across regions on every payment, or a way to settle conflicts on money.

**Cells** give one writer for each participant at any moment. That is what the risk team wants.

**Worked example:**

- Fourteen minutes is 840 s. That is the scheme's 10-second limit, 84 times over.
- With the illustrative load in section 2 (2,000 payments a second, about 3,000 in progress), 31% of payments in progress is about 930 payments.
- Each one needs a status inquiry and a final result.
- Every second below full speed puts more of the next 2,000 arrivals at risk.

**2. Production architectural fix**

**Make cells the standard, with both regions active.** Each cell owns a set of participant banks and runs in one region at a time. Half the cells have their main copy (primary) in each region.

Each has a hot partner (ready copy) in the other. Both regions carry live traffic, so the teams get their active-active. Every key still has only one writer, so the risk team gets predictable behaviour.

```mermaid
flowchart LR
  IN["Scheme gateway"] --> R["Cell router<br/>participant to cell map"]
  R --> C1["Cell 1 primary<br/>Region A"]
  R --> C2["Cell 2 primary<br/>Region B"]
  C1 -. "journal replication" .-> C1B["Cell 1 standby<br/>Region B"]
  C2 -. "journal replication" .-> C2B["Cell 2 standby<br/>Region A"]
```

1. **Inside each cell:** a zone-redundant state store (copies in several data centres of one region) with synchronous copying across zones. Also an append-only payment journal (a log you only add to), copied to the partner region. Every payment has an idempotency key (a unique ID that stops it running twice). So a retry or a status inquiry never runs it twice.
2. **Failover per cell, with fencing (blocking the old writer).** The primary has a lease (time-limited right to write). The partner takes over only when that lease has expired, for example after 5 s (illustrative). So two writers can never run at once. A health model for each cell promotes the partner automatically. People approve the failback (moving back), not the failover.
3. **Warm by design.** The partner region already runs live cells. So its runtimes, pools and servers are warm. Each region uses no more than about 50% of its capacity, so it can take over its partner's cells. That spare capacity is the price of this standard.
4. **Payments in progress.** When a region dies, the partner replays the journal. Any payment with an uncertain state goes through the scheme's status inquiry before any retry.

**Proving it meets the limit.** Agree the pass rules before the test:

- (a) payments that arrive after the failure finish within 10 s at p99.9, measured at the scheme gateway;
- (b) every payment in progress at the failure reaches a final state, with zero duplicates;
- (c) the surviving region reaches full speed within the agreed time.

**Maths (illustrative):**

- At 2,000 payments a second, with a median finish time of 1.5 s, about 3,000 payments are in progress at any moment.
- Half are in the failed region's cells, so about 1,500 are at risk.
- Say it takes 15 s from detecting the failure to promoting the partner.
- About 2,000 × 0.5 × 15 = 15,000 new payments arrive for the affected cells in that gap.

If a payment cannot start within about 8 s, reject it cleanly. Do not let it time out. Compare all this with 14 minutes of slow service today.

Run this every quarter as a game day (practice failure) for losing a region, under load like the peak. Use Azure Chaos Studio faults and network isolation. The results also serve as evidence for the resilience testing that EU rules such as DORA expect.

**Governance (who controls it).** A payments design authority owns the standard. The CTO (technology chief) and the chief risk officer lead it together. The platform team delivers the cell router, the journal library, failover automation and a game-day kit. The six teams adopt it in waves:

1. routing by participant;
2. then state held per cell;
3. then automated failover.

Each team passes a game day before its next wave. Success is measured by the game-day pass rate, the share of cells with a failover tested last quarter, and in-progress time-outs during failover under 0.5% (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Active-passive (today) | Cheapest in normal running | Cold standby, 14-minute recovery |
| Active-active, any payment anywhere | Simple routing | Both regions must agree on every payment, or money conflicts |
| Cells, both regions active | One writer. A failure affects little. Warm partner. | About 2x capacity, a cell router, operations per cell |

**Where this stops working:** one participant bank may be so large that its cell cannot fit in a region's spare capacity. Then the cell standard needs a second level of splitting (sharding), by account range inside that bank.

**Edge cases and exceptions:**

- **A paused primary that wakes up.** A process can freeze during a long garbage-collection (memory clean-up) pause or a VM freeze. It can then wake and write after its lease has ended and the partner has taken over. Give each promotion a higher epoch number (term number). Make the journal and state store reject writes with an older one.
- **Payments that involve two cells.** The paying bank and the receiving bank may be in different cells. Let the paying bank's cell own the payment. Send the receiving side as an idempotent message (safe to send twice). Reject cleanly within the limit if the receiving cell is in the middle of a failover.
- **An old routing map.** A router in one region may still send a participant to its old primary. The payments then reach a fenced cell. Fencing stops duplicates, but those payments fail. Give the map a version number, and alert when any router is behind.

#### Follow-up question and quick answer

> **Follow-up:** Why not let both regions write any payment to a database that accepts writes in many regions, and settle conflicts afterwards?
>
> **Quick answer:** Rules like "last writer wins" are fine for a profile picture. They are wrong for a liquidity position or a duplicate check. Two regions could each accept a payment, and together the two overdraw the account or run twice. Money needs one writer per key, and cells give you that while still using both regions.

> 🔗 **Go deeper:** [Q175. Cold secondary region breaks the instant-payment deadline](#perf-m04/h-q175-cold-secondary-region-breaks-the-instant-payment-deadline) · [Q16. Zero data loss halves instant-payment throughput](#perf-m01/h-q16-zero-data-loss-halves-instant-payment-throughput) · [Q52. Microservices or a cell-based architecture?](#sd-interview-tier3/h-q52-when-would-you-say-no-to-microservices-for-a-new-pulsestream-product-and-when-would-you-use-a-cell-based-architecture)

### Q111. Tokyo clients wait 230 ms for London matching

> **Scenario.** A foreign-exchange prime broker takes and matches orders in one London Azure region. Clients in Tokyo and Singapore see 230 ms round trips. Their fill rates (orders that trade) are 18% lower than London clients', because prices move before their orders arrive. Do you add regional order gateways that pass orders to central matching, run matching in each region with a shared credit check, or change nothing? What happens to fairness, credit risk and p99.9 in each case?

> **The idea:** A faraway trader sees old prices and sends late orders. Moving a part closer changes speed, but also fairness and credit risk.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** clients in Tokyo and Singapore trade currencies through a system in London. Their orders take almost a quarter of a second to go there and back. By the time an order arrives, the price has often moved. So they get fewer of the trades they wanted, and clients who get fewer trades move to a competitor.

**The everyday analogy:** think of an auction house in London with bidders abroad on the phone. The auctioneer calls a price, the bidder in Tokyo hears it late, and their shout arrives after the sale has closed. A helper in the room with a clear phone line (the gateway) removes the noise but not the distance. A second auction in Tokyo (regional matching) removes the distance but divides the bidders.

Where the analogy breaks: an auction sells one item at a time. FX prices flow all the time, and liquidity providers (firms that offer the prices) can withdraw their quotes at any moment.

#### Architectural answer

**1. Root cause / core challenge**

The lower fill rate comes from **quote age** (how old the price is). A Tokyo client sees a price that left London about 115 ms earlier. The order then needs about another 115 ms to get back.

So when it reaches the matching engine, the price is at least 230 ms old, plus processing time. In a fast market, the price has moved, so the order is rejected or filled at a worse price.

Physics sets a lowest limit:

- London to Tokyo is about 9,600 km.
- Light in fibre travels about 200 km per millisecond.
- So the best possible round trip is about 96 ms.

Real cable routes are much longer than the straight line over the globe. Better infrastructure can remove jitter (changing delay) and some bad routing, but not most of the 230 ms.

**How to prove it:** on every order, record the ID and publish time of the quote it acts on. Plot fill rate against quote age at arrival, by client region. If Tokyo and London fill rates match at the same quote age, the only cause is delay.

Then use gateway timestamps to split the 230 ms into client-to-edge (public internet) and edge-to-London (Microsoft's backbone). Record p99.9, not only the average.

**2. Production architectural fix**

**Option A: leave the design as it is.**

- **Fairness:** one order book (the list of open orders) and first come, first served. It is easy to explain.
- **Credit:** checked in one place, and exact.
- **p99.9:** poor for Asia. The long part runs over the public internet, so lost packets and route changes cause slow outliers.
- **Business cost:** Asian clients pay with the 18% lower fill rate.

**Option B: regional order gateways, central matching.** Put gateways in Japan East and Southeast Asia. The client's FIX (trading protocol) or TLS session ends close to the client. The gateway checks and limits orders there. It forwards them over long-lived, already open connections on the Azure backbone.

- **Average delay:** improves only by the time the internet path wasted.
- **p99.9:** much better, because the long part is now on a managed path with no set-up per order.
- **Fairness:** unchanged, with one book. Gateways also send prices in the region, so you can measure quote age exactly.
- **Credit:** still checked centrally and exactly, with no new risk.

**Option C: regional matching engines.**

- **Delay:** Tokyo orders are matched locally in a few milliseconds.
- **Fairness and liquidity:** you now run two books. Buyers and sellers are split between them. Asian prices may be worse in a small book. Fast traders can profit from price differences between the books (arbitrage).
- **Credit:** one shared synchronous credit check puts the London round trip back on every order, so you gain nothing. So split the credit instead. Give each client a regional sub-limit (for example 30% Tokyo, 70% London). The sum must never be more than the total. Move amounts between them in the background (asynchronously). The risk is that a client is blocked in one region while the other has unused credit. It can never go over the limit, if sub-limits are only moved, never copied.
- **p99.9:** best for local orders. Sending the Asian book's net position back to London for hedging (reducing risk) adds a second, slower risk process.

**Recommendation.** Do B now. Add a **published price-tolerance rule that is the same for everyone**. Each order carries its quote ID.

It is accepted within a tolerance (allowed price difference) based on the measured quote age, with the same rule for every client. Think about C only for a trading session in Asian hours, once Asian trading is big enough to support its own book, with split credit.

In London, keep the matching engine and the things it depends on close together, for example in a proximity placement group (servers placed near each other). Then central processing does not add to the slow tail.

| Option | Tokyo delay to matching | p99.9 | Fairness | Credit risk |
|---|---|---|---|---|
| A. Leave alone | Long, internet path | Worst | One book | Exact |
| B. Regional gateways | Long, backbone path | Much better | One book | Exact |
| C. Regional matching | Local | Best locally | Two books | Split limits |

**Evidence.** First give B to a small group of Asian clients. Compare before and after: fill rate at the same quote age, p99.9 time from order to acknowledgement, and reasons for rejection. Mark-outs (how the price moves after a fill) show if the tolerance rule costs the liquidity providers money.

**3. Key trade-offs**

- B costs two regional deployments, and a gateway step of about a millisecond that must not add jitter.
- C costs a second matching engine and split credit. It is also harder to explain as fair to regulators and clients.
- A tolerance rule improves Asian fills, but the liquidity providers pay for it through adverse selection (they get the trades that go against them). So they must agree to it.

**Where this stops working:** the business may need Asian clients to get the same fills as London on quotes that live very briefly. Only local matching can do that, and B is only a better pipe. When Asian trading is big enough to support its own book, C wins.

**Edge cases and exceptions:**

- **Quote age needs clocks you can trust.** A London time compared with a Tokyo time is only as good as both clocks. Add timestamps on your own gateways, using well-controlled time sources. Record the possible error with each measurement.
- **Fast markets distort the comparison.** A central-bank announcement during the rollout raises rejections everywhere. B can then look worse only by bad luck. Compare fill rates between periods with similar price movement (volatility), not simply week against week.
- **Sub-limits sit unused when the trading session changes.** With option C, a client's Tokyo sub-limit is unused when Tokyo trading becomes quiet and London is busy. Move the spare credit to each session before it opens.

#### Follow-up question and quick answer

> **Follow-up:** Can you just give Tokyo clients a 200 ms last-look tolerance (a time to check and reject a trade) and call it fixed?
>
> **Quick answer:** That moves the cost to the liquidity providers through adverse selection. A rule that is not equal for all is also a fairness and conduct (behaviour rules) problem. Make the tolerance the same for everyone, base it on measured quote age, tell all clients, and watch it with mark-outs.

> 🔗 **Go deeper:** [Q46. Pre-trade credit check pays a transatlantic trip](#perf-m01/h-q46-pre-trade-credit-check-pays-a-transatlantic-trip) · [Data in many regions: the speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline)

### Q112. How many regional stamps a social network needs

> **Scenario.** A social network in 40 countries runs four regional stamps (full copies of the system). New data laws in three markets would force new regions inside those countries. Each extra stamp costs about 7% of the platform budget and adds a release step. Historically, every 30 ms removed from feed delay raised session length by 2%. How do you decide how many stamps to run and where? Which work can stay global while personal data stays in the country?

> **The idea:** The law decides where some data must live. Extra regions for speed alone are a separate choice that must pay for itself.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** by law, a social network in 40 countries must keep some users' personal data inside three of them. A full copy of the platform per country costs about 7% of the budget each. The skill is to move only what each law requires.

**The everyday analogy:** think of a bank that must keep local customers' valuables inside the country. It does not build a full branch with a mortgage desk in every town. It builds a safe room with a counter, and everything else runs from head office.

The safe room is the residency cell (a small unit that keeps data in the country). The full branch is a stamp. Where the analogy breaks: a safe room only stores things. If a law also requires processing to be local, your cell must run services too, and it grows towards a full stamp.

#### Architectural answer

**1. Root cause / core challenge**

Two decisions are mixed together:

- one is a **must**: the law;
- the other is a **should**: the value of less delay.

If every new market gets a full stamp, that adds 3 × 7% = **21% to the platform budget** and three more deployment rings. More rings slow down every release.

The way out is to read what each law really requires to be local. Some require personal data to be **stored** in the country. Some also require **processing** or access controls in the country.

Few require that every stateless service, every model and all non-personal data run in the country. Legal advisers must classify each law before architects decide sizes.

Be careful with the latency number too. "30 ms = 2% session length" is an average from the past. If you just multiply it for a 100 ms saving, it promises 6.7%. The real curve probably becomes flat. Measure it. Do not extend the old number.

**How to prove it:** run hold-back experiments (deliberately add delay for a small group). Add 30, 60 and 120 ms to a small random group in a market far from any stamp, for two weeks.

Fit a curve of session length against delay. Combine it with each market's share of sessions and its revenue per session.

**2. Production architectural fix**

**Step 1: classify the work by the data it uses, not by service.**

| Class | Examples | Where it goes |
|---|---|---|
| Stored personal data | Profiles, connections between users, local users' posts and media, messages, backups | In the country |
| Processing of personal data (if the law requires it to be local) | Building feeds for local users, search over their content | In the country |
| Telemetry (monitoring data) that contains personal data | Logs, traces, support tools | In the country, or remove personal data before sending it out |
| Non-personal or summed data | Ranking models trained on approved data, trends from totals, ads catalogue | Global |
| Control plane (management parts) | Code, images, configuration, feature flags | Global |

**Step 2: build "residency cells", not full stamps.** A residency cell holds the data that must stay in the country, and the services that must use it. It calls global stamps for everything else. That API returns no personal data from abroad.

The cell's cost depends on what it holds. If it holds a third of a stamp's services, it may cost 2–3% of the budget, not 7% (illustrative; calculate it from the classification).

**Step 3: decide the "should" markets with a value formula.**

- Value = delay saved × measured session increase per ms × the market's share of sessions × revenue per percent of sessions.
- Cost = stamp cost + ring cost + operations.

**Example (illustrative):**

- A market has 6% of sessions.
- It is 120 ms from its nearest stamp. A stamp in the country would be 20 ms away.
- Say the measured curve gives +5% session length for that 100 ms saving.
- Then sessions for the whole platform rise by about 0.3%.

That is rarely worth 7% of the budget. Caching feed pages and media at the edge usually gives most of the gain for much less money.

**Step 4: do not add more rings.** A residency cell is released in the same ring as its parent stamp, as part of that stamp's release. Keep it in its country with an Azure Policy for allowed locations on its management group. Add a pipeline check that rejects any data store outside the allowed region.

**Who decides.**

- Legal and the DPO (data protection officer) decide what is a must.
- The EA board and the CFO decide the shoulds, using the value formula.
- The product team owns the measurement of session increase.

Review where the stamps are once a year, and whenever a law changes.

**Success measures:**

- residency checks by auditors (attestations) pass;
- feed p95 in each market meets its target;
- cost per daily active user in each market, compared with the global average;
- the time to release does not grow with the number of cells.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Full stamp for each law | Simple legal explanation | About 7% each, plus a ring |
| Residency cell | Follows the law at a much lower cost | Careful data classification. APIs between cells. |
| Stamp added for speed | Longer sessions in that market | Longer sessions alone usually do not pay for it |
| Edge caching instead | Most of the speed users notice, at low cost | Does not help writes or uncached reads |

**Where this stops working:** a law may require all processing of local users' data to be local, including ranking and model training. Then the residency cell grows into a full stamp, and 7% per market is the true price. Decide market by market whether to stay there at that price.

**Edge cases and exceptions:**

- **Users who travel or move.** A user on holiday abroad still reads through their home residency cell. A user who moves to another country is a planned data migration. Legal defines what starts it. Never guess it from IP addresses.
- **Disaster recovery must also stay in the country.** If the country has only one Azure region, its paired region may be in another country. You may only have zone redundancy plus backups inside the country. Your recovery objectives should say so.
- **Conversations that cross borders.** A direct message between a local user and a foreign user holds personal data of both. Where its copy is stored is a legal decision, not a storage default.

#### Follow-up question and quick answer

> **Follow-up:** Local users' feeds include posts from authors abroad. Does that break residency?
>
> **Quick answer:** Reading foreign authors' public posts into a local feed is usually fine. The question is the other direction: local users' personal data shown or processed abroad. That is a legal decision, often handled with consent or legal transfer methods. So build the API between cells so it states which way the data goes.

> 🔗 **Go deeper:** [Q204. Residency split erodes ranking economies of scale](#perf-m04/h-q204-residency-split-erodes-ranking-economies-of-scale) · [Q49. EU residency versus one global social graph](#perf-m01/h-q49-eu-residency-versus-one-global-social-graph) · [Deployment stamps](#arch-change-scale-patterns/h-deployment-stamps)

### Q113. Product images vary by device and split the cache

> **Scenario.** A home-goods marketplace serves product images that average 2.8 MB, and mobile p75 Largest Contentful Paint is 4.1 s. A team added image resizing at the edge, which changes by device width and Accept header. The image cache-hit ratio fell from 88% to 52%, and origin outgoing traffic doubled. How do you choose between images made in advance, standardised resize keys and client hints? Which cache key protects both hit ratio and image quality?

> **The idea:** Each different cache key stores a separate copy. Too many image variations mean each copy is rarely reused.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** product photos are very large, so pages load slowly on phones. The team resized them on demand for each phone. That left the delivery network with so many slightly different copies that it rarely had the right one ready. Fetching the full-size originals again and again doubled origin traffic.

**The everyday analogy:** a shoe shop that stocks every foot length to the millimetre needs thousands of boxes and never has yours. If it stocks sizes 6 to 11, nearly everyone leaves today with a pair that fits. The width ladder (a fixed list of image widths) is like shoe sizes.

Where the analogy breaks: a shoe one size too big gives you blisters. An image one step too big costs only a few more kilobytes. So always round up the ladder, never down.

#### Architectural answer

**1. Root cause / core challenge**

The problem is **too many different cache keys**. The key uses the exact device width and the full `Accept` header. So each image is multiplied by hundreds of widths and dozens of `Accept` texts. Each browser, version and in-app browser (WebView) sends a slightly different one.

Each combination is a separate stored object. Traffic that used one copy is now spread over many, and the hit ratio falls from 88% to 52%. On each miss, the resizer fetches the 2.8 MB original from the origin. That is why origin egress doubled.

Front Door has a second trap. Learn says that when caching is on, the `Accept` and `Vary` request headers are not passed to the origin. The cache key is the URL plus the query parameters you configure.

So choosing the image format from `Accept` does not work reliably on a cached Front Door route. **The version has to be in the URL.**

Also, the real LCP problem is size. A 2.8 MB main image over a mobile connection of about 10 Mbps (illustrative) takes over 2 s just to download.

**How to prove it:** count different cache keys per image path in the access log. Plot hit ratio against keys per image. Check how much origin egress comes from the resizer fetching originals.

**2. Production architectural fix**

**Compare the three options:**

1. **Images made in advance.** A fixed ladder, for example widths 320, 480, 750, 1080 and 1500, each in AVIF, WebP and JPEG. That is 15 files per image. They are made at upload, never change, and are cached for a year. The browser picks one through `srcset`, `sizes` and `<picture>` `type`.
   - **For:** a limited number of keys. Quality is approved before publishing. No resizing while users wait.
   - **Against:** 15 times the storage. When a new format arrives, you must make it for the whole catalogue (backfill).
2. **Tidied-up resize keys.** Resize only when first asked, but only into a limited set. The page writes URLs where the width is rounded up to the ladder and the format comes from a fixed list, for example `?w=750&fmt=avif&q=hi`. The route uses **Include Specified Query Strings** for `w`, `fmt` and `q` only.
   - **For:** the same limited keys, with no backfill.
   - **Against:** the first request for each version waits for the resize.
3. **Client hints** (`Sec-CH-DPR`, `Sec-CH-Viewport-Width`). The server must ask for them with `Accept-CH`. Support differs between browser engines (check current compatibility tables). MDN warns that varying on hints with many values makes a resource almost impossible to cache. Front Door uses the URL as the key anyway. When hints are present, use them to adjust the `srcset` in the HTML. Never make them part of the image cache key.

**Choose a mix.** Some images decide LCP: the main image and first gallery images of the top 20% of products by traffic (illustrative). Make versions of these in advance. Use tidied-up resizing on demand for the long tail. Never put headers in the key.

**The cache key:** `path` (with a content hash) + `w` (ladder width) + `fmt` (`avif`, `webp` or `jpg`) + `q` (two quality settings). That is at most 5 × 3 × 2 = 30 objects per image, compared with hundreds today.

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

- Set the quality level for each format using a score of how the eye sees it (a perceptual metric). Before changing a level, compare before and after images on a sample of the catalogue.
- Limit the device pixel ratio (screen pixels per page pixel) to 2x. Above that, the extra bytes add little visible detail.
- Let the merchandising (shop display) team mark main images for hand-chosen crops, not automatic resizing.

**Protecting the origin.** Run the resizer in the same region as the origin, with its own cache of originals. Then each original leaves the origin once per change, not once per missed version.

**Proving it:**

- different keys per image fall to 30 or fewer;
- the image hit ratio goes back towards 88% or better;
- origin egress falls below its level before the change;
- mobile p75 LCP falls in RUM, split by type of device. The LCP image shrinks from 2.8 MB to a few hundred kilobytes (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Ladder made in advance | Predictable hits and quality | Storage and backfill |
| Tidied-up keys on demand | No backfill. Limited keys. | Delay on the first request while resizing |
| Client hints | Exact sizing where supported | Not supported everywhere. Header differences split caches. |

**Where this stops working:** a catalogue may change millions of seller images a day. Then making every version in advance costs more than it saves. Use only tidied-up keys on demand, and make in advance only the LCP images of top sellers.

**Edge cases and exceptions:**

- **Any width can be used to attack the cache.** Anyone can ask for `?w=751` or `?w=99999`. Each one forces a new resize and a new key. Make the resizer reject or redirect any value not on the ladder, so keys stay at 30 per image.
- **Transparency and animation.** A JPEG fallback puts a transparent cut-out onto a background colour. An animated image becomes one still picture. Give each type of image its own format list, for example PNG as the fallback for cut-outs.
- **The hit ratio recovers slowly.** The old split keys do not disappear when you switch. They stay until removed, and the new keys start empty. Judge the change over a week or two, not on the first day.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on Front Door compression for images?
>
> **Quick answer:** Front Door compresses text types (MIME types) such as HTML, CSS, JavaScript and SVG. JPEG, WebP and AVIF are already compressed. The bytes go down only by resizing and re-encoding, and that is what the ladder does.

> 🔗 **Go deeper:** [Q91. Two-megabyte feed pages on 3G networks](#perf-m02/h-q91-two-megabyte-feed-pages-on-3g-networks) · [Q18. Flex concurrency versus instance memory for images](#sa-m01/h-q18-flex-concurrency-versus-instance-memory-for-images) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

> **Mini-challenge:** A marketplace serves product images to shoppers in India through Front Door from one origin in UK South. Each image has a ladder of 4 widths × 3 formats. A moderately popular image gets about 36 views a day at a Mumbai point of presence. A developer wants sharper pictures on high-density phones. They add a `dpr` (device pixel ratio) query parameter with 6 values to the cache key. They also raise the TTL from 7 to 30 days "to make up for it". Predict the hit ratio before and after. What would you release instead?

<details><summary>Answer</summary>

Assume views are spread evenly across keys, and the first view of each key each day is a miss (illustrative).

- Today: 36 views ÷ 12 keys = 3 views per key. That is one miss and two hits, so about **67%**.
- With `dpr` in the key: the image has 12 × 6 = 72 keys for 36 views. That is half a view per key.
- Nearly every view is now a first view. So the hit ratio moves towards **zero**, and every miss goes all the way to UK South and back.

The longer TTL gains nothing. As [Q105](#perf-m03/h-q105-long-tail-video-misses-drag-apac-first-frame) explains, rarely used objects are removed before they expire. So TTL is not what these less popular images lack.

Release the [Q113](#perf-m03/h-q113-product-images-vary-by-device-and-split-the-cache) design instead. Use **Include Specified Query Strings** for ladder width, format and quality only. Let the pixel ratio pick a wider size through `srcset`, never a new key. Then add a second origin nearer India for the misses that remain.

</details>

## Cold starts versus provisioned capacity (Q114–Q121)

### Q114. Fraud model load outruns the lunchtime burst

> **Scenario.** A card company's real-time fraud scorer runs on Flex Consumption (a serverless plan) with 4,096 MB instances. It loads a 1.2 GB model at start-up. So a new instance needs about 25 s before it can score, close to the host's 30-second start limit. The authorisation budget is 150 ms at p99.9, and the lunchtime peak grows eight times in three minutes. How many always-ready instances do you keep? Would an Azure Files mount or a smaller model help? When should this stop being serverless?

> **The idea:** A new instance can't serve until it has loaded its model. Keep enough instances ready before the burst arrives.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a bank's fraud checker must approve or decline a card payment in a fraction of a second. Each new copy spends about 25 seconds loading a large model before it can work. Lunchtime traffic grows eight times in three minutes. Copies that start too late mean slow payments, or wrongly declined payments, at the till.

**The everyday analogy:** think of a toll station where each attendant needs 25 minutes to count their starting cash. Any booth not open within 30 minutes stays shut for the day. When lunchtime traffic jumps in three minutes, opening booths when needed cannot work, so you staff them before the rush. You also do not let 32 cars queue at one booth.

Where the analogy breaks: an attendant works at the same speed however long the queue is. An instance gets slower as more requests run in it at once, so you lower the concurrency (requests handled at the same time).

#### Architectural answer

**1. Root cause / core challenge**

The limit is real. Learn says that app start-up on Flex Consumption times out after 30 seconds. You cannot change this. When it is exceeded, the logs show gRPC `System.TimeoutException` entries. Three things make it worse:

- **A sharp edge, not a gentle slope.** 25 s of loading leaves only 5 s spare. During the rise, many instances read the same 1.2 GB at once. Loading gets slower, some starts go over 30 s, fail and retry, and capacity arrives even later.
- **On-demand instances arrive too late.** An instance needs about 35 s to become useful (loading plus allocation, illustrative). So it is always behind a rise of eight times in 180 s. Learn recommends always-ready instances (kept running) for predictable bursts, because they do not depend on the platform's scale-out rate.
- **The default concurrency hurts the slowest requests.** A 4,096 MB instance has about 2 cores and a default HTTP concurrency of 32. Each score uses 8 ms of CPU (illustrative), so it does about 250 scores a second. With 32 in progress, Little's law gives the time in the system:
  - 32 ÷ 250 = 128 ms.
  - That is most of the 150 ms p99.9 budget.

**How to prove it:** record "model load seconds" and host start-up time for each instance. Alert on start-up time-outs. Replay the three-minute eightfold rise, and plot p99.9 against instance count and requests in progress.

**2. Production architectural fix**

1. **Lower the concurrency to protect p99.9.** Measure the knee (the point where delay rises sharply) on a curve of delay against concurrency. Assume it is about 6 in progress (illustrative). At 60% CPU, this gives about 150 scores a second per instance at the target.
2. **Size always-ready capacity for the peak, not the average.** Say lunchtime starts at 300 and peaks at 2,400 authorisations a second (illustrative).
   - The peak needs 2,400 ÷ 150 = **16 instances**.
   - Add 2 for zone redundancy and for losing one instance.
   - That gives **18 always-ready instances** for the HTTP group through the lunch period.

   Always-ready instances do not count towards the maximum instance count. Learn requires at least two per group with zone redundancy. On a schedule, lower it to about 4 at night, and change it well before the rise (check whether the change restarts instances).

```bash
# shape only - check the current docs
az functionapp scale config always-ready set \
  -g rg-fraud -n fn-fraud-score --settings http=18
az functionapp scale config set \
  -g rg-fraud -n fn-fraud-score \
  --trigger-type http --trigger-settings perInstanceConcurrency=6
```

3. **An Azure Files mount (a shared drive) helps only a little.** Flex supports Azure Files and read-only Blob mounts. Learn suggests them to keep large models out of the app package, so deployment and package download get faster. But the whole model is still read into memory before the first score. At 150 MB/s over SMB (the file-sharing protocol) (illustrative), that takes about 8 s. New instances also share the drive's speed during the rise.
4. **A smaller model helps much more.** INT8 quantisation (storing model numbers in 8 bits) makes it about 4x smaller (about 300 MB) and makes scoring faster. The 5 s spare then becomes about 20 s. Quantisation changes the scores. So the fraud team and the model-risk team must test the catch rate and false-positive rate again before release.
5. **Fail safely.** Load the model before the host reports that it is ready. Keep a fallback that uses only rules. The risk team must accept the fraud loss it allows. It is a safety net, not a capacity plan.

**When it stops being serverless.** Move off serverless when any of these is true:

- always-ready instances cover most of the working day at high use (you pay like provisioned, with serverless limits);
- loading plus start-up takes more than about half of the 30-second limit, even after quantisation;
- you need model caches on the server itself, or GPUs.

A Container Apps dedicated workload profile or AKS has no fixed start-up limit, and lets readiness checks do the waiting. Functions Premium is the option in the same product family (check its start-up limits).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| 18 always-ready at lunch | The rise is handled with no cold starts | You pay for always-ready instances through the period |
| Lower concurrency | Protects p99.9 | More instances for the same traffic |
| Quantised model | Faster loading and scoring | Model-risk team must approve again. Small change in accuracy. |
| Files or Blob mount | Smaller package, shared model | Load time still limited by read speed |

**Where this stops working:** the peak may become unpredictable, such as a fraud attack at 03:00. Then scheduled always-ready capacity is there at the wrong time. A provisioned platform with a fixed minimum, and a model that loads fast, becomes the right answer.

**Edge cases and exceptions:**

- **Releases during lunchtime.** A change that restarts instances makes every always-ready instance load 1.2 GB again at the same time. Block releases for that period and deploy well before it.
- **Highest memory use during loading.** While loading a model, the file contents and the model in memory may both be held for a short time. So a 1.2 GB file may need clearly more memory while loading. Measure it. An out-of-memory restart during the rise costs another 25 s.
- **Two model versions during the rise.** If a model is published during the rise, older and newer instances score with different versions. One card can then be approved and, minutes later, declined. Fix the model version in configuration and release it like code.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep 6 always-ready instances and let on-demand instances cover the rest of the rise?
>
> **Quick answer:** Each on-demand instance needs about 35 s to become useful, and the rise adds about 12 authorisations a second, every second. The gap stays open during the whole climb, and any start that goes over 30 s fails completely. That is acceptable only if the fraud loss from the rules-only fallback in those minutes is less than the cost of always-ready capacity.

> 🔗 **Go deeper:** [Q14. Flex always-ready versus Premium pre-warmed](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed) · [Q58. Fraud model overruns a 40 ms authorisation slice](#perf-m02/h-q58-fraud-model-overruns-a-40-ms-authorisation-slice) · [Q120. Cold start is mostly dependency handshakes](#perf-m03/h-q120-cold-start-is-mostly-dependency-handshakes)

### Q115. Slow node start-up meets a flash-sale drop

> **Scenario.** A fashion shop's limited-edition sale on AKS takes traffic from 2,000 to 100,000 requests a second in under a minute. Pods are scheduled within seconds. But new nodes take four to six minutes to start and pull a 1.8 GB image, and checkout returns 503 errors the whole time. Compare low-priority placeholder pods, the Deallocate scale-down mode, node pools scaled in advance and smaller images. Which would you combine, and what does each cost while idle?

> **The idea:** A pod can't run until there is a server for it, and new servers take minutes. Spare or ready capacity covers that gap.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a fashion retailer releases a limited edition, and within a minute fifty times the usual number of shoppers arrive. The software is ready in seconds, but the extra servers take four to six minutes to appear. So shoppers see error pages, not a checkout, and the biggest moment of the season turns into complaints.

**The everyday analogy:** think of a railway on a festival weekend. Extra coaches are added before the train leaves, not after the platform is full.

- Coaches cleaned and parked nearby are deallocated (switched-off but kept) nodes.
- Staff sitting in reserved seats, who stand up when ticket holders board, are placeholder pods.
- A lighter coach design, which is the smaller image, makes every move faster.

Where the analogy breaks: a parked coach is surely ready in minutes. A deallocated node still has to boot (start up), so measure its start time and do not just trust it.

#### Architectural answer

**1. Root cause / core challenge**

"Pods are scheduled within seconds" hides the real problem. The pods are created, but they stay **Pending** (waiting) until a node exists. The cluster autoscaler (which adds servers) reacts to pending pods.

Then it waits for the VM to be created, the node to set up and a 1.8 GB image to download. That takes four to six minutes. The traffic arrives in under one minute.

Capacity that starts after the drop begins arrives after the drop is over. So all the extra capacity must exist before the drop starts.

**Maths (illustrative):**

- At 250 RPS per pod at the target delay, 100,000 RPS needs 400 pods.
- At 8 pods per 16-vCPU node, that is **50 nodes**.
- The normal 2,000 RPS needs 8 pods on 2–3 nodes.

**How to prove it:** read the cluster autoscaler events, and the time from `PodScheduled` to `Ready` for each pod, during the last drop. Put pending pods, ready endpoints and 503 errors on one timeline. The 503 errors should end when the new nodes become Ready.

**2. Production architectural fix**

Compare the four options, including what each costs while unused:

1. **Node pools scaled up in advance.** The drop time is known. So 30 minutes before (T minus 30), set the node pool minimum to 50 and the HPA (horizontal pod autoscaler) minimum to 400. Pods warm up (compile code, open connection pools) behind a readiness probe before traffic arrives.
   - **Idle cost:** 50 nodes at full price for the period, perhaps two hours.
   - **Risk:** the region may not have the capacity when you ask. So for big drops, also reserve on-demand capacity.
2. **Placeholder (pause) pods.** These are empty pods that hold space. Learn's pattern uses a PriorityClass of -1. Real pods push the placeholders out at once. The removed placeholders then make the autoscaler add new nodes behind you. The autoscaler ignores pods with priority below -10 when deciding to add nodes. So keep the placeholder class between -10 and 0.
   - **Idle cost:** the full price of every spare node, all the time.
   - **Use:** a small buffer (about 10–20%) for forecast errors during the drop period, not for your whole peak.
3. **Deallocate scale-down mode.** Removed nodes are stopped, not deleted. Learn says you then pay for the operating system and data disks, not compute, and container images stay stored on them. When you scale up, deallocated nodes start first. This skips both creation and image download. Measure the start time in your region. Do not assume it.
   - **Requirements:** managed OS disks (ephemeral, temporary, OS disks are not supported). Deallocated nodes stay registered as `NotReady`, and can count towards the autoscaler's limit of unready nodes.
   - **Idle cost:** disks only.
4. **Smaller images.** Rebuild on a chiseled (cut-down) .NET runtime base, so the image is a few hundred megabytes, not 1.8 GB. Add Artifact Streaming, which downloads only the parts needed to start. It needs a Premium ACR (container registry), Linux node pools, and pulling by tag, not by digest.
   - **Idle cost:** none. It costs engineering time.

**Combine them:**

- scale up in advance to 100% of the forecast at T minus 30;
- add a placeholder buffer of 20%, only for the drop period;
- give the drop pool Deallocate mode, for a second wave above the forecast;
- always release the smaller image.

In front of everything, put an admission queue or waiting room at the edge. Then extra demand waits in line and does not see 503 errors.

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

**Evidence.** Practise with a load test shaped like the drop, from 0 to 100,000 RPS in 45 s, on a cluster like production. To pass:

- no pending checkout pods after the start (T0);
- 503 errors under 0.1% (illustrative);
- p99 within budget.

Run it again after any change to the image or node pool.

**3. Key trade-offs**

| Option | What it fixes | Idle cost |
|---|---|---|
| Pool scaled in advance | Everything, when the time is known | Full nodes for the period |
| Placeholder pods | Handles a small surprise in seconds | Full buffer nodes, always |
| Deallocate mode | Skips creation and image download | OS and data disks only |
| Smaller image | Download time on every new node | None |

**Where this stops working:** the drop may not be planned, for example when something goes viral. Then there is nothing to scale up for in advance. Placeholders, Deallocate and the waiting room are your only tools, and the waiting room becomes the real capacity plan.

**Edge cases and exceptions:**

- **A new image on drop day makes the stored images useless.** Deallocate keeps the images a node downloaded before it stopped. If you release that morning, every restarted node downloads from the start. Freeze the image a day before.
- **Connections to other systems multiply.** At 400 pods with a pool of 20 connections each (illustrative), checkout opens 8,000 connections to its database and payment provider. Check those limits before T0, and set the pool size per pod to fit.
- **Minimums left high.** If nobody lowers the node pool minimum and the HPA `minReplicas` after the drop, you pay for 50 nodes for days. Schedule the lowering at T plus two hours, in the same pipeline that raised them.

#### Follow-up question and quick answer

> **Follow-up:** Would Node Auto Provisioning fix this instead of the cluster autoscaler?
>
> **Quick answer:** It chooses better VM sizes and packs nodes more efficiently. But it still creates VMs only after pods are waiting. It cannot beat a rise that is finished in 60 seconds, so you still need capacity in place before T0.

> 🔗 **Go deeper:** [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room) · [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images) · [Q123. Goal spikes outrun reactive autoscaling](#perf-m03/h-q123-goal-spikes-outrun-reactive-autoscaling)

### Q116. Blanket warm minimum costs a bank millions

> **Scenario.** A banking group had three cold-start (slow first request) incidents. Then its platform board ordered at least one warm instance for all 900 function apps and 300 container apps. Idle capacity now costs about 1.9 million a year. Yet usage data shows only 70 of those apps have a speed target that customers feel. How do you replace the single rule with speed classes? Who approves each class? How do you stop a team lowering a payment path's class to save money?

> **The idea:** Keeping every app warm costs money, but only some apps have users who feel a slow start. Sort apps by the speed they really need.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** after a few slow-start incidents, a bank told all 1,200 of its apps to keep a server running all the time. That costs about 1.9 million a year. Yet only 70 apps serve customers who would notice. The hard part is cutting the waste without a team quietly lowering the class of a payment app.

**The everyday analogy:** think of a hotel that cools all 1,200 rooms all summer, because three guests once arrived to a hot room. Most of the rooms are storerooms. Cool the rooms that guests book, and the corridors that lead to them.

Where the analogy breaks: hotel rooms do not depend on each other, but apps do. So a storeroom can be on the way to the best room. That is why classes are calculated from traces.

#### Architectural answer

**1. Root cause / core challenge**

The rule bought warm capacity as one safety measure for everything. It did not buy it for each latency SLO.

- Across 1,200 apps, 1.9 million is about 1,580 per app per year.
- Only 70 apps (6%) have an SLO that cold starts can break.
- So about 94% of the money buys nothing you can measure.

Just removing the rule would be wrong. Three incidents did happen somewhere. They were most likely in apps that a customer journey calls and **waits for** (synchronously), without anyone noticing. Also, one warm instance is not a safe minimum. On Flex Consumption with zone redundancy, Learn requires at least two always-ready instances per group.

**How to prove it:** join three sets of data:

- the list of apps;
- the SLO register;
- the dependency map from distributed traces in Application Insights (who calls whom and waits, on which journey).

Every app that a customer-facing app calls and waits for takes over that app's need for speed. Expect the real hot set to be about two to three times the 70 declared apps.

**2. Production architectural fix**

1. **Define three latency classes.**
   - **L0, hot path.** Part of a customer or payment journey where the caller waits, with a p99 SLO. At least 2 warm instances across zones, more before known peaks, and no cold starts on the request path.
   - **L1, interactive and tolerant.** Customer-facing, but its SLO allows an occasional cold start, for example p95 of 2 s. One warm instance during business hours, on a schedule, and zero at night.
   - **L2, background.** Events, batch jobs and internal tools. Scale to zero, and let queues hide the cold start.
2. **Make apps take on a class automatically.** A job runs each night and works out each app's class from the trace map. Anything an L0 app calls and waits for is L0. The team's declared class is a tag (`latency-class`). If the declared and calculated class differ, a ticket goes to the journey owner. The higher class applies until it is settled.
3. **Set who approves each class.**
   - **L0:** the journey's business owner, the SRE (site reliability engineering) lead and the service owner approve. Moving an app **out of** L0 also needs the operational-risk team's approval, because these apps support important business services under operational-resilience rules.
   - **L1 and L2:** the service owner declares it, and the platform team checks every quarter.
4. **Force it in the platform.** Only the pipeline's identity can write the tag. Changing it needs a pull request approved by the code owners of the journey. An Azure Policy rule blocks an L0 container app with fewer than 2 minimum replicas. The alias below is shape only. Check that it exists, or put the same check in the pipeline:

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

5. **Remove the money reason to cheat.** Charge L0 warm capacity to the **journey's** budget, for example the payments business line, not to the team. A team saves nothing by lowering the class, so there is no reason to do it. Use cheaper minimums where you can. Container Apps bills minimum replicas at a lower idle rate while they do no work.

**Savings estimate (illustrative):**

- 130 L0 apps × 2 warm × 1,580 ≈ 0.41 million.
- Plus 200 L1 apps, warm about a third of the time ≈ 0.11 million.
- Total is about 0.52 million a year.
- That saves about **1.4 million**.

**Rollout in stages.**

1. **Weeks 1–4:** list the apps, build the trace map and calculate classes.
2. **Trial:** remove the warm minimum from L2 apps in two business areas, with a cold-start SLI (measure) and a way to undo it within one day.
3. **Waves:** roll out one business area at a time, each with its own review of cold-start incidents.
4. **Ongoing:** classify again every quarter.

**Who decides, and how you measure success.** The platform board owns the standard. The COO (operations chief) approves the risk position. FinOps reports every month. Measure:

- unused cost per class;
- cold starts seen on L0 request paths (target zero);
- incidents caused by cold starts;
- the percentage of apps whose declared class matches the calculated class.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Warm minimum for everything | Simple. No classification work. | About 1.9 million a year, mostly wasted |
| Classes declared by teams | Cheap to run | Teams declare too low. Hidden hot paths. |
| Classes calculated from traces | Finds hidden dependencies | Needs traces everywhere and a nightly job |
| L0 paid by the journey | No reason to lower the class | Charging between business lines |

**Where this stops working:** most apps may turn out to be in chains where callers wait, behind customer journeys. Then the classes become almost the same as a rule for everything. The fix is then in the design: make more of those calls asynchronous (no waiting), instead of paying to keep them warm.

**Edge cases and exceptions:**

- **Sampling hides rare paths.** A dependency used only at month end may never appear in a week of sampled traces. Calculate classes over a long period, such as 90 days. Add the dependencies declared in code.
- **Asynchronous only in name.** A request and reply through a queue, where the caller waits for the answer, looks like messaging in a trace. But it behaves like a call that waits. Classify by whether a customer is waiting, not by how the message travels.
- **One app, two classes.** A function app with both a payment endpoint and a nightly batch gets L0 for both. Split it, so the batch can scale to zero.

#### Follow-up question and quick answer

> **Follow-up:** A team says its L2 batch must finish by 06:00 for reports to the regulator, so it cannot risk cold starts.
>
> **Quick answer:** That is a deadline for finishing work, not a latency SLO. Schedule a warm-up before the batch period, and measure the finish time against the deadline. Do not keep an instance warm all day and night.

> 🔗 **Go deeper:** [Q119. One hosting standard for 200 retail APIs](#perf-m03/h-q119-one-hosting-standard-for-200-retail-apis) · [Q64. Scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q117. Celebrity post needs 400 workers from zero

> **Scenario.** A creator with 30 million followers posts on a short-video app. The notification workers on Container Apps scale from zero to 400 replicas, which takes about six minutes. But the product promises push alerts to 95% of followers within 90 seconds. The follower count is known the moment the post is published. How do you scale up early from the post event itself, not from queue length? What minimum number of idle workers, if any, do you keep?

> **The idea:** Scaling from zero happens in steps and takes minutes. When you know the size of the event in advance, don't wait for the queue.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when a creator with 30 million followers posts, the app promises to notify almost all of them within a minute and a half. The sending workers start from zero and need about six minutes. So most fans hear about the post late, or never. Yet the size of the job is known the moment the post goes live.

**The everyday analogy:** think of a wedding caterer. The number of guests is known when the invitations go out, so you book 400 waiters for the day. You do not wait for plates to pile up and then call an agency that can only double your staff every half hour. Booking from the guest list is like scaling from the post event.

Where the analogy breaks: wedding guests arrive over an hour. A fan-out (one post sent to many) must run at full speed at once. The push providers' limits (quotas) are also a second kitchen that you do not control.

#### Architectural answer

**1. Root cause / core challenge**

The six minutes come from the Container Apps scaling rules:

- custom (KEDA, event-based scaling) rules check every **30 seconds** by default;
- each scale-up step is limited to `min(maxReplicas, desired, max(4, 2 × current))`, so replicas can at most double at each check.

From zero, that gives 1 → 4 → 8 → 16 → 32 → 64 → 128 → 256 → 400. Nine checks take about 4.5 minutes. Add replica start-up, and it is about six minutes. The queue length correctly says "400 now", but the step rule does not let the app get there faster.

**The speed you need:**

- 95% of 30 million in 90 s.
- That is 28.5 million ÷ 90 ≈ **317,000 pushes a second**.
- At about 1,000 pushes a second per replica (illustrative), that is about 320 replicas.
- So 400 leaves spare room.

Check that the push providers' limits can accept this too.

**How to prove it:** chart replica count against time and queue length for the last very big post. You will see steps of doubling, 30 s apart.

**2. Production architectural fix**

1. **Do not change `minReplicas` for each post.** Scale settings are under `properties.template`. So changing them creates a new revision (app version). Doing that on every post is slow and creates many revisions. Keep it for planned events.
2. **Treat a very big post as a batch job, not as a service load.** Sending one post to all followers is work with an end. So run it as a **Container Apps job**:
   - At publish time, a fan-out planner splits the follower list into ready-made shards (parts) of 10,000. That is 3,000 shard tasks, and it puts them in a queue.
   - The planner calculates R = ceil(30M × 0.95 ÷ (90 s × 1,000/s)) + headroom ≈ 400.
   - It starts ceil(R ÷ 50) = 8 runs of a manual job with **parallelism 50** (50 copies each). Each replica takes shard tasks until the queue is empty.
   - Job runs are started by API, so the app's check-and-double rule does not limit them. Measure replica start-up time in your environment, and keep the image small.
3. **Keep the always-running service for normal posts.** A normal post goes to the app that scales on queue length. It never needs more than a few dozen replicas.
4. **Choose the minimum from the doubling maths.**

| Minimum | Doublings to 400 | Time at 30 s per check |
|---|---|---|
| 0 | 9 | about 4.5 min plus start |
| 25 | 4 (50, 100, 200, 400) | about 2 min |
| 50 | 3 (100, 200, 400) | about 1.5 min |
| 100 | 2 (200, 400) | about 1 min |

   Jobs handle the very big posts, so the app's minimum only has to cover normal posts: about 10 replicas (illustrative). Container Apps bills replicas that wait unused at the minimum at a lower idle rate.

5. **Make the work smaller for the biggest accounts.** For creators with more than, say, 5 million followers, think about topic-based sending at the push provider. That is one API call per topic instead of 30 million device calls. Check each provider's topic limits and delivery guarantees.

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

**Proving it.** Every month, practise with a fake very big post to a test audience sent to the providers' sandboxes (test systems). Measure the time for the provider to accept 95% of sends, replica count over time, and the age of queue messages.

To pass, 95% must be accepted within 75 s. That leaves spare time under the 90 s promise.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Queue-scaled app only | Simple | Six-minute rise from zero |
| High minimum always | Fast for any post | Unused replicas day and night |
| Jobs started from the event | Capacity sized from the follower count | A planner, shards made in advance, job quota |
| Provider topics | Removes most of the work | Limits that differ by provider. Less control per user. |

**Where this stops working:** several very big posts may arrive in the same minute. Their jobs then compete for the environment's capacity and the provider's limit. You then need one global sending budget with priorities, for example sending to the most active followers first.

**Edge cases and exceptions:**

- **Followers change during sending.** Shards are made at publish time. So someone who blocked the creator a minute later can still get the push. Check the block list at send time.
- **A crashed replica sends a shard again.** If a replica fails halfway through a shard, the task is delivered again and the first half is sent twice. Save progress inside each shard. Use the providers' collapse identifiers (same-message IDs), so a duplicate replaces the first and does not appear twice.
- **Not every follower can receive it now.** Quiet hours, turned-off notifications and old device tokens make the real audience smaller. Agree with the product team whether the 95% means followers who can receive it, and calculate R from that.

#### Follow-up question and quick answer

> **Follow-up:** Why not simply keep 400 replicas warm all the time?
>
> **Quick answer:** The 90-second promise matters for a few hundred posts a day. Keeping 400 replicas all day and night, even at the idle rate, costs far more than a small minimum plus jobs started from the event. Compare the cost per delivered notification, not the cost per replica.

> 🔗 **Go deeper:** [Q70. Breaking-news pushes that arrive 40 minutes late](#perf-m02/h-q70-breaking-news-pushes-that-arrive-40-minutes-late) · [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum) · [Q63. KEDA asks for 600 pods that stay Pending](#sa-m02/h-q63-keda-asks-for-600-pods-that-stay-pending)

### Q118. Java pricing engines run cold for five minutes

> **Scenario.** A bank's derivatives pricing grid runs Java engines on a Flexible VM Scale Set. A new instance starts in 90 s. Then it runs at three times its normal p99 for four more minutes while the JIT compiler (compiles code while it runs) warms up. So every scale-out in busy markets makes quotes worse. Would standby pools of running, deallocated or hibernated (still in preview) VMs fix this? What does each state cost, and what warm-up must finish before an instance gets traffic?

> **The idea:** A new Java instance is slow twice: while it starts, and while the runtime optimises the code. Don't send it traffic until it is warm.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** each new pricing server is slow for its first few minutes, because it is still learning the job. Traders get slow, wide quotes (a big gap between buy and sell price) exactly when the market moves, and the trading desk loses deals.

**The everyday analogy:** think of a restaurant kitchen at the Friday rush that gives orders to a new cook the moment they arrive. The cook does not yet know where anything is, so every dish takes three times as long. A good head chef gives orders only when the cook's work area is ready.

Where the analogy breaks: a cook remembers the kitchen tomorrow. A JVM (Java virtual machine) forgets everything on restart, unless you hibernate it or give it an AOT cache (code prepared ahead of time).

#### Architectural answer

**1. Root cause / core challenge**

There are two cold stages, and a standby pool removes only one of them.

- **Infrastructure cold (90 s):** reserve the VM, boot, run extensions, start the JVM.
- **Runtime cold (about 4 minutes):** classes load, and the JIT watches the busy methods and compiles them again in a faster form. Memory (heap and code cache) settles. Pricing caches (curves, volatility surfaces, reference data) fill when first used.

The real fault is that the instance takes traffic **after the first stage**. The health probe answers "the process is up", not "the process is fast". So each scale-out adds capacity that prices at three times the normal p99 for four minutes.

In a busy burst, that slow capacity can be a large part of the group. Add 20 instances to a grid of 40, and a third of quotes come from cold engines.

**How to prove it:** split p99 by instance age (under 1, 1–5 and over 5 minutes). Plot the JVM's JIT compile time against delay for one new instance. The delay should become flat when compiling slows down.

**2. Production architectural fix**

1. **Let traffic in when the instance is warm, not just alive.** Point the Application Health extension (or the load balancer probe) at a `/ready` endpoint. It returns healthy only after warm-up passes. Until then, the instance is in the scale set but receives no quotes.
2. **Make warm-up clear and measurable.** At start-up, the engine loads curves, surfaces and fixed data, opens its market-data connections, and sends itself a saved mix of pricing requests. It reports ready when its p99 over the last 500 replayed requests is within 1.2 times the group's normal p99 (illustrative).
3. **Make the JIT stage shorter.** On JDK 25, use the AOT cache made from a training run. JEP 483 (a Java change proposal) stores loaded and linked classes. JEP 515 adds the method profiles (usage data), so the JIT compiles busy code sooner. Measure the gain, because it depends on the workload.
4. **Add a standby pool, and choose its state by which stage you want to remove.** Learn's standby pool page lists three states. Pool VMs finish their set-up steps before they are parked.

| Pool state | What you pay while parked | What it removes |
|---|---|---|
| Running | Compute, disks and networking | Both stages, if the VM warmed up in the pool |
| Deallocated | Disks and static IPs only | Set-up. Boot and JIT remain. |
| Hibernated (preview) | Disks and static IPs only | Boot and JIT. Memory comes back from the OS disk. |

   - **Running** is the only state that removes the four minutes today. Learn warns that running pool VMs are counted in autoscale calculations, so keep the pool small.
   - **Deallocated** saves the set-up time but leaves the JIT cold. It fixes about 90 s of 5.5 minutes.
   - **Hibernated** (memory saved to disk) looks best on paper, because the warmed JIT code comes back with memory. But it is preview. It is limited to listed sizes (up to 64 GB of RAM on the listed D and E v5 families). Capacity on resume is not guaranteed, and capacity reservations do not cover it. After resume, the engine must reconnect to market data and update old curves before it prices.
5. **Size the pool from the burst.** A burst may need 20 extra instances within two minutes. Then keep about 6 running and warm (illustrative), and 14 hibernated or deallocated for the second wave. Make the pool smaller outside trading hours with automation.
6. **Scale earlier.** Start scale-out from the length of the pricing queue or the request rate, not from average CPU. Also set a scheduled minimum before known events, such as official data releases.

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

- A running pool of 6 on a grid of 40 instances is 15% more compute in trading hours. Compare that with what wide quotes cost the desk.
- Replay warm-up delays new capacity, so it needs a pool or earlier scaling.
- Hibernation is cheap but preview, and cannot be reserved. Do not make it your only layer.

**Where this stops working:** bursts may arrive faster than the running pool can cover, and the second wave still needs four minutes. Then the answer is a larger warm group all the time, sized for the market changes you must keep quoting through.

**Edge cases and exceptions:**

- **The AOT cache is silently ignored** when the JDK build or class path differs from the training run, and the engine starts cold. Build the cache in the same pipeline step as the image. Alert on the JVM's mismatch warning.
- **A ready probe that keeps judging again.** Say `/ready` calculates p99 again for ever. Then one garbage-collection pause removes a warm engine and pushes its load onto the others. Once warm-up passes, keep it marked ready. Keep the liveness (is it alive) check separate.
- **Replaying the wrong mix.** Data saved on a quiet day trains the JIT on simple contracts (vanilla swaps). Then it must undo its fast code when unusual (exotic) ones arrive. Replay a busy day, and send the results nowhere (nothing is published).

#### Follow-up question and quick answer

> **Follow-up:** Why not just keep the whole grid at peak size during trading hours and have no pool?
>
> **Quick answer:** That is right if the peak is close to the average. When bursts are three or four times normal and happen a few times a day, a small running pool plus a parked second wave costs far less. Do the maths with your own usage curve.

> 🔗 **Go deeper:** [Q36. Flexible or Uniform for new scale sets](#sa-m01/h-q36-flexible-or-uniform-for-new-scale-sets) · [Q37. Zonal allocation failure blocks a scale-out](#sa-m01/h-q37-zonal-allocation-failure-blocks-a-scale-out) · [Q115. Slow node start-up meets a flash-sale drop](#perf-m03/h-q115-slow-node-start-up-meets-a-flash-sale-drop)

### Q119. One hosting standard for 200 retail APIs

> **Scenario.** A retail group is choosing one hosting standard for 200 APIs built by 25 teams: Flex Consumption, Container Apps or AKS. Half the APIs get under 5 requests a second at night. 30 are on the checkout path with a 300 ms p99 budget, and a few need 40,000 requests a second on peak days. How do you define speed classes that match workloads to platforms? What evidence must a team bring to get an exception?

> **The idea:** Different load patterns suit different hosting platforms. Standardise the way you choose, not one platform for every API.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group wants one way to host 200 APIs that behave very differently. Any single choice either wastes money on quiet APIs, or slows the ones that take customers' money.

**The everyday analogy:** a city makes a rule that every journey must use one kind of vehicle. A bus is wasteful for one night-shift worker. An auto-rickshaw (small three-wheeled taxi) cannot move a stadium crowd. So a sensible city defines types of journey, and lets each use the vehicle that fits.

Where the analogy breaks: a passenger can change vehicles tomorrow for free. Moving an API between platforms is a migration, so the class must be right at design time.

#### Architectural answer

**1. Root cause / core challenge**

"One platform" is the wrong thing to standardise. These 200 APIs have three different patterns of load, and each platform is cheapest for one of them:

- **Unused most of the time** (about 100 APIs under 5 RPS at night): scaling to zero matters most.
- **Sensitive to delay** (30 checkout APIs, 300 ms p99): warm capacity and predictable slow requests matter most.
- **Very high traffic** (a few at 40,000 RPS): control of the servers, reusing connections and planning quotas (limits) matter most.

Two platform facts shape the choice:

- **Flex Consumption** scales to zero. It offers instances of 512, 2,048 and 4,096 MB, allows up to 1,000 instances, and has always-ready instances for warm capacity. But all Flex apps in one subscription and region share one compute limit: **250 cores by default** (you can ask for more). One 4,096 MB app with 125 instances uses all of it.
- **Container Apps** scales replicas from 0 to 1,000 per revision. Its HTTP rule adds replicas based on concurrent requests. Minimum replicas keep it warm.

Do the maths for the big APIs:

- At 40,000 RPS and 5 ms of CPU per request (illustrative), you need 200 busy cores.
- At a 60% usage target, that is about 330 cores.
- On Flex, that one API would go over the default regional limit and leave nothing for any other Flex app in the subscription.

**2. Production architectural fix**

1. **Define classes by how the API behaves, not by what the team likes.**

| Class | Entry test | Default platform | Compulsory settings |
|---|---|---|---|
| P1 Delay-critical | On a money-making path with p99 of 500 ms or less | Container Apps on dedicated workload profiles | Minimum replicas at least the number of zones. No scale to zero. |
| P2 Standard | Steady daytime traffic, p99 SLO above 500 ms | Container Apps (consumption) | Minimum 1 in business hours |
| P3 Idle and event-driven | Under 5 RPS for long periods, can accept cold start | Flex Consumption | Always ready 0. Maximum instances limited. |
| P4 Extreme traffic | Over 10,000 RPS or special networking | AKS on the shared platform | Load-test evidence. Capacity reservation plan. |

   The limits in the table are illustrative. Set yours from measured curves.

2. **Make P1 a time budget, not a platform.** A checkout API gets its share of the 300 ms budget (for example 60 ms p99). It must prove that share under load at the expected peak.
3. **Manage the shared limit.** The platform team owns the regional Flex quota. It gives each app a share by setting maximum instance counts. Otherwise one app out of control can slow all the others.
4. **Evidence needed for an exception.** A team that wants a different platform brings:
   - a load-test curve (p50, p99, CPU and memory against RPS) up to 1.5 times the expected peak;
   - its spread of cold-start times from traces, if it wants to scale to zero on a P1 or P2 path;
   - cost per 1,000 requests at the expected volume, on both the default platform and the requested one;
   - a named on-call owner for the extra operations work (AKS means node pools and upgrades).
5. **Who decides.** The architecture review board approves classes and exceptions every month. The platform team publishes the scorecard. Finance also signs only those exceptions that raise cost per 1,000 requests by more than an agreed amount.
6. **Roll out in stages.** New APIs get a class at design review. Existing APIs move at their next major release, starting with the worst SLO misses.

**Success measures:** SLO results per class, cost per 1,000 requests per class, and the share of APIs that run in their default class (target 90%).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Three platforms, one class model | Each workload on its cheapest fit | Three sets of runbooks and skills |
| Container Apps as the default | Little operations work. Warm minimums. KEDA scalers. | Less control of servers than AKS |
| Flex for unused APIs | Almost no cost when unused | Cold starts. Shared regional limit. |

**Where this stops working:** the group may have too few platform engineers to run three platforms well. Then pick two (Container Apps and AKS), and accept a higher unused cost for the 100 quiet APIs.

**Edge cases and exceptions:**

- **An API that changes class without anyone noticing.** A P3 lookup gets called from checkout, so it now starts from zero on a 300 ms path. Scan traces every week for P2 and P3 services on a P1 critical path, and change their class.
- **Seasonal giants.** A gift-card API is quiet for eleven months and needs P4 traffic in December. Class it by its worst month. Or run it on Container Apps with a high minimum only for that season.
- **A limit you cannot afford to share.** The Flex quota is per subscription and region. Put P3 apps that must never be slowed in their own subscription. The quota then also limits how far a problem can spread.

#### Follow-up question and quick answer

> **Follow-up:** A P1 team wants Flex with always-ready instances. Do you allow it?
>
> **Quick answer:** Yes, if the evidence supports it. Always-ready instances do not wait for on-demand scale-out, so a P1 API with a steady minimum can meet its p99 on Flex. The team must show the p99 at the expected peak, including the instances added on demand above the minimum. It must also fit that peak inside its share of the quota.

> 🔗 **Go deeper:** [Q14. Flex always-ready versus Premium pre-warmed](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed) · [AKS vs Azure Container Apps lens](#k8s-autoscaling/h-aks-vs-azure-container-apps-lens) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q120. Cold start is mostly dependency handshakes

> **Scenario.** A grocery app's basket API runs on Flex Consumption. It takes 3.1 s on a cold instance and 90 ms when warm. Tracing shows platform start is only 0.5 s. The rest is work all done on the first request. It includes DNS lookups through private endpoints, getting an Entra ID token, reading Key Vault and opening an Azure SQL connection pool. How do you prove where the cold time goes? Which set-up steps do you move, delay or cache?

> **The idea:** The platform can start quickly while the app's own set-up is slow. Move set-up out of the first request and run steps together.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the first shopper on a new server waits more than three seconds, because the app starts getting ready only when that shopper arrives. Most of the wait is the app's own set-up, so the team can fix it.

**The everyday analogy:** a bank branch opens at 10:00. The cashier opens the safe, counts the cash and logs in only when the first customer reaches the window, one job after another. A better branch does those jobs at the same time, at 09:30.

Where the analogy breaks: a branch opens once a day at a known time. Instances start at times that nobody chooses. So the set-up must run by itself, and one slow job must not keep the doors closed.

#### Architectural answer

**1. Root cause / core challenge**

The platform is not the problem: only 0.5 s of the 3.1 s is the host. The other **2.6 s is the app's own start-up**. A shopper pays for it because it runs **one step after another, inside the first request**. A typical split looks like this (illustrative until you measure):

- DNS for four private-endpoint names, each through a chain of forwarding DNS servers: about 0.4 s.
- The first token through `DefaultAzureCredential`, which tries Environment and Workload Identity sign-in before Managed Identity: about 0.5 s. Learn recommends one specific credential, such as `ManagedIdentityCredential`, in production, partly to avoid this delay.
- Several Key Vault secret reads, one after another, each with its own token and TLS handshake: about 0.6 s.
- The first SQL connection (TCP, TLS, Entra sign-in and login): about 1.1 s.

Two design faults make it worse. Everything happens **in a line**, and everything is done **only when first needed, during the request**.

**How to prove it:** wrap each set-up step in an OpenTelemetry span (timed block in a trace) with an attribute such as `init.phase`. Mark the first request on each instance as cold. Then compare cold and warm traces:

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

For each step, choose: move it, delay it or cache it.

1. **Move it out of the request and run steps at the same time.** Do set-up in a hosted service at start-up. Use `Task.WhenAll` over the steps that do not depend on each other. The cold cost then becomes the slowest step (about 1.1 s), not the total (2.6 s).
   - Keep it well inside the 30-second host start-up limit that Learn documents for Flex.
   - Make it fail softly: a slow Key Vault must not stop the host from starting.
   - A warmup trigger can run this work at scale-out. Check the current docs for Flex support.
2. **Fix the credential.** Use `ManagedIdentityCredential` directly, or set `AZURE_TOKEN_CREDENTIALS` so the chain skips credentials that cannot work. Register one credential instance as a singleton (one shared object), so all clients share its token cache.
3. **Remove the Key Vault reads you do not need.**
   - Connect to Azure SQL with Microsoft Entra authentication, so there is no password to fetch.
   - Turn the other secrets into Key Vault references in app settings. The platform reads and caches them (check in the current docs that Flex supports network-restricted vaults).
   - Delay secrets that the basket path never uses.
4. **Cut DNS cost.** Link the private DNS zones to the app's VNet (virtual network). Then names resolve in Azure DNS, not through a forwarder in your own data centre. Reuse connections (`SocketsHttpHandler` pooling), because every new connection pays for DNS.
5. **Open the SQL pool early.** Set `Min Pool Size` to a small number, such as 2. The pool then opens connections at start-up, not on the first basket.
6. **Keep a warm minimum for the HTTP group.** Set always-ready instances (at least two if zone redundancy is on). Then most shoppers never meet a cold instance.
7. **Guardrail.** Add a CI test that starts the app cold on the real network path. It fails if the time to be ready grows by more than 20% (illustrative).

**Expected result:** about 0.5 s of host start plus about 1.1 s of set-up at the same time, all before any request arrives. The first shopper on a new instance then gets close to the warm 90 ms.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Set-up steps at the same time at start-up | Cold cost is the slowest step, not the total | Start-up code to maintain. Failures need a fallback. |
| Key Vault references | Fewer calls while running | Values refresh on the platform's schedule, not at once |
| Always-ready instances | Shoppers rarely meet a cold instance | You pay all the time, with no free allowance |
| SQL pool opened early | No login on the first request | Each instance holds unused connections |

**Where this stops working:** most traffic may reach new instances, for example bursts from zero many times a day. Then start-up must be faster than the scaling needs. Keep a larger always-ready minimum, or move the API to a platform with permanent replicas.

**Edge cases and exceptions:**

- **One private DNS zone is not linked.** That name then gives the public address. The network drops the traffic, and the connection waits for its full timeout. Make the CI cold-start test look up every dependency name and fail if it gets a public address.
- **The identity service is slow at start-up.** The first token request on a new instance can fail or pause for a moment. Retry it with a short wait, inside the start-up time budget. Do not fail the host.
- **A warm pool multiplied by scale-out.** A `Min Pool Size` of 2 is nothing on five instances. In a big burst it is hundreds of unused sessions. Multiply it by your maximum instance count, and check the database tier's limits (check the current docs).

#### Follow-up question and quick answer

> **Follow-up:** The team wants to cache the SQL access token for 24 hours to save the token call. Is that a good idea?
>
> **Quick answer:** It is already cached. The credential caches tokens and renews them before they expire, so one shared credential instance is enough. A home-made 24-hour cache risks using an expired token, and adds no speed after the first call.

> 🔗 **Go deeper:** [Q64. Scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost) · [Q14. Flex always-ready versus Premium pre-warmed](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed)

### Q121. Feed ranking GPUs take 12 minutes to join

> **Scenario.** A social platform's GPU nodes for feed ranking take 12 minutes to join the cluster, while drivers load and a 20 GB model is copied. So for the first quarter-hour of the evening peak, a cheaper ranker is used. Six product teams share the GPU budget, and each wants guaranteed capacity. Do you buy on-demand capacity reservations, keep a warm pool or accept the cheaper ranker? How do you put a price on the engagement lost in those 12 minutes?

> **The idea:** Getting a machine, preparing it and sharing it between teams are separate problems. Each one needs its own answer.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the GPU servers that rank the feed take 12 minutes to get ready. So every evening peak starts with a worse feed. Six teams share the budget. The question is who pays to be ready, and what the worse feed costs.

**The everyday analogy:** a cricket captain wants a fast bowler for the last overs. Booking a seat in the changing room (a reservation) means the bowler can be there. But a bowler who arrives from home still needs twelve minutes to warm up. Meanwhile a part-time bowler (the fallback ranker) gives away runs.

Where the analogy breaks: you can always book a seat, but some GPU types cannot be reserved at all.

#### Architectural answer

**1. Root cause / core challenge**

Three different problems are mixed together:

- **Availability:** will Azure give you GPUs at 19:00? Only a capacity reservation guarantees that.
- **Warm-up:** once you have the node, it still needs 12 minutes for drivers and a 20 GB model. A reservation does not help with this.
- **Sharing between teams:** six teams each want a guarantee from one budget. So you need a priority system, not six private pools.

Check the reservation option before you design around it. Learn's capacity reservation page lists GPU types that support reservations (for example NC A100 v4) and types that **do not** (ND-series and NCads H100 v5). You pay for reservations at the VM rate whether or not a VM runs. Reserved-instance and savings-plan discounts still apply.

**How to prove where the 12 minutes go:** record the time of each step. The steps are: node created, driver ready, image downloaded, model on disk, model loaded and first request ranked. Most teams find that most of the 12 minutes is copying and loading the model, not the driver.

**Worked example** (at an illustrative speed of 40 MB/s on one stream):

- Copying 20 GB (20,000 MB) takes 500 s.
- That is about 8.3 of the 12 minutes.
- About 3.7 minutes are left for creating the node, drivers and loading.
- At the 1 GB/s in step 1, the same copy takes about 20 s.

**2. Production architectural fix**

1. **First make the 12 minutes shorter. It is the cheapest lever.**
   - Use the GPU driver installation managed by AKS, or a fixed operator version, so drivers are not compiled when the node joins.
   - Stop copying 20 GB at join time. Keep the model on a data disk or local cache that stays after scale-down. Or download it in parallel pieces from Blob Storage to local NVMe (very fast disk). At about 1 GB/s (illustrative), that takes about 20 s.
2. **Park nodes switched off instead of deleting them.** Use Scale-down Mode `Deallocate`. AKS then keeps the OS disk and stored images, and starts stopped nodes before it creates new ones. You pay only for disks while they are parked. There is no capacity guarantee, so combine this with step 3 for the guaranteed level.
3. **Reserve only the guaranteed level.** Some GPUs must exist at peak. For these, put a capacity reservation group on the node pool, if the SKU (server type) supports reservations. Learn says to attach the group when you create the node pool (check the current docs for a way to add it later). Keep the reservation only for the evening period if you can delete and create it again reliably. Otherwise keep it all day and include that in the price.
4. **Run one shared GPU pool with priorities, not six pools.**
   - Each team gets a guaranteed share (a limit on GPU requests), plus extra use at lower priority.
   - Feed ranking at peak is the highest class. Batch jobs and experiments run at low priority. They are stopped (preempted) when ranking needs the GPUs.
5. **Keep the fallback ranker as the safety net**, and measure what it costs.

**Putting a price on the 12 minutes.** Use a controlled test (a holdback), not a guess:

- For a week, give a small random group of users the cheap ranker. Measure the difference in session length, interactions and ad views per session.
- Value = sessions that start in the fallback period × engagement lost per session × value of one unit of engagement.
- Illustrative: 6% of daily sessions start in that period, and the cheap ranker cuts their engagement by 3%. The daily loss is then about 0.18% of engagement. Multiply by revenue per point of engagement, and compare with the yearly cost of warm or reserved nodes.

**Who decides:** a GPU capacity council owns the shares and the reservation budget. Its members are the platform lead, the six product leads and a finance partner. Success is measured by minutes on the fallback ranker per peak, GPU use and cost per thousand ranked feeds.

**3. Key trade-offs**

| Option | Guarantees | Idle cost | Delay left |
|---|---|---|---|
| Capacity reservation only | Capacity exists | Full VM rate for each reserved GPU | 12 minutes unless you also fix warm-up |
| Switched-off pool | Nothing | Disks only | Start time plus model load |
| Running warm pool | Everything | Full VM rate | None |
| Accept the fallback | Nothing | None | 12 minutes of lower engagement |

**Where this stops working:** the GPU type you need may not be reservable, and the region may be short of it. Then no pool design guarantees the peak. The fallback ranker must become good enough, or ranking must move some work to a second region.

**Edge cases and exceptions:**

- **A model release on a peak night.** A new version makes the cache useless, and every node copies 20 GB at once. Release models in the afternoon, put them on the data disks before 19:00, and keep the old version so you can go back.
- **Stopped batch jobs lose their work.** Experiments stopped at 19:00 can lose hours of work. Require frequent saving of progress (checkpointing) as a condition for using the low-priority level.
- **The holdback test makes the loss look too big.** Some users who get the cheap ranker just come back later. Choose users at random, run across weekends, and count who returns the next day.

#### Follow-up question and quick answer

> **Follow-up:** One team says its experiments need guaranteed GPUs too. How do you answer?
>
> **Quick answer:** Price a guarantee by the user delay it protects. Experiments get a guaranteed share outside peak hours, and extra use at low priority, and they are stopped at 19:00. If the team wants a guarantee at peak, it pays for its own reserved capacity from its own budget.

> 🔗 **Go deeper:** [Nodes: the cluster autoscaler versus Node Auto Provisioning](#k8s-autoscaling/h-nodes-the-cluster-autoscaler-versus-node-auto-provisioning) · [Q161. Peak compute that regions could not supply](#perf-m04/h-q161-peak-compute-that-regions-could-not-supply)

> **Mini-challenge:** A bank's platform team suggests one rule to cut compute cost. Apps tagged customer-facing keep 2 warm replicas, and everything else scales to zero. The mobile account-overview journey (p99 target 800 ms) is customer-facing. But it calls a card-controls service and waits for it, and card-controls is tagged internal. After the change, about 2% of overview calls reach a cold card-controls instance. It takes 3.4 s to start, mostly Key Vault, token, DNS and SQL set-up, done one after another. What happens to p99, and what standard fixes it?

<details><summary>Answer</summary>

The p99 marks where the slowest 1% of calls begins. 2% of overview calls wait for a cold start. So the whole slowest 1% is inside the cold group. The journey's p99 is therefore at least **3.4 s**, against an 800 ms target, even though 98% of calls are fine.

The mistake is in the tag, not in the team. As [Q116](#perf-m03/h-q116-blanket-warm-minimum-costs-a-bank-millions) argues, an app takes the latency class of whatever calls it and waits for it. A declared tag cannot see that.

So calculate the class instead. A nightly job follows the dependency map from traces and marks card-controls as L0. A policy blocks any L0 app with fewer than 2 minimum replicas.

Charge that warm minimum to the journey's budget, so no team saves money by lowering the class.

Then make the cold start shorter anyway, as in [Q120](#perf-m03/h-q120-cold-start-is-mostly-dependency-handshakes). Run the independent set-up steps at the same time at start-up. Then the cost is the slowest step, not the total.

</details>

## Autoscaling strategy design (Q122–Q130)

### Q122. Scaling checkout out only hammers the gateway

> **Scenario.** A shop's checkout pods autoscale on CPU. The payment gateway behind them accepts 2,000 transactions a second. On sale day, checkout scales from 40 to 220 pods, each opening its own connections and retries. The gateway starts returning 429s. Successful payments fall 18% while the cluster looks healthy. When should autoscaling stop? How do you tie a service's maximum size and concurrency to what the next service can take?

> **The idea:** Adding pods can't add capacity that the next service doesn't have. Set the maximum from the limit of the service behind.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** on sale day the shop keeps adding checkout servers. But they all send to one payment provider that takes 2,000 payments a second. The extra servers flood it, it refuses requests, and fewer shoppers pay. Meanwhile the shop's dashboards look fine.

**The everyday analogy:** a toll station opens 20 booths in front of a two-lane bridge. More booths only send cars into the jam faster. Drivers who are turned back drive round and join the queue again. A traffic light that lets cars through at the bridge's real speed moves more traffic.

Where the analogy breaks: a jammed bridge still moves slowly. An overloaded gateway uses capacity to reject work, so it completes less than it could.

#### Architectural answer

**1. Root cause / core challenge**

The HPA scales on what the checkout pods feel (CPU). But checkout's real capacity is the gateway's **2,000 transactions a second**. Once the pods can already send 2,000 TPS, each new pod adds no payment capacity. It only adds connections, requests in progress and retries.

Use Little's law to see the overload. Little's law says: requests in progress = requests per second × time per request.

- Take a gateway delay of 250 ms (illustrative). Then 2,000 TPS needs about **500 requests in progress**.
- If each of 220 pods allows 10 payment calls at once, the pods can send 2,200 at a time.
- That is more than four times what the gateway handles.

The gateway queues requests and then rejects them with 429. Each pod then retries, often three times. So the load sent can be almost four times the real demand. The gateway uses its capacity to refuse work, and successful work falls: the 18% drop.

The cluster looks healthy because the pods are fine. The failure is in a shared downstream system that no pod-level metric can see.

**How to prove it:** on one chart, plot these. Gateway calls per second (attempts and successes), the 429 rate, the share of calls that are retries, and checkout replicas. Successes should stop rising near 2,000, then fall as replicas and retries rise.

**2. Production architectural fix**

1. **Stop the retry storm today.**
   - Never retry a 429 sooner than its `Retry-After` value says. Never retry after the checkout's own deadline.
   - Add a retry budget: retries may be at most 10% of first attempts (illustrative). Above that, fail quickly.
2. **Work out the scaling maximum from the downstream limit.** Say one pod can send 25 payments a second at its CPU target (measure it). Then 2,000 ÷ 25 = 80 pods fill the gateway. Set `maxReplicas` to about 90 for the payment path. Scaling further wastes money and does harm.
3. **Turn the gateway contract into one shared budget.** Send all payment calls through one payment adapter (a small service, or an egress gateway). It owns:
   - a token bucket (a rate limiter) at the agreed 2,000 TPS, set a little below it;
   - a global limit of about 500 requests in progress, from Little's law;
   - the only retry policy for the gateway.

   Limits per pod alone do not work, because each pod's share changes every time the HPA scales. If you must use limits per pod, set each one to the global limit divided by `maxReplicas`.
4. **Queue the extra payments instead of rejecting them.** When the bucket is empty, checkout saves the order as "payment pending" and shows a confirmation page. A worker process sends pending payments at the agreed rate. Shoppers wait some seconds for confirmation instead of seeing errors.
5. **Scale on the right signal.** Scale payment workers on the length of the pending-payment queue, limited by the agreed rate. Scale checkout front ends on concurrent requests, not CPU.
6. **Guardrails.**
   - Alert when the 429 rate goes above 1% or the retry share goes above 5%.
   - Load-test against a fake gateway that enforces 2,000 TPS. Then the limit is tested before sale day.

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
| Maximum based on downstream | You do not overload yourself | Some shoppers wait in a queue at peak |
| Central payment adapter | One budget, one retry policy | An extra network step, and a part that must be highly available |
| Pending-payment queue | Orders accepted at any rate | Confirmation comes later. More states to handle. |

**Where this stops working:** the business may not accept late confirmation. Then the only fix is more gateway capacity: a higher contract limit, or a second acquirer (card payment processor) with traffic split between them.

**Edge cases and exceptions:**

- **Several adapter copies means several buckets.** Three copies, each with a 2,000 TPS bucket, send up to 6,000. Divide the agreed rate by the number of copies, or use a shared limiter.
- **A payment sent twice.** A shopper refreshes while the order is pending, and both attempts reach the gateway. Send one idempotency key per order with every attempt, so it is paid only once.
- **Someone else uses your budget.** The limit may count every call on one merchant account. Then a staging load test uses up production's 2,000 TPS. Use separate credentials outside production, and check what the limit counts.

#### Follow-up question and quick answer

> **Follow-up:** The gateway raises the limit to 3,000 TPS for the next sale. What changes?
>
> **Quick answer:** Change the bucket, the in-progress limit (about 750 at the same delay) and `maxReplicas` together, from one setting. Then run the load test again at 3,000, because the gateway's delay at its new limit may be different.

> 🔗 **Go deeper:** [Q76. Hidden SDK retries turn throttling into 28-second checkouts](#perf-m02/h-q76-hidden-sdk-retries-turn-throttling-into-28-second-checkouts) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)

### Q123. Goal spikes outrun reactive autoscaling

> **Scenario.** A live-sports social app gets 20 times more traffic within 90 s of a goal in a big match. Autoscaling on AKS that reacts to load needs about four minutes to catch up. So timelines show old scores, and posting fails for a minute after every goal. Match and kick-off times are known weeks ahead. How do you combine planned scale-up, spare capacity during live matches and reactive rules? How do you avoid paying peak prices for the whole 90 minutes?

> **The idea:** Automatic scaling reacts after load rises, so it loses to a spike of a few seconds. Scale early for events you know about.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a goal brings twenty times the normal traffic within 90 seconds, but the servers take four minutes to grow. Fans see old scores and cannot post at the moment they care most.

**The everyday analogy:** a wedding caterer knows that dessert will be announced at some time, and every guest will rush to the counter. They do not know the minute. So they keep extra staff in the room all evening, and prepare trays of the same sweet (gulab jamun) in advance, because everyone wants the same thing.

Where the analogy breaks: guests eat dessert once. Fans refresh again and again, and a second goal can come two minutes later.

#### Architectural answer

**1. Root cause / core challenge**

A reactive loop cannot win a 90-second race. Add up the chain:

- The HPA reads metrics every 15 s by default. Its default scale-up adds at most 4 pods or 100% of current replicas every 15 s.
- New pods that need new nodes wait for the cluster autoscaler (it checks every 10 s), and then for nodes to be created and images downloaded.

That is where the four minutes go. The **time** of a goal is unknown, but its **shape** is known. In a match period it will happen, and it will look the same each time.

The bigger mistake is to think the 20-times spike is all computing. Most of it is people reading the same things: the score, the goal video, the trending posts. Only a small part is unique work, such as posting.

**How to prove it:** split the goal spike by endpoint (API address). In most apps, score and timeline reads are most of it. Posts are a small part.

**Worked example:**

- Start with 20 pods (illustrative). A 20-times spike needs 400.
- With at most doubling every 15 s, the HPA goes 20, 40, 80, 160, 320, 400.
- That is about 75 s, and only if nodes exist.
- The rest of the four minutes is creating nodes and downloading images. No HPA setting makes that shorter.

**2. Production architectural fix**

1. **Make the spike smaller before you scale for it.**
   - Serve scores and "goal" cards from the edge or from a shared cache, with a TTL of a few seconds. Send score changes over the real-time channel, so apps do not keep asking (polling).
   - Put new posts into a queue and confirm them at once. Send them to followers later (asynchronously).

   Worked example (illustrative): say 80% of spike traffic is reads, and the cache answers 95% of those. Then origin load during a goal is 20 × (0.8 × 0.05 + 0.2) = **4.8 times** normal, not 20 times.
2. **Scale up on a schedule.** Use a KEDA `cron` (timed) trigger for each match period. It raises the minimum replicas from 30 minutes before kick-off until 20 minutes after full time. Create the schedule from the match-list data feed, not by hand.
3. **Keep spare pods for one goal.** During the period, keep minimum replicas at the level a goal needs after caching (about 5 times normal in the example). A goal then lands on pods that already exist.
4. **Keep spare nodes with placeholder pods.** Run low-priority placeholder pods sized for a second burst (for example a quick second goal or a penalty). Real pods push them out in seconds. The cluster autoscaler then replaces the placeholders in the background.
5. **Tune reactive rules for the rest.** Scale up on requests per second or concurrent requests, and allow 100% growth every 15 s. Set a scale-down stabilisation window (waiting time before removing pods) of about 10 minutes. Then pods stay through the replay, the video referee check (VAR) and the celebrations.
6. **Group matches by expected audience.** Only the biggest matches get the full minimum. A small match gets a lower minimum and relies on reactive scaling.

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

**What you pay.** You pay for the goal minimum only during match periods, not all week. Within a match, you pay about 5 times normal, not 20 times. Placeholder nodes are the main extra cost. Size them for one extra burst, not for the worst case.

**3. Key trade-offs**

- **Caching scores at the edge** gives huge spare capacity cheaply, but scores can be a few seconds old. Keep the push channel as the true source.
- **A scheduled minimum** is predictable, but costs money even if nobody scores. Set it by audience size.
- **Placeholder nodes** save seconds of reaction time, but they are unused nodes you pay for.

**Where this stops working:** the spike may be mostly unique work, such as personal feeds rebuilt for each user. Then caching cannot make it smaller. The minimum must then cover the full spike, or you turn off some features (for example, pause recommendations) for the first minutes after a goal.

**Edge cases and exceptions:**

- **A match moves at short notice.** A schedule made last week scales up on the wrong evening. Make it again every day from the match feed. Give the on-call engineer a manual "match on" switch.
- **A goal cancelled by VAR.** Cached goal cards show the old score until the TTL expires. Send corrections as their own event. Never rely on expiry to cancel a goal.
- **Your own push causes the rush.** Millions of apps fetch the video in the same second after the push. Add a random delay (jitter) in the app to fetches started by a push (for example over 2 s, illustrative).

#### Follow-up question and quick answer

> **Follow-up:** Extra time is added, and the cron period ends at the planned time. What happens?
>
> **Quick answer:** Do not let a timer end a live event. End the period from the match-state feed ("full time" plus 20 minutes). Keep the cron end only as a backup, set later than any realistic finish.

> 🔗 **Go deeper:** [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room) · [The HPA: a controller with a formula](#k8s-autoscaling/h-the-hpa-a-controller-with-a-formula) · [Q163. Minimum capacity for an 08:00 fivefold surge](#sa-m04/h-q163-minimum-capacity-for-an-08-00-fivefold-surge)

### Q124. Market open defeats predictive autoscale

> **Scenario.** A retail brokerage's order router on a VM Scale Set sees load jump 30 times in the first second after the market opens. The team turned on predictive autoscale. But it predicts only average CPU, needs at least seven days of history and is confused by short holiday weeks. So on some mornings it scales too late. When is predictive autoscale the right tool? What would you use for a peak whose time is known to the second?

> **The idea:** A forecast based on past patterns can miss a sharp, known moment. For a time you already know, use a schedule.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when the market opens, the order router gets thirty times its normal load in one second. The tool that predicts load from past weeks is wrong after holidays, and always a little late. So some mornings, orders are slow at the most valuable moment of the day.

**The everyday analogy:** a station manager does not look at last week's average crowd to guess when the 08:12 train arrives. They read the timetable, and have staff on the platform before the doors open. Guessing from habit fails after every public holiday.

Where the analogy breaks: you can see a platform crowd growing before the train. Orders at the opening arrive in the first second, with no growth to watch.

#### Architectural answer

**1. Root cause / core challenge**

The team understands predictive autoscale correctly. Learn says it:

- supports only VM scale sets, and only the `Percentage CPU` metric with `Average` aggregation;
- needs at least seven days of history, and is most accurate over a rolling 15 days;
- is designed for repeating patterns, and suggests scheduled autoscale for monthly or yearly patterns;
- only adds instances (scale out), and can start them 5 to 60 minutes before the expected need.

So it **forecasts habits**. The market opening is not a habit. It is an **appointment**: a known time, on known days, with known exceptions (holidays, half days).

A model that learns weekdays will be wrong after every short week. Even when it is right, average CPU is a late and flattened signal for a load that jumps 30 times in one second.

The deeper point: **no autoscaler can react within one second.** The capacity for the first second must already be running and warm before the opening bell.

**How to prove it:** put the forecast from the predictive chart over the real CPU, for the mornings after each holiday. Plot instance count against order arrivals for the first 60 seconds after the opening.

**Worked example (illustrative):**

- 10 s at 30 times normal load, then 50 s at 3 times.
- The average over the minute is (10 × 30 + 50 × 3) ÷ 60 = 7.5 times.
- So the smoothed signal shows the first seconds four times too low, and arrives after they are over.

**2. Production architectural fix**

1. **Replace the forecast with a calendar.** Use autoscale profiles:
   - a repeating profile for trading days, which raises the minimum instance count to the opening-peak level 45 minutes before the opening (illustrative. this time must cover start-up plus warm-up);
   - fixed-date profiles for holidays, half days and special sessions, made every quarter from the exchange calendar by a pipeline, not typed by hand;
   - the normal reactive CPU rules as the backup for surprises.
2. **Size the minimum with maths, not CPU** (illustrative numbers).
   - One warm instance routes 400 orders a second at its p99 target.
   - Normal load is 1,000 orders a second, and the first second brings 30 times that.
   - You need 30,000 ÷ 400 = 75 instances, plus spare equal to one zone.
3. **Prepare what the instance needs before the opening.** Instances must have:
   - FIX or API sessions to trading venues logged in;
   - reference data and risk limits loaded;
   - the runtime warmed up by replaying saved traffic from before the opening.

   Send traffic only when a ready probe passes, as in [Q118](#perf-m03/h-q118-java-pricing-engines-run-cold-for-five-minutes).
4. **Spread out the first second where market rules allow.** Orders entered before the opening go to the opening auction anyway. Accept and save them early. Then release them at a controlled speed at the opening, not all at once.
5. **Keep a standby pool for the reactive part.** A small pool of switched-off VMs makes surprise scale-outs later in the day faster.
6. **Scale in carefully.** Keep the opening minimum until the first burst has passed (for example 15 minutes). Then let reactive rules take over.

**When predictive autoscale is the right tool:** for steady daily or weekly patterns that change slowly, where being a few minutes early is enough. Examples are back-office services or a research website. Start in forecast-only mode. Compare the forecast with what really happens before you let it scale.

Session boundaries (opening and closing times) matter too. US 23/5 trading (23 hours, 5 days) has been live since 6 December 2026. A broker that sends orders there has more known boundaries each day. A calendar handles that. A model that learns habits does not.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Calendar profiles | Exact timing. Handles holidays. | A pipeline to maintain. A missed calendar entry hurts. |
| Minimum sized for the first second | Meets p99 at the opening | Unused capacity before the opening |
| Accepting early and releasing at a controlled speed | Flattens the spike | Must follow auction rules and be fair |

**Where this stops working:** an unplanned event may create an opening-sized spike at an unknown time, such as a market-wide trading stop ending, or major news. Then only spare capacity that is always running, or admission control (refusing or queuing extra requests), will protect p99.

**Edge cases and exceptions:**

- **Clocks change on different dates.** The US and the UK change clocks on different weekends. So a profile in the wrong time zone is one hour wrong for a week or two. Set each profile's time zone to the exchange's time zone.
- **Warm too early, old data at the opening.** Instances warmed 45 minutes before can miss risk limits changed at 09:20. Reload reference data and limits a few minutes before the opening.
- **A burst that lasts longer than the hold.** If news keeps load high, a fixed 15-minute hold passes control to reactive rules at the worst moment. End the hold based on the load, with the timer as a backup.

#### Follow-up question and quick answer

> **Follow-up:** The calendar pipeline fails, and a holiday profile is missing. What protects you?
>
> **Quick answer:** Make the default safe. The repeating profile raises capacity every weekday unless a holiday entry removes it. A missing entry then costs money, not orders. Raise an alert if next month's calendar is not published by a set date.

> 🔗 **Go deeper:** [Q2. Autoscale flapping during a ticket on-sale](#sa-m01/h-q2-autoscale-flapping-during-a-ticket-on-sale) · [Q163. Minimum capacity for an 08:00 fivefold surge](#sa-m04/h-q163-minimum-capacity-for-an-08-00-fivefold-surge)

### Q125. Sixty teams exceed the regional vCPU quota

> **Scenario.** On Black Friday, a shop's AKS clusters stopped scaling at 70% of the planned peak, because the region's vCPU (virtual processor) limit ran out. The maximum replica counts set by 60 teams added up to three times the limit, and nobody owned the total. How do you control autoscaling limits across teams and match them to regional limits and capacity reservations? When capacity runs out, whose service gets it first?

> **The idea:** Each team's maximum looks safe alone, but together they can exceed the region's limit. Someone must own the total.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** sixty teams each set a maximum size, and nobody added them up. At 70% of the planned peak, the region refused to give more servers. Whoever scaled first got capacity, not whoever mattered most.

**The everyday analogy:** on a major-emergency day, a hospital finds that its departments booked beds that add up to three times the size of the building. When beds run out, triage (sorting by urgency) decides: red cases first, amber next, green waits.

Where the analogy breaks: a triage nurse decides case by case. A cluster cannot. So priorities must be written into `PriorityClass` objects (Kubernetes priority levels) and quotas before the day.

#### Architectural answer

**1. Root cause / core challenge**

Each team set `maxReplicas` as its own safety margin. Together they wrote **cheques worth three times the money in the account**, and nobody checked the balance. Do the maths:

- The clusters stopped at 70% of the planned peak. So the planned peak needed about 1 ÷ 0.7 = **1.43 times** the quota that existed. The plan itself was never checked against the quota.
- The total of the replica maximums was three times the quota. So even a quota that matched the plan would have covered only a third of the worst case.

There are three different limits, and the company managed only one of them:

- **Quota** is permission to create resources, per subscription, region and VM family (server type).
- **Capacity** is whether the region really has the hardware. Learn says clearly that quota and capacity are separate checks. Only an on-demand capacity reservation guarantees capacity, and it uses quota too.
- **Allocation** is which team gets what. Nobody owned it.

When the shared limit arrived, capacity went to whoever scaled first, not to whoever mattered most. Recommendation panels could take servers that checkout needed.

**2. Production architectural fix**

1. **Create a capacity ledger (record of who needs what) with one owner per region.** The platform capacity manager owns it. Every service records:
   - its tier (importance level);
   - its expected peak in vCPU (replicas at peak × requests);
   - its `maxReplicas` × requests (the worst case).

   Every day in the busy season, compare the ledger totals with quota and reservations.
2. **Give services tiers, and guarantee only what must be guaranteed.**

| Tier | Examples | Capacity rule | At the limit |
|---|---|---|---|
| T0 | Checkout, payment, basket, search | Capacity reservations per zone, plus quota | Never pushed out |
| T1 | Catalogue, accounts, order history | Inside quota, not reserved | Kept at the forecast level |
| T2 | Recommendations, reviews, analytics | Only if capacity is free, low priority | Pushed out (preempted) and switched off |

3. **Enforce it in the clusters.**
   - A `ResourceQuota` per namespace (team area) equal to the team's share.
   - A `PriorityClass` per tier, so T0 pods push out T2 pods when servers run out.
   - Node pool maximum counts that add up to no more than the quota.
   - An admission policy (a check when objects are created) that rejects a scaling object if `maxReplicas` × pod requests is more than the namespace share.
4. **Arrange things with Azure early.**
   - Ask for quota increases for the planned peak plus spare for failover, weeks ahead, per VM family.
   - Use Quota Groups to move unused quota between subscriptions without support tickets (only Enterprise Agreement and Microsoft Customer Agreement, only IaaS compute).
   - Put T0 node pools on capacity reservation groups for the peak period. You pay the VM rate whether you use them or not. So reserve the T0 forecast, not the T0 worst case.
5. **Practise hitting the limit.** Before Black Friday, run a game day where T2 is pushed out and switched off. Prove that T0 scales to the forecast inside reserved capacity.

**Who decides who goes first:** a peak capacity council sets the tiers before the season. Its members are the platform team, SRE, the business owners of each customer journey, and finance. The rule is **revenue and customer harm per vCPU at peak**, decided in advance.

On the day, the incident commander (the person in charge) applies the order. Nobody negotiates during the incident.

**How success is measured:**

- T0 forecast covered by reservations: 100%.
- Quota covering the ledger's worst case for T0 plus T1: at least 100%.
- Minutes at the quota limit during peak: zero for T0.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Central ledger and shares | Someone owns the total and can see it | Teams can no longer take as much as they want |
| Reservations for T0 | Peak capacity guaranteed for money-making paths | Paid whether used or not |
| T2 can be pushed out | Capacity becomes free in seconds | Some visible features disappear at peak |

**Where this stops working:** the region may not be able to supply even the T0 reservation. Management rules cannot create hardware. Then split peak traffic across two regions, or change to a VM family that has capacity.

**Edge cases and exceptions:**

- **Pushing out pods that free the wrong servers.** T0 pods can use the freed space only if they fit there. That means the same pool, VM family, zone and node selectors (rules for which server a pod may use). Run T2 on T0's pools, or the freed capacity is useless to checkout.
- **Teams that lower their requests.** `ResourceQuota` counts requests, not real use. Set minimum requests with a `LimitRange`. In the ledger, compare requests with VPA (vertical pod autoscaler) recommendations.
- **One zone's reservation runs out.** With strict topology spread (pods spread evenly across zones), a T0 pod keeps waiting even if other zones have room. Reserve per zone in the same proportion as your spread, and allow some unevenness at peak.

#### Follow-up question and quick answer

> **Follow-up:** A T1 team says its service is on the checkout path after all. How do you settle it?
>
> **Quick answer:** With a trace, not a meeting. If checkout calls the service and waits for it on the critical path, it is T0, and pays its share of reservations. If it is called asynchronously, or can be reduced, it stays T1 and gets a fallback.

> 🔗 **Go deeper:** [Q164. Capacity requests by email across 300 teams](#perf-m04/h-q164-capacity-requests-by-email-across-300-teams) · [Q37. Zonal allocation failure blocks a scale-out](#sa-m01/h-q37-zonal-allocation-failure-blocks-a-scale-out) · [Q104. Black Friday kill switches nobody has tested](#perf-m02/h-q104-black-friday-kill-switches-nobody-has-tested)

### Q126. Every scale step pauses fan-out for a rebalance

> **Scenario.** A social network's fan-out workers read a 64-partition event stream and autoscale on consumer lag. Each scale step causes a consumer-group rebalance, which stops reading for about 20 s. So lag jumps, the scaler adds more consumers, and one celebrity post leaves followers' timelines four minutes behind. How do you design the scaling steps, the rebalance method and the number of partitions so that scaling reduces lag instead of causing it?

> **The idea:** Each scaling step can pause reading while partitions are shared out again. If that happens too often, scaling makes the delay worse.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each time the system adds workers to catch up, all workers stop for about 20 seconds to share out the work again. So adding help makes the backlog bigger, and one celebrity post leaves timelines four minutes late.

**The everyday analogy:** at a post office at Diwali, the supervisor stops every sorter whenever a new one joins. He collects all 64 pigeonholes (letter boxes) and shares them out again. The pile grows while nobody sorts. So more sorters are called, and everyone stops again.

Where the analogy breaks: any sorter can take any letter. But each partition has exactly one consumer in the group, so a 65th consumer has nothing to do.

#### Architectural answer

**1. Root cause / core challenge**

This is a **loop that feeds itself**:

1. Lag starts a scale-out.
2. The scale-out starts a rebalance.
3. The rebalance stops reading.
4. Lag grows, which starts another scale-out.

The timing makes it worse. The HPA behind the scaler can act every 15 s, but each rebalance pauses work for about 20 s. With the classic "eager" method, **every** consumer gives up **all** its partitions during a rebalance, not only the ones that move.

Steps close together can keep the group rebalancing for most of a minute, reading almost nothing.

Two more design faults:

- **Lag alone is the wrong signal.** Lag says how far behind you are, not whether you are catching up.
- **The celebrity post is one huge job on the same path as normal posts.** One event causes thirty million follower writes. It will always build lag, whatever the scaler does.

**How to prove it:** on one timeline, plot consumer count, rebalance events (the client's join and sync metrics) and records read per second. Reading should fall to zero at each rebalance, and the falls should match the scale steps.

```mermaid
flowchart LR
    lag["Lag rises"] --> scale["Scaler adds consumers"]
    scale --> reb["Eager rebalance<br/>all partitions revoked"]
    reb --> pause["20 s with no consumption"]
    pause --> lag
```

**Worked example (illustrative):**

- Producers write 40,000 events a second. The running group reads 50,000. That is 10,000 spare.
- One 20 s pause adds 800,000 events of lag. That takes 80 s to clear.
- Three rebalances in a minute add 2.4 million. That takes 240 s to clear: the four-minute delay.

**2. Production architectural fix**

1. **Make rebalances cheap.**
   - Move to incremental (step by step) rebalancing: the `cooperative-sticky` assignor, or the new consumer group protocol from KIP-848 (a Kafka change proposal). It is generally available in Apache Kafka 4.0 (turn it on with `group.protocol=consumer`). Only the partitions that move are paused.
   - Use static membership (`group.instance.id`, a fixed name per consumer). Then a restarted consumer gets its partitions back without a rebalance for the whole group.
   - If the stream is on the Event Hubs Kafka endpoint, check in the current docs which protocols it supports.
2. **Scale in fewer, larger, even steps.** With 64 partitions, use 8, 16, 32 and 64 consumers, so each owns the same number of partitions. The KEDA Kafka scaler has `ensureEvenDistributionOfPartitions` for this. By default it never scales beyond the partition count.
3. **Make the scaling loop slower than the rebalance.** Set the HPA scale-up policy period to at least the rebalance time plus catch-up time (for example 60 s). Then the next decision sees the effect of the last one.
4. **Scale on time to clear, not raw lag.** Estimated clear time = lag ÷ (read rate − write rate). Scale up only if the clear time is longer than the freshness target (for example 30 s). Never scale up because lag rose during a rebalance.
5. **Take the celebrity out of the queue.** Use mixed (hybrid) fan-out. Accounts with more followers than a set number are not pushed to every timeline. Their posts are added when a follower reads the feed. The scaler then handles only normal posts.
6. **Scale up early from the event itself.** When an account with many followers posts, raise the minimum at once, as in [Q117](#perf-m03/h-q117-celebrity-post-needs-400-workers-from-zero).
7. **Get more work from each consumer.** Inside each consumer, group timeline writes and send them without waiting for each one. Doubling the speed of each consumer is better than doubling the number of consumers.

**Partition count.** 64 partitions limit parallel work to 64 consumers. If the steady peak already needs about 40, there is little spare. Raise the count at a planned moment, for example to 128 on a new topic with a migration.

Adding partitions to a topic with keys moves keys to other partitions, and breaks the order for each key during the change. Do not go much higher than you need, because each partition adds load on brokers (servers) and clients.

**3. Key trade-offs**

- Incremental rebalancing removes the stop-everything pause. But it needs up-to-date clients and, for KIP-848, broker support.
- Larger, slower steps can give a bit too much capacity for a short time. That is cheaper than four minutes of old timelines.
- Hybrid fan-out moves work to read time. So a celebrity's followers pay a few milliseconds on each feed read.

**Where this stops working:** one partition may be hot, because one key carries all the celebrity's events. Then more consumers do not help. That partition's single consumer is the limit, so split the key or the job.

**Edge cases and exceptions:**

- **Changing the assignor in one step.** Going straight from an eager assignor to `cooperative-sticky` breaks a running group. Do two rolling restarts (one server at a time). First list both assignors, then remove the eager one.
- **Static membership hides a dead pod.** With `group.instance.id`, a crashed consumer's partitions wait until its session time-out ends. Set the time-out to cover a normal restart and not much more.
- **Scale-in also rebalances.** A group that shrinks between bursts rebalances again when the next post arrives. Add a scale-down stabilisation window (for example 5 minutes, illustrative).

#### Follow-up question and quick answer

> **Follow-up:** Why not just keep the number of workers at 64 for ever?
>
> **Quick answer:** It removes rebalances, and it is often the right answer if the workers are cheap. Compare the cost of 64 workers, idle most of the day, with the complexity of the scaler. Many teams keep a minimum (for example 32) and scale only the last step.

> 🔗 **Go deeper:** [Rebalancing — when the team changes](#messaging-kafka/h-rebalancing-when-the-team-changes) · [Deep dive 1 · Fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Q29. Celebrity post stalls one projector partition](#perf-m01/h-q29-celebrity-post-stalls-one-projector-partition)

### Q127. Salary-day pods outscale the ledger database

> **Scenario.** A neobank's API layer autoscales from 20 to 140 pods on salary day. But its ledger database, with fixed vCores, is full at about 60 pods. Beyond that, extra pods only add connections and lock waits, and p99 rises from 120 ms to 3 s. How do you design scaling across layers so the slowest layer sets the pace? What limits on connections and concurrency do you set for the layer without state?

> **The idea:** The slowest layer sets the speed of the whole system. More pods in front of a full database only add waiting.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** on salary day the bank adds servers in front of a ledger database that can only do so much. After about 60 servers, the extra ones just queue and compete for the same records. Payments slow from a tenth of a second to three seconds.

**The everyday analogy:** a petrol station with six pumps gains nothing by letting 140 cars onto the site, because they block each other. An attendant at the gate lets in one car for each free pump. The site keeps moving, and the queue stays on the road, where everyone can see it.

Where the analogy breaks: a pump does not slow down because cars are waiting. A database does, because waiting for locks grows with concurrency.

#### Architectural answer

**1. Root cause / core challenge**

The stateless layer scales on its own signal. But the ledger sets the speed of the whole system. Once the database is full, each extra pod adds **waiting**, not work:

- Each pod has its own connection pool. With the SqlClient default `Max Pool Size` of 100, 140 pods could open **14,000 connections** to a database that works best with a few dozen active queries.
- More transactions at once mean more waiting for locks on shared rows. On salary day, the busiest rows are usually the bank's own settlement or suspense (temporary holding) accounts, which every salary payment touches.
- Queues inside the database grow faster than the work done. So p99 jumps from 120 ms to 3 s, while transactions per second stay flat or fall.

Little's law shows the target. Say the ledger reaches at most 6,000 transactions a second, each taking 10 ms. Then it needs only about **60 transactions in progress**.

Everything above that waits in a queue somewhere. It is better if that queue is in front of the API, where you control it, than inside the database as lock waits.

**How to prove it:** plot database transactions per second, active sessions, lock-wait time and the app's wait for a pool connection, against API pod count. The work done should become flat near 60 pods, while waiting climbs.

**2. Production architectural fix**

1. **Find the database's concurrency budget by load test.** Increase the number of ledger transactions at once, step by step, and record the work done and p99. The knee (where delay rises sharply), for example 64 active transactions, is the budget. Do not guess it from the vCore count.
2. **Share the budget across pods, and limit the pods.**
   - Ledger-write deployment: `maxReplicas` 60. Pool size per pod = budget ÷ maximum pods, so 1 here. Set `Min Pool Size` to the same, so the connection is ready. If you prefer fewer, bigger pods, 32 pods with 2 connections each use the same budget.
   - Add a per-pod semaphore (a counter that limits access) in front of the write path. If a request waits more than 50 ms for a slot, return `503` with `Retry-After`, or queue the work.
3. **Let the bottleneck layer lead.**
   - The evening before salary day, raise the ledger's vCores on a schedule. Scaling ends with a short reconnect, so do it outside busy hours. Check the current docs for your service tier.
   - One automation reads the database size and calculates the budget, `maxReplicas` and pool sizes together. The app layer's maximum follows the database, never the other way round.
4. **Separate work that does not need the main ledger database.**
   - Serve balance and history reads from a readable replica or a cache, with clear rules about how old data can be. That read deployment can scale well beyond 60 pods.
   - Put salary-payment files into a queue. Post them with ledger workers at exactly the database's budget.
5. **Remove the hot rows.** Split settlement and suspense accounts into sub-accounts. Or add up the postings to them per batch, so thousands of payments do not queue on one row lock.
6. **Guardrails.** Alert when active sessions go over 90% of the budget. Alert when the p99 wait for a pool connection goes over 20 ms. Also alert when anyone raises `maxReplicas` without raising the database.

| Budget item | Rule | Example value |
|---|---|---|
| DB concurrency | Knee from load test | 64 |
| Write pods | DB budget ÷ slots per pod, minus some spare | 60 |
| Pool per write pod | Budget ÷ write pods, Min equals Max | 1 |
| Read pods | Scale freely on RPS | 20–140 |

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Limited write layer | p99 stays near 120 ms | Some requests queue or get 503 at peak |
| Scheduled database scale-up | A bigger budget on salary day | Extra vCore cost. Short reconnect. |
| Read replica or cache | Reads scale by themselves | You must manage old data |

**Where this stops working:** salary-day writes may be more than the largest single database can save. Then a bigger database no longer helps. Shard (split) the ledger by account range, or move posting to a partitioned ledger.

**Edge cases and exceptions:**

- **A pool of one blocks itself.** With one connection per pod, a request that opens a second connection waits on its own pool. This happens with a nested call, or a transaction that grows. Run integration tests with `Max Pool Size` of 1 first.
- **Old data from the replica just after a write.** A customer sees "salary credited" and opens the app. The app shows the old balance from a replica that is behind. Show recent postings as pending, or read from the main database for a short time after a posting.
- **Clients that ignore `Retry-After`.** An app that retries a `503` at once turns back-pressure (slowing the sender) into a storm. Enforce the delay at the gateway, and fix the client.

#### Follow-up question and quick answer

> **Follow-up:** Why not just put a connection pooler in front of the database and let all 140 pods connect?
>
> **Quick answer:** A pooler limits connections, which helps, but it does not limit work in progress per pod. Requests still queue, now hidden inside the pooler, and time out. Keep the budget visible in the app layer, so overload becomes fast, visible back-pressure.

> 🔗 **Go deeper:** [Q20. Payroll funding account locks up salary day](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day) · [Q63. Queue-depth autoscaling overruns a core banking ceiling](#perf-m02/h-q63-queue-depth-autoscaling-overruns-a-core-banking-ceiling) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

### Q128. Forty percent CPU target across a banking group

> **Scenario.** A banking group's autoscaling standard aims for 40% CPU for every service, so average use across 4,000 vCPUs is 18%. Finance wants a 70% target. The SRE lead warns that payment services' p99 will get much worse. How do you set each service's target from measured curves of delay against load? Which services get low targets, and how do you get 30 teams to accept different numbers?

> **The idea:** Delay rises sharply as a server gets busier. Each service needs its own target, based on measurements.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** every service adds capacity when it is 40% busy, so most of the computers paid for do nothing. Finance wants them busier. The reliability lead fears slow payments. Each service has its own safe level, and you measure it instead of arguing.

**The everyday analogy:** a supermarket with one queue for twelve tills can keep the tills almost fully busy and the line still moves. A small shop with one till gets a queue as soon as it is fairly busy. A rule of "every till 40% busy" wastes the supermarket, and is still not safe for the small shop.

Where the analogy breaks: a manager opens a till as soon as a queue forms. An autoscaler adds capacity minutes late.

#### Architectural answer

**1. Root cause / core challenge**

Both sides are partly right. The right target depends on each service, not on the whole group.

- **Queueing theory explains the SRE lead's fear.** Take a simple queue with one server. Response time grows with 1 ÷ (1 − utilisation), where utilisation is how busy the server is. Going from 40% to 70% roughly doubles this queueing factor (1.7 to 3.3), and p99 grows the same way. A service behaves like this if it has a busy single-threaded part, long garbage-collection pauses or threads waiting for locks.
- **Queueing theory also explains finance's case.** Think of a service with many workers sharing one queue (many cores, or many pods behind one balancer). It keeps waits short even when much busier. For those services, 40% is waste.

There is a second reason why the target must be below the knee (where delay rises sharply): **the autoscaler is late.** Capacity arrives minutes after the load. The target must leave room for the growth that happens during that delay.

Why is the real use 18%, not 40%? The HPA measures CPU against **requests** (the CPU a pod reserves), not against the server's capacity. Requests that are too large, minimum replica counts, spreading across zones and quiet nights all pull the real number down. Changing only the target will not fix that.

**2. Production architectural fix**

1. **Replace the number with a method.** The standard says: "Set each service's target from its measured delay curve." It does not say "40%".
2. **Give every team the same test kit.** The platform team provides a step-load test that, for each service:
   - raises the load in steps until the SLO is broken;
   - records p99 and CPU (as a share of requests) at each step;
   - finds the **knee**: the utilisation at which p99 reaches the SLO.
3. **Calculate the target with a published formula.**
   - Target = knee ÷ (1 + g).
   - g is how much traffic grows during one scaling reaction time, taken from production history.
   - Example: knee at 75%, and 25% growth in a three-minute reaction time, gives 60%.
4. **Set classes with defaults and limits.**

| Class | Examples | Usual target | Why |
|---|---|---|---|
| Delay-critical | Card authorisation, payment start, fraud scoring | 40–50% | Sharp knee. A broken p99 costs scheme fines or harms customers. |
| Normal online | Accounts, statements, onboarding | 55–65% | Moderate knee. The SLO has some room. |
| Asynchronous and batch | Statement creation, reconciliation (matching records) | 75–85%, or scale on the queue | Amount of work matters, delay does not |

   Delay-critical services get low targets only with a curve that proves the knee. Without evidence, a service gets the normal class.

5. **Fix requests before targets.** Set the right CPU requests from VPA recommendations, so the percentage means something.
6. **Roll out carefully.** Change one service at a time. Start with the biggest spenders in the normal and batch classes. Protect each change with SLO burn-rate alerts (alerts on how fast errors use up the allowance) and an automatic rollback.

**Getting 30 teams to accept different numbers:**

- **The number belongs to the team. The method belongs to the group.** Teams own their curve. The standards forum owns the method and the classes.
- **Show the money per team.** Showback (showing each team its cost) of their unused capacity makes the choice real.
- **Protect the critical few.** Payment teams keep low targets without argument, with evidence. That wins the SRE lead's support for raising everyone else.
- **Who decides:** the architecture standards forum approves the method. Service owners set their numbers. The SRE lead can block any target above the measured knee.

**What success looks like (illustrative):**

- 4,000 vCPUs at 18% means about 720 vCPUs of real work.
- Better requests and targets per class raise real use to, say, 30%.
- The same work then needs about 2,400 vCPUs, a 40% cut, with payment p99 unchanged.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Targets per service | Spending follows evidence | Curves to maintain. Test again after big releases. |
| One target of 70% for all | Simple and cheap | Delay-critical services break their SLO at peaks |
| One target of 40% for all | Safe | About half the servers do nothing |

**Where this stops working:** some services can get load faster than any autoscaler can respond (a market opening, a failover). They need a scheduled or failover minimum. A utilisation target alone cannot protect p99.

**Edge cases and exceptions:**

- **A knee that is really throttling.** The CFS quota (Linux's CPU time limit) can slow a pod with a CPU limit, even when the average is modest. This gives a false knee. Check the throttled-periods metric before you trust a curve.
- **Hyper-threaded hosts.** On SMT cores (two threads per physical core), the second half of the reported CPU does much less work than the first. Measure on the VM family you really use. Never guess from 40% up to 80%.
- **The HPA's dead band (ignored range).** By default the HPA ignores differences within 10% of the target. So an 80% target adds pods only near 88%. Allow for this when you compare with the knee.

#### Follow-up question and quick answer

> **Follow-up:** A team's curve shows no knee before 90% CPU. Do you let it run at 85%?
>
> **Quick answer:** Check what else fills up first: memory speed, network, connections or a downstream system. CPU may not be the bottleneck. If nothing else fills up, and spare capacity for failover is covered somewhere else, yes. Otherwise the target must also leave room for the failover load.

> 🔗 **Go deeper:** [Q65. Fraud workers at 92 percent utilisation and a 2-second queue](#perf-m02/h-q65-fraud-workers-at-92-percent-utilisation-and-a-2-second-queue) · [VPA: right-sizing the requests](#k8s-autoscaling/h-vpa-right-sizing-the-requests) · [Q208. Rightsizing savings that tripled peak incidents](#perf-m04/h-q208-rightsizing-savings-that-tripled-peak-incidents)

### Q129. Autoscaler quietly absorbs a search regression

> **Scenario.** A marketplace's search service grew from 30 to 410 pods over nine days, and nobody noticed until the monthly bill came. A release had doubled CPU use per query. The HPA (pod autoscaler) absorbed it silently while p99 stayed flat. How do you make autoscaling show that code got less efficient instead of hiding it? Which unit measure and release check would have caught this on day one?

> **The idea:** Autoscaling can hide code that became less efficient. Track how much capacity each unit of work uses.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a release doubled the computing cost of every search, and the system quietly added servers to keep searches fast. Nobody noticed for nine days, until the bill arrived.

**The everyday analogy:** a car gets a fuel leak, and the driver fills up at every station without thinking. Every trip still arrives on time, so nothing looks wrong until the fuel bill arrives. Only litres per hundred kilometres would have shown it.

Where the analogy breaks: a leak loses fuel at a steady rate. Here the cost grew on itself, because more pods made each pod's cache weaker.

#### Architectural answer

**1. Root cause / core challenge**

The autoscaler did its job: it kept p99 flat. The monitoring had the gap. Delay and error SLOs measure **whether it works**. Nobody watched **how efficiently** it works. So a regression that the HPA could pay for became invisible.

Look closely at the numbers. Doubling CPU per query explains **2 times** the pods. But the pod count grew about **13.7 times** (30 to 410). Unless traffic grew six times in nine days, a second effect is adding to it. Common possibilities:

- **Each pod's cache gets weaker.** Each pod's memory cache sees a smaller share of queries as pods increase. So its hit ratio falls, CPU per query rises again, and the HPA adds more pods. That is a feedback loop.
- **The regression grows with the data,** for example a query that reads more as the search index grows.

So the fix must catch the first effect on day one, and the investigation must find the second.

**2. Production architectural fix**

1. **Choose unit metrics that measure work, not load.**
   - **CPU core-seconds per 1,000 queries**, by release version. This is the main one.
   - Pods per 1,000 RPS (how the autoscaler responds to that efficiency).
   - Cost per 1,000 searches, reviewed every week. AKS cost analysis data usually arrives 8 to 24 hours later, so it suits reviews, not gates.
2. **Gate the release on efficiency.** In the canary stage (a test release to a few users), compare the canary with the old version on the same mix of traffic. CPU per query or memory per query may rise more than 10% (illustrative). Then fail the release, unless someone approves the change and accepts the cost.

   Azure Load Testing can fail a test run from a pipeline on client-side metrics, for example `p99(response_time_ms)`. Learn says rules on server-side metrics cannot be set from pipelines. So calculate CPU per query in a pipeline step from your monitoring data:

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

3. **Make the autoscaler report unusual behaviour.**
   - Alert when pods per 1,000 RPS rise more than 20% above the normal level for the same hour over the last seven days.
   - Treat `maxReplicas` as a warning wire, not only a limit. Alert when replicas pass 50% of it. Set it near two times the normal peak, so a runaway reaches a person before it reaches the bill.
   - Alert on unusual daily cost for the cluster's resource group.
4. **Show efficiency next to the SLO.** Put CPU per query and pods per 1,000 RPS on the service's SLO dashboard. Then a flat p99 with a rising cost line is easy to see.
5. **Give someone ownership.** The team that released the change gets the alert. Its error budget (allowed failure) policy treats a 2 times efficiency regression like a reliability incident. Fix it or accept it, with a named owner, within a set time.

**What would have caught it on day one:** the canary gate. Doubled CPU per query fails the 10% limit within the first 30 minutes of canary traffic, before the release reaches all pods.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Efficiency gate in the canary | Catches regressions in minutes | False alarms. Needs a stable comparison and traffic mix. |
| Alert on pods per RPS | Catches what the gate missed, such as data growth | Needs normal levels for each time of year |
| Tight `maxReplicas` | Firm stop on runaway spending | A real rush can hit the limit. It needs a fast way to raise it. |

**Where this stops working:** a release may add work on purpose (a better ranking model). Then the gate will always fire. The decision is a product trade-off: approve the higher cost per query clearly, and set a new normal level.

**Edge cases and exceptions:**

- **A traffic mix that changes without a release.** A sale weekend brings more filtered, rare queries, and CPU per query rises with no code change. Split the metric by type of query, or the alert blames the last team that released.
- **A canary with an empty cache.** A new canary pod looks expensive until its memory cache fills. Compare after warm-up, or against an old-version pod restarted at the same time.
- **Cost alerts during real growth.** Alerts on total cost fire every busy season. Alert on cost per 1,000 searches, which changes only when efficiency changes.

#### Follow-up question and quick answer

> **Follow-up:** The product team says the release made search results better and is worth the CPU. How do you decide?
>
> **Quick answer:** Put a price on both sides. Compare the extra cost per 1,000 searches with the increase in sales (conversion) per 1,000 searches from the A/B test. If the increase pays for the cost, approve it and record the new normal level. If not, release the better results with a cheaper method.

> 🔗 **Go deeper:** [Q170. Noisy pipeline gates miss a real regression](#perf-m04/h-q170-noisy-pipeline-gates-miss-a-real-regression) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts)

### Q130. Three regions cannot absorb losing one

> **Scenario.** A social platform runs active-active in three regions, each autoscaled to 65% CPU. When one region failed, the other two needed 50% more capacity at once. Autoscaling took six minutes, and both struggled with 9% errors. The CFO asks why the platform should keep a third more idle capacity. How much spare capacity do you keep for failover, which features do you turn off instead of scaling? How do you compare the cost of N+1 (one spare) with the cost of an outage?

> **The idea:** If one region fails, the others take its load at once, before scaling can help. Keep spare capacity, or turn features off.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** three regions each ran fairly busy to save money. When one failed, the other two got half as much work again. They ran out of room before they could grow, and showed users errors. Spare room costs money every day. Without it, you lose users on the worst day.

**The everyday analogy:** a cricket ground has three gates, each at 65% of what its turnstiles can handle. One gate jams. Staff send its fans to the other two, and queues spill onto the road. Closing the programme stall (shedding) helps faster than installing new turnstiles.

Where the analogy breaks: fans who are sent to another gate take minutes to walk there. Users moved to another region arrive almost at once, with retries on top.

#### Architectural answer

**1. Root cause / core challenge**

The autoscaling target was set for a normal day, not for a day when a region is lost. With three regions, losing one raises each remaining region's load to 1.5 times. At a 65% target, that is **97.5% CPU** for six minutes until capacity arrives. That is past every knee, so there are 9% errors.

The general rule for surviving the loss of one region out of N:

- Target utilisation ≤ safe ceiling × (N − 1) ÷ N.
- With a measured safe ceiling of 75% and N = 3, the target is **50%**.
- Moving from 65% to 50% needs 65 ÷ 50 = **1.3 times** the capacity. That is the CFO's "third more".

But full N+1 spare capacity is only one way to pay. Two other levers reduce the bill:

- **Shed load during failover.** If the remaining regions drop a share s of the load, the rule becomes: target ≤ ceiling ÷ (1.5 × (1 − s)). With an 80% emergency ceiling and 20% shed, the target can be 0.8 ÷ 1.2 = **67%**. So today's 65% would survive, if shedding works at once.
- **Make new capacity arrive faster** than in six minutes.

**2. Production architectural fix**

1. **Measure two ceilings for each critical service:** the SLO knee (normal), and the "slower but still working" limit (emergency, for 30 minutes).
2. **Define shed levels and connect them to the failover signal.** When the edge reports that a region is lost, the other regions turn on reduced mode automatically:

| Shed level | Examples | Load saved (illustrative) |
|---|---|---|
| First | Send usage data in batches. Turn off preloading and autoplay previews. | 8% |
| Second | Recommendations only from cache. "People you may know" off. | 7% |
| Third | Lower image and video quality. Delay notifications that are not urgent. | 5% |
| Never | Posting, messaging, login, timelines, safety and moderation | 0% |

   Test these switches every quarter. A kill switch (off switch) that was never tested is not capacity.

3. **Make the six minutes shorter.** Keep placeholder pods and a small warm spare of nodes in each region for the first minutes. Keep failover node pools that start switched-off nodes before they create new ones.
4. **Reserve the part you cannot shed.** In a real regional outage, other Azure customers move too. Put the extra failover load that remains after shedding, for the most important (tier-zero) services, on capacity reservations, at least for peak hours.
5. **Choose the mix.** For example: target 58%, shedding of 15%, and reservations for the core services. Check it against both ceilings, then prove it.
6. **Prove it with a drill.** Each quarter, empty one region at a busy time by moving edge traffic away. Measure errors, p99 and the time until things are stable.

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

**Explaining N+1 to the CFO.** Present spare capacity as an insurance payment (premium):

- **Premium:** the yearly cost of the spare compute. For example, 30% more compute, when compute is 40% of the platform bill, is 12% of the bill. The mixed plan in step 5 costs well under half that, before reservations (illustrative).
- **Expected loss without it:** chance of losing a region in a year × usual length × loss per minute. Loss per minute is (revenue and user activity lost per minute at 9% errors + recovery and reputation cost).
- **The choice:** show three options side by side (full N+1, the mixed plan, today's setup). For each, show yearly cost, expected error rate when a region is lost, and drill result.

**Who decides:** the CFO and CTO set how much risk is acceptable (for example, "under 1% errors for under 5 minutes after losing a region"). The architecture forum chooses the cheapest plan that meets it. The quarterly drill is the evidence.

**3. Key trade-offs**

| Option | Yearly cost | Result of a failover |
|---|---|---|
| Full N+1 at a 50% target | Highest | Users notice nothing |
| Mixed: 58%, shedding, reservations | Medium | Some features reduced, core journeys healthy |
| Today's 65% | Lowest | 9% errors for six minutes |

**Where this stops working:** shedding may not reach its share, for example if most load is posting and messaging, which you never shed. Then the only answers are more spare capacity or more regions. With five regions, each remaining one takes only 1.25 times the load.

**Edge cases and exceptions:**

- **A region that is unwell, not down.** A region with slow databases can still pass simple health probes, so the edge keeps sending users. Probe a real user journey with a time limit. Give the incident commander a manual switch to empty the region.
- **Compute survives, data does not.** Spare capacity in B and C will not help if the lost region held the main write copy of an important database. Practise until "posting works", not only until "pods are up".
- **Everyone fails over at the same time.** Other customers move to the same remaining regions, so capacity you did not reserve may not be there. That is why the core services are on reservations.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add a fourth region instead of spare capacity?
>
> **Quick answer:** It can be cheaper. With four regions, the target can be 75% × 3 ÷ 4, about 56%. But each region adds fixed costs, a deployment ring and data copying. Calculate both.

> 🔗 **Go deeper:** [Q99. Two regions at 65 percent cannot absorb each other](#perf-m02/h-q99-two-regions-at-65-percent-cannot-absorb-each-other) · [Q181. Region evacuation capacity that was never funded](#perf-m04/h-q181-region-evacuation-capacity-that-was-never-funded) · [Load shedding and degradation](#sd-resilience/h-load-shedding-and-degradation)

> **Mini-challenge:** A social network's comment-write service autoscales on CPU from 20 to 240 pods, each with a connection pool of 8. Load tests show that the comments database's knee is 96 transactions at once, of 4 ms each. A cup final pushes comment writes from 4,000 to 32,000 a second. The team's plan is "the HPA will cope". Predict how many writes a second the database can serve and what happens to the rest. What would you change before the next final?

<details><summary>Answer</summary>

By Little's law, the knee serves 96 ÷ 0.004 s = **24,000 writes a second**, whatever the HPA does.

- Demand is 32,000, so 8,000 a second must wait somewhere.
- At 240 pods × 8, the pods can hold 1,920 connections. That is 20 times the knee.
- As in [Q127](#perf-m03/h-q127-salary-day-pods-outscale-the-ledger-database), extra pods add lock waits, not work.
- With 1,920 in progress at 24,000 a second, each write spends 1,920 ÷ 24,000 = **80 ms** in the system. That is 20 times its service time. The amount of work done often falls as locks pile up.

Let the bottleneck set the maximum, as in [Q122](#perf-m03/h-q122-scaling-checkout-out-only-hammers-the-gateway). At 2 connections a pod, 96 ÷ 2 = **48 pods** is the useful maximum. Put the extra writes on a queue.

Show each comment to its author at once. Clear the queue just below the knee. The backlog grows during the rush and clears after it.

Scale the queue workers on estimated time to clear, not raw lag ([Q126](#perf-m03/h-q126-every-scale-step-pauses-fan-out-for-a-rebalance)).

</details>

## Network latency, egress and hybrid or multi-cloud paths (Q131–Q139)

### Q131. Four firewall hops eat a fraud latency budget

> **Scenario.** A card company's authorisation path calls a fraud scorer, a limits service and a tokenisation service in three separate spoke networks. Each call passes the central firewall twice, adding about 6 ms of p99 per pass against a 50 ms budget. Security will not remove inspection between zones with different trust levels. Which flows would you redesign, place together or route differently? How do you keep the security control and win back the time?

> **The idea:** Each pass through a central firewall adds delay. Keep inspection where trust changes, and avoid crossing it more often than needed.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every card payment must be approved in an instant. This one spends most of that instant at security checkpoints between the bank's own systems. Slow approvals become declines at the till, and each one is a lost sale for the card company.

**The everyday analogy:** think of a short drive with a toll station at every district line, when only the state border needs a check. Each station adds a queue, and at rush hour the queues are most of the journey. Keep the border station, remove the others, and you get home on time.

Where the analogy breaks: toll stations only collect money. The NSGs and mTLS (explained below) that replace a firewall step must be shown to do the checking.

#### Architectural answer

**1. Root cause / core challenge**

Do the sum first:

- 3 calls in a row × 2 crossings × about 6 ms = **36 ms of p99 on the firewall alone**, out of 50 ms.
- That leaves 14 ms for the authorisation logic, the three services and the call to the card scheme.

Adding up p99 values makes the true p99 look a little worse than it is. But calls in a row add their slow tails together, so it is the right number for planning.

The hidden problem is that the network was drawn by **team**, not by **trust zone** (area with the same level of trust). Three spokes means three firewall crossings, but there may be only one real trust boundary on this path.

Fraud scoring and limits handle the same type of data as the authorisation service. Tokenisation is different: it holds card numbers (PANs) and sits in the cardholder data environment. Security's rule ("inspect between zones of different trust") is met by inspecting **one** crossing, not three.

Two side effects make the 6 ms worse than necessary:

- **New connections.** If clients open a new TCP and TLS connection for each call, the set-up packets cross the firewall too. A cold connection costs several crossings, not two.
- **Slow scaling.** Azure Firewall adds capacity when average throughput or CPU reaches 60%, and this takes five to seven minutes (Learn, Azure Firewall performance). p99 jumps during that time.

**How to prove it:** compare the firewall's **Latency Probe** metric with client spans (timed calls in a trace) for each call. Learn puts typical average firewall latency at 1 to 10 ms, and says the metric measures inside the firewall, not the whole path.

Split spans by "new connection" and "reused". Compare **Observed Capacity** with traffic peaks.

**2. Production architectural fix**

1. **Reuse connections now.** Keep a pool of open HTTP/2 connections from the authorisation service to each service it calls, with keep-alive. This removes the set-up crossings at no security cost.
2. **Call in parallel.** Fraud and limits do not depend on each other. Run them at the same time after tokenisation returns the token. The longest chain drops from three calls to two.
3. **Redraw the spokes by trust zone.** Move fraud scoring and limits into the authorisation spoke, or into one "authorisation zone" spoke. Inside it, separate them with NSGs (network security groups, traffic rules) and application security groups. Also use mTLS (both sides prove who they are) with workload identity. Then each service still accepts only named callers. No firewall step is needed, because no trust boundary is crossed.
4. **Keep the firewall where trust changes.** The tokenisation call still crosses the hub firewall, with full inspection. That is one call, two crossings, about 12 ms at p99.
5. **Remove the slow scaling.** Set firewall prescaling (`minCapacity`) to cover the normal peak, so scaling does not happen on the authorisation path. Prescaling is billed per capacity unit per hour, so size it from the Observed Capacity history.
6. **Guardrail.** Add an Azure Policy or pipeline check: a new spoke on the authorisation path must be given a trust-zone class. Put a table of time budgets per step into the design review.

The result (illustrative): about 12 ms of firewall time instead of 36 ms. The remaining step is on the only boundary that matters.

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
| Put same-trust services together | Removes 24 ms of p99 | Shared spoke. Separation moves to NSGs and mTLS, which security must accept as equal. |
| Parallel calls | One step fewer in the chain | Fraud may check a request that limits would reject. A little wasted compute. |
| Prescaling | Flat p99 during peaks | You pay for capacity units while they are unused |

**Where this stops working:** fraud scoring may be moved to a separate trust zone, for example if it starts to receive card numbers or third-party data. Then its step must be inspected again. The next lever is to inspect in the background (on a copy of the request).

Or move the decision to the authorisation side, with a model cached locally.

**Edge cases and exceptions:**

- **Traffic that goes one way through the firewall.** After the move, an old user-defined route may still send one direction through the firewall. The firewall tracks whole conversations, so it sees half of one and drops it. Check the routes in use on both sides before switching.
- **Pooled connections and idle time-outs.** A pooled connection unused for longer than the firewall's TCP idle time-out is dropped silently, and the next authorisation hangs. Send keep-alives more often than that time-out (check the current value in the docs).
- **One HTTP/2 connection is one queue.** If the pool shrinks to a single shared connection, one lost packet stops every call on it. Keep a small pool per service you call.

#### Follow-up question and quick answer

> **Follow-up:** Security says NSGs are not "inspection". How do you get them to accept the design with services together?
>
> **Quick answer:** Agree the goal of the control, not the device: identity checked, least access, encrypted, logged, and unusual behaviour detected. Show the mTLS identity checks, NSG rules that block by default, VNet flow logs sent to the SIEM (security monitoring). Also show an attack test proving an attacker cannot move between services. The firewall stays on every path that crosses trust levels.

> 🔗 **Go deeper:** [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [Q144. Peering route bypasses the hub firewall](#sa-m03/h-q144-peering-route-bypasses-the-hub-firewall)

### Q132. Fourteen hops zigzag across availability zones

> **Scenario.** A shop's checkout makes 14 service calls, one after another, on an AKS cluster spread across three availability zones. Each call reaches a pod in a random zone. Tracing shows calls across zones add 20 to 35 ms to every checkout at p99. Would you use zone-aware routing, separate stamps per zone or fewer calls? How do you stay safe against zone loss when one zone holds most of a service's healthy pods?

> **The idea:** A call to another zone takes longer than a call in the same zone. Many calls in a row make that small cost large.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a shopper presses Pay, and the request jumps between three buildings about nine times before it finishes. Each trip adds a little delay. Together they make checkout feel slow just when people decide whether to buy.

**The everyday analogy:** think of a hospital with three wings. Each of a patient's fourteen tests goes to whichever wing's lab is free, so the porter crosses the courtyard about nine times. Fewer tests, and using the lab in the patient's own wing, both shorten the stay.

Where the analogy breaks: a crossing takes milliseconds, not minutes. It hurts only because the trips happen one after another, on every checkout.

#### Architectural answer

**1. Root cause / core challenge**

With three zones and random choice of pod, each call has a two-in-three chance of leaving the caller's zone. Over 14 calls in a row, that is about **9 cross-zone calls per checkout**. Learn says Microsoft aims for round trips between zones under about 2 ms, and warns that what you see depends on protocol and network steps.

At p99, with TLS, kube-proxy (the cluster's traffic router) and a busy node, 2 to 4 ms per crossing is normal. Nine crossings × 2.2 to 3.8 ms gives the observed **20 to 35 ms**.

Money is not the reason: Azure does not charge for data moved between zones in the same region. Delay is the reason.

But zone routing treats only the symptom. The real cost is **14 calls in a row**. Each one adds its own message packing, queueing and slow tail. With 14 calls that each have a 1% chance of being slow, about 13% of checkouts hit at least one slow call (1 − 0.99^14).

**How to prove it:** add the `cloud.availability_zone` attribute to every span. Get it from node labels through the downward API (which gives a pod facts about itself). Then compare the time of same-zone and cross-zone calls between the same two services.

**2. Production architectural fix**

1. **First cut the number of calls.** Map the 14 calls on the trace timeline. Usually:
   - some are independent reads (stock, price, promotions, delivery times) that can run at the same time;
   - some are tiny services that always run together and can be merged into one module inside one process;
   - some are reference data that the caller can cache.

   It is common to go from 14 calls in a row to about 5 on the longest chain (illustrative). This gains twice: fewer zone crossings and less adding up of slow tails.
2. **Prefer pods in the same zone.** Set `spec.trafficDistribution: PreferSameZone` on the Services on the checkout path. Kubernetes 1.37 lists `PreferSameZone` and `PreferSameNode`, and `PreferClose` is the old name that is being retired. Check that your AKS networking layer follows it.
3. **Make each zone able to carry its own traffic.** The Kubernetes docs are very clear. With `PreferSameZone`, if a zone has pods (endpoints), they get **all** of that zone's traffic. You are responsible for preventing overload. So:
   - spread pods evenly with topology spread constraints (`maxSkew: 1` on `topology.kubernetes.io/zone`);
   - for the busiest services, run **one Deployment per zone**, each with its own HPA, so each zone scales with its own load. That is a zonal stamp inside one cluster.
4. **Plan for uneven zones.** One zone may have very few healthy pods: zone B has one pod left, while zones A and C have ten each. The docs warn that pods may be overloaded. All of zone B's callers would hit one pod. Two options:
   - use **Topology Aware Routing** (`service.kubernetes.io/topology-mode: Auto`) for that service instead. Its controller shares out pods in proportion to each zone's available CPU. It goes back to routing across the whole cluster when that sharing would overload a zone;
   - or alert when any zone's share of ready pods for a checkout service drops below about 25% (illustrative). Then drain (empty) that zone at the entry point, so its callers move too.
5. **Keep the entry point in line with zones.** Use a zone-redundant ingress (entry point), so a request that enters zone A stays in A for its whole path.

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
| Fewer calls | Fewer zone crossings and less adding up of slow tails | Code change. Merged services can no longer be released separately. |
| `PreferSameZone` | Removes most crossings. Cheap. | You own capacity per zone. Risk of overload when zones are uneven. |
| Topology Aware Routing | Shares in proportion and protects itself | Falls back silently, so the delay returns when you least want it |
| Zonal stamps | Zones are cleanly separate | Each zone needs spare capacity (N+1). Three HPAs to tune. |

**Where this stops working:** if a zone fails, its traffic moves to the other two, and they each need 50% more capacity. Keeping traffic in a zone does not create that spare capacity. If you cannot pay for it, use routing across the whole cluster for that service, and accept the delay.

**Edge cases and exceptions:**

- **Small services have no local pod.** With two replicas and `PreferSameZone`, one zone has no pod, and its callers cross zones anyway. Topology Aware Routing gives no zone hints at all when a service has fewer pods than zones. Run at least one replica per zone.
- **Zone numbers differ per subscription.** Azure maps logical zone 1 to a real data centre separately for each subscription. If the ingress and the cluster are in different subscriptions, "zone 1" to "zone 1" can still cross zones. Check the mapping before you trust the labels.
- **Releases change the zone balance.** A rolling update can leave a zone with no ready pods for a short time, so p99 jumps at every release. With one Deployment per zone, update one zone at a time.

#### Follow-up question and quick answer

> **Follow-up:** Why not put the whole cluster in one zone and avoid crossings completely?
>
> **Quick answer:** A checkout in one zone loses the protection against zone failure that the business pays for. Keep three zones, keep each request in the zone where it entered. Keep 50% spare per zone (or turn off features) for the day one zone fails.

> 🔗 **Go deeper:** [Services: a stable name in front of moving pods](#k8s-networking/h-services-a-stable-name-in-front-of-moving-pods) · [Q195. Cross-zone hops double chat delivery p99](#perf-m04/h-q195-cross-zone-hops-double-chat-delivery-p99)

### Q133. Origin egress to a third-party CDN hits 38 percent

> **Scenario.** A short-video platform serves 9 PB (petabytes) a month from Azure origins to another company's CDN. Outgoing traffic from the origins is now 38% of its cloud bill. Engineering suggests moving popular content into the CDN's own storage. Finance wants a cheaper network routing option. The product team fears slower starts for less popular videos. How do you model traffic cost against p95 start time, and which change would you make first?

> **The idea:** Network cost equals the bytes sent multiplied by the price for each one. First ask why so many bytes are being fetched.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** a video app pays a fee each time its delivery partner fetches a video from the cloud. Those fees are now more than a third of the bill. Most fetches are repeats: different delivery sites fetch the same video again.

**The everyday analogy:** at a wedding buffet, imagine every table sending its own waiter to a kitchen across town whenever a dish runs out. Put one full side table by the door, and only that table goes to the kitchen.

Where the analogy breaks: food is eaten, but data is not. So the side table (the shield) keeps its copy for every later request.

#### Architectural answer

**1. Root cause / core challenge**

Each proposal changes a different part of one formula:

**origin egress cost = (bytes the CDN fetches from origin) × (price per GB on that route)**

- Engineering's plan changes **where** bytes come from.
- Finance's plan changes the **price per GB**.
- Neither asks the first question: **why does the CDN fetch 9 PB?**

The trap in engineering's plan is the word "hot". Popular videos are already in the CDN cache, so they cause very little origin egress. The 9 PB is mostly **misses**: long-tail videos, plus the same file fetched again by many edge sites that each missed separately.

Moving popular content saves little. The long tail and repeated fetches are where the bytes are.

So the model needs two measures from CDN logs:

- **Fill amplification (repeat factor):** origin bytes ÷ unique origin bytes per day. A ratio of 2.5 (illustrative) means each file is fetched 2.5 times from Azure.
- **Effect of a miss on start-up:** p95 time to first frame when the first segment was a miss, compared with a hit.

**How to prove it:** join CDN access logs (cache status, edge site, bytes) with start-up data from the video player, by session. Plot origin GB and p95 start-up against how popular each video is, in ten groups (deciles).

**Worked example:**

- With a repeat factor of 2.5 (illustrative), the 9 PB holds only 3.6 PB of unique content.
- A shield with request collapsing (joining identical requests into one) at a factor of 1.1 (illustrative) needs 3.6 × 1.1, about 4 PB.
- That is about 56% less egress.
- Egress is 38% of the bill, so this is roughly a fifth of total cloud spending (38% × 56% ≈ 21%).

**2. Production architectural fix**

1. **First change: join repeated fetches.** Turn on the CDN's tiered caching or origin shield, in one site near the Azure origin region. An origin shield is one middle cache in front of the origin. Turn on request collapsing. Then every edge miss goes to the shield, and only the shield's miss reaches Azure.
   - This cuts egress by up to the repeat factor.
   - It also **helps** long-tail start-up, because a hit on the shield is closer and faster than a fetch from the Azure origin.
   - That is why it goes first: it is the only change that improves cost and p95 together.
2. **Then the price per GB.** Learn's routing preference lets traffic leave Microsoft's network near the region ("Internet" routing, also called hot-potato routing), at a different egress price. For Blob Storage, the main endpoints always use Microsoft's network. Routing preference applies to the second "internet" endpoint. Some CDN companies also have cheaper egress agreements with Azure. Check eligibility, regions and prices with both companies. Model the delay cost: fetches now cross the public internet, so watch long-tail p95 on a small test group (canary).
3. **Then where to store, video by video, not by "hot".** For each video, compare:
   - monthly origin bytes × egress price; against
   - size × CDN storage price, plus the one-time egress to copy it.

   Videos that keep missing at the shield (medium popularity with steady views) are worth storing in CDN storage. Videos that are really cold are not: it is cheaper to fetch them once a quarter.
4. **Make start-up cope with misses.** Keep the first segment of every video small and cacheable. Load segment 2 early when play starts. Then a long-tail miss costs one small fetch, not a large one.
5. **Govern.** In the monthly FinOps review, publish **cost per thousand play-starts** and **p95 start-up** for each popularity group. The CTO and CFO own the target together. The media platform team owns the changes.

**3. Key trade-offs**

| Change | Effect on egress | Effect on start-up | Risk |
|---|---|---|---|
| Shield and collapsing | Down by the repeat factor | Better for the long tail | The shield site becomes something you depend on |
| Internet routing preference | Lower price per GB | Fetch time may vary more | Public internet path. The vendor's terms may change. |
| CDN storage for medium popularity | Removes those bytes | Better | A second copy, tied to one vendor, egress to move |

**Where this stops working:** if the repeat factor is already near 1, a shield saves little. Then the decision is only price and storage place. Moving the whole catalogue to one provider's storage ties you to that provider. That is a board decision, not a tuning step.

**Edge cases and exceptions:**

- **Tokens in the cache key.** A different token for each viewer in signed URLs makes every request a unique cache key, so the shield always misses. Check the token at the edge and keep it out of the key.
- **Purge storms.** A purge of the whole catalogue, or a re-encode that changes every segment URL, empties every cache at once. Egress then jumps for days. Give URLs a version per video, and refill the most popular groups slowly.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for one number: what does 100 ms of long-tail start-up cost?
>
> **Quick answer:** Run a holdback test: add 100 ms for 5% of long-tail sessions, and measure how many leave and how long they watch. Turn the lost watch time into advertising revenue. That gives a money value per millisecond to compare with each GB saved.

> 🔗 **Go deeper:** [The data-transfer map: which arrows have meters](#az-cost/h-the-data-transfer-map-which-arrows-have-meters) · [Deep dive 7 · CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door)

### Q134. Card APIs call another cloud on the hot path

> **Scenario.** A bank's card-transaction APIs run on Azure. After buying another company, its customer risk-profile service runs on a different cloud. Every authorisation calls it and waits, over an internet VPN, adding 35 ms at p50 and 210 ms at p99. The regulator expects the bank to explain its reliance on two cloud providers. Do you build a private link between clouds, copy risk profiles into Azure or move the service? What company rule do you set for calls between clouds on a busy path?

> **The idea:** A call to another cloud on a busy path adds delay, especially in slow cases. Bring the data closer or improve the link.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** every time a customer taps a card, the bank first asks a question to a system in another company's cloud. Usually the answer is quick, and sometimes very slow. If either cloud, or the link between them, has a bad day, card payments stop.

**The everyday analogy:** a clerk at a ration shop (government food shop) phones the district office to check each family's allowance before giving rice. When the line is bad, the queue waits. When the line is down, nobody gets rice. A printed list, updated every half hour, means the clerk phones only for new families.

Where the analogy breaks: allowances rarely change within an hour. But a fraud block placed seconds ago cannot wait for the next list.

#### Architectural answer

**1. Root cause / core challenge**

There are two problems, and only one is delay.

- **Delay.** 35 ms at p50 against 210 ms at p99 is a slow tail 6 times the normal. That pattern is typical of an internet VPN: changing routes, lost and resent packets, and a VPN gateway on the way. A private link fixes the **slow tail**, but not the distance. If the two clouds' regions are far apart, the p50 stays.
- **Availability and regulation.** Because the call waits, card authorisation needs both providers and the link between them to be up at the same moment. Availabilities multiply: 99.95% × 99.95% × 99.9% (illustrative) is about 99.8%. That is worse than either cloud alone.
  - Under the EU's Digital Operational Resilience Act (DORA, in force since 17 January 2025), the bank must manage the risk of its IT suppliers.
  - It must keep a register of its IT contracts and have plans to leave them.
  - "Every authorisation needs two clouds" is hard to explain to a supervisor.

**How to prove it:** trace the risk-profile call, and split VPN time from service time. Count the authorisations where this one call makes the p99 limit break.

**2. Production architectural fix**

1. **Copy the data first (weeks).** Risk profiles change far less often than they are read. Send profile changes from the other cloud as a stream (outbox, a saved list of changes, plus events). Feed them into a read model (read-only copy) in Azure, in the authorisation region. Authorisation then reads locally, in about 1 to 3 ms (illustrative). Set rules for:
   - a **staleness budget** (how old the data may be; for example, profile changes visible within 30 s, illustrative);
   - a **fallback** if the feed is later than the budget (use the last profile plus a careful rule, or send the customer to extra checks).

   Now the other cloud is no longer on the path that waits. An outage there delays profile updates. It does not stop card payments.
2. **Private connections for the rest (weeks to months).** Copy traffic, and any calls not on the hot path, should not use an internet VPN. Azure Updates says Azure Multicloud Interconnect became generally available with one major provider in November 2026. Otherwise use ExpressRoute (a private line to Azure) plus the other cloud's dedicated connection, joined at a shared data centre (colocation). Check current provider support and regions.
3. **Decide the final design (quarters).** Moving the service into Azure removes the second provider from this journey. Do it if the bought company's plans allow. If the bank wants to use several clouds on purpose, keep the split. But record it as a designed resilience choice, not an accident.
4. **The company rule.** Publish it as a standard, owned by the architecture board together with the operational-resilience team:
   - **No waiting call between clouds on a hot path.** A hot path is any customer-facing flow with a p99 budget under 300 ms (illustrative limit).
   - Data needed on a hot path but owned in another cloud must be **copied** to the caller's cloud, with a stated staleness budget and fallback.
   - Any exception needs a private connection, a time-out shorter than the caller's budget, a tested fallback, and an entry in the IT register.
   - Success measures: the number of hot-path calls between clouds (target zero), authorisation p99, and open exceptions.

**3. Key trade-offs**

| Option | Delay | Resilience | Cost and effort |
|---|---|---|---|
| Private link only | Fixes the slow tail, not p50 | Still two providers in a chain | Port and line costs. Quick to do. |
| Copy into Azure | 1 to 3 ms local reads | The other cloud is off the hot path | A feed to run. Staleness rules to agree. |
| Move the service | Best | One provider | A migration programme. The bought team must agree. |

**Where this stops working:** copying does not work for data that must be **fully up to date** at the moment of decision. An example is a live fraud block placed seconds ago. For that small part, send the change as a high-priority event. Or keep a single owner in the same region as the caller.

**Edge cases and exceptions:**

- **Events out of order.** Say a downgrade and a later upgrade arrive in reverse order. The copy then keeps the old value. Give each profile a version number, and apply only newer events.
- **Catching up after a feed outage.** "Connected" does not mean "up to date" while hours of backlog are replayed. Start the fallback based on the measured lag, not on connection status.
- **Very new customers.** A profile created seconds before the first tap may not have arrived. Treat "not found" as its own path: a fetch with a short time-out, or an extra check. Never approve automatically.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks whether copying the data just moves the concentration risk (too much on one supplier) into Azure.
>
> **Quick answer:** It reduces what the bank depends on while payments run: an outage at either provider no longer stops authorisations. The data copy is listed in the register, with its owner, origin and exit plan. Authorisation already depends on Azure, so the copy adds no new provider.

> 🔗 **Go deeper:** [Q200. Inter-cloud hop dominates product page tail](#perf-m04/h-q200-inter-cloud-hop-dominates-product-page-tail) · [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute)

### Q135. Eleven sequential mainframe calls per authorisation

> **Scenario.** A payments processor moved the front part of authorisation to Azure. But each authorisation still makes 11 calls, one after another, to an on-premises mainframe over ExpressRoute, at about 2.5 ms per round trip. The network alone takes 28 ms of a 60 ms budget, and peak p99 reaches 140 ms. How would you reduce round trips without rewriting the mainframe? What would you cache or place close on each side of the link?

> **The idea:** Many small calls over a long link pay the distance each time. Make fewer trips and cache what rarely changes.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** each card payment makes eleven trips, one after another, between the cloud and the old mainframe. Each trip is quick, but together they use half the time allowed. On busy evenings, approvals get so slow that they fail.

**The everyday analogy:** think of a post office counter at Diwali. The clerk walks to the back room for stamps, then for the scales, then for the price book. That is eleven trips per parcel, while the queue reaches the street. Keep the price book on the counter (the cache). Give the back room one note that lists everything (one combined transaction).

Where the analogy breaks: the back room still does every step, but all together. So the walking, not the work, was the cost.

#### Architectural answer

**1. Root cause / core challenge**

11 × 2.5 ms = 27.5 ms. So the 28 ms in the scenario is only distance. No network setting removes it. The migration kept the old **chatty** pattern (many small calls). It did no harm when the front part was in the same data centre, with round trips well under 1 ms.

The 140 ms p99 has two more causes:

- **Slow tails add up.** Take 11 calls in a row. The chance that at least one is slower than its own p99 is 1 − 0.99^11, about 10%. So each call's slow tail shows up at about the p90 of the whole authorisation.
- **Connections held at peak.** By Little's law, connections in use = authorisations per second × time each one holds a connection. Say each holds a mainframe connection for about 40 ms. Then 2,000 authorisations a second (illustrative) need about 80 busy connections. A pool sized for the old timings in the same data centre fills up and queues at peak.

**How to prove it:** trace each of the 11 calls as its own span. Tag each as a reference-data read, a customer-data read or a write. Chart the wait for a pool connection against the load.

**2. Production architectural fix**

1. **Sort the 11 calls.** A typical split (illustrative):
   - 4 reads of reference data: BIN ranges (card number prefixes), product rules, merchant category rules, currency tables;
   - 4 reads of customer data: card status, account, limits, available credit;
   - 3 writes: hold (reserve money), counters, log.
2. **Azure side: cache the reference data.** It changes rarely. Load it into memory in the front part. Refresh it with a change feed from the mainframe (CDC, change data capture, or a nightly export plus change events). That removes 4 round trips. Check the version on every authorisation, so an old table is noticed.
3. **Mainframe side: one combined transaction.** Ask the mainframe team for a small wrapper program, not a rewrite. It takes one request, calls the existing customer read and write programs locally one after another, and returns one response. The loop moves to where the data is: 7 round trips become 1. This is usually days of mainframe work, because it reuses existing programs.
4. **Run the rest in parallel.** Some reads must stay separate, for example a tokenisation lookup on the Azure side. Run such a read at the same time as the combined call.
5. **Tune the link.** Turn on ExpressRoute FastPath, so data traffic skips the gateway. It needs an Ultra Performance, ErGw3AZ or ErGwScale gateway with at least 10 scale units. Keep long-lived connections that are opened in advance. Size the pool with Little's law and the new timing.
6. **Guardrail.** Set a time budget per authorisation: at most 2 round trips across the link. A test in the pipeline checks this from traces.

Result: about 1 to 2 round trips (2.5 to 5 ms) instead of 11. p99 is then limited by the mainframe's work time, not the network.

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
| Reference cache | 4 round trips | Freshness rules. Must reject old versions. |
| Combined wrapper | 6 more round trips | A mainframe change and test cycle. One more program to own. |
| FastPath | Changing delay at the gateway | Only certain gateway types |

**Where this stops working:** the mainframe itself may be the limit at peak (CPU or waiting for locks). Then fewer round trips will only show that limit, and p99 stays high. The next step is to move reads to a copy in the cloud. That brings rules about old data that the regulator must accept.

**Edge cases and exceptions:**

- **Half-finished writes in the wrapper.** If the hold succeeds and the counter update fails, do not return half a result. Run the writes in one mainframe unit of work (all succeed or all fail). Identify the request by authorisation ID, so a retry cannot place a second hold.
- **Empty caches on new instances.** A new front-part instance that takes traffic before its reference tables are loaded adds back four round trips at every scale-out. Mark it ready only when the cache is loaded.
- **Programs written for screens.** Programs built for a terminal screen may keep state between calls. Check that each can be called as a subroutine before you promise days of work.

#### Follow-up question and quick answer

> **Follow-up:** Why not move the front part back to your own data centre, next to the mainframe?
>
> **Quick answer:** It fixes the delay, but loses the cloud flexibility and resilience the migration paid for. The combined transaction gives the same number of round trips with the front part staying in Azure. Think about location again only if the mainframe will stay for many years and the cloud adds nothing to authorisation.

> 🔗 **Go deeper:** [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times) · [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)

### Q136. Creator uploads crawl over a 220 ms path

> **Scenario.** Creators in South America upload 4 GB files to a single intake region in Europe, over links with 220 ms round trips. One-stream uploads take 40 minutes on average, and 12% fail and start again from zero. Creators in Europe finish in six. Would you add regional upload points, switch to uploading in parallel pieces, or both? How do you get the files to the processing region without paying for the long path twice?

> **The idea:** One connection over a long distance can only move data so fast. Sending pieces in parallel uses the line better and can resume.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** creators far from the upload site wait 40 minutes for something that takes six minutes nearby. One upload in eight fails and starts again from nothing. Frustrated creators post less, or post somewhere else. Their internet package is not the problem.

**The everyday analogy:** imagine moving house with one van that must drive back for a signed receipt after every load. Across town, loads move fast. Across the country, it is very slow, however big the van. Eight vans at once (parallel pieces) helps. A local storage unit plus one lorry overnight (regional upload) helps more.

Where the analogy breaks: TCP lets you send more as receipts come back, but lost packets reduce that amount, and long routes lose more.

#### Architectural answer

**1. Root cause / core challenge**

This is the bandwidth-delay product (how much data can be on the way at once). It is not the creators' internet speed.

- 4 GB in 40 minutes is about 1.7 MB/s, or about 13 Mbit/s.
- 4 GB in 6 minutes is about 11 MB/s, or about 90 Mbit/s.

A single TCP stream sends at most one window (the amount sent before waiting) per round trip.

- With a window of about 380 KB, 380 KB ÷ 0.22 s ≈ 1.7 MB/s.
- The same window on a 35 ms European path gives about 11 MB/s.

The 6.7 times difference matches the difference in round-trip time (RTT). Packet loss makes it worse, because TCP speed falls with RTT × √loss, and long paths between continents lose more.

The 12% failure rate adds to it. A 40-minute upload in one request (PUT) that fails at minute 30 has wasted 30 minutes, and starts again from zero.

**How to prove it:** collect from the app the RTT, the speed per stream and where uploads fail. Then run a test upload with 8 parallel streams on the same path. If the speed rises about 8 times, the window was the limit.

**2. Production architectural fix**

1. **Upload in pieces, in parallel, with resume (do this first).** The app splits the file into blocks (for example, 8 MiB, giving about 500 blocks). It uploads 8 blocks at a time with `Put Block`, and joins them with `Put Block List`. Learn's limits leave plenty of room: up to 50,000 blocks per blob, and blocks of up to 4,000 MiB.
   - Speed rises roughly with the number of streams, until the creator's upload line is full.
   - A failure costs one block, not the whole file. After reconnecting, the app calls `Get Block List` to see the uploaded but not yet joined blocks, and continues. These blocks are kept for a week.
2. **Regional upload (do this too).** Add an upload storage account in Brazil South. The upload service gives the app a short-lived, write-only user delegation SAS (a temporary access link) for the nearest upload account. The RTT is then tens of milliseconds instead of 220 ms (illustrative). Each stream is several times faster, and fewer streams fill the line.
3. **Move the video once, server to server.** When the blob (file) is complete, an Event Grid `BlobCreated` event starts a copy job. It copies into the European processing account, using `Put Block From URL` or a blob copy. Learn says that the cross-region data transfer for this is charged **once**, as egress on the source account. The data never passes through a VM, so you do not pay to download and upload it again. That is how you avoid paying for the long path twice.
4. **Or process in the region.** If video conversion can run in Brazil South, convert there. Then send only the converted versions, or serve them from there. Do this only if the converted versions are smaller than the high-quality master (mezzanine) file. Also do it only if data rules or the catalogue design do not require one region.
5. **Guardrail.** Track upload p95 time and failure rate per country. Alert when any market's speed per stream falls below a set minimum.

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
| Parallel pieces only | 5 to 8 times faster, can resume | Work in the app. Each block still crosses 220 ms. |
| Regional upload | Faster per stream, fewer failures | An extra account, a copy job and its monitoring |
| Both | Almost the same as in Europe | Cross-region transfer charged once per file |

**Where this stops working:** the creators' own upload speed may be the limit (for example, 20 Mbit/s mobile connections). No server design fixes that. Then offer uploading in the background, with resume and notifications, and accept the time.

**Edge cases and exceptions:**

- **Block IDs must all be the same length.** All block IDs in one blob must be Base64 (a text encoding) strings of equal length. So encoding block 9 as "9" and block 10 as "10" fails when you join them. Pad the number with zeros before encoding.
- **SAS expiring during an upload.** A short-lived SAS can expire during a slow upload, and the remaining blocks get 403 (not allowed) errors. Let the app fetch a new SAS and continue. Do not make the SAS last for hours.

#### Follow-up question and quick answer

> **Follow-up:** Why not just put Front Door in front of the European upload endpoint and let the edge handle it?
>
> **Quick answer:** An edge can end the TCP connection close to the creator, which helps with the window problem. But very large uploads through a global edge have their own size, time-out and cost limits. Check them against 4 GB files before you rely on it. Uploading in pieces straight to storage, with a regional account, is simpler, can resume and is cheaper.

> 🔗 **Go deeper:** [Deep dive 1 · Resumable, chunked uploads straight to Blob Storage](#sd-case-video/h-deep-dive-1-resumable-chunked-uploads-straight-to-blob-storage) · [Q159. Slow mobile uploads time out at the edge](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge)

### Q137. Inspection mandate doubles east-west processing cost

> **Scenario.** A retail group's security rule sends all traffic between internal services through private endpoints and a central firewall. Checkout and inventory now exchange 400 TB a month through two inspection layers, paying a charge per GB on both. The path adds 4 ms of p99 to every call. How do you weigh this against the threat it guards against? Which flows need a different control, and how do you change a security rule without weakening it?

> **The idea:** A security rule should say what must be protected, not only which tool to use. Then each connection gets a control that fits its risk.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every conversation between the company's own shopping systems goes through two security checkpoints, and each charges by the gigabyte. For two systems that talk all the time and trust each other, that means a large bill and a slower checkout.

**The everyday analogy:** at a cricket ground, fans are searched at the main gate. Now imagine every fan who walks from the stand to the food area being taken outside and searched again. That adds queues, not safety, because nobody new came in. Tickets, staff and cameras handle the inside.

Where the analogy breaks: a hacked service looks exactly like a real caller. So identity checks and logs must be watched, not only collected.

#### Architectural answer

**1. Root cause / core challenge**

The standard demands a **tool** (private endpoint plus central firewall), not a **goal for the control**. So it applies the same heavy path to every connection, whatever the risk.

The money has two meters, both per GB:

- **Private Link** charges each endpoint per hour, plus per GB processed **in both directions**. Prices are cheaper at higher volumes (0 to 1 PB, 1 to 5 PB, over 5 PB).
- **Azure Firewall** charges per hour it is deployed, plus per GB processed.

So 400,000 GB a month pays two or three per-GB charges every month. The delay is 4 ms of p99 per call. If a checkout makes six inventory calls (illustrative), that is up to 24 ms of the checkout budget.

What threat does it protect against? Inspecting east-west traffic exists to stop an attacker on one hacked service from **moving to other services** and **stealing data**. It also gives detection a place to look.

Checkout and inventory are two services owned by the same group, in the same trust zone, with known APIs. There, the firewall removes only a small remaining risk. Its IDPS (intrusion detection and prevention) signatures mostly target attacks that mTLS and allowed-caller lists already block.

**How to prove it:** get the per-GB charges for this connection from Cost Management. Then get the firewall's hits for checkout to inventory traffic (`AZFWNetworkRule`, `AZFWIdpsSignature`). If 12 months show zero IDPS hits on this connection, the control buys delay, not detection.

**2. Production architectural fix**

1. **Write the standard as results.** Every east-west connection must be:
   - **authenticated** (workload identity, mTLS);
   - **authorised** (block by default at layer 4, the network connection level, and list the allowed callers);
   - **encrypted**;
   - **logged** (network flow logs sent to the SIEM); and
   - **monitored** (unusual behaviour detected within an agreed time).

   Then list the **approved designs** that meet these.
2. **Sort connections into levels.**
   - **Same trust zone, high volume** (checkout and inventory): place them in one virtual network or cluster. Use NSGs with application security groups, or Virtual Network Manager security admin rules, plus mTLS and VNet flow logs. No firewall and no Private Link charges.
   - **Across trust zones** (to the payment environment, to partners, to the internet): central firewall with full inspection, unchanged.
   - **PaaS data stores** (managed databases and storage): keep private endpoints. Their purpose is to remove public access, not to inspect.
3. **Prove the replacement control works.** Before switching, run a purple-team test (attackers and defenders together). A hacked checkout pod tries to reach other services and steal data. The new design must block and alert at least as well as the old one.
4. **Do it in stages.** Trial on checkout and inventory, and measure cost and p99. Then allow the design for other same-zone pairs, through the security architecture board.
5. **Governance.** The CISO (security chief) owns the control goals. The security architecture board approves designs and exceptions, each with a review date. The platform team delivers the designs as ready-made modules (paved road). Measure inspection cost per order, east-west p99, and the pass rate of detection tests.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Keep the rule | One simple rule | Two or three per-GB charges on 400 TB. 4 ms per call. |
| Designs by level | Most of the charges and delay removed on same-zone connections | More designs to manage. Security must trust identity-based controls. |
| Inspect a copy (mirror or sample) in the background | Detection kept, no delay on the path | It detects, but does not block |

**Where this stops working:** if checkout or inventory handles card data or regulated personal data, it is a different trust zone. Inspection on the path may then be required by law or standards. Reduce cost instead by putting the two services together inside that zone.

**Edge cases and exceptions:**

- **NSGs cannot see between pods.** In AKS, NSGs filter at the node's network card and subnet. So pods on the same node talk without any NSG check. Add Kubernetes network policies that block pod-to-pod traffic by default.
- **The saving moves. It does not all disappear.** Flow logs for 400 TB of traffic have their own storage and analysis charges. Size them before you state the saving.
- **TLS inspection stops, so say so.** If the firewall was decrypting this traffic for IDPS, end-to-end mTLS stops that. Record it as an accepted trade-off, with detection moved to the service and the SIEM.

#### Follow-up question and quick answer

> **Follow-up:** An auditor says, "You removed a firewall." What do you show them?
>
> **Quick answer:** The control goals, each with its evidence: mTLS identity logs, block-by-default rules, flow logs in the SIEM, and the purple-team report. Show that the firewall still guards every path that crosses trust levels. A standard that names results is stricter, not weaker, because every design must prove them.

> 🔗 **Go deeper:** [The processing meters architects forget](#az-cost/h-the-processing-meters-architects-forget) · [Q206. Mandated mesh sidecars break low-latency budgets](#perf-m04/h-q206-mandated-mesh-sidecars-break-low-latency-budgets)

### Q138. Silent cross-region reads after a missed fail-back

> **Scenario.** Three months after a practice regional failover, a catalogue API in West Europe still reads from a database copy that was promoted in North Europe. Each page makes 40 database round trips at about 18 ms instead of 1 ms. p95 has slowly risen from 300 ms to 1.1 s, and no alert fired. How do you find hidden calls between regions? Which checks after failing back would have caught this one?

> **The idea:** A system can work correctly but slowly when it reads from another region. Watch the delay of each dependency, not only whether it works.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** after a practice emergency, a shop's website kept reading its product data from a far-away backup for three months. Nothing broke, so nobody noticed. But pages became almost four times slower. Nobody was responsible for switching back.

**The everyday analogy:** a school bus takes a longer route because of roadworks. The roadworks finish, nobody tells the driver, and for three months every child arrives twenty minutes late. No parent complains, because the children still arrive.

Where the analogy breaks: a driver might notice the road is open again. The listener (the database's address name) simply follows the main database wherever it is. So something else must ask if that is where it should be.

#### Architectural answer

**1. Root cause / core challenge**

The maths explains the whole slowdown: 40 × (18 − 1) ms = **680 ms** added per page, on top of 300 ms. Extra queueing from connections held longer takes it to 1.1 s.

It stayed silent because the platform did its job:

- With an Azure SQL failover group (the same pattern applies to other databases), the app connects to the **read-write listener**. This is a DNS alias (CNAME) that follows the current main database.
- After the drill, the listener pointed at North Europe, and the app followed it with no error.
- Learn warns about exactly this: after a failover, delay between parts that depend on each other can rise. To avoid this, move the application parts together with the database.
- Learn also says fail-back is a separate action that someone must choose to do. Nobody owned it, so the drill never really ended.

No alert fired for three reasons:

- Alerts watched **errors and availability**, which stayed healthy.
- Any delay limit was a fixed number above 1.1 s, or p95 rose so slowly that it never crossed it.
- Nothing checked **where** each dependency should be.

**How to prove it:** look up the listener name from a West Europe pod and check which region the address is in. Dependency data shows SQL call times jumping from about 1 ms to about 18 ms on the drill date.

**2. Production architectural fix**

1. **Switch back now.** Run a **planned** failover (fully synchronised first, no data lost) back to West Europe in a quiet period. The listener's DNS TTL is 30 s. Check that p95 returns to about 300 ms.
2. **Alert on the delay of each dependency, not only on page delay.** A database call in the same region has a steady median of about 1 ms. Alert when a dependency's **median** is more than 3x its normal level of the last 7 days, for 30 minutes. A change of region shows as a jump in the median. Page-level percentiles blur it.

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

3. **Check location as a setting.** Tag every data store and app with its `home-region`. A scheduled Azure Resource Graph query (a search over your Azure resources) compares each failover group's current main location with that tag. It opens an incident for any mismatch older than 24 hours.
4. **Use a delay SLO with burn-rate alerts.** "95% of catalogue pages under 400 ms" would have used up its error budget within days, not months.
5. **Rules for closing every drill.** A drill is not closed until:
   - every failover group is back in its home region, or a named owner has approved the new home;
   - the dependency map shows no cross-region call on a hot path;
   - p95 and p99 for each journey are within 10% of the level before the drill, for 24 hours;
   - the drill record states the final state and who checked it.
6. **Fail over together.** Put the app layer and its database in one recovery plan, so they move and return together.

**3. Key trade-offs**

| Control | Catches | Cost |
|---|---|---|
| Alert on each dependency's median | Any change of region or path | Normal levels need tuning. False alarms for new dependencies. |
| Location check against tags | Things left in the wrong place after drills and incidents | Tags must be kept correct. Owners needed for exceptions. |
| Drill closing rules | Missed fail-backs | Drills take longer, by a day |

**Where this stops working:** in a design that is active-active on purpose, a service may correctly read across regions (for example, a global reference table). A location rule then raises false alarms. Record that call as an approved dependency with its own time budget, and alert only when the budget is broken.

**Edge cases and exceptions:**

- **An old normal level never raises an alert.** The KQL query compares with the past seven days. If you add it three weeks after the change, the slow median *is* the normal level. Back it up with a fixed expected median, or with the `home-region` check.
- **Clients that ignore the DNS TTL.** Some runtimes cache DNS, and pools may keep connections for hours. They keep using the old address after fail-back. Set a maximum lifetime for pooled connections.
- **The read-only listener moves too.** After fail-back, it points at the second database in North Europe, as designed. Tell the location check which listener is which, or it will report the correct state as wrong.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the failover group to switch back automatically?
>
> **Quick answer:** Learn recommends failover controlled by the customer, and fail-back is manual anyway. An automatic switch back can move a database while its region is still unstable, or before copying has caught up. Keep fail-back as a decision, but make it a tracked step with an owner, a deadline and an automatic check.

> 🔗 **Go deeper:** [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [Q183. Automatic failback loses two hours of orders](#sa-m04/h-q183-automatic-failback-loses-two-hours-of-orders)

### Q139. Replicating every post to six regions

> **Scenario.** A social network copies every post, like and comment to all six of its regions. Its cost for moving data between regions has grown four times faster than its user base. 85% of reads of a typical post come from the author's region and nearby ones, though celebrity posts are read everywhere. How do you copy only where the audience is? How slow can far readers accept it to be, and how do you control the policy across product teams?

> **The idea:** Copying everything everywhere costs more with every region and every write. Copy data to where people actually read it.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** a social network copies every post, like and comment to all six regions, though most posts are read only near where they were written. The copying bill is growing four times faster than the number of users.

**The everyday analogy:** a newspaper that printed every village notice in all six regional editions would drown in paper. A sensible paper prints local notices locally and national news everywhere, and posts a copy to the few far-away readers.

Where the analogy breaks: posts change after publishing, likes keep increasing and posts get deleted. So every copy is one you must keep up to date.

#### Architectural answer

**1. Root cause / core challenge**

Copying everything makes transfer cost **writes × (regions − 1)**. Every post, like and comment crosses five region borders, whether anyone there reads it or not. It grows faster than users for two reasons:

- **activity per user** (likes and comments per post) is growing; and
- every new feature that writes events copies everywhere by default.

If 85% of reads come from the home region and its neighbours, most of the five far copies of a typical post are never read. The copies that matter are for the small number of posts with a world audience.

There is a product limit too. Many managed databases copy per **account**, not per item. For example, Azure Cosmos DB copies data to every region added to the account. So "selective" cannot be a setting on the current database. It needs a design.

**How to prove it:** sample read logs. For each post, work out the share of reads per region, compared with the regions that hold copies. Report "bytes copied but never read" for each data type (posts, likes, comments, media details).

**Worked example:**

- Copying everything sends every write five times.
- Say 99% of posts are in the Audience class, with two neighbour copies, and 1% are Global (illustrative).
- The average is 0.99 × 2 + 0.01 × 5 ≈ 2.03 copies. That is about 59% less data for posts.
- Likes and comments outnumber posts, so sending only counter changes saves even more.

**2. Production architectural fix**

1. **Copying classes, set by the platform.**
   - **Local:** stays in the home region. Far readers fetch it when needed.
   - **Audience:** copied at once to regions that hold at least 5% of the author's followers (illustrative limit). This is usually the home region plus neighbours.
   - **Global:** copied everywhere. For posts whose author has more followers than a set number, or posts whose read rate passes a set limit (trending).
2. **Store data by area.** Use one store (for example, one database account) per region or region group. A **replicator** service reads each store's change feed (list of changes) and copies items according to their class. It keeps a **replica registry** (a list of where each post's copies are). Then deletes, edits and legal takedowns reach every copy.
3. **Fetch from far regions only when asked.** A reader in a region without a copy goes through a regional read-through cache. That cache fetches and stores on the first request. The first read pays one cross-region fetch. A post may have a high far-region read rate. When the rate passes a limit, move the post from Local or Audience to Global automatically.
4. **Add up activity before you send it.** Do not copy every like. Copy **counter changes** per post every few seconds. Copy comments only to regions that hold the post. This alone usually removes most of the data moved.
5. **A published delay promise for far readers.**
   - Home and neighbour readers get local speed.
   - A far reader's first view of a non-global post costs one cross-region fetch, about 100 to 250 ms extra (illustrative, depends on distance).
   - Later views come from the regional cache.
   - Counts may be a few seconds behind.
6. **Governance.** The data platform team owns the replicator and the classes. Product teams state a class for each data type in the schema registry (list of data formats). Anything that wants Global by default goes to the architecture council, with FinOps and privacy teams (data-location rules can forbid some copies). Success measures are data moved between regions per daily active user (target: flat or falling). Also p95 delay of a far first view, and the share of far reads fetched on demand.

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
| Classes and audience copies | Data moved grows with the real audience, not the number of regions | A replicator and registry to build and run |
| Far reads only on demand | No copy for posts nobody reads there | 100 to 250 ms extra on a first far view |
| Counter changes only | Far fewer events | Counts are a few seconds behind |

**Where this stops working:** a post may become viral faster than the system can move it to Global. A sudden world audience then hits one home region with fetches. Protect it with request collapsing (joining identical requests) in the regional caches, and a fast promotion trigger.

If going viral is normal and not rare, copying everything becomes the cheaper design again.

**Edge cases and exceptions:**

- **A delete at the same time as a cache fill.** A far cache can fetch a post just before it is deleted. It then serves the post for its whole TTL. Use versioned tombstones (delete markers with a version). Send deletes to every cache on the registry.
- **Comments from regions without a copy.** Send the write to the post's home region, and let it decide the comment order. Otherwise two regions show different comment threads.

#### Follow-up question and quick answer

> **Follow-up:** A user travels from Brazil to Japan. Do their own posts now load slowly?
>
> **Quick answer:** Their writes still go to their home region, and their own recent posts come through the read-through cache after the first fetch. If travel is common, add the user's current region to the audience of their posts during the trip.

> 🔗 **Go deeper:** [Q52. Writing every clip to seven regions](#perf-m01/h-q52-writing-every-clip-to-seven-regions) · [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)

> **Mini-challenge:** A retailer's checkout in Azure still calls a stock service in its own data centre 6 times, one after another, per order, over a VPN. Each call takes 9 ms at p50 and 40 ms at p99. Two proposals reach the architecture board. Design A buys a private line that cuts each call's p99 to 15 ms. Design B keeps the VPN for now, copies stock levels into an Azure read model, and replaces the 6 calls with one combined reserve call. Which do you support, and with what numbers?

<details><summary>Answer</summary>

Support B, and calculate the slow tail first. With 6 calls in a row, the chance that an order meets at least one call's p99 is 1 − 0.99^6, about **6%**. Adding p99 values overstates a little, but it is the right number for planning ([Q131](#perf-m03/h-q131-four-firewall-hops-eat-a-fraud-latency-budget)).

- **A:** 6 × 15 = **90 ms** of crossing time in the worst case, and the same 6% exposure. It fixes each call's tail, not the number of calls ([Q134](#perf-m03/h-q134-card-apis-call-another-cloud-on-the-hot-path)).
- **B:** local reads take a millisecond or two, and one crossing remains. That is about **40 ms** in the worst case, with exposure down to 1%. Checkout now depends on one remote call, not six.

This is the [Q135](#perf-m03/h-q135-eleven-sequential-mainframe-calls-per-authorisation) move: cache what rarely changes, and move the loop to where the data is. Buy the private line later for copy traffic. Then make it a standard: a limit on crossings for each most-important (tier-1) path, checked by trace tests in the pipeline ([Q155](#perf-m03/h-q155-half-migrated-call-graph-straddles-two-sites)).

</details>

## FinOps: cost-to-performance at enterprise scale (Q140–Q148)

### Q140. Cloud bill outgrows orders four to one

> **Scenario.** A global shop's cloud bill grew 46% in a year while orders grew 12%. A third of spending has no tags, shared AKS clusters cannot be split by service, and every team says its p99 work explains its costs. How do you work out cost per order for each service and customer journey and link it to speed targets (SLOs)? How do you run the review that decides which teams must cut and which may spend more?

> **The idea:** Total cloud cost doesn't show whether you are efficient. Cost per order, linked to each service, shows where the money goes.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the cloud bill grew almost four times faster than sales, and nobody can say which team or which part of the website caused it. Without a cost per order, nobody can tell good spending from waste.

**The everyday analogy:** a housing society splits one electricity bill equally across forty flats, while one flat runs three air conditioners all summer. The arguments never end until each flat gets its own meter (the AKS cost add-on), with a separate line for the corridor lights (shared platforms).

Where the analogy breaks: flats do not earn money from their air conditioners, but services do earn. So the measure is cost per order, not cost alone.

#### Architectural answer

**1. Root cause / core challenge**

1.46 ÷ 1.12 = 1.30. So **cost per order rose about 30%** in a year. Nobody can say where, because the bill cannot be linked to the work.

- A third of spending has no tags.
- Shared clusters appear as one line of VMs.
- Claims about delay have no price attached.

So every argument is an opinion. The "p99 work" claim is not wrong. Spare capacity does protect the slowest requests. But you must compare each service's cost with its SLO and its share of orders. Until then, you cannot tell a well-spent millisecond from an unused server.

**How to prove the starting point:** a Cost Management export grouped by tag shows the share with no tags. The use of the AKS node pools (requested CPU compared with used CPU) shows how much of the cluster cost is unused.

**2. Production architectural fix**

1. **Assign all costs to someone (weeks 1 to 6).**
   - Require `service` and `owner` tags on resource groups with Azure Policy (deny, which blocks creation without them), and pass them down to what is inside.
   - Turn on Cost Management **tag inheritance**. It adds subscription and resource-group tags to the usage records (not to the resources). So the untagged third gets smaller without changing every resource.
   - Export costs in the FOCUS format (a standard cost data layout), so cloud, marketplace and SaaS lines use one format.
2. **Split the shared clusters.** Turn on the **AKS cost analysis add-on**.
   - It is built on OpenCost, matches the invoice, and shows cost by namespace, along with unused, system and unassigned charges.
   - It needs Standard or Premium tier clusters and an EA or MCA agreement.
   - Make **namespace = service**. Charge unused capacity to services in proportion to their requests. That makes asking for too much visible.
3. **From service to journey.** Use distributed traces to get each journey's share of each service: browse, search, basket, checkout, returns. Divide service cost between journeys by share of requests (or by CPU time where calls differ a lot). Then **cost per order = total journey costs ÷ orders**, showing checkout and search separately.
4. **Put a price on delay.** For each service, plot unit cost against how well it meets its SLO:
   - a service well inside its p99 target, with its error budget unused, has **too much capacity**;
   - a service using up its error budget on a money-making journey has **too little money**.

   Load tests with less spare capacity give a **cost per p99 millisecond** for the biggest services.
5. **Run the review every month.** A person acting for the CFO and the CTO lead it together, and the FinOps lead runs it. For each service they look at: cost per order trend, SLO results, efficiency (CPU per request), and growth compared with order growth. The rules are agreed in advance:
   - **Must cut:** cost per order rose more than orders did, and the SLO is easily met. Give a target and a date.
   - **May spend more:** a money-making journey that is using up its error budget, with evidence that spending fixes it.
   - **Explain:** anything in between, with a written case at the next review.
6. **Measure success:** cost per order flat or falling within two quarters, spending without tags under 5% (illustrative), and every exception linked to an SLO.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Showback (show costs) first, chargeback (bill teams) later | Teams trust the numbers before money moves | Behaviour changes more slowly |
| Unused capacity charged by requests | Ends free over-asking | Teams argue about the sharing rule |
| Unit cost per journey | Links spending to revenue | Depends on how complete and well-sampled the traces are |

**Where this stops working:** for platforms that everyone shares (identity, monitoring, the edge), share of requests is a poor measure, and arguments about splitting never end. Pay for those centrally as a platform tax, with their own unit-cost targets. Keep the per-order review for product services.

**Edge cases and exceptions:**

- **Commitments distort the month.** In "actual cost" view, a reservation paid up front appears as one huge line in the month you buy it. Use the amortised (spread over time) cost view for unit cost.
- **Pods with no requests pay nothing for unused capacity.** If unused capacity is charged by requests, a team that sets no CPU requests pays nothing. First require requests with Azure Policy for AKS.
- **The number you divide by changes.** In a quiet month orders fall, but basic cost does not. Agree what counts as an order, and compare with the same month last year.

#### Follow-up question and quick answer

> **Follow-up:** A team says its p99 target forces it to keep spare capacity. How do you test this?
>
> **Quick answer:** Run a step-load test at its current and proposed requests, and plot p99 against load. If p99 stays good up to 70% use, the spare capacity above that is insurance nobody put a price on. Agree the target use from the curve, not from opinion.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q141. Ledger pays all day for a nine-minute peak

> **Scenario.** A payments ledger on Cosmos DB is set at 400,000 RU/s for a nine-minute settlement peak each evening. Average use is 14% of that. The team fears 429s if it changes anything. Compare autoscale throughput, planned throughput changes and moving settlement work into its own container. Show how you would set the maximum so cost falls without raising p99 in the peak.

> **The idea:** Fixed throughput is charged every hour, even when unused. A short daily peak needs capacity that can rise and fall.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a payments database is paid for at full power all day, but needs full power for only nine minutes each evening. The team fears that if it runs short at that moment, payments slow down or fail.

**The everyday analogy:** think of a railway that runs a 24-coach train every hour, because the 6 pm office crowd needs 24 coaches. At other times, the coaches run empty. And at 6 pm everyone squeezes into the two coaches near the stairs while twenty have free seats. That is the hot partition (one overloaded part).

Where the analogy breaks: autoscale charges each hour at its busiest moment. So a nine-minute peak that crosses the hour is charged as two hours.

#### Architectural answer

**1. Root cause / core challenge**

Manual throughput charges for the provisioned RU/s every hour, used or not. So the ledger pays 400,000 RU/s × 24 hours for a peak that lasts 9 minutes. Average use is 14%, or about 56,000 RU/s. The peak is only about 0.6% of the day (9 ÷ 1,440).

The fear of change is partly wrong:

- A container with 400,000 RU/s already has at least 40 physical partitions (storage parts), because each partition serves up to 10,000 RU/s.
- Learn says raising throughput within the existing partitions is **instant**.
- Only going above that causes partitions to split, which takes four to six hours.
- So going back up to 400,000 RU/s needs no split.

The real 429 risk is somewhere else: **one partition getting too hot**. RU/s are shared evenly across partitions. If settlement writes go to only a few partition keys (one settlement batch, one date), there is a problem. Those partitions reach 10,000 RU/s and are slowed (throttled), while the container's average looks fine.

**How to prove it:** look at Normalized RU Consumption by PartitionKeyRangeId during the peak, minute by minute, and the request charge per second from diagnostic logs.

**2. Production architectural fix**

The cost maths is in "RU-hours per day" (multiply by your price). Autoscale's price is **1.5x** the manual price for accounts that write in one region, according to Learn. Assume that outside the peak, hours reach about 80,000 RU/s at most (illustrative; read it from the hourly maximum).

| Option | RU-hours per day | Compared with today |
|---|---|---|
| Manual 400,000 RU/s | 400k × 24 = 9.6M | baseline |
| Autoscale, max 400,000 | 2 peak hours × 400k × 1.5 + 22 × 80k × 1.5 = 3.84M | about 60% lower |
| Scheduled manual: 400k for 1 hour, 100k at other times | 400k + 23 × 100k = 2.7M | about 72% lower |

Autoscale charges each hour at the **highest** RU/s reached, with a minimum of 10% of the maximum. The peak may cross two clock hours, so plan for two.

1. **Change to autoscale first.** It removes the 429 risk of a missed schedule, and the change causes no downtime. Learn's simple rule: autoscale saves money when the maximum is reached in 66% of hours or fewer. Here it is one or two hours in 24.
2. **Put settlement in its own container.** Settlement is a batch job, and ledger reads are for customers. Give each its own throughput:
   - the online ledger gets autoscale sized to its own daytime peak;
   - settlement gets its own autoscale maximum.

   Settlement can no longer take RU/s from customer reads, which protects the online p99.
3. **Spread out the batch.** Make the settlement writer a bulk job that limits its own speed. Spread 9 minutes of work over 20 (if the settlement time allows). The peak RU/s falls by about half, and so does the maximum you pay for in the peak hours.
4. **Set the maximum from evidence.** Maximum = per-second peak demand at p99.9 × 1.2 spare, rounded to the next 1,000 RU/s step. Then check the busiest partition: its demand must stay under 10,000 RU/s. If it does not, fix the key (for example, add a batch group number to the end) before you buy more throughput.
5. **Prove it.** Replay one evening's settlement against a copy in a test account. To pass: no lasting 429 errors, and the online ledger p99 unchanged.
6. **Think about dynamic scaling.** Autoscale per partition and per region is on by default for accounts created after 25 September 2024. Turn it on for older accounts, so one hot partition does not scale up every partition.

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
| Autoscale | About 60% here | 1.5x price in busy hours |
| Scheduled manual | The most, about 72% | A failed or late job means 429 errors at settlement |
| Separate container | Protects p99 | Two throughputs to size. Keeping data consistent across containers is your code's job. |

**Where this stops working:** the online ledger may be busy all day (above about 66% of its maximum in most hours). Then autoscale's 1.5x price costs more than manual for that container. Keep manual for it, and use autoscale only for the settlement container.

**Edge cases and exceptions:**

- **Throttling looks like slowness.** The Cosmos DB SDKs retry 429 errors themselves. So a hot partition first shows as a slower p99, not as errors. Watch the 429 metric, not the app's exceptions.
- **The biggest night is not a normal night.** Month-end and year-end settlements can be several times a normal evening (illustrative). Set the maximum from the largest in the last 12 months.
- **Clocks change twice a year.** A schedule in UTC (world standard time) is one hour off the local settlement time after a summer-time change. This is one more reason scheduled changes are easy to break.

#### Follow-up question and quick answer

> **Follow-up:** Can you lower the maximum to 50,000 RU/s outside the peak and raise it again each evening?
>
> **Quick answer:** Yes, within the existing partitions, raising it is instant. But a scheduled change brings back the failure you removed. Autoscale already charges the quiet hours for what they really reach (at least 10% of the maximum), so the extra saving is small.

> 🔗 **Go deeper:** [Throughput modes: manual, autoscale and serverless](#db-cosmos-partitioning/h-throughput-modes-manual-autoscale-and-serverless) · [Q7. Sale-morning RU scale-up still splitting at noon](#perf-m01/h-q7-sale-morning-ru-scale-up-still-splitting-at-noon)

### Q142. Three-year reservations block faster VM families

> **Scenario.** In 2025 a bank bought three-year reservations (discounts for a long commitment) for 6,000 vCPUs of an older general-purpose VM family. Tests now show that newer families and Arm-based Cobalt 100 VMs would cut cost per transaction by a quarter. But the reservations would be wasted if work moved. How do you set up commitments so they help fund faster hardware instead of blocking it? Which workloads move first?

> **The idea:** A long discount commitment can tie you to older hardware. Plan purchases so that workloads can still move.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** in 2025 the bank promised to use one kind of server for three years. Newer servers now do the same work for a quarter less money. But moving would leave the already promised servers unused.

**The everyday analogy:** it is like a three-year lease on diesel taxis, signed just before electric ones became cheaper to run. Keep the diesel taxis busy on airport trips (backfill, other work to fill them) while city routes change over. Then use the dealer's last trade-in when it is worth the most.

Where the analogy breaks: a reservation is only a discount on the bill, so unused hours are simply lost value. And the provider is changing the trade-in rules.

#### Architectural answer

**1. Root cause / core challenge**

The commitment was bought as a **forecast of hardware**, not of spending. A reservation covers one VM family in one region. Instance size flexibility (the discount applying to other sizes) works only inside a family group. So the discount does not follow a workload to Arm.

Check what the contract really allows today. Learn's exchange page (updated 7 December 2026) says:

- compute reservations can still be **exchanged** under a temporary extension "until further notice", including to a different family, series, region or term;
- **from 1 February 2027**, reservations bought after that date cannot be exchanged if savings plans cover the service. Reservations bought before it **keep one last exchange**;
- you can **trade in** reservations for a savings plan (a discount for a fixed spend per hour on compute), and that rule is not changing;
- refunds are limited by an allowance over a rolling 12 months.

So this bank has options, but it can use its last exchange only once. Use it wisely.

The market has also moved since the tests. Cobalt 200 VMs became generally available in November 2026, claiming up to 50% better performance than Cobalt 100, in 14 regions at launch. A test from early 2026 is already out of date.

**Worked example (illustrative):**

- Wave 1 moves the work from 2,000 of the 6,000 reserved vCPUs to Arm, at 75% of its old cost.
- With nothing to fill the gap, that part costs 100% + 75% = 175% of before. A 25% saving became 75% overspending.
- Fill 1,700 freed vCPUs with batch and test work that was paid at the normal rate (pay-as-you-go).
- Use of the reservation is then back to (4,000 + 1,700) ÷ 6,000 = 95%.

**2. Production architectural fix**

1. **Collect the evidence again.** Test **cost per transaction at the p99 target** on the current x86 generation, Cobalt 100, and Cobalt 200 where the region has it. Use the bank's real workloads, not the maker's numbers.
2. **Decide which workloads move first.** Score each one by (saving per vCPU × vCPUs) ÷ (effort × risk):
   - **First:** Linux, managed runtimes (.NET, Java), no parts that need x86, stateless, well tested.
   - **Later:** anything with libraries that only run on x86, Windows (AKS does not support Arm64 for Windows node pools). Also software licensed per processor core, or regulated systems during a change freeze.
3. **Keep the reservations full while you move.** Wave 1 leaves the old family and frees reserved vCPUs. Fill them with work that does not care which family it uses. Examples are batch jobs, development and test, and internal apps that are not critical. Track reservation use every week, with a target of 95% (illustrative).
4. **Use the last exchange late, and make it big.** When most movable workloads have moved, exchange the unused old-family reservation in one transaction:
   - into reservations for the new families, for the steady base level; or
   - trade it in for a compute savings plan, which follows workloads across families and regions.

   An exchange is a refund plus a new purchase. The term starts again, and the new commitment must be at least the remaining value. Confirm the terms with your Microsoft account team before 1 February 2027.
5. **Change the buying policy.** Put it in the FinOps standard:
   - reservations only for steady work that will not change family during the term;
   - savings plans for anything on a modernisation plan;
   - buy at different times each quarter (a commitment ladder), so some capacity comes up for renewal every quarter;
   - every three-year purchase needs a check of the hardware plans, signed by the cloud platform lead and a person acting for the CFO.
6. **Measure success:** cost per transaction (target 25% lower), use of reservations and savings plans, and the share of compute on current VM families.

**3. Key trade-offs**

| Commitment | Discount | Flexibility |
|---|---|---|
| Reservation | Biggest | One family and region. Exchange rights are shrinking. |
| Savings plan | Smaller | Any eligible compute, any region |
| Pay-as-you-go | None | Complete. Use it for workloads while they move. |

**Where this stops working:** most workloads may not be able to move (code that needs x86, licences, change freezes). Then filling the gap and the last exchange will not get back much. Keep the reservations to the end of the term, and spend the effort on making the remaining x86 workloads more efficient.

**Edge cases and exceptions:**

- **Scope blocks the gap filling.** A reservation limited to one subscription gives no discount to work in another. First change its scope to shared or management group (allowed after purchase).
- **Savings plans are applied second.** Reservations are applied first, and the savings plan covers what is left. So size any savings plan on the steady level after the migration, or both are under-used.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why you do not simply refund the reservations now.
>
> **Quick answer:** Refunds are limited by a yearly rolling allowance, and Learn notes that an early termination fee may apply in the future. An exchange, or a trade-in for a savings plan, keeps the value of the commitment working. For a bank that will keep using compute, it is usually better than a refund.

> 🔗 **Go deeper:** [Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) · [Q208. Rightsizing savings that tripled peak incidents](#perf-m04/h-q208-rightsizing-savings-that-tripled-peak-incidents)

### Q143. Moving feed ranking to Arm on evidence

> **Scenario.** A social app's feed-ranking service runs on 2,400 x86 vCPUs. The vendor claims that Cobalt 100 Arm VMs give up to 50% better price-performance than its earlier Arm VMs. The service is .NET, but one scoring step calls a native library with no Arm version. How do you run a fair comparison test? Which measure decides, such as cost per million ranked feeds at the p99 target? How do you run both processor types during the move?

> **The idea:** A supplier's speed claim is not a test of your workload. Compare the cost of the same useful work at the same speed target.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a social app could run its feed ranking on a newer, cheaper processor, and the brochure promises a big saving. But it compares with the maker's own older processor. And one part of the software will not run on the new processor at all.

**The everyday analogy:** a restaurant kitchen is comparing induction stoves with gas. The brochure says the new induction stove beats last year's induction stove, which says nothing about your gas. So you cook your own menu on both during a busy Friday. You keep one gas burner for the wok that does not work on induction.

Where the analogy breaks: nobody can taste a feed. So small changes in ranking need comparison checks and A/B tests (two versions for two groups of users).

#### Architectural answer

**1. Root cause / core challenge**

Read the claim carefully. "Up to 50% better price-performance" is compared with the **previous Arm generation**, not with your x86 servers. It is the maker's best case.

And it is already one generation old: Cobalt 200 became generally available in November 2026, claiming up to 50% better performance than Cobalt 100. So the only number that counts is your own.

Three things can make an Arm result unfair or wrong:

- **Hidden x86-only code.** .NET runs natively on Linux Arm64. But code that uses x86-only intrinsics (special processor instructions such as `Avx2` or `Sse42`) silently switches to a slow one-value-at-a-time method on Arm. This does not happen if it uses the cross-platform vector types (`Vector128<T>`, `Vector256<T>`), which process several values at once. A busy ranking loop can become several times slower.
- **The native library.** An x64 native library cannot load into an Arm64 process. That step must be converted (ported), replaced, or moved into another process.
- **Small number differences.** Different vector instructions and a different order of decimal calculations can change scores slightly. In ranking, tiny differences change the order of items. The feed is then measurably different, not only faster or slower.

**Worked example (illustrative):**

- Say the native step is 20% of CPU time. Then 480 of the 2,400 vCPUs stay on x86, and 1,920 move to Arm at 30% lower cost per feed.
- The service saves 0.8 × 30% = 24%, minus the extra call and a second set of servers to run.
- If the native step is 60%, the same gain is worth only 12%.

**2. Production architectural fix**

1. **Design the comparison test.**
   - The same software build (.NET 10, ReadyToRun compiled for each processor type, the same garbage collector and compiler settings).
   - Three pools in the same region and zone: the current x86 generation (the real competitor), Cobalt 100, and Cobalt 200 if available.
   - The same number of vCPUs per pod, and the same number of nodes.
   - Real traffic: replay or copy (shadow) production requests, with the same feature-store (model input data) and cache state.
2. **Find each pool's knee.** Raise the load in steps until p99 goes over the target (say 80 ms, illustrative). Record the **highest load it can keep up at the p99 target**, not at average delay.
3. **The number that decides.** Cost per million ranked feeds at the p99 target = (pool cost per hour ÷ feeds per hour at the knee) × 1,000,000. Add two safety checks:
   - **Same ranking:** compare with x86 on the same inputs. The overlap of the top 10 items and NDCG (a score for ranking quality) must be within an agreed limit;
   - **p99.9:** must not get worse by more than 10% (illustrative).
4. **Fix the native step, in this order of preference:**
   - get or build an Arm64 version from the source code;
   - replace it with managed (.NET) code, which is often possible for scoring maths;
   - move it into a small x86 service, called with **grouped** requests (one call per feed, not per item). That adds a call in the same zone of about a millisecond (illustrative), so measure it inside the test.
5. **Run both processor types.**
   - Build multi-arch images (one image name, with `linux/amd64` and `linux/arm64` versions).
   - AKS supports Arm64 node pools next to x86 pools in one cluster. Run two Deployments, one per processor type, fixed to it with `kubernetes.io/arch` node affinity (a rule for which nodes to use). Give each its own HPA, since they scale differently.
   - Move traffic in steps (5%, 25%, 50%, 100%). At each step watch p99, error rate and ranking match for each processor type.
6. **Guardrail.** Run CI (build pipeline) tests on both processor types. Add a nightly job that scores a fixed sample on both and fails if they drift apart.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One Deployment per processor type | Easy to go back, separate scaling | Two HPAs and dashboards during the move |
| x86 side service for the native step | Lets the move go ahead | An extra network call. Two sets of servers to run. |
| Include Cobalt 200 | Tests the best current option | Fewer regions. Capacity to be confirmed. |

**Where this stops working:** the native step may use most of the CPU time and run only on x86. Then most work stays on x86, and the Arm saving shrinks to the .NET part only. A newer x86 generation may then win on cost per million feeds, and the evidence should say so.

**Edge cases and exceptions:**

- **The wrong image on the wrong node.** An image built only for `amd64` fails on an Arm node with `exec format error`. Check in CI that every image lists both platforms.
- **Helper containers count too.** A log sender, security agent or mesh proxy with no arm64 version blocks the Arm pool just as the native library does. List every container on the node.

#### Follow-up question and quick answer

> **Follow-up:** Arm wins by 30% on cost, but the check shows that 0.3% of feeds are in a different order. Do you release it?
>
> **Quick answer:** Run an online A/B test on engagement. If the new order does not change session length or click rate beyond normal random variation, accept it and set it as the new normal. If it does, fix the maths path first (add numbers in a fixed order, use the same vector width) and test again.

> 🔗 **Go deeper:** [Q168. Shadow traffic proves ranking at three times](#perf-m04/h-q168-shadow-traffic-proves-ranking-at-three-times) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q144. Teams over-request CPU to protect p99

> **Scenario.** A social platform's 70 teams share AKS clusters, and costs are charged back by CPU requested. To protect p99, teams request three times the CPU they use. So the clusters run at 21% use and the platform keeps adding nodes. How do you change the charging method and limits so teams size for their real speed needs? How do you show a team that asking for less will not make its slowest requests slower?

> **The idea:** If teams pay for what they request and ask for too much, servers sit idle. Show the unused share and change what they pay for.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** seventy teams each ask for three times the computing power they really use, just in case. The platform must buy machines for what is booked, not for what is used. So four out of five paid-for processors do nothing. The business pays for that fear every month.

**The everyday analogy:** think of a hospital where every senior doctor books three times more beds than their patients ever fill. The bed manager sees full wards and opens a new wing, while two of every three booked beds are empty. The cure is a small group of shared extra beds, and a bill for beds that were booked and left empty.

Where the analogy breaks: an empty booked bed is lost to everyone. But CPU that is requested and unused can be borrowed by other pods on the node. The real waste is the extra nodes the bookings make you buy.

#### Architectural answer

**1. Root cause / core challenge**

The scheduler places pods by **requests**, not by use. With requests at three times use, the clusters look about 63% booked but are only 21% busy. Add the space kept for the system, DaemonSets (one helper pod on every node) and gaps from fitting pods together.

Then the cluster autoscaler sees full nodes and buys more.

Charging by request does not stop this, because each team is buying private insurance. When pods compete, a container's share of CPU follows its request (its CFS weight, Linux's CPU sharing rule). Seventy private spare amounts are the most expensive way to buy spare capacity, because the peaks of 70 teams do not happen at the same time.

One shared buffer, sized for the combined peak, needs only a fraction of the total.

Two things often hide behind "we need 3×":

- **CPU limits.** A limit close to the request slows (throttles) the container inside each 100 ms time slice. The slow tail suffers, and the team raises both numbers. That is throttling, not a lack of request.
- **The wrong level of detail.** One-minute averages hide 100 ms bursts, such as memory clean-up or cache refreshes. The need is real, but it is measured too coarsely.

**How to prove it:** for each namespace, plot request ÷ p95 use over 30 days. Also plot the throttled share (`container_cpu_cfs_throttled_periods_total` ÷ `container_cpu_cfs_periods_total`) and node CPU pressure at the feed peak. If p99 jumps follow throttling, not node pressure, bigger requests are not the cure.

**2. Production architectural fix**

1. **First make the unused part visible (one quarter of showback).** Turn on the AKS cost analysis add-on. It needs the Standard or Premium tier, is built on OpenCost and reports unused charges by namespace. Learn documents a limit of about 7,000 containers per cluster at the current memory limit. So very large shared clusters may need OpenCost data collected separately. Publish, for each team: requested cores, p95 used cores and the cost of the unused gap.
2. **Change the price, not only the measurement.** Charge `max(request, p95 use)` at the base price. Add a share of the cluster's unused cost in proportion to each team's slack (request minus p95 use). A team that sizes to its need stops paying for everyone else's extra.
3. **Offer spare capacity as a platform product.** The platform keeps a shared buffer of low-priority placeholder pods. They are pushed out as soon as real pods need room. Size the buffer from the combined peak (illustrative: 15–20% of the capacity pods can use). Teams pay a small fixed insurance price instead of 200% extra requests. The delay promise moves from 70 teams' settings files (YAML) to one platform feature.
4. **Guardrails.**
   - Azure Policy for AKS (built-in or your own Gatekeeper rules): requests are compulsory. On the delay-sensitive level, CPU limits are not allowed, or are set well above the request, so nobody suffers throttling.
   - VPA in recommendation mode (`updateMode: "Off"`) on every workload. A weekly report flags any request more than 2× the VPA target for 14 days.
   - In-place pod resize (changing size without restart) has been stable since Kubernetes 1.35, so right-sizing no longer means restarts. Check the current AKS docs on VPA's in-place mode before you automate it.
5. **Governance.** The platform FinOps forum owns the price list, and the CTO approves it. Delay-critical levels move to chargeback last.

**Showing a team that its slow tail is safe.** Run a canary inside the same Deployment:

- 10% of replicas at the VPA target, and 90% at today's request, behind the same Service.
- Compare server-side p99 and throttled periods over a week that includes a real peak.
- Then replay that peak at 1.5× (illustrative).
- If the canary's p99 is within the team's normal SLO variation, widen to 50% and then 100%, with automatic rollback on SLO burn rate.

**Success measures:** use rises from 21% towards 45–55% (illustrative), fewer nodes per 1,000 feed requests a second, and SLO results unchanged.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Charge `max(request, p95)` plus a share of slack | Extra requests become visible money | A bill that is harder to explain. Disputes in the first month. |
| Shared platform spare capacity | One buffer instead of 70 | The platform owns the delay promise. Pushing out placeholders must be fast. |
| No CPU limits on the delay-sensitive level | No throttling | A runaway pod can take unused CPU, so you need quotas and alerts |

**Where this stops working:** some services have real bursts shorter than a second and run on busy nodes. Give them their own node pool, with Guaranteed QoS (the highest service class for pods) and the static CPU manager (fixed cores). Price it that way, and do not force them into the shared pool.

**Edge cases and exceptions:**

- **HPA targets are a percentage of the request.** Cut a request from 3 cores to 1, and the same use now reads as three times the utilisation. So the HorizontalPodAutoscaler triples the replicas. Change the HPA target in the same change as the request.
- **Removing CPU limits changes what the runtime sees.** .NET and current JVMs size thread pools and garbage collection from the CPU limit. With no limit, they see all cores on a 32-core node and make themselves too big. Set the count clearly (`DOTNET_PROCESSOR_COUNT`, `-XX:ActiveProcessorCount`).

#### Follow-up question and quick answer

> **Follow-up:** A team cut its requests to the VPA target and its p99 rose 30%. Do you let it go back to 3×?
>
> **Quick answer:** Not until you know why. If the team cut its CPU limit along with the request, the cause is throttling, and removing the limit fixes it. If node CPU pressure rose, the scheduler placed the pods next to heavy neighbours. Topology spread and the shared buffer fix that for everyone, while 3× extra requests fix it for one team at everyone else's cost.

> 🔗 **Go deeper:** [VPA: right-sizing the requests](#k8s-autoscaling/h-vpa-right-sizing-the-requests) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) · [Q193. CPU limit throttling at 35 percent use](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use)

### Q145. Right-sizing on average CPU doubles p99.9

> **Scenario.** A cloud cost tool advised making 300 VMs behind a shop's checkout smaller, because average CPU was 12%. After the change, average delay hardly moved. But p99.9 doubled during promotions, and the network team saw dropped packets on the smaller sizes. What did the averages hide? Which limits of each VM size matter besides CPU? What evidence should a resize need before it touches a speed-critical layer?

> **The idea:** A low average can hide short, very busy periods. A server size also limits network and disk, not only CPU.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a cost tool looked at a month of server activity, saw machines mostly doing nothing, and replaced them with smaller ones. During a sale, the busiest moments, when customers actually buy, became twice as slow. The smaller machines also started losing network traffic.

**The everyday analogy:** a road authority counts cars at a toll station for a month, sees the booths 12% busy, and closes half of them. On the festival weekend the queue stretches back for kilometres. The side road that was made narrower at the same time turns out to be a second limit.

Where the analogy breaks: a car in a toll queue gets through in the end. A dropped packet is simply gone, and the sender waits for a time-out before it even tries again.

#### Architectural answer

**1. Root cause / core challenge**

An average answers "how much did we pay for unused time?", not "how close were we to the limit?". It hid three things.

- **Time.** 12% over a month includes every night. Right-sizing tools look at a past period. Azure Advisor's default is 7 days, with data grouped into 30-minute blocks. A sale outside that period does not exist for the tool, and a 5-minute surge inside a 30-minute block is watered down.
- **Waiting does not grow in a straight line.** Say the sale peak ran at 45% on the old size (illustrative). Halve the vCPUs and the same work runs at 90%. Queueing delay grows with ρ ÷ (1 − ρ), where ρ is how busy the server is. That is 0.82 at 45% and 9 at 90%, so about 11 times more waiting. The average hardly moves, because most requests arrive outside the peak. p99.9 is inside the peak.
- **CPU is only one of several limits.** Every VM size also has its own expected network bandwidth (measured on data sent out, across all network cards). It also has limits on uncached disk IOPS (operations per second) and MB/s. And it has a maximum number of network cards and a memory size.
  - Learn also gives recommended connection limits by vCPU count: 500,000 for 8–15 vCPUs but 100,000 for 2–7. Above them "connections may be dropped".
  - A checkout VM keeps pools of open connections to payment, fraud, Redis and SQL, as well as incoming connections from the load balancer. A sale multiplies both.
  - Dropped packets mean TCP resends. Linux's default minimum resend time-out of 200 ms goes straight into p99.9.

**How to prove it:** look minute by minute at the last sale. Compare the VM metrics Inbound Flows and Outbound Flows (open connections), and the rate of new ones, with the guidance for that size.

Compare outgoing network traffic with the expected bandwidth. Look at CPU per core, not the VM average. Check TCP resend counters inside the guest operating system (`nstat`).

If drops start when flows pass the guidance, that is the clear proof.

**2. Production architectural fix**

1. **Reduce the harm before the next sale.** Move the checkout scale set back to the old size. Or add instances so each VM carries the same share as before.
2. **Choose the size again from peak evidence.** Use the last three sales. For each instance, calculate the p95 and p99 of 1-minute CPU, outgoing Mbps, flows, disk IOPS and MB/s, and memory. Each must be under a target on the suggested size. Advisor has its own target for user-facing workloads on the recommended size. It is P95 CPU and outgoing network at 40% or lower, and P99 memory at 60% or lower. Add flows at no more than 70% of the guidance (illustrative).
3. **Think about the shape, not only the size.** More, smaller VMs multiply the total allowance for flows and bandwidth, but add connections to the systems behind. A newer family may give the same vCPUs with more bandwidth. Choose with numbers.
4. **Prove it under load.** Replay sale traffic at 1.2× on the suggested size. Then run 10% of the scale set on it through a real sale (a canary), with alerts on p99.9, flows and resends.
5. **Guardrail.** Tag delay-critical layers so automatic right-sizing skips them. Allow size changes on those scale sets only through the change pipeline. Advisor itself warns that its resize logic ignores "metrics other than CPU, Memory and Network", such as disk and flows.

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

**The evidence a right-sizing change must have before it touches a delay-critical layer:**

- percentiles from the peak period, not averages, for CPU per core, outgoing traffic, flows, disk and memory;
- spare room against every limit of the suggested size, not only vCPUs;
- a load test at the replayed peak showing p99 and p99.9 within the SLO;
- a canary result through at least one real peak;
- a named owner, a way to go back, and the saving after subtracting any reservation that is left unused.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Size to peak percentiles | Slow tail protected | Smaller savings than the tool promised |
| Keep small sizes, scale up before sales | Most savings kept outside peaks | Needs a well-kept calendar. A surprise surge still hurts. |
| Evidence pack for critical layers | The incident does not happen again | A slower FinOps cycle for about 10% of the servers |

**Where this stops working:** traffic may have no predictable peaks (viral rushes, bot attacks). Then sizing from past peak percentiles always looks backwards. Protection must come from fast scale-out and admission control, not from the size of each VM.

**Edge cases and exceptions:**

- **Burstable sizes hide a sharp edge.** A burstable size saves up CPU credits when quiet and spends them when busy. A 12% average can be under its base level, while a two-day sale uses up the credits. Then the VM is held at base level in the middle of the peak. Check the credit balance through the last sale, or keep burstable sizes off delay-critical layers.
- **One busy core, a calm average.** Fewer vCPUs usually means fewer network receive queues to share out network interrupts. One core can be at 100% handling packets while the average shows 40%. Check CPU per core and softirq (network processing) time.

#### Follow-up question and quick answer

> **Follow-up:** Finance points out that the smaller size saved 40% of that layer's compute cost. Can you keep the saving?
>
> **Quick answer:** Most of it. Keep the small size outside peaks. Add instances before sales, from the sale calendar, so the load per instance at peak matches the old size, with flows checked against the guidance. Reactive autoscaling alone will not do it, because new VMs arrive minutes after the surge has already caused the drops.

> 🔗 **Go deeper:** [Q208. Rightsizing savings that tripled peak incidents](#perf-m04/h-q208-rightsizing-savings-that-tripled-peak-incidents) · [Q128. Forty percent CPU target across a banking group](#perf-m03/h-q128-forty-percent-cpu-target-across-a-banking-group) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q146. Paying for guaranteed capacity for a four-day peak

> **Scenario.** A shop needs 6,000 extra vCPUs in one region for a four-day peak. Last year its scale-outs failed for 40 minutes because Azure had no capacity to give. On-demand capacity reservations would guarantee it, but you pay whether or not the VMs run. How do you decide how much to reserve, for how long and in which zones? How do you compare the price of certainty with the sales at risk?

> **The idea:** Permission to create servers doesn't mean the hardware is free when you need it. A reservation buys certainty, and you pay for it.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** last year the cloud had no free machines for 40 minutes at the retailer's busiest moment. You can pay to have hardware held for you, but you pay whether you use it or not. The question is what that certainty is worth, compared with the sales a shortage would lose.

**The everyday analogy:** a company at a four-day trade fair books a block of hotel rooms. The hotel holds 50 rooms and charges for the block. Staff who sleep in a block room do not pay twice, so the only real extra cost is the empty rooms. Booking three days early costs three nights of empty rooms.

Where the analogy breaks: a hotel may release unclaimed rooms after a certain date. A capacity reservation stays until you delete it.

#### Architectural answer

**1. Root cause / core challenge**

Quota and capacity are separate checks. Quota is permission to create resources. Capacity is whether the region or zone has the hardware at that moment. Last year's 40 minutes were a capacity failure. Reserved Instances would not have helped: they are only a discount on the bill, with no capacity guarantee.

An on-demand capacity reservation is the only product here that keeps hardware aside. The way it is billed decides everything:

- A reservation is charged at the same price as the VM size, whether it is used or not.
- **A VM that runs on it is paid once, not twice.**
- Reserved Instance and savings plan discounts apply to used and unused reservations.

So the real price of certainty is not "6,000 vCPUs for N days". It is only the **reserved but unused vCPU-hours**.

Two more facts shape the plan:

- **Creating the reservation can itself fail** if the capacity is not there. That moves the risk from the peak morning to a day you choose.
- **Each reservation is for one VM size in one region, and optionally one zone.** Some things cannot use it: Spot VMs, availability sets, proximity placement groups, Ultra Disk and single-placement-group scale sets.

**Worked example** (illustrative running hours):

- Over the four peak days, 6,000 reserved vCPUs are 6,000 × 96 hours = 576,000 reserved vCPU-hours.
- Say the VMs on the reservation run 18 hours a day, and are removed for the 6 quietest hours.
- They then use 432,000 of those hours.
- The extra cost is only the 144,000 unused hours. That is a quarter of the block, because a running VM is paid once.

**2. Production architectural fix**

1. **Split the 6,000 vCPUs by how they behave.** Some capacity would run all the time from day one to day four. Starting it early yourself costs the same as an unused reservation, and once you have it, it stays yours until you release it. A reservation is worth it for capacity you **remove at night and need back the next morning**. It is also worth it for the first-hour rush that autoscaling must get in minutes. Reserve those layers. Start the steady base early.
2. **Choose the lead time by what you can do if it fails, not by what feels safe.** Create reservations early enough to react if creation fails. For example, create them 3 days ahead (illustrative). Then you can try another size, zone or the second region. Every extra day is pure extra cost.
3. **Use several sizes.** Two or three supported sizes from different families, each with its own reservation per zone. Then one rare size cannot break the plan.
4. **Choose the zone setup clearly.**
   - 2,000 vCPUs per zone: no protection against a zone failure. If a zone fails during the peak, you lose a third and must turn off some features.
   - 3,000 per zone (9,000 in total): you survive losing a zone at full capacity, for 50% more extra cost.
   - Middle way: 2,000 per zone, plus tested turning off of less important features. For most retailers this is the sensible choice, unless these four days bring a large part of the year's revenue.
5. **Run it, then measure it.** During the peak, compare each reservation's `virtualMachinesAllocated` with `capacity`. VMs above the reserved number are not covered by the SLA, and depend on quota and capacity. Delete the reservations on the day the peak ends (after removing the VMs' link to them). Report how much was used in the review after the peak.

**Illustrative extra cost:**

- 3 days' lead × 6,000 = 18,000 unused vCPU-days.
- Over the four peak days, the reserved layer is 75% used on average, so 4 × 1,500 = 6,000 unused.
- The extra cost is 24,000 vCPU-days at the size's price, minus any discount from reservations or savings plans.

**Comparing cost with risk.** Show the CFO three numbers, using finance's own figures:

| Number | How it is calculated |
|---|---|
| Revenue at risk | Peak revenue per minute × minutes of shortage (last year: 40) × share of traffic not served |
| Extra cost | Unused reserved vCPU-hours × price, after commitment discounts |
| Break-even probability (chance) | Extra cost ÷ revenue at risk |

If the chance of it happening again is higher than the break-even chance, buy it. Also show the extra cost as a percentage of peak-week revenue. Boards think about insurance that way.

**Company-wide step.** Make this a platform service: a **peak capacity booking** standard, with a calendar of lead times and tested sizes. Business units pay for reserved hours they do not use. The owner of the online shop's profit and loss decides the zone setup with the CFO.

Success means zero allocation failures, and use of reservations above an agreed minimum.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Reserve only the layer removed at night | Small extra cost | The base depends on starting early working |
| 9,000 vCPUs that survive a zone loss | Full capacity even if a zone fails | 50% more extra cost for an unlikely event |
| Second region for extra load | Less dependence on one region | Work on data location, failover and delay |

**Where this stops working:** the peak may need a size that reservations do not support. Or the region may simply not have the hardware, even weeks ahead. Then no reservation helps. The answer is a peak design across several regions, or less computing per order.

**Edge cases and exceptions:**

- **The scale set's size must match the reservation.** Autoscaling may choose size A while the reservation holds size B. Then you pay for both and the guarantee does nothing. Three reserved sizes need their own scale set, or size profile, each.
- **Hardware is not readiness.** The reservation guarantees the physical servers. It does not guarantee boot time, extensions, image downloads or a warm cache. If the first-hour rush needs instances in two minutes, warm up some the night before.

#### Follow-up question and quick answer

> **Follow-up:** Why not simply start all 6,000 vCPUs of VMs a week early and leave them running?
>
> **Quick answer:** It gives the same guarantee at the same compute price as a reservation held that long, plus disks and patching work. The reservation is cheaper only because you can remove VMs during the four days and still get the capacity back. It is also because you need only days of lead time, not a week.

> 🔗 **Go deeper:** [Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) · [Q161. Peak compute that regions could not supply](#perf-m04/h-q161-peak-compute-that-regions-could-not-supply) · [Q125. Sixty teams exceed the regional vCPU quota](#perf-m03/h-q125-sixty-teams-exceed-the-regional-vcpu-quota)

### Q147. Is 29 ms of fraud latency worth triple cost

> **Scenario.** A card company can cut its fraud model's p99 from 38 ms to 9 ms by moving it from CPU to GPU. This costs 3.2 times as much compute. The whole authorisation budget is 100 ms. The fraud team says the saved time could pay for a richer model that catches more fraud. How do you work out what those 29 ms are worth? What would make you choose the cheaper, slower option?

> **The idea:** Faster is only worth money when it changes a result, such as fewer time-outs or more fraud caught. Put a value on that result.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a faster and more expensive setup could make the fraud check answer in a quarter of the time. Customers will not notice the difference at the till. So the saving matters only if it changes something: fewer checks that time out, or room for a smarter model that stops more fraud.

**The everyday analogy:** paying three times more for two-hour courier delivery. It is worth it for a spare part that has stopped a factory line. It is a waste for a novel you will read on Sunday. And if the parcel waits an hour in the warehouse before the van arrives, a faster van saves little. So check where the time really goes.

Where the analogy breaks: the faster van carries the same parcel. Here, the saved milliseconds can buy a smarter model, so speed can also change what arrives.

#### Architectural answer

**1. Root cause / core challenge**

Milliseconds have no value by themselves in card authorisation. A customer cannot tell 70 ms from 100 ms. The 29 ms are worth exactly what they change in **results**, and they can change results in only three ways:

1. **Time-outs today.** The fraud call may have a fixed share of the 100 ms (say 45 ms, illustrative). With a p99 of 38 ms, the p99.9 may already be longer than that. Every time-out falls back to simple backup rules (stand-in rules). These catch less fraud and decline more good customers.
2. **A better model.** The freed time is worth something only if it is used by a model that catches more fraud while declining the same share of payments.
3. **More room for everything else.** Other steps (HSM, the hardware security module; the ledger; the network) get time back, which reduces time-outs elsewhere.

Before all of this, check where the 38 ms really goes. In many fraud services, half the time is fetching input data (features), not running the model. If running the model is 15 ms of the 38, a GPU can save at most 15 ms, and the 9 ms figure is for something different.

**How to prove it:** split trace spans into data fetch, model run and data conversion (serialisation). Get today's fraud-call time-out rate and stand-in decision rate. Measure the 9 ms GPU figure at peak concurrency, not on an idle server.

**2. Production architectural fix**

1. **Put a price on the results per million authorisations.** Use one unit for everything:

   Value = (extra fraud caught by the better model) + (false declines avoided) + (losses from stand-in rules avoided) − (extra compute)

   Extra compute is 2.2 × today's model cost per million authorisations (3.2× minus the 1× you already pay), plus the GPU resilience cost below. FinOps gives the unit cost. The fraud team gives the loss rates. The business gives the value of a false decline.
2. **Compare the current and new model offline (champion and challenger).** Score 90 days of transactions with known results using both models. Compare the share of fraud caught (recall) at a **fixed** decline rate, for example 0.2% (illustrative). A model that catches more fraud only by declining more customers is not better. Turn the gain into basis points (hundredths of a percent) of card value per million authorisations.
3. **Measure the GPU path honestly.** Load-test the better model on GPU at peak authorisations per second. GPU serving groups requests into batches, and the wait to fill a batch is queueing time. So read p99 and p99.9 under load. Include model load time at scale-out.
4. **Add the resilience cost.** GPU servers are few and large. To survive losing one zone, you need about 1.5× the peak across three zones. So the real multiple is above 3.2×. Check GPU capacity in the region before you depend on it.
5. **Try the cheap path at the same time.** INT8 quantisation (smaller numbers in the model), a better runtime and features calculated in advance often help a lot. They can take a CPU model from 38 ms to about 20 ms for little cost. That may free enough time for a somewhat better model.
6. **Decide, and keep measuring.** Release to 5% of traffic, compare fraud losses and decline rates, then widen. Every month, report cost per million authorisations and fraud basis points side by side.

**When the cheaper, slower option wins:**

- the offline gain per million authorisations is smaller than the extra compute and resilience cost;
- running the model is not the largest part of the time, so the GPU removes less than claimed;
- there is too little traffic, or it is too uneven, to keep GPUs busy, so cost per model run rises;
- today's p99.9 already fits easily in the fraud time share, so there are no time-outs to remove.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| GPU plus better model | Most fraud caught, fewer time-outs | 3.2× compute before resilience. Risk of no GPU capacity. |
| Tuned CPU model | Cheap, simple to scale | Smaller speed gain. Better models may not fit. |
| Two-stage (cascade) | Better model only on risky traffic | Two models to manage and explain |

**Where this stops working:** the better model's value may come from input data that takes longer to fetch than to score. Then a faster model run gains nothing. The fix moves to the feature store (where model inputs are kept) and calculating in advance.

**Edge cases and exceptions:**

- **Results arrive late.** Chargebacks (disputed payments) arrive weeks after the transaction. So the newest part of your 90 days is missing some fraud labels, and this makes whichever model declines less look better. Score only transactions old enough for all their results to have arrived.
- **The fallback must fit the time share.** Suppose the GPU pool fails and the large model falls back to CPU. It then takes 70 ms and breaks the budget. So keep today's fast CPU model as the fallback, not the large model on slower hardware.

#### Follow-up question and quick answer

> **Follow-up:** The better model takes 70 ms on CPU. Is the GPU now compulsory?
>
> **Quick answer:** Not necessarily. Use two stages: the fast model scores every authorisation, and only the riskiest 5–10% (illustrative) go to the better model, within a budget that allows it. Average compute stays low, and only the transactions most likely to be fraud pay the extra time.

> 🔗 **Go deeper:** [Q58. Fraud model overruns a 40 ms authorisation slice](#perf-m02/h-q58-fraud-model-overruns-a-40-ms-authorisation-slice) · [Q180. Losing one fraud-scoring replica breaks the budget](#perf-m04/h-q180-losing-one-fraud-scoring-replica-breaks-the-budget) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q148. Old clips go viral from the archive tier

> **Scenario.** A video platform stores 60 PB of clips, and 80% are never watched again after 30 days. Moving them to the archive tier would cut storage cost a lot. But old clips often become popular again. Bringing back an archived file can take hours, while the cool tier answers in milliseconds. How do you set storage tiers by how files are used, decide what may be archived, and protect playback when a five-year-old clip suddenly becomes popular?

> **The idea:** Cheap archive storage can't be read at once. Keep what playback needs first in a tier that answers quickly.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** most old videos are never watched again, so the cheapest, slowest storage saves a lot of money. But any old clip can go viral. Getting it back can take hours, while viewers look at a loading circle.

**The everyday analogy:** a city library keeps popular books on open shelves. It sends first editions to a storage building a van ride away. A film then makes a forgotten 1950s novel famous. The library that kept a paperback on the open shelf lends it at once, and brings the first edition later.

Where the analogy breaks: a library copy serves one reader at a time, but the online video copy serves millions at once. So the real limit is the storage building's van: it can carry only a fixed amount per hour for each account.

#### Architectural answer

**1. Root cause / core challenge**

The archive tier is **offline**. An archived blob cannot be read until it is rehydrated to the hot, cool or cold tier. Learn says standard priority can take up to 15 hours.

High priority may take under one hour for objects under 10 GB, with no guarantee. The hidden limit is that high-priority retrieval is limited to **10 GiB per storage account per hour**, shared by every blob in that account.

One trending clip fits. A news event that brings back 500 old clips at once does not.

Archive also has rules that matter for viral clips:

- a minimum of 180 days, with an early-deletion charge if a blob leaves sooner;
- only LRS, GRS and RA-GRS accounts (types of copying), not ZRS or GZRS;
- lifecycle policies (automatic moving rules) can archive but **cannot rehydrate**. A rehydration by changing the tier keeps the old last-modified time, so a policy can push the blob straight back to archive.

So the question is not "archive or not". It is **which bytes** may go offline, when 80% are cold but no single clip is safe.

**Worked example:**

- A news event brings back 500 old clips at once.
- If each archived master (original high-quality file) is 4 GiB (illustrative), that is 2,000 GiB to bring back.
- At the high-priority limit of 10 GiB per account per hour, one account needs 200 hours, more than eight days.
- Even 20 accounts need 10 hours.
- So the online 720p version must carry the trend.

**2. Production architectural fix**

1. **Split each clip by the bytes playback needs first.** Keep online, for ever, the poster image, the first few segments and a medium-quality version (for example 720p). Archive only the high-quality versions and the master. Illustrative: if the online set is 15% of a clip's bytes, then look at the 48 PB of cold clips. About 7 PB stays online and about 41 PB goes to archive.
2. **Use smart tier for everything online.** Smart tier is generally available. It:
   - moves objects from hot to cool after 30 days without access, and to cold after 90;
   - moves them back to hot at the next read;
   - charges no early-deletion, tier-change or retrieval fees, but has a monitoring fee per object over 128 KiB.

   It needs a ZRS, GZRS or RA-GZRS account and does not include archive. So the design uses two accounts: a zone-redundant smart-tier account for online versions, and a GRS (copied to a second region) archive account for masters. Copying from an archived blob to another account in the same region is supported.
3. **Decide what may be archived by rule, as a platform standard:**
   - older than 180 days, and not read for 180 days (using last access tracking);
   - only the high-quality versions and the master, which are large objects (Learn advises archiving larger blobs, because they rehydrate faster);
   - never: clips from accounts with more followers than a set number, clips shared or embedded recently, and anything under legal hold.
4. **Protect playback when a clip trends.**
   - Playback starts at once from the online version, through Azure Front Door, so the first frame is not affected. Only the best quality available is lower.
   - A trend detector (speed of sharing, loads on other websites, search jumps) starts a high-priority **copy** rehydration into the online account. Copying avoids the early-deletion charge and the problem of being archived again.
   - The `Microsoft.Storage.BlobTierChanged` event brings back all qualities.
   - Spread archived masters across several storage accounts, so the limit of 10 GiB per hour multiplies. Agree the account design with Microsoft support first.
5. **Measure.** Storage cost per 1,000 views, first-frame time for clips that come back, and "time to full quality" against an agreed target (for example 2 hours, illustrative).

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

**Company-wide step.** The storage platform team owns the tiering standard and the split between versions. The content product lead owns the list of exceptions and the time-to-full-quality target. The FinOps forum checks storage cost per 1,000 views every quarter.

Roll out in groups: one year of clips first, measure how many come back and what it costs, then extend.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Archive masters only | Most of the saving, no stopped playback | About 15% of cold data stays online (illustrative) |
| Smart tier for online versions | No tier rules to tune. No retrieval fees. | Monitoring fee per object. Needs zone-redundant accounts. |
| Many archive accounts | More high-priority rehydration per hour | More accounts to manage and secure |

**Where this stops working:** the recommendation system may bring back old, less popular clips all the time, not only in bursts. Then archived masters are rehydrated again and again, with early-deletion charges. In that case keep everything in smart tier and accept a smaller saving.

**Edge cases and exceptions:**

- **A clip trends while a standard-priority copy is already running.** Do not start a second copy. Learn lets you raise a waiting standard rehydration to high priority (never lower it). The raised one still uses the account's hourly limit.
- **A new video format affects everything.** Converting every clip from masters for a new device format would rehydrate all 41 PB. Convert from the online version where quality allows. Or work through groups at standard priority over months.

#### Follow-up question and quick answer

> **Follow-up:** Why not archive everything older than 30 days and depend on high-priority rehydration?
>
> **Quick answer:** Because of archive's 180-day minimum, any blob that comes back sooner pays an early-deletion charge. High priority is limited to 10 GiB per account per hour, with no guaranteed time. One viral wave would leave users looking at a loading circle for hours. Archive only data that playback can do without.

> 🔗 **Go deeper:** [Q105. Long-tail video misses drag APAC first frame](#perf-m03/h-q105-long-tail-video-misses-drag-apac-first-frame) · [Q52. Writing every clip to seven regions](#perf-m01/h-q52-writing-every-clip-to-seven-regions)

> **Mini-challenge:** A social network's notification store on Azure Cosmos DB runs manual throughput at 200,000 RU/s. It uses about 60,000 RU/s for 20 hours a day, and 200,000 for the 4 evening hours. A FinOps review suggests autoscale with a maximum of 100,000 RU/s, "because average use is only about 83,000". Check their average, compare the daily cost in RU/s-hours, and find the mistake.

<details><summary>Answer</summary>

The average is right: (20 × 60,000 + 4 × 200,000) ÷ 24 = 2,000,000 ÷ 24 ≈ 83,000 RU/s.

- Manual bills 200,000 × 24 = **4.8 million** RU/s-hours.
- Autoscale bills each hour at 1.5 times the highest RU/s reached, with a minimum of 10% of the maximum ([Q141](#perf-m03/h-q141-ledger-pays-all-day-for-a-nine-minute-peak)).

The mistake is setting the size from the average, which is the [Q145](#perf-m03/h-q145-right-sizing-on-average-cpu-doubles-p99-9) mistake. The evening needs 200,000. So a maximum of 100,000 gives 429 errors every night. If 200,000 is the per-second p99.9 peak, set the maximum at that plus 20%: **240,000**.

- Daily cost: 20 × 60,000 × 1.5 + 4 × 200,000 × 1.5 = 1.8M + 1.2M = **3.0 million**.
- That is 37.5% lower than manual.

The generous maximum costs nothing in quiet hours, because its 10% minimum (24,000) is below the 60,000 really used. First check that no partition needs more than 10,000 RU/s.

</details>

## Legacy-to-cloud modernisation bottlenecks (Q149–Q156)

### Q149. Rehosted COBOL batch overruns the night

> **Scenario.** A bank moved its COBOL core-banking batch from the mainframe to Azure VMs with an emulation layer (software that copies the mainframe). The nightly run took 5.5 hours on the mainframe. It now takes 9, so it does not finish before branches and online banking open. Most of the extra time is in reading and writing files in order and saving checkpoints. Where does the time go, what would you change first, and when must the programme redesign the batch instead of tuning it?

> **The idea:** Old batch programs expect very fast storage writes. In the cloud, each slow write adds up over a whole night.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank's nightly calculations moved from its old mainframe to cloud servers. They now take 3.5 hours longer than the time available. Branches and online banking then open with yesterday's balances. Almost all the extra time is the program waiting for its own files to be read and saved.

**The everyday analogy:** think of a post sorting office in the Diwali rush. A clerk stamps letters one at a time, and walks to the safe after every 100 to record progress. In the old building the safe was next to the desk. In the new one it is across the car park. Same clerk, same letters, but almost double the shift, because the walking, not the stamping, sets the speed. The fixes are bigger bundles, fewer trips to the safe and a second counter.

Where the analogy breaks: a clerk would notice the long walk and change on the first day. The COBOL program keeps its habits until someone changes its block size and checkpoint interval.

#### Architectural answer

**1. Root cause / core challenge**

The batch was written for a storage system that no longer exists:

- On the mainframe, files are read in large blocks, well ahead of need, over many channels.
- Checkpoint writes go to a battery-protected cache in the storage controller in a fraction of a millisecond.
- After rehosting, the emulation layer turns the same file actions into many small **synchronous** I/Os (the program waits for each one). These go to managed disks reached over the network, often through one file system per VM.

The time of a step that runs one thing at a time is simply **number of I/Os × delay per I/O**, and the maths is harsh (illustrative):

- A posting job saves a checkpoint every 100 records, across 2 billion records.
- That is 20 million synchronous writes.
- At 0.2 ms each, that is about 1.1 hours.
- At 1.2 ms, it is about 6.7 hours.

Nothing in the code changed. Only the delay changed.

Three things make it worse:

- **The wrong disk tier.** Premium SSD is designed for delays of a few milliseconds. Premium SSD v2 and Ultra Disk are designed for delays under a millisecond, and neither supports host caching.
- **Limits per VM.** Every VM size has its own maximum uncached IOPS and MB/s. Combining (striping) more disks does not help when the VM is the limit.
- **Lost parallel work.** The mainframe scheduler ran chains of jobs side by side. The new scheduler often runs them one after another.

**How to prove it:** take the critical path from the batch scheduler (which steps decide the finish time). For those steps, split CPU time from time waiting for I/O. Read disk delay and queue length. Compare the VM's percentage of used IOPS with the limits of its size (check the current metric names).

**2. Production architectural fix**

Tune only the critical path. Nothing else changes the finish time.

1. **Move temporary files that can be rebuilt to local NVMe.** Some files are work files from sorting, or temporary data that the job can create again at restart. They belong on the VM's local temporary disk. That avoids the network trip completely. Never put data there that you cannot rebuild.
2. **Put lasting data on storage with sub-millisecond delay** (Premium SSD v2 or Ultra Disk). Provision IOPS and throughput for the busiest step, on a VM size whose uncached limits are higher than those.
3. **Raise the block size and buffering** in the emulation layer's file handler, so one I/O moves hundreds of records. This differs by vendor, so check the emulator's own documentation.
4. **Make the checkpoint interval longer** where restart time allows. Going from every 100 records to every 10,000 cuts checkpoint writes 100 times. The price is processing up to 10,000 records again after a failure.
5. **Bring back parallel work.** Split posting by account range into separate streams, and run independent job chains at the same time. Keep every part of a stream in one availability zone. Then each I/O and call avoids the hop between zones, which Learn aims to keep under about 2 ms round trip.
6. **Guardrail.** A **batch window budget** (the time allowed): the critical path must finish with 25% spare (illustrative) at next year's volume. Alert if any step grows more than 10% week on week.

**When to stop tuning and redesign.** Model the critical path as, for each step, (number of I/Os × best possible delay) + CPU. Redesign if any of these is true:

- even the best tuned model uses more than about 80% of the time allowed;
- volume growth will use up the remaining spare within the programme's planning period;
- the business is shortening or removing the night window: real-time payments and 24/7 digital banking need correct balances during the night, not after it.

Redesign means leaving sequential files processed one record at a time. Use set-based processing (many rows at once), partitioned parallel jobs, or posting continuously during the day.

**Company-wide step.** The modernisation board treats the batch time as a non-functional requirement (a quality rule) with a checkpoint. No migration wave is approved unless the tuned model shows spare time. The head of operations owns the night window. Success is the finish time with spare at the expected volume, not "migrated".

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Local NVMe for temporary files | Much less delay, no extra spend | Lost if the VM fails. Restart must rebuild them. |
| Longer checkpoint interval | Far fewer synchronous writes | More work to redo after a failure |
| Partitioned streams | Total running time divided | Job dependencies and restart logic must be tested again |
| Redesign | Removes the time-window problem | Months of work and regression testing |

**Where this stops working:** a step on the critical path may run one thing at a time, with a number of I/Os fixed by the data. Then even sub-millisecond storage leaves count × delay longer than the window. Tuning has nothing left to gain, and only a different way of processing will fit.

**Edge cases and exceptions:**

- **Restart must not post twice.** A longer checkpoint interval is safe only if restart really goes back to the last checkpoint correctly. If a step adds interest or fees again for records already done, a failure charges customers twice. Before you change the interval, stop a step in the middle in a test.
- **Partitions by account range can be uneven.** One range with large company or payroll accounts can hold most transactions, and the slowest stream sets the finish time. Split by measured volume, not by account numbers.

#### Follow-up question and quick answer

> **Follow-up:** The vendor suggests a bigger VM. Will that fix it?
>
> **Quick answer:** Only if the VM's limit on uncached IOPS or throughput is the bottleneck, and the used-percentage metrics will show that. If the time is the delay of each I/O in a one-at-a-time step, a bigger VM does the same number of round trips at the same delay. So it finishes at the same time.

> 🔗 **Go deeper:** [Q61. Overnight post-trade batch meets a T+1 cutoff](#perf-m02/h-q61-overnight-post-trade-batch-meets-a-t-1-cutoff) · [Q556. DTU Premium to vCore sizing for IO-bound batches](#sa-m12/h-q556-dtu-premium-to-vcore-sizing-for-io-bound-batches)

### Q150. Strangler facade adds 140 ms for 18 months

> **Scenario.** A lender is slowly replacing an old loan-servicing system. A new front layer on Azure sends moved products to new services and passes the rest to the old system. For checking, it also calls the old system on every moved request. p99 has risen by 140 ms and will stay so for the 18 months of the move. How do you cut the front layer's extra time without losing the safety check?

> **The idea:** If the new system waits for the old one only to compare answers, users pay for both. Reply first and compare later.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** during a migration, every answer from the lender's new system is checked against the old one before the customer sees it. So every customer waits for the slow old system. That wait will last 18 months unless the check moves out of the way.

**The everyday analogy:** a supervisor checks every prescription made up by a trainee pharmacist before the patient can leave the counter. The queue moves at the supervisor's speed. It is better to hand over normal items at once, let the supervisor check the record within minutes, and phone anyone who got a mistake. Keep the check-first rule only for controlled drugs.

Where the analogy breaks: the supervisor reads the same prescription again. Here the old system calculates its own answer separately. So a difference can mean that either side is wrong.

#### Architectural answer

**1. Root cause / core challenge**

The safety check is on the **critical path**. For every request for a moved product, the facade calls the new service, then waits for the old system so it can compare, then replies. The user pays new service plus old service plus comparison, one after another.

The old system's slow tail (its p99 is probably close to the 140 ms) becomes the facade's tail.

There is a second, quieter problem. For **writes** (changes), calling the old system on every request either applies the change twice, or uses a read-only path. A read-only path that does not prove the write was right. Repeating calls is the wrong tool for checking data state.

The check does not need to happen before the reply. It needs to happen **reliably, soon and visibly**, with a fast way back if it fails.

**How to prove it:** trace spans on the facade split the time of the new service, the old call and the comparison. If the old call's p99 is about equal to the 140 ms rise, you are right.

**Worked example (illustrative):**

- With the check in line, a request costs new service + old call + compare, for example 60 + 140 + 3 = 203 ms. (p99s do not add exactly, but the pattern holds.)
- Reply first, and it costs about 60 ms. The check still happens, just after the customer has the answer.

**2. Production architectural fix**

1. **Reply first, compare later.** The facade returns the new service's answer at once. It writes the request, response and correlation ID (a tracking number) to an outbox (a saved list of messages). It does this in the same transaction as the new service's data. A relay sends it to Service Bus. A reconciler (comparison service) reads from the old system (or reads its data) and compares. The reply path no longer waits for the old system at all.
2. **Check writes by the resulting data, not by repeating them.** For commands, compare the state afterwards: use change data capture or a scheduled export from the old ledger. Compare with the new store by loan and effective date. For queries, repeat the read on the old system and compare the answers.
3. **Choose what to check by risk, not evenly.** In the first weeks of each product, compare 100% of requests. Also compare all operations that move money (payoff quotes, payments, interest). After a clean period, check 10% of low-risk reads (illustrative). This also reduces the load on the old system that you are trying to retire.
4. **Keep the safety net tight.** Alert on the mismatch rate per product, and on comparison delay (from request to check, for example under 5 minutes). Above a limit, an automatic switch sends that product back to the old system while you investigate. The safety check now watches and reacts, instead of adding delay to every user.
5. **Make the facade itself lighter.** With the old call gone, only the facade step is left. Reuse pooled connections to both systems. Keep the facade in the same region and zone as the new services. Keep routing decisions in memory instead of looking them up for each request.
6. **Guardrail.** A load test in the pipeline fails if the facade's own time (facade span minus back-end span) is more than an agreed budget. An example is 10 ms at p99 (illustrative).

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

**The maths.** If the old call's p99 is about 140 ms, the later-check design removes about 140 ms from the user's p99. A middle way is to call the old system at the same time and reply as soon as the new service answers.

It also removes most of the delay, but still sends 100% of traffic to the old system and needs care with time-outs. It is a step on the way, not the goal.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Compare later | p99 back to the new service's speed | A wrong answer reaches a customer before it is found. Needs a fast way back. |
| Compare data state for writes | No change applied twice | A data export pipeline (CDC or extract) to build and run |
| Check samples by risk | Less load on the old system, less noise | A rare low-risk fault may take longer to show |

**Where this stops working:** for some operations a wrong answer cannot be undone and reaches the customer, such as a payoff amount used to close a loan. Finding it minutes later is too late. Keep a check before the reply for that one operation, with a short time-out, and accept the delay there only.

**Edge cases and exceptions:**

- **False differences because of timing.** The old system may add interest overnight, and the new service at once. A comparison at midday then reports differences that are only timing. Compare at the same effective date, or after the old system's batch cut-off for that loan.
- **Going back after writes.** Switching back is safe for reads. But the old system knows nothing about payments made on the new service meanwhile. Switch back reads only, or copy the new service's writes into the old system before you switch commands.

#### Follow-up question and quick answer

> **Follow-up:** The risk team insists that every response is compared before the customer sees it. What do you say?
>
> **Quick answer:** Ask which harm they fear. For most reads, finding a difference in under 5 minutes, with automatic fallback, is less risky than 18 months of slower service and more time-outs. For the few operations that cannot be undone, agree a check before the reply only there. Publish the mismatch and delay figures, so the risk team can see the safety net working.

> 🔗 **Go deeper:** [Strangler fig: How It Works (The Flow)](#arch-change-scale-patterns/h-strangler-fig-how-it-works-the-flow) · [Q234. Legacy endpoint bypasses the strangler facade](#sa-m05/h-q234-legacy-endpoint-bypasses-the-strangler-facade) · [Q235. Stalled strangler at 70 percent](#sa-m05/h-q235-stalled-strangler-at-70-percent)

### Q151. Migration wave regresses one app in three

> **Scenario.** A shop's first migration wave moved 120 applications as they were onto Azure VMs, and 40 now run slower than before. The worst, a large single shop application, makes 300 queries per page. Each took 0.2 ms on the old network storage and now takes over 1 ms across zones. How do you sort the slower applications, and what speed check must every later wave pass before moving?

> **The idea:** Moving servers can change the distance between them. Many small calls that were harmless before can then become slow.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** a retailer moved 120 applications to the cloud unchanged, and one in three now runs slower. The worst one asks its database 300 questions for every web page, and each question now takes five times longer to travel. Every later wave will repeat the damage unless each app is checked before it moves.

**The everyday analogy:** an accounts team moves to a new office, but the filing cabinets end up on a different floor. Each file fetch now means a lift ride, and the team fetches 300 files a day, one at a time.

Where the analogy breaks: in an office, the floors are labelled. Two VMs in different zones look the same in the Azure portal. Nothing tells you the cabinets moved until you count the trips.

#### Architectural answer

**1. Root cause / core challenge**

Lift and shift moves the servers, but changes the distances between them. The monolith's maths explains everything:

- 300 queries × 0.2 ms = 60 ms per page in the old data centre.
- 300 × 1 ms or more = at least 300 ms now.

The code is the same. Each round trip became five times longer, and the page pays for all 300 one after another.

The delay between zones is expected. Learn says Microsoft aims for round trips between zones under about 2 ms. It also notes that a workload with many small calls may choose to keep its VMs in one zone.

The wave put the app layer and the database in different zones, or as VMs with no chosen zone that Azure spread across zones. So every query crosses.

The other 39 applications will not all have this cause. Slowdowns after a lift and shift fall into a few groups:

| Group | Usual sign |
|---|---|
| Chatty network | Many round trips per transaction. Time grows with round-trip time. |
| Dependency left behind | Calls back to the old data centre (directory, file shares, a database not yet moved) over the hybrid link |
| Storage delay | SAN cache replaced by a network disk. More waiting for I/O. |
| VM too small | CPU, bandwidth or disk limits reached at peak |
| Extra hops | A firewall or virtual network appliance added between layers |

**2. Production architectural fix**

**Sort out the 40.**

1. **Rank by business effect × size of slowdown.** Use revenue or number of users for effect, and the change in p95 for size. Fix the top 10 first. Some of the 40 may be slower but still within their SLO.
2. **Classify each with one trace.** For each app's most important transaction, count the round trips to each dependency and multiply by the measured round-trip time. If count × time explains the slowdown, the cause is where things are placed. If not, look at storage, size and hops.
3. **Apply the fix for the group.**
   - Chatty: place the app and its database in the same zone, with a standby in a second zone for resilience. Turn on accelerated networking. Remove network appliances from paths inside the application.
   - Left behind: move the dependency (or a copy of it) to Azure, or move the app back until both can move together.
   - Storage or size: change the disk tier or VM size, based on evidence.
4. **Fix the monolith's code at the same time.** 300 queries per page is an N+1 pattern (one query, then one more for each item). Group them into a few set-based queries and cache reference data. The page then takes tens of milliseconds wherever it runs.

**The gate (check) for every later wave.**

1. **Measure before the move.** In the old data centre, record p50, p95 and p99 for each app's three main transactions, plus round trips per transaction to each dependency.
2. **Delay-sensitivity score.** Round trips per transaction × 2 ms (the zone target) as a worst case. If it is above an agreed budget (for example 50 ms, illustrative), act before the move. The app must be placed in the same zone as its dependencies, or fixed, before it moves.
3. **Move groups that depend on each other.** Use Azure Catalyst (formerly Azure Migrate) dependency analysis to build move groups. Then an application never moves without the servers it talks to.
4. **Acceptance test after the move.** Repeat the measured transactions in Azure. p95 must be within 10% of the old figure (illustrative), or the wave does not switch over.

**Company-wide step.** The migration factory (the team that runs migrations) owns the gate and its tools. Each application owner signs off the measurements. The cloud architecture board approves exceptions.

A slowdown is a migration fault. It is fixed from the wave's repair budget, not passed to the application team as a ticket. Success is the share of moved apps within 10% of their old figures, reported for each wave.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Same-zone placement for chatty apps | Same-zone speed | Zone resilience needs a standby and a tested failover |
| Waves by dependency group | No call chains split in two | Bigger, slower waves |
| Measurements before moving | Slowdowns are caught as faults | Work for each app before every wave |

**Where this stops working:** an application may be chatty and also need synchronous copying across zones. Same-zone placement and no data loss then pull in opposite directions. The code must change (fewer round trips), because placement alone cannot give both.

**Edge cases and exceptions:**

- **Zone 1 is not the same place in every subscription.** Azure maps logical zones to real zones separately for each subscription. An app VM in zone 1 of one subscription and its database in zone 1 of another may be in different places. Check the real mapping before you say two layers are together.
- **DNS is a dependency left behind too.** An app that opens a new connection for every query looks up the database name each time. If DNS still forwards to servers in the old data centre, every lookup crosses the hybrid link. Pool connections, and give Azure workloads a DNS server in Azure.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add proximity placement groups (settings that keep VMs close together) everywhere?
>
> **Quick answer:** They help only apps whose slowdown is round trips between VMs. They also limit where Azure can place your VMs, which raises the risk of allocation failures. Use them, or simply fix a zone, for the chatty group only, after the trace shows that count × round-trip time is the problem.

> 🔗 **Go deeper:** [Q132. Fourteen hops zigzag across availability zones](#perf-m03/h-q132-fourteen-hops-zigzag-across-availability-zones) · [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times) · [How AetherCorp got there: the migration waves](#az-hub-spoke/h-how-aethercorp-got-there-the-migration-waves)

### Q152. ERP caps flash-sale reservations at 300 TPS

> **Scenario.** An electronics shop's old ERP is the official record for stock and can handle at most 300 reservations a second. Its new Azure online shop expects 9,000 add-to-basket reservations a second at the next console launch. How do you hold reservations in the cloud without overselling and send them to the ERP within its limit? What do customers see when the two systems disagree?

> **The idea:** When demand is far above an old system's limit, keep it off the busy path. Set aside stock in advance and update it at a safe rate.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a console launch will send 30 times more "put this in my basket" requests than the old stock system can handle. If the cloud and the old system both give out the same consoles, the shop sells stock it does not have, and disappoints customers on launch day.

**The everyday analogy:** a cricket board is selling tickets for the final day. It does not phone head office for every seat. Each entry gate gets its own roll of tickets in advance. A gate can never sell more than its roll, so the ground cannot be oversold. Head office learns the totals every few minutes, not seat by seat. A gate that runs low asks head office for another roll, or says sold out.

Where the analogy breaks: a fan at an empty gate has to walk to the next one. The reservation gate tries another bucket (a separate share of stock) in microseconds.

#### Architectural answer

**1. Root cause / core challenge**

Demand is 30 times the ERP's limit (9,000 ÷ 300). So the ERP cannot be on the reservation path. But it is still the official record, and other sales channels (shops, call centre, marketplaces) use the same stock. Overselling happens when the cloud and the ERP each think the same item is theirs to give.

The answer is to change **what** the cloud reserves from. It should not reserve against the ERP's live stock. It should reserve against a **ring-fenced allocation** (stock set aside) that the ERP has already given to the online shop.

Inside that allocation, the cloud is in charge. Sending data back becomes record keeping, not asking permission.

It also helps that a console launch has only a few SKUs (products). So 9,000 reservations a second become very few writes when added up per product.

**2. Production architectural fix**

1. **Set aside stock in the ERP before the launch.** For example, set aside 60,000 units across the launch products (illustrative). In the ERP, move them from general stock to an online-shop location. Use one ERP transaction per product, done the day before.
2. **Reserve from that allocation in the cloud.** A reservation gate holds a counter per product. A single counter going down 9,000 times a second is a hot key (one item everyone writes to). So split each product's allocation into buckets (for example 32), and send each request to a random bucket, trying another when one is empty. Each decrease is atomic (all or nothing) and happens only if stock is left, so a bucket can never go below zero. Every reservation is also added to Event Hubs, as the lasting log from which the counters can be rebuilt.
3. **Add up before the ERP.** A consumer combines reservations, expiries and cancellations into **one net stock movement per product per second**. With 6 launch products, 9,000 reservations a second become about 6 ERP transactions a second.
4. **Write within the limit.** The net movements go through Service Bus to a writer limited to, say, 200 TPS (illustrative). That leaves a third of the ERP's 300 for shops and office work. Even if adding up stops working, the queue takes the burst, and the ERP never gets more than the limit.
5. **Add more stock rather than go over.** When a product's remaining allocation falls below a set number, the gate asks the ERP for more stock in one transaction. If the ERP has none, the product shows sold out. There is no way for the cloud to invent stock.
6. **Expire basket holds in the cloud.** Abandoned baskets return units to the buckets after a hold time (illustrative: 10 minutes). The ERP sees only the net result.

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

**When the two systems disagree.** Now there are only two possible causes. The ERP changed the set-aside stock (damaged goods written off, a manual move). Or it rejected a save (commit). Handle it in what the customer sees, not only in a log file:

- A reservation shows as **held**. Payment is approved but not taken until the ERP saves that second's movement, usually within seconds.
- If a save is rejected, release the **newest** reservations first (last in, first out, by time), so the earliest customers keep their items.
- Affected customers get a message at once, the payment approval is cancelled, and they go to the top of the restock waiting list.
- Every 5 minutes, check that cloud reserved plus remaining equals the ERP allocation. A difference pages the on-call engineer.

**Prove it before launch:** load-test the gate at 1.5× (13,500 reservations a second) with the real mix of products. Make the ERP reject something in the middle of the test, to try out the customer compensation steps.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Set-aside stock | No overselling. ERP off the busy path. | Stock can sit unsold online while shops run short |
| Net result per product per second | 9,000/s becomes single figures | Up to a second of delay in syncing |
| Hold, then confirm | An honest promise to the customer | A "confirming" state that the screen design must explain |

**Where this stops working:** stock may be too scarce to split by channel, for example 2,000 units shared live between shops and online. Splitting then leaves units where nobody wants them. You then need one shared reservation service that shops also call. That means the official stock record moves out of the ERP.

**Edge cases and exceptions:**

- **Bots hold the stock.** Scripts can fill baskets and keep holds, using up the allocation without buying. Add a limit per customer, a queue or challenge before the gate, and a shorter hold for accounts with no past purchases.
- **A hold expiring at the same time as payment.** The hold expires at 10:00. The payment is approved at 10:01, and the item has already been sold again. Extend the hold when checkout starts. Check it is still valid before you take the money. If it is not, cancel the approval.

#### Follow-up question and quick answer

> **Follow-up:** The cloud gate's region fails in the middle of the launch. Does the stock disappear?
>
> **Quick answer:** No. The counters are rebuilt from the Event Hubs log, and the ERP still holds the whole allocation, so nothing is lost or sold twice. Reservations pause for the minutes the rebuild takes. To do better, split the allocation between two regional gates, so each can only sell its share.

> 🔗 **Go deeper:** [Deep dive 3: the inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim) · [Q22. Sneaker drop outruns a single stock row](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row) · [Q60. Checkout waits on an on-premises ERP six times](#perf-m02/h-q60-checkout-waits-on-an-on-premises-erp-six-times)

### Q153. Decomposed feed now fans out to 22 calls

> **Scenario.** A social app split its single large system into 40 services. One feed request now causes 22 calls. p99 has risen from 300 ms to 1.4 s, turning data into messages takes 18% of CPU, and calls inside one process that took microseconds now take milliseconds. How do you decide which services to merge again and which calls to run in parallel or prepare in advance? How do you measure the delay that each service boundary adds?

> **The idea:** Splitting one system into many services turns fast calls inside a program into network calls. Delays and slow cases add up.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** one big program was split into 40 smaller ones. Building one feed now takes 22 conversations between them instead of one. Each conversation adds a little delay and a little chance of being slow. So the slowest feeds became almost five times slower.

**The everyday analogy:** think of filling one plate at a wedding buffet with 22 counters, one dish each. The plate is ready only when the slowest queue is done. Some counters will not serve you until you show them your rice. The fixes are: merge counters run by the same cook. Send family members to queue at several counters at once. And prepare full plates in advance for regular guests.

Where the analogy breaks: a guest stands in one queue at a time. A service can call many at once. So parallel calls hide the number of steps, but never the slowest queue.

#### Architectural answer

**1. Root cause / core challenge**

Three effects add up.

- **Slow tails multiply.** If a request waits for 22 calls and each has a 1% chance of being slow, do the maths. The chance that at least one is slow is 1 − 0.99^22, about 20%. So the feed's p80 now gets every dependency's p99.
- **Depth.** Some calls depend on others: get the list of people followed, then their posts, then the authors, then the counts. Each step in this chain adds its own slow tail. So the longest path is longer than any single call.
- **The cost of each boundary.** Each call between services pays for:
  - converting data on both sides;
  - a network round trip (under a millisecond within a zone, up to about 2 ms across zones);
  - waiting for a pooled connection;
  - with a service mesh, two passes through helper proxies (sidecars).

  The 18% of CPU spent on serialisation also means fewer requests per core, and more queueing at peak.

A function call that took microseconds now costs a millisecond or more. The feed makes 22 of them, some one after another.

**How to measure the cost of each boundary.** Trace every feed request with OpenTelemetry, and keep the slow traces (tail sampling). For each link between two services, the **boundary cost is the caller's (client) span time minus the matching server span time**. That is everything the call adds beyond the work itself. Then find the longest path through each slow trace.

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

1. **Build the decision table from the traces.** For each link, record calls per feed request and bytes per call. Also record whether it is on the longest path, and its boundary cost at p99. Add two columns that are not about delay. Are the two services always released together, and does one team own both?
2. **Merge back where the boundary gains nothing.** Good candidates are links with many calls per request, on the longest path. The services should have one team, which releases and scales them together. Typical examples are tiny data services (post details, author card, counts) cut out of one data model. Merging them turns several network calls into function calls.
3. **Run in parallel what stays remote.** Calls that do not need each other's data go out at the same time, with one shared time limit. Replace one call per item with batch (group) calls: fetch 50 posts in one call, not 50 calls.
4. **Calculate the rest in advance.** For most users, build their feed list and complete post views when posts are written (fan-out on write). Use fan-out on read for celebrity accounts. The read path then becomes about 4 calls: timeline, complete posts, data for this viewer, and ranking.
5. **Cut the serialisation cost.** Use a binary format such as gRPC with Protobuf for internal calls. Pass data through unchanged, instead of unpacking and packing it again. In .NET, use `System.Text.Json` source generation for the JSON that remains.
6. **Protect the remaining slow tail.** Give each remaining call a deadline taken from the request's budget. For reads that are safe to repeat, send a second copy (hedge) after their p95 time. Return a partial feed rather than wait for a slow one.
7. **Guardrail.** Set a budget per request: at most 6 remote calls on the feed's longest path. Run the trace-based report in CI against a recorded load test.

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Merge services | Removes calls and serialisation | A larger deployable unit. One team coordinates releases. |
| Batch and run in parallel | Fewer round trips. Shorter chains. | New batch APIs. One slow item can delay a batch. |
| Calculate views in advance | Reads become cheap | More writes and storage. Data can be slightly old. |

**Where this stops working:** merging fails when two services really scale or fail differently, for example a GPU ranking service and a CPU data-filling service. Keep that boundary, and pay for it once per request with a batch call.

**Edge cases and exceptions:**

- **Separate sampling breaks the matching.** If caller and server sample traces separately, many caller spans have no matching server span, and the inner join silently drops them. Use parent-based sampling, so both sides keep the same traces.
- **Batch calls hit message size limits.** Combining 50 single calls into one can make a response larger than the default maximum message size of the gRPC stack. It then fails instead of just being slow. Limit the batch by bytes as well as by count, and split large results into pages.

#### Follow-up question and quick answer

> **Follow-up:** Is merging services not a step back from microservices?
>
> **Quick answer:** Service boundaries exist so teams can work on their own and services can scale on their own, not for their own sake. If two services are always released together, scaled together and called together, the boundary costs delay and gains nothing. Merging them just fixes a split made in the wrong place.

> 🔗 **Go deeper:** [Fan-out amplification](#sd-case-news-feed/h-fan-out-amplification) · [Q103. Sixty-four services on the critical path of one post](#perf-m02/h-q103-sixty-four-services-on-the-critical-path-of-one-post) · [Q192. Eighty-shard fan-out turns p99 into p50](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50)

### Q154. Offloading balance enquiries from the mainframe

> **Scenario.** A bank wants to move balance and transaction checks, 70% of its mainframe transaction volume, to a cloud read copy fed by change data capture. The forecast is 30% lower capacity charges. At month-end peaks, the copy falls 4 s behind, and the conduct regulator expects customers to see a correct available balance. What may the read copy show, what must still go to the mainframe? How do you prove the business case still works with the delay?

> **The idea:** A read copy is always a little behind the main record. Decide which questions may use it and which must go to the source.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank wants most balance checks answered by a cheaper cloud copy of its data. But the copy can run seconds behind. So a customer who just paid a bill may see the wrong available amount. And the saving needs the mainframe's busiest hours to become quieter, which is exactly when the copy is most behind.

**The everyday analogy:** a railway station's departure board is a copy of the signalling system, a few seconds behind. It is fine for planning, but the platform guard checks the live signal before sending a train out.

Where the analogy breaks: the station does not pay its signal staff by the busiest four hours of the month. The bank pays for its mainframe that way. So moving readers saves money only if they move during the peak.

#### Architectural answer

**1. Root cause / core challenge**

There are two separate problems here.

**Correctness.** A copy updated by CDC is always behind the mainframe by the capture delay. "Available balance" is the riskiest number a bank shows. It includes card approvals not yet settled, holds and same-day payments, and customers act on it.

A 4-second delay does no harm to last month's statement. It does harm the balance a customer checks just after paying a bill.

**Money.** Mainframe software is often billed on the **highest four-hour rolling average** of capacity used in the month (sub-capacity pricing). Some contracts bill total use instead, so check yours. With peak-based billing, the busiest four hours of the month set the bill.

For a bank, that is usually month-end. The copy's delay may force enquiries back to the mainframe exactly then. The peak then hardly moves, and the forecast 30% saving disappears, even if 70% of enquiries are moved on an average day.

The CDC capture process also runs on the mainframe and adds to that peak.

**Worked example** (illustrative):

- The month-end peak four-hour average is 1,000 capacity units, and enquiries use 350.
- Move all of them, and the peak falls to 650, a 35% cut.
- But say the delay sends 40% of month-end enquiries back to the mainframe (140 units), and the capture process adds 30.
- The peak is then 650 + 140 + 30 = 820. That is an 18% saving, not the forecast 30%.

**2. Production architectural fix**

1. **Sort every enquiry by what it is used for.**

| The copy may serve | Must still go to the mainframe |
|---|---|
| Transaction history, statements and search | Any balance check used for a decision: payments, transfers, overdraft limits |
| Ledger (booked) balance, shown with an "as at" time | Available balance in the seconds after the customer's own transaction |
| Available balance when the account is quiet and the copy is up to date | Accounts with holds in progress or disputes that the copy cannot see |
| Analysis, insights and spending categories | Anything when the freshness limit is broken |

2. **Measure freshness for every read.** For each account, the copy records how far through the mainframe's saved changes it has got (the commit position). It also records an overall position (a watermark). Every response has an "as at" time, and the app or website shows it.
3. **Let customers see their own writes.** When a customer makes a payment in a digital channel, their session keeps the commit position that the mainframe returns. Their balance reads go to the mainframe until the copy's watermark passes that position, usually within a few seconds.
4. **Reduce service by rule, not by accident.** If the delay is above a limit (for example 2 s, illustrative), the copy still serves history and statements. But available-balance reads for recently active accounts go to the mainframe. Limit how many go, so the fallback cannot create a new peak itself.
5. **Attack the month-end delay at its cause.** Split the total delay into capture, transport and apply (writing into the copy). Month-end delay is usually on the apply side. So split the apply by account number to run in parallel, while keeping the order for each account. Size the read database for month-end write volume, not the average.
6. **Prove the business case at the peak, not on average.** Model the month-end four-hour period: enquiries moved, minus fallbacks, plus the capture process's own use. Then run one real month-end with the copy serving a small group of customers, and measure the actual peak. Approve the business case on that measured peak, not on the forecast.

**Company-wide step.** Write a standard that defines "accurate available balance", with compliance and the owner of conduct risk. It states a maximum age of data, an "as at" notice and the rules for seeing your own writes.

Take it to the architecture board and the risk committee. Give the evidence for the regulator (freshness figures, fallback rates) a monthly report. The CIO (chief information officer) owns the business case.

Success is the measured drop in the month-end peak, and no complaints caused by old balances.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Serve only quiet, up-to-date accounts from the copy | Correctness you can defend to the regulator | Less is moved exactly at the busiest times |
| Route a customer's own reads to the mainframe after a write | Customers see their own payment at once | Session state, and mainframe reads after every action |
| Parallel apply | Month-end delay falls | Ordering logic per account to build and test |

**Where this stops working:** if the contract bills total use, not the peak, the business case gets better. But if the month-end peak comes from batch jobs rather than enquiries, moving enquiries hardly changes the peak. The saving must then come from moving batch times or modernising the batch.

**Edge cases and exceptions:**

- **Seeing your own writes protects the person, not the account.** A partner's card payment on a joint account is not in your session. Base the quiet-account rule on the account's own position in the copy, not on the session.
- **Card holds may not be in the core ledger.** Card approvals not yet settled often live in a separate authorisation system. So CDC from the core ledger alone gives a wrong available balance, even with zero delay. Send the holds to the copy too, or do not serve available balance from it.

#### Follow-up question and quick answer

> **Follow-up:** Why not just show every balance from the copy with an "as at" time, and let customers judge?
>
> **Quick answer:** Because customers act on the available balance. A 4-second-old number just after their own payment looks wrong, and can lead to a second payment or an overdraft they did not agree. A time stamp is fine for history and quiet accounts. After a customer's own action, sending their reads to the mainframe is the honest answer.

> 🔗 **Go deeper:** [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips) · [Q531. Regulated tariff freshness beyond CDC lag](#sa-m11/h-q531-regulated-tariff-freshness-beyond-cdc-lag) · [Q135. Eleven sequential mainframe calls per authorisation](#perf-m03/h-q135-eleven-sequential-mainframe-calls-per-authorisation)

### Q155. Half-migrated call graph straddles two sites

> **Scenario.** A social network is moving from its own two data centres to Azure over 18 months. Halfway through, services were split between places by team, not by which services call each other. The feed path now crosses the 9 ms link between old and new up to 30 times per request. p99 has risen from 280 ms to 900 ms, and the link is full at peak. How do you reorder the move so services that talk often move together? What do you do about services already split?

> **The idea:** Services that call each other often should move together. Otherwise each request crosses the slow link many times.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** halfway through leaving its own data centres, a social network moved services by which team owned them. It did not look at which services talk to each other. Now one feed request jumps between the old site and the cloud up to 30 times. The link between them is full at peak. Feeds are three times slower.

**The everyday analogy:** a restaurant is moving to a new building across the road over 18 months, and moves chefs by how senior they are. The senior cooks are in the new kitchen, and the sweets section is still in the old one. So every dessert crosses the road with one waiter, and at the Friday rush the road crossing gets blocked.

Where the analogy breaks: the waiter's walk takes the same time every time. A full network link gets slower the more you use it. So each extra crossing also slows all the others.

#### Architectural answer

**1. Root cause / core challenge**

The migration plan followed the organisation chart, but delay follows the call graph. Thirty crossings of a 9 ms link cost 270 ms if they happen one after another, before any queueing. That explains much of the 620 ms rise.

The rest is the link itself. At peak it is full, so packets queue and are dropped, and each resend adds a time-out to the slow tail.

The two problems make each other worse. Many cross-site calls fill the link, and a full link makes each crossing slower. Moving by team guarantees this halfway problem, because teams own services that call each other all the time.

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

**How to prove it:** from distributed traces (or network flow logs where there is no tracing), build a weighted call graph. For every link, record calls per feed request and bytes per call, and tag it by site.

Count the calls per request that cross sites. That number × 9 ms should match the rise in delay.

**2. Production architectural fix**

**For the services already split (weeks, not months):**

1. **Take pressure off the link.** If the hybrid link is ExpressRoute, raising the bandwidth without a new circuit works only if the physical port has spare capacity. You cannot lower it later without a new circuit. The second (backup) link can carry extra traffic only for a short time. Learn says it is not guaranteed and should not carry lasting load. Treat this as breathing space, not the fix.
2. **Join the many small crossings at the border.** Put an aggregator (combining service) on the far side of the busiest links. Then feed assembly makes one call for "ranking plus filling in post details" instead of 22. Combine per-item calls into batch requests.
3. **Copy mostly-read data to the side that reads it.** A read copy or cache of the post store in Azure turns 10 crossings into local reads. CDC keeps it up to date.
4. **Move the remaining pieces, in either direction.** Take each closely linked group. One or two services may still be on the wrong side. Moving them is usually faster than redesigning the calls. Sometimes moving one back is the cheapest temporary fix.

**Reorder the rest by how much they call each other:**

1. **Group the call graph.** Group services by link weight (calls × bytes on the hot path), using community detection or minimum-cut methods (ways to find closely linked groups). Data stores belong to the group of their heaviest callers.
2. **Order the waves by the calls they save.** Each wave moves a whole group. Choose next the group whose move most reduces the cross-site calls left on the most important (tier-1) paths.
3. **Set a crossing budget.** No wave may leave a tier-1 path with more than 3 crossings per request (3 × 9 ms is about 27 ms, illustrative). Check this with traces in a practice run before the move.

**Company-wide step.** The migration steering group owns the wave plan, and the call-graph map becomes its main input. Team dates follow the groups, not the reporting lines. The chief architect owns the crossing budget, and the network lead owns link use.

Success is measured every week: crossings per feed request, link use at peak, and feed p99 compared with the 280 ms before the migration.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Aggregator at the border | Many crossings become one | A temporary service to build and later delete |
| Read copies across the link | Local reads, less link traffic | Copy delay and consistency rules |
| Waves by group | Delay stays level during the migration | Teams move when the graph says, not when they planned |

**Where this stops working:** a closely linked group may include a part that cannot move for months. Examples are a licensed hardware device or a regulated data store. Then ordering by group cannot avoid the split. The connection across it must become asynchronous, or that part must be replaced before the group moves.

**Edge cases and exceptions:**

- **Shared basic services are everyone's neighbour.** DNS, directory services and logging agents are called by every service and do not fit into one group. Run them on both sides first, or every wave keeps a hidden crossing.
- **Data volume and delay are different budgets.** A background analytics export may add no delay to the feed but still fill the link at peak. Weight links by link capacity as well as by delay on the critical path. Move bulk transfers away from peak times, or limit their speed.

#### Follow-up question and quick answer

> **Follow-up:** Why not just finish the migration faster, so the halfway state ends sooner?
>
> **Quick answer:** Speed does not help if the remaining waves are still ordered by team, because each one creates new splits while it removes old ones. Halving the time halves the pain only if each wave moves whole groups. Otherwise you are fast and slow at the same time.

> 🔗 **Go deeper:** [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times) · [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Q153. Decomposed feed now fans out to 22 calls](#perf-m03/h-q153-decomposed-feed-now-fans-out-to-22-calls)

### Q156. Nightly price import hits the log-rate ceiling

> **Scenario.** A shop moved its pricing database from its own SQL Server to Azure SQL Hyperscale. The nightly import of 40 million price rows took 1.5 hours before and now takes 6. Waits show the log write rate is being limited, so the morning price publish is late. Why does a bulk load that was limited by disk become limited by the log? How would you redesign the load and its batch sizes?

> **The idea:** A database records changes in a log, and writing that log has a speed limit. Load only what changed, in sensible batches.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a nightly job that loads 40 million prices now takes four times longer, since the database moved to the cloud. So the morning price update is late. The cloud database records every change in full in its journal (the transaction log), and limits how fast that journal can be written. The load has to write much less, not just write faster.

**The everyday analogy:** at a land records office, a clerk must record every page you file. The office lets the clerk stamp only so many pages a minute. At your old office, you filed one summary note for a box of 40 million receipts. Here every receipt gets its own stamp. And you are filing every unchanged receipt again, plus a copy for each index card.

Where the analogy breaks: a clerk would refuse a duplicate. The database happily records a row rewritten with the same values. So the waste stays hidden until you measure log bytes per row.

#### Architectural answer

**1. Root cause / core challenge**

On the old server, the import almost certainly used **minimal logging**: simple or bulk-logged recovery mode, and a table lock. The target was an empty table or a table with no clustered index. So the log recorded only which pages were allocated, not each row. The limit was writing data pages to disk.

Azure SQL Database supports only the full recovery model, and does not support minimal logging in bulk import. So every row, and every index entry, is recorded in full. The log is also **limited**: a Hyperscale database can create log at no more than 100 MiB/s on standard-series hardware.

The figure is 150 MiB/s on premium-series. This is true however many vCores it has. Even below that, the log service can slow you if a page server (which holds the data) or a replica falls behind.

Now check the maths, because it shows the limit is not the whole story:

- Six hours at 100 MiB/s is about 2 TiB of log.
- For 40 million rows, that is roughly 54 KB per row.
- A price row is a few hundred bytes.

So either the load is not at the limit most of the time, or it writes each row many times over. Usual causes:

- a `DELETE` of all rows instead of `TRUNCATE`, which records every deleted row;
- several nonclustered (extra) indexes, each recorded for every row;
- a row-by-row `MERGE` that rewrites unchanged rows, or triggers and history tables;
- a random clustered key (the main sort key) that causes page splits, each recorded;
- index rebuilds after the load, which are also recorded in full.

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

`LOG_RATE_GOVERNOR` means you hit the limit. `RBIO_RG_*` waits mean a part that is behind is slowing you, and `sys.dm_hs_database_log_rate()` names it. Then measure log bytes per row on a sample batch of 100,000 rows (`sys.dm_tran_database_transactions`).

**2. Production architectural fix**

1. **Load only what changed.** Most prices do not change every night. Put the 40 million rows into `tempdb` (the temporary database), which uses minimal logging. Calculate a hash (short fingerprint) for each row, compare with the current table, and apply only changed rows. At 5% changed (illustrative), that is 2 million rows.
2. **Make each recorded row cheap.** Replace delete-and-reload with updates and inserts of changed rows only. Drop indexes that nothing reads. Use a clustered key that only increases, so new rows are added at the end instead of splitting pages. Think about page compression, which Learn lists as a way to reduce the log rate needed (it costs some CPU).
3. **Choose batch size for speed, not for comfort.** Commit (save) in batches of 10,000–100,000 rows, so log writes are large and few. Run a few parallel streams until `avg_log_write_percent` is near 100. After that, more streams only wait at the limit.
4. **Protect the publish with a switch.** Apply changes to a staging (preparation) copy and switch it in, or publish using a version column. Then readers see one consistent set of prices, and a late run never shows half-updated prices.
5. **Remove slowdowns you cause yourself.** Make HA (high availability) and named replicas at least as large as the primary. Then they keep up and do not cause `RBIO_RG_REPLICA` waits.
6. **Buy more capacity only after the redesign.** Premium-series raises the limit to 150 MiB/s, which is 50% more. But it cannot fix a load that writes 54 KB per row.

**Illustrative result:**

- 2 million changed rows × about 1 KB of log each, with two indexes, is about 2 GB.
- That is under a minute at the limit.
- Even all 40 million rows at that efficiency would take about 7 minutes.

The target is minutes, not hours.

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Load only changes, through `tempdb` | Log volume falls by the share that did not change | Hash comparison logic, and sizing `tempdb` |
| Fewer indexes and compression | Fewer, smaller log records | Some queries slower. More CPU. |
| Premium-series hardware | 50% more log rate | Higher price. Does not fix waste. |

**Where this stops working:** the business may need every price rewritten each night (for example a full repricing), with the volume still growing. Then one primary server's log rate is a hard limit. Send price changes through the day, so there is no nightly burst, or shard (split) the price list across databases.

**Edge cases and exceptions:**

- **Columnstore (column-based storage) changes the batch rule.** The price table may be a clustered columnstore. Then bulk batches of at least 102,400 rows go straight into compressed row groups with much less log. Smaller batches go to the delta store (a temporary row store) and are fully recorded. Make batches larger than that number.
- **The night everything changes.** A VAT (sales tax) change affects every price, so the 5% of changes becomes 100%. Prepare it as a daytime run, or split it over several nights by category.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop all the indexes before the load and rebuild them afterwards, as you did on your own server?
>
> **Quick answer:** On your own server, the rebuild could use minimal logging. In Azure SQL it is fully recorded, so you pay for the index twice: once to rebuild it, and once for the time it was missing. Keep only the indexes you need, and load into them.

> 🔗 **Go deeper:** [Q561. Log rate ceiling throttles a call-record loader](#sa-m12/h-q561-log-rate-ceiling-throttles-a-call-record-loader) · [The transaction log: the ledger](#db-storage-internals/h-the-transaction-log-the-ledger) · [Q157. Designer drop exhausts SQL log throughput first](#perf-m04/h-q157-designer-drop-exhausts-sql-log-throughput-first)

> **Mini-challenge:** A bank's migration programme suggests wave 1. Move the mortgage-servicing web layer to Azure, and leave its database in the bank's own data centre for six months. It sits behind a hybrid link with 9 ms round trips. The account page makes 120 SQL queries one after another, each 0.3 ms today. There is also a new payoff-quote service. To reduce its risk, a strangler facade will also call the old system on every request, wait, and compare answers. Find both mistakes and redraw the wave.

<details><summary>Answer</summary>

The first mistake is count × distance, as in [Q151](#perf-m03/h-q151-migration-wave-regresses-one-app-in-three). Today 120 × 0.3 ms = 36 ms of database time. Once every query crosses the link, it becomes 120 × 9 ms = **1,080 ms**. That is an extra second per page with the same code.

The second mistake: a compare that the user waits for adds the old system's p99 to every request for the whole migration ([Q150](#perf-m03/h-q150-strangler-facade-adds-140-ms-for-18-months)).

Redraw it like this:

- Move the web layer and its database together, as one move group.
- Set a crossing budget for each most-important (tier-1) path, for example 3 crossings, or 27 ms at 9 ms each ([Q155](#perf-m03/h-q155-half-migrated-call-graph-straddles-two-sites)).
- Switch the wave over only if replayed p95 is within 10% of the old data-centre figure.
- At the same time, group the 120 queries. That N+1 pattern is slow anywhere.
- In the facade, compare later through an outbox. Keep a compare before the reply only for payoff quotes, because a wrong figure used to close a loan cannot be fixed minutes later.

</details>

## Check your understanding

1. **On salary day a neobank's API layer scales from 20 to 140 pods on CPU. What fills up first, and how would you show it?**

<details><summary>Answer</summary>

The ledger database, not the pods. At about 60 pods it reaches its limit of work at once. Every extra pod then adds connections and lock waits on busy rows, such as settlement accounts, instead of work.

Plot transactions per second, active sessions, lock waits and pool waits against pod count. The work done becomes flat near 60 pods, while waiting climbs and p99 jumps from 120 ms to 3 s ([Q127](#perf-m03/h-q127-salary-day-pods-outscale-the-ledger-database)).

</details>

2. **A rehosted COBOL posting job used to finish in about 1.1 hours and now takes about 6.7, with no code change. Which resource limits it?**

<details><summary>Answer</summary>

The delay of each I/O in a step that runs one thing at a time. Running time is number of I/Os × delay per I/O. 20 million synchronous checkpoint writes at 0.2 ms take about 1.1 hours, and at 1.2 ms about 6.7 hours.

A bigger VM does the same round trips at the same delay. Fix it with sub-millisecond disks, bigger blocks, longer checkpoint intervals and parallel work brought back ([Q149](#perf-m03/h-q149-rehosted-cobol-batch-overruns-the-night)).

</details>

3. **Two payment regions are 11 ms apart behind Front Door. What happens if you raise the origin group's latency sensitivity from 0 ms to 20 ms to stop customers flipping between them?**

<details><summary>Answer</summary>

The flipping gets worse. Both regions are now inside the accepted range for almost everyone, so Front Door shares requests between them by weight. Customers then change region on every request, not a few times an hour.

Caches and pools stay half warm in both. Sensitivity needs affinity with it. Give each customer a home region, sent as a header and matched by a rule set to a priority origin group ([Q106](#perf-m03/h-q106-payments-traffic-flaps-between-two-near-regions)).

</details>

4. **A video platform archives every clip older than 30 days. What happens if a news story brings back 500 old clips in the same hour?**

<details><summary>Answer</summary>

Most of them cannot play for hours. Archive is offline: a blob must be rehydrated before anyone can read it. High-priority retrieval is limited to 10 GiB per storage account per hour, shared by every blob, with no guaranteed time.

One trending clip fits, but 500 do not. Also, any blob that leaves archive within 180 days pays an early-deletion charge. Keep the poster, first segments and a medium-quality version online, and archive only high-quality versions and masters ([Q148](#perf-m03/h-q148-old-clips-go-viral-from-the-archive-tier)).

</details>

5. **A limited-edition sale takes an AKS checkout from 2,000 to 100,000 RPS in under a minute, and new nodes take four to six minutes. Would you choose Node Auto Provisioning, or pools scaled up in advance plus placeholder pods? Why?**

<details><summary>Answer</summary>

Pools scaled up in advance, plus placeholders. Node Auto Provisioning chooses better VM sizes and packs nodes well. But it still creates VMs only after pods are waiting, so it cannot beat a rise that is over in a minute.

Raise the node pool and HPA minimums 30 minutes before the sale. Keep placeholder pods at a priority between -10 and 0, so real pods push them out at once. Deallocate scale-down mode restarts parked nodes with images already stored ([Q115](#perf-m03/h-q115-slow-node-start-up-meets-a-flash-sale-drop)).

</details>

6. **Fraud scoring takes 38 ms on CPU. A GPU running a better model takes 9 ms but needs 3.2 times the compute. Would you move every authorisation to the GPU?**

<details><summary>Answer</summary>

Not automatically. Put a price on the result per million authorisations. Weigh the extra compute, plus about 1.5 times peak across three zones for resilience, against the extra fraud caught at a **fixed** decline rate.

Try the cheap path at the same time, since quantisation and features calculated in advance can bring the CPU model to about 20 ms. If the better model wins, think about two stages: the fast model scores everything, and only the riskiest 5–10% (illustrative) go to the better one ([Q147](#perf-m03/h-q147-is-29-ms-of-fraud-latency-worth-triple-cost)).

</details>

7. **A scoring instance completes 200 requests a second at its target CPU, and its platform allows 40 requests in progress on it. How long does each request spend in the instance, and what would you change to fit a 150 ms p99.9 budget?**

<details><summary>Answer</summary>

Little's law: time in the system = requests in progress ÷ throughput = 40 ÷ 200 = 0.2 s, or **200 ms**. That is over budget before any network time. Lower the concurrency per instance to the knee of the delay curve.

At 6 in progress, 6 ÷ 200 = **30 ms**. Then set the instance count from the peak load and the speed of each instance at that concurrency, not from the platform's default ([Q114](#perf-m03/h-q114-fraud-model-load-outruns-the-lunchtime-burst)).

</details>

8. **A feed request waits for 15 calls to other services, each with a 1% chance of being slower than its own p99. What share of feed requests meets at least one slow call?**

<details><summary>Answer</summary>

1 − 0.99^15 ≈ 1 − 0.86 = **14%**, about one feed request in seven. So the feed's p86 already gets its dependencies' worst 1%. Cut the number of calls by merging tiny data services and grouping per-item calls.

Give each remaining call a deadline from the request's budget. Send a second copy (hedge) of safe-to-repeat reads after their p95. Return a partial feed instead of waiting for a slow one ([Q153](#perf-m03/h-q153-decomposed-feed-now-fans-out-to-22-calls)).

</details>

> **Module 3 is complete.** The answers continue in [Module 4 answers](#perf-m04).

## Summary

- Distance and cache misses decide much of what far users feel.
- Scaling takes time. Prepare known peaks in advance and keep spare capacity for failures.
- Set scaling limits from the slowest layer, not from the layer that scales.
- Measure cost per unit of work, and link it to speed targets.
- A move to the cloud changes distances and limits, so test before and after.

## Next steps

- [Module 4 · Observability, resilience and governance](#perf-m04)
- [Module 2 · Application and distributed systems](#perf-m02)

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
