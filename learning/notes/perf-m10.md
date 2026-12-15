---
title: Module 10 answers · Real-life performance war rooms (Q454–Q500)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 10 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering peak-day war rooms, recovery storms, slow-burn degradation, third-party slowdowns, release-day and migration regressions, and proving the fix after an incident, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 10 of the performance engineering interview bank. The scenarios cover peak-day war rooms, recovery storms, slow-burn degradation, third-party slowdowns, release-day and migration regressions, and proving the fix after an incident, drawn from banking, e-commerce and social networks.

**All 47 answers are here: Q454–Q500.** 25 are pitched at Solution Architect level and 22 at Enterprise Architect level; each answer says which. The previous module is [Module 9 answers](#perf-m09). The titles are also listed in the [master index](#perf-index/h-module-10-real-life-performance-war-rooms-q454-q500).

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

## Peak-day war rooms: payday, sale day and viral moments (Q454–Q461)

### Q454. Salary-arrived pushes trigger a self-made login surge

> **Scenario.** At 06:00 on payday, a retail bank's customer-engagement team sends "your salary has arrived" pushes to 3.1 million customers in four minutes. By 06:03, app opens are 40 times normal and login p99 has risen from 300 ms to 6 s; by 06:07 the shared token service is throttling and 22% of logins fail. Fourteen teams across the bank can send pushes, and none checks capacity first. What do you do in the next ten minutes, and what do you change so the bank stops overloading itself?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank told three million people, almost at once, that their pay had landed, and most of them opened the app to look. The login service could not let them all in, so one in five got an error on the morning they most wanted to see their balance. Nobody attacked the bank; it attacked itself, and any of fourteen teams could do the same thing tomorrow.

**The everyday analogy:** a cricket ground announces over the tannoy that free samosas are being handed out at gate 3, and forty thousand people stand up at the same moment. The stall can serve a hundred a minute, so the queue spills into the aisles and blocks people who only wanted the toilets. Next time, the steward announces it block by block, two minutes apart. Where the analogy breaks: fans who give up and sit down are gone, but failed app logins retry automatically, so the queue feeds itself.

#### Architectural answer

**1. Root cause / core challenge**

The arrival process was designed by a marketing schedule, not by capacity. 3.1 million pushes in 240 seconds is about **12,900 pushes a second**. Even if only a quarter of customers open the app within five minutes, that is 775,000 logins in 300 seconds, about **2,600 logins a second** on top of the normal load, arriving as a step, not a ramp.

The token service then behaves as every saturated server does. By Little's law, requests in flight = arrival rate × time in system. At 300 ms, 2,600 logins a second means about 780 in flight; at 6 s it means **15,600 in flight**. Connection pools, threads and the credential store all fill, latency rises further, and the 22% that fail retry. If each failed login retries twice, offered load grows by about 1 + 0.22 + 0.05, roughly **1.27 times**, at the worst moment.

The deeper cause is organisational: fourteen teams can create load on a shared dependency, and no control relates "who may send" to "what login can absorb". The token service is also shared, so payday pushes slow every other app that needs a token.

**How to prove it:** overlay push-send rate per minute (from the notification platform) on token-service request rate, p99 and throttle count. A 1 to 3 minute lag between the two curves, and token-endpoint calls tagged with the mobile app's client ID, confirm the cause.

**2. Production architectural fix**

1. **First 15 minutes: stabilise and protect the journey that matters.**
   - The incident commander asks the notification platform owner to **pause every queued campaign** for all fourteen teams. The salary pushes are already out; the aim is to stop the next one.
   - **Prefer cheap grants over expensive ones.** A customer with a valid refresh token needs a token refresh, not a full credential and device check. Give refresh grants priority at the gateway, and shed new full logins first, with a friendly "busy, try again in a minute" screen and a server-set retry delay.
   - Scale the token service's stateless tier if its credential store has headroom; if the store is the limit, adding pods only adds contention.
   - Tell customer service and the status page what is happening and that money is safe.
2. **Durable fix: one notification gateway that paces by downstream capacity.** Every push in the bank goes through it. Each campaign declares its audience, the journey it triggers (login, balance, card) and an expected open rate. The gateway computes the send rate from login headroom:

   send rate = spare logins per second ÷ (open rate × logins per open)

   With 2,000 spare logins a second (illustrative) and a 25% open rate, the gateway sends about 8,000 pushes a second, so 3.1 million go in about 6.5 minutes instead of four, and the token service never sees a cliff. Spread over 15 minutes, it is a non-event.
3. **Reduce the work per open.** Show the balance from a short-lived, signed balance snapshot on refresh, and let customers with biometric sign-in use refresh grants rather than full logins.
4. **Guardrail.** A bank-wide standard: no campaign over 100,000 recipients (illustrative threshold) without a slot on the peak calendar and gateway pacing. Payday, salary and tax dates are protected windows. The token service publishes its headroom as a metric the gateway reads.

**Who decides and how you measure.** The digital channels design authority owns the standard; the notification platform owner enforces it in code, not by email. Fund the gateway as a platform capability. Success is two numbers per quarter: login p99 during campaigns stays within 1.5 times normal, and self-inflicted incidents fall to zero.

**3. Key trade-offs**

- Pacing delays the last customer's push by minutes. For "salary arrived" that is fine; for fraud alerts it is not, so fraud and security messages get their own priority lane, outside campaign pacing.
- A central gateway is a new shared dependency. Run it zone-redundant and let it fail open for security alerts only.
- Fourteen teams lose some autonomy. Give them self-service slot booking so it feels like a calendar, not a committee.

**Where this stops working:** if the trigger is outside the bank's control (a news story, a competitor outage), pacing has nothing to pace. Then the token service needs its own admission control and priority shedding, sized for the surge.

**Edge cases and exceptions:**

- **Operating-system push batching.** Platform push services may deliver late or in bursts, so a paced send can still arrive clumped. Measure opens, not sends, and let the gateway slow down when the open curve overshoots.
- **Time-zone fan-out.** A "06:00 local" campaign for customers abroad fires several waves. Treat each wave as its own budget.
- **Retry storms from old app versions.** Clients that ignore the server's retry delay keep hammering. Throttle them by app version at the gateway and force an upgrade for versions that are too old.

#### Follow-up question and quick answer

> **Follow-up:** The marketing director says pacing will cost engagement because later pushes get fewer opens. How do you answer?
>
> **Quick answer:** Show the numbers: 22% of logins failed, so the four-minute blast cost more engagement than any pacing could. Offer a fair test: pace half the audience over 15 minutes and compare opens and successful logins. Engagement that ends in an error screen is negative engagement.

> 🔗 **Go deeper:** [Q101. A shared token service takes down 300 applications](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications) · [Q70. Breaking-news pushes that arrive 40 minutes late](#perf-m02/h-q70-breaking-news-pushes-that-arrive-40-minutes-late) · [The first 15 minutes](#sre-incident-command/h-the-first-15-minutes)

### Q455. Nineteen hundred promotions stall add-to-basket

> **Scenario.** At 08:00 a fashion retailer's spring sale goes live with 1,900 active promotions, against about 200 on a normal day. By 08:02 the pricing service is evaluating every basket against every rule, its CPU is at 97% and add-to-basket p99 has climbed from 180 ms to 5 s. By 08:06 traffic is exactly as forecast, but conversion is half the plan. What do you switch off or cache right now, and how do you redesign promotion evaluation and peak testing afterwards?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the sale brought exactly the shoppers the retailer expected, but each "add to basket" click now takes up to five seconds, so half of them give up. The cause is not the crowd; it is that the price calculator checks every basket against nearly ten times more discount rules than usual. The capacity plan counted shoppers, not rules.

**The everyday analogy:** a supermarket cashier who, for every item scanned, reads through a binder of every coupon the shop has ever printed. On a normal day the binder has 200 pages and the queue moves. On sale day it has 1,900 pages and the same number of customers queue out of the door. A good cashier looks only at the coupon page for that brand. Where the analogy breaks: a slow cashier only slows their own lane, while a pricing service at 97% CPU slows every lane at once.

#### Architectural answer

**1. Root cause / core challenge**

The work per request grew, not the number of requests. If evaluation is a loop over all active rules, cost per basket scales with the rule count: 1,900 ÷ 200 = **9.5 times** more work per evaluation at the same traffic. A service that ran at about 10% CPU on a normal peak now needs about 95%, which matches what you see.

At 97% utilisation, queueing does the rest. In a simple single-queue model, waiting time grows with ρ ÷ (1 − ρ): at 50% busy that factor is 1; at 97% it is about **32**. So a 180 ms call becomes seconds, and p99 hits 5 s while the average still looks only "slow". Add-to-basket is the most conversion-sensitive click in the funnel, so a 5 s p99 halves conversion even though nothing has "failed".

The load test missed it because it ran against a normal-day promotion set of 200 rules. Traffic shape was tested; data shape was not.

**How to prove it:** a CPU profile (flame graph) of one pricing pod showing most time in the rule-matching loop; a plot of evaluation time per basket against rules evaluated; and a replay of 1,000 real baskets against 200 versus 1,900 rules in a test environment.

**2. Production architectural fix**

1. **First 15 minutes: protect add-to-basket.**
   - **Decouple the click from the full evaluation.** Behind a feature flag, add-to-basket returns the item's list or markdown price and a "savings calculated at basket" note. Full promotion evaluation runs when the basket page opens, and again at checkout, where it must be exact.
   - **Bake simple markdowns into the price book.** In most fashion sales the majority of rules are "20% off this line". Those are prices, not promotions; publish them as sale prices and deactivate the rules. Going from 1,900 to a few hundred cross-item rules cuts CPU at once.
   - **Memoise evaluation** by basket contents plus promotion-set version, so a basket that hasn't changed is never re-evaluated.
   - **Scale out the pricing service.** It is CPU-bound and stateless, so horizontal scale helps here, unlike a database-bound service.
2. **Durable fix: evaluate only candidate rules.**
   - Build an **inverted index** when promotions are published: SKU, category and brand to the rule IDs that can apply. Each basket line looks up its candidates, typically a handful, and the evaluator runs only those. Cost now grows with basket size, not with catalogue-wide rule count.
   - Compile rules once per version into an in-memory decision structure, versioned and swapped atomically.
   - Re-evaluate incrementally: adding one item re-checks only rules touching that item, plus basket-level thresholds.
3. **Guardrail: peak testing with production data shape.**
   - Every peak load test runs against a copy of the **actual** promotion set scheduled for that day, frozen 48 hours before go-live.
   - Promotion count and rule complexity are capacity dimensions with a budget, for example CPU milliseconds per evaluation at p99.
   - The promotion tool warns, and requires a performance sign-off, when active rules exceed the tested set.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Deferred evaluation at add-to-basket | Instant relief | Shoppers see savings one step later |
| Markdowns as prices | Large CPU cut | Merchandising must change how they publish |
| Rule index | Cost scales with basket, not rules | Index build and versioning to own and test |
| Real-data peak tests | Finds this before customers do | Test environments need production-like config |

**Where this stops working:** when most rules are basket-level ("spend 100, get 20 off", "any 3 for 2" across categories), the index returns most rules for every basket. Then you need rule-conflict limits and a cap on stackable promotions, which is a merchandising decision, not a code one.

**Edge cases and exceptions:**

- **Displayed price versus checkout price.** If the deferred estimate differs from the final price, consumer-protection rules may bite. Never show a lower price than checkout will charge; show "savings calculated at basket" instead of a guess.
- **Promotion edits mid-sale.** A version swap invalidates every memoised result at once and recreates the spike. Pre-compute the new version in the background and roll the switch across pods with jitter.
- **Exclusion rules.** "Not valid with any other offer" must be in the index too, or a candidate-only evaluation will stack discounts the full loop would have blocked.

#### Follow-up question and quick answer

> **Follow-up:** Merchandising wants 4,000 promotions next season. What do you commit to?
>
> **Quick answer:** Commit to a measured budget, not a count: for example, p99 evaluation under 20 ms with the planned rule set and a realistic basket mix, proven in the load test 48 hours before go-live. With the rule index, rule count barely matters; basket-level and stackable rules do, so cap those.

> 🔗 **Go deeper:** [Q167. Uniform test data misses merchant hot rows](#perf-m04/h-q167-uniform-test-data-misses-merchant-hot-rows) · [Q66. Random shedding drops checkouts but keeps recommendations](#perf-m02/h-q66-random-shedding-drops-checkouts-but-keeps-recommendations)

### Q456. Broadcaster share turns one comment thread hot

> **Scenario.** At 21:14 a national broadcaster shares a post from an unknown account on a social network. By 21:18 the post draws 9,000 views a second, and each view loads the top 50 comments, sorted by likes, from a thread that grows by 300 comments a second. By 21:22 the comments database is at 96% CPU and comment loads on every other post have slowed from 120 ms to 3 s. What do you do now to protect everyone else, and how do you handle hot threads by design afterwards?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** one post went viral in minutes, and every viewer asks the database the same question: "what are the 50 most-liked comments right now?" The database answers it 9,000 times a second, while the answer keeps changing, so it has no time left for anyone else's comments. Millions of people who never saw the viral post now have a slow app.

**The everyday analogy:** a busy railway enquiry counter where a famous train is late, and every passenger asks the clerk to re-read the whole platform list and tell them the top 50 updates. The clerk spends all day on one train, and people asking about other trains wait. The fix is a big board refreshed every few seconds that everyone reads. Where the analogy breaks: the board can be a few seconds stale for comments, but for a balance or a stock count "a few seconds stale" might be wrong, so this trick suits ranking, not money.

#### Architectural answer

**1. Root cause / core challenge**

The read is expensive and identical. "Top 50 by likes" on a thread that grows by 300 comments a second means each query either sorts a growing set or walks an index on likes that changes with every like. Four minutes in, the thread already has about 300 × 240 = **72,000 comments**, so each sort costs more every second.

At 9,000 views a second, the database runs about **9,000 near-identical queries a second** for one post. They all land on the same partition and the same hot rows, which also take a write stream of comments and likes. That is a hot key with read and write contention on the same data.

Every other post shares that database, so the CPU spent on one thread becomes queueing for all of them: 120 ms becomes 3 s because the database is at 96% CPU, not because their own queries got harder.

**How to prove it:** the database's top queries by CPU show one query shape with one post ID dominating. A per-post request-rate metric (or the top-K hot keys from logs) names the post. Latency for other posts tracks database CPU, not their own query plans.

**Worked example:** with a 2-second cache per post and single-flight on each of 60 comment-service pods (illustrative), the database sees at most 60 ÷ 2 = 30 queries a second for this post instead of 9,000: a **300-fold** cut.

**2. Production architectural fix**

1. **First 15 minutes: protect everyone else.**
   - **Cache the hot answer.** Turn on a per-post top-comments cache with a 2 to 5 second TTL and request coalescing (single-flight), so one pod issues one query per TTL per post and other callers wait for it. If you have a feature flag for "hot post mode", flip it for this post ID.
   - **Bulkhead the hot post.** Cap concurrent database queries for any single post ID (for example 10 per pod, illustrative). Excess requests get the cached or a slightly older answer, never a new query.
   - **Shrink the work.** Serve top 20, not 50, for this post, and load more on scroll.
   - **Batch the likes.** Buffer like increments for this post and apply them once a second, so ranking updates don't fight the reads.
2. **Durable fix: hot threads are a mode, not an accident.**
   - **Detect.** A streaming top-K over per-post request rates promotes any post above a threshold (say 500 views a second, illustrative) into hot mode automatically, within seconds.
   - **Precompute.** In hot mode, a stream processor keeps a materialised "top N by likes" per post in an in-memory sorted set (for example Azure Managed Redis), updated from the comment and like event streams every second. Reads never touch the comments database.
   - **Serve from the edge where possible.** Top comments for a public post are the same for every anonymous viewer, so a 2 to 5 second CDN cache works for logged-out traffic.
   - **Isolate.** Put per-post concurrency limits in the comment service permanently, so no single key can take more than a set share of database capacity.
3. **Guardrail.** Load-test a synthetic viral post every quarter: one key at 10,000 reads a second plus 500 writes a second. Alert on any single key above a set share of database CPU.

**3. Key trade-offs**

- Ranking is a few seconds stale. Users rarely notice; a comment author may not see their own comment rise at once. Show the author's own comment from their session, not the cache.
- Hot mode adds a stream processor and a sorted-set store to run. The bulkhead alone is simple and buys most of the protection.
- Per-post limits mean a hot post can show slightly older data under extreme load. That is the point.

**Where this stops working:** if comment order must be exact and personal (ranked per viewer by friends and affinity), a shared top-50 cache no longer applies. Then precompute a shared candidate set and rank per viewer in memory, which moves the cost from the database to the ranking tier.

**Edge cases and exceptions:**

- **Deleted or abusive comments.** A cached top-50 can show a comment moderation has just removed. Make moderation write a tombstone that the read path filters, or purge that post's key on removal.
- **Hot-mode flapping.** A post crossing the threshold repeatedly switches modes and rebuilds the set each time. Use hysteresis: enter at 500 views a second, leave below 100 for ten minutes.
- **Coalescing waits on a slow query.** If the single query takes 3 s, every waiting caller waits 3 s. Serve the previous answer while one caller refreshes (stale-while-revalidate).

#### Follow-up question and quick answer

> **Follow-up:** The viral post's author is a brand-new account in a different shard from most celebrities. Does that change your design?
>
> **Quick answer:** No: detect hot keys by observed traffic, not by follower count or account type. Viral posts from unknown accounts are exactly the ones a celebrity list will miss. The top-K detector and per-key limits don't care who the author is.

> 🔗 **Go deeper:** [9. Failure mode 4: hot keys](#sd-caching/h-9-failure-mode-4-hot-keys) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [20:10: the hot partition](#db-cosmos-partitioning/h-20-10-the-hot-partition)

### Q457. Tax-year deadline floods a shared mainframe gateway

> **Scenario.** At 16:30 on the last day of the tax year, a banking group's three brands see savings deposits at 14 times normal, because deposits must settle before midnight to count against this year's tax-free allowance. By 16:41 the shared mainframe payments gateway has 40,000 queued messages; by 16:50 settlement takes 25 minutes instead of 30 seconds, and each brand's director demands priority. What do you decide in the war room now, and what group-wide peak calendar and capacity rules do you put in place afterwards?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** on the last day customers can use this year's tax-free savings allowance, a rush of deposits from three brands is queuing at one shared gateway into the mainframe. Payments that normally settle in half a minute now take 25 minutes, and each brand's director wants to jump the queue. If deposits miss midnight, customers lose tax relief, and the group faces complaints and possibly redress.

**The everyday analogy:** a post office on the day before Diwali, with one counter serving three neighbourhoods' parcels. Each neighbourhood leader shouts that their parcels matter most. A sensible postmaster sorts by "must arrive by tomorrow" first, puts everything else in a back room for later, and ignores who shouts loudest. Where the analogy breaks: the postmaster can open a second counter in minutes, but a capped mainframe's capacity is a contract and a cost decision, not a door you can just open.

#### Architectural answer

**1. Root cause / core challenge**

Use Little's law to see the real throughput. A queue of 40,000 with a wait of about 25 minutes (1,500 seconds) means the gateway is draining about 40,000 ÷ 1,500 ≈ **27 messages a second**. That is the number that matters, not the 14 times multiplier.

Now check the deadline. From 16:50 to midnight is 7 hours 10 minutes, about 25,800 seconds. At 27 a second the gateway can settle about **700,000 messages** before midnight. So the deadline is at risk only if arrivals keep running above 27 a second for hours, or if non-deadline work is using the same 27 a second. That is the decision space: not "which brand first", but "which work must finish tonight".

Two further causes are structural. The gateway is first-in, first-out across all message types, so a statement batch or internal sweep waits in line beside a deadline deposit. And the group had no shared calendar, so three brands each forecast their own peak and nobody added them up against one gateway.

**How to prove it:** gateway queue depth and drain rate per minute, split by brand and by message type. The mainframe's capped capacity utilisation (at 100%). The share of queued messages that are deadline-bound deposits versus deferrable work.

**2. Production architectural fix**

1. **First 15 minutes: decide by deadline, not by brand.**
   - The incident commander announces the rule: **deadline-bound customer deposits first, whatever the brand**; then other customer payments; then everything deferrable. Brand directors are informed, not consulted, because the priority rule is about customers, not brands.
   - **Defer deferrable work.** Hold internal sweeps, statement and interest batches, and standing orders not due today in the cloud queue in front of the gateway. That frees the 27 a second for deposits.
   - **Ask compliance one question now:** do the product terms count the deposit by the time the bank **received** it, or by settlement time? If receipt time counts, record and evidence the receipt timestamp for every deposit before midnight, and the settlement queue stops being a deadline problem. Check the current rules and terms; don't assume.
   - **Request a temporary capacity uplift** on the mainframe cap if the contract allows it. The CIO and finance decide in minutes, with the cost of redress as the comparison.
   - Publish a brand-neutral status every 15 minutes: queue depth, drain rate, projected clear time.
2. **Durable fix: priority classes at the gateway.**
   - Every message carries a class: P1 deadline-bound or regulatory, P2 interactive customer, P3 bulk. The gateway serves classes by weight, with P3 paused automatically when queue age exceeds a threshold.
   - Each brand gets a **reserved share** of gateway capacity, with borrowing when others are idle. Reservations are funded: a brand pays for what it reserves, which stops over-claiming.
3. **Guardrail: one group peak calendar.**
   - Tax-year end, paydays, bank holidays, rate decisions and product launches sit on one calendar owned by the group capacity manager. Each brand files a forecast eight weeks out; the platform adds them up against the mainframe cap and books uplift or defers batch.
   - Rule: on red days, no batch above P3 runs between 12:00 and midnight, and no change goes to the gateway.
   - Measure: P1 settlement p99 on calendar days, and the gap between forecast and actual peak per brand.

**3. Key trade-offs**

| Decision | Gain | Cost |
|---|---|---|
| Deadline-first priority | Customers keep tax relief | Bulk work runs late tonight or tomorrow |
| Capacity uplift | Clears faster | Mainframe charges; needs contract terms |
| Reserved shares per brand | Predictable; no shouting | Idle reservations cost money |
| Group calendar | Peaks are planned | Brands must forecast and share plans |

**Where this stops working:** when deadline-bound demand alone exceeds the capped drain rate for the hours left, prioritising can't fix it. Then only more capacity, or evidencing receipt time instead of settlement time, saves the deadline, and you need that decision in the first hour, not at 23:00.

**Edge cases and exceptions:**

- **Messages that are deadline-bound but look like bulk.** A brand may batch customer deposits into one file. Classify by content, not by channel, or the file is deferred with the sweeps.
- **Retries from impatient front ends.** Duplicate deposits from customers pressing "pay" again add queue and risk double posting. Make the gateway idempotent on a payment ID before it prioritises anything.
- **Midnight in different systems.** If one brand's clock runs on UTC and another on local time, "before midnight" means two moments. Agree the legal timestamp source in advance.

#### Follow-up question and quick answer

> **Follow-up:** One brand's director says their brand reserved more capacity, so it should go first. Are they right?
>
> **Quick answer:** On a normal day, reservations decide shares. In a declared incident, the customer-harm rule overrides them: a deadline deposit from any brand beats a non-deadline payment from the reserving brand. Write that override into the capacity rules now, so the war room never argues about it again.

> 🔗 **Go deeper:** [Q160. Payday queue exposes unowned shared bottlenecks](#perf-m04/h-q160-payday-queue-exposes-unowned-shared-bottlenecks) · [Q225. Mainframe session budget across 70 cloud services](#perf-m05/h-q225-mainframe-session-budget-across-70-cloud-services) · [Q77. Twelve gateway units disagree about a sick mainframe](#perf-m02/h-q77-twelve-gateway-units-disagree-about-a-sick-mainframe)

### Q458. Black Friday bridge of 140 people cannot decide

> **Scenario.** At 00:00 a retail group opens Black Friday across 18 brands. By 00:07 checkout errors reach 9%. By 00:25 they are still at 9%: 140 people are on one call, four teams each show a green dashboard for their own service, nobody can say which component is saturated, and rolling back the evening's pricing release needs approval from three vice-presidents. How do you take control of the incident in the next five minutes, and what peak-day operating model, signals and decision rights do you set up before the next peak?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** on the biggest sales night of the year, almost one checkout in ten fails, and after 25 minutes nobody has done anything about it. Everyone is on the call, every team says "not us", and the one obvious lever, undoing the evening's release, is waiting for three executives. The incident is long because the organisation cannot decide, not because the fault is hard.

**The everyday analogy:** a wedding hall where the lights keep tripping, and 140 relatives crowd into the fuse room, each holding a torch on the one switch they brought. Nobody is in charge, and the electrician who installed new fairy lights that evening needs three uncles to agree before unplugging them. A good wedding planner clears the room, names one person to decide, and unplugs the new lights first because it is cheap to plug them back in. Where the analogy breaks: a hall has one fuse board, while a checkout has dozens of shared components, so you also need a map of who depends on whom.

#### Architectural answer

**1. Root cause / core challenge**

Three gaps, none technical at first.

- **No command.** With 140 people on one bridge, speaking time alone makes decisions impossible: if 20 people speak for a minute each, that is 20 minutes gone, which is roughly what happened.
- **Component signals, not journey signals.** Each team's dashboard shows its own error rate and average latency. A checkout that fails at 9% can do so while every component is "green", because the fault sits **between** them: a saturated shared connection pool, a gateway concurrency limit, a timeout shorter than a dependency's p99, or the pricing release adding a call per line. Averages hide saturation; nobody is watching utilisation of shared resources.
- **Decision rights that don't fit the clock.** A rollback is the cheapest reversible lever, and the timeline points at the evening's release, yet it needs three approvals at midnight.

**Worked example:** 140 people × 25 minutes is about 58 person-hours of senior time spent listening, while 9% of checkouts fail every minute. Eight people per breakout bridge and five leads on the command bridge would have made the first decision within minutes.

**How to prove the technical cause:** a distributed-trace query for failed checkouts grouped by the first span with an error or timeout, and a saturation view (pool in-use against maximum, queue depth, CPU throttling) for every shared component on the checkout path.

```mermaid
flowchart TB
  IC["Incident commander<br/>one voice, decides"]
  OPS["Operations lead"]
  COM["Comms lead"]
  SCR["Scribe"]
  subgraph work["Breakout bridges, max 8 people each"]
    W1["Checkout and payments"]
    W2["Pricing release"]
    W3["Shared platform:<br/>gateway, pools, database"]
  end
  IC --> OPS
  IC --> COM
  IC --> SCR
  OPS --> W1
  OPS --> W2
  OPS --> W3
```

**2. Production architectural fix**

1. **First 15 minutes, starting in the first five: take command and protect checkout.**
   - Say on the bridge: "I'm the incident commander. Everyone who isn't a lead, please drop to your team's breakout bridge." Name an operations lead, a comms lead and a scribe. Three breakouts: checkout and payments, pricing release, shared platform. Leads report every ten minutes.
   - **One signal:** checkout success rate by step and by brand, from traces, not component dashboards. Ask each team for one thing only: "show me saturation", not "show me errors".
   - **Roll back the pricing release now.** The timeline correlates, the rollback is reversible and cheap, and holding it costs about 9% of orders a minute. Call the single accountable executive on duty and get a yes within two minutes; record it. If errors don't move within ten minutes of rollback, you have ruled out one cause at low cost.
   - Meanwhile, shed optional work on the checkout path: recommendations, loyalty look-ups, address enrichment.
2. **Durable fix: a peak-day operating model.**
   - **Roles.** A named peak commander and deputies per shift, trained and rehearsed, with authority written down.
   - **Decision rights.** During a declared peak window, the incident commander may roll back any release made in the previous 24 hours, and switch any feature flag marked "sheddable", without further approval. Executives are informed, not asked.
   - **Signals.** A journey dashboard per brand: success rate and p99 for browse, add-to-basket, checkout and payment, with error-budget burn-rate alerts. A saturation board for every shared component. Ownership of every shared component on the checkout path is named.
   - **Change policy.** A change freeze from 72 hours before peak; any exception needs a tested rollback.
3. **Guardrail.** Two game days before each peak: one technical (inject a saturated pool and watch whether the board shows it), one organisational (run the bridge, time the first decision). Success: decision to mitigate within 10 minutes of a journey alert.

**3. Key trade-offs**

- Pre-delegated rollback can undo a release that wasn't guilty. That costs a feature for one night; a 9% checkout failure costs far more.
- Breakout bridges can hide useful chatter. Leads must report, and the scribe's timeline must be public to all bridges.
- A freeze delays genuine fixes. Allow an emergency change path through the peak commander.

**Where this stops working:** if the fault is in a third party (payment provider, fraud vendor), rollback and internal saturation boards won't find it. You then need per-dependency success-rate signals and a pre-agreed switch to the backup provider.

**Edge cases and exceptions:**

- **Rollback that can't roll back.** If the pricing release migrated data or changed a cache format, the old code may fail on new data. Every peak-window release needs an expand-and-contract design so rollback is safe.
- **18 brands, one bad brand.** If one brand's checkout fails and seventeen are fine, a group-wide rollback may harm the healthy ones. Slice the journey signal by brand before deciding.
- **The commander is wrong.** A blameless review should test the decision process, not the person. Record the facts known at each decision point, so reviewers judge the decision on what was known.

#### Follow-up question and quick answer

> **Follow-up:** The three vice-presidents object that pre-delegated rollback removes their control over revenue-critical releases. How do you win them over?
>
> **Quick answer:** Give them control before the peak, not during it: they approve the list of releases eligible for instant rollback and the thresholds that trigger it. Show the cost of the 25-minute delay in lost orders. Control moves from approving in the moment to approving the rule.

> 🔗 **Go deeper:** [The four roles](#sre-incident-command/h-the-four-roles) · [War-room etiquette](#sre-incident-command/h-war-room-etiquette) · [Q183. Nine hundred APIs with no shared definition of fast](#perf-m04/h-q183-nine-hundred-apis-with-no-shared-definition-of-fast)

### Q459. Surprise album drop overwhelms the licence service

> **Scenario.** At 00:00 a superstar releases a surprise album on a social music-sharing app. By 00:02 play starts are 25 times normal and every play needs a DRM licence. The CDN serves the audio easily, but by 00:05 licence p99 is 4 s and 30% of plays fail, so users retry and add more load. The licence service was sized for average evenings. What do you do in the next 15 minutes, and how do you change licence issuance and capacity planning for the next unannounced release?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a famous artist dropped an album without warning, and millions of fans pressed play at once. The music files are fine, because a content delivery network serves them, but every song also needs a small digital key that proves the listener may play it, and the service that hands out keys can't keep up. Fans who hit an error press play again, which makes it worse.

**The everyday analogy:** a cinema with a huge hall and one ticket window. A surprise premiere fills the foyer; the hall has seats for all, but every person needs a ticket stamp, and people turned away rejoin the back of the queue. A smart manager sells one ticket for the whole triple bill instead of one per film. Where the analogy breaks: cinema-goers who are turned away wait in line, but apps retry automatically in milliseconds, so a cinema queue grows slowly while a retry storm grows almost instantly.

#### Architectural answer

**1. Root cause / core challenge**

The licence service is the only per-play, per-user, uncacheable step on the playback path. The CDN absorbs 25 times more audio because audio is identical for everyone; licences are personal, so the CDN can't help.

Two multipliers stack:

- **Retry amplification.** With 30% of requests failing and clients retrying up to three times immediately, offered load is 1 + 0.3 + 0.09 + 0.027 ≈ **1.42 times** the 25 times surge: about **35 times** normal.
- **Concurrency growth.** By Little's law, requests in flight = rate × time. At 35 times the rate and a p99 of 4 s instead of, say, 100 ms (illustrative), in-flight requests grow by roughly 35 × 40 = **1,400 times**. Thread pools, connection pools and the key-store client all saturate, so latency rises further. That is a metastable loop: even if fans stopped arriving, the retries alone would keep the service overloaded.

Also check the licence design. If the app requests a licence **per track** and pre-fetches licences for the next tracks, an album play generates many licence calls per listener.

**How to prove it:** licence requests per second split by first attempt and retry (a retry header or attempt counter), per-track versus per-session calls, and pool saturation metrics on the licence service.

**2. Production architectural fix**

1. **First 15 minutes: stop the retry loop and protect first plays.**
   - **Admission control with a server retry delay.** At the licence front door, cap concurrency to what the service handles at healthy latency. Reject the excess immediately with a 503 and a randomised retry delay (for example 5 to 30 seconds). A cheap, fast rejection beats a slow failure.
   - **Prioritise the first play over pre-fetch.** Drop or delay pre-fetch licence requests for upcoming tracks; a fan waiting for track 1 matters more than track 7.
   - **Extend validity.** Turn up the licence duration for this release so each listener needs fewer renewals tonight, within what the rights holders allow.
   - **Scale out** the stateless licence tier, after admission control, so new instances aren't swamped while warming.
2. **Durable fix: fewer, cheaper licences.**
   - **One licence per listener per release, not per track.** If the content keys allow it, return the keys for the whole album in one response. This alone cuts licence calls by the track count.
   - **Issue at entitlement time.** When a listener opens the album page, request the licence in the background, before they press play.
   - **Client discipline.** Exponential back-off with full jitter, a cap on attempts, and honouring the server's retry delay. A remote kill switch can disable pre-fetch for everyone.
   - **Keep issuance local and fast.** Licence signing should use in-memory or locally cached key material refreshed in the background, not a remote key-vault call per licence.
3. **Guardrail: plan for the surprise, not the evening.** Size licence capacity for the highest play-start surge seen in the last year multiplied by a safety factor, plus a load test that replays a 25 times step with 30% injected failures, to prove the system recovers rather than spirals.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fast 503 with retry delay | Breaks the loop in minutes | Some fans wait 5 to 30 seconds |
| Album-level licence | Many times fewer calls | Rights holders and DRM vendor must agree |
| Longer validity | Fewer renewals | Slower revocation if an account is abused |
| Peak-sized capacity | No incident | Idle capacity most evenings |

**Where this stops working:** if rights holders insist on per-track keys with short licence lifetimes, album-level licences are off the table. Then the licence tier itself must scale out within seconds, which means pre-provisioned warm capacity sized for surprise drops.

**Edge cases and exceptions:**

- **Offline downloads.** Fans who download the album request long-lived licences in bulk; a "download all" button can be worse than play. Rate-limit downloads per user separately from play.
- **Different DRM systems per platform.** Phones and browsers may use different DRM systems with different licence servers, so one platform can fail while another is fine. Watch success per platform, not overall.
- **Hiding the error.** A client that shows "playing" while waiting for a licence leads to silent skips. Show a short "getting ready" state so users don't tap again.

#### Follow-up question and quick answer

> **Follow-up:** Product asks whether you can just cache licences at the CDN like the audio. Why not?
>
> **Quick answer:** A licence is bound to a user and device and carries rights rules, so a shared cached copy would let anyone play with someone else's licence. What you can push to the edge is the cheap part: authentication of the request and a fast rejection when the origin is full. The licence itself stays personal.

> 🔗 **Go deeper:** [Pattern: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter) · [Q239. Retry amplification across five layers](#sa-m05/h-q239-retry-amplification-across-five-layers) · [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm)

### Q460. Rate shock overloads a shared pricing service

> **Scenario.** At 12:00 a central bank announces a surprise rate cut. By 12:03 a banking group's mortgage-switch, savings and brokerage apps across four brands see 15 times normal traffic, all calling one shared rates and pricing service. By 12:08 its p99 is 5 s, and brokerage order entry, which needs a price for every pre-trade check, starts timing out while customers are only browsing mortgage rates. What do you prioritise right now, and how do you govern priority on shared services before the next market shock?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a surprise rate cut sent customers rushing to check mortgage and savings rates. All of those look-ups hit one shared pricing service, which is also used to approve share trades. Now trades fail at exactly the moment markets move, because people browsing mortgage rates are using up the same capacity.

**The everyday analogy:** a hospital pharmacy that serves both the emergency ward and a long queue of outpatients picking up repeat prescriptions. After a big local accident, the emergency orders wait behind outpatients, because the pharmacy serves in arrival order. A good hospital runs a separate emergency hatch. Where the analogy breaks: outpatients still need their medicine, but browsing customers can happily read a rate that is a minute old, which makes them far easier to serve.

#### Architectural answer

**1. Root cause / core challenge**

The shared service treats all callers alike. Brokerage pre-trade checks are latency-critical and have a hard timeout; mortgage browsing is not, but outnumbers it.

Illustrative numbers show why. Say the service runs normally at load N, of which brokerage is 10%, and it can handle 4N. At 15 times traffic, offered load is 15N; brokerage alone is 1.5N, well within capacity. But first-come, first-served means every caller sees the same queue, so brokerage sees the same 5 s p99 as browsing, and its pre-trade timeout fails.

The data itself changed **once**, at 12:00. Every browsing call recomputes or fetches a rate table that is identical for thousands of customers. Most of the load is avoidable.

The governance gap: nobody ever classified the service's consumers by criticality, so there was no lever to pull other than "scale up and hope".

**How to prove it:** request rate and p99 split by calling application (client ID or subscription key) and operation, showing browsing dominating volume while brokerage timeouts rise; and the cache-hit ratio (probably near zero) for rate-table reads.

**2. Production architectural fix**

1. **First 15 minutes: protect brokerage.**
   - **Route by caller.** At the API gateway, send brokerage calls to a dedicated instance group of the pricing service (a deployment that already exists or can be cloned from the same image), so they no longer share a queue.
   - **Rate-limit browsing per consumer.** In Azure API Management, `rate-limit-by-key` with a counter key per calling app caps mortgage and savings browsing and returns 429 with a `Retry-After` header. Learn notes the counters are tracked per gateway and are never exact, so set the limits with margin.
   - **Serve browsing from cache.** Publish the new rate tables once as a versioned, read-only document and serve browsing from a 30 to 60 second cache. That turns thousands of computations a second into one.
2. **Durable fix: consumer tiers on every shared service.**
   - **Classify consumers.** Tier 0: trading and payment authorisation. Tier 1: transactional customer journeys. Tier 2: browsing, quotes and analytics. Each consumer is registered in the API catalogue with a tier and a quota.
   - **Reserve capacity per tier.** Tier 0 gets its own deployment (a bulkhead), with headroom sized for a market shock. Tiers 1 and 2 share, with priority-aware shedding so tier 2 is shed first.
   - **Pass criticality on the request.** A priority header set by the gateway (not trusted from the client) lets the service shed by tier inside its own queues too.
3. **Guardrail and governance.**
   - The group's shared-services design authority approves new consumers and their tier. Tier 0 reservations are funded centrally; tier 2 consumers pay per call, which discourages chatty browsing.
   - A market-shock game day twice a year replays a 15 times step and checks that tier 0 p99 stays within its SLO.
   - Measure tier 0 p99 and timeout rate during every market event.

```xml
<!-- shape only - check the current docs -->
<rate-limit-by-key calls="2000" renewal-period="10"
  counter-key="@(context.Subscription.Id)"
  retry-after-header-name="Retry-After" />
```

**3. Key trade-offs**

- Dedicated tier 0 capacity sits partly idle on quiet days. Price it as insurance against a trading outage on a market-moving day.
- Browsing customers see rates up to a minute old. Show "rates updated at 12:00" so they trust what they see.
- Tiering creates arguments about who is tier 0. Keep tier 0 small and tied to regulatory or contractual timeouts.

**Where this stops working:** if tier 0 demand itself exceeds its reserved capacity (a market crash where everyone trades), isolation can't help. Then you need pre-trade price caching with a bounded staleness that risk and compliance sign off.

**Edge cases and exceptions:**

- **Hidden tier 0 callers.** A tier 2 app might call a tier 1 service that calls pricing, inheriting the wrong priority. Propagate the original tier through the call chain, or tag by entry journey.
- **Cache stampede at publish time.** When the new rate table lands, every cache expires at once. Publish by version and let caches swap to the new version, rather than expire.
- **Brokerage quotes need live prices, not rate tables.** If pre-trade checks need market prices that change every second, the cached-table trick doesn't apply to them; only isolation does.

#### Follow-up question and quick answer

> **Follow-up:** Each of the four brands wants its own pricing service so it never depends on the others. Do you agree?
>
> **Quick answer:** Not for the logic: one pricing model avoids four answers to the same question. Split the **deployment** by tier, not by brand, so trading is isolated from browsing in every brand, and keep one model and one rate publication.

> 🔗 **Go deeper:** [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [6. Priority: shoppers high, jobs low](#db-cosmos-partitioning/h-6-priority-shoppers-high-jobs-low) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform)

### Q461. Influencer video saturates the group ERP link

> **Scenario.** At 19:40 an influencer's video features a kettle sold by one of a retail group's smaller brands. By 19:44 that brand's traffic is 60 times normal, and every product view checks stock in an on-premises ERP across the group's shared ExpressRoute circuit. By 19:49 the circuit is at 95% and stock checks for all 12 brands have slowed from 40 ms to 1.2 s. What do you do now, and how do you stop one brand's viral moment from degrading the whole group again?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** a video made one small brand's kettle famous for an evening. Every person who looks at the kettle makes the website ask the warehouse system, over the group's private network link, "is it in stock?" The link fills up, so every brand's stock checks slow down, and shoppers on unrelated sites wait too.

**The everyday analogy:** a housing society with one lift. One flat throws a huge party, and guests ride up and down all evening. Every other resident waits for the lift, though they did nothing different. The fix is a guest list at the gate, a staircase for party traffic, and a rule that parties book the lift. Where the analogy breaks: party guests do need the lift, but most stock checks don't need the warehouse at all, because the answer barely changes from one second to the next.

#### Architectural answer

**1. Root cause / core challenge**

Browse traffic is making synchronous calls to a system of record over a shared link. Almost all of the viral brand's views are for **one product**, so thousands of identical questions a second cross the circuit and get the same answer.

Queueing on the link explains the jump for everyone. At 95% utilisation, the waiting factor ρ ÷ (1 − ρ) is about **19**, compared with about 1 at 50%. A 40 ms stock check becomes over a second because packets queue, TCP backs off and the ERP's connection pool fills, not because the ERP got slower per request. Twelve brands share that queue.

The deeper cause is a design that sends read-mostly, low-precision browse questions ("in stock?") to a transactional system across a hybrid link. A product page needs "available or not", not the exact count.

**How to prove it:** the circuit's `BitsOutPerSecond` and `EgressBandwidthUtilization` metrics (Learn lists both on the circuit resource) against stock-check request rate by brand and by SKU from the API gateway; a single SKU dominating confirms the fix.

**Worked example:** at 60 times normal traffic, with 95% of views on one SKU, a 5-second stock cache with single-flight on 40 gateway or app instances (illustrative) sends at most 40 ÷ 5 = **8 calls a second** for that SKU across the circuit, whatever the view rate.

**2. Production architectural fix**

1. **First 15 minutes: protect the other eleven brands.**
   - **Cache stock for browse.** Turn on a short stock cache (5 to 30 seconds) with request coalescing for product views, starting with the viral SKU. Show banded availability ("in stock", "low stock") rather than a count.
   - **Check exact stock only at add-to-basket and checkout.** That is where an exact answer matters.
   - **Cap the viral brand's stock calls** at the gateway per brand, so it can't take more than its share of the circuit. Excess views get the cached answer.
   - **Ask the network team about headroom.** Learn says a circuit's bandwidth can be increased without downtime if the port has capacity, but not reduced afterwards. That is a valid lever, but not the first one.
2. **Durable fix: browse never crosses the link.**
   - **Replicate stock to the cloud.** Publish stock changes from the ERP as events (change data capture or ERP outbound messages) into a cloud store or cache that product pages read. The circuit then carries changes, not questions: a few hundred stock updates a second instead of every view.
   - **Reserve the circuit for transactional calls** (reservations, orders) and give each brand a quota at the hybrid API gateway.
3. **Guardrail: group standards.**
   - No synchronous on-premises call on a browse path. Architecture review rejects new ones.
   - Hybrid-link capacity is owned by the network platform team, with per-brand budgets, alerts on `EgressBandwidthUtilization` above 70% (illustrative), and a quarterly forecast that includes "one brand at 60 times".
   - The group design authority owns these standards; brand architects own compliance. Success: no cross-brand latency incident caused by one brand's traffic.

```kusto
// shape only - check the current docs
AzureMetrics
| where ResourceProvider == "MICROSOFT.NETWORK"
| where MetricName in ("BitsOutPerSecond", "BitsInPerSecond")
| summarize avg(Average) by MetricName, bin(TimeGenerated, 1m)
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Browse stock cache | Instant relief | Rarely, a "low stock" item shows available |
| Stock replication | Link carries only changes | Event pipeline and reconciliation to own |
| Per-brand quotas | One brand can't hurt others | A viral brand gets cached answers, not live ones |
| Bigger circuit | Simple | Can't be reduced later; treats the symptom |

**Where this stops working:** for genuinely scarce stock (a limited drop of 500 units), cached availability oversells at add-to-basket. There you need a cloud-side reservation counter, owned by the cloud, with the ERP reconciled afterwards.

**Edge cases and exceptions:**

- **Stock replication lag after a delivery.** If change events stall, products show "out of stock" after a delivery. Alert on event lag and fall back to a live check, rate-limited, when lag exceeds a threshold.
- **Bots scraping stock.** Viral products attract scraping bots that hit every variant. Bot protection at the edge cuts the load before any cache.
- **Batch traffic on the same link.** If the ERP also pushes price or catalogue files over the same circuit in the evening, that batch fills the link too. Schedule bulk transfers outside trading peaks.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why not just double the circuit and avoid the replication project. What do you say?
>
> **Quick answer:** Doubling buys one more viral moment's worth of headroom, at a cost you can't take back, because circuit bandwidth can't be reduced. Replication removes the dependency entirely and also speeds up every product page by the 40 ms round trip. Do both if you must, but fund the replication as the fix.

> 🔗 **Go deeper:** [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times) · [Q152. ERP caps flash-sale reservations at 300 TPS](#perf-m03/h-q152-erp-caps-flash-sale-reservations-at-300-tps) · [ExpressRoute](#azs-networking/h-expressroute)

> **Mini-challenge:** 10:02 in the war room. A trainer brand's limited drop of 2,000 pairs went live at 10:00. The product page checks stock on every view: 12,000 views a second on one SKU, stock-service CPU at 96%, p99 up from 50 ms to 2 s, and 25% of checks failing. The app retries a failed check twice, immediately. One engineer proposes a 5-second cache with single-flight on the 30 product-page pods; the product owner says a cache will oversell. Who is right?

<details><summary>Answer</summary>

Size the fire first. With 25% failing and two immediate retries, offered load is 1 + 0.25 + 0.0625 ≈ 1.31 times, so about 15,750 checks a second, not 12,000. At 96% busy the waiting factor ρ ÷ (1 − ρ) is 0.96 ÷ 0.04 = 24, against 1 at 50%, which is how 50 ms became 2 s.

Both are right, about different questions. The product page only needs "available or not", and 5-second-old availability is fine there: the cache caps calls for that SKU at 30 ÷ 5 = 6 a second, roughly a 2,600-fold cut. But the sale itself must never trust the cache, or 2,000 pairs could become, say, 2,400 orders (illustrative).

The fix: cache the page check with single-flight, let an atomic reservation counter at add-to-basket decide who gets a pair, and swap immediate retries for jittered back-off. See [Q456](#perf-m10/h-q456-broadcaster-share-turns-one-comment-thread-hot), [Q459](#perf-m10/h-q459-surprise-album-drop-overwhelms-the-licence-service) and [Q461](#perf-m10/h-q461-influencer-video-saturates-the-group-erp-link).

</details>

## Recovery storms: thundering herds and cold restarts (Q462–Q469)

### Q462. Synchronised TTLs expire a million products at once

> **Scenario.** A marketplace warms its product cache at 03:00 every day with a six-hour TTL. At 09:00:00, as the morning peak builds, all 1.2 million keys expire together. By 09:00:20 the catalogue database receives 70,000 queries a second instead of 2,000, and by 09:01 product-page p99 has reached 4 s, with many identical queries for the same popular items running in parallel. What do you do in the next five minutes, and which changes to expiry and cache filling stop this happening every morning?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every night a job loads every product into the cache at the same moment and tells each one to expire in exactly six hours. So at 09:00, just as shoppers arrive, the whole cache empties in one second and every page asks the database at once. This will happen again tomorrow at 09:00 unless the expiry design changes.

**The everyday analogy:** a hotel breakfast buffet where staff fill every tray at 03:00 and a rule says all trays are cleared at 09:00 sharp, just as the coach parties walk in. Every guest queues at the kitchen hatch, and the chef cooks the same omelette forty times because nobody checks whether one is already on the way. Where the analogy breaks: a real chef notices the duplicate orders; a database runs every identical query in full, because each one arrives as a separate request.

#### Architectural answer

**1. Root cause / core challenge**

Two failures stack.

- **Synchronised expiry (a cache avalanche).** All keys were written within minutes of 03:00 with the same six-hour TTL, so they all expire within minutes of 09:00. The bulk warm turned a steady trickle of expiries into a cliff.
- **No request coalescing (a cache stampede).** When a popular product's key expires, every request that misses runs the same database query. 70,000 queries a second against a normal 2,000 is **35 times** the load, and many of those are duplicates.

The timing makes it worse: 09:00 is the morning peak, so the miss surge lands on top of rising traffic. At 35 times load the database queues, p99 hits 4 s, and slow responses hold keys "empty" for longer, so even more requests miss.

**How to prove it:** a histogram of remaining TTL for cached keys at 08:55 (all near zero), the database's top queries by count (the same product IDs repeated), and the cache miss rate per second, which should spike at exactly 09:00:00 every day.

**Worked example:** spread expiry with ±10% jitter on a six-hour TTL and keys expire across a 72-minute window. 1.2 million ÷ 4,320 seconds ≈ **280 expiries a second**, and most of those are cold products nobody asks for. With coalescing on 50 pods (illustrative), a hot product causes at most 50 refills, not thousands; with a distributed lock, one.

**2. Production architectural fix**

1. **First 15 minutes: refill the hot set and protect the database.**
   - **Re-warm the hot set now, popular first.** Run the warm job for the top products by traffic (say the top 50,000, illustrative) with randomised TTLs. That covers most page views in a minute or two.
   - **Limit concurrent database queries** in the catalogue service (a bulkhead of a fixed number per pod). Excess requests wait briefly for an in-flight result or get a "try again" page, rather than queueing in the database.
   - **Scale read replicas** if the database has them; it takes minutes, so it helps the tail of the incident, not the start.
2. **Durable fix: expiry and filling designed for peaks.**
   - **Jitter every TTL.** Use six hours ±10 to 20%, so expiries spread out. Apply the same jitter to the warm job's writes.
   - **Coalesce misses.** In .NET, `HybridCache` ensures only one concurrent caller per key runs the factory in each instance; Learn notes this coordination does not extend to other instances. Across 50 pods, add a short distributed lock or accept up to 50 refills per hot key.
   - **Soft expiry with background refresh.** Keep serving the cached value after its soft TTL while one caller refreshes it (stale-while-revalidate). Hard-expire only well after that.
   - **Refresh on change, not on the clock.** Product data changes when merchants edit it. Publish change events and update or remove the affected keys; the TTL becomes a safety net measured in hours, not the main freshness mechanism.
   - **Stop the bulk warm at 03:00.** Warm only the hot set after deployments or cache restarts, and let the rest fill on demand.
3. **Guardrail.** Alert when more than a set share of keys (say 5%, illustrative) would expire in any one minute, from a TTL histogram sampled hourly. Load-test the morning peak with a cold cache once a quarter.

```csharp
// shape only - check the current docs
var ttl = TimeSpan.FromHours(6) *
    (0.85 + Random.Shared.NextDouble() * 0.3);
var product = await cache.GetOrCreateAsync(
    $"product:{id}",
    async ct => await db.LoadProductAsync(id, ct),
    new HybridCacheEntryOptions { Expiration = ttl });
```

**3. Key trade-offs**

- Jitter makes some products refresh earlier than six hours: a little more database load in return for no cliff.
- Stale-while-revalidate means a shopper may see a price that is seconds or minutes old. Prices must be re-checked at basket and checkout anyway.
- Event-driven invalidation needs a reliable change feed; a lost event leaves a stale product until the TTL safety net catches it.

**Where this stops working:** if the cache itself restarts (a failover or eviction of the whole node), jitter doesn't help, because everything is empty at once. Then you need a warm standby or a gradual traffic ramp in front of the cold cache.

**Edge cases and exceptions:**

- **Negative results.** A deleted or invalid product ID misses every time and goes to the database. Cache "not found" for a short time, or bots requesting random IDs will bypass the cache.
- **Jitter on very short TTLs.** On a 10-second TTL, ±10% jitter is only a second, which doesn't spread much at high traffic. For short TTLs, rely on coalescing and background refresh instead.
- **Price changes at 09:00.** If merchants schedule price changes for 09:00, event-driven invalidation creates its own burst. Apply scheduled changes with a staggered rollout over a few minutes.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set a 24-hour TTL so it never expires during the day?
>
> **Quick answer:** That moves the cliff to the next warm-up and makes every product up to a day stale. The problem is synchronised expiry and missing coalescing, not the length of the TTL. Jitter, coalescing and change events fix it at any TTL.

> 🔗 **Go deeper:** [Stampede fixes](#sd-caching/h-stampede-fixes) · [Q518. HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod)

### Q463. Forty million apps resync the moment service returns

> **Scenario.** At 14:25 a social app's API comes back after a 25-minute regional outage. By 14:26 request rate is nine times normal: 40 million apps retry on a fixed five-second interval, and each one downloads its full timeline and unread counts instead of a delta. By 14:31 the API is failing again and the recovery is going in circles. How do you bring the service back now without it collapsing a third time, and what do you change in the client and server so the next recovery is smooth?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** after a 25-minute outage, the service came back, and every phone that had been waiting asked for everything at once. Each phone retries every five seconds, in lock-step, and downloads its whole feed instead of just what it missed. The service falls over again, the phones retry again, and the cycle repeats.

**The everyday analogy:** a toll plaza reopens after a lorry crash, and every driver who has been waiting surges forward at once. Those who don't get through in five seconds reverse and try again, honking, so the plaza never clears. A traffic officer who lets cars through one lane at a time, and tells the rest to wait ten minutes, clears it faster. Where the analogy breaks: drivers can see the queue and choose to wait, but phones can't see anything; they do exactly what their code says.

#### Architectural answer

**1. Root cause / core challenge**

This is a **metastable failure**: the system is healthy at normal load, but the recovery load itself keeps it down. Three mechanisms keep the loop going.

- **Synchronised retries.** A fixed five-second interval with no jitter keeps clients in waves. 40 million apps retrying every five seconds could offer up to 8 million requests a second; even a fraction of that is the observed nine times normal.
- **Full resync per client.** Each app downloads its full timeline and unread counts. If a full sync costs about 10 times a delta (illustrative), the backend work is roughly 9 × 10 = **90 times** a normal minute's work.
- **Cold caches.** After 25 minutes down, timeline and count caches have expired or are cold, so every request goes deeper.

So capacity that is fine for normal traffic is about two orders of magnitude short for this recovery, and every failure guarantees another wave.

**How to prove it:** request rate per second shows a sawtooth with a five-second period; requests split by "full sync" versus "delta"; cache hit ratio after recovery; and the number of distinct clients per minute (close to all 40 million).

```mermaid
flowchart LR
  A["Service returns"] --> B["40M apps retry<br/>every 5 s"]
  B --> C["Full timeline<br/>per app"]
  C --> D["Backend overload,<br/>cold caches"]
  D --> E["Errors and timeouts"]
  E --> B
  D -. "fix" .-> F["Edge admission:<br/>fast 503 with<br/>random retry delay"]
  F --> G["Admitted share<br/>ramped 10 to 100%"]
```

**2. Production architectural fix**

1. **First 15 minutes: break the loop.**
   - **Admission control at the edge.** Admit a fixed share of clients, for example by hashing user ID and admitting 10% first. Reject the rest with a 503 and a **randomised** retry delay (say 60 to 600 seconds), before authentication or any backend call, so rejection costs almost nothing.
   - **Serve a "lite sync" from the server.** A flag makes the sync endpoint return the newest 20 items and cached unread counts, not the full timeline, whatever the client asks for.
   - **Warm the caches** for admitted users before raising the share.
   - **Ramp.** Raise the admitted share in steps (10, 25, 50, 100%) every few minutes, only while p99 and error rate stay within target.
2. **Durable fix: clients that recover politely.**
   - **Retry with exponential back-off and full jitter**, capped, and always honour the server's retry delay. A fixed interval is a bug.
   - **Delta sync.** The client keeps a sync cursor and asks for "changes since cursor"; the server returns a delta, or a "too old, fetch the first page only" answer.
   - **Remote config served from a CDN**, which the server can use to tell all clients "back off for N minutes" without the API being up.
3. **Durable fix: a server that protects itself.**
   - Old app versions stay in use for months, so the server must enforce limits regardless of the client: per-user rate limits, priority shedding (posting and messaging before background refresh), and the lite-sync flag as a standard recovery mode.
   - A recovery runbook: reopen by region and by user-hash share, warm first, ramp with explicit health gates.
4. **Guardrail.** A quarterly game day that cuts a region for 20 minutes and restores it with real client behaviour simulated at scale; success is recovery to normal p99 in under 10 minutes without a second outage.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Edge admission by user hash | Stable, fast recovery | Some users wait up to 10 minutes |
| Lite sync | Cuts work per client | Users scroll to load older items |
| Delta sync | Much less work every day, not just in recovery | Cursor storage and edge cases on the server |
| Jittered back-off | No waves | Slightly slower reconnection for some users |

**Where this stops working:** if most clients are old versions that ignore retry delays and can't do delta sync, the edge has to absorb the full retry rate. Then the rejection path must be cheap enough to handle millions of requests a second, which means rejecting at the CDN or edge firewall, not at your API.

**Edge cases and exceptions:**

- **Push notifications during recovery.** A push to 40 million users saying "you have new messages" recreates the herd. Suppress non-urgent pushes until the ramp completes.
- **Hashing on user ID favours the same users every time.** If the first 10% is always the same hash range, the same users always recover first. Rotate the hash salt per incident.
- **Cursor expiry.** If the outage outlasts the change-log retention, delta sync can't serve a delta. Return "first page only", never a full history.

#### Follow-up question and quick answer

> **Follow-up:** Why not just scale the API to nine times normal before reopening?
>
> **Quick answer:** Nine times the requests is about 90 times the work with full syncs and cold caches, and the datastores behind the API usually can't scale that fast. Scaling helps after you have reduced work per request and controlled who comes back. Admission and lite sync first; scale second.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [Q445. Fourteen million duplicate pushes after a failover](#perf-m09/h-q445-fourteen-million-duplicate-pushes-after-a-failover)

### Q464. Stand-in replay crowds out live card authorisations

> **Scenario.** At 11:00 a card issuer loses its link to the processor and stand-in processing approves small transactions offline. At 11:12 the link returns, and the stand-in system forwards all 1.1 million stored transactions at full speed for posting. By 11:14 live authorisation p99 has risen from 90 ms to 1.6 s, because replay and live traffic share the same ledger writes, and some authorisations near the scheme timeout are declined. What do you do now, and how should replay be designed afterwards?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** for twelve minutes, card payments were approved by a backup system that stored them to post later. When the link came back, the backup system sent all 1.1 million stored payments at once, and they compete with new card payments for the same ledger. New payments now take so long that some are declined at the till, so customers are turned away by the clean-up from an outage that had already ended.

**The everyday analogy:** a railway parcel office that took parcels on paper during a computer failure. When the system returns, the clerk keys in all the paper slips at the only counter, while passengers with tickets to buy queue behind the pile. Sensible clerks key slips in a back room and serve the counter first. Where the analogy breaks: the paper slips aren't urgent, but the stand-in payments do matter, because until they post, customers' balances look higher than they really are.

#### Architectural answer

**1. Root cause / core challenge**

Replay was designed for correctness, not for sharing. It sends every stored transaction as fast as the link allows, into the same ledger write path, with the same priority as live authorisations.

Live authorisations have a hard deadline: the card scheme's timeout. When ledger writes queue behind replay, live p99 rises from 90 ms to 1.6 s, and those that cross the timeout are declined or stood in again. Each such decline is a customer turned away.

Arithmetic shows replay doesn't need full speed. 1.1 million transactions at 1,000 a second takes about **18 minutes**; at 500 a second, about **37 minutes**. Postings for stand-in approvals can arrive minutes later without harm, provided the customer's **available balance** already reflects them.

That is the subtle part: while stand-in transactions are unposted, available balances are overstated, so live authorisations might approve spend the customer can't afford. So "pause replay" alone trades latency for credit risk.

**How to prove it:** live authorisation p99 and ledger write queue depth plotted against replay rate; ledger lock waits split by source (live versus replay); declines with a timeout reason code since 11:12.

```mermaid
sequenceDiagram
  participant SI as Stand-in store
  participant RC as Replay controller
  participant LG as Ledger
  participant LA as Live auth
  SI->>RC: 1.1M stored transactions
  RC->>LG: memo holds in bulk, cheap
  LA->>LG: live auth, priority lane
  RC->>LG: full postings, low-priority lane
  LG-->>RC: live p99 and queue depth
  RC->>RC: raise or cut replay rate
```

**2. Production architectural fix**

1. **First 15 minutes: protect live authorisations.**
   - **Pause or throttle replay** to a low fixed rate (for example 200 a second, illustrative) at the stand-in forwarder. Live p99 should return to normal within a minute.
   - **Apply memo holds first.** If the ledger supports lightweight holds, apply holds for stand-in amounts per account in bulk: a cheaper write than a full posting, and it makes available balances correct again.
   - **Raise the replay rate stepwise** while watching live p99, aiming to finish within an hour.
2. **Durable fix: replay as a low-priority, adaptive lane.**
   - **Separate lanes into the ledger.** Live authorisations and replayed postings go through separate queues and worker pools, with live always served first and a capacity reservation for live traffic.
   - **Adaptive rate control.** The replay controller increases its rate gradually while live p99 is under target and halves it when p99 crosses a threshold (additive increase, multiplicative decrease). Replay speed becomes whatever the spare capacity is.
   - **Idempotent replay.** Each stand-in transaction carries its original ID, so a replay restarted after a crash never posts twice.
   - **Order by account, batch by account.** Group postings per account to cut lock churn on the hottest accounts, and avoid replaying a hot account in parallel with its own live traffic.
3. **Guardrail.** A test in every release: cut the processor link for 15 minutes under peak live load, restore it, and check that live p99 stays within its SLO while replay completes. Alert on live p99 rising with replay active.

**3. Key trade-offs**

- Slower replay means postings land later. Statements and dispute systems see stand-in transactions minutes later; the memo hold keeps balances correct meanwhile.
- Two lanes and a controller are more to run than "forward everything". The controller can start as a fixed rate with a manual dial.
- Memo holds must be released or converted exactly once, which needs careful reconciliation.

**Where this stops working:** if the outage is long enough that replay at spare capacity takes hours, and stand-in limits were generous, overstated balances become a real credit-risk problem. Then you need holds applied **during** the outage, from the stand-in system, not afterwards.

**Edge cases and exceptions:**

- **Live reversal of a stand-in transaction.** A refund or reversal may arrive before the original stand-in posting. The ledger must accept a reversal for an unknown original and match it later.
- **Duplicate clearing.** The scheme's clearing file may also include stand-in transactions, so posting can come from two directions. Deduplicate on the scheme's transaction identifier.
- **Hot merchant accounts.** If many stand-in transactions credit one merchant or settlement account, batching by account turns into one huge batch. Use sub-ledger buckets for those accounts.

#### Follow-up question and quick answer

> **Follow-up:** Operations wants replay finished before the end-of-day batch at 22:00. Does your adaptive controller guarantee that?
>
> **Quick answer:** Not by itself, so add a deadline: the controller computes the minimum rate needed to finish by a cutoff and alerts if live headroom is below it. In this case even 500 a second finishes in about 37 minutes, so the deadline only bites after much longer outages.

> 🔗 **Go deeper:** [The replay that caused a second outage](#messaging-failures/h-the-replay-that-caused-a-second-outage) · [Q32. Simultaneous replays starve live payment projections](#perf-m01/h-q32-simultaneous-replays-starve-live-payment-projections) · [Q466. Weekend backlog drains into a capped mainframe](#perf-m10/h-q466-weekend-backlog-drains-into-a-capped-mainframe)

### Q465. Six hundred pods fetch one snapshot and crash-loop

> **Scenario.** At 05:40, after an emergency node-pool replacement, a grocer's 600 pricing pods start together, and each downloads a 2 GB price snapshot from one storage account. By 05:46 the downloads are being throttled and take nine minutes, while liveness probes kill pods after three minutes and restart them, so no pod ever becomes ready. Stores open at 07:00 and tills need prices. What do you do in the next 30 minutes, and how do you change start-up, probes and snapshot distribution afterwards?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** after an emergency rebuild, all 600 copies of the pricing service started at once and each tried to download the same 2 GB price file. The download now takes nine minutes, but a health check kills any pod that isn't answering after three, so every pod restarts and starts the download again. Nothing ever finishes, and the tills need prices in about an hour.

**The everyday analogy:** six hundred cooks arrive at dawn and each queues at one library shelf to copy the same thick recipe book, which takes nine minutes. A manager walks round every three minutes and sends home any cook who isn't cooking yet, and a new cook joins the back of the queue. No meal is ever made. Where the analogy breaks: real cooks would share one copy, but each pod is isolated and has no idea 599 others are reading the same book.

#### Architectural answer

**1. Root cause / core challenge**

Two independent settings combine into a loop that can never succeed.

- **Download time exceeds the liveness budget.** Liveness kills after three minutes; the download takes nine. Each pod gets about a third of the file before it is killed, then starts again from zero. Restarts also go into back-off, so the next attempt starts later.
- **Everyone pulls the same object at once.** 600 × 2 GB = **1.2 TB**. To finish in nine minutes takes about 1,200 GB ÷ 540 s ≈ **2.2 GB a second** in aggregate. And the restarts mean that volume is pulled again and again.

A note on the scenario's "one storage account" claim. Learn's scalability targets page (updated December 2026) says standard accounts have no architectural limit on egress or request rate, but read targets apply **per blob**: up to 5,500 requests a second on one blob in the hot, cool and cold tiers. When one partition is overloaded, Azure Storage returns 503 Server Busy. So the throttle here is most likely the single hot blob, plus node network bandwidth, not an account-wide cap. That matters for the fix: spreading reads across copies helps, and a bigger account does not.

**How to prove it:** pod events showing liveness failures at three minutes; storage metrics for 503 responses and egress; node network throughput near its limit; and container logs showing downloads restarting at 0%.

**2. Production architectural fix**

1. **First 15 minutes: stop the loop and get some pods ready long before 07:00.**
   - **Stop the killing.** Patch the deployment to add a `startupProbe` with a budget longer than the download (for example 90 × 10 s = 15 minutes). While it runs, Kubernetes holds off liveness and readiness checks.
   - **Scale down, then up.** Reduce replicas to the number the tills need at opening (say 100, illustrative). 100 × 2 GB = 200 GB; at the same aggregate rate that is about **90 seconds** of download. Then scale up in waves of 100.
   - **Spread the hot blob.** Copy the snapshot to several blobs (or a few accounts) and point pods at them by hash of pod name, so no single blob takes all reads.
2. **Durable fix: start-up that doesn't depend on a herd.**
   - **Download once per node, not per pod.** A node-level cache (a DaemonSet or init step writing to a node-local volume) fetches the snapshot once; every pricing pod on that node reads it locally. With 40 nodes (illustrative), 40 downloads replace 600.
   - **Ship deltas.** Most prices don't change daily. A base snapshot plus a small daily delta cuts the 2 GB to megabytes on most starts.
   - **Start from the last good snapshot.** Keep the previous snapshot on a persistent or node-local disk, become ready on it, then refresh in the background, if business rules allow prices a few hours old at start-up.
   - **Readiness means "can price", liveness means "is not stuck".** Liveness never depends on the snapshot.
3. **Guardrail.** A start-up budget in the platform standard (for example ready within 5 minutes at full-fleet cold start), tested by a game day that replaces a node pool at peak, and an alert when restart counts climb across a deployment.

```yaml
# shape only - check the current docs
startupProbe:
  httpGet: { path: /startup, port: 8080 }
  periodSeconds: 10
  failureThreshold: 90   # up to 15 minutes to start
livenessProbe:
  httpGet: { path: /healthz, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3    # runs only after startup succeeds
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Startup probe | Ends the loop at once | A genuinely stuck start takes longer to detect |
| Staged scale-up | Ready pods within minutes | Less capacity at first |
| Node-level cache | Many times fewer downloads | A DaemonSet and disk space to manage |
| Delta snapshots | Small, fast starts | Base-plus-delta versioning to get right |

**Where this stops working:** if prices must be current to the minute at start-up (for example, a regulated price change at opening), a stale local snapshot is not allowed. Then the snapshot must be pushed to nodes ahead of time and verified before the pods start.

**Edge cases and exceptions:**

- **Partial downloads that look complete.** A pod killed mid-download may leave a truncated file on a shared node volume. Download to a temporary name, verify a checksum, then rename atomically.
- **Cluster autoscaler adding nodes during the herd.** New nodes start empty and join the stampede. Pre-pull the snapshot on node start, before pods are scheduled there.
- **Tills that cache prices.** If tills keep yesterday's prices offline, opening may be safe even if pods are late. Confirm that with store operations before taking risky shortcuts.

#### Follow-up question and quick answer

> **Follow-up:** Would putting the snapshot in the container image solve this?
>
> **Quick answer:** It moves the 2 GB into the image pull, which has the same herd problem across 600 pods, unless images are cached on nodes or streamed lazily. It also forces an image rebuild for every price change. Keep code in the image and data on a node cache with deltas.

> 🔗 **Go deeper:** [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Q248. Start-time standard for 400 retail container images](#perf-m05/h-q248-start-time-standard-for-400-retail-container-images) · [Q115. Slow node start-up meets a flash-sale drop](#perf-m03/h-q115-slow-node-start-up-meets-a-flash-sale-drop)

### Q466. Weekend backlog drains into a capped mainframe

> **Scenario.** At 07:00 on Monday, after a weekend mainframe upgrade, 45 cloud integration flows at a bank begin draining the 3 million requests they queued in Service Bus during the outage. Each team drains at full speed. By 07:08 the mainframe is at its capped capacity, and by 07:15 mobile balance enquiries time out at 35%. Every team says its own drain rate is reasonable. What do you do in the next hour, and what enterprise rule for post-outage catch-up do you set afterwards?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** while the bank's core computer was upgraded, 45 cloud systems saved up 3 million pieces of work for it, and on Monday each sent its pile as fast as it could. The core computer has a fixed ceiling, so customers checking balances on their phones now fail a third of the time, at the busiest hour of the week.

**The everyday analogy:** a motorway reopens after an overnight closure, and all 45 slip roads release their queued lorries at once. Each slip road's flow looks reasonable on its own, but together they jam every lane, and the ambulance can't get through. Ramp metering fixes it: lights on each slip road release one lorry every few seconds, timed by a controller that watches the main carriageway. Where the analogy breaks: a lorry that waits an hour still has to arrive, but a balance enquiry queued on Saturday is worthless now and should be thrown away, not delivered late.

#### Architectural answer

**1. Root cause / core challenge**

A shared, capped resource has 45 independent clients and **no shared admission control**. Each team sees only its own queue and its own rate. No one can see the sum.

The key point: **draining faster doesn't drain sooner**. The mainframe completes at most its cap, so extra send rate only moves the queue from Service Bus, where waiting is harmless, into the mainframe's input queues, where balance enquiries wait behind it.

**Worked example** (capacity numbers illustrative; the 3 million is the scenario's):

| Item | Rate |
|---|---|
| Mainframe cap | 2,500 requests/s |
| Live Monday traffic at 07:00 | 1,500 requests/s |
| 45 flows at "reasonable" 100/s each | 4,500 requests/s |
| Demand against the cap | 6,000 / 2,500 = 240% |

Above 100% utilisation, the queue in front of the mainframe grows by about 3,500 requests a second, so balance enquiries time out behind it. Timed-out requests often still execute, and retries add more. Even perfectly behaved, the spare capacity is 1,000 requests/s, so the backlog needs at least 3,000,000 / 1,000 = 3,000 s, about 50 minutes. Full-speed draining can't beat that; it only hurts live traffic trying.

**How to prove it:** summed Service Bus outgoing-message rates against the cap, the gateway's queue depth, and balance latency that tracks the drain rate, not live traffic.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect balances.**

1. **The incident commander pauses all 45 drains at once.** Set each queue or subscription to `ReceiveDisabled`: messages stay in storage, senders keep working, and no redeploy is needed. Within minutes the mainframe's queue empties and balances recover.

2. **Give live work priority on the mainframe.** Ask the mainframe team to put online enquiry transactions in a higher workload-manager priority than catch-up work. Check what your estate supports.
3. **Triage the backlog by value.** Stale messages, such as expired balance requests, are dead-lettered and recorded, not replayed. Money movement and regulatory postings must be delivered.

**Rest of the hour: release by priority within a budget.** Budget = cap − live − headroom = 2,500 − 1,500 − 500 = 500 requests/s. Re-enable flows one tier at a time with fixed rates; the must-deliver backlog clears in under 100 minutes with balances healthy. Faster means a temporary cap increase, with a software-charge cost; the head of core banking owns that call.

**Durable fix: a catch-up governor as a platform capability.**

- A shared token bucket in front of the gateway (for example a limiter in Azure Managed Redis, or API Management rate limits per flow), weighted by priority class.
- It adapts to live utilisation: when live load rises, catch-up shares shrink.
- The shared integration SDK honours it, with bounded `MaxConcurrentCalls` and back-off.

```mermaid
flowchart LR
  subgraph flows["45 integration flows"]
    q1["Service Bus<br/>P1 money movement"]
    q2["Service Bus<br/>P2 customer-visible"]
    q3["Service Bus<br/>P3 reporting"]
  end
  gov["Catch-up governor<br/>token bucket by priority"]
  live["Mobile balance enquiries"]
  gw["Mainframe gateway"]
  mf["Mainframe at capped capacity"]
  q1 --> gov
  q2 --> gov
  q3 --> gov
  gov -->|"budget = cap - live - headroom"| gw
  live -->|"always admitted first"| gw
  gw --> mf
```

**Guardrail: the enterprise post-outage catch-up rule.**

1. Every flow that targets a shared system of record registers a priority class, a message time-to-value and a maximum drain rate.
2. After any outage of a shared system, no flow drains on its own; the governor releases catch-up within the published budget.
3. Every planned change on a system of record includes a catch-up plan and ends early enough to drain before the business peak.
4. A quarterly game day queues an hour of traffic and replays it.

The architecture review board owns the rule; the core banking platform owner owns the budget. Success is balance p99 within SLO during every catch-up, completion against plan, and zero stale messages delivered.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Central governor | Live traffic protected; predictable catch-up | A shared component on the critical path; must itself be highly available |
| Temporary cap increase | Faster catch-up | Software charges; still needs ordering by priority |
| Dropping stale messages | Less work | Needs agreed time-to-value and audit records |

**Where this stops working:** if the backlog arrives faster than the catch-up budget can clear it, for example after a two-day outage, metering only stretches the delay. You then need extra capacity or an offload path, such as serving balance reads from a replica outside the mainframe.

**Edge cases and exceptions:**

- **Pausing mid-flight bumps delivery counts.** Messages locked when you set `ReceiveDisabled` can't be completed, so they return with a higher delivery count; repeated pauses can push some to the dead-letter queue. Watch it and resubmit afterwards.
- **Ordering across tiers.** Flows that need per-account order must use sessions and drain each session in order, whatever the tier.
- **Timed-out work may have been applied.** A request that timed out at 07:12 might have posted. Replays need idempotency keys, or customers get double postings.

#### Follow-up question and quick answer

> **Follow-up:** One team says its flow is regulatory and must finish by 09:00, so it should be exempt from the governor. What do you say?
>
> **Quick answer:** Regulatory flows get the highest priority class, so they're served first within the budget, not outside it. If that can't meet 09:00, the incident commander escalates a temporary cap increase to the head of core banking, with the cost stated. An exemption would recreate the 07:15 outage.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Q225. Mainframe session budget across 70 cloud services](#perf-m05/h-q225-mainframe-session-budget-across-70-cloud-services) · [Q464. Stand-in replay crowds out live card authorisations](#perf-m10/h-q464-stand-in-replay-crowds-out-live-card-authorisations)

### Q467. Full CDN purge sends thirty times traffic to origin

> **Scenario.** At 10:00 a short-video app finds that a bad deploy has published wrong thumbnails, and the on-call engineer purges the whole CDN cache to clear them. By 10:03 origin requests are 30 times normal, origin storage is throttling, and video start time rises from 0.8 s to 8 s worldwide, although only 2% of objects were wrong. What do you do now to recover the hit ratio and the origin, and what purge, versioning and origin-protection practices do you adopt afterwards?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a small batch of preview pictures went out wrong, and the quickest-looking fix was to wipe every copy the app keeps around the world. Now every viewer's request goes back to the one central store, which can't keep up. Videos take ten times longer to start everywhere, to fix a problem that touched one object in fifty.

**The everyday analogy:** a newsagent chain finds a misprint on 2% of its magazines and recalls every copy from every shop. Each shop then sends a van to the single printing works at the same time, and the press can't reprint fast enough, so shops stand empty. Recalling only the misprinted titles would have left 98% of the shelves full. Where the analogy breaks: a CDN shop refills automatically on the next customer request, so the queue at the printing works forms in seconds, with no van rota to slow it down.

#### Architectural answer

**1. Root cause / core challenge**

The CDN shields the origin only while it holds content. Each edge site keeps its **own** cache (Azure Front Door's caching docs say so explicitly), so a full purge makes every site miss every object separately. The origin then pays one fill per object per site, all at once.

**The arithmetic of 30 times:** if the normal hit ratio is 97% (illustrative), the origin sees 3% of requests. Thirty times that is 90% of all requests, so the effective hit ratio has fallen to about 10%. A 2% bad-object problem has been turned into a 90% miss problem.

Why video start goes from 0.8 s to 8 s:

- **The purge took video segments too.** Popular first segments are fetched by thousands of sites at once.
- **The origin throttles.** Blob Storage publishes request-rate targets per blob and per partitioned prefix (up to 5,500 reads per second on a single blob in hot, cool and cold tiers, Learn, December 2026) and answers overload with 503 Server Busy.
- **Retries amplify it,** from players and edge sites alike.
- **No stale fallback.** Front Door can sometimes serve expired content when the origin errors, but purged content is gone.

**How to prove it:** miss share by path prefix in the Front Door access log, origin request rate, the storage `Transactions` metric split by response type, and player start time by region.

**2. Production architectural fix**

**First 15 minutes: stop amplifying, protect playback.**

1. **Freeze further purges and deploys.** A second purge restarts the refill.
2. **Take thumbnails off the origin.** Playback is the valuable journey. A Front Door rule serves a small static placeholder for thumbnail paths for 30 minutes.
3. **Cut retry pressure** with the player's remote config flag for longer back-off, if it has one.
4. **Keep filled objects filled.** Set "Override always" with long durations on immutable segment routes.
5. **Spread origin load.** If the account is read-access geo-redundant, add the secondary endpoint as a second origin for immutable segments. It can lag for brand-new uploads.

Popular objects refill within minutes; the long tail over hours.

**Durable fix: make purges rare and small.**

1. **Content-addressed URLs.** Publish thumbnails as `/thumbs/{videoId}/{contentHash}.jpg`. A bad deploy is fixed by publishing new hashes; nobody requests the old objects again, and device caches are bypassed too.
2. **Targeted purge only.** The pipeline purges exactly the paths it changed. "Purge all" needs a second approver. Learn says a purge can take up to 10 minutes to reach every point of presence.
3. **Separate routes and storage accounts** for thumbnails and segments, so one can't starve the other.
4. **Origin protection.** Front Door's docs describe per-site caches and no configurable shield tier (check the current docs). If refill storms are a real risk, add a regional cache layer in front of storage, and spread hot objects across hash-prefixed names.
5. **Clients back off** with jitter and a retry cap, checked at every player release.

**Guardrail:** alert when the edge hit ratio falls 10 points in 5 minutes or origin requests exceed three times baseline. A quarterly game day purges a staging endpoint under load and times the recovery.

**3. Key trade-offs**

| Practice | Gain | Cost |
|---|---|---|
| Content-addressed URLs | No purges; instant, exact fixes | Every reference must be updated; manifests and feeds change |
| Targeted purge | Small refill | Pipeline must track changed paths |
| Regional shield cache | Origin sees one fill per region | Extra tier to run and pay for; one more hop on misses |
| Placeholder thumbnails | Origin relief in minutes | Visibly degraded feed for a while |

**Where this stops working:** if most views go to the long tail, with only a few views per object per site, every view is close to a miss anyway. Then versioning and shields help little, and the origin must be sized for miss traffic all the time.

**Edge cases and exceptions:**

- **Version in a query string, with "Ignore Query String" caching.** `thumb.jpg?v=abc123` looks versioned, but if the route ignores query strings, Front Door serves the old cached copy. Put the version in the path, or include that parameter in the cache key.
- **Purge doesn't reach devices.** A purge clears edge sites, not the app's own image cache. Users can see wrong thumbnails for the app's local cache lifetime. Only a new URL fixes that.
- **Purges are query-string agnostic.** Purging a path removes every query-string variant of it. That's fine for clearing content but surprising if variants were meant to stay cached.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn caching off for thumbnails until the bad ones are replaced?
>
> **Quick answer:** That makes every thumbnail view an origin read, which is the storm you're fighting. Serve a placeholder, fix the objects, then purge only the 2% that were wrong, or better, publish them under new URLs.

> 🔗 **Go deeper:** [Q83. Twenty-five brands and two CDNs purge at different speeds](#perf-m02/h-q83-twenty-five-brands-and-two-cdns-purge-at-different-speeds) · [Deep dive 7 · CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door) · [6. Failure mode 1: the cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd)

### Q468. Released batch backlog misses store opening

> **Scenario.** A retail group's shared job scheduler is down from 02:00 to 05:00. At 05:00 it recovers and releases all 2,400 held jobs at once, from price feeds and stock reconciliation to marketing reports for 25 brands. By 05:20 the shared data platform and warehouse are saturated, and at 06:30 store-opening stock and price files for nine brands are still not ready. What do you do in the next hour, and what catch-up and priority standards do you set for the group's batch estate afterwards?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the system that starts the group's overnight jobs stopped for three hours. When it came back, it started all 2,400 waiting jobs together, so the important ones (today's prices and stock for the shops) got the same share of the computers as marketing reports nobody reads before lunch. Shops for nine brands are about to open without correct prices or stock figures.

**The everyday analogy:** fog lifts at an airport after three hours, and the tower clears every delayed flight to take off at once. The runway can't handle them, so everything circles, including the flights carrying connecting passengers. A good tower hands out slots: connections and medical flights first, then the rest. Where the analogy breaks: a delayed flight still has to fly, but many of the 02:00 marketing reports have lost their purpose by 06:00 and can simply be skipped.

#### Architectural answer

**1. Root cause / core challenge**

The scheduler restored **work**, not **priority**. Releasing 2,400 jobs at once turns the shared platform into a processor-sharing system: every job gets a thin slice, so every job finishes late. Contention also lowers total throughput through memory spills, lock waits and warehouse query queues.

**Worked example** (shares illustrative): the night's work normally fills 02:00 to 06:00, four hours at full platform rate. Suppose the store-opening chains for all 25 brands are 15% of that work.

- **Priority order:** critical work alone needs 0.15 × 4 h = 36 minutes, so it's ready by about 05:40, even after a 05:00 start.
- **Equal sharing:** each critical chain moves at the same slow rate as everything else, so a multi-step chain (extract, reconcile, price, publish) finishes near the end of the four hours, around 09:00.
- **The window:** four hours of work starting at 05:00 can't all finish by 06:30 under any schedule. The only question is which jobs finish first.

The nine brands that missed had the longest chains.

**How to prove it:** scheduler queue length and running jobs from 05:00, warehouse queued queries, and each brand's critical-path DAG with every step's wait and run times.

**2. Production architectural fix**

**First 15 minutes: protect store opening.**

1. **Stop the herd.** Pause every job not on a store-opening path (marketing, reporting, data science) and cancel their running warehouse queries.
2. **Run the nine brands' chains first.** If the warehouse is a Synapse dedicated SQL pool, give those requests `high` workload importance so they're scheduled ahead of queued work and get lock access first. Other platforms have equivalents; check yours.
3. **Give stores a safe fallback.** The retail operations director decides whether stores open on yesterday's last-good files, with today's promotion prices as a small override file. Store teams are told before 06:45.

**Rest of the hour:** when the nine chains finish, release the remaining work in tiers with a concurrency cap. Skip reports whose output a later run will supersede.

**Durable fix: priority-aware catch-up.**

1. **Job registry.** Every job declares a tier (store-critical, finance close, analytical, best-effort), a deadline, an owner and a staleness rule ("skip if more than four hours late").
2. **Catch-up mode in the scheduler.** After an outage it computes each critical chain's latest start time, releases jobs in that order under a concurrency cap, and skips stale ones.
3. **Reserved capacity** for the store-critical tier: workload isolation in the warehouse and a dedicated compute pool on the platform.
4. **A resilient scheduler,** active-passive across zones, so an outage becomes a short failover.

```text
Catch-up after a 02:00-05:00 outage (illustrative)
05:00 |== store-critical, 9 brands ==| ready 05:40
05:40 |== remaining store-critical ==| ready 06:00
06:00 |==== finance close ====|
07:00 |======= analytical, capped =======|
      best-effort: skipped if stale
```

**Guardrail: group batch standards.**

- **Priority standard:** four tiers, each with a deadline SLO and reserved capacity. Each brand's operations director signs off its store-critical list once a year.
- **Catch-up standard:** no scheduler releases a held backlog without catch-up mode. A "scheduler down at 02:00" drill runs twice a year.
- **Capacity standard:** the data platform team forecasts critical-tier run time against data growth every quarter, with 50% headroom (illustrative) on the critical window.

The group data platform board owns the standards. Success is store files ready by 06:00 on 99.5% of days (illustrative), outage days included, with critical-chain slack tracked per brand. Reserved capacity is funded centrally, because a store opening without correct prices costs every brand.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Reserved critical capacity | Deadlines survive outages | Idle capacity most nights; shared cost |
| Skipping stale jobs | Less contention | Owners must agree staleness rules; some reports arrive later |
| Last-good fallback files | Stores open on time | Prices and stock up to a day old; reconciliation later |

**Where this stops working:** if the critical tier alone grows beyond the post-outage window, for example 90 minutes of critical work after a 05:00 recovery, ordering can't help. You must shorten the chain itself, with incremental processing or streaming price and stock updates instead of nightly files.

**Edge cases and exceptions:**

- **Hidden dependencies.** A "marketing" job may produce a lookup table that the stock chain reads. Pausing it stalls the critical chain. The registry must record data dependencies, not just job names.
- **Jobs that aren't safe to rerun.** A cancelled warehouse load that half-inserted rows can double-count when rerun. Critical jobs must be idempotent: load to staging, then swap.
- **Time-zone brands.** Brands that open earlier in another time zone have earlier deadlines. Latest-start calculations must use each brand's local opening time.

#### Follow-up question and quick answer

> **Follow-up:** Twenty-five brand directors all claim store-critical status for their marketing feeds. How do you stop tier inflation?
>
> **Quick answer:** Tie the tier to cost: store-critical capacity is charged back at a premium, and each critical job needs a named business impact signed off by the brand's operations director. Review the list yearly, and publish each brand's critical minutes so the board can see who uses the reserved window.

> 🔗 **Go deeper:** [Q61. Overnight post-trade batch meets a T+1 cutoff](#perf-m02/h-q61-overnight-post-trade-batch-meets-a-t-1-cutoff) · [Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing)

### Q469. Telemetry agents flush two hours of logs at once

> **Scenario.** At 13:00 a social media group's central log ingestion comes back after a two-hour outage. Agents on 9,000 nodes flush two hours of buffered telemetry at once. By 13:04 node network links are saturated and feed p99 is up 60%; by 13:10 some nodes evict user-facing pods under disk pressure from the agents' buffers. Observability, intended to help, is now the outage. What do you do in the next 15 minutes, and what agent and pipeline standards do you set across the group afterwards?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the central system that collects logs was down for two hours, so the log-collecting program on every server saved everything up. When the system came back, all 9,000 servers sent their saved logs at once. That flood is using the network that users' feeds need, and the saved files filled the disks, so servers started throwing out the user-facing apps to make room.

**The everyday analogy:** after a two-hour postal strike, every household in a town posts its whole backlog in the same five minutes. Delivery vans jam the roads, so the ambulance is late, and the stacks of unsent letters fill the hallways until families move their furniture into the garden. Where the analogy breaks: most old letters still matter, but most two-hour-old debug logs are worth almost nothing, so a lot of this backlog can simply be thrown away.

#### Architectural answer

**1. Root cause / core challenge**

The agents had three missing limits: no cap on **replay speed**, no cap on **buffer size** that fits the node, and no notion of **which telemetry matters**. One shared outage then synchronised 9,000 agents into the same burst.

**Worked example** (rates illustrative): a node produces 2 MB/s of telemetry. Two hours of buffer is 7,200 × 2 MB = 14.4 GB per node, about 130 TB across 9,000 nodes. If each agent replays at 100 MB/s, ingestion faces 900 GB/s against a normal 18 GB/s, 50 times its usual load. It throttles, agents retry, the buffers stop draining, and disks keep filling with new live telemetry on top.

**Why user pods are evicted instead of the agent:** the kubelet ranks eviction candidates by whether usage exceeds requests, then pod priority, then usage relative to requests. Agents usually run with a high priority class, as the Kubernetes docs suggest for DaemonSets you don't want evicted. And a buffer on a host path isn't charged to the agent at all, so the kubelet sees node disk pressure and evicts user pods instead.

**How to prove it:** node transmit bytes split by process or pod, agent buffer directory size per node, ingestion throttling responses, and kubelet eviction events naming disk pressure.

**2. Production architectural fix**

**First 15 minutes: stop the flood, protect the feed.**

1. **Push one config change to all agents:** stop backlog replay and send live data only.
2. **Cap and trim buffers now.** Set a hard buffer limit per output. In Fluent Bit, `storage.total_limit_size` discards the oldest chunks when reached; the OpenTelemetry Collector bounds its queue with `sending_queue.queue_size`. Delete debug and info backlog on nodes already under disk pressure.
3. **Keep what must be kept.** Audit and security logs are retained by policy. Move them to a separate replay path with a small, fixed rate before you delete anything else.
4. **Confirm recovery.** Once disk pressure clears, evicted pods reschedule. Check that the feed's replicas are all ready before closing the bridge.

**Durable fix: an agent and pipeline standard.**

1. **Telemetry classes.**
   - Audit and security: durable buffer, replayed oldest-first at a fixed rate.
   - Operational logs and metrics: bounded buffer, oldest discarded first.
   - Debug: no buffer at all.
2. **A resource contract for every agent.** CPU and memory limits; buffers on a dedicated volume with a hard size cap, never the node's root disk; and a network rate cap, so replay can't take more than a set share of the NIC (for example 10%, illustrative).
3. **Replay rules.** Live data always goes first. Backlog starts after a random delay of up to several minutes per node, so 9,000 agents don't start together, and backs off on throttling.
4. **A regional gateway tier.** Agents send to regional OpenTelemetry Collector gateways that buffer to Event Hubs. The gateway tier, not 9,000 nodes, absorbs an ingestion outage, and it replays at a rate the back end can take.

```yaml
# OpenTelemetry Collector exporter - shape only, check the current docs
exporters:
  otlphttp:
    endpoint: https://ingest.example.internal
    sending_queue:
      enabled: true
      num_consumers: 2        # few parallel senders: replay can't flood the NIC
      queue_size: 5000
      storage: file_storage/buffer   # persistent queue on a capped volume
    retry_on_failure:
      initial_interval: 5s
      max_interval: 60s
      max_elapsed_time: 3600s  # give up after an hour; don't retry forever
```

**Guardrail:** only the platform's Helm chart may deploy agent DaemonSets, enforced by an admission policy (Azure Policy for AKS, for example). A twice-yearly game day takes ingestion down for an hour in one region and measures user p99 throughout. The observability platform team owns the standard; the group's engineering leadership forum approves exceptions. Success means user p99 stays within SLO during any telemetry outage or replay, and agent network share stays under its cap.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Drop oldest operational logs | Nodes stay healthy | Gaps in logs for the outage window |
| Regional gateway buffer | Nodes never hold hours of data | Another tier to run; Event Hubs cost |
| Agent network cap | Users protected | Backlog takes longer to arrive |
| High agent priority | Agent survives pressure | Must be paired with hard limits, or it wins every fight |

**Where this stops working:** if the gateway tier is in the same failure domain as ingestion, both go down together and the burden lands back on the nodes. Then you need the buffer in a separate region or service, or you accept losing operational telemetry for long outages.

**Edge cases and exceptions:**

- **A buffer limit that fails the wrong way.** Some agents block the input when the buffer is full instead of dropping. Container log files then rotate unread, and you lose the newest data, not the oldest. Test what your agent does at the limit.
- **Audit logs with legal retention.** You can't drop them, so size their buffer for the longest outage you plan for, and alert at 50% full.
- **Clock-skewed replay.** Late data with old timestamps can fire stale alerts or miss evaluation windows. Mark replayed data and keep alert rules on live streams.

#### Follow-up question and quick answer

> **Follow-up:** The security team says no log may ever be dropped. How do you reconcile that with dropping the oldest operational logs?
>
> **Quick answer:** Agree classes with them. Security and audit events get a durable, separately sized path and are never dropped; operational logs are best-effort by written policy. Show the cost of making everything durable, which is sizing every node for hours of buffer, and let the risk owner choose.

> 🔗 **Go deeper:** [Deployment patterns: agent, DaemonSet and gateway](#sre-otel/h-deployment-patterns-agent-daemonset-and-gateway) · [Q11. What are the QoS classes, and who gets evicted or OOM-killed first?](#k8s-interview-tier1/h-q11-what-are-the-qos-classes-and-who-gets-evicted-or-oom-killed-first)

> **Mini-challenge:** Saturday, 11:40. The banking group's capped mainframe is back after a 40-minute outage. It completes at most 3,000 requests a second (illustrative), and live traffic is already 1,800. Queued behind it: 600,000 card stand-in approvals and 1.8 million messages from 30 other teams' flows, each planning to drain at 200 a second. The head of payments wants everything drained "at full speed to get it over with". What happens, how long must recovery take, and what do you order?

<details><summary>Answer</summary>

The plan offers 1,800 + 30 × 200 = 7,800 requests a second against a cap of 3,000: 260% utilisation. The mainframe still finishes only 3,000, so the extra 4,800 a second piles into its input queues, and live balance and card calls wait behind them. Draining faster doesn't drain sooner.

Spare capacity is 3,000 − 1,800 = 1,200 a second, so 2.4 million messages need at least 2,400,000 ÷ 1,200 = 2,000 s, about 33 minutes, whatever anyone does. Keep 400 a second as headroom and the budget is 800, so about 50 minutes.

Order beats speed. Stand-in approvals have left available balances overstated, so post them first as bulk memo holds, then as full postings, then release the 30 flows by priority tier. The standing fix is one catch-up governor for the mainframe, budget = cap − live − headroom, owned by the platform owner rather than 30 separate drain rates. See [Q464](#perf-m10/h-q464-stand-in-replay-crowds-out-live-card-authorisations), [Q466](#perf-m10/h-q466-weekend-backlog-drains-into-a-capped-mainframe) and [Q468](#perf-m10/h-q468-released-batch-backlog-misses-store-opening).

</details>

## Slow-burn degradation: leaks, growth and bloat (Q470–Q477)

### Q470. Leaking payment pods all die within five minutes

> **Scenario.** Since a release nine days ago, each pod of a payments API grows from 1.2 GB to 3.6 GB and is killed for exceeding memory about every 30 hours, with p99 rising from 80 ms to 400 ms in its last six hours. At 10:15 today, 14 of 40 pods hit the limit within five minutes, because the same deployment started them all together, and authorisation errors reach 6%. What do you do right now, and how do you find the leak and catch slow memory growth before it causes the next incident?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a software change nine days ago makes each copy of the payments service slowly use more memory until it's killed and restarted, about every 30 hours. Because the copies all started at the same moment, they now fill up and die at the same moment too. When 14 of 40 die together, the rest can't carry the load, and 6% of card payments fail.

**The everyday analogy:** forty flats in a new block all have taps fitted on the same day by the same plumber, and every tap drips at the same rate. Each flat's sink overflows every 30 hours and gets mopped, but because the taps were fitted together, a third of the flats flood in the same five minutes and the building's one maintenance team can't cope. Where the analogy breaks: a pod is "mopped" in seconds by a restart; the real damage is the lost capacity while many restart at once, not the flood itself.

#### Architectural answer

**1. Root cause / core challenge**

Two problems are stacked here.

**A slow leak.** Memory grows (3.6 − 1.2) GB over 30 hours: 2.4 GB / 30 h = **80 MB an hour** per pod. The p99 climb in the last six hours is the garbage collector working harder as the heap fills, with longer pauses on every request in flight.

**Synchronised death.** All pods started in one rollout, so they reach the limit together, and each restart resets that pod's clock, so they stay roughly in step. At 10:15:

- 14 of 40 pods down is 35% of capacity gone.
- The remaining 26 carry 40 / 26 = **1.54 times** their normal load.
- Those 26 are themselves leaky and close to their own limits, with slow GC.
- Restarting pods come back cold: JIT, connection pools and caches all warm up under load.

So errors reach 6% from a capacity cliff, not from the leak directly.

**How to prove it:** `OOMKilled` restart times per pod (look for clusters), container memory over time from Container Insights, and `dotnet-counters` on one pod.

**2. Production architectural fix**

**First 15 minutes: add headroom, then desynchronise.**

1. **Scale out** from 40 to 60 replicas if the node pools have room. That cuts load per pod and absorbs the next cluster of deaths.
2. **Roll back the release from nine days ago,** if no schema or contract change blocks it. A rollback restarts every pod, so use a small `maxSurge` and `maxUnavailable`.
3. **If you can't roll back, recycle on purpose.** Restart the pods closest to their limit one at a time, before the kernel does. With a 30-hour cycle and 40 pods, one pod every 45 minutes keeps the fleet staggered. It's a band-aid until the fix ships.
4. **Don't raise the memory limit first.** An extra 1.2 GB buys about 15 hours, but changing the limit rolls out new pods across the whole deployment within minutes, which re-synchronises the fleet.

**Find the leak.**

1. **Managed or native?** If the GC heap size in `dotnet-counters` grows with process memory, it's managed. If only process memory grows, look at native allocations: unmanaged buffers, a native library, or an `HttpClient` created per call.
2. **Diff two heap snapshots.** Compare `dotnet-gcdump` captures from one pod at about 2 and 12 hours of age by type count. Typical culprits: a static dictionary used as a cache, event handlers never unsubscribed, or an unbounded `IMemoryCache`.
3. **Narrow by change** in the release from nine days ago, and **reproduce** with a 12-hour soak test that must show flat memory after warm-up.

**Guardrail: catch the slope, not the cliff.**

- Alert on memory **slope**, not level: any pod growing by more than 20 MB an hour (illustrative) after its first hour.
- Add a soak gate to the release pipeline: eight hours at production rate, failing on a positive memory slope.
- Use canary releases that run for at least a day, so a slow leak shows before full rollout.

```kusto
// Container memory slope per pod, last 24 h - shape only, check the current docs
Perf
| where TimeGenerated > ago(24h)
| where ObjectName == "K8SContainer" and CounterName == "memoryRssBytes"
| where InstanceName has "payments-api"
| make-series mem = avg(CounterValue) default = 0 on TimeGenerated step 30m by InstanceName
| extend (rsq, slope, variance, rvar, icept, fit) = series_fit_line(mem)
| extend MBPerHour = slope * 2 / 1048576.0   // step is 30 min
| where MBPerHour > 20 and rsq > 0.8
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Rollback | Removes the leak at source | Loses the release's features; needs a safe rollback path |
| Scheduled recycling | Staggered, predictable restarts | Hides the leak; adds churn and cold starts |
| Bigger memory limit | Buys hours | Fewer pods per node; re-synchronises the fleet |
| Soak gate in CI | Catches slow leaks before production | Eight-hour gate slows the release train |

**Where this stops working:** if the leak is triggered by traffic shape, not time (for example, one merchant's unusual requests), a soak test with synthetic traffic won't reproduce it. You then need production heap snapshots from a canary that receives a mirrored slice of real traffic.

**Edge cases and exceptions:**

- **A cache that looks like a leak.** A size-bounded cache grows for hours and then flattens. Fit the slope over 24 hours, not 2, and require a good line fit before you page anyone.
- **Taking a heap snapshot pauses the process.** On a 3 GB heap a `dotnet-gcdump` capture can freeze the pod for seconds. Take the pod out of the load balancer first, or snapshot a canary.
- **Restart counters reset with the pod.** A rolled-back deployment creates new pods with zero restarts, so dashboards look healthy. Track the slope alert, not restart counts, for a week after the fix.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add a liveness probe that restarts a pod when memory passes 3 GB?
>
> **Quick answer:** It's still a cliff, only a lower one, and all pods reach 3 GB at the same time, so you rebuild the synchronised failure. Planned, staggered recycling plus a slope alert is the safe band-aid; the fix is finding the leak.

> 🔗 **Go deeper:** [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [Q232. Timeline service spends 18 percent CPU in GC](#perf-m05/h-q232-timeline-service-spends-18-percent-cpu-in-gc)

### Q471. Forgotten 41-day transaction bloats the orders table

> **Scenario.** At 11:30 a retailer's order-status page breaches its SLO: a lookup that took 4 ms six weeks ago now takes 140 ms on Azure Database for PostgreSQL flexible server. The orders table is nine times larger than its live rows, autovacuum runs constantly but removes almost nothing, and one reporting session has been idle inside an open transaction for 41 days. Nobody noticed the slow climb. What do you do now, in what order, and what guardrails and alerts do you add so it cannot build up again?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** six weeks ago someone opened a reporting connection, started a transaction and never finished it. Because of that, the database has kept every old version of every changed order "just in case" that report needs it. The orders table is now nine times bigger than it should be, so finding one order takes 35 times longer, and shoppers checking their order status wait.

**The everyday analogy:** a library can't throw away any old edition of any book while a single reader still holds a reading-room ticket from six weeks ago, in case they ask for the edition they started with. The reader left long ago, the ticket was never handed in, and the shelves now hold nine editions of every popular title. Librarians walk the stacks all day but can't remove anything. Where the analogy breaks: tearing up the ticket (ending the session) frees the old editions at once, but the shelves themselves don't shrink until you rebuild them.

#### Architectural answer

**1. Root cause / core challenge**

PostgreSQL uses MVCC: an update writes a new row version and leaves the old one as a **dead tuple**. Vacuum may only remove dead tuples no running transaction could still see; the oldest open snapshot sets that limit, the **xmin horizon**.

The reporting session has pinned the horizon 41 days back, so every row version made obsolete since then must be kept. Autovacuum scans, finds nothing it may remove, and starts again. Azure's autovacuum guide lists long-running transactions, uncommitted prepared transactions and unused replication slots as the blockers.

**Why 4 ms became 140 ms** (update count illustrative): an order's status changes about eight times in its life. With nothing removed, a lookup by order ID follows index entries to all nine versions and checks each for visibility. The table and its indexes are nine times bigger, so far less of them fits in memory. Nine heap visits, many from disk, plus bloated index pages, give roughly the 35-fold slowdown.

**There's a second clock.** A pinned horizon also blocks freezing, so transaction ID age climbs towards wraparound protection. Azure Advisor raises a recommendation past 1 billion transactions.

**How to prove it:** `pg_stat_activity` shows the session `idle in transaction` with a 41-day `xact_start` and the oldest `backend_xmin`; `pg_stat_all_tables` shows `n_dead_tup` near eight times `n_live_tup` for orders; and the plan for the lookup shows many more buffers read than rows returned.

**2. Production architectural fix**

**First 15 minutes: release the horizon.**

1. **Confirm the blockers.** Check the session, then `pg_prepared_xacts` and `pg_replication_slots`, so you fix all three causes at once.
2. **End the session.** Try the reporting team's owner for five minutes, but don't wait longer: `pg_terminate_backend(pid)`. If it holds no writes, termination loses nothing. The system allowed a transaction to stay open for six weeks; that's the finding, not the person.

**Then, in order:**

3. **Vacuum the hot table.** Run `VACUUM (VERBOSE) orders`, not `VACUUM FULL`, which takes an exclusive lock and blocks the order-status page for its whole run. Plain vacuum removes the dead tuples and their index entries. Space becomes reusable, though the file doesn't shrink. Raise `autovacuum_vacuum_cost_limit` for the day so other tables catch up.
4. **Rebuild bloated indexes online.** `REINDEX INDEX CONCURRENTLY` on the order-ID and status indexes removes index bloat without blocking writes. The lookup should be back near 4 ms after steps 3 and 4.
5. **Reclaim disk later, if you need it.** Use `pg_repack`, which Azure supports. It needs a primary key or a unique index on a non-null column, holds an exclusive lock only briefly at the start and end, and needs free space about the size of the table. Run it off-peak with `--no-kill-backend`.

```sql
-- Find and end the horizon holder (shape only - check the current docs)
SELECT pid, usename, state, now() - xact_start AS xact_age, backend_xmin
FROM pg_stat_activity
WHERE state LIKE 'idle in transaction%'
ORDER BY xact_start;

SELECT pg_terminate_backend(<pid>);

-- Guardrail for the reporting role
ALTER ROLE reporting SET idle_in_transaction_session_timeout = '15min';
ALTER ROLE reporting SET statement_timeout = '30min';
```

**Guardrails and alerts.**

- **Timeouts.** Set `idle_in_transaction_session_timeout` server-wide (for example 30 minutes) and tighter for reporting roles. On PostgreSQL 17 and later, `transaction_timeout` also caps total transaction length.
- **Move reporting off the primary.** Use a read replica, and keep reporting connections from holding transactions open across user think-time.
- **Alert on the horizon, not on latency.** Page when the oldest transaction or oldest `backend_xmin` is more than 1 hour old. Turn on `metrics.autovacuum_diagnostics` for dead-tuple and bloat metrics (emitted every 30 minutes) and alert when dead rows pass 20% of live rows on big tables.
- **Watch wraparound.** Alert on transaction ID age well before Advisor's 1 billion threshold.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Terminate the session | Horizon released at once | A long report fails and must be rerun |
| Plain vacuum plus concurrent reindex | Fast recovery, no blocking | Table stays large on disk |
| `pg_repack` | Disk reclaimed online | Needs spare space; brief exclusive locks |
| Strict idle timeouts | Can't recur silently | Legitimate long sessions must be redesigned |

**Where this stops working:** if the business genuinely needs consistent multi-hour reports on live data, any snapshot that long pins the horizon. Then reports belong on a replica without feedback to the primary, or on an analytical copy fed by change data capture.

**Edge cases and exceptions:**

- **A replica can pin the primary.** With `hot_standby_feedback` on, a long query on a read replica holds back the primary's horizon just as the forgotten session did. Moving reporting to a replica only helps if feedback is off or long queries are capped there too.
- **A stale replication slot.** A CDC slot whose consumer stopped weeks ago blocks vacuum the same way and also keeps WAL, which can fill storage. Alert on slot lag in bytes.
- **Termination with writes pending.** If `backend_xid` is set, the session wrote data, and termination rolls it back. Check with the owner whether those writes mattered before you terminate.

#### Follow-up question and quick answer

> **Follow-up:** After you kill the session, autovacuum still takes hours to clean orders. Can you make it faster without hurting checkout?
>
> **Quick answer:** Set table-level `autovacuum_vacuum_cost_limit` higher and `autovacuum_vacuum_cost_delay` lower for orders only, and watch storage IOPS and checkout p99 while it runs. A manual vacuum during a quiet hour is faster still, because it isn't throttled by the autovacuum cost settings.

> 🔗 **Go deeper:** [08:15: autovacuum is running, and doing nothing](#db-postgres-mvcc/h-08-15-autovacuum-is-running-and-doing-nothing) · [Q24. Why is a 60 GB table taking 400 GB on disk? Explain bloat and the xmin horizon.](#db-interview-tier2/h-q24-why-is-a-60-gb-table-taking-400-gb-on-disk-explain-bloat-and-the-xmin-horizon)

### Q472. Never-pruned notification inboxes creep to 85 RU

> **Scenario.** At 20:05 a social app's notification inbox starts returning throttling errors from Cosmos DB. Nothing changed today: over 14 months, the cost of an inbox read has crept from 6 to 85 RU because notifications are never deleted and the unread query filters across each user's whole history. The heaviest accounts' logical partitions are now close to the 20 GB maximum. What do you do tonight to restore the inbox, and how do you redesign retention, the query and the data model afterwards?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every notification the app has ever sent is still stored, and each time someone opens their inbox, the database searches their entire history to find the unread ones. That search has become 14 times more expensive over a year, so tonight's evening peak needs more database capacity than the app pays for, and requests are being turned away. For the busiest accounts, the history is close to a hard size limit.

**The everyday analogy:** a hotel reception keeps every message ever left for every guest in one pigeonhole per guest. To find a guest's new messages, the clerk leafs through 14 months of slips each time. The famous guest's pigeonhole is about to burst. Where the analogy breaks: the clerk could just look at the top few slips, but the database follows the query you wrote, and this one asks it to check every slip.

#### Architectural answer

**1. Root cause / core challenge**

The cost of a Cosmos DB query grows with the index entries and items it has to examine, not with the rows it returns. A query such as "unread notifications for this user, newest first" over a partition that only grows gets more expensive every week. Nobody changed anything, and that was the problem: **no retention, and a query whose cost tracks history size**.

**Worked example** (request rate and provisioned RU/s illustrative):

| | 14 months ago | Tonight |
|---|---|---|
| RU per inbox read | 6 | 85 |
| Inbox reads at evening peak | 5,000/s | 5,000/s |
| RU/s needed | 30,000 | 425,000 |

If the container is provisioned for, say, 150,000 RU/s, the evening peak passes the line and Cosmos DB returns 429s. Heavy users are worse twice over: their partitions are the most expensive to query, and one logical partition is served by one physical partition, which Learn caps at 10,000 RU/s. Raising throughput can't fix a hot heavy user. Learn also caps a logical partition at 20 GB, and those partitions are close to it.

**How to prove it:** the request charge of the inbox query from diagnostics, split by user (heavy users cost most); normalised RU consumption by partition key range; and storage by partition key in the Cosmos DB insights.

**2. Production architectural fix**

**First 15 minutes: restore the inbox read.**

1. **Bound the query.** Ship the config-flagged version that limits the read to the last 30 days and the first page of 50, newest first. That alone cuts examined items sharply, because most history is older than 30 days.
2. **Raise throughput for tonight.** Lift the autoscale maximum. It helps the many ordinary users; it doesn't help the hottest partitions.
3. **Protect the badge.** Serve the unread count from a cached counter, so opening the app doesn't run the expensive query just to draw a red dot.

**Durable fix: retention, query and model.**

1. **Retention with TTL.** Set a container default TTL, for example 90 days, and give read notifications a shorter per-item `ttl`. Expired items stop appearing in queries straight away; physical deletion runs in the background and uses only leftover RUs, so it never competes with users.
2. **Index for the query you run.** Add a composite index matching the filter and sort, so the engine reads only what it returns.

```json
{
  "compositeIndexes": [
    [ { "path": "/isRead", "order": "ascending" },
      { "path": "/createdAt", "order": "descending" } ]
  ]
}
```

   (Shape only; check the current docs.) The query then becomes `SELECT TOP 50 ... WHERE c.isRead = false ORDER BY c.createdAt DESC` within the user's partition.

3. **Model the inbox head separately.** Keep one small "inbox head" document per user with the unread count and the latest 50 notifications, updated on write. Opening the inbox becomes a point read, about 1 RU for a 1 KB document. History is fetched only when the user scrolls.
4. **Collapse at write time.** "12,000 people liked your post" is one notification, not 12,000. That's what keeps a celebrity's partition small.
5. **Hierarchical partition keys if heavy users still need more.** User ID then month lets one user exceed 20 GB, which Learn recommends over the temporary support-ticket increase. A container's partition key can't be changed in place, so this means a migration to a new container.

```mermaid
flowchart LR
  ev["Notification event"] --> agg["Collapse similar events"]
  agg --> head["Inbox head document<br/>unread count, latest 50"]
  agg --> hist["History items<br/>TTL 90 days"]
  app["App opens inbox"] -->|"point read about 1 RU"| head
  app -->|"scroll only"| hist
```

**Guardrail:** track RU per inbox read as a product metric, with an alert at 20% growth over its quarterly baseline, and alert on any logical partition above 10 GB, half the limit.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| TTL retention | Bounded size and cost | Users lose old notifications; needs product sign-off |
| Inbox head document | Point-read inbox | Extra write per notification; head can contend for very hot users |
| Collapsing | Small celebrity partitions | Less detail per notification |
| Hierarchical keys | Lifts the 20 GB ceiling | Migration; queries should include the first key level |

**Where this stops working:** if a single user's inbox head is written thousands of times a second, for example a celebrity's like stream, that one document becomes a hot item. Then update the head on a timer from aggregated counts instead of on every event.

**Edge cases and exceptions:**

- **Turning TTL on retroactively.** TTL counts from each item's last modification, so enabling a 90-day default expires most of 14 months at once. Deletion waits for leftover RUs, so expect days of background deletion and plan storage accordingly.
- **Marking as read resets the clock.** An update changes the last-modified time, so a year-old notification marked read today lives another 90 days. Set an explicit short `ttl` when marking read.
- **Index transformation takes time.** A new composite index builds in the background; until it completes, the query may not use it. Check index transformation progress before relying on the lower RU cost.

#### Follow-up question and quick answer

> **Follow-up:** Product says users must be able to see every notification forever. What now?
>
> **Quick answer:** Keep the hot path small anyway. Move notifications older than 90 days to a cheap archive, such as a separate container or analytical storage, and serve "older notifications" from there with an explicit, slower load-more. The inbox read cost then depends on the head document, not on how long the user has been a member.

> 🔗 **Go deeper:** [Logical partitions](#db-cosmos-partitioning/h-logical-partitions) · [Q1. Celebrity go-live melts one follower partition](#perf-m01/h-q1-celebrity-go-live-melts-one-follower-partition)

### Q473. Unowned data growth pushes index maintenance into business hours

> **Scenario.** A banking group's shared SQL Managed Instance hosts 60 application databases. Data has grown fourfold in 18 months with no archiving policy, and nightly index maintenance that used to finish at 03:00 now runs until 09:40. At 09:15 today, online-banking statement queries reach a 6-second p99 while maintenance holds locks, and no team owns retention for the shared instance. What do you do this morning, and what retention, archiving and growth-forecasting standard do you introduce across the group afterwards?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** sixty banking applications share one database server, and none of them ever throws old data away. The data has quadrupled, so the nightly tidy-up of the database's lookup structures now runs well into the morning. While it runs, it gets in the way of customers viewing their statements, which now take six seconds. Nobody is in charge of deciding what data can be moved out.

**The everyday analogy:** a shared office building's cleaners used to finish by 03:00. Every tenant has kept every box of paper for years, so the cleaners now take until mid-morning, mopping corridors while staff try to walk through, and nobody can tell tenants to send old boxes to storage. Where the analogy breaks: unlike cleaning, much of this maintenance isn't needed at all; rebuilding an index that's already in good shape is mopping a clean floor.

#### Architectural answer

**1. Root cause / core challenge**

Maintenance work grows with data, but the window doesn't.

**The arithmetic.** If the job starts at midnight (illustrative), it took 3 hours and now takes 9 hours 40 minutes, about **3.2 times** as long, roughly tracking the **fourfold** data. Rebuilds read and write every page of every index they touch and log all of it, and 60 databases share one instance's storage throughput and log rate.

**Why statements stall:**

- An **offline** rebuild holds a schema-modification (`Sch-M`) lock on the table for the whole operation, blocking every read.
- An **online** rebuild holds long-term locks only briefly, but it still needs a short `S` lock at the start and an `Sch-M` lock at the end. While it waits for that lock behind a running query, every new statement query queues behind *it*, a lock convoy.

**The governance gap:** no retention owner means no one is allowed to move eight-year-old statement rows out of the hot tables, so the problem grows every month.

**How to prove it:** blocking chains in `sys.dm_exec_requests` at 09:15 with the maintenance session at the head, Query Store lock waits on statement queries, and job duration growing month by month with data size.

**2. Production architectural fix**

**First 15 minutes: stop maintenance and protect statements.**

1. **Stop the maintenance job now.** If the current rebuild is resumable, `ALTER INDEX ... PAUSE` keeps its progress. If it's a non-resumable rebuild, killing it rolls back, which can itself take a while and hold locks. Check the progress and pick the shorter path.
2. **Check that statement p99 recovers** as the blocking chain clears, and leave the remaining rebuilds for tonight.

**Durable fix: do less maintenance, and make it polite.**

1. **Maintain by need.** Rebuild only indexes whose measured page density hurts real queries, and update statistics nightly instead. Blanket "rebuild everything over 30% fragmented" jobs do mostly unnecessary work.
2. **Make what's left resumable and yielding.** Use resumable online rebuilds with a time limit, waiting at low priority so the rebuild gives way to user queries rather than starting a convoy:

```sql
-- shape only - check the current docs
ALTER INDEX IX_Statement_Account_Date ON dbo.StatementLine
REBUILD WITH (
  ONLINE = ON (WAIT_AT_LOW_PRIORITY (MAX_DURATION = 2 MINUTES, ABORT_AFTER_WAIT = SELF)),
  RESUMABLE = ON,
  MAX_DURATION = 60 MINUTES
);
```

   `MAX_DURATION` on `RESUMABLE` pauses the rebuild after 60 minutes; the next night resumes it. `ABORT_AFTER_WAIT = SELF` makes the rebuild back off, never the customer query.

3. **Partition the biggest tables by month,** so maintenance touches only the current partition and old partitions are read-only.
4. **Archive cold data.** Move statement lines older than the hot window (for example 13 months, illustrative) to Parquet in Azure Storage with `CREATE EXTERNAL TABLE AS SELECT`, which stays queryable through data virtualisation for the rare old-statement request. On Managed Instance the export side has to be enabled explicitly; check the current docs.
5. **Rebalance tenancy.** Move the two or three largest databases to their own instances, so one tenant's growth can't consume the shared window.

**Guardrail: the group data lifecycle standard.**

- **Ownership.** Every database names a data owner who sets retention per data class with compliance. Regulatory retention is met in the archive, not in hot OLTP tables.
- **Tiering.** Hot window online; archive queryable but slower; purge when the legal period ends.
- **Forecasting.** Each quarter the platform team converts data growth per database into maintenance duration, storage and log-rate headroom. Any database forecast to push the window past 05:00 triggers action in advance.
- **Chargeback.** Each tenant sees its storage and maintenance minutes.

The group data governance board and the chief data officer own retention; the database platform team owns the forecast and the maintenance standard. Success means maintenance finishing by 05:00 with margin on every instance, hot data volume flat or falling, and statement p99 inside SLO at 09:00.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Maintain by need | Far less work | Needs measurement and tuning per index |
| Resumable, low-priority rebuilds | Never blocks customers | Rebuilds take several nights; paused rebuilds use extra space |
| Archive to Parquet | Small hot tables | Old statements are slower to retrieve; data movement to govern |
| Split large tenants out | Isolation | More instances to run and pay for |

**Where this stops working:** if a single database's hot window alone outgrows the night, for example a ledger table that must stay online for seven years, archiving can't help. That workload needs its own instance with partition-level maintenance, or a design where old data lives in an append-only store that needs no rebuilds.

**Edge cases and exceptions:**

- **Paused rebuilds aren't free.** While paused, both the old and the new index are maintained by every insert and update, so writes are slower and space is doubled. Finish or abort paused rebuilds within days, not weeks.
- **Archive and legal hold.** Data under litigation hold can't be purged on schedule, even if retention says so. The lifecycle process must check holds before any purge.
- **Statistics after archiving.** Removing most rows changes data distribution sharply; update statistics with a full scan after each archive run, or plans may go bad the next morning.

#### Follow-up question and quick answer

> **Follow-up:** Application teams say retention isn't their problem because the platform team runs the instance. Who owns it?
>
> **Quick answer:** The data owner, not the platform. The platform team owns the forecast and the guardrail, and a database that breaches the shared window gets a dated notice to fix or move to its own funded instance. Ownership becomes real when the cost of not deciding lands on the owner's budget.

> 🔗 **Go deeper:** [Data retention: keep what the law needs, and no more](#fin-compliance/h-data-retention-keep-what-the-law-needs-and-no-more) · [Q160. Payday queue exposes unowned shared bottlenecks](#perf-m04/h-q160-payday-queue-exposes-unowned-shared-bottlenecks)

### Q474. Abandoned carts without TTL fill the cache

> **Scenario.** At 19:30 on the eve of a sale, a retailer's Azure Managed Redis cache reaches 97% memory. About 60% of its keys are abandoned carts from the last eight months, written without any expiry. Eviction now removes hot session and price keys, the hit ratio falls from 94% to 61%, and database load triples just as early-access shoppers arrive. What do you do in the next hour without losing live carts, and what key-expiry and memory standards do you set afterwards?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** for eight months, every shopping basket anyone ever started was saved in the fast memory store and never cleared. The store is now almost full, so it throws things out to make room, and it's throwing out exactly the things that are used most: logged-in sessions and prices. Every time it does, the main database has to answer instead, just as the sale's first shoppers arrive.

**The everyday analogy:** a busy café counter has a rule: when the counter is full, clear away anything with a "use by" sticker, oldest first. Months of forgotten takeaway orders without stickers sit untouched, so staff keep binning today's fresh sandwiches, which do have stickers, and running to the kitchen to remake them. Where the analogy breaks: the café could bin the stale orders by eye, but the cache can't tell an abandoned cart from a live one unless you give it a timestamp or an expiry.

#### Architectural answer

**1. Root cause / core challenge**

The eviction policy turned a memory problem into a hit-ratio problem. **The default policy for Azure Managed Redis is `volatile-lru`**: only keys that have a TTL can be evicted. So:

- Abandoned carts have **no TTL**, so they're immune to eviction.
- Session and price keys **do** have TTLs, so they're the only candidates.

Under memory pressure, Redis evicts precisely the hot keys and keeps eight months of dead carts. It's working as configured.

**The arithmetic.** The hit ratio fell from 94% to 61%, so misses went from 6% to 39% of reads, **6.5 times** as many database reads for cached data. That's how database load triples even before the sale peak. If abandoned carts are about 60% of memory as well as of keys, removing them frees more than half the cache.

**Two tempting moves are wrong tonight:**

- **Switching to `allkeys-lru`** makes live carts evictable too. If carts live only in Redis, that loses shoppers' baskets.
- **Scaling up.** Learn advises against scaling a cache close to memory saturation: scaling migrates data across nodes and competes with your workload for CPU, memory and network. Free memory first, then scale.

**How to prove it:** the `Used Memory Percentage` metric at 97%, evicted-keys and cache-miss metrics rising together, and `redis-cli --keystats` (or `--memkeys`) with a `cart:*` pattern to size the cart keyspace.

**2. Production architectural fix**

**First 15 minutes: protect sessions and prices.**

1. **Take price reads off the cache's critical path.** Enable a short in-process near cache for prices (a few seconds) in the web tier. It cuts the miss traffic reaching the database immediately.
2. **Protect the database.** Raise its capacity for the evening if it can scale online, and turn on request coalescing for price lookups so one miss fetches once for many requests.

**The rest of the hour: expire abandoned carts safely.**

3. **Scan, check age, set expiry.** Walk `cart:*` keys with `SCAN` in small batches, throttled. For each, read the cart's last-updated field (or its idle time) and, if older than 30 days, set an `EXPIRE` of a few minutes with random jitter. Live carts are untouched; abandoned carts disappear gradually, not in one CPU-heavy burst.

```csharp
// shape only - check the current docs
foreach (var key in server.KeysAsync(pattern: "cart:*", pageSize: 500))
{
    var updated = await db.HashGetAsync(key, "updatedUtc");
    if (updated.HasValue && DateTime.UtcNow - DateTime.Parse(updated!) > TimeSpan.FromDays(30))
        await db.KeyExpireAsync(key, TimeSpan.FromSeconds(Random.Shared.Next(60, 600)));
    await Task.Delay(1); // throttle the scan
}
```

4. **Export first if marketing needs them.** If abandoned carts feed remarketing, copy them to Blob Storage or a database before expiring them.
5. **Scale after memory is back under 75%.** Learn recommends alerting on `Used Memory Percentage` and scaling when it's consistently above 75%. Do it tonight only if the sale forecast needs it, and at a quieter moment.

**Durable fix and memory standards.**

- **Every key has a TTL.** The shared cache library refuses writes without an expiry. Carts get a sliding TTL (for example 30 days, refreshed on each change).
- **Carts aren't only cache.** For signed-in users, the cart's system of record is a database; Redis is a cache in front of it, so eviction can never lose a basket.
- **Separate caches by eviction need.** Pure cache data (prices, catalogue) can use `allkeys-lru`; session and cart state uses a cache sized never to evict.
- **Key namespace registry.** Each prefix has an owner, a TTL class and an expected size. A weekly keystats job reports size by prefix.
- **Alerts.** `Used Memory Percentage` above 75% warns; evicted keys above zero on the session cache pages.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Expire abandoned carts | Frees about half the memory with no loss of live carts | Scan load for an hour; remarketing data must be exported first |
| `allkeys-lru` everywhere | Cache never fills with dead keys | Live carts and sessions can be evicted |
| Carts in a database | Eviction can't lose a basket | Extra write on cart change; extra latency on a miss |
| Separate caches | Right policy per data type | More instances to run |

**Where this stops working:** if the live working set, not dead keys, has outgrown memory (for example a sale with three times more active shoppers), expiry frees too little. You must scale ahead of the event, with load-tested headroom, while memory is still below 75%.

**Edge cases and exceptions:**

- **Carts with no timestamp.** Older carts may not have an `updatedUtc` field. `OBJECT IDLETIME` gives time since last access, but your scan's own read can reset it. Read idle time first, before touching the value.
- **Expiry storms.** Setting the same TTL on millions of keys makes them all expire in the same second, which spikes CPU. Jitter every expiry.
- **Active geo-replication.** `FLUSHALL` and `FLUSHDB` are blocked on geo-replicated Azure Managed Redis caches, and deletes replicate to every linked cache, so cleanup load lands on all regions at once. Throttle accordingly.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set a 30-day TTL on all existing carts in one command?
>
> **Quick answer:** There's no single command to expire keys by age; you'd still scan. And a uniform TTL on millions of keys creates a synchronised expiry storm 30 days later, during whatever peak lands then. Scan, check each cart's age, and jitter every expiry.

> 🔗 **Go deeper:** [10. Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [Q462. Synchronised TTLs expire a million products at once](#perf-m10/h-q462-synchronised-ttls-expire-a-million-products-at-once) · [Q87. Ninety Redis clusters and a 61 percent median hit ratio](#perf-m02/h-q87-ninety-redis-clusters-and-a-61-percent-median-hit-ratio)

### Q475. Timeline keys grow fifteenfold and saturate cache network

> **Scenario.** At 20:10 a social network's timeline cache hits the network throughput limit of its nodes, and feed p99 rises from 150 ms to 1.3 s. No release explains it. Over two years, each cached timeline has grown from 40 KB to 600 KB as users followed more accounts and every entry gained ranking metadata, so the same request rate now moves 15 times more bytes. What do you do tonight, and how do you change the cache layout and add size budgets so value growth cannot creep up unnoticed?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each person's cached feed has grown fifteen times bigger over two years, a little at a time. The number of people opening their feeds hasn't changed much, but every request now carries fifteen times more data. Tonight the network links of the cache servers are full, so feeds take almost ten times longer to load.

**The everyday analogy:** a lift in an office block is sized for people. Over two years, everyone started carrying a big box of papers to their desk each trip. The same number of people ride the lift, but it now fills after three passengers and the queue in the lobby grows. Nobody added staff, so nobody noticed. Where the analogy breaks: in the cache, each passenger only reads the top sheet of the box, so you can simply stop carrying the rest.

#### Architectural answer

**1. Root cause / core challenge**

Cache capacity planning usually counts **operations per second**. This failure is **bytes per second**: request rate × value size. The rate stayed flat while the size grew fifteenfold, so bandwidth grew fifteenfold.

**Worked example** (request rate illustrative):

| | Two years ago | Tonight |
|---|---|---|
| Timeline reads | 20,000/s | 20,000/s |
| Value size | 40 KB | 600 KB |
| Bytes moved | 0.8 GB/s, about 6.4 Gbit/s | 12 GB/s, about 96 Gbit/s |

When the nodes' network is full, responses queue in send buffers. Redis serves commands on a small number of threads per shard, so large replies also delay the small commands queued behind them on the same connection. Latency climbs for everyone.

**The client pays too.** Each 600 KB value is downloaded and deserialised on every feed request, although the app renders about 20 entries. In .NET, objects over 85,000 bytes go on the large object heap, so every read allocates there and drives more full garbage collections in the feed service. That adds to p99.

**How to prove it:** the cache's network metrics (for Azure Managed Redis, Cache Read and Cache Write) at their ceiling while operations per second are flat; bytes per operation trending up over months; `redis-cli --keystats` on `timeline:*` for the size distribution; and gen2 GC counts in the feed service.

**2. Production architectural fix**

**First 15 minutes: send fewer bytes for the same feed.**

1. **Trim on read where you can.** If timelines are stored as sorted sets or lists, switch the read to a range of the first 50 entries (`ZRANGE` 0 to 49) behind a feature flag. Bytes per request fall by an order of magnitude at once.
2. **Strip ranking metadata from new writes.** The renderer doesn't need it; ranking used it when the timeline was built. New and refreshed timelines shrink straight away.
3. **Compress new writes** behind a format flag, with readers accepting both formats. JSON with repeated field names often compresses severalfold (check on your data).
4. **Shed politely.** If p99 is still high, serve a shorter first page and load more on scroll.

Don't make scaling the first move. On Azure Managed Redis, scaling migrates data between nodes and uses the same network that's already saturated. Learn advises scaling before load is too high, not during it.

**Durable fix: change the layout.**

1. **Timelines hold IDs, not posts.** Store each timeline as a sorted set of post IDs scored by rank, capped at, say, 800 entries with `ZREMRANGEBYRANK` (illustrative). That's about 800 × 16 bytes, around 13 KB, and a page of 50 IDs is under 1 KB.
2. **Hydrate from a post cache.** Fetch the 50 post bodies from a shared post cache, pipelined. Popular posts are shared across millions of timelines, so this cache has a very high hit ratio and each post is stored once, not once per follower.
3. **Ranking metadata lives with the ranker,** not inside every timeline entry.
4. **Spread bandwidth.** When you do scale, prefer more shards over bigger ones. On Azure Managed Redis, the OSS cluster policy generally offers more network bandwidth than the Enterprise policy; the policy is fixed at creation, so changing it means a new cache.

**Size budgets so growth can't creep.**

- Every key prefix has a documented size budget, for example timeline page under 4 KB and post under 8 KB (illustrative).
- The shared cache client emits a value-size histogram per prefix. Alert when p99 value size passes its budget, or bytes per operation grow 20% in a quarter.
- Capacity reviews plan in **bytes per second**, not operations per second, with headroom to the node's bandwidth.
- A CI test fails if a schema change grows a cached object beyond its budget.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| IDs plus post cache | Bytes per request fall by over 90% | Two-step read; more round trips, pipelined |
| Compression | Fewer bytes on the wire | Client CPU; mixed formats during migration |
| Capping timeline length | Bounded size | Deep scrolling needs a fallback to the store |
| More shards | More total bandwidth | Cost; hot keys still land on one shard |

**Where this stops working:** if a few celebrity posts are hydrated by millions of timelines at once, the post cache's hottest keys concentrate bandwidth on one shard. Then add an in-process near cache for the hottest posts, or replicate hot keys.

**Edge cases and exceptions:**

- **Cross-slot multi-key reads.** Under the OSS cluster policy, an `MGET` of 50 post IDs fails if keys hash to different slots. Pipeline single `GET`s instead; the client routes each to its shard concurrently.
- **Mixed formats mid-migration.** For a while the cache holds old 600 KB blobs and new layouts. Readers must handle both, and you should let old keys expire rather than bulk rewrite them under load.
- **Deleted posts.** ID lists can reference posts that were deleted or hidden. Hydration must skip missing or blocked posts and still return a full page.

#### Follow-up question and quick answer

> **Follow-up:** Why didn't any alert fire during two years of growth?
>
> **Quick answer:** The alerts watched operations per second, memory and CPU, and none of them moved much. Value size was never a metric. Add value-size histograms per prefix and alert on bytes per operation, because bandwidth is what ran out.

> 🔗 **Go deeper:** [Q81. Caching 400 million timelines for 22 percent who log in](#perf-m02/h-q81-caching-400-million-timelines-for-22-percent-who-log-in) · [Step 7 · Bottlenecks, failure modes and scaling to 10×](#sd-case-news-feed/h-step-7-bottlenecks-failure-modes-and-scaling-to-10)

### Q476. Metric cardinality growth delays alerts by twelve minutes

> **Scenario.** At 21:02 a social media group's feed degrades, but the first alert fires at 21:14 because the group's self-hosted Prometheus estate is evaluating rules late. Active time series have grown from 20 million to 140 million in a year, as teams added user-ID, pod and URL labels, and the monitoring cluster is saturated. Detection, not the fault, made the incident three times longer. What do you do now to restore timely alerts, and how do you govern metric cardinality across 200 teams afterwards?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the system that watches the feed and raises alarms has become so overloaded that alarms arrive twelve minutes late. It's overloaded because teams have been adding very detailed labels to their measurements, such as a separate counter for every user, until it tracks seven times more counters than a year ago. The feed problem itself was short; the late alarm tripled the time customers were affected.

**The everyday analogy:** a city's fire alarm control room used to watch one sensor per building. Over a year, departments added a sensor per room, per visitor and per corridor light, until the operators spend all their time paging through sensor lists. When a real fire starts, they notice it twelve minutes late. Where the analogy breaks: the extra sensors aren't useless, but most of that detail belongs in a separate archive that's searched after an incident, not on the operators' live board.

#### Architectural answer

**1. Root cause / core challenge**

In Prometheus, every unique combination of label values is a separate time series. Labels such as user ID and raw URL have unbounded values, so series count multiplies with users and paths, not with services. Growth from 20 to 140 million series is **seven times** in a year.

**Why alerts arrive late:**

- Memory and CPU for the in-memory head block scale with active series, so the servers saturate.
- Rule evaluation cost scales with the series each rule touches. Rules in a group run one after another.
- When a group takes longer than its interval, Prometheus skips iterations and counts them in `prometheus_rule_group_iterations_missed_total`.
- An alert with `for: 5m` needs several on-time evaluations in a row. Late and skipped evaluations stretch a 5-minute condition into 12 minutes.

**Worked example** (interval and durations illustrative): a burn-rate rule group with a 1-minute interval now takes 2.5 minutes per run. It evaluates about every 3 minutes, so the 5-minute `for` clause needs at least three late evaluations, the first of which may already be minutes behind the data. 21:02 + 12 = 21:14.

**How to prove it:** `prometheus_tsdb_head_series` against the one-year trend; `prometheus_rule_group_last_duration_seconds` above `prometheus_rule_group_interval_seconds` for the SLO groups; missed-iteration counts rising; and top series by metric name and label, which usually shows a handful of metrics holding most of the series.

**2. Production architectural fix**

**First 15 minutes: restore detection for the most valuable journeys.**

1. **Separate critical alerting.** Move the burn-rate rules for feed, login and posting into small dedicated groups, evaluated by a separate, lightly loaded Prometheus that scrapes only the few metrics those rules need. Detection for the top journeys is back on time within minutes.
2. **Add an independent detector.** A synthetic check of the feed from outside the estate, alerting through a different path, so a saturated monitoring cluster can't silence the next incident.
3. **Drop the worst labels at scrape.** Use `metric_relabel_configs` with `labeldrop` for `user_id` and raw `url` on the top offending jobs. New series stop at once; old ones age out of the head over the following hours.

**Durable fix: govern cardinality like a budget.**

1. **Label rules.** Allowed labels have bounded values: service, route template, status class, region, pod only where needed. Banned: user IDs, raw URLs, request IDs, email addresses. High-cardinality detail goes to traces and logs, linked from metrics by exemplars.
2. **Per-team budgets, enforced at scrape.** Each team's scrape jobs get `sample_limit` and `label_limit`. Exceeding either fails the **whole** scrape, so teams get a warning alert at 80% of budget, before data stops.
3. **A tenant-aware back end.** Move from a single estate to a horizontally scalable store with per-tenant limits, either self-run or Azure Monitor managed service for Prometheus. Critical SLO rules keep their own evaluation path.
4. **Meta-monitoring.** Alert on rule evaluation lag itself: page if any SLO rule group's last duration exceeds 50% of its interval.

```yaml
# scrape config per team - shape only, check the current docs
- job_name: feed-ranking
  sample_limit: 200000
  label_limit: 12
  metric_relabel_configs:
    - action: labeldrop
      regex: user_id|url|request_id
```

**Guardrail: governance across 200 teams.**

- **Who decides:** the observability platform team proposes budgets; the engineering leadership forum approves them and any exception, each with an expiry date.
- **Showback:** each team sees its active series and cost per series every month. Budget increases come from the team's own allocation.
- **Review at source:** a CI check flags new metric labels that aren't on the allowed list, before they reach production.
- **Success measures:** alert evaluation lag under one interval at p99, time to detect for SEV1 incidents, and total series growing no faster than traffic.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Separate SLO evaluator | Critical alerts on time | Two systems; rules must stay in sync |
| Hard scrape limits | Protects the estate | A team over budget loses all its metrics for that job |
| Labels moved to traces | Cheap metrics, rich detail elsewhere | Per-user questions need trace or log queries |
| Managed back end | Scale without running it | Cost per series and ingestion; migration of rules and dashboards |

**Where this stops working:** if teams genuinely need per-customer metrics, for example per-merchant SLOs for a few thousand business customers, labels are the right tool and the budget must grow. Then put those metrics in a dedicated tenant with its own capacity and cost, rather than banning them.

**Edge cases and exceptions:**

- **`labeldrop` can merge series.** Dropping a label makes series that differed only by it collide, which causes duplicate-sample errors or wrong counters. Aggregate with a recording rule, or drop the whole metric, when label removal creates collisions.
- **Pod labels during churn.** Pod name is bounded at any moment, but every deployment creates new values. Heavy autoscaling or frequent releases turn it into high churn; keep it only on metrics that need it.
- **Late alerts after a fix.** When evaluation recovers, alerts for conditions that ended may still fire. Warn on-call engineers before you restore rule groups.

#### Follow-up question and quick answer

> **Follow-up:** A team argues it needs user ID on its error metric to find affected customers during incidents. What do you offer?
>
> **Quick answer:** Keep the error rate as a metric without user ID, and attach exemplars that link a sample to a trace containing the user. During an incident they jump from the spike to example traces, then query logs by user. They get the answer without 50 million series.

> 🔗 **Go deeper:** [Q49. A deploy adds a high-cardinality label and takes down your Prometheus pipeline. Walk me through the live response and the permanent fix.](#sre-interview-tier3/h-q49-a-deploy-adds-a-high-cardinality-label-and-takes-down-your-prometheus-pipeline-walk-me-through-the-live-response-and-the-permanent-fix) · [Template 2: the cardinality review (before adding any metric label)](#sre-pillars/h-template-2-the-cardinality-review-before-adding-any-metric-label) · [Multi-window burn-rate alerting](#sre-burn-rate)

### Q477. Sanctions list growth slows screening past the deadline

> **Scenario.** At 09:00 a banking group loads a sanctions-list update with 20,000 new names, and by 09:05 instant-payment screening p99 has risen from 300 ms to 1.4 s, so payments from nine channels start missing the scheme deadline. The list has grown fivefold in two years and the matcher compares every payment with every entry. Compliance will not accept skipping screening. What do you do now, and how do you redesign the matching and plan capacity against future list growth?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** every instant payment is checked against a list of people the bank must not pay. The checking program compares each payment with every name on the list, one by one. The list has grown five times bigger in two years, and this morning's update added another 20,000 names. Checks now take so long that payments miss the deadline the payment network sets, and customers' transfers fail.

**The everyday analogy:** a passport officer checks each traveller against a printed watch list by reading every name from top to bottom. When the list was one page, that was fine; at five pages the queue backs out of the hall. A good officer uses an index by surname sound, so they read a dozen likely names instead of every name. Where the analogy breaks: a missed name is a regulatory breach, so the index must be proven never to skip a name the full read would have caught.

#### Architectural answer

**1. Root cause / core challenge**

The matcher is **O(N)** per payment: cost per payment is proportional to list size. Five times the list means five times the compute per payment, and each update adds more.

**Why a modest update causes a big jump** (sizes illustrative): suppose the list had 100,000 entries before 09:00, so 20,000 new names is **20% more work per payment**. If the matcher fleet was running at 85% utilisation, it's now at 85% × 1.2 = **102%**. Above 100%, the queue grows without limit, so latency doesn't rise 20%; it rises until payments time out. That's why p99 jumped from 300 ms to 1.4 s within five minutes.

The fivefold growth over two years ate the headroom quietly. Today's update simply crossed the line.

**How to prove it:** matcher CPU and queue depth from 09:00, comparisons per payment (list size × fuzzy-match variants), and screening latency split into queue wait and compute time. Queue wait dominating confirms saturation.

**2. Production architectural fix**

**First 15 minutes: restore the deadline without skipping screening.**

1. **Scale the matcher out.** If it's stateless with the list loaded in memory, add instances. Two times the fleet brings utilisation to about 51% and p99 back down. Check how long a new instance takes to load the list.
2. **Separate instant payments from everything else.** Move batch screening, payments with longer deadlines and the overnight customer rescreen to their own pool, so the instant pool serves only deadline-bound work.
3. **Fail safely, never open.** Payments that can't be screened in time are rejected or held with a clear message, not sent unscreened. The head of financial crime compliance confirms that stance on the bridge.
4. **Don't roll back the list.** New designations apply when they're published, so reverting is not an option.

**Durable fix: redesign the matching.**

1. **Two-stage matching.** First, candidate generation: normalise names (transliteration, case, honorifics) and look them up in an inverted index of tokens, character n-grams and phonetic keys, returning a few dozen candidates. Second, run the expensive fuzzy scorer only on those candidates. Cost per payment tracks candidates, not list size.
2. **Prove recall before switching.** Run the new matcher in shadow against the old one on historical payments and a synthetic test set of name variants. Any hit the old matcher finds that the new one misses blocks go-live. Model risk and compliance sign off the thresholds.
3. **Screen customers, not only transactions.** In the EU, the Instant Payments Regulation requires PSPs to check at least daily, and immediately after new designations, whether their own customers are subject to EU targeted financial sanctions, instead of screening each instant transfer against those lists. Counterparty names and other regimes' lists still need transaction screening. Compliance confirms which lists move to customer screening.
4. **Make list updates a safe deployment.** Build the new index offline, warm it, and swap it in atomically. An update must never rebuild an index on the live path.

```mermaid
flowchart LR
  pay["Instant payment"] --> norm["Normalise names"]
  norm --> cand["Candidate index<br/>tokens, n-grams, phonetic keys"]
  cand --> score["Fuzzy scorer<br/>top candidates only"]
  score --> dec{"Match above threshold?"}
  dec -->|"no"| ok["Release payment"]
  dec -->|"yes"| hold["Hold for analyst"]
  upd["List update"] --> build["Build and test index offline"]
  build -->|"atomic swap"| cand
```

**Capacity planning against list growth.**

- **Model cost per payment as a function of list size,** and load-test each quarter with the list at twice its current size.
- **Headroom policy:** the instant pool stays below 60% utilisation at peak (illustrative), with the forecast list size for the next 12 months.
- **Ownership:** the head of financial crime compliance owns thresholds and lists; the architecture board owns the capacity standard; the payments platform funds it. Success means screening p99 within the latency budget at peak, recall on the test set unchanged, and headroom reported monthly.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Scale out | Fast relief | Cost grows with list size; doesn't fix O(N) |
| Two-stage matching | Cost per payment nearly flat as the list grows | Recall must be proven; harder to explain to auditors |
| Customer screening (EU lists) | Less per-payment work | Only for EU targeted sanctions; other lists still per payment |
| Fail closed | No regulatory breach | Some payments rejected during overload |

**Where this stops working:** if candidate generation is tuned so loosely that common names return thousands of candidates, the second stage becomes the new O(N). Then add context (date of birth, country) to blocking keys, with compliance approving the impact on recall.

**Edge cases and exceptions:**

- **Transliteration variants.** One name can have many Latin spellings. If the index normalises only one script, variants never become candidates. Include transliteration and phonetic keys, and test with known variant sets.
- **Very short names.** Single-token or two-letter names match almost everything in an n-gram index. Treat them with special rules rather than letting them flood the candidate list.
- **A list update during peak.** Even with offline builds, the swap moment changes match results mid-stream. Record which list version screened each payment for audit.

#### Follow-up question and quick answer

> **Follow-up:** The auditors ask how you know the new matcher doesn't miss anything the old one caught. What evidence do you show?
>
> **Quick answer:** Show the shadow run: months of production payments screened by both, with zero hits found only by the old matcher, plus a curated variant test set run on every release. Then show the list-version audit trail and the monthly recall report signed by compliance.

> 🔗 **Go deeper:** [Q38. How do you run sanctions screening at scale without missing a match or drowning in false positives?](#fin-interview-tier2/h-q38-how-do-you-run-sanctions-screening-at-scale-without-missing-a-match-or-drowning-in-false-positives) · [Sanctions screening: the banned list](#fin-compliance/h-sanctions-screening-the-banned-list)

> **Mini-challenge:** Wednesday, 06:30, and an early war-room call is open. Thirty product-search pods went out in one rollout on Monday at 08:00. Each starts at 1.0 GB and leaks a steady 50 MB an hour; the memory limit is 3.4 GB. At the morning peak the fleet runs at 70% CPU. An engineer proposes doubling the limit to 6.8 GB "to buy time". What happens around 08:00 if you do nothing, and what is wrong with the proposal?

<details><summary>Answer</summary>

Headroom is 3.4 − 1.0 = 2.4 GB. At 50 MB an hour that lasts 2,400 ÷ 50 = 48 hours, so every pod hits the limit at about 08:00 Wednesday, right on the peak.

Say 12 die in the first wave. The other 18 carry 30 ÷ 18 ≈ 1.67 times their load: 70% × 1.67 ≈ 117% CPU. Above 100% the queue grows without limit, so latency climbs until requests time out, and restarted pods come back cold.

The proposal fixes size, not synchronisation. Changing the limit rolls the whole fleet within minutes, which puts every pod back in step, so (6.8 − 1.0) ÷ 0.05 = 116 hours later they all die at once again, about 04:00 Saturday.

The fix: take a heap snapshot from one pod now, recycle the pods closest to the limit a few at a time before 08:00, then find the leak and alert on memory slope. See [Q470](#perf-m10/h-q470-leaking-payment-pods-all-die-within-five-minutes) and [Q477](#perf-m10/h-q477-sanctions-list-growth-slows-screening-past-the-deadline).

</details>

## Third-party and dependency slowdowns (Q478–Q485)

### Q478. Tax-calculation vendor slows every checkout to 30 seconds

> **Scenario.** At 12:10 a retailer's external tax-calculation API slows from 80 ms to 4 s, and some calls hang until the 30-second default client timeout. By 12:15 checkout threads are waiting on it, checkout p99 reaches 30 s and conversion drops by 40%, although the retailer's own services are healthy. The vendor's status page says nothing. What do you do in the next ten minutes, and which timeouts, fallbacks and dependency budgets do you put in place afterwards?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** checkout asks an outside company how much tax to charge, and that company has become very slow. Every shopper's checkout now waits for the answer, so four in ten shoppers give up, even though everything the retailer runs itself is fine.

**The everyday analogy:** a supermarket till needs a price check on one item, so the cashier phones the stockroom and waits, while the queue behind grows. The stockroom has stopped answering promptly, and every till is now holding a phone. A sensible cashier charges the shelf price, notes the item and corrects it later. Where the analogy breaks: a wrong tax figure can't always be "corrected later" with a shrug; finance has to agree in advance who absorbs the difference.

#### Architectural answer

**1. Root cause / core challenge**

The retailer is healthy, but it has lent its capacity to the vendor. Little's law says that in-flight work equals arrival rate times time in the system. At an illustrative 300 checkouts a second:

- **Before:** 300 × 0.08 s = **24** checkouts waiting on tax at any moment.
- **At 4 s:** 300 × 4 = **1,200** waiting.
- **For calls that hang to 30 s:** each one holds a slot 375 times longer than normal.

So the checkout service's worker or connection pool fills with tax calls, and checkouts that would succeed wait behind them. That is why p99 equals the timeout: **30 s is not the vendor's latency, it is your timeout's latency.**

Check where "30 seconds" comes from. In .NET, `HttpClient.Timeout` defaults to 100 s, but the standard resilience handler (`AddStandardResilienceHandler`) sets a **30 s total timeout**, a **10 s attempt timeout** and **3 retries**. A hanging call can therefore be tried three times and still fail at 30 s. Its circuit breaker only counts failures and timeouts, so a steady 4 s *success* never opens it. Defaults built for availability are the wrong tool for a latency budget.

**How to prove it:** dependency spans for the tax host show duration rising at 12:10 while the retailer's own spans stay flat. Count in-flight tax calls per pod against the pool size, and count attempts per checkout to expose hidden retries. A synthetic probe from two regions shows whether the vendor is slow for everyone.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect checkout.**

1. **Cut the tax call's time budget now.** Through dynamic configuration, set the attempt timeout to about 800 ms (roughly ten times normal p50), allow no retries, and set the total to the same 800 ms. This alone frees most of the 1,200 slots.
2. **Switch on the fallback.** On timeout, compute tax from a cached rate table keyed by ship-to region and product tax class, mark the order `tax_estimated`, and recalculate it asynchronously when the vendor recovers. If no fallback exists yet, open a breaker that fails fast to a "tax unavailable, try again shortly" page for a few minutes. Losing some checkouts honestly is better than holding them for 30 s.
3. **Escalate to the vendor with evidence,** not a status-page check: timestamps, request IDs and your probe results.

**Durable fix: a dependency budget, not a default.**

4. **Give every synchronous dependency a written slice of the checkout p99.** For example, if checkout's p99 target is 1.5 s, tax gets 300 ms including any retry (illustrative). The timeout comes from the budget, not from a library default.
5. **Bulkhead the tax client.** Use a rate limiter with a small permit count and a queue of zero, so a slow vendor can only take a bounded share of threads.
6. **Make the breaker latency-aware.** Treat slow calls above the budget as failures, so a 4 s "success" counts.
7. **Precompute where you can.** Calculate tax when the basket changes, not only at the final submit. Cache results by basket hash for minutes, so the payment step rarely calls the vendor at all.

```csharp
// shape only - check the current docs
services.AddHttpClient<TaxClient>()
  .AddResilienceHandler("tax", b => {
    b.AddTimeout(TimeSpan.FromMilliseconds(300));
    b.AddConcurrencyLimiter(permitLimit: 64, queueLimit: 0);
  });
```

**Guardrail.** Alert on any dependency whose p99 passes its budget for five minutes. Add a monthly game day that injects 4 s of latency into the tax stub and fails if checkout p99 rises above target.

```mermaid
flowchart LR
  CO["Checkout request"] --> BUD["Tax budget<br/>300 ms, no retry"]
  BUD -->|"in time"| VEN["Tax vendor"]
  BUD -->|"timeout or open"| EST["Rate-table estimate<br/>flag tax_estimated"]
  EST --> REC["Async recalculation<br/>when vendor recovers"]
  VEN --> PAY["Payment"]
  EST --> PAY
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Short timeout, no retry | Frees threads within seconds | More checkouts hit the fallback in a blip |
| Rate-table estimate | Checkout keeps converting | Small tax differences; finance and tax owners must approve absorbing them |
| Precompute on basket change | Vendor off the payment path | More vendor calls in total; check per-call pricing in the contract |

**Where this stops working:** some jurisdictions or marketplace rules need an exact, vendor-certified figure on the invoice. There you can't estimate, so the honest fallback is to hold the order as "payment authorised, invoice pending", or to stop selling into that region during the outage.

**Edge cases and exceptions:**

- **Retries with a non-idempotent call.** Some tax APIs *commit* a transaction record as well as quoting. A retry after a timeout can record tax twice. Separate "quote" from "commit", and send an idempotency key on commit.
- **Cached rate tables go stale at midnight.** A rate change that takes effect at 00:00 makes the fallback wrong from that minute. Load future-dated rates with their effective date, and refuse the fallback for regions whose table is older than its refresh interval.

#### Follow-up question and quick answer

> **Follow-up:** The vendor's contract promises 99.9% availability. Why didn't that protect you?
>
> **Quick answer:** Availability counts errors, and a 4 s answer is not an error. Ask for a latency term per percentile (for example p99 under a stated figure, measured at their edge) with service credits. But don't rely on it: your own budget and fallback are the only controls that act within seconds.

> 🔗 **Go deeper:** [Pattern: Timeout](#dp-resilience/h-pattern-timeout) · [Q76. Hidden SDK retries turn throttling into 28-second checkouts](#perf-m02/h-q76-hidden-sdk-retries-turn-throttling-into-28-second-checkouts) · [Q71. Downstream work outlives a 2-second payment deadline](#perf-m02/h-q71-downstream-work-outlives-a-2-second-payment-deadline)

### Q479. Payee-name check slowdown spreads to balance views

> **Scenario.** At 12:30 an industry payee-name checking service slows from 150 ms to 3 s. A bank calls it synchronously before each payment to a new payee, from the same mobile back end that serves balances. By 12:40 payment submission p99 is 7 s, the back end's worker pool is exhausted, and balance views, which never call the service, are slow too. What do you do now to protect balances and payments, and what isolation and fallback design do you adopt afterwards?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before money goes to someone new, the bank checks that the name matches the account, using a shared industry service. That service is slow, and because the same servers also show customers their balances, people who only want to see their balance are stuck in the same queue.

**The everyday analogy:** a pharmacy has one counter. A customer with a new prescription waits while the pharmacist phones the surgery to confirm it, and the surgery's line keeps ringing. Behind them, people who only want to pay for toothpaste can't reach the till. Open a second till for the toothpaste and the queue of quick customers vanishes. Where the analogy breaks: in the pharmacy everyone can see the problem; in software the balance requests time out silently, and dashboards blame the balance service.

#### Architectural answer

**1. Root cause / core challenge**

This is a missing **bulkhead**: one shared worker pool serves a fast, high-volume journey (balances) and a slow, low-volume one (new-payee payments). By Little's law, threads held by the check equal its call rate times its latency. With an illustrative 60 new-payee checks a second:

- **Before:** 60 × 0.15 s = **9** threads busy on the check.
- **Now:** 60 × 3 s = **180** threads, plus retries and the payment's own work, which is why submission p99 is 7 s, not 3.

If the pool is 200 workers (illustrative), the check alone consumes nearly all of it. Balance requests, each needing a few milliseconds of real work, queue for a free worker. Their latency is now **queueing time**, not service time.

A second effect makes it worse. Slow users retry, and mobile apps often refresh balances when a screen reappears, so arrival rate rises just as capacity falls.

**How to prove it:** for a slow balance request, the trace shows a long gap *before* the handler starts. Pool metrics show busy workers at the limit and a growing queue. Group in-flight requests by route: most of them are payee checks.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect balances, then payments.**

1. **Cap the check's share of the pool now.** Add a concurrency limit on the payee-check client, for example 40 in flight with no queue (illustrative), through runtime configuration. Requests over the cap fail fast into the fallback in step 2. Balances recover within a minute because most workers are released.
2. **Apply the scheme's fallback for "check unavailable".** Many name-check rulebooks expect the payer to see a warning such as "we couldn't check this name" and choose whether to proceed. Confirm your scheme's exact rule and your fraud team's policy before you rely on it. Show that message after a 1 s timeout instead of making the customer wait 3 s or more.
3. **Scale out the back end** as a supporting step only. More pods add more workers, but the cap is what stops the check from taking them all.

**Durable fix: isolate by journey.**

4. **Separate deployments or at least separate pools.** Run balances and payment initiation as separate workloads behind the gateway, each with its own autoscaling and pool. Inside the payment service, give the payee check its own client with a concurrency limit and a latency-aware circuit breaker.
5. **Move the check earlier and make it asynchronous where the journey allows.** Start the name check when the customer *adds* a payee, while they type the amount. Cache the result for that payee and session. By the time they press Pay, the answer is usually already there.
6. **Use non-blocking I/O end to end,** so waiting doesn't pin a thread. Still keep the concurrency cap: async code saves threads, but it doesn't stop outstanding calls from piling up.

**Guardrail.** Each route gets its own latency SLO and burn-rate alert. A pre-release load test injects 3 s of latency into the name-check stub and fails if balance p99 moves at all.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Concurrency cap with fast fallback | Balances immune within minutes | Some customers see "couldn't check" and may abandon |
| Separate workloads per journey | Faults stay in their journey | More deployments, pools and dashboards to run |
| Check at add-payee time | Hides vendor latency from the Pay step | Result can be stale if the account changes in between; set a short reuse window |

**Where this stops working:** if the regulator or scheme says a payment must not proceed without a successful check, the fallback is a delay rather than a warning. Then isolation still protects balances, but payments to new payees will queue or fail until the service recovers, and you need a clear customer message.

**Edge cases and exceptions:**

- **Cached "match" for a re-used payee.** If the bank caches a successful match too long, a payee account taken over by a fraudster keeps showing a green tick. Keep the reuse window short, and re-check when the payee's details change.
- **The cap is per pod, not per fleet.** With 50 pods and a cap of 40, up to 2,000 calls can be in flight against the shared service, which may slow it further. Size the per-pod cap from a fleet-wide budget and the pod count.
- **Gateway timeouts shorter than the fallback.** If the API gateway times out at 2 s but the fallback triggers at 3 s, customers see a generic error instead of the warning. Set the fallback timeout below every outer timeout.

#### Follow-up question and quick answer

> **Follow-up:** Why not just make the payee check asynchronous everywhere and let the payment go first?
>
> **Quick answer:** The check exists to stop misdirected and fraudulent payments before the money leaves. With instant payments, "check after sending" is too late to recall the money. Move the check earlier in the journey instead, so it runs while the customer is still typing.

> 🔗 **Go deeper:** [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [Q54. Eleven synchronous calls inside one checkout](#perf-m02/h-q54-eleven-synchronous-calls-inside-one-checkout)

### Q480. Slow news site stalls link previews and posting

> **Scenario.** At 18:00 a breaking story means that 30% of new posts on a social network contain a link to one news site. The posting service fetches each link to build a preview before it saves the post, and the news site, overwhelmed itself, now takes 20 seconds to respond. By 18:05 post-creation p99 is 20 s and the posting workers are all waiting, so posts without links fail too. What do you do now, and how do you redesign link enrichment afterwards?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when someone posts a link, the app visits the linked page to make a little preview card, and it won't save the post until the card is ready. One busy news site is now taking 20 seconds to answer, so every posting worker is stuck waiting, and even plain text posts fail.

**The everyday analogy:** a newspaper sub-editor refuses to send any page to the printer until its photo arrives, and the photographer for tonight's big story is stuck in traffic. Soon pages with no photos at all are piled up behind the one waiting for a picture. A sensible editor prints the text now and drops the photo into the later edition. Where the analogy breaks: the printer has one press, but a posting service can give link fetching its own separate workers, so you never have to choose one queue.

#### Architectural answer

**1. Root cause / core challenge**

A nice-to-have enrichment sits on the **critical path** of a must-have write, and it calls a site you don't control. Little's law shows the scale. At an illustrative 2,000 posts a second:

- 30% contain the link: 600 fetches a second.
- Each takes 20 s: 600 × 20 = **12,000** fetches in flight.
- With, say, 500 posting workers (illustrative), every worker is waiting on the news site within a second or two.

Posts without links need a few milliseconds of work but can't get a worker, so they time out too. The fault spreads from *one domain* to *every post*.

Two more effects add to the problem. First, the network is now one of the reasons the news site is slow: thousands of preview fetches for the same URL hit an origin that is already overloaded. Second, retries from your clients resubmit posts, so arrival rate rises.

**How to prove it:** group posting spans by the domain of the fetched link. One domain owns almost all the time. Worker pool saturation coincides with that domain's latency, not with post volume.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect posting.**

1. **Turn preview fetching off on the write path.** Flip the feature flag that skips enrichment, or set its timeout to 300 ms. Posts save with a plain link. Posting recovers in seconds.
2. **Block the hot domain from synchronous fetch** if the flag is coarse: a per-domain deny list for live fetches only.
3. **Serve a preview from cache where you have one.** Thousands of posts share the same handful of URLs. The first successful fetch, or the site's own metadata from an earlier article, can serve them all.

**Durable fix: enrichment after the write.**

4. **Save first, enrich later.** The post is committed and visible immediately with the raw link. An event (`PostCreated` with links) goes to a queue. Enrichment workers fetch, build the card and update the post. Clients refresh the card when it arrives.
5. **Collapse duplicate fetches.** Normalise URLs (strip tracking parameters), then cache previews by normalised URL with a TTL. Use single-flight so only one fetch per URL runs at a time; others wait for its result.
6. **Bulkhead per domain.** Limit concurrent fetches per destination domain (for example 20, illustrative) and fail fast beyond that. A per-domain circuit breaker stops you hammering a struggling site. That is also good citizenship.
7. **Bound every fetch:** connect timeout of about 1 s, total of about 3 s, a maximum body size, and only the `<head>` portion read.

**Guardrail.** Posting's SLO excludes enrichment entirely, and a test asserts that post creation never calls the network for previews. A chaos test makes a stub site answer in 30 s and checks that posting p99 is unchanged.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Enrich after the write | Posting never waits on the internet | Cards appear a moment later; clients must handle an update |
| Shared preview cache | One fetch serves thousands of posts | A preview may lag an article edit; keep the TTL short for news |
| Per-domain bulkhead | One bad site can't take every worker | Popular sites may hit the cap during spikes, so previews lag |

**Where this stops working:** if the product insists that a post must never appear without its card, for example for advertising disclosures, you can't enrich after the write. Then hold *that* post type in a "pending" state for the user only, not on the shared worker path.

**Edge cases and exceptions:**

- **Fetching a URL on behalf of users is a request-forgery risk.** A link to an internal address, or one that redirects there, can make your fetcher read internal services. Resolve DNS first, refuse private and link-local ranges after every redirect, and run fetchers in an isolated network segment.
- **The same URL in many shapes.** Tracking parameters, mobile subdomains and short links all defeat the cache. Normalise before caching and follow redirects once at enrichment time, storing the final canonical URL.
- **A site that blocks crawlers.** Some sites return a challenge page instead of metadata, and you'd cache "Access denied" as the card. Treat non-200 or missing metadata as "no preview", with a short negative-cache TTL.

#### Follow-up question and quick answer

> **Follow-up:** Product says the card appearing two seconds late makes the post look broken. What now?
>
> **Quick answer:** Render the card client-side from cache when the URL is already known, which covers most viral links. For new URLs, show a neat placeholder with the domain and title from the user's own share sheet, then swap in the full card. A brief placeholder beats a failed post.

> 🔗 **Go deeper:** [Q55. Nine-second photo post made asynchronous](#perf-m02/h-q55-nine-second-photo-post-made-asynchronous) · [Pattern: Fallback](#dp-resilience/h-pattern-fallback)

### Q481. Twelve business lines handle a slow fraud vendor differently

> **Scenario.** At 10:20 an external fraud-scoring service used by 12 business lines of a banking group slows from 60 ms to 900 ms at p99. Each line built its own fallback: three fail open, five fail closed and decline good customers, and four simply wait. By 10:35 card declines are up 18%, two online channels are timing out, and fraud exposure on the fail-open lines is unknown. What does the war room decide now, and what group standard for dependency degradation and risk appetite do you set afterwards?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a fraud-checking service that the whole bank relies on has become slow. Each part of the bank reacts differently: some let every payment through unchecked, some block good customers, and some make customers wait until their app gives up. Nobody can say how much fraud risk the bank is carrying right now.

**The everyday analogy:** a jewellery chain sends every high-value piece to an outside hallmarking lab before sale. When the lab slows down, each of twelve branches improvises: some sell without the stamp, some refuse all sales, some keep customers waiting at the counter. Head office has no idea how many unstamped pieces left the shops. Where the analogy breaks: jewellery can be recalled later; an approved fraudulent card payment usually can't, so the cost of "fail open" lands within minutes.

#### Architectural answer

**1. Root cause / core challenge**

The technical fault is a slow vendor. The incident is a **governance gap**: degradation behaviour is a *risk decision* that was made twelve times by engineers, with no owner of the group's risk appetite. The arithmetic of each choice:

- **Wait:** 900 ms p99 inside a card authorisation slice of, say, 100 ms (illustrative) means the call overruns and the whole authorisation risks the scheme timeout. That explains the two online channels timing out.
- **Fail closed:** declines rise for good customers. An 18% rise in declines is revenue lost now and customers who switch cards.
- **Fail open:** no decline cost, but exposure grows with every unscored payment. It is unknown because nobody logged which payments skipped scoring.

None of the three is wrong in all cases. Each is right for some **combination of value, channel and customer risk**, and that combination is a policy, not code.

**How to prove it:** per line, count authorisations by scoring outcome (scored, timed out then approved, timed out then declined) per minute. That one table turns "unknown exposure" into a number.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect the highest-value journeys.**

1. **The incident commander asks the group fraud lead (the risk owner on the bridge) for one interim policy,** applied to all 12 lines through configuration:
   - Under a low-value threshold, with a known device and a good history: approve on in-house rules, and **log every unscored payment** for post-event review.
   - Above the threshold, or with a new device or payee: step-up authentication where the channel supports it, otherwise decline with a retry message.
   - Everyone waits no longer than a fixed scoring timeout, for example 150 ms (illustrative), never "until it answers".
2. **Start counting exposure.** The unscored-payment log is replayed through the vendor when it recovers, and alerts go to the fraud operations team.
3. **Engage the vendor with evidence** and check whether a secondary region or endpoint is available under the contract.

**Durable fix: one standard, many implementations.**

4. **Publish a group dependency-degradation standard.** Each critical dependency gets a **degradation profile**: timeout, fallback per risk tier, logging and replay. The risk owner signs the profile; engineering implements it. Fraud scoring is the first.
5. **Set risk appetite in numbers.** For example, the maximum unscored value per hour per line, and the maximum decline rate uplift tolerated before switching tier (illustrative figures set by the risk committee). When the bound is hit, the fallback tightens automatically.
6. **Provide it as a platform capability.** A shared scoring-client library or sidecar policy enforces the timeout, tiered fallback and replay log, so a line can't quietly "simply wait".
7. **Reduce dependence.** Keep an in-house rules engine or a lighter model warm as the tier-1 fallback, and test it monthly.

**Governance.** The operational risk committee owns the standard. The architecture review board checks every new critical dependency for a signed profile. Success is measured by quarterly game days in which all 12 lines show the same behaviour within a minute, plus "time to known exposure" during real incidents.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One group policy | Consistent, explainable risk | Some lines lose flexibility tuned to their product |
| Tiered fail-open with replay | Keeps good customers paying | Real fraud losses inside the appetite; must be funded |
| Warm in-house fallback model | Better than blind approve | Build, run and validate a second model |

**Where this stops working:** if one line's product has a fundamentally different risk profile, such as high-value business payments, a single threshold is wrong. The standard then needs per-product tiers, still signed by the same risk owner, rather than one number for all.

**Edge cases and exceptions:**

- **Fraudsters notice fail-open quickly.** Attackers probe for windows when checks are skipped. Cap fail-open by value *and* velocity per card, and flag any card whose unscored count spikes.
- **Replay can't undo approved payments.** Replaying unscored payments finds fraud after the money moved. It is for detection, chargeback and blocking the card, not prevention. Size the appetite with that in mind.
- **Partial slowness.** The vendor may be slow only for some request types, such as large feature payloads. A single health flag will flip too often or too rarely, so judge health by latency per request class.

#### Follow-up question and quick answer

> **Follow-up:** The CRO asks why engineers ever had authority to choose fail open. What is your answer?
>
> **Quick answer:** Because nobody made the choice explicit, the code made it by default. The fix is the signed degradation profile: the CRO's committee chooses the behaviour and its limits, and engineering's job is to implement and test it.

> 🔗 **Go deeper:** [Pattern: Fallback](#dp-resilience/h-pattern-fallback) · [Q58. Fraud model overruns a 40 ms authorisation slice](#perf-m02/h-q58-fraud-model-overruns-a-40-ms-authorisation-slice)

### Q482. Hosted search vendor degrades for twenty brands at once

> **Scenario.** At 13:00 on a Saturday, the hosted commerce search service used by a retail group's 20 brands degrades in one region, and search p99 rises from 120 ms to 5 s. About 35% of revenue starts with a search, and no brand has a fallback because the vendor contract promised high availability. By 13:20 revenue is down 25% against the same hour last week. What do you do in the next hour, and how do you decide afterwards what fallback, exit option or second supplier is worth paying for?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** twenty shops in the group all use the same outside search box, and it has become very slow on a busy Saturday. A third of sales begin with a search, so sales have dropped by a quarter, and no shop has a plan B because everyone assumed the supplier would never fail.

**The everyday analogy:** a shopping centre has one digital directory kiosk at every entrance, all run by the same contractor. On a busy Saturday the kiosks freeze, and shoppers who came for one thing wander, give up and leave. Not one shop kept a printed floor plan, because the contract said the kiosks never go down. Where the analogy breaks: a printed plan costs pennies, but a software fallback costs engineering time across twenty brands, so you have to decide which brands earn one.

#### Architectural answer

**1. Root cause / core challenge**

Do the revenue arithmetic first. If 35% of revenue starts with search and total revenue is down 25%, then search-led revenue has lost about 25 ÷ 35 = **71%** of its value. So most search sessions are failing, not just slowing. A 5 s p99 also means many users never see results at all, because front-end and gateway timeouts fire first.

The structural cause is **concentration risk**. Twenty brands share one supplier, one region and no fallback. That was an architecture decision made through procurement: "high availability" in a contract is a promise about the supplier's service, usually measured as availability, not latency, and paid as credits that are tiny next to lost sales.

**How to prove it:** per brand, compare search requests, zero-result and timed-out searches, and search-to-basket conversion against last Saturday. A synthetic search from another region tells you whether the vendor's other regions are healthy.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect the highest-revenue path.**

1. **Cut the search timeout to about 800 ms** (illustrative) in the front end and gateway, so pages render without results instead of hanging. Show "browse by category" prominently when search times out.
2. **Ask the vendor to move the group's traffic to a healthy region,** if the contract and the product allow it. If you control the endpoint, switch DNS or the client base URL yourself, after checking that the index in that region is current.

**Next 45 minutes: a degraded but useful search.**

3. **Serve head queries from cache.** A small set of popular queries covers a large share of traffic (measure your own distribution). Serve the last good results for those from the CDN or a cache, with a TTL of hours.
4. **Route merchandising to category pages.** Homepage banners and the search box suggestions point at category listings, which come from your own catalogue database.
5. **Communicate** through the incident commander: one status line per brand, one owner per action, and a review every 15 minutes.

**Afterwards: decide with expected loss, not fear.**

6. **Price the exposure per brand.** Expected annual loss ≈ (search-led revenue per hour) × (fraction lost during an incident) × (expected degraded hours per year). Take degraded hours from the vendor's history and industry data; label them estimates.
7. **Compare against four options, cheapest first:**

| Option | What it covers | Relative cost |
|---|---|---|
| Timeouts plus cached head queries | Partial results for most traffic | Low; a sprint per brand on shared code |
| Multi-region with the same vendor | Regional faults | Licence uplift; tested failover |
| Basic in-house fallback search | Vendor-wide faults; lower relevance | Medium; one platform team for all brands |
| Second supplier, active | Vendor failure and commercial exit | High; dual indexing, relevance tuning twice |

8. **Fund it as a group platform capability,** not 20 brand projects. The fallback and the failover runbook are built once and offered to every brand. Brands above a revenue-at-risk threshold must adopt it.
9. **Negotiate the contract with the evidence:** latency terms per percentile, regional failover on request, and data export in a usable format as an exit option.

**Governance.** The group CTO and CFO decide at the investment forum, using the expected-loss table. Success means an annual vendor-loss drill in which search-led revenue stays above an agreed share of normal (for example 70%, illustrative).

**3. Key trade-offs**

- **Cached head queries** are cheap, but stale stock and prices in cached results can mislead; show stock from your own service on the product card.
- **A second supplier** removes concentration risk, but relevance tuning, synonyms and merchandising rules must be kept in step, which is often the real cost.
- **Group mandates** cut duplicated work, but small brands may pay more than their exposure justifies; tier the mandate by revenue at risk.

**Where this stops working:** if the vendor also hosts merchandising, personalisation and recommendations, a search fallback alone leaves most of the experience broken. Then the real choice is whether those capabilities are core enough to own, which is a sourcing strategy decision, not an incident fix.

**Edge cases and exceptions:**

- **Failing over to a stale index.** The healthy region may be minutes or hours behind on catalogue updates, so you show sold-out items or old prices. Check index freshness per region in the runbook before switching.
- **Cached results leak personalisation.** If the vendor personalises results, a shared cache can serve one customer's tailored list to everyone. Cache only the non-personalised version.
- **Expected-loss maths ignores customer churn.** One bad Saturday can push loyal customers to competitors. Add a churn estimate, labelled as such, so cheap brands aren't underprotected.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why you can't just claim the service credits. What do you say?
>
> **Quick answer:** Credits are usually a share of the monthly fee, while the loss is a share of Saturday revenue across 20 brands. Show the two numbers side by side. The contract is a weak lever; your own fallback and an exit option are the real controls.

> 🔗 **Go deeper:** [Q191. Core ledger SaaS with no latency terms](#perf-m04/h-q191-core-ledger-saas-with-no-latency-terms) · [Pattern: Fallback](#dp-resilience/h-pattern-fallback)

### Q483. Scale-out pods trip Key Vault throttling at kick-off

> **Scenario.** At 20:00, as a cup final kicks off, a social app's live-chat service scales from 80 to 500 pods. Each new pod reads 30 secrets from Azure Key Vault at start-up, and Key Vault starts throttling the requests. By 20:04 new pods are crash-looping on secret-fetch timeouts, the existing 80 pods are overloaded, and chat send p99 is 5 s. What do you do in the next ten minutes, and how do you change secret loading so that scaling never depends on a Key Vault call per pod?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** at the biggest match of the year, the chat service tries to add hundreds of extra servers, and every one of them asks the secrets vault for 30 passwords as it starts. The vault limits how many requests it answers, so the new servers fail and restart, and the old ones are left carrying the whole crowd.

**The everyday analogy:** a stadium brings in 420 extra stewards at kick-off, and each must collect 30 keys from one key cabinet with one clerk. The clerk can hand out only so many keys a minute; stewards who wait too long give up, rejoin the back of the queue and ask again. The fix is to hand each steward a pre-packed key ring before the gates open. Where the analogy breaks: copying keys in software is free, which is exactly why you must still decide who is allowed to hold a copy.

#### Architectural answer

**1. Root cause / core challenge**

Do the arithmetic. 420 new pods × 30 secrets = **12,600** secret reads in a burst. Learn's Key Vault limit for secret reads is **4,000 transactions per 10 seconds per vault per region**, with a subscription-wide cap of five times the per-vault limit. So even perfectly paced, the burst needs about 12,600 ÷ 400 per second ≈ **32 seconds** of the vault's whole budget.

It isn't paced. Every pod starts at once, gets 429s, retries, times out, crashes and restarts, and **each restart reads all 30 secrets again**. Crash loops multiply the demand while the healthy pods wait. Meanwhile the 80 old pods carry six times their planned load, so chat send p99 rises to 5 s.

A secret `GET` is a Key Vault **data-plane** call, and Key Vault throttles those per vault. A per-pod remote dependency at start-up makes **scale-out speed a function of someone else's rate limit**.

**How to prove it:** vault metrics (`ServiceApiResult` by status code) show 429s starting at 20:00. Pod events show restarts with secret-fetch timeouts. `SecretGet` volume in the vault's audit log tracks pod starts × 30, not traffic.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect chat send.**

1. **Slow the scale-out so start-ups fit the budget.** Change the HPA `behavior.scaleUp` policy to add, say, 60 pods per minute (illustrative). That is 60 × 30 = 1,800 reads a minute, far below the vault's 24,000 a minute, leaving room for retries.
2. **Stop crash loops from re-reading.** Raise the start-up probe's failure threshold so pods wait and retry with back-off and jitter instead of restarting.
3. **Shed non-essential chat load** on the 80 old pods: typing indicators, read receipts and reaction counts off by feature flag, so message send keeps its capacity.

**Durable fix: load secrets per cluster, not per pod.**

4. **Sync once, mount many.** Use one component that reads Key Vault and writes a Kubernetes Secret, which pods mount. The Azure App Configuration Kubernetes provider resolves Key Vault references into a generated Secret, with a separate Key Vault refresh interval of at least 1 minute. Vault reads then scale with the **refresh interval**, not with pod count: 30 secrets per refresh, whether you run 80 pods or 5,000.
5. **Need fewer secrets.** Replace connection strings with Microsoft Entra authentication through workload identity wherever the target supports it. Thirty secrets often become five.
6. **Protect the synced Secret.** Restrict reading it with namespace RBAC, enable KMS encryption for etcd, and mount it as files so a rotation reaches running pods.
7. **Pre-scale for known kick-offs.** Scale to the expected size 20 minutes before a scheduled event, for example with a cron trigger in KEDA, so the burst happens before the crowd arrives.

```mermaid
flowchart LR
  KV["Key Vault"] -->|"30 reads per refresh"| PROV["Config provider<br/>one per cluster"]
  PROV --> KS["Kubernetes Secret"]
  KS --> P1["Chat pod 1"]
  KS --> P2["Chat pod 2"]
  KS --> PN["Chat pod 500"]
```

**Guardrail.** A scale test starts 500 pods in one minute against a staging vault and fails if any pod reads Key Vault directly. Alert on any 429 from the vault.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Throttled scale-up | Stops crash loops at once | Slower to reach capacity; pair with pre-scaling |
| Cluster-level sync to a Kubernetes Secret | Vault load independent of pod count | Secret values live in etcd; needs KMS and tight RBAC |
| Entra authentication instead of secrets | Fewer secrets, nothing to rotate | Each target service must support it |

**Where this stops working:** if a security policy forbids secrets in etcd, cluster-level sync isn't allowed. Then cache secrets per node rather than per pod, keep a small per-pod read with jittered start-up, and size the scale-up rate from the vault's budget, since pod count again drives vault load.

**Edge cases and exceptions:**

- **Splitting across vaults.** Spreading secrets over several vaults raises each vault's headroom, but the subscription-wide cap still applies. Count every vault in the subscription before you split.
- **Rotation during a match.** If a secret rotates while pods are starting, half the fleet may hold the old value. Use overlapping credentials so both versions work for a while.
- **Mounting as environment variables.** A Secret consumed as environment variables never updates in a running pod. Mount it as a file and reload on change, or plan a rolling restart after rotation.

#### Follow-up question and quick answer

> **Follow-up:** Why not just ask Microsoft for a higher Key Vault limit?
>
> **Quick answer:** Even a higher limit keeps start-up time proportional to pod count and to someone else's service health. Learn's own guidance is to cache secrets rather than read them per request or per instance. Removing the per-pod dependency fixes the shape of the problem, so you can scale without asking anyone.

> 🔗 **Go deeper:** [Q901. Key Vault 429s during a checkout on-sale](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale) · [Azure App Configuration and the Kubernetes provider](#k8s-secrets-config/h-azure-app-configuration-and-the-kubernetes-provider) · [Q465. Six hundred pods fetch one snapshot and crash-loop](#perf-m10/h-q465-six-hundred-pods-fetch-one-snapshot-and-crash-loop)

### Q484. Lagging FX feed turns quotes into rejections

> **Scenario.** At 08:01 a bank's primary FX rate vendor feed falls four seconds behind the market. The pricing engine keeps quoting from it, because the feed is still connected and ticking, and by 08:06 the rejection rate at execution has risen from 0.5% to 22% as clients trade on prices that have already moved. A secondary vendor feed is available but needs a manual switch. What do you do right now, and how do you detect feed staleness and fail over automatically afterwards?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the bank's currency prices come from an outside data feed, and that feed is now four seconds out of date. The bank keeps showing those prices, clients try to trade on them, and more than a fifth of trades are rejected because the real price has already moved. A backup feed exists, but someone has to switch it by hand.

**The everyday analogy:** a bureau de change at an airport updates its rate board by phone from the main office. The line still works and the clerk keeps changing the numbers, but each update is a few seconds old by the time it goes up. On a calm day nobody notices; when rates jump, travellers keep picking a rate the till then refuses. Where the analogy breaks: the clerk can glance at a news screen to spot a lag; a pricing engine only notices if you build that second look in.

#### Architectural answer

**1. Root cause / core challenge**

The health check measures **connection and tick rate**, not **freshness**. A feed that is connected and ticking but four seconds behind looks perfectly healthy. That is the classic "alive but wrong" failure.

Rejections follow from simple arithmetic. Execution accepts a trade only if the live price is within a tolerance of the quoted price. At an illustrative market drift of 0.5 pips a second in a busy 08:00 open, a 4 s lag means quotes are about 2 pips off. With an illustrative tolerance of 1 pip, most trades in moving pairs fail, while trades in quiet pairs still pass. That explains 22% rather than 100%.

Each rejection also costs more than one trade. Clients retry, which adds load, and some go to another bank.

**How to prove it:** for each tick, compare the vendor's source timestamp with your receive time. The gap jumps from milliseconds to about 4 s at 08:01. Compare each pair's mid-price on the primary feed with the secondary feed: they diverge in the same direction as the market moves.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect execution quality.**

1. **Switch to the secondary feed now.** It is the cheapest safe lever, and the cost of waiting is visible in the rejection rate. The trading desk head (the decision owner on the bridge) approves; the switch takes seconds.
2. **If the switch isn't immediately possible,** widen spreads and shorten quote validity for the most volatile pairs, or pause streaming prices for them and quote on request.
3. **Tell clients briefly** through the sales desk that rejections were caused by a stale price feed and pricing is restored.

**Durable fix: freshness-aware feed arbitration.**

4. **Measure staleness per pair, continuously.** Combine three signals:
   - **Age:** receive time minus source timestamp, with clocks synced so the number means something.
   - **Divergence:** primary mid versus secondary mid beyond a threshold for longer than a short window.
   - **Content movement:** a pair that ticks but whose price hasn't changed while the other feed moves.
5. **Arbitrate automatically, per pair.** The feed handler publishes the fresher source for each pair. If both are stale, it marks the pair **unpriceable** and stops quoting it rather than quoting old prices.
6. **Add hysteresis.** Switch after staleness persists for, say, 500 ms, and switch back only after the primary is healthy for minutes (both illustrative). This avoids flapping between feeds.
7. **Make the quote carry its age.** Execution checks the quote's source age, and rejects or re-prices on the bank's side before the client's trade fails.

**Guardrail.** Alert on feed age per pair at p99, not on connection state. A weekly test replays a recorded feed with injected lag and checks that failover happens within the target time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Automatic per-pair failover | Seconds instead of minutes | Risk of switching on false alarms; needs hysteresis |
| Stop quoting stale pairs | No bad prices shown | Lost flow for those pairs during the gap |
| Two vendors always on | A live comparison source | Second licence and feed infrastructure |

**Where this stops working:** if both vendors take prices from the same upstream source, they lag together and divergence never fires. Then you need an independent reference, such as executable prices from your own liquidity providers, to measure freshness against.

**Edge cases and exceptions:**

- **Clock skew pretends a feed is stale.** If your servers' clocks drift by a second, every age measurement is off by a second. Monitor clock offset and stop using age when it exceeds a bound, relying on divergence instead.
- **Quiet markets look stale.** In thin hours a pair may genuinely not move for seconds. Use the age signal for "is it late", and the content signal only when the other feed *is* moving.
- **Switching mid-stream reprices open quotes.** Clients holding a quote from the old feed may see a jump. Expire open quotes at the switch and re-stream.

#### Follow-up question and quick answer

> **Follow-up:** Why not average the two feeds all the time instead of choosing one?
>
> **Quick answer:** Averaging hides staleness instead of removing it: a 4 s-old price still drags the average towards the past. Choose the fresher source per pair, and use the other only as a referee.

> 🔗 **Go deeper:** [4. The market data staleness guard](#fin-trading-anatomy/h-4-the-market-data-staleness-guard) · [Q82. Stale FX rates outlive a 30-second quote window](#perf-m02/h-q82-stale-fx-rates-outlive-a-30-second-quote-window)

### Q485. Provider status page stays green while writes slow sixfold

> **Scenario.** At 09:40 the managed database service in a retail group's main cloud region shows write p99 six times higher than normal for 30 of its teams. The provider's status page stays green until 10:25. Each team opens its own support ticket, and nobody has the authority or the evidence to evacuate to the secondary region. By 10:15 order capture is running at half rate. What do you do in the war room now, and what health signals and evacuation criteria do you agree for the group afterwards?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the cloud database that 30 teams use has become much slower to save data, and the provider's public page still says everything is fine. Each team is talking to support on its own, nobody is allowed to move to the backup region, and orders are coming in at half speed.

**The everyday analogy:** a motorway sign says "no delays" while traffic crawls, and every driver phones the highway authority separately to report it. Nobody is allowed to open the diversion route because the sign still says the road is fine. Where the analogy breaks: drivers can see the jam with their own eyes; teams in a war room only see it if someone combines thirty dashboards into one view.

#### Architectural answer

**1. Root cause / core challenge**

Three gaps turned a provider fault into a 45-minute business outage:

- **The wrong health signal.** Learn describes the Azure status page as a global view, good for **widespread** incidents, and recommends **Service Health** (personalised to your subscriptions) and **Resource Health** (per resource) instead. A partial slowdown affecting some customers may never reach the public page quickly.
- **No pooled evidence.** Thirty tickets look like thirty small problems to the provider, and none of them proves a regional pattern.
- **No decision rights.** Evacuation criteria and an owner were never agreed, so nobody could act.

Why half rate? Order capture holds a pool of database connections. Throughput ≈ connections ÷ write time. With an illustrative 200 connections and a mean write of 10 ms, the ceiling is 20,000 writes a second; if the *mean* write time doubles while p99 rises sixfold, the ceiling halves to 10,000.

**How to prove it:** one group dashboard showing write p99 for all 30 teams' databases, by region, on one chart. Thirty lines lifting together at 09:40 is regional evidence, not 30 local bugs.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect order capture.**

1. **Declare one group incident with one commander.** Merge the 30 tickets into one, attach the combined chart, and raise it at the highest support severity.
2. **Protect the money path.** Shed non-essential writes on the shared database: analytics events, wish lists and recommendation updates go to a queue. Order capture keeps more of the reduced write capacity.
3. **Decide on evacuation for order capture first.** The commander, with the group CTO's delegated authority, judges against draft criteria: is the impact regional, is it above the threshold, and is the secondary ready? For Azure SQL Database failover groups, a planned **failover** synchronises first and loses no data but needs the primary reachable; a **forced failover** can lose recent writes. With the primary slow but reachable, a planned failover is the safer choice.

**Durable fix: agreed signals and criteria.**

4. **Health signals.** Service Health and Resource Health alerts on every critical subscription, plus your own cross-team signal: write p99 per region across all teams' databases. The group's own signal usually fires first.
5. **Evacuation criteria, signed in advance:** for example, order-capture throughput below 70% of forecast for 10 minutes *and* a regional pattern across three or more teams *and* the secondary healthy (illustrative numbers). When met, the incident commander may evacuate without further approval.
6. **Customer-managed failover policy.** Learn recommends customer-managed failover groups: a Microsoft-managed failover covers widespread outages only, with a grace period of at least one hour, which is too slow for order capture.
7. **Fund the secondary to carry real load,** test it with drills each quarter, and include application tiers, not just the database.

```mermaid
flowchart TD
  S["Write p99 rises<br/>across teams"] --> R{"Three or more teams,<br/>same region?"}
  R -->|"no"| L["Team-level incident"]
  R -->|"yes"| T{"Order capture under<br/>70 percent for 10 min?"}
  T -->|"no"| W["Shed non-essential writes,<br/>watch"]
  T -->|"yes"| H{"Secondary healthy?"}
  H -->|"yes"| E["Commander evacuates<br/>order capture first"]
  H -->|"no"| W
```

**Governance.** The resilience forum owns the criteria. Each business service names its evacuation order and owner. Success is measured by drill time-to-decision and by "minutes from first signal to group incident".

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Pre-agreed criteria | Minutes, not hours, to decide | Occasional evacuation for a fault that would have cleared |
| Planned failover | No data loss | Needs a reachable primary; slower than forced |
| Funded warm secondary | Real capacity on the day | Standing cost of the second region |

**Where this stops working:** if the secondary region shares the cause, such as a global control-plane fault or a bad provider release rolled out to both regions, evacuation moves the problem. Then the fallback is degrading inside the region: queueing orders locally and capturing them when writes recover.

**Edge cases and exceptions:**

- **Partial evacuation splits the data.** Moving order capture but not stock or payments adds cross-region round trips and can cut throughput further. Group databases that change together into the same failover group and move them together.
- **DNS caching delays the switch.** Failover group listeners update DNS, but clients that cache DNS records for longer than the record's lifetime keep talking to the old region. Check connection pools and client DNS settings in drills.
- **Failing back is its own risk.** The return trip needs the same criteria and a quiet window, not "as soon as the status page goes green".

#### Follow-up question and quick answer

> **Follow-up:** The provider fixes it at 10:40. Was evacuating at 10:00 a mistake?
>
> **Quick answer:** Judge the decision by what was known at the time, not by hindsight. If the criteria were met and order capture recovered, the decision was right even if the fault cleared soon after. Review the criteria if evacuations are frequent and short, not after one call.

> 🔗 **Go deeper:** [A region-evacuation runbook (outline)](#sd-multi-region/h-a-region-evacuation-runbook-outline) · [Q181. Region evacuation capacity that was never funded](#perf-m04/h-q181-region-evacuation-capacity-that-was-never-funded)

> **Mini-challenge:** Saturday, 10:15. The identity-check vendor used for account opening across a banking group's five brands has slowed from 200 ms to 8 s. Two brands share one API worker pool of 250 (illustrative) between account opening and login, at 40 identity checks a second, and their logins are timing out. Elsewhere, one brand rejects every application, two wait, and one opens accounts unchecked. Each brand lead wants their choice to become the group's. What do you order now, and what do you institute?

<details><summary>Answer</summary>

Little's law explains the logins. Workers held = rate × time: 40 × 0.2 = 8 before, 40 × 8 = 320 now. That is more than the whole 250-worker pool, so login requests queue for a worker that never frees up.

First order: give identity checks their own small bulkhead, say 20 workers, with a 1-second timeout, so login gets its pool back.

Then the applications. How to degrade is a risk decision, so the incident commander asks the duty risk owner. Opening accounts unchecked carries the most financial-crime exposure. A safer interim is to accept applications as "pending check" and verify them when the vendor recovers. Count applications by outcome every minute, so exposure becomes a number.

Afterwards: a group degradation standard signed by the risk owner per product tier, a mandatory bulkhead on every vendor call, and a second vendor or a queue-and-verify path for onboarding. See [Q478](#perf-m10/h-q478-tax-calculation-vendor-slows-every-checkout-to-30-seconds), [Q479](#perf-m10/h-q479-payee-name-check-slowdown-spreads-to-balance-views) and [Q481](#perf-m10/h-q481-twelve-business-lines-handle-a-slow-fraud-vendor-differently).

</details>

## Release-day and migration regressions (Q486–Q493)

### Q486. Offline index build blocks order inserts at release

> **Scenario.** At 10:00 a retailer's release runs a schema migration that adds an index to its 400-million-row orders table in Azure SQL Database. The index is built offline. By 10:02 order inserts are queuing behind the migration's lock, and by 10:06 30% of checkouts fail. The migration is 40% complete, and cancelling it means a rollback of unknown length. What do you do in the next five minutes, and what rules for schema changes on hot tables do you set afterwards?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a routine software release tried to add a new lookup structure to the biggest table in the shop's database, and did it in a way that locks out new orders until it finishes. A third of checkouts are failing, the job is under half done, and the team is afraid that stopping it will take even longer.

**The everyday analogy:** a council repaints the lane markings on a busy road by closing every lane at rush hour, rather than one lane at a time overnight. The paint crew is under halfway down the road, and the drivers are stuck. The crew worries that lifting the cones means scraping off wet paint first. Where the analogy breaks: on this road, the modern "scraping" is nearly instant; the fear of a long undo comes from older database behaviour.

#### Architectural answer

**1. Root cause / core challenge**

The lock is documented behaviour. Learn's `CREATE INDEX` page says an **offline** build of a **nonclustered** index takes a **shared (S) lock** on the table for the whole operation: reads continue, but inserts, updates and deletes wait. (Offline clustered builds take a schema-modification lock that blocks reads too.) So every order insert queues behind the migration, and checkouts fail when their timeouts fire.

Now the decision. At 40% after about 6 minutes, a linear guess says 9 more minutes, but index builds aren't linear: the sort and final phases can take longer. Waiting means 30% of checkouts failing for an unknown 9 minutes or more.

The scenario's fear of a long rollback is out of date for this platform. Learn states that **accelerated database recovery (ADR) is always enabled in Azure SQL Database**, and that with ADR transaction rollback is **instantaneous**, irrespective of how long the transaction ran. Cancelling is therefore the fast, predictable option.

**How to prove it:** `sys.dm_exec_requests` shows inserts with `blocking_session_id` equal to the migration's session and a lock wait type. `sys.dm_tran_locks` shows the S lock on the orders table.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect checkout.**

1. **Kill the migration's session now** (`KILL <spid>`). With ADR the rollback is near instant and the S lock is released. Inserts drain within seconds.
2. **Watch the drain.** Queued inserts plus client retries arrive together. Check that order-insert latency returns to normal and that connection pools recover.
3. **Hold the release.** The application code that expects the new index works without it, only slower for the new query, or roll the app back if it depends on the index.

**Durable fix: schema changes that never block writes.**

4. **Build online and resumable:**

```sql
-- shape only - check the current docs
CREATE INDEX IX_Orders_CustomerDate
  ON dbo.Orders (CustomerId, OrderDate)
  WITH (ONLINE = ON, RESUMABLE = ON,
        MAX_DURATION = 60 MINUTES,
        WAIT_AT_LOW_PRIORITY
          (MAX_DURATION = 1 MINUTES,
           ABORT_AFTER_WAIT = SELF));
```

   Online builds hold only short locks at the start and end; `WAIT_AT_LOW_PRIORITY` with `ABORT_AFTER_WAIT = SELF` makes the build give up rather than block orders while it waits for those locks. A resumable build can be paused at peak and resumed later.
5. **Make online the database default.** The database-scoped configuration `ELEVATE_ONLINE = FAIL_UNSUPPORTED` makes index operations run online when supported, and fail rather than silently run offline.
6. **Separate migrations from releases.** Use expand and contract: add the index days before the code that needs it, in a quiet window, through a dedicated migration pipeline.
7. **Rehearse on production-sized data.** Time every migration against a recent copy of the 400-million-row table and record duration, log volume and version-store growth.

**Guardrail.** A pipeline check rejects any DDL on a table tagged "hot" unless it includes `ONLINE = ON` and a lock-wait option. The migration session runs with a short `LOCK_TIMEOUT`, so it fails fast instead of queuing writers.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Kill and retry online | Checkout back in seconds | The index arrives later |
| Online and resumable builds | No long write blocking | Slower build; extra space and higher DML cost during the build |
| Migrations decoupled from releases | Schema risk off release day | Two-step changes and more coordination |

**Where this stops working:** some operations can't run online, for example indexes on certain large-object columns or operations Learn lists as excluded. For those, the honest option is a maintenance window, or building a new table alongside and switching to it, rather than pretending the change is online.

**Edge cases and exceptions:**

- **Online builds still need space.** Learn warns that online builds need extra space for the new index, and with ADR the version store can grow substantially during the build. Check free space first, or the build fails halfway at a worse moment.
- **A paused resumable index costs writes.** While paused, both the old structures and the partial index are maintained on every insert. Don't leave it paused over a sale.
- **The killed session holds locks until it ends.** If the migration runs inside a wider transaction from the migration tool, killing one statement may not release everything. Kill the session, not the statement, and confirm the lock is gone.

#### Follow-up question and quick answer

> **Follow-up:** Why not just let it finish, since it's 40% done?
>
> **Quick answer:** You can't predict the remaining time, and every minute costs 30% of checkouts. The cancel cost is known and tiny with ADR. Choose the bounded loss over the unbounded one, then rebuild online at a quiet time.

> 🔗 **Go deeper:** [Online index operations in SQL Server and Azure SQL](#db-schema-migrations/h-online-index-operations-in-sql-server-and-azure-sql) · [Q210. Twenty-three indexes cap flash-sale order inserts](#perf-m05/h-q210-twenty-three-indexes-cap-flash-sale-order-inserts)

### Q487. Five percent fraud model rollout goes to everyone

> **Scenario.** At 14:00 a card issuer pushes a configuration change meant to send 5% of authorisations to a new fraud model. A percentage was read as a fraction, so 100% of traffic moves. The new model's p99 is 70 ms against the old model's 25 ms, and by 14:03 end-to-end authorisation p99 is close to the scheme timeout, with 4% of authorisations declined. What do you do in the next two minutes, and how do you make configuration and progressive exposure safe afterwards?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the team meant to try a new fraud check on one payment in twenty. A setting was misread, so every card payment went to the new check, which is slower. Payments are now close to the deadline the card network enforces, and some customers' cards are being declined.

**The everyday analogy:** a recipe says "5" of chilli, meaning 5 grams; the new cook reads it as 5 tablespoons, and the whole pot goes out to every table instead of one tasting bowl. The fix in the moment is to stop serving the pot, not to rewrite the recipe. Where the analogy breaks: a kitchen can taste before serving; this change had no tasting step, which is the real lesson.

#### Architectural answer

**1. Root cause / core challenge**

Two things went wrong, and both are system design rather than individual error.

- **A unit mismatch with no check.** One component wrote `5` meaning 5%, and another read it as a fraction, where any value of 1 or more means "everything". Nothing validated the range or the unit. For comparison, the `Microsoft.Percentage` feature filter in Azure App Configuration expects a `Value` from 0 to 100, so the same number means different things in different tools.
- **No progressive exposure for configuration.** Code changes go through canaries; this configuration change went to the whole fleet at once.

The latency arithmetic: the model's p99 rose by 70 − 25 = **45 ms**. Worse, the model was sized for 5% of traffic and received 100%, **20 times** its planned load, so its queues grow and its real latency is likely above 70 ms. If the authorisation path had, say, 60 ms of headroom below the scheme timeout (illustrative), the new model consumed nearly all of it. Requests that cross the timeout are declined or stood in.

**How to prove it:** the configuration audit log shows the change at 14:00. Traffic split metrics show 100% on the new model from that minute. Trace spans for the fraud call match the rise in end-to-end p99.

**2. Production architectural fix**

**First 15 minutes, starting with the first two: stabilise and protect authorisations.**

1. **Flip the routing back to the old model.** Use the kill switch or revert the configuration value to 0. Don't redeploy code: configuration propagates in seconds, a deployment takes minutes. The previous configuration snapshot, if your store keeps one, is the fastest revert.
2. **Confirm recovery** on two signals: share of traffic on the old model at 100%, and authorisation p99 back under target.

**Durable fix: safe configuration and staged exposure.**

3. **Typed configuration with units.** Name it `newModelTrafficPercent` with a schema that allows only integers 0 to 100, or `newModelFraction` 0 to 1. Never a bare number. A schema validator in the pipeline rejects out-of-range values.
4. **Treat configuration as a deployment.** Changes go through the same pipeline as code: review, validation, then staged rollout to one cell or region before the rest.
5. **Ramp in steps with automatic abort.** Use a targeting or percentage feature filter to move 1%, then 5%, 25%, 50%, 100%, with a hold at each step. The rollout controller watches authorisation p99 and decline rate and reverts automatically if either breaches its threshold.
6. **Shadow first.** Run the new model on a copy of traffic before it decides anything, to measure its latency at full load and to size it for 100% before any ramp.
7. **Capacity per step.** Scale the new model for the *next* step's traffic before moving to it.

**Guardrail.** A pre-production test replays the configuration change against a staging fleet and asserts that the observed traffic share matches the intended percentage within a tolerance.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Kill switch in configuration | Seconds to revert | One more path to test and guard |
| Staged ramp with automatic abort | Bad changes reach few customers | Slower rollouts; needs reliable signals |
| Shadow traffic | Real latency data before exposure | Double scoring cost during the shadow period |

**Where this stops working:** if the change is a new feature schema or data contract rather than a routing percentage, flipping back may not be enough, because the old model may not accept data written in the new format. Then you need expand-and-contract versioning, where both versions accept both formats until the ramp is complete.

**Edge cases and exceptions:**

- **Percentage by request breaks customer consistency.** Random routing per authorisation means one customer is scored by both models in the same minute, which confuses fraud rules that look at sequences. Route by a stable hash of the card or customer.
- **Cached configuration delays the revert.** If services cache configuration for five minutes, the kill switch takes five minutes. Keep the refresh interval for safety flags short, or push changes.
- **A revert can also be wrong.** If the old model was retired or scaled down during the change, flipping back sends 100% to a fleet sized for 0%. Keep the old model at full size until the ramp completes.

#### Follow-up question and quick answer

> **Follow-up:** Who approves a configuration change to a fraud model: engineering or the risk team?
>
> **Quick answer:** Both, in different ways. The risk owner approves the exposure plan, meaning the steps, thresholds and abort criteria. Engineering's pipeline enforces it automatically, so no single person's reading of a number can move all traffic at once.

> 🔗 **Go deeper:** [Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves) · [Q104. Black Friday kill switches nobody has tested](#perf-m02/h-q104-black-friday-kill-switches-nobody-has-tested) · [Q306. Canary judge passes an 18 percent CPU regression](#perf-m06/h-q306-canary-judge-passes-an-18-percent-cpu-regression)

### Q488. CDN cutover drops the image hit ratio to 40 percent

> **Scenario.** At 06:00 a social media group moves the third of eight sites from a legacy CDN to Azure Front Door, as part of a consolidation programme. The caching rules were ported by hand, and the new rules include every query string in the cache key. By 08:00 the image hit ratio has fallen from 92% to 40%, origin CPU is at 90% and image p99 has tripled for that site. What do you do this morning, and what acceptance checks must every later wave pass before cutover?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** one of the group's websites moved its image delivery to a new content network this morning. A copied-by-hand setting makes the new network treat the same picture as a different picture whenever the web address has extra tracking text on the end. So it keeps fetching images from the group's own servers, which are now overloaded, and pictures load slowly.

**The everyday analogy:** a photocopy shop keeps a master copy of each popular leaflet. A new assistant files masters by the customer's name as well as the leaflet title, so every customer gets a fresh copy from the printer upstairs, and the printer overheats. Where the analogy breaks: the shop notices within minutes; a CDN's hit ratio falls quietly unless someone gates the cutover on it.

#### Architectural answer

**1. Root cause / core challenge**

Front Door's **Use Query String** behaviour treats every unique URL, including its query string, as a separate cached asset. Image URLs on social sites carry tracking parameters, share identifiers and cache-busters, so one image has thousands of keys. Most requests become misses.

The load arithmetic: at a 92% hit ratio, 8% of requests reach the origin. At 40%, 60% do. That is 60 ÷ 8 = **7.5 times** the origin request rate, which explains 90% CPU. Image p99 triples because misses pay the origin's latency, and the origin is queueing.

The legacy CDN probably ignored query strings for images, or included only a few named parameters such as width and format. A hand port missed the intent.

**How to prove it:** the Front Door access log shows the cache status per request. Group misses by path without the query string: the same few thousand image paths appear with many distinct query strings. Front Door's **Byte Hit Ratio** and **Origin Request Count** metrics show the step change at 06:00.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect image delivery.**

1. **Fix the cache key on the image route now.** Set query string caching to **Include Specified Query Strings** with only the parameters that change the image (for example `w` and `fmt`), or **Ignore Query String** if none do. Learn notes that Rules Engine caching configuration always overrides the route, so check rule sets too.
2. **Shield the origin while the cache refills.** Scale out the image origin temporarily and, if needed, rate-limit thumbnail regeneration so original images stay fast.
3. **Don't purge.** The new cache key starts filling immediately; a purge only adds misses.

**Durable fix: acceptance checks for waves 4 to 8.**

4. **Generate rules, don't hand-port them.** Export the legacy CDN's rules, translate them with a reviewed script into Bicep, and diff the result against a declarative intent file: for each route, the cache key parameters, TTLs and compression.
5. **Replay real URLs before cutover.** Take a day of the legacy CDN's access logs, run them through the new configuration's key logic, and count distinct cache keys per object. The gate: cache-key cardinality within, say, 5% of the legacy CDN's (illustrative).
6. **Shift traffic gradually.** Move a small share of users first through weighted DNS, compare hit ratio and origin requests between the two CDNs for 24 hours, then complete the move.
7. **Gate on outcome metrics.** Each wave must hold Byte Hit Ratio within 2 points of the legacy baseline and origin requests within 20% (illustrative) for a full peak day before the next wave.

**Governance.** The consolidation programme board owns the gate. A wave can't start until the previous wave passes, and a failed gate pauses the programme, not just the site.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Include named parameters only | Few keys per image; high hit ratio | A new image parameter needs a rule change |
| Generated rules from legacy export | Fewer porting errors | Translation script to build and review |
| Gradual DNS shift | Problems found on a small share | Two CDNs paid for during the overlap |

**Where this stops working:** if images are genuinely personalised by query string, such as per-user watermarks, a high hit ratio is impossible by design. Then move personalisation to a separate route or the client, and keep the shared image path cacheable.

**Edge cases and exceptions:**

- **Ignoring a parameter that matters.** If `w` changes the image width and you ignore it, users get the wrong size from cache. Inventory which parameters change the bytes before choosing Ignore.
- **Each edge site has its own cache.** Learn notes that every Front Door edge site manages its own cache, so the hit ratio recovers unevenly by region. Expect a few hours before global numbers settle.
- **Origin cache headers.** Responses marked `private` or `no-store` are never cached, even with rules that override caching. Check origin headers as part of the replay.

#### Follow-up question and quick answer

> **Follow-up:** Wave 3 cost a morning. Should the programme pause all remaining waves?
>
> **Quick answer:** Pause until the acceptance checks exist and wave 3 passes them; then resume. The cause was a process gap, not Front Door, so fixing the process is cheaper than delaying consolidation's savings.

> 🔗 **Go deeper:** [Q86. Personalisation drops the edge hit ratio to 31 percent](#perf-m02/h-q86-personalisation-drops-the-edge-hit-ratio-to-31-percent) · [Q107. Three CDNs and fourteen sites with uneven hits](#perf-m03/h-q107-three-cdns-and-fourteen-sites-with-uneven-hits) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

### Q489. Downstream polling swamps the new core on day one

> **Scenario.** At 08:30 on the first Monday after a bank migrates 2 million accounts from its mainframe to a new cloud core-banking platform, the new core's API load is five times the forecast. About 140 downstream systems that used to read a nightly mainframe extract now poll the API every minute instead. By 09:10, payment posting lags by 25 minutes. What do you do this morning, and how should the migration programme have inventoried and governed downstream consumption before cutover?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank moved its accounts to a new system over the weekend. More than a hundred other internal systems used to get one file every night; now each asks the new system for updates every minute. The new system is so busy answering them that customers' payments are taking 25 minutes to show.

**The everyday analogy:** a bakery used to drop one delivery at each of 140 cafés every night. After moving to a new kitchen, it stops the deliveries, so every café phones every minute to ask "anything new?" The bakers spend the morning on the phone instead of baking. Where the analogy breaks: the bakery can see who is ringing; in a migration, nobody may know who those 140 callers are until they arrive.

#### Architectural answer

**1. Root cause / core challenge**

The migration moved the **data** but not the **consumption contract**. A nightly extract is one bulk read; minute-by-minute polling turns it into continuous load, and polling cost depends on what each poll does. Illustratively, if a typical consumer pages through changed accounts or transactions at 1,000 per page with about 20 pages per poll:

- 140 consumers × 20 calls = 2,800 calls a minute at the light end.
- A few consumers that page through **all 2 million accounts** each time make 2,000 calls per poll each, and dominate the load.

The second problem is **shared capacity**. Payment posting and read APIs share the core's compute or database. Reads crowd out posting, so posting lags 25 minutes even though no posting traffic changed.

**How to prove it:** API gateway logs grouped by client identity and operation show a small number of consumers generating most calls. The core's resource metrics show the posting queue age rising as read volume rises.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect payment posting.**

1. **Rate-limit pollers at the gateway.** With Azure API Management in front, apply `rate-limit-by-key` per consumer identity, generous for consumers that serve customers and tight for back-office reconciliation (illustrative tiers). Posting traffic is exempt.
2. **Reserve capacity for posting.** If the core supports workload priorities or separate pools, put posting first; otherwise scale out the read tier.
3. **Restore the old contract temporarily.** Produce a daily or hourly extract file from the new core for consumers who only ever needed the nightly file, and ask their owners to stop polling. The top ten consumers by volume are called directly by the programme's incident lead.

**Durable fix: govern consumption.**

4. **Event-driven for changes.** Publish account and transaction changes as events (from change data capture or the core's own event feed) to a streaming platform. Consumers subscribe instead of polling.
5. **A read store for queries.** Serve read-heavy consumers from a replica or operational data store fed by those events, so reads never touch the posting path.
6. **Consumer contracts.** Every consumer registers its identity, purpose, data scope, freshness need and expected call rate. API Management products enforce quotas per contract.

```mermaid
flowchart LR
  CORE["New core<br/>posting first"] --> CDC["Change events"]
  CDC --> EH["Event Hubs"]
  EH --> ODS["Read store<br/>for queries"]
  EH --> SUB["Subscribers<br/>near real time"]
  ODS --> APIM["API Management<br/>quota per consumer"]
  APIM --> DS["140 downstream systems"]
```

**What the programme should have done before cutover.** Inventory every consumer of the mainframe extract: which files, which fields, how often, and who owns each consumer. Classify each by freshness need. Agree its new contract, and include its expected load in the performance test. The cutover gate: every known consumer either migrated to events or extract, or accepted a quota.

**Governance.** The migration design authority owns the consumer register. The CIO's change board refuses cutover until it is complete. Success is measured by day-one load within 20% of forecast (illustrative) and zero unknown consumers in gateway logs.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Quotas per consumer | Posting protected today | Some downstream systems get stale data |
| Events instead of polling | Load proportional to change, not to consumers | Consumers must be rebuilt to subscribe |
| Separate read store | Reads isolated from posting | Another copy of data; replication lag to manage |

**Where this stops working:** if a consumer needs strongly consistent reads, such as a real-time balance check before a payment, an eventually consistent read store is wrong for it. That consumer calls the core directly, within a small, protected quota.

**Edge cases and exceptions:**

- **Unknown consumers using shared credentials.** If several systems share one identity, per-consumer quotas can't separate them. Issue one identity per consumer before applying quotas.
- **Polling at the top of the minute.** Many schedulers fire at `:00`, so load arrives in spikes rather than evenly. Add jitter to consumer schedules or enforce per-second limits.
- **Event replay floods.** A consumer that falls behind and replays a day of events can swamp the read store. Give replays their own lower-priority path.

#### Follow-up question and quick answer

> **Follow-up:** A business line insists its system needs minute-by-minute data. How do you decide?
>
> **Quick answer:** Ask what decision changes with fresher data. If it's a real-time customer journey, give it events or a protected direct quota. If it's reporting, an hourly extract is enough. The contract records the answer and who signed it.

> 🔗 **Go deeper:** [Q297. Aggregator polling is 70 percent of open-banking traffic](#perf-m06/h-q297-aggregator-polling-is-70-percent-of-open-banking-traffic) · [Q154. Offloading balance enquiries from the mainframe](#perf-m03/h-q154-offloading-balance-enquiries-from-the-mainframe) · [Step 6: the cutover runbook](#db-cloud-migrations/h-step-6-the-cutover-runbook)

### Q490. Debug logging left on triples checkout latency

> **Scenario.** At 11:00 a retailer releases a checkout change that accidentally sets one module's log level to debug. By 11:20 log volume is 30 times normal, the logging agent uses two cores on every node, log ingestion costs are climbing by the hour, and checkout p99 has risen from 300 ms to 900 ms. The functional tests all passed. What do you do now, and what logging standards and release checks do you add so that a log-level change cannot hurt latency or the bill again?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** one setting in the new release made the checkout code write a diary entry for almost every step it takes. Writing all those entries slows each purchase, the program that collects them is eating the servers' processing power, and the bill for storing them grows every hour. Nothing is "broken", so the tests that check whether checkout works all passed.

**The everyday analogy:** a busy pharmacy counter where a new rule says the pharmacist must write every customer's full conversation into a ledger before serving the next one. The medicines are still correct, but the queue triples, and the clerk who files the ledgers in the back room now needs two extra desks. Where the analogy breaks: the pharmacist can see the ledger piling up, but the software can't tell that its own logging is the bottleneck, so nothing slows the writing down on its own.

#### Architectural answer

**1. Root cause / core challenge**

A log line isn't free. Debug logging taxes checkout in three places at once:

1. **In the request thread.** Each debug call formats a message, captures scopes and allocates strings. At 30 times the volume this adds CPU and garbage-collection work to every checkout request.
2. **In the logger's queue.** The .NET console logger writes through an in-memory queue. Learn documents `QueueFullMode` defaulting to `Wait`, so when stdout can't drain fast enough the request thread **blocks** until there's room. A logging setting becomes a lock on the hot path.
3. **On the node.** The container runtime writes stdout to files, and the `ama-logs` agent tails, parses and ships them. Two cores per node for the agent means two fewer cores for checkout pods on the same node: CPU throttling and longer run queues.

The p99 tripled because blocking and throttling are bursty: the unlucky requests hit a full queue or a throttled period.

**How to prove it:** in checkout traces after 11:00, look for time that sits in no outgoing span (local work and waits). Correlate p99 with `container_cpu_cfs_throttled_periods_total` on checkout pods and with `ama-logs` CPU. `ContainerLogV2` has a `LogLevel` column, so count lines by container and level.

```kusto
// shape only - check the current docs
ContainerLogV2
| where TimeGenerated > ago(3h)
| summarize lines = count() by bin(TimeGenerated, 5m), ContainerName, LogLevel
| order by lines desc
```

**Worked example:** if checkout normally ships 40 GB of logs a day (illustrative), 30 times is 1.2 TB a day, about 50 GB an hour: every hour you wait costs more than a normal day. On latency, 600 ms of each slow request (900 − 300) is logging-related waiting and throttling.

```mermaid
flowchart LR
  A["Checkout pod<br/>debug calls"] --> B["Console logger queue<br/>Wait when full"]
  B --> C["stdout to node log file"]
  C --> D["ama-logs agent<br/>2 cores per node"]
  D --> E["Log Analytics"]
  B -. "blocks request threads" .-> F["Checkout p99 900 ms"]
  D -. "steals node CPU" .-> F
  E -. "30x ingestion" .-> G["Hourly bill"]
```

**2. Production architectural fix**

**First 15 minutes: stabilise and protect checkout.**

1. **Turn the level back, by the fastest safe route.** If levels load from a reloadable source (App Configuration, a reloaded ConfigMap), set the module back to `Information`. If not, **roll back the release**.
2. **Watch checkout p99 and agent CPU recover.** If p99 doesn't drop once volume drops, there's a second cause: keep the incident open.
3. **Stop the bill without blinding yourself.** Not a workspace daily cap: it would stop the logs and alerts you need too. If rollback is slow, use annotation-based filtering on the noisy pods or an ingestion-time transformation that drops `DEBUG` rows (check the current docs for your table).

**Durable fix.**

4. **Remove the blocking.** For non-audit logs, set the console logger to drop rather than wait when the queue is full (`QueueFullMode = DropWrite`) and emit a counter of dropped lines. Use source-generated `LoggerMessage` methods so disabled levels cost almost nothing.
5. **Make debug a time-boxed, scoped switch.** Debug only through a feature flag targeted at one pod, tenant or trace sample, with automatic expiry (for example 30 minutes, illustrative).
6. **Move bulky logs to cheaper storage.** `ContainerLogV2` supports the Basic Logs plan; keep only what alerts need on Analytics.

**Guardrail: logging standard and release checks.**

7. **Policy in CI:** fail the build if production configuration sets any category below `Information` outside the flag mechanism.
8. **Log budget in the performance test:** bytes logged per checkout request, compared with the previous release (for example, fail at more than 1.5 times, illustrative).
9. **Canary analysis:** the canary gates on log bytes per request and node agent CPU, not only on errors and latency.
10. **Cost alert:** a per-namespace ingestion alert from the `Usage` table that pages within an hour of a step change.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Roll back | Fastest certain fix | Loses the functional change until re-released |
| `DropWrite` | Request threads never block on logs | Lost lines during bursts; needs a drop counter |
| Flag-scoped debug | Debug stays possible in production | Flag platform and expiry discipline |

**Where this stops working:** audit and payment-evidence logs must never be dropped. For those, `DropWrite` is wrong; write them through a separate, durable channel (an outbox or a dedicated event stream) so they never share the console queue with diagnostics.

**Edge cases and exceptions:**

- **The noisy line is in a library, not your module.** A debug level on a broad category such as `Microsoft` or `System.Net.Http` turns on framework logs too. Set levels per category, and test the effective configuration, not just your own key.
- **Structured scopes multiply size.** A debug line with a large serialised object can be 20 times an info line. Budget in bytes, not lines.

#### Follow-up question and quick answer

> **Follow-up:** Why not just give the logging agent its own reserved cores so it can never steal from checkout?
>
> **Quick answer:** You'd pay for idle cores on every node to protect against a mistake you can prevent upstream, and the in-process queue would still block request threads. Fix the source with level policy and non-blocking writes; treat agent CPU as a canary signal, not a capacity line item.

> 🔗 **Go deeper:** [Q312. Shared logging library upgrade raises fleet CPU 15 percent](#perf-m06/h-q312-shared-logging-library-upgrade-raises-fleet-cpu-15-percent) · [Transformations: the cheapest byte is the one you never store](#sre-azure-monitor/h-transformations-the-cheapest-byte-is-the-one-you-never-store) · [Q469. Telemetry agents flush two hours of logs at once](#perf-m10/h-q469-telemetry-agents-flush-two-hours-of-logs-at-once)

### Q491. Replatformed brand loses seven percent of conversion

> **Scenario.** On Monday at 09:00, after the sixth of a retail group's 25 brands moved to the shared headless commerce platform over the weekend, mobile product-page LCP rises from 1.9 s to 3.4 s and conversion is 7% lower than in the same week last year. The programme's acceptance tests checked only server response time, which improved. By 11:00 the brand's director wants to roll back. What do you decide today, and what performance criteria must every remaining brand meet before it moves?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** a fashion brand moved its website onto the group's new shared platform at the weekend. The servers now answer faster, but on phones the main product picture takes much longer to appear, and fewer visitors are buying. The brand's boss wants to go back to the old site, which is expensive and risky, and 19 more brands are queued to move.

**The everyday analogy:** a restaurant moves to a new kitchen where orders reach the chef faster than ever, but the plates now wait at the pass because the new waiters carry three menus, a candle and a jug before each dish. Diners judge the meal by when food lands on the table, not when the chef started cooking. Where the analogy breaks: diners can see the waiter coming; shoppers on a slow phone see only a blank space, and many leave before deciding whether the page is slow or broken.

#### Architectural answer

**1. Root cause / core challenge**

The programme measured the wrong thing. **Largest Contentful Paint** (LCP) is the time until the biggest element above the fold, usually the hero product image, is drawn. web.dev rates 2.5 s or less as good and more than 4.0 s as poor, measured at the **75th percentile per device type**. The brand moved from good (1.9 s) to needs improvement (3.4 s).

LCP has four parts: time to first byte, resource load delay, resource load duration and element render delay. Server response time is only the first part, and it improved. So the extra 1.5 s, plus whatever the faster server saved, is in the other three. Typical headless causes:

- the hero image is discovered late, because the browser renders the page only after a large JavaScript bundle runs;
- the image isn't prioritised, or phones get oversized files;
- re-added third-party tags compete for the main thread.

**Is the 7% caused by LCP?** "Same week last year" is a weak control: campaigns and the calendar differ. Compare with brands not migrated this week and with this brand's last four weeks. Then segment its sessions by LCP bucket from real-user monitoring (RUM). If sessions under 2.5 s still convert at the old rate and the slow bucket grew, LCP explains most of the gap.

**Worked example:** 3.4 − 1.9 = 1.5 s slower, a 79% rise. Even if server time improved by 200 ms (illustrative), the browser side is about 1.7 s worse. Note that CrUX field data is a 28-day rolling average, so public dashboards will lag by weeks; use your own RUM for today's decision.

**2. Production architectural fix**

**First 15 minutes (from 11:00): stabilise and protect the product page.**

1. **Open one decision forum:** the brand director, the platform owner, the design authority and the performance lead. Define "fixed": mobile p75 LCP at or under 2.5 s and conversion within noise of the control brands.
2. **Ask the rollback question honestly.** Orders, customers and stock moved at the weekend. Unless rollback was rehearsed end to end, it's the riskier move today.
3. **Ship the cheap levers today:** preload the hero image with `fetchpriority="high"`, serve phone-sized images, defer non-essential tags, and server-render the above-the-fold product block.

**Decision today:** fix forward with a **72-hour time box** (illustrative) and pre-agreed rollback criteria. If p75 LCP isn't under 2.5 s and conversion still trails the control brands by Thursday, the design authority approves rollback. Write the criteria down now, so Thursday's decision is mechanical, not political.

**Durable fix.** Move the platform's product-page template to server-side or streamed rendering of the hero block for all brands. That fixes 25 brands once instead of one at a time.

**Guardrail: entry criteria for the remaining 19 brands.**

| Criterion | Gate |
|---|---|
| Mobile p75 LCP per key template (home, listing, product, basket) | At or below 2.5 s and no worse than the old site |
| INP and CLS | Within "good" and no worse than the old site |
| JavaScript and image weight per template | Within the platform's budget |
| Third-party tags | Inventory signed off; each tag has an owner and a load strategy |
| Canary | 5-10% of real traffic (illustrative) for a week, compared on LCP and conversion |
| Rollback | Rehearsed, with a named decision owner and criteria |

The design authority owns the standard. The platform team owns template performance; each brand owns its content and tag weight. Fund the performance office from the programme budget, and report one number to the steering board per wave: brands meeting the LCP gate before and after cutover.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Roll back today | Restores the known baseline | Data reconciliation risk, two platforms, lost weekend of work |
| Fix forward with a time box | Fixes the platform for every brand | Some days of lower conversion while you prove it |
| Canary per brand | Real conversion evidence before full move | Longer programme; dual running costs |

**Where this stops working:** if the slowness comes from the platform's architecture, such as a client-rendered framework that can't render the hero block on the server without a rewrite, a 72-hour fix won't land. Then pause the remaining waves, roll this brand back if rehearsed, and fund the template rewrite first.

**Edge cases and exceptions:**

- **Bots and new-tag traffic skew conversion.** A migration often changes analytics tags, so "conversion" may be counted differently. Reconcile orders from the order system before trusting the 7%.
- **Desktop looks fine.** Mobile on mid-range devices bears the JavaScript cost. Gate on mobile; desktop passing proves little.

#### Follow-up question and quick answer

> **Follow-up:** The brand director says the group's platform is "slower by design" and wants an exemption to stay off it. How do you answer?
>
> **Quick answer:** Show the LCP breakdown: server time improved, so the regression is in the page template and tags, which you can fix once for every brand. Offer the exemption only if the fixed template still fails the gate in the canary.

> 🔗 **Go deeper:** [LCP: four parts and what moves each](#ng-ssr/h-lcp-four-parts-and-what-moves-each) · [Q292. Nine of twenty-five brand sites fail Core Web Vitals](#perf-m06/h-q292-nine-of-twenty-five-brand-sites-fail-core-web-vitals) · [Q288. Client-rendered listing pages miss LCP at 4.1 seconds](#perf-m06/h-q288-client-rendered-listing-pages-miss-lcp-at-4-1-seconds)

### Q492. Broker migration sized on averages throttles the evening peak

> **Scenario.** Over a weekend, a social media group moves 120 services from a self-managed Kafka cluster to Azure Event Hubs through its Kafka endpoint, copying client settings unchanged. At 19:00 on Monday the evening peak arrives, ingress is throttled because capacity was sized from average daily traffic, and by 19:30 notification consumer lag reaches 12 minutes. Thirty teams each report the problem separately. What do you do tonight, and how should the migration have been sized and tested before cutover?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** a social media group moved its internal message pipes to a managed Azure service at the weekend and bought enough capacity for an average day. The evening rush needs far more, so the service is slowing every sender down, and notifications now arrive 12 minutes late. Thirty teams are each fighting the same fire on their own.

**The everyday analogy:** a town builds its bus depot for the average number of passengers per hour across the whole day. At 18:00 the commuters arrive, the queue stretches round the block, and every shop owner phones the council separately to complain about late staff. Where the analogy breaks: a bus depot can't hire more buses in minutes, but an Event Hubs namespace can add capacity quickly, up to its tier's ceiling.

#### Architectural answer

**1. Root cause / core challenge**

Two mistakes stack.

**Sized on averages.** On the Standard tier one throughput unit (TU) allows up to 1 MB/s or 1,000 events/s of ingress, and 2 MB/s or 4,096 events/s of egress (Learn). A namespace can have up to 40 TUs. Social traffic is peaky: suppose the daily average is 30 MB/s and the evening peak is three times that (illustrative).

| Basis | Ingress | TUs needed |
|---|---|---|
| Daily average | 30 MB/s | 30 |
| Evening peak | 90 MB/s | 90, over the 40-TU ceiling |

So no amount of TU tuning fixes it inside one Standard namespace. You need several namespaces, or Premium processing units, or a Dedicated cluster.

**Settings copied unchanged.** Kafka throttling on Event Hubs is quiet. Learn says produce and fetch responses are **delayed** and the delay comes back as `throttle_time_ms`; these delays usually don't show as `ThrottledRequests` in the metrics. If the delay exceeds the client's `request.timeout.ms`, the produce fails with a policy-violation error. The librdkafka default of 5,000 ms is below the 20-second minimum Event Hubs enforces, and Learn calls changing it to 60,000 ms critical. Producers time out, retry and add load. Consumers fetch late, so notification lag grows.

**How to prove it:** per-namespace incoming bytes against TU capacity per minute, client-side `throttle_time_ms` and request-timeout counts, and lag per consumer group per partition. One query across the namespace shows all 30 teams' symptoms come from one ceiling.

**2. Production architectural fix**

**First 15 minutes: one incident, protect notifications.**

1. **Merge the 30 reports into one incident** with one commander, one bridge and one status channel. The teams are seeing one fault.
2. **Raise capacity to the ceiling now.** Set TUs (or the auto-inflate maximum) to 40 on the hot namespace. Auto-inflate only scales up, so schedule a scale-down later.
3. **Shed non-urgent producers.** Pause or slow analytics, telemetry and batch producers through their feature flags, so notifications get the capacity.
4. **Raise `request.timeout.ms` to 60,000** on librdkafka producers via config, to stop the timeout-retry loop.
5. **Add notification consumers up to the partition count;** more than that sit idle.

**Tonight, after the peak.** Move the heaviest event hubs to a second namespace, or to a Premium namespace, before tomorrow's 19:00.

**Durable fix.**

6. **Size from peak-minute throughput plus headroom,** per event hub, from the old cluster's broker metrics (bytes in and messages in per minute, the busiest day of the last 90 days). Then add growth and a margin, for example 30% (illustrative).
7. **Split namespaces by domain and criticality,** so analytics can't starve notifications. Use Premium where isolation and latency matter.
8. **Fix partitions up front.** On Standard you can't change the partition count after creation, and partitions cap consumer parallelism.
9. **Batch and compress producers:** raise `linger.ms` and `batch.size` where latency allows, and use `gzip`, the only compression codec Event Hubs supports.

**Guardrail: how the migration should have been tested.**

10. **A client-config linter** in every pipeline that checks the Learn-recommended values (`request.timeout.ms`, `metadata.max.age.ms`, `connections.max.idle.ms`, `max.request.size`, compression codec).
11. **A peak replay before cutover:** mirror production traffic or replay the busiest hour at 1.2 times its rate (illustrative) into the target namespaces, with real client configs, and gate on lag and `throttle_time_ms`.
12. **Migrate in waves** and run each wave through one evening peak before the next. Move by domain, not all 120 services in one weekend.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| More Standard namespaces | Cheapest path past 40 TUs | More connection strings, more operations |
| Premium | Isolation, partitions can be added | Higher base cost per unit |
| Dedicated | Largest scale, no noisy neighbours | Large commitment; capacity planning is yours |
| Wave migration | Each wave meets a real peak | Longer dual running of the old cluster |

**Where this stops working:** if one event hub's peak exceeds what a partition-keyed stream can spread (one celebrity key on one partition), more capacity won't help that partition. Re-key the stream or split the hot producer.

**Edge cases and exceptions:**

- **Egress throttles silently.** Learn says egress doesn't raise throttling errors but still can't exceed purchased capacity. Five consumer groups reading the same hub multiply egress; size for that too.
- **Idle connections close at 240 seconds.** Low-traffic services with Kafka's default idle settings see expired batches every morning. The linter must cover them, not only the busy ones.
- **Offset commit limits.** Event Hubs throttles offset commits to 2 calls per second per partition. Consumers that commit after every message will fall behind at peak.

#### Follow-up question and quick answer

> **Follow-up:** The finance partner asks why you need peak capacity all evening when auto-inflate exists.
>
> **Quick answer:** Auto-inflate only scales up, only on Standard and only to 40 TUs per namespace, so it can't cover a peak above the ceiling. Schedule capacity for the evening window and scale down after, which costs far less than a 12-minute notification delay.

> 🔗 **Go deeper:** [Q13. What is a partition in Kafka and Event Hubs?](#messaging-interview-foundational/h-q13-what-is-a-partition-in-kafka-and-event-hubs) · [Candidate B: Azure-native Event Hubs and Service Bus](#messaging-choosing/h-candidate-b-azure-native-event-hubs-service-bus)

### Q493. New app version triples balance calls overnight

> **Scenario.** At 07:00 a new mobile banking app version reaches 40% of users through store auto-updates. It calls the accounts endpoint on every tab switch instead of reusing the result it already has. By 08:30 the accounts API is serving three and a half times yesterday's requests, the adapter to the core banking system is queuing, and balance p99 has risen from 250 ms to 2 s. You cannot recall installed apps. What do you do now, and which checks would have caught this before release?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the new phone app asks the bank for the customer's balance every time they tap a different tab, even though it already knows the answer. Four in ten customers have the new version, the bank's systems now get far more requests than usual, and balances take eight times longer to show. You can't take the app back off people's phones.

**The everyday analogy:** a hotel guest phones reception to ask the room number every time they walk from the pool to the restaurant. Reception can only take so many calls, so genuine guests who need a taxi wait on hold. Where the analogy breaks: reception can't give the guest a card with the number on it, but you can give the app a cached answer from the server side without the app's cooperation.

#### Architectural answer

**1. Root cause / core challenge**

**The arithmetic.** Let the new version make *k* times as many calls per user as the old one. With 40% on the new version:

0.6 × 1 + 0.4 × *k* = 3.5, so *k* = 7.25.

Each upgraded user now makes about seven times the calls. When the remaining 60% auto-update, load heads towards 7.25 times yesterday's, not 3.5.

**Why p99 rose eightfold.** The core banking adapter has a fixed number of connections or sessions to the core. By Little's law, concurrency = arrival rate × time in system. Suppose the adapter has 200 sessions and the core answers in 150 ms (illustrative): its ceiling is 200 / 0.15, about 1,330 calls a second. Once arrivals pass that, requests queue in the adapter, and queue time, not core time, becomes most of the 2 s.

**How to prove it:** split accounts API requests by app version (from the user-agent or a version header) and by calls per session. The new version will show many calls per session spaced by seconds. The adapter's queue length and wait time will track the new version's share.

**2. Production architectural fix**

**First 15 minutes: stabilise and protect payments.**

1. **Stop the spread.** Halt the staged rollout in Google Play; users who already have it keep it. On iOS, pause the phased release if one is running (Apple allows pauses of up to 30 days in total). Reaching 40% by 07:00 suggests no phased release was set; note that for the review.
2. **Protect the core.** Put a bulkhead in the adapter: reserve sessions for payments and transfers, and cap balance reads to the rest. Balance reads queue; payments don't.
3. **Serve repeat calls from cache.** At the API gateway or the backend-for-frontend, cache each customer's accounts response for a short TTL, for example 15 seconds (illustrative), keyed by customer. A tab switch inside 15 seconds never reaches the core. Invalidate on that customer's own payments so they see their new balance.

```xml
<!-- shape only - check the current docs (APIM inbound/outbound) -->
<cache-lookup vary-by-developer="false" vary-by-developer-groups="false">
  <vary-by-header>X-Customer-Id</vary-by-header>
</cache-lookup>
<!-- outbound: --> <cache-store duration="15" />
```

   Key on an identity the gateway has validated, never a client-supplied header alone.
4. **Don't return 429s to the app.** An error banner makes customers retry. A cached answer is better than a refusal.

**Durable fix.**

5. **Ship a hotfix version** that reuses the result, with an expedited review, and a remote-config flag in future apps that sets the minimum refresh interval server-side.
6. **Serve balances from a read model.** Keep a per-account balance view updated from core events, so reads don't touch the core at all; the core handles postings.
7. **Return `ETag` and honour `If-None-Match`,** so even uncached repeats cost a 304.

**Guardrail: checks that would have caught it.**

8. **A call budget per journey** in the mobile contract tests: "home plus three tab switches makes at most 2 accounts calls" (illustrative). The UI test harness counts network calls and fails the build.
9. **Beta telemetry by version:** calls per session per endpoint, compared with the current version, before the public release.
10. **Staged rollout always:** 1% to 5% for a day with a server alert on calls per session by app version; halt automatically at a set ratio.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| 15 s gateway cache | Removes most repeats today | Balance may be up to 15 s stale after an external credit |
| Adapter bulkhead | Payments stay fast | Balance reads may wait longer under load |
| Read model | Core shielded for good | Event pipeline to build; lag must be monitored |
| Staged rollout | Catches it at 1% | Slower feature delivery |

**Where this stops working:** if the duplicated call is a write or a call with side effects, a cache can't absorb it. Then you need idempotency keys server-side and a forced upgrade with a minimum supported version.

**Edge cases and exceptions:**

- **Pull-to-refresh must bypass the cache.** A customer checking that a salary arrived expects a fresh answer. Mark explicit refresh with a header that skips the cache but is itself rate-limited per customer.
- **Shared devices and family accounts.** If the cache key is the device rather than the authenticated customer, one person can see another's balance. Key only on the validated identity.
- **The old version's traffic is the control.** Don't apply the cache only to the new version at first: you'd lose your before-and-after comparison. Record the ratio before you change anything.

#### Follow-up question and quick answer

> **Follow-up:** Product says a 15-second-old balance is unacceptable for a bank. How do you answer?
>
> **Quick answer:** Invalidate on the customer's own transactions, so anything they did appears at once; only external credits may lag by seconds, which is less stale than the nightly-batch balances many cores still show. If that's still too much, the read model updated from core events gives near-real-time balances without the core paying for every tap.

> 🔗 **Go deeper:** [Q79. Mobile send timeouts below server p99 double write load](#perf-m02/h-q79-mobile-send-timeouts-below-server-p99-double-write-load) · [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times)

> **Mini-challenge:** Tuesday, 09:30. A social app's new version adds a unique `session` parameter to every avatar URL. At 25% rollout, Front Door's hit ratio for avatars has slipped from 95% to 80%, and origin CPU is up but "fine". The release manager wants to take the rollout to 100% tonight and fix the URLs next sprint. Predict the hit ratio and the origin load at 100%, and say what you would do.

<details><summary>Answer</summary>

Old-version clients still hit 95%. Let h be the new version's hit ratio:

0.75 × 0.95 + 0.25 × h = 0.80, so 0.7125 + 0.25h = 0.80 and h = 0.35.

At 100% rollout the hit ratio heads for 35%, so the origin's share of requests goes from 5% to 65%. That is 13 times its normal load, against 20% ÷ 5% = 4 times today. "Fine at 25%" is a straight line drawn through a curve: the blended figure hides how bad the new version is, just as a mixed app-version average does.

The fix: pause the rollout. On the avatar route, set query-string caching to Include Specified Query Strings with only the parameters that change the image (or Ignore Query String if none do). Don't purge. Resume only when the new version's own hit ratio is back near 95%. Then make origin requests per app version a release gate. See [Q487](#perf-m10/h-q487-five-percent-fraud-model-rollout-goes-to-everyone), [Q488](#perf-m10/h-q488-cdn-cutover-drops-the-image-hit-ratio-to-40-percent) and [Q493](#perf-m10/h-q493-new-app-version-triples-balance-calls-overnight).

</details>

## After the incident: proving the fix and preventing recurrence (Q494–Q500)

### Q494. Pool-size fix coincides with falling evening traffic

> **Scenario.** At 15:20 yesterday a marketplace's checkout p99 rose from 400 ms to 3 s. At 15:40 the team raised the database connection pool from 50 to 200, and by 15:55 p99 was normal, so they want to close the incident. You notice traffic also fell 30% from 15:45, and this morning the database shows three times more lock waits than usual. How do you prove whether the change fixed the cause, coincided with lower traffic or made things worse, and what evidence must close this incident?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** checkout got slow, the team changed a setting, and checkout got fast again. But shoppers also started leaving at about the same time, which alone can make things fast. Now the database shows signs of more internal queuing than usual. Before calling this fixed, you need to know which of the three stories is true.

**The everyday analogy:** a supermarket opens four more tills just as the school-run rush ends, and the queues vanish. The manager credits the tills. Next morning the stockroom is jammed, because the extra tills send four times as many runners to the one narrow corridor at the back. Where the analogy breaks: in the shop you can see the corridor; in a database, lock waits are invisible unless you measure them.

#### Architectural answer

**1. Root cause / core challenge**

Three hypotheses fit yesterday's timeline:

1. **The pool fixed it.** The bottleneck was waiting for a connection in the app. More connections removed that wait.
2. **Traffic fixed it.** Queues grow non-linearly near saturation. If the database ran at 95% utilisation at 15:20, a 30% fall takes it to about 67%. In a simple queueing model the waiting factor ρ / (1 − ρ) drops from 19 to about 2, a ninefold fall in queueing, with no change at all.
3. **The pool made it worse, and traffic hid it.** A pool is a concurrency limit. Raising it from 50 to 200 per pod lets four times as many transactions into the database at once. If they touch the same rows (stock, seller balances, order sequences), they queue on **locks** inside the database instead of on the pool in the app. Tripled lock waits this morning fit this story.

**Worked example:** by Little's law, connections in use = request rate × time each request holds a connection. A pod handling 250 checkouts a second, holding a connection for 200 ms, needs 250 × 0.2 = 50: exactly the old pool. With 40 pods (illustrative), raising each pool to 200 allows 8,000 database sessions, against 2,000 before. If the database can do only so much useful work at once, the extra sessions add contention, not throughput.

**2. Production architectural fix**

**First 15 minutes (this morning): stabilise and protect checkout.**

1. **Don't close the incident; downgrade it to monitoring.** Today's peak is coming and the tripled lock waits are a live risk.
2. **Check today's headroom now:** pool wait time, database active sessions, lock waits and checkout p99, on one dashboard, before the afternoon peak.
3. **Prepare a safe middle setting,** not a blind revert to 50: for example 100 per pod (illustrative), ready to roll out if lock waits climb with traffic.

**Prove which hypothesis is true.**

4. **Separate pool wait from database time.** From traces or client metrics, plot time spent acquiring a connection versus time in the database query, from 15:00 to 16:30 yesterday. If 15:20 shows long acquire times and short query times, the pool was the queue. If query time rose first, the database was the bottleneck and the pool was a symptom.
5. **Normalise for load.** Plot p99 against requests per second for yesterday and for the same weekday last week. If yesterday's post-15:55 points sit on last week's curve at the same lower load, traffic explains the recovery.
6. **Find what started at 15:20.** Something changed: a traffic spike, a deployment, a batch job, a slow plan. Query Store wait statistics by category (lock, buffer IO, CPU) and the top queries by duration for 15:15 to 15:25 will show it.
7. **Run a controlled test.** In a production-like environment, replay yesterday's 15:20 load at full rate with pool 50 and then 200. Measure p99, throughput and lock waits. If 200 gives the same throughput with more lock waits, the change made things worse. If you must test in production, split pods into two groups with different pool sizes at today's peak and compare.

**What closes the incident.**

- The trigger at 15:20 is identified, with evidence.
- The fix is shown to hold at **at least yesterday's 15:20 load**, not at a lower evening load.
- Lock waits are back to baseline, or the new contention has an owner and a plan.
- Pool size is set from a load test, not from the incident, and the total sessions across pods are checked against the database's limits.
- Follow-up actions have owners and dates.

**Guardrail.** Alert on connection-acquire time and database lock waits, not only on p99. Require a "recovered at what load?" line in every incident closure template.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Keep pool at 200 | No app-side queuing | Contention moves into the database, where it's harder to see |
| Revert to 50 | Database protected | App-side queuing returns at peak if the trigger recurs |
| Size from a load test | Matches real capacity | Takes days; needs a representative environment |
| Controlled split in production | Real evidence | Some customers get the worse setting for a while |

**Where this stops working:** if the true bottleneck is one hot row, such as a shared stock counter for a sale item, no pool size helps. You must change the write pattern, for example by splitting the counter or reserving stock asynchronously.

**Edge cases and exceptions:**

- **Retries mask the pool's effect.** If clients retried during 15:20 to 15:40, part of the load was self-made. Count retries separately, or the load-normalised curve will mislead.
- **Autoscaling changed the pod count.** If the cluster scaled out during the incident, total connections changed twice. Use pod count × pool size, not pool size alone.

#### Follow-up question and quick answer

> **Follow-up:** The team says "p99 recovered within 15 minutes of the change, that's proof". What do you say?
>
> **Quick answer:** Timing is correlation, and traffic fell 30% inside the same window, which alone can cut queueing several times over. Proof is the change holding at the original load, ideally in a controlled test, and nothing else getting worse, which the lock waits say isn't yet true.

> 🔗 **Go deeper:** [Q158. Lock waits exhaust authorisation connection pools](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools) · [Contributing factors, not a root cause](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause)

### Q495. Proving to a supervisor the payment slowdown cannot recur

> **Scenario.** Last Tuesday from 12:05 to 12:52, a bank's instant payments slowed from a 2-second p99 to 40 seconds without failing. A blameless review across six teams found three contributing factors: a lock-heavy release, a missing timeout and a capacity limit nobody owned. The supervisor now asks the bank to show that the root causes are fixed and that the same load would be handled today. What evidence do you assemble, how do you reproduce the conditions safely, and what changes to keep the proof current?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** for 47 minutes last week, instant payments took up to 40 seconds instead of 2. Nothing failed, so many alarms stayed quiet, but customers waited and some probably paid twice or gave up. The regulator now wants proof, not promises, that the bank fixed the causes and could take the same lunchtime load today.

**The everyday analogy:** after a lift got stuck between floors, the building inspector doesn't accept "we've fixed it". They want the repair records, a load test with sandbags at the rated weight, and a maintenance schedule that keeps the certificate valid. Where the analogy breaks: a lift test can use sandbags; a payment test can't use real money, so you need a faithful stand-in for the payment scheme.

#### Architectural answer

**1. Root cause / core challenge**

The three factors combined into one mechanism. The release made a hot transaction hold locks longer. Payments queued behind those locks. With no timeout, each waiting payment kept its thread and connection, so the queue grew until it hit a capacity limit, for example the connection pool to the ledger or a scheme gateway's session count, that nobody watched. Nothing failed, so error-rate alerts stayed green while latency rose twentyfold.

The supervisor is asking three separate questions:

1. **Are the causes fixed?** Evidence per factor, not one "resolved" status.
2. **Would the same load be handled today?** A reproduction, at the same load and the same data shape.
3. **Will it stay fixed?** Controls that keep the proof current as the system changes.

**Worked example:** 12:05 to 12:52 is 47 minutes. If the bank processes 300 instant payments a second at lunchtime (illustrative), about 846,000 payments were slowed. A 40-second p99 means at least 1% of them, around 8,500, waited 40 seconds or more. That's the scale the evidence must speak to.

**2. Production architectural fix**

**First 15 minutes of the engagement: stabilise and protect instant payments.** Before building evidence, confirm today's protection is live: the new timeout is deployed, the capacity limit has an alert and an owner, and a latency burn-rate alert on instant-payment p99 pages the on-call. If any of these isn't true, fix it before the reproduction, not after.

**The evidence pack.**

| Factor | Fix | Evidence |
|---|---|---|
| Lock-heavy release | Transaction shortened; row access reordered | Lock wait time per transaction before and after at equal load; the release gate that now tests lock time |
| Missing timeout | Deadlines on every hop, shorter than the caller's | Fault-injection run showing a slow dependency fails fast and the queue stays bounded |
| Unowned capacity limit | Named owner, documented limit, alert at 70% (illustrative) | Capacity register entry, alert test record, headroom forecast |
| Detection gap | Latency SLO with burn-rate alert | Backtest showing the alert would have fired within minutes on last Tuesday's data |

Add the blameless review itself, the change records and the approvals, so the supervisor sees how decisions were made, not only what was fixed.

**Reproduce safely.**

1. **Use a production-like performance environment:** the same ledger schema and indexes, masked production data at full volume, the same pool and timeout settings, and a scheme simulator that returns realistic response-time distributions.
2. **Replay last Tuesday's load shape,** from 11:45 to 13:00, from production request logs: the same mix of payment types, the same hot accounts and the same arrival bursts.
3. **Run three scenarios:** the old release (to show the reproduction reproduces: p99 should climb towards 40 s), the current release at 1.0 times, and the current release at 1.5 times (illustrative headroom).
4. **Inject the old fault** with a fault-injection tool: hold locks longer on the hot table and slow the scheme gateway. Show that timeouts fire, the queue stays bounded and p99 stays within target, or that requests are rejected quickly and safely.
5. **In production, verify only what you can't simulate:** for example, synthetic payments between the bank's own test accounts, tagged and excluded from reporting.

**Keep the proof current.**

6. **Automate the scenario** in the release pipeline for any change touching the payment path, with the lock-time and p99 gates.
7. **Re-run the full reproduction quarterly** and after material changes; the evidence pack regenerates from the run.
8. **Put every capacity limit on a register** with an owner, an alert and a review date. Unowned limits fail the quarterly review.
9. **Report to the operational-resilience forum** with second-line risk review, so the board-level owner signs the result.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Full production-like environment | Credible reproduction | Significant standing cost |
| Scheme simulator | Safe, repeatable | Must be validated against real scheme behaviour |
| Quarterly re-run | Proof stays current | Engineering time every quarter |
| Fast rejection over slow success | Bounded latency | Some payments rejected and retried by customers |

**Where this stops working:** if the performance environment can't match production's data volume and hot-account skew, the reproduction proves little. Then you need carefully controlled production tests in low-traffic windows, with the supervisor told the method and its limits.

**Edge cases and exceptions:**

- **"Without failing" hid duplicates.** Customers who waited 40 seconds may have retried and sent a second payment. Include the duplicate-payment analysis and the idempotency control in the pack.
- **The simulator is too kind.** A simulator with constant 50 ms responses hides tail effects. Feed it the scheme's recorded latency distribution, including its slow tail.
- **The fix shifted the bottleneck.** Shorter locks may move contention to the next shared resource. The 1.5-times run must report the new limiting resource, not just "passed".

#### Follow-up question and quick answer

> **Follow-up:** The supervisor asks why a timeout that rejects payments is better than a slow payment that succeeds.
>
> **Quick answer:** A bounded rejection tells the customer and the channel at once, so they can retry safely with an idempotency key. A 40-second silent wait holds resources that slow everyone else and invites duplicate payments. The bank's impact tolerance is about harm to customers, and unbounded waiting spreads harm.

> 🔗 **Go deeper:** [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances) · [Q178. Resilience testing evidence for 400 bank services](#perf-m04/h-q178-resilience-testing-evidence-for-400-bank-services) · [Action items that actually close](#sre-postmortems-chaos/h-action-items-that-actually-close)

### Q496. Fourth hot-key incident closed with a restart

> **Scenario.** At 20:31 tonight a social network's feed p99 reached 3 s when one Redis shard hit 100% CPU. At 20:44 the on-call engineer restarted the shard and the feed recovered, exactly as in three earlier incidents this half-year, each closed as resolved by restart. Nobody has identified which keys were hot, and the shard holds a different set of trending posts each time. What do you capture now, while the evidence is fresh, and what do you change so the next trending post does not reach this point?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when a post goes viral, millions of feeds ask the cache for that one post, and the cache server holding it gets overwhelmed. Restarting it seems to help, so each time the incident is closed. But nobody has looked at which posts caused it, so it will happen again with the next viral post.

**The everyday analogy:** at a cricket ground every fan wants the same souvenir, and it's sold at only one kiosk out of twenty. That kiosk's queue blocks the concourse while the others stand idle. Closing and reopening the kiosk clears the crowd for a few minutes, until they come back. Where the analogy breaks: fans can see the queue and wander off; servers keep sending requests at full speed, and retries make the queue worse.

#### Architectural answer

**1. Root cause / core challenge**

Redis runs commands on one main thread per shard. Keys map to shards by hash, so every read of one trending post lands on the **same shard**, no matter how many shards you have. Adding shards doesn't help a single key.

**Worked example (illustrative):** the feed renders 150,000 times a second, and a trending post appears in 40% of renders: 60,000 reads a second of one key. If the post's cached object is 20 KB, that's 60,000 × 20 KB = 1.2 GB/s from one shard. The shard saturates on CPU and network long before the rest of the cluster notices.

**Why restart "works".** A restart or failover drops all client connections, empties retry queues and clears output buffers, which buys minutes. Meanwhile the post's popularity decays naturally. The recovery is real but accidental. Four identical incidents mean this is one **problem**, not four incidents.

**2. Production architectural fix**

**First 15 minutes: capture the evidence before it fades.**

1. **Before any further restart, snapshot the shard:** `INFO commandstats` (which commands cost the most CPU), `SLOWLOG GET`, `CLIENT LIST` (output buffer sizes show who is reading large values), and network bytes out per shard from platform metrics.
2. **Name the keys from the client side.** The application knows which keys it reads. Turn on sampled key logging in the feed service, for example 1 in 1,000 reads with key, shard and value size (illustrative). Ten minutes of samples ranks the hot keys.
3. **Use server tools carefully.** `redis-cli --hotkeys` works only when the eviction policy is an LFU policy. On open-source Redis 8.2 and later, `CLUSTER SLOT-STATS` ranks slots by CPU and network bytes if `cluster-slot-stats-enabled` is on; check whether your managed service supports it. Avoid `MONITOR` on a saturated shard: it adds load.
4. **Record per-shard CPU skew** (busiest shard ÷ average) for tonight and the three earlier incidents, if metrics are retained.

**Durable fix: make a hot key cheap.**

5. **In-process near cache for hot keys.** Each feed pod keeps the hottest few hundred posts in memory with a short TTL, for example 2 seconds (illustrative). With 300 pods, one key costs the shard at most 300 reads every 2 seconds, 150 a second, instead of 60,000.
6. **Detect hotness automatically.** Each pod counts key reads with a small top-K sketch and promotes keys above a threshold into the near cache.
7. **Shrink the value.** Cache a compact post summary for feed rendering, not the full object. Halving the size halves network out.
8. **Replicate the hottest keys** across slots: write `post:123:r0` to `post:123:r7`, and readers pick one at random. Use this for the rare key that is hot even after the near cache.
9. **Coalesce misses.** When the key expires, one request refreshes it while others wait for that result, so expiry doesn't cause a stampede.

```mermaid
flowchart LR
  U["Feed requests"] --> P["Feed pod"]
  P --> L1["Near cache<br/>hot keys, 2 s TTL"]
  P --> S["Top-K counter"]
  S -. "promote hot keys" .-> L1
  P -- "miss, coalesced" --> R["Azure Managed Redis"]
  R --> SH1["Shard A"]
  R --> SH2["Shard B"]
  R --> SH3["Shard C"]
```

**Guardrail.**

10. **Alert on shard skew,** for example the busiest shard above three times the average for 5 minutes (illustrative), not only on total CPU.
11. **Change the runbook:** restart is a mitigation, never a resolution. Closing a repeat incident needs a problem record with the hot keys named.
12. **Load test with a Zipf-shaped key mix,** including one synthetic "viral" key at 40% of reads, in every feed release.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Near cache | Removes most hot reads | Up to TTL-long staleness for like counts |
| Key replication | Spreads one key over shards | More writes; invalidation must hit every copy |
| Smaller values | Less network per read | Second fetch when a user opens the post |
| Skew alert | Catches it at 30%, not 100% | Tuning to avoid noise |

**Where this stops working:** if the hot key is written as often as it's read, such as a live like counter, near caching and replicas go stale or multiply writes. Then aggregate writes in the service, for example counting locally and flushing every second, and display approximate counts.

**Edge cases and exceptions:**

- **Restart fails over to a cold replica.** If the restart promoted a replica that lacked recent keys, the database took the misses. Check database load at 20:44 to 20:50; the restart may have moved the problem, not solved it.
- **Near cache and deletions.** A post removed for policy reasons must disappear within seconds. Publish deletions on a channel that evicts from every pod's near cache, not only by TTL.

#### Follow-up question and quick answer

> **Follow-up:** Why not just move to a larger Redis SKU so one shard has more headroom?
>
> **Quick answer:** A bigger shard raises the ceiling once, but viral reads grow by orders of magnitude, and a single key still lives on one shard's main thread. Near caching cuts the load by over 99% in the example, at the price of a second or two of staleness.

> 🔗 **Go deeper:** [Hot key fixes](#sd-replication-sharding/h-hot-key-fixes) · [Q456. Broadcaster share turns one comment thread hot](#perf-m10/h-q456-broadcaster-share-turns-one-comment-thread-hot) · [Failure mode 4: hot keys](#sd-caching/h-9-failure-mode-4-hot-keys)

### Q497. Averages stayed green while one acquirer route timed out

> **Scenario.** At 09:12 last Thursday, card authorisations on one of a payment processor's six acquirer routes began timing out for 8% of its merchants. Fleet-wide averages stayed green, and the first alert came at 09:38 from a merchant's phone call. The team has since added per-route latency and error SLIs with burn-rate alerts. How do you prove that the new alerting would have fired within minutes on Thursday's data, and what else must change so customers are never the first monitor again?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** card payments through one of six banking routes started failing for some shops. Because the other five routes were fine, the overall numbers looked healthy, and the team learned about it 26 minutes later from an angry phone call. New alarms now watch each route separately; you need to prove they would have caught Thursday's problem quickly.

**The everyday analogy:** a hospital ward's average temperature reading looks normal even though one patient in bed 14 has a fever, because 29 other patients are fine. The fix is a monitor per bed, and a fire drill to show the nurse's pager actually rings. Where the analogy breaks: patients are monitored for their own sake; a route's merchants may be a small, quiet slice, so even a per-route monitor can miss them unless it looks at merchants too.

#### Architectural answer

**1. Root cause / core challenge**

Averages dilute. Suppose the six routes carry equal traffic and the affected merchants are 8% of that route's volume (illustrative):

- Route error rate: about 8%.
- Fleet error rate: 8% ÷ 6, about 1.3%. Below a fleet threshold of, say, 2%, so nothing fires.
- Fleet average latency barely moves, because 98.7% of requests are normal.

**Will burn-rate alerts catch it?** Take a 99.9% success SLO per route, so the error budget is 0.1%. A multi-window alert that pages at a burn rate of 14.4 fires when the 1-hour error rate exceeds 14.4 × 0.1% = 1.44%, confirmed by a 5-minute window. An 8% error rate is a burn rate of 80. The 5-minute window crosses 1.44% within a minute or two of 09:12, and the 1-hour window crosses once enough bad minutes accumulate: about 1.44 ÷ 8 × 60, roughly 11 minutes. So the alert fires near 09:23, plus evaluation and ingestion delay.

That's better than 09:38 but not "minutes". And if the 8% of merchants carry only 2% of the route's traffic, the route error rate is 2%, a burn rate of 20, and the 1-hour window needs 1.44 ÷ 2 × 60, about 43 minutes. The rule must be tested, not assumed.

**2. Production architectural fix**

**First 15 minutes (on any repeat): stabilise and protect authorisations.** When the route SLI burns, fail the affected merchants over to an alternate acquirer route where contracts allow, and tell them through the merchant status page before they phone.

**Prove the alerting on Thursday's data.**

1. **Rebuild Thursday's SLI from raw records.** Use authorisation logs with route, merchant, outcome and latency for 08:00 to 10:00.
2. **Replay the alert rule minute by minute.** Run the exact query the alert uses, with the same windows, against each minute from 09:00 to 09:40. Record the first minute each condition is true.
3. **Add real delays.** Add measured ingestion latency and the rule's evaluation frequency to get the realistic page time. Then trigger the action group in a test to measure the time to a human acknowledging.
4. **Test the weak case.** Re-run with the failing merchants' volume halved and quartered. If detection slips past 10 minutes, the SLI design isn't finished.

```kusto
// shape only - check the current docs
Auths
| where TimeGenerated between (datetime(2026-12-10 09:00) .. datetime(2026-12-10 09:40))
| summarize total = count(), bad = countif(Outcome in ("timeout","error"))
    by Route, bin(TimeGenerated, 1m)
| extend errRate = todouble(bad) / total
```

**What else must change.**

5. **Add a merchant-level SLI:** the share of active merchants with an error rate above a threshold, per route. 8% of merchants failing is a loud signal even when their volume is small.
6. **Synthetic probes per route:** a test authorisation every 30 seconds per acquirer route with the scheme's test cards (illustrative interval), alerting on two consecutive failures. This catches a dead route before real traffic does.
7. **Detect silence:** alert when a route's traffic falls below its expected range; timeouts sometimes show as missing completions, not errors.
8. **Make time to detect a tracked metric.** Every incident records who detected it. A customer-detected incident gets a mandatory detection action item, reviewed monthly.

**3. Key trade-offs**

| Signal | Detects | Cost |
|---|---|---|
| Per-route burn rate | Large, route-wide failures | Slow for small merchant cohorts |
| Merchant-share SLI | Small cohorts on a healthy route | Needs per-merchant aggregation; noisier |
| Synthetic probes | Dead routes in seconds | Test-card set-up per acquirer; probes can pass while real cards fail |
| Silence alerts | Missing traffic | Needs good seasonality baselines |

**Where this stops working:** if the failing merchants are tiny and intermittent, any statistical alert will be slow or noisy. Then contract-level signals win: per-merchant error notifications through the merchant API, so their own systems tell you within seconds.

**Edge cases and exceptions:**

- **Timeouts counted late.** A request that times out at 30 seconds lands in the next minute's bucket. Bucket by request start time, or the replay will look later than reality.
- **The replay uses corrected data.** If Thursday's logs were back-filled after the incident, the replay sees data the live alert never had. Use ingestion time to rebuild what the rule could have seen at each minute.

#### Follow-up question and quick answer

> **Follow-up:** Why not just lower the fleet-wide threshold to 1%?
>
> **Quick answer:** It would have fired on Thursday, but it would also page for normal noise across six routes, and it still can't see a 2% cohort on one route. Alert on the units customers experience, route and merchant, not on the fleet.

> 🔗 **Go deeper:** [Multiple burn rates: page fast, page slow, ticket the leak](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak) · [The maths worked through: why 14.4 means 2% in an hour](#sre-burn-rate/h-the-maths-worked-through-why-14-4-means-2-in-an-hour) · [Q430. Five percent telemetry sampling erases the celebrity tail](#perf-m09/h-q430-five-percent-telemetry-sampling-erases-the-celebrity-tail)

### Q498. Near-miss reports collapse after a blaming review

> **Scenario.** At 10:05 last month a retail group's checkout slowed to 8 seconds for 50 minutes after a database migration, and the review named the engineer who ran it. Since then, near-miss reports across the group's 40 teams have dropped from 30 a month to four, and two latency incidents were found only through customer complaints. How do you rerun the review blamelessly, so it explains why the migration seemed safe, and what process and incentives restore early reporting of performance risks?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** after a slow checkout last month, the official review pointed at one engineer by name. Everyone noticed. Since then, people have stopped mentioning the small scares and "that was close" moments that used to warn the group early, and customers have started finding problems first. The group has traded one uncomfortable meeting for a blind spot.

**The everyday analogy:** a railway signal box where one signaller was publicly disciplined after a near-collision. Afterwards, signallers stop filing the little "the points stuck for a second" reports, so the faulty points are only found when a train is delayed. Where the analogy breaks: railways have legal duties to report near-misses; most software teams don't, so reporting depends entirely on trust.

#### Architectural answer

**1. Root cause / core challenge**

Near-miss reports are the group's early-warning system for performance risk. They dropped from 30 to 4 a month, an 87% fall, right after the review named a person. Performance risk didn't fall by 87%; the **willingness to report** did. The two customer-found incidents are the cost of that silence.

The first review answered "who ran it?". The useful question is "**why did running it seem safe?**" The engineer who ran the migration acted on what they knew, inside a process that approved the change. If the process let a migration that slows checkout for 50 minutes run at 10:05 on a trading day, the process failed first. Naming a person also ends the inquiry too early: it stops at the last action instead of the conditions that made that action reasonable.

**How to prove the link:** plot near-miss reports per month against the review's publication date, and survey teams anonymously on whether they'd report a near miss today. Compare the ratio of incidents found by internal monitoring with those found by customers, before and after.

**Worked example:** 30 reports a month across 40 teams was 0.75 per team. Four a month is 0.1, one report per team every ten months. If even a third of the old reports were real early warnings (illustrative), about 9 a month are now going unspoken.

**2. Production architectural fix**

**First 15 minutes (of the response): stabilise trust before the process.** A sponsor at group technology leadership level publicly withdraws the original review, removes the engineer's name from every copy, and says plainly that the review was wrong to name anyone. Without this step, no new process will be believed.

**Rerun the review.**

1. **Use a trained facilitator from outside the team's reporting line.** The engineer and the approvers take part voluntarily, and the write-up names roles, never people.
2. **Reconstruct the decision context:** what the runbook said, what the pre-migration test showed, what data volume it ran on, who approved the timing, what alerts existed and what the team was under pressure to deliver.
3. **Ask "why did this make sense at the time?"** at each step. Typical findings for this pattern:
   - the migration was tested on a small copy, so the lock or table-rebuild time looked like seconds, not minutes;
   - no gate required an estimate of lock time at production volume;
   - the change window allowed trading hours;
   - there was no canary or abort threshold for checkout latency during the change.
4. **Record contributing factors, each with a systemic fix and an owner:** a migration test on production-sized data, an online-migration standard, change windows outside peak for schema changes, and an automatic abort if checkout p99 exceeds a set value during a change.
5. **Publish the new review** across all 40 teams with the original's withdrawal at the top.

**Restore early reporting.**

6. **Make reporting cheap:** a two-minute near-miss form or chat command, anonymous if the reporter chooses.
7. **Make reporting visibly useful:** a monthly digest of near misses and what changed because of them, credited to teams who choose to be named.
8. **Separate learning from performance management in writing.** Incident and near-miss data never feed individual appraisals. HR and engineering leadership sign the policy.
9. **Fix the incentives.** Stop ranking teams by incident count; that rewards hiding. Track instead: near misses reported, time to detect, and the share of incidents found internally.

**Guardrail.** The engineering-practices forum reviews three leading indicators monthly: near-miss reports (target back above 25 a month, illustrative), the internal-detection share, and a quarterly psychological-safety pulse. A review that names an individual is returned to its author by the facilitator pool.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Public withdrawal | Credibility for everything after | Uncomfortable for the leaders who signed it |
| External facilitator | Neutral, trusted process | Training or hiring cost |
| Anonymous reporting | More reports early | Harder to follow up; some low-quality reports |
| Drop incident-count KPIs | Ends the incentive to hide | Leaders lose a simple, if misleading, number |

**Where this stops working:** blameless isn't consequence-free for deliberate, reckless acts, such as bypassing a required approval knowingly. Keep a separate, rare and clearly defined route for those, so the learning review stays safe for honest mistakes.

**Edge cases and exceptions:**

- **The engineer doesn't want to take part.** Respect it. Reconstruct from logs, chat and runbooks, and let them review the draft privately for accuracy.
- **Reports surge, then flood triage.** If reporting recovers to 60 a month, the platform team needs triage capacity, or reporters learn nothing happens. Budget it before the relaunch.

#### Follow-up question and quick answer

> **Follow-up:** A senior leader says "accountability matters; if nobody is named, nobody changes". How do you answer?
>
> **Quick answer:** Accountability moves to the people who own the systemic fixes, with names and dates on the action items, which is where change happens. Naming the operator made 40 teams quieter, and the group paid for that with two customer-found incidents.

> 🔗 **Go deeper:** [Why blame makes systems less safe](#sre-postmortems-chaos/h-why-blame-makes-systems-less-safe) · [Psychological safety: the input to every postmortem](#sre-postmortems-chaos/h-psychological-safety-the-input-to-every-postmortem) · [Human error is where the investigation starts](#sre-postmortems-chaos/h-human-error-is-where-the-investigation-starts)

### Q499. Mining 180 postmortems for one shared cause

> **Scenario.** At 19:05 on Sunday a social media group's feed slowed for 40 minutes, its fourth incident this quarter in which a downstream slowdown spread upstream. Each postmortem produced local fixes in its own team. Reviewing the last 180 performance postmortems, you suspect that a third trace back to the default timeout and retry settings in one shared client library. How do you confirm the pattern from the incident data, fix it at platform level, and show that this class of incident has actually fallen?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** many of the group's slowdowns follow the same story: one service gets slow and the slowness spreads to everything that calls it. Each team fixed its own corner, but you suspect the real cause is one shared piece of code that every team uses, with settings that make waiting and retrying too generous. You need to prove it, fix it once for everyone and show the problem has really shrunk.

**The everyday analogy:** a city where every building's fire doors were supplied by one manufacturer, all propped open by the same factory-fitted hook. Each fire report blames the local occupants, until someone reads all 180 reports side by side and spots the same hook. Where the analogy breaks: replacing a hook is physical and visible; changing a library default is invisible, and services that pin old versions keep the hook for years.

#### Architectural answer

**1. Root cause / core challenge**

Generous defaults turn a slow dependency into an upstream outage in two ways.

**Long timeouts hold resources.** If a call waits up to 10 or 30 seconds while the caller's own budget is 300 ms, every slow call holds a thread, a connection and memory long after the user gave up. Calls in flight = rate × time held, so when time held rises from 50 ms to 10 s, concurrency rises 200 times and pools empty.

**Retries at every layer multiply load.** If each of three layers makes up to 4 attempts (1 + 3 retries), the bottom dependency can receive 4 × 4 × 4 = 64 attempts for one user request, exactly when it is slowest.

For scale: if the library wraps .NET's standard resilience handler unchanged, Learn lists 3 retries with exponential backoff, a 10-second attempt timeout and a 30-second total timeout. Plain `HttpClient` defaults to a 100-second timeout. Reasonable for general use, but far too long for a feed path measured in hundreds of milliseconds. Check what your library actually sets.

Local fixes don't stick, because each team tunes its own call sites while new services inherit the same defaults.

**Confirming the pattern from the data:**

1. **Code all 180 postmortems with one taxonomy:** trigger, propagation mechanism (retry storm, pool exhaustion, thread starvation), and the settings in play. Two reviewers code independently and reconcile, so the "a third" isn't confirmation bias.
2. **Join with the service catalogue and dependency manifests:** which library version each service ran and whether it overrode the defaults.
3. **Compare cohorts:** incidents per service-quarter for services on defaults versus services that override them, normalised by traffic. A real effect shows a clearly higher rate for the default cohort.
4. **Find the signature in traces:** retry attempt counts above 1, attempt durations clustering at the default timeout, and pools saturating upstream within minutes of the downstream slowdown.

**2. Production architectural fix**

**First 15 minutes (on Sunday's repeat or the next one): stabilise and protect the feed.** Open the circuit to the slow dependency at the edge, serve the feed's degraded mode (cached timeline, no ranking enrichment), and turn off retries towards the slow service through the library's dynamic configuration, if it has one.

**Platform-level fix.**

1. **Change the defaults in a new library version:**
   - **deadline propagation:** each call's timeout is the caller's remaining budget minus a margin, never a fixed 10 s;
   - **retry budget:** retries limited to a share of requests, for example 10% per client (illustrative), with jitter, and only for idempotent calls;
   - **retry at one layer only,** by convention the edge; inner layers fail fast;
   - **a circuit breaker per dependency,** with a per-dependency concurrency limit (bulkhead).
2. **Ship it as the default,** with explicit, reviewed overrides, and emit the effective settings as telemetry so you can see who is on what.
3. **Roll out by risk:** feed and messaging paths first. Automated dependency updates open the pull requests; a platform dashboard tracks adoption.
4. **Prove behaviour with a game day:** inject 2 seconds of latency into a mid-tier dependency and show the upstream p99 and pools stay within budget.

**Show the class has fallen.**

5. **Define the class precisely:** "a downstream slowdown that raised an upstream service's p99 above its SLO". Tag every postmortem with it.
6. **Report the rate per quarter,** normalised by services and traffic, split by library cohort. Four such incidents a quarter is a small count, so use leading indicators too: the fleet retry ratio, attempts per user request and game-day results.
7. **Hold the gain:** a CI policy rejects services that set timeouts above the platform maximum or disable the retry budget without an approved exception.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Deadline propagation | Work stops when the user gives up | Every hop must pass the deadline; legacy services need adapters |
| Retry budget | No retry storms | Some transient failures surface to users |
| Edge-only retries | No multiplication | Inner teams lose a familiar safety net |
| Central defaults | One fix for the estate | A bad default now breaks everyone; needs staged rollout |

**Where this stops working:** if a third of incidents turn out to be correlated with the library but caused by something else, such as the same teams also sharing an overloaded database, changing defaults won't move the rate. The cohort comparison must control for that before you spend a quarter on migration.

**Edge cases and exceptions:**

- **Non-idempotent calls retried today.** Some services may rely on retries for writes without idempotency keys. Turning retries off for them is safer, but surfaces errors; add idempotency first where needed.
- **Pinned old versions.** Services that never upgrade keep the old defaults. Fail their builds after a deadline, or apply a gateway-level timeout cap as a backstop.

#### Follow-up question and quick answer

> **Follow-up:** Why not let each team keep tuning its own settings, since they know their dependencies best?
>
> **Quick answer:** They can still override with a reviewed reason. But 180 postmortems show local tuning doesn't stop new services inheriting the same defaults, and retries multiply across team boundaries no single team owns. Defaults are the platform's job.

> 🔗 **Go deeper:** [Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit) · [Pattern: timeout](#dp-resilience/h-pattern-timeout) · [Q182. Game-day findings that never get fixed](#perf-m04/h-q182-game-day-findings-that-never-get-fixed)

### Q500. Proving chat holds before the next cup final

> **Scenario.** At 20:47 during last month's cup final, a social app's live-chat delivery lagged by nine minutes, and by 20:55 a third of messages were failing. Twelve teams shipped fixes over six weeks, and each says its part is done. The next final is in three weeks and is expected to peak at 1.5 times last month's traffic. What evidence do you require before the final, how do you test the whole path at that load, and how does the group sign off event readiness from now on?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** during the last big football final, chat messages arrived nine minutes late and many never arrived at all. Twelve teams have each fixed their own piece. The next final is three weeks away and will be busier. Nobody has yet shown that all the fixed pieces work together at that load.

**The everyday analogy:** a wedding where the caterer, the band, the florist and the venue each confirm they're ready, but nobody has walked the evening through. On the night the band's amplifiers trip the venue's fuse just as the caterer's ovens are on. Where the analogy breaks: you can rehearse a wedding with the real guests absent; with chat you can rehearse with synthetic guests at full volume, which is better than any wedding gets.

#### Architectural answer

**1. Root cause / core challenge**

Twelve "done" statements prove twelve components, not one path. Last month's failure was probably an interaction: for example, a goal causes a burst of sends, fan-out to huge rooms multiplies them, the broker lags, the delivery service's retries add load, and connection gateways start dropping sockets, which triggers reconnect storms. Each fix may have moved the bottleneck to the next team's component.

**The load shape matters more than the peak.** Chat at a final isn't a smooth curve: kick-off brings a connection surge, and each goal brings a send spike lasting seconds. Suppose last month's peak was 200,000 messages a second for one minute after a goal (illustrative). The target is 1.5 × 200,000 = 300,000. Testing at 300,000 a second on average over an hour is a different, easier test than hitting 300,000 for 60 seconds within a second of a goal.

**Lag tells you the deficit.** Nine minutes of lag at 20:47 means the delivery path processed slower than arrivals for a while. If arrivals exceeded capacity by 20% for 45 minutes, the backlog equals 0.2 × 45 = 9 minutes of capacity. So the fix must add more than 20% of margin above last month's peak before even counting the 1.5 times growth.

**2. Production architectural fix**

**First 15 minutes (of readiness planning): protect the most valuable journey.** Define it: messages in rooms for the live match delivered within a few seconds. Then agree the degradation levers that protect it on the night, each tested: drop typing indicators and read receipts, slow mode in large rooms, a cap on message size and rate per user, and deferred delivery for non-match rooms.

**Evidence required before the final.**

| Evidence | Gate |
|---|---|
| End-to-end test at 1.5 times last month's peak, with goal-shaped bursts | Delivery p99 within target; failure rate under target |
| Headroom run at 2 times (illustrative) | Identifies the next bottleneck and where it bends |
| Each fix's verification in the combined test | Twelve teams' metrics on one dashboard |
| Failure test during load | One zone or one broker partition lost; delivery stays within target |
| Degradation levers | Each switched on and off under load, with measured effect |
| Capacity plan | Pre-scaled, quotas raised, scale-out tested |

**Test the whole path at that load.**

1. **Use synthetic users end to end:** clients that connect over the real protocol, join match rooms of realistic sizes, send and receive. Azure Load Testing can run up to 400 engine instances per test run at its maximum quota (default quotas are lower; request increases weeks ahead). Use a custom WebSocket client plug-in if the built-in engines don't speak your protocol.
2. **Measure delivery latency, not request latency.** Paired synthetic senders and receivers stamp each message; the receiver reports send-to-receive time. That's the number fans feel.
3. **Run in production, off-peak, in isolated rooms,** with tagged synthetic accounts excluded from analytics, because only production has the real gateways, brokers and fan-out sizes. Rehearse an abort: one command stops all generators.
4. **Replay the shape:** kick-off connection surge, then goal bursts at the times they occurred last month, scaled by 1.5.
5. **Run it twice:** once now to find the next bottleneck, once ten days before the final to confirm.

```mermaid
flowchart LR
  G["Load engines<br/>synthetic fans"] --> W["Connection gateways"]
  W --> C["Chat service"]
  C --> B["Event Hubs"]
  B --> F["Fan-out workers"]
  F --> W2["Connection gateways"]
  W2 --> R["Synthetic receivers"]
  R --> M["Delivery latency<br/>send to receive"]
  K["Fault injection<br/>zone loss"] -.-> B
```

**Sign-off from now on.** Create an **event readiness review** for every tier-one event (finals, elections, award shows), owned by a single accountable event owner, not by the twelve teams self-certifying. The review requires the evidence table above, an on-call roster with an incident commander, a change freeze window, and a go/no-go two days before. The owner signs; the engineering leadership forum gets the evidence.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Production test, off-peak | Real components, real scale | Risk to real users; needs abort and isolation |
| Pre-production test | Zero user risk | Gateways, broker sizes and fan-out rarely match |
| 2 times headroom run | Shows the next cliff | Test cost; may need quota increases |
| Central readiness owner | One accountable decision | Teams lose some autonomy around events |

**Where this stops working:** if the match is far bigger than forecast, for example a home team in extra time, 1.5 times may be exceeded. Then the tested degradation levers, not capacity, carry the night, so they must be rehearsed as seriously as the load.

**Edge cases and exceptions:**

- **Synthetic traffic misses real fan behaviour.** Real fans reconnect on every app resume and send emoji floods. Model reconnect rates and message-size mixes from last month's logs, not from a guess.
- **Third-party limits.** Push-notification providers and identity services have their own quotas. Include them in the test or confirm quotas in writing.

#### Follow-up question and quick answer

> **Follow-up:** One team says testing in production is too risky three weeks before a final. What do you say?
>
> **Quick answer:** Agree the guard rails: off-peak, isolated rooms, synthetic accounts and a one-command abort. The bigger risk is finding the twelve-team interaction on the night, with the whole country watching.

> 🔗 **Go deeper:** [Gamedays](#sre-postmortems-chaos/h-gamedays) · [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio) · [Q454. Salary-arrived pushes trigger a self-made login surge](#perf-m10/h-q454-salary-arrived-pushes-trigger-a-self-made-login-surge)

> **Mini-challenge:** Monday, 09:00, on the closure call. At the last month-end, a bank's payment-posting lag grew to 12 minutes over a 60-minute peak. The closure pack has two proofs. A load test at last month-end's hourly average showed zero lag. And this month-end passed with no lag at all, on 20% less volume. The programme director wants the incident closed today. Does the evidence prove the fix, and what would you require before signing?

<details><summary>Answer</summary>

Neither proof holds. Twelve minutes of lag built over 60 minutes means arrivals ran about 12 ÷ 60 = 20% above posting capacity for the hour.

This month-end's arrivals were 0.8 × 1.2 = 0.96 of the old capacity, just under the line, so it would have passed with no fix at all. That is a coincidence of traffic, not a proof. The load test used an hourly average, so it never reproduced the surge that peaks inside the hour.

Require a replay of last month's real per-second shape, at last month's peak plus forecast growth (say 1.1 times, illustrative), on production-like data. Run it with and without the change, so you know the fix is the reason. Then make it a standing control: before each month-end, the platform owner signs readiness against a rerun of that test, rather than the team that shipped the fix declaring itself done. See [Q494](#perf-m10/h-q494-pool-size-fix-coincides-with-falling-evening-traffic), [Q495](#perf-m10/h-q495-proving-to-a-supervisor-the-payment-slowdown-cannot-recur) and [Q500](#perf-m10/h-q500-proving-chat-holds-before-the-next-cup-final).

</details>

## Check your understanding

1. **What saturates first when 420 new chat pods start at kick-off and each reads 30 secrets from Key Vault?**

<details><summary>Answer</summary>

The vault's data-plane budget, not the pods. 420 × 30 = 12,600 secret reads, and Learn's limit for secret reads is 4,000 transactions per 10 seconds per vault per region. So even perfectly paced, the burst needs about 32 seconds of the vault's whole budget. Unpaced, pods get 429s, crash and read all 30 secrets again on restart. Sync secrets once per cluster and slow the scale-up ([Q483](#perf-m10/h-q483-scale-out-pods-trip-key-vault-throttling-at-kick-off)).

</details>

2. **What saturates first when a social network's timeline values grow from 40 KB to 600 KB while reads stay flat at 20,000 a second?**

<details><summary>Answer</summary>

The cache nodes' network, not their operations per second. Bytes moved = rate × size: 20,000 × 40 KB = 0.8 GB/s before, and 20,000 × 600 KB = 12 GB/s now, about 96 Gbit/s. Large replies also delay small commands on the same connection. In .NET, every value over 85,000 bytes lands on the large object heap, which adds GC pauses in the feed service. Plan cache capacity in bytes a second ([Q475](#perf-m10/h-q475-timeline-keys-grow-fifteenfold-and-saturate-cache-network)).

</details>

3. **What happens if you switch Azure Managed Redis from `volatile-lru` to `allkeys-lru` after abandoned carts with no TTL have filled memory?**

<details><summary>Answer</summary>

Eviction starts working, but on the wrong victims. Live carts become evictable too, and if carts live only in Redis, shoppers lose their baskets. Under the default `volatile-lru`, only keys with a TTL can be evicted. That is why hot session and price keys went while dead carts stayed. Instead, scan `cart:*` gently, set jittered expiries on carts idle for over 30 days, and give every key a TTL ([Q474](#perf-m10/h-q474-abandoned-carts-without-ttl-fill-the-cache)).

</details>

4. **What happens if you cancel an offline nonclustered index build at 40% on Azure SQL Database while it blocks order inserts?**

<details><summary>Answer</summary>

Learn says accelerated database recovery is always on in Azure SQL Database, which makes rollback instantaneous however long the transaction ran. So the shared lock goes, inserts resume and checkouts recover. Waiting is the real gamble: index builds aren't linear, so "9 more minutes" may be far more, with 30% of checkouts failing all the while. Build the index later, online or in a quiet window ([Q486](#perf-m10/h-q486-offline-index-build-blocks-order-inserts-at-release)).

</details>

5. **Payday pushes cause a login surge and the token service throttles. Do you scale out its pods, or prioritise refresh grants and shed new full logins? Why?**

<details><summary>Answer</summary>

Find the limit first. If the credential store is saturated, extra pods only add contention on it. Refresh grants are cheap: a customer with a valid refresh token needs no full credential and device check. Prioritising them lets most customers in at little cost. New full logins get a friendly "try again in a minute" screen with a server-set retry delay. Scale the stateless tier only if the store has headroom ([Q454](#perf-m10/h-q454-salary-arrived-pushes-trigger-a-self-made-login-surge)).

</details>

6. **A bad deploy has put broken thumbnails on 2% of paths. Would you purge the whole CDN or only those paths?**

<details><summary>Answer</summary>

Only those paths, or better still, publish new content-addressed URLs. Each Front Door edge site keeps its own cache, so a full purge makes every site miss every object at once. With an illustrative 97% hit ratio, the origin normally sees 3% of requests. In the full purge it saw 30 times that, about 90%, and video start rose from 0.8 s to 8 s. Make "purge all" need a second approver ([Q467](#perf-m10/h-q467-full-cdn-purge-sends-thirty-times-traffic-to-origin)).

</details>

7. **Quick calculation: a shared payments gateway has 40,000 queued messages and settlement takes about 25 minutes. What is it actually draining, and how much can it settle between 16:50 and midnight?**

<details><summary>Answer</summary>

Little's law gives throughput = queue ÷ wait = 40,000 ÷ 1,500 s, about 27 messages a second. From 16:50 to midnight is 7 hours 10 minutes, or 25,800 s, so 27 × 25,800 is about 700,000 messages. The war-room question is therefore not which brand goes first. It is which work must finish tonight: drain the deadline deposits first and defer statements and sweeps ([Q457](#perf-m10/h-q457-tax-year-deadline-floods-a-shared-mainframe-gateway)).

</details>

8. **Quick calculation: a database at 95% utilisation sees traffic fall by 30%. Roughly how much does queueing fall, and why does that matter when you close an incident?**

<details><summary>Answer</summary>

Utilisation falls to 0.95 × 0.7, about 67%. The waiting factor ρ ÷ (1 − ρ) drops from 0.95 ÷ 0.05 = 19 to 0.67 ÷ 0.33, about 2. That is roughly a ninefold fall in queueing with no change at all. So a fix made just before traffic fell proves nothing by itself. Replay the original load with and without the change, and check side effects such as tripled lock waits ([Q494](#perf-m10/h-q494-pool-size-fix-coincides-with-falling-evening-traffic)).

</details>

> **Module 10 is complete.** All 500 answers in the bank are published; each question number in the [master index](#perf-index) links straight to its answer.

## Sources

- [Scalability and performance targets for Azure Blob storage accounts (Learn, updated 2026-12-09)](https://learn.microsoft.com/en-us/azure/storage/common/scalability-targets-standard-account)
- [Kubernetes: configure liveness, readiness and startup probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [HybridCache library in ASP.NET Core (Learn)](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid)
- [Create and modify ExpressRoute circuits: bandwidth upgrade without downtime (Learn)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-howto-circuit-portal-resource-manager)
- [Monitoring data reference for Azure ExpressRoute (Learn)](https://learn.microsoft.com/en-us/azure/expressroute/monitor-expressroute-reference)
- [API Management rate-limit-by-key policy (Learn)](https://learn.microsoft.com/en-us/azure/api-management/rate-limit-by-key-policy)
- [Service Bus: suspend and reactivate messaging entities](https://learn.microsoft.com/en-us/azure/service-bus-messaging/entity-suspend)
- [Azure Front Door: caching](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [Azure Front Door: purge cache](https://learn.microsoft.com/en-us/azure/frontdoor/cache-purge)
- [Azure Synapse dedicated SQL pool: workload importance](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-workload-importance)
- [Kubernetes: node-pressure eviction](https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/)
- [Fluent Bit: buffering and storage](https://docs.fluentbit.io/manual/administration/buffering-and-storage)
- [OpenTelemetry Collector: exporterhelper sending queue and retry](https://github.com/open-telemetry/opentelemetry-collector/blob/main/exporter/exporterhelper/README.md)
- [Azure Monitor: queries for the Perf table](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/queries/perf)
- [Azure Database for PostgreSQL: autovacuum tuning](https://learn.microsoft.com/en-us/azure/postgresql/troubleshoot/how-to-autovacuum-tuning)
- [Azure Database for PostgreSQL: optimise with pg_repack](https://learn.microsoft.com/en-us/azure/postgresql/troubleshoot/how-to-perform-fullvacuum-pg-repack)
- [Azure Database for PostgreSQL: server parameters](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-server-parameters)
- [Azure Cosmos DB: service quotas and limits](https://learn.microsoft.com/en-us/azure/cosmos-db/concepts-limits)
- [Azure Cosmos DB: time to live](https://learn.microsoft.com/en-us/azure/cosmos-db/time-to-live)
- [ALTER INDEX (Transact-SQL): resumable and WAIT_AT_LOW_PRIORITY](https://learn.microsoft.com/en-us/sql/t-sql/statements/alter-index-transact-sql)
- [Azure SQL blog: CETAS export for Managed Instance](https://techcommunity.microsoft.com/t5/azure-sql-blog/export-capability-cetas-for-data-virtualization-in-azure-sql/ba-p/3822595)
- [Azure Managed Redis: memory management best practices](https://learn.microsoft.com/en-us/azure/redis/best-practices-memory-management)
- [Azure Managed Redis: scale an instance](https://learn.microsoft.com/en-us/azure/redis/how-to-scale)
- [Redis CLI: bigkeys, memkeys and keystats](https://redis.io/docs/latest/develop/tools/cli/)
- [Prometheus: configuration (scrape limits)](https://prometheus.io/docs/prometheus/latest/configuration/configuration/)
- [Prometheus: recording rules and missed iterations](https://prometheus.io/docs/prometheus/3.5/configuration/recording_rules/)
- [ECB: Instant Payments Regulation](https://www.ecb.europa.eu/paym/retail/instant_payments/html/instant_payments_regulation.en.html)
- [Bird and Bird: Instant Payments Regulation sanctions screening](https://www.twobirds.com/en/insights/2024/global/instant-payments-regulation)
- [Build resilient HTTP apps: standard resilience handler defaults (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience)
- [Azure Key Vault service limits (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/key-vault/general/service-limits)
- [Azure Key Vault throttling guidance (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/key-vault/general/overview-throttling)
- [Azure Key Vault provider for Secrets Store CSI Driver on AKS (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/aks/csi-secrets-store-driver)
- [Azure App Configuration Kubernetes Provider reference (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/azure-app-configuration/reference-kubernetes-provider)
- [.NET feature flag management: Microsoft.Percentage and targeting filters (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/azure-app-configuration/feature-management-dotnet-reference)
- [What is Azure Service Health? Status, Service Health and Resource Health (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/service-health/overview)
- [Failover groups overview and best practices, Azure SQL Database (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db)
- [CREATE INDEX: offline locks, RESUMABLE, WAIT_AT_LOW_PRIORITY (Microsoft Learn)](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-index-transact-sql)
- [Guidelines for online index operations and ELEVATE_ONLINE (Microsoft Learn)](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/guidelines-for-online-index-operations)
- [Accelerated database recovery: always on in Azure SQL Database, instantaneous rollback (Microsoft Learn)](https://learn.microsoft.com/en-us/sql/relational-databases/accelerated-database-recovery-concepts)
- [Supported metrics for Microsoft.Cdn/profiles: Byte Hit Ratio, Origin Request Count (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/supported-metrics/microsoft-cdn-profiles-metrics)
- [ConsoleLoggerOptions.QueueFullMode (default Wait)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.logging.console.consoleloggeroptions.queuefullmode)
- [Enable monitoring for AKS: cost presets, namespace filtering, ContainerLogV2 streams](https://learn.microsoft.com/en-us/azure/azure-monitor/containers/kubernetes-monitoring-enable)
- [ContainerLogV2 schema: LogLevel column, Basic Logs support, annotation-based filtering](https://learn.microsoft.com/en-us/azure/azure-monitor/containers/container-insights-logs-schema)
- [Largest Contentful Paint thresholds and p75 guidance (web.dev)](https://web.dev/articles/lcp)
- [CrUX API: 28-day rolling average, daily updates](https://developer.chrome.com/docs/crux/api)
- [Event Hubs scalability: throughput units, processing units, partitions](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability)
- [Event Hubs auto-inflate (Standard only, no automatic scale-down)](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-auto-inflate)
- [Kafka client configurations for Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/apache-kafka-configurations)
- [Troubleshoot Event Hubs for Kafka: throttle_time_ms and delayed responses](https://learn.microsoft.com/en-us/azure/event-hubs/apache-kafka-troubleshooting-guide)
- [App Store Connect: release a version update in phases](https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases)
- [Google Play Console: staged rollouts, halt and resume](https://support.google.com/googleplay/android-developer/answer/6346149)
- [Redis CLUSTER SLOT-STATS (since 8.2.0)](https://redis.io/docs/latest/commands/cluster-slot-stats/)
- [HttpClient.Timeout default 100 seconds](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.httpclient.timeout)
- [Azure Load Testing service limits](https://learn.microsoft.com/en-us/azure/app-testing/load-testing/resource-limits-quotas-capacity)
- [Types of Azure Monitor alerts](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-types)
