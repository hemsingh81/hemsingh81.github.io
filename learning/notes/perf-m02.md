---
title: Module 2 answers · Application and distributed-systems performance (Q53–Q104)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 2 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering synchronous and asynchronous orchestration and latency budgets, backpressure and load shedding, timeouts, retries, breakers and bulkheads, multi-tier caching and invalidation, serialisation and connection overhead, and cascading failures, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 2 of the performance engineering interview bank. The scenarios cover synchronous and asynchronous orchestration and latency budgets, backpressure and load shedding, timeouts, retries, breakers and bulkheads, multi-tier caching and invalidation, serialisation and connection overhead, and cascading failures, drawn from banking, e-commerce and social networks.

**All 52 answers are here: Q53–Q104.** 30 are pitched at Solution Architect level and 22 at Enterprise Architect level; each answer says which. The previous module is [Module 1 answers](#perf-m01). The next module continues in [Module 3 answers](#perf-m03). The titles are also listed in the [master index](#perf-index/h-module-2-application-and-distributed-systems-performance-q53-q104).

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

## Synchronous versus asynchronous orchestration and latency budgets (Q53–Q61)

### Q53. Seven synchronous hops blow an instant-payment deadline

> **Scenario.** A pan-European instant-payments processor runs seven synchronous hops on every payment: sanctions screening, fraud scoring, limits, ledger posting, the fee engine, customer notification and the scheme gateway. Its internal deadline is 5 seconds. At 1,200 TPS the chain's p99 is 3.8 s, but at month-end, at 3,000 TPS, p99 reaches 6.2 s and 0.8% of payments time out and are rejected. Which hops must stay on the critical path, which move behind the ledger commit, and how do you split the 5-second budget across them?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every instant payment waits for seven checks in a row. On the busiest day of the month the line at each check grows until some payments run out of time, and customers see "instant" fail exactly when it matters most.

**The everyday analogy:** a bank-holiday airport where every passenger must pass seven desks in a row, including one that sells souvenirs and one that posts a postcard home. On the busiest day the souvenir queue makes people miss flights. Move souvenirs and postcards past the gate, and only the desks that decide whether you fly stay in your way. Where the analogy breaks: a queuing passenger costs nothing upstream, but a waiting payment holds a thread, a connection and a ledger reservation at every earlier hop.

#### Architectural answer

**1. Root cause / core challenge**

Seven hops in series means seven queues, and queueing grows faster than load. Month-end is 2.5 times the arrivals. A hop at 35% utilisation at 1,200 TPS sits at about 88% at 3,000 TPS, and queueing delay scales with ρ/(1−ρ): from about 0.5 to about 7, roughly 13 times worse (single-server approximation). One or two hops near that knee move the chain p99 from 3.8 s to 6.2 s.

Little's law: 3,000 TPS × about 3 s mean = about 9,000 payments in flight, each holding a thread, a connection and often a ledger reservation.

Fees and notification never belonged on the path: they don't change whether money moves. Per-payment sanctions screening is also out of date. For instant euro credit transfers, Article 5d of the amended SEPA Regulation (the Instant Payments Regulation) requires PSPs to check, at least daily, whether their own payment service users are subject to EU targeted financial sanctions. That is a customer-level check, not a per-payment one. Keep any transaction screening your policy still needs for other lists, but run it as an in-memory match.

The outer limit is the SCT Inst maximum execution time of 10 seconds end to end; your 5 s deadline leaves the rest to the CSM and the beneficiary bank.

**How to prove it:** trace one span per hop. At month-end, plot each hop's p99 against its utilisation (CPU, pool in use, queue depth); the hop whose curve bends first is the one to fix. Tag each timeout with the hop that was running when the deadline fired.

**2. Production architectural fix**

1. **Classify each hop: does its answer decide whether, or how much, money moves now?**

| Hop | Decides now? | Placement |
|---|---|---|
| Sanctions | Yes, for lists still screened per payment | Critical path, in memory |
| Fraud | Yes | Critical path, hard deadline |
| Limits | Yes | Critical path, local counter |
| Ledger | Yes | Reserve before the gateway, finalise after |
| Scheme gateway | Yes | Critical path |
| Fee engine | No, the tariff is known in advance | After commit |
| Notification | No | After commit |

2. **Move fees and notification behind the commit with a transactional outbox.** The ledger writes the posting and an outbox row in one commit; a relay publishes "payment settled" to the fee posting and notification consumers. If the fee must sit in the same ledger entry, read the tariff from an in-process table refreshed on change: microseconds, not a hop.
3. **Split the 5 s by who controls each segment.** The scheme leg is the only segment you don't control, so it gets the largest slice, and you keep a reserve (illustrative):

| Segment | p99 budget |
|---|---|
| Ingress and validation | 50 ms |
| Sanctions, in memory | 100 ms |
| Fraud | 150 ms |
| Limits | 30 ms |
| Ledger reserve | 100 ms |
| Gateway, CSM and beneficiary bank | 3,000 ms |
| Ledger finalise | 100 ms |
| Reserve for jitter and one retry | 1,470 ms |

   The internal hops add up to 530 ms. The old chain spent most of its 6.2 s queueing inside them.
4. **Propagate one deadline.** Stamp an absolute deadline at ingress. Each hop sets its timeout to the smaller of its slice and the time left, and refuses work it can't finish. If less than the scheme slice remains before the gateway call, reject early and release the reservation, rather than time out inside the scheme.
5. **Give each critical hop its own pool**, sized as peak TPS × p99 latency: fraud needs 3,000 × 0.15 s = 450 concurrent calls, plus headroom.
6. **Prove it** with a load test at 4,500 TPS (1.5 times month-end) against a simulated scheme: internal hops under 530 ms at p99, and no rejects caused by them.

**3. Key trade-offs**

- Fees posted after the commit leave a brief window where the balance excludes them; show them as pending.
- Daily customer screening is only as good as that job's freshness, so give it its own SLO.
- Hard deadlines turn slow successes into fast failures; give fraud a fallback that isn't an automatic decline.
- **Where this stops working:** when the CSM or beneficiary banks are the slow segment at month-end, no internal change helps. The scheme's own timeout and status-inquiry rules then decide the outcome, and the 1,470 ms reserve is all you control.

**Edge cases and exceptions:**

- **Clock skew on the absolute deadline.** Hops on different hosts compare one timestamp, so a node whose clock runs 300 ms fast (illustrative) rejects payments that still had time. Carry the remaining budget in milliseconds alongside the absolute deadline, let each hop subtract its own elapsed time, and alarm on measured skew between nodes.
- **A timeout after the gateway call has gone out.** You no longer know whether the scheme executed the payment. Don't release the reservation as if it failed: park it as "unknown" and resolve it through the scheme's status inquiry before you refund, retry or tell the customer anything.

#### Follow-up question and quick answer

> **Follow-up:** The fraud team says scoring after the ledger commit would save 150 ms. Why not?
>
> **Quick answer:** Once the beneficiary bank credits an instant payment, getting the money back needs a recall that the other side may refuse. A fraud decision has to come before the gateway. Move the expensive feature computation off the path by precomputing it, but keep the decision on it.

> 🔗 **Go deeper:** [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Q175. Cold secondary region breaks the instant-payment deadline](#perf-m04/h-q175-cold-secondary-region-breaks-the-instant-payment-deadline)

### Q54. Eleven synchronous calls inside one checkout

> **Scenario.** A fashion marketplace's order service makes 11 synchronous calls before it shows "order confirmed": tax, inventory, payment, fraud, loyalty points, recommendations, gift wrap, email, analytics, warehouse allocation and a partner affiliate tracker. Checkout p50 is 380 ms and p99 is 2.9 s. During a 20x flash sale, the loyalty service's p99 reaches 4 s and holds checkout threads until checkout itself stalls. Which steps must finish before confirmation, which become events, and what does the shopper see if loyalty points arrive 10 minutes late?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** before a shopper sees "order confirmed", checkout waits for eleven systems, several of which don't decide whether the order is real. When one unimportant one slows during a big sale, it drags every order down on the most valuable day of the year.

**The everyday analogy:** a restaurant on a Friday rush where the waiter won't serve your main until the pastry chef and the person writing thank-you cards have replied. When the pastry chef falls behind, every waiter stands at the pass, nobody takes new orders and the floor stops. Serve the main when it's cooked; let dessert and the card follow. Where the analogy breaks: diners notice if dessert never comes, but a lost loyalty event vanishes silently, so you need reconciliation and backlog alarms, not trust.

#### Architectural answer

**1. Root cause / core challenge**

Checkout availability is the product of 11 dependencies, and its latency comes from the slowest of them. The p50 of 380 ms against a p99 of 2.9 s shows that tail: with 11 calls, the chance that at least one is in its own slowest 1% is 1 − 0.99^11, about 10%. So a tenth of checkouts meet a slow dependency.

The stall is Little's law. Concurrent requests waiting on loyalty = checkout rate × loyalty latency. Take an illustrative normal rate of 150 checkouts a second. At 20 times that, 3,000 a second × 4 s = 12,000 requests parked on loyalty alone. Any fixed pool of threads or connections smaller than that fills, and then tax, payment and inventory calls queue behind loyalty calls. One side-effect service took the revenue path down because nothing separated them.

**How to prove it:** compare checkout's in-flight count (or thread-pool queue length) with loyalty's p99 over the sale. They rise together. A trace breakdown will show checkouts that never called loyalty still waiting, because they couldn't get a thread.

**2. Production architectural fix**

1. **Sort the 11 calls by the decision the shopper is waiting for: "is this order real and paid?"**

| Must finish before "confirmed" | Becomes an event after commit |
|---|---|
| Tax (quote computed at basket, re-checked only if the address changed) | Loyalty points earned |
| Fraud | Recommendations |
| Inventory reservation | Gift wrap instruction |
| Payment authorisation | Email |
| | Analytics |
| | Warehouse allocation |
| | Affiliate tracker |

   Gift wrap is a choice the shopper already made. The order records it, and the wrap service learns about it from the event. Warehouse allocation needs only a network-level stock reservation at checkout; picking a site can follow.
2. **Commit once, publish once.** Write the order and an `OrderPlaced` outbox row in one transaction. The relay publishes to a topic with one subscription per consumer, so a slow loyalty consumer only builds its own backlog. Every consumer is idempotent on order ID. The affiliate tracker matters for money owed to partners, so it gets at-least-once delivery and a daily reconciliation against orders.
3. **Shorten the remaining four.** Run tax and fraud in parallel, then reserve, then authorise. Give each a bulkhead (its own concurrency limit), a timeout from its measured p99 and a fallback. If fraud times out, fall back to a rules score, not a decline.
4. **What the shopper sees when points are late.** The confirmation page shows "You'll earn 240 points" (illustrative), computed locally from the cached earn rules and the basket. The account page shows the points as pending until the loyalty service credits them. If the credit is still missing after an hour, a reconciliation job replays the order event. The shopper sees a promise kept, not a missing balance.
5. **Guardrail.** Alert on outbox lag p99 and on each subscription's backlog age. Run a load test that slows loyalty to 4 s and asserts that checkout p99 doesn't move.

**3. Key trade-offs**

- Ten minutes of pending points generates some support contacts. Clear "pending" labelling usually costs less than a stalled sale.
- Seven consumers and an outbox add moving parts: consumer lag, dead-letter handling and replay now need owners.
- Parallel tax and fraud calls lose a little information. Fraud can't see the final tax amount, which rarely matters.
- **Where this stops working:** when the shopper pays with points, loyalty is a payment tender, not a side effect. Redemption must stay synchronous with its own bulkhead and timeout. If loyalty is down, hide "pay with points" instead of blocking checkout.

**Edge cases and exceptions:**

- **Payment authorised, order commit fails.** The shopper's funds are held with no order behind them. Write the order as pending before authorising, and run a sweeper that voids any authorisation with no committed order after a few minutes.
- **Cancel arrives before the credit.** A shopper cancels within seconds, and the loyalty consumer, still behind, processes `OrderCancelled` before `OrderPlaced`. Carry an order version on every event; consumers apply only newer versions, so a credit for an already-cancelled order is never applied.

#### Follow-up question and quick answer

> **Follow-up:** Marketing says recommendations on the confirmation page lift basket size. Do they stay synchronous?
>
> **Quick answer:** Render the confirmation without them, then fetch recommendations from the browser after the page loads, with a 150 ms server budget and an empty-list fallback. The lift survives, and the order commit never waits on a ranking model.

> 🔗 **Go deeper:** [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q184. Per-service p99 targets miss checkout budget](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget)

### Q55. Nine-second photo post made asynchronous

> **Scenario.** A photo-sharing app runs upload, transcoding into five renditions, automated moderation and follower fan-out synchronously, so the poster waits 9 s at p95 before their post appears. Product wants the post visible to its author in under 1 s. Going asynchronous means followers see it later, and a post may be shown before moderation finishes. How do you design the asynchronous pipeline and the author's read-your-own-write view, and which metrics prove perceived latency fell without widening the window in which harmful content is visible?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** after tapping "Post", people wait nine seconds while the app does work only their followers need. Waiting puts people off posting, and the business loses the content that brings everyone else back.

**The everyday analogy:** a post office at Diwali. The clerk stamps your parcel, hands you a receipt and you leave in seconds; sorting, the prohibited-items check and delivery happen later, and the check happens before the van leaves, not after the parcel lands. Where the analogy breaks: a receipt is never withdrawn, but the author's optimistic copy can still flip to "couldn't post" if moderation blocks it.

#### Architectural answer

**1. Root cause / core challenge**

The 9 s is the sum of work only followers need. The author needs one thing: to see their post. Transcoding five renditions, moderation and fan-out to every follower are all about the audience, and fan-out cost grows with follower count.

The trade-off in the scenario is false. "Async means a post may be shown before moderation" only holds if fan-out runs before the verdict. Make moderation the gate on fan-out, and followers never see an unmoderated post. The author sees their own upload, which they already have. So the harmful-content window for other users doesn't widen. It can even shrink, because a dedicated moderation stage is easier to keep fast than a 9 s synchronous chain under load.

**How to prove the current split:** trace the 9 s into spans. Expect transcoding and fan-out to dominate, with moderation in the middle.

**Worked example:** an illustrative split of the 9 s p95: upload 2.0 s, five renditions in sequence 4.0 s, moderation 1.5 s, fan-out 1.5 s. Upload while the caption is typed and push the rest behind the response, and the author waits only for the post-row write, about 0.3 s: roughly 30 times faster.

**2. Production architectural fix**

1. **Upload before "Post".** When the user picks a photo, the client asks for a short-lived, write-only upload URL (a user-delegation SAS on Blob Storage, the valet-key pattern) and starts uploading while the user writes the caption. Tapping "Post" then only sends metadata.
2. **Create the post in under 1 s.** The API writes the post row with `state = processing` and `visibility = author-only`, plus an outbox event, and returns the post ID. Target p95 under 300 ms server-side.
3. **Read-your-own-write for the author.**
   - The client inserts the local image into the profile and feed at once (optimistic UI), keyed by post ID.
   - Server reads of the author's own profile merge "my recent posts" from the primary store, not a lagging replica or feed cache, for a few minutes after a write. The author's session carries a write timestamp so any server can apply the rule.
4. **The pipeline, in order:**

```mermaid
flowchart LR
  A["Client uploads via SAS"] --> B["Storage Account"]
  B --> C["Post created, author-only"]
  C --> D["Service Bus"]
  D --> E["Fast rendition, 1080 px"]
  E --> F["Automated moderation"]
  E --> G["Other four renditions"]
  F --> H{"Verdict"}
  H -->|"allow"| I["Fan-out to followers"]
  H -->|"review"| J["Hold, human queue"]
  H -->|"block"| K["Remove, tell author"]
```

   Moderation runs on the first, small rendition, so it doesn't wait for all five. The remaining renditions run in parallel. Fan-out starts on "allow" and serves the renditions as they land. Accounts with very large followings use fan-out on read, so a celebrity post doesn't queue a hundred million writes.
5. **Budgets (illustrative):** fast rendition p95 1.5 s, moderation verdict p95 2 s, follower-visible p95 under 10 s for ordinary accounts.
6. **Metrics that prove both halves:**

| Question | Metric |
|---|---|
| Did the author's wait fall? | Client-measured tap-to-visible p50 and p95 (target under 1 s) |
| Do followers wait too long? | Post-created to first follower impression, p95 |
| Did the harmful window widen? | Non-author impressions before a verdict (must be 0) |
| Is moderation keeping up? | Verdict latency p95 and p99, queue age |
| Did safety outcomes change? | Impressions of later-removed posts per 1,000 removals |

   Run it as a holdback experiment, with 5% of users on the old path, so you compare both safety and latency.

**3. Key trade-offs**

- Followers see posts a few seconds later than the author does. For a photo feed that is invisible. For breaking news it isn't.
- Optimistic UI must handle failure. If transcoding or moderation rejects the post, the author's copy needs a clear "couldn't post" state.
- A queued pipeline needs backlog alarms. A moderation outage now delays posts instead of failing them.
- **Where this stops working:** when moderation needs humans for a large share of posts, gating fan-out makes follower latency minutes or hours. You then need risk tiers: publish trusted accounts on the fast classifier, and hold only high-risk posts.

**Edge cases and exceptions:**

- **Edits after "allow".** The author swaps the photo or rewrites the caption once the post is live. Treat each version as new content that re-enters moderation; followers keep seeing the last allowed version until the new one passes.
- **Delete before the verdict.** The author deletes while transcoding is still running, and a late fan-out worker publishes it anyway. Write a tombstone, and have every stage check the post's state before it acts, so a deleted post can't be resurrected by a queued job.

#### Follow-up question and quick answer

> **Follow-up:** A follower opens the author's profile directly before the verdict. What do they see?
>
> **Quick answer:** Nothing new. Profile reads for anyone but the author filter on the verdict, just like fan-out does. The gate is a property of the post, checked on every read path, not only in the fan-out worker.

> 🔗 **Go deeper:** [Pattern: Claim Check](#dp-claim-check-async/h-pattern-claim-check) · [Deep dive 1 · Fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Q20. Read-your-writes consistency](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency)

### Q56. Event-driven by default slows balance enquiries

> **Scenario.** A retail bank's modernisation programme of 140 teams adopted a board mandate of "event-driven by default". Two years on, a mobile balance enquiry crosses four queues and three projections. Its p99 is 2.4 s, against 180 ms on the mainframe transaction it replaced, and customers see stale balances for up to 40 s after a transfer, so call-centre volume has risen 15%. How do you rewrite the enterprise standard so it says when synchronous request-response is the right choice, and what latency evidence must each team produce?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a rule meant to make the bank's systems independent made the simplest question, "how much have I got?", slow and sometimes wrong. Customers who just moved money see the old balance and phone the bank.

**The everyday analogy:** a cricket ground where the scorer's book is always right, but the big scoreboard is updated by runners passing chits through four hands and three chalkboards. Spectators who just saw a six watch the old score for half a minute, and some ring the ground to ask why. Where the analogy breaks: 30,000 spectators can't all read the scorer's book, which is why projections exist; the standard keeps them for heavy cross-domain reads and bans them only where freshness is the point.

#### Architectural answer

**1. Root cause / core challenge**

The mandate answered the wrong question. Events are the right way to tell other domains that something happened. They are the wrong way to answer a customer's question about their own money. Each queue adds broker time, consumer batching and polling. Each projection adds a write and a read. Seven asynchronous steps give 2.4 s at p99 when quiet. Under load the slowest projection's lag becomes the staleness, here 40 s.

The cost has already left IT. A 15% rise in call-centre volume is an operating cost with a unit price, and it is the business case for changing the standard.

**How to prove it:**

- Stamp each event with its origin time and publish "age at projection" as a histogram per read model.
- Make test transfers from a synthetic account every minute. Measure the time until the balance API reflects them.
- Tag call-centre contacts by reason, so "balance not updated" calls can be counted.

**Worked example:** a rough, illustrative split of the 2.4 s: four queues at about 300 ms each (broker hand-off, prefetch, polling) is 1.2 s, and three projections at about 400 ms each is another 1.2 s, against one 180 ms read on the mainframe. If the call centre took 200,000 contacts a month before (illustrative), 15% is 30,000 extra a month; times the cost per contact, that is the budget line for the fix.

**2. Production architectural fix**

1. **Rewrite the standard as a decision rule, not a default.**

| The caller needs | Use |
|---|---|
| An answer from the system of record, especially after its own action | Synchronous request-response to the owning service |
| An immediate yes or no to a command | Synchronous, with a deadline |
| To tell other domains a fact | Events |
| Long-running or fan-out work | Events, or a workflow |
| A query across domains at volume | A projection, only if its staleness budget is met at peak |

   The rule is "events between domains, request-response for queries inside the owning domain", and a projection is allowed on a user-facing path only with a published staleness budget.
2. **Fix the balance enquiry first.** Serve it from the ledger domain's own query API, backed by its database or a replica with read-your-writes (pass the commit sequence from the transfer, and wait until the replica reaches it). Keep the projections for statements and analytics. Target p99 is 250 ms, close to the mainframe's 180 ms.
3. **Evidence each team must produce at design review and every major release:**
   - A **journey latency budget**: p99 per hop that adds up to the journey target, measured in a peak load test (1.5 times the forecast peak).
   - A **staleness budget** for every read model on a user path, with measured p99 event age at peak.
   - The **hop count** from user to system of record, with any asynchronous hop justified.
   - A **production SLI** for both: p99 latency and p99 data age, on the team's dashboard.
4. **Automate the check.** An architecture fitness test in CI reads service dependency metadata. It flags any user-facing query that crosses an asynchronous hop without a declared staleness budget.
5. **Governance.**
   - The design authority owns the standard. Domain architects approve exceptions as ADRs with an expiry date.
   - The ledger and payments journeys go first, because they drive the call-centre cost. Then the top 20 customer journeys, then the CI check for everyone.
   - The fix is funded from the call-centre saving: reason-tagged contacts × cost per contact.
6. **Measure success** by "stale balance" contacts returning to their pre-programme baseline, balance p99 at or below 250 ms, and every user-path read model inside its staleness budget at month-end peak.

**3. Key trade-offs**

- Synchronous reads couple availability: the balance screen now depends on the ledger domain being up. Keep that path short, one hop to the owner with a cached last-known balance as fallback, clearly labelled.
- Owners must size for read load they used to push to projections.
- Teams will see the rule as a reversal. Frame it as the board's goal (decoupling) with a latency guardrail, not a retreat.
- **Where this stops working:** when the owning store can't carry the read volume, for example on salary day. Then a projection or cache with push invalidation and a read-your-writes token is right again, so the standard must allow it with evidence.

**Edge cases and exceptions:**

- **The payee didn't act.** Read-your-writes tokens cover the customer who made the transfer. The recipient at the same bank has no token, so their balance may lag. Serve both from the owner's query API, and treat the token as protection for the actor only.
- **"Available balance" spans domains.** Card holds live in another domain, so teams rebuild a cross-domain projection under a new name. The standard must name one owner for available balance, which takes holds in as commands or events and answers the query itself.

#### Follow-up question and quick answer

> **Follow-up:** A team says its projection meets a 2-second staleness budget on average. Is that enough?
>
> **Quick answer:** No. The budget is a p99 at peak, measured from the event's origin time, not an average on a quiet day. Ask for the age histogram from the last month-end and a synthetic-transfer probe. Averages hide exactly the 40-second cases customers phone about.

> 🔗 **Go deeper:** [CQRS, explained simply](#services-data/h-cqrs-explained-simply) · [Q15. Enterprise staleness budget for 60 teams](#perf-m01/h-q15-enterprise-staleness-budget-for-60-teams) · [Q154. Offloading balance enquiries from the mainframe](#perf-m03/h-q154-offloading-balance-enquiries-from-the-mainframe)

### Q57. Workflow engine caps order throughput at 25,000 a minute

> **Scenario.** A grocery delivery marketplace runs order fulfilment through one central workflow engine of 18 steps, with each order writing about 14 state transitions to the engine's store. Peak demand is forecast at 40,000 orders a minute, but the store throttles at 25,000 and the backlog grows by 15,000 orders every minute of peak. Moving to choreography would remove the bottleneck but lose end-to-end visibility. Do you shard the orchestrator, move the hot steps to choreography or build a hybrid, and how do you prove the new ceiling?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the system steering each grocery order through 18 stages writes so many notes per order that its storage tops out at 25,000 orders a minute. Demand will be 40,000, so 15,000 orders pile up for every minute of peak and delivery slots are missed.

**The everyday analogy:** a hospital ward where nurses queue at one desk to write every small action in a single register: temperature taken, pillow plumped, medicine given. Register only what must never be repeated (medicine given), keep routine observations on the bedside chart, and open a second desk for half the beds. Where the analogy breaks: a nurse can skip the desk in an emergency and write it up later; a workflow engine can't improvise, so every unregistered step must be designed to be safe to repeat after a crash.

#### Architectural answer

**1. Root cause / core challenge**

The ceiling is write volume, not orders. 40,000 orders a minute × 14 transitions = 560,000 writes a minute, about 9,300 a second. The store's limit of 25,000 orders a minute × 14 = 350,000 writes a minute, about 5,800 a second. You need about 1.6 times the write capacity, and about 2.1 times to keep 25% headroom.

Three things to check before choosing:

- **Write amplification.** A "transition" in most engines is several store operations: a history append, a queue message, sometimes a timer. Measure operations per order, not transitions.
- **Hot keys.** If the store partitions by something like dark-store ID, throttling may come from one busy partition, and sharding by order alone won't help.
- **Unnecessary checkpoints.** Many of the 14 transitions record steps that have no external side effect and could be replayed safely.

A one-hour peak at today's design leaves a backlog of 15,000 × 60 = 900,000 orders, which is a business outage for grocery slots.

**How to prove it:** count store operations per order type from the engine's metrics, and break throttle events down by partition key.

**2. Production architectural fix**

Build a hybrid, and reduce writes before you shard.

1. **Cut checkpoints.** Persist state only where the workflow crosses a side effect it must not repeat: payment capture, picking assignment, courier dispatch, refund. Group deterministic steps (price check, substitution rules, slot validation) into one activity with one checkpoint. Going from 14 transitions to 6 (illustrative) gives 40,000 × 6 = 240,000 writes a minute, which fits under the 350,000 ceiling at about 69% utilisation.
2. **Choreograph the cold tail, not the spine.** Status pings, customer notifications, ETA updates, loyalty and analytics don't decide the order's fate. The orchestrator emits one event per spine step, and those consumers subscribe. That moves volume out of the store without losing control of money or stock.
3. **Shard what remains.** Run N engine instances, each with its own store, and route by hash of order ID. With 6 transitions, N = 2 gives about 35% utilisation per shard at peak and a smaller blast radius. Keep N a power of two, so you can split again. Workflows that must coordinate across orders, such as picking waves per dark store, stay on a separate, low-volume orchestrator keyed by store.
4. **Keep visibility on purpose.** Choreography loses visibility only when nobody records it. Every step, orchestrated or not, emits an event with the order ID and step name to an order-timeline store, and traces carry the same correlation ID. Operations get one timeline per order, assembled from events, not from the engine's internal history.
5. **Prove the new ceiling.**
   - Step load test: ramp to 60,000 orders a minute (1.5 times the forecast) with the production step mix, timers and failure rate, and hold each step for 15 minutes.
   - Pass criteria: zero store throttles, a backlog slope of zero, and end-to-end order-to-dispatch p99 within its objective.
   - Keep pushing until throttles appear, and record that knee as the documented ceiling.
   - Catch-up test: inject a 15-minute backlog and measure drain time at peak.
6. **Guardrail.** Alert on writes per order rising above budget. A new step that adds checkpoints shows up in CI as a cost, not at the next peak.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Shard only | No code change to workflows | 2.1 times the stores, same write waste |
| Choreograph hot steps | Removes store load | Logic spread across teams; needs a timeline store |
| Fewer checkpoints | Cheapest capacity | More replay on crash; activities must be idempotent |
| Hybrid of all three | About 2.5 times headroom with small changes | More design work up front |

**Where this stops working:** when most remaining writes come from per-order timers (slot reminders, substitution deadlines), checkpoint cuts barely help. Move timers to a dedicated scheduler, or shard more aggressively.

**Edge cases and exceptions:**

- **In-flight orders on the old version.** Orders started with 14 checkpoints must finish on that workflow version, or replay breaks. Run both versions side by side, route only new orders to the slim one, and schedule the cut-over between peaks, because a grocery order can live for hours.
- **Re-sharding later.** Changing N moves the hash of existing order IDs, so a status query for an old order lands on the wrong shard. Version the routing rule and record each order's shard at creation.

#### Follow-up question and quick answer

> **Follow-up:** Why not just buy the next tier of the engine's store?
>
> **Quick answer:** It buys one step, at a recurring cost, and it doesn't help if the throttle is a hot partition. Measure operations per order and per-partition throttles first. If the waste is in checkpoints, removing them is cheaper and keeps working at the next peak.

> 🔗 **Go deeper:** [Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration) · [Q208. Central orchestrator turned distributed monolith](#sa-m05/h-q208-central-orchestrator-turned-distributed-monolith)

### Q58. Fraud model overruns a 40 ms authorisation slice

> **Scenario.** A card issuer's processor gives real-time fraud scoring 40 ms of its 150 ms authorisation budget. The feature-store lookup and gradient-boosted model together take 22 ms at p50 but 65 ms at p99 during Friday-evening peaks of 18,000 authorisations a second, so 1.5% of transactions fall back to a crude rules score. Do you precompute features, score asynchronously and reverse after authorisation, or change the model, and how do you weigh fraud losses against false declines when choosing what happens at the deadline?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when you tap your card, the bank has a split second to judge fraud. On busy Friday evenings the clever check is too slow for 1.5% of payments, which then get a crude backup rule: more fraud through, or more honest customers declined.

**The everyday analogy:** a holiday-weekend toll plaza. The fast lane works because the car's details come from a tag read in advance, not questions at the window; when the reader is slow, the barrier opens on a crude rule. Precomputed features are the tag; the reduced-feature model is a reader that works on half a signal. Where the analogy breaks: a toll operator can trace a number plate later, but an approved card payment ships goods you can't recall; you can only stop the next one.

#### Architectural answer

**1. Root cause / core challenge**

A p50 of 22 ms against a p99 of 65 ms is a tail problem, not a speed problem: p99 is three times p50. The usual causes at peak:

- The feature lookup makes several reads (card velocity, merchant risk, device history) to a remote store. The scoring step waits for the slowest read, so each read's tail compounds.
- Aggregates such as "spend in the last hour" are computed at request time.
- CPU contention and garbage-collection pauses in the scoring pods at 18,000 a second.

The 1.5% matters: 18,000 × 0.015 = 270 transactions a second, about 970,000 an hour, decided by the weakest model you own.

Asynchronous scoring with reversal doesn't fit card authorisation. Once you approve, the merchant can capture and ship. A later score can block the card for the **next** transaction, but it can't undo this one.

**How to prove it:** trace the fraud span into "feature fetch" and "model inference". Then plot each against CPU throttling and GC pause time on Friday evening. In most cases the fetch dominates the tail.

**2. Production architectural fix**

1. **Precompute features.** A stream processor consumes every authorisation and updates per-card and per-merchant aggregates (counts and sums over sliding windows) into one record per key, in an in-memory store close to the scorer. The hot path then does one or two point reads, about 1 to 3 ms at p99 (measure yours), instead of computing aggregates on demand.
2. **Score in-process.** Load the model into the authorisation service, or a sidecar on the same node, instead of calling a remote endpoint. Compile the trees to native code or a fast runtime, and cap tree count and depth by measuring p99 at peak against model quality.
3. **Give the scorer its own capacity.** Concurrency = 18,000 × 0.022 s ≈ 400 scorings in flight at p50 latency. Size cores for that plus headroom, with CPU requests equal to limits so the pods aren't throttled at peak.
4. **Make the deadline smart.** Set an internal deadline of 35 ms so the answer still reaches the switch inside 40 ms.
   - Hedge a feature read that hasn't returned by its p95.
   - If some features are missing at the deadline, score with a **reduced-feature model** trained for that case, not the crude rules.
5. **Choose the deadline action by expected cost, per segment.** For a transaction with fraud probability *p*:
   - Approving costs *p* × average fraud loss.
   - Declining costs (1 − *p*) × the cost of a false decline: lost interchange, abandoned purchase and churn risk.
   - Approve when *p* is below cost of a false decline ÷ (fraud loss + cost of a false decline).

   Illustrative: if a fraud loss costs 40 times a false decline, approve when *p* is below 1/41, about 2.4%. Compute *p* from the reduced model and set the threshold per segment. Card-present low-value and card-not-present high-value cases end up with very different answers.
6. **Keep an asynchronous second stage.** A slower, richer model scores every approved transaction within seconds. It can block the card, trigger step-up on the next transaction or alert the customer. That limits the loss to one transaction.
7. **Prove it.** Replay a recorded Friday peak at 1.5 times the rate through the new path, run it in shadow beside the old model, and track fallback rate, fraud basis points and false-decline rate by segment.

**3. Key trade-offs**

| Option | Latency effect | Risk |
|---|---|---|
| Precomputed features | Removes most of the tail | Streaming pipeline to run; features lag events by seconds |
| Smaller, compiled model | Lower and steadier p99 | Possible small loss of detection |
| Async score and reverse | Cuts path latency to near zero | Approves this fraud anyway; wrong as the main control |
| Reduced-feature deadline model | Better fallback decisions | A second model to train and monitor |

**Where this stops working:** if the scheme or network cuts the authorisation budget, or a new model genuinely needs more than about 30 ms of compute, the reduced-feature path becomes the normal path. You then need a two-stage design with a fast screen and a slow review.

**Edge cases and exceptions:**

- **A brand-new card.** Its first transaction has no velocity history, so precomputed features are empty and defaults can look like low risk. Make "no history" an explicit feature or segment with its own, stricter threshold.
- **Ten fast transactions on one card.** Two of them may score in parallel on different pods before either updates the counter. Make the synchronous velocity counter an atomic increment that returns the new value, and score with that value, not a read taken before.

#### Follow-up question and quick answer

> **Follow-up:** Precomputed velocity features lag by two seconds. A fraudster fires ten transactions in one second. What happens?
>
> **Quick answer:** Keep a tiny synchronous counter for the hottest signal, transactions per card in the last few seconds, as an atomic increment on the same store. That costs one write per authorisation. Everything slower-moving stays precomputed.

> 🔗 **Go deeper:** [Q37. Fraud features spread across three stores](#perf-m01/h-q37-fraud-features-spread-across-three-stores) · [Pattern: Hedging](#dp-resilience/h-pattern-hedging)

### Q59. Two million internal calls a second to one profile service

> **Scenario.** A social network's user-profile service now serves 2.1 million requests a second, 70% of them internal calls from 60 product teams that each fetch profiles synchronously while building their own responses. Its p99 of 85 ms sets the floor for 23 user journeys, and its cluster costs more than the feed it serves. Do you push profile data by events into consumer-owned read models, build a shared cache platform, or keep synchronous calls behind quotas, and how do you govern and fund the choice?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** one service that knows people's names and photos is asked over two million times a second, mostly by the company's own teams repeating the same question. Every product waits on it, and it costs more to run than the feed users come for.

**The everyday analogy:** an office where 60 departments phone reception every time they need a colleague's extension, instead of keeping the directory on their desks. Print the directory, send correction slips when someone moves, and phone only to ask "is this person still allowed in the building?". Where the analogy breaks: a printed directory can be months stale, while push invalidation gets staleness to seconds, but only if every copy receives the change, which is the erasure problem in disguise.

#### Architectural answer

**1. Root cause / core challenge**

70% of 2.1 million is 1.47 million internal requests a second, and almost all of them ask for the same few, slow-changing fields again and again. Profile data is read-mostly: a display name or avatar changes rarely, but is read on every feed item, comment and notification. Each team fetching it synchronously turns one shared fact into a hot path for 60 teams.

That has three costs:

- **Latency floor.** Any journey that waits for a profile call can't be faster than its p99 of 85 ms. With several calls per request, the slowest one sets the time.
- **Cost.** The profile cluster is sized for internal fan-out, not for users, which is why it costs more than the feed.
- **No owner of the trade-off.** Calls are free to the caller, so nobody has a reason to cache.

**How to prove it:** from traces, rank callers by call volume and fields read. Usually a handful of teams make most calls, and most calls need only a "profile card": name, handle, avatar URL and verified badge. Also measure how often those fields change per user per day.

**2. Production architectural fix**

Don't choose one option for all data. Choose by field class.

| Field class | Examples | Freshness need | Delivery |
|---|---|---|---|
| Profile card | Name, handle, avatar URL, badge | Seconds to minutes | Shared cache platform with near-cache and push invalidation |
| Query-shaped data | Interests for ranking, locale for search | Minutes | Consumer-owned read model by event, approved case by case |
| Safety and privacy | Blocks, visibility, account status | Immediate | Synchronous to the owner, behind quotas |

1. **Ship a profile client library owned by the profile team.** It has an in-process near-cache (seconds of TTL), a shared distributed cache behind it, and invalidation from `ProfileChanged` events. With a 95% near-cache hit ratio (illustrative), 1.47 million internal requests become about 74,000 that leave the pod, and most of those hit the distributed cache rather than the service.
2. **Allow read models only with a reason.** A team that needs to query or join profile data at volume can keep its own copy, if it registers it with the data catalogue, meets the erasure SLA (deletion must reach every copy) and declares a staleness budget.
3. **Keep safety fields synchronous.** A stale block list is a safety incident, not a latency win. These calls stay on the owner, behind per-team quotas at the gateway or mesh.
4. **Fund it so the incentives point the right way.**
   - The platform budget funds the library and the shared cache centrally, so adopting it is free.
   - Synchronous calls above a per-team quota are charged back at the measured cost per million calls, so teams pay for calls they could have cached.
   - Publish a monthly showback: calls, cost and p99 contribution per team.
5. **Govern.** The architecture council owns the field classification and the rule. The profile team owns the event contract, the library and its SLOs. Data protection signs off any new read model.
6. **Roll out in phases.** Phase 1 is the top 10 callers, which carry most calls (confirm from traces), using the library. Phase 2 makes it the default in service templates. Phase 3 turns on quotas and chargeback for direct calls.
7. **Measure success** by internal requests leaving pods (target under 10% of today), p99 of the 23 journeys, profile cluster cost per daily active user, and erasure propagation time across every copy.

**3. Key trade-offs**

- A near-cache serves stale cards for up to its TTL plus event delay. That is fine for names and avatars, and the reason safety fields are excluded.
- A shared cache is a shared failure domain. The library must fall back to the near-cache's last value, then to a degraded card, never to a storm of origin calls.
- Read-model copies multiply privacy work. Every copy adds an erasure path and an audit item.
- **Where this stops working:** when profile fields change often (live status or presence), invalidation traffic approaches read traffic. Treat that data as a separate streaming service, not as part of the profile.

**Edge cases and exceptions:**

- **A celebrity changes their avatar.** One event invalidates an entry held in thousands of near-caches, and they all refetch at once. Put the new card in the event itself, and have the library coalesce concurrent misses for the same key into one origin call.
- **Library version drift.** Sixty teams pin different versions, so an invalidation bug fix takes months to reach everyone. The profile team publishes a minimum supported version and rejects or flags origin calls from older versions, identified by a request header.

#### Follow-up question and quick answer

> **Follow-up:** A user changes their display name to remove an offensive one. How long is the old name visible?
>
> **Quick answer:** For the profile card, the event delay plus the near-cache TTL, a few seconds by design. If trust and safety need it immediate, the change event carries a "purge" flag, and the library drops the entry on receipt instead of waiting for the TTL.

> 🔗 **Go deeper:** [Distributed caching](#sd-caching) · [Q87. Ninety Redis clusters and a 61 percent median hit ratio](#perf-m02/h-q87-ninety-redis-clusters-and-a-61-percent-median-hit-ratio)

### Q60. Checkout waits on an on-premises ERP six times

> **Scenario.** A global home-improvement retailer's cloud checkout calls its on-premises ERP for price and stock six times, in sequence, over ExpressRoute. Each call adds a 28 ms round trip, and on Black Friday the ERP's own p99 reaches 400 ms, so checkout p99 passes 2.5 s. The ERP is licensed per core and cannot be scaled before the peak. Do you parallelise the calls, batch them, or replicate price and stock into the cloud with bounded staleness, and how do you compare the extra licence cost with the cost of a change-data pipeline?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** for every checkout, the cloud shop asks an old in-house system six questions, one after another. On the busiest day that system slows, checkout slows six times over, and its licensing means you can't buy more of it in time.

**The everyday analogy:** a hardware shop where the assistant walks to the storeroom once per item on your list, and on sale day the storeman is mobbed. One trip with the whole list is batching; a whiteboard at the counter, updated whenever stock moves, is replication. Where the analogy breaks: two counters reading the same whiteboard can both sell the last tin of paint, which is why hot SKUs need a safety buffer and an authoritative reservation.

#### Architectural answer

**1. Root cause / core challenge**

Six sequential calls multiply both the distance and the ERP's tail. The network alone costs 6 × 28 = 168 ms. When all six land in the ERP's slow tail, 6 × (28 + 400) is about 2.6 s, which is the checkout p99 you see.

Each option attacks a different part:

- **Parallelising** removes the sum but not the tail. The path waits for the slowest of six, and the chance that at least one call is in the ERP's slowest 1% is 1 − 0.99^6, about 6%. So the path p99 sits above the ERP's p99, roughly 430 to 500 ms. The ERP also sees six concurrent requests per checkout at its busiest moment.
- **Batching** turns six round trips into one and six ERP requests into one larger query. It is better on both counts, but it still ties checkout to the ERP's Black Friday p99.
- **Replicating** takes the ERP off the read path entirely.

The ERP is a fixed-capacity, per-core-licensed bottleneck you can't scale in time. So any design that leaves checkout reads on it leaves Black Friday at its mercy.

**How to prove it:** trace the six spans. Split each into ExpressRoute round trip and ERP server time, and record ERP CPU through the Black Friday peak.

**2. Production architectural fix**

1. **Now, before the peak: batch.** One call per checkout carrying all lines. That gives 28 ms plus one ERP response, and cuts ERP request rate by six times, which also lowers its p99.
2. **Durable fix: replicate, with staleness set per data type.**
   - **Price** changes are planned. Publish effective-dated price lists to a cloud store ahead of time, so a 10:00 price change is already in the cloud at 09:00. Staleness for planned changes is zero; ad hoc changes flow by change data capture within seconds.
   - **Stock** changes constantly. Use log-based change data capture from the ERP database into a stream, then a cloud stock store. Commit to a staleness bound, such as 5 s at p99 (illustrative), and alert when lag breaks it.
   - **Correctness at the boundary.** Checkout reads cloud stock. The order commit makes one authoritative reservation, done asynchronously by default. It becomes synchronous only when cloud stock for a line is below a safety buffer, so the last few units can't oversell.
3. **Size the oversell risk.** Risk per SKU ≈ sales rate × staleness. A SKU selling 20 a second with 5 s of lag can oversell up to 100 units at the moment it runs out, so the safety buffer for hot SKUs is about that size. Slow sellers need almost none.
4. **Compare licence and pipeline as a cost per checkout.**

| Cost line | More ERP cores | Change-data pipeline |
|---|---|---|
| Up-front | Hardware, licence for the full term even if needed only for peak | Build effort, capture tooling, cloud stores |
| Running | Licence and support per core per year | Stream, store, operations on-call |
| Latency gained | ERP p99 falls; distance and sequence remain | Checkout reads at cloud latency; ERP off the read path |
| Risk | ERP still a single peak bottleneck | Staleness and oversell, bounded by buffers |

   Convert both to cost per checkout across the year and cost per p99 millisecond saved. Licence cost is paid all year for a few peak days. The pipeline also serves search, stores and apps, so share its cost across those consumers.
5. **Governance.** The enterprise architecture board and the finance partner decide, using this cost model and the measured staleness. The ERP owner agrees the capture load ceiling, because log-based capture still uses some ERP database resources. Measure success by checkout p99, ERP CPU at peak, oversell incidents and pipeline lag p99.

**3. Key trade-offs**

- Replication adds a second copy of the truth, which needs reconciliation and lag alarms.
- Safety buffers hide some sellable stock on hot items.
- Batching is quick but leaves the ERP's peak behaviour on the checkout path.
- **Where this stops working:** when stock is genuinely scarce and contested (one-off drops), a staleness bound isn't enough. The reservation must be authoritative and fast, so move it into a cloud reservation service that becomes the stock owner for those items.

**Edge cases and exceptions:**

- **Price changes at midnight in many time zones.** A basket priced at 23:59 and paid at 00:01 crosses an effective-dated boundary. Record the price version on the basket, honour it for a short quote validity, and store each price list with its store's time zone.
- **ExpressRoute outage.** Checkout keeps reading cloud stock, but reservations can't reach the ERP. Queue the reservations, cap sales of each SKU at its safety buffer while the link is down, and pause hot SKUs once the buffer is used.

#### Follow-up question and quick answer

> **Follow-up:** The ERP vendor says change data capture voids support. What now?
>
> **Quick answer:** Use the vendor's supported outbound interface (business events or an integration module) instead of reading the database log, even if its lag is higher. Size staleness and safety buffers to that lag. Get the supported option in writing before the design is final.

> 🔗 **Go deeper:** [Change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure) · [Q152. ERP caps flash-sale reservations at 300 TPS](#perf-m03/h-q152-erp-caps-flash-sale-reservations-at-300-tps)

### Q61. Overnight post-trade batch meets a T+1 cutoff

> **Scenario.** A European securities firm matches and affirms 4 million trades in a 5.5-hour overnight batch that spans nine post-trade systems from three vendors. Ahead of the move to T+1 settlement, affirmation must finish on trade date, and the market close produces peaks of 900 trades a second. Do you shorten the batch, run micro-batches or move to event streaming, which stages need their own latency objectives, and how do you sequence the change across vendors without missing a settlement cycle?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the firm confirms each day's trades in one long overnight run. From 2027 settlement comes a day sooner, so confirmations must finish on the trading day itself; an overnight job starts too late, and missed confirmations become failed settlements and penalties.

**The everyday analogy:** a newspaper that writes all day but starts typesetting at 21:00 for a 23:00 press. On a big news day the pages aren't ready however fast the typesetters work, because the copy sat for hours. Rolling news sets each story as it's filed. Where the analogy breaks: an editor can see the pile on the desk, but nine vendor systems hide their backlogs, which is why phase 1 measures before it rebuilds.

#### Architectural answer

**1. Root cause / core challenge**

First, the dates and terms. ESMA confirms that the EU moves to T+1 settlement on **11 October 2027**, and that the new requirements on allocations and confirmations apply from **7 December 2026**, so they are already in force. The EU's industry roadmap frames the trade-date step as allocations and confirmations, targeted by **23:00 CET on trade date**. "Affirmation" is the US term for the same step. Treat the scenario's "affirm on trade date" as "allocate and confirm by 23:00 on T".

Now the arithmetic. 4 million trades in 5.5 hours is an average of about 200 trades a second. The close produces 900 a second. Even a batch that started the moment the market closed would end around 23:00 with no slack, and overnight batches rarely start at the close. Making the batch faster is not enough on its own. The real issue is **start time**: trades sit idle for hours before anything happens to them.

Batch also hides queueing. If the slowest system handles 300 a second while the close delivers 900, the backlog grows by 600 a second. A 15-minute close peak (illustrative) leaves 540,000 trades waiting for that one system.

**How to prove it:** for each of the nine systems, measure its throughput ceiling, its trigger (event, file or schedule) and the time each trade waits before it enters. Plot "trades confirmed by hour" for a heavy day against the 23:00 line.

**2. Production architectural fix**

1. **Set an objective per stage, with the 23:00 deadline as the end-to-end budget** (illustrative targets):

| Stage | Objective |
|---|---|
| Trade capture to booked | p99 within 5 minutes of execution |
| Enrichment and settlement instructions | p99 within 10 minutes |
| Allocation received | Client-dependent; chase any trade older than 60 minutes |
| Confirmation sent after allocation | p99 within 15 minutes |
| Confirmation matched | 99.5% by 22:00, 100% by 23:00 |
| Settlement instruction sent | Same evening |

   Report two SLIs: the age of the oldest unconfirmed trade, and the confirmed-by-hour curve.
2. **Use streaming where a system can, and micro-batches where it can't.** Systems with event or API interfaces process each trade on arrival. File-only vendor systems run micro-batches every 10 to 15 minutes. That cuts their contribution to minutes, without waiting for a vendor rewrite.
3. **Size every stage for the close, not the average.** Each stage's throughput must reach 900 trades a second × 1.5 headroom = 1,350 a second, or its backlog after the close must drain before its stage deadline. Write that requirement into vendor contracts as throughput and latency terms with test evidence.
4. **Sequence the change without risking a settlement cycle.**
   - Phase 1, now: instrument all nine systems, and move file-only stages to micro-batches. That is low risk and shows where the backlog sits.
   - Phase 2: stream capture, enrichment and confirmation for one market or asset class, running in parallel with the batch. Reconcile the outputs daily until they match for several weeks.
   - Phase 3: switch the remaining asset classes in waves, each with a rollback to batch.
   - Freeze changes in the weeks around 11 October 2027, and finish the cut-over with at least one quarter-end behind it.
5. **Governance.** A T+1 programme board with operations, the three vendors and compliance owns the stage objectives. Weekly, it reviews the confirmed-by-hour curve and every trade that missed 23:00, by reason.

**3. Key trade-offs**

- Streaming exposes vendor systems to continuous load all day, not one batch window. Some licences or capacity plans assume the latter.
- Micro-batches are a compromise: easy to adopt, but they add up to one interval of latency per stage.
- Parallel runs double operations work for months.
- **Where this stops working:** when allocations arrive late from clients, no internal pipeline meets 23:00. The fix then lies in client onboarding, electronic allocation and contractual cut-offs, not technology.

**Edge cases and exceptions:**

- **Amendments and cancellations.** In a stream, an amend can reach confirmation before the original trade's enrichment finishes. Key every message by trade ID with a version number, and have each stage drop anything older than the version it has already processed.
- **The worst day, not a heavy day.** Index rebalances and quarter-ends can bring several times an ordinary close. Size stage throughput from the heaviest day in the last year of history, and rehearse it.

#### Follow-up question and quick answer

> **Follow-up:** One vendor can't take more than 300 trades a second until its next major release, in 2028. What do you do?
>
> **Quick answer:** Put a durable queue in front of it, feed it continuously from the close until its backlog clears, and check that the drain finishes before its stage deadline: 540,000 ÷ 300 is 30 minutes, longer while trades keep arriving. If it can't, route the late-day overflow to a second instance or a manual exception desk, and make the vendor's release a contract milestone.

> 🔗 **Go deeper:** [Q165. Market close surge across vendor-throttled tiers](#perf-m04/h-q165-market-close-surge-across-vendor-throttled-tiers) · [Q149. Rehosted COBOL batch overruns the night](#perf-m03/h-q149-rehosted-cobol-batch-overruns-the-night)

> **Mini-challenge:** A sneaker marketplace's checkout calls six services in sequence, with p50s of tax 40 ms, inventory reservation 60 ms, fraud 90 ms, payment authorisation 250 ms, loyalty 70 ms and email 50 ms (illustrative). An engineer's pull request wraps all six in one `Task.WhenAll` and announces "checkout drops from 560 ms to 250 ms, job done". Is the arithmetic right, is the design right, and what would you ship instead for a drop at 2,000 checkouts a second?

<details><summary>Answer</summary>

The arithmetic holds: 40 + 60 + 90 + 250 + 70 + 50 = 560 ms in sequence, 250 ms in parallel. The design is wrong twice. Payment would authorise before fraud decides and before stock is reserved, so you charge cards for orders you then cancel. And loyalty and email stay on the path: if loyalty's p99 hits 3 s, Little's law parks 2,000 × 3 = 6,000 checkouts waiting on points, the stall in [Q54](#perf-m02/h-q54-eleven-synchronous-calls-inside-one-checkout). Parallel calls also wait for the slowest one, so 1 − 0.99^6, about 6%, of checkouts meet at least one p99 ([Q60](#perf-m02/h-q60-checkout-waits-on-an-on-premises-erp-six-times)). Ship this: commit the order with an outbox event that drives loyalty and email, then run tax and fraud in parallel (90 ms), reserve (60 ms) and authorise (250 ms). That is 400 ms at p50 with four calls on the path, each with its own bulkhead and a deadline stamped at ingress ([Q53](#perf-m02/h-q53-seven-synchronous-hops-blow-an-instant-payment-deadline)).

</details>

## Backpressure, queueing and load shedding (Q62–Q70)

### Q62. Two overlapping flash sales on one shared checkout

> **Scenario.** A retail group's 14 national storefronts share one checkout platform that handles 3,000 orders a second, and each country schedules its own flash sales. Last month two drops overlapped, traffic reached 60 times normal, and both sales failed, with 40,000 abandoned carts in 15 minutes. How do you design group-wide admission control, such as a shared waiting room with per-brand quotas and a capacity booking calendar, and who pays when one brand's sale consumes another's headroom?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** fourteen country shops share one checkout, and two ran big sales at once. The checkout flooded, both sales collapsed and 40,000 ready-to-pay shoppers gave up, because nobody booked or rationed the shared capacity.

**The everyday analogy:** one wedding hall with one kitchen, booked by two families for the same evening. Both buffets run dry and both families blame each other. A booking diary, separate entrance queues with token counters, and guests waiting outside rather than crowding the kitchen would have saved both. Where the analogy breaks: a kitchen's limit is visible, but a platform's real ceiling is set by its slowest shared dependency, so the bookable number must come from a load test.

#### Architectural answer

**1. Root cause / core challenge**

Both sales failed together because nothing stopped demand above 3,000 orders a second from entering checkout. Past saturation, a shared system doesn't serve the first 3,000 and refuse the rest. Everyone slows down, requests time out, clients retry, and goodput (orders completed) falls well below capacity. Forty thousand abandoned carts in 15 minutes is about 44 a second, and they were shoppers already inside checkout, the most expensive place to lose them.

There were also two governance gaps. No one could see that two drops overlapped, and no rule said whose capacity was whose.

**How to prove it:** plot admitted checkout requests, completed orders and p99 latency over the incident. Goodput falls as offered load rises past the knee. That collapse is the signature of missing admission control.

**2. Production architectural fix**

1. **Define the sellable unit.** Load-test the platform's real ceiling (3,000 orders a second), and plan to admit at most 80% of it, 2,400 a second. The remaining 600 is headroom for retries, payment slowness and error.
2. **A capacity booking calendar.** A brand books a slice, in orders a second, for a time window, at least two weeks ahead. The platform accepts bookings only while the total stays at or below 2,400 in every minute. Overlaps become visible at booking time, where they can be moved or shared, not discovered at 10:00 on the day.
3. **One waiting-room service with a queue per brand.**
   - Shoppers queue on a cheap, cacheable page at the edge, never inside checkout.
   - Each brand's queue releases shoppers at its booked rate, plus a weighted share of capacity nobody is using. Borrowed capacity is revoked first when the owner needs it.
   - A released shopper gets a short-lived signed admission token (brand, session, expiry). The checkout gateway rejects any checkout call without a valid token, so nobody can bypass the queue with a direct link.
4. **Enforce the same quotas inside.** Give each brand a concurrency bulkhead at the checkout gateway that matches its slice. Excess gets a 429 with `Retry-After` pointing back to the waiting room. Keep per-client rate limits in the Front Door WAF as a coarse backstop against bots.
5. **Who pays.**
   - **Booked capacity is charged whether used or not.** A brand pays for the slice it reserves, because headroom costs money even when idle.
   - **Borrowed capacity is free but pre-emptible.** An unbooked sale runs on whatever is spare and gets queued first.
   - **The platform baseline is allocated by order volume.** Everyday capacity is shared by usage.

   With that model, one brand can't consume another's headroom. The waiting room enforces the booking, and the bill follows the booking.
6. **Governance.** A group capacity council (platform, finance and a marketing lead per region) owns the calendar and the rules. Brand marketing can't announce a drop without a confirmed booking. Exceptions need the council's approval and a slice moved from another brand by agreement.
7. **Measure success** by admitted rate against booked rate per brand, checkout p99 during drops, carts abandoned inside checkout (near zero), waiting-room abandonment, and conversion of admitted shoppers. Track cross-brand impact during overlaps: it should be zero.

**3. Key trade-offs**

- Waiting rooms add friction, and some shoppers leave the queue. That is still better than failing inside checkout, but measure it.
- Charging for booked capacity makes brands under-book. Let them buy extra slices at short notice from spare capacity.
- A central calendar slows marketing's decisions, so make booking self-service with instant answers.
- **Where this stops working:** when a shared dependency outside the platform (the payment provider, fraud scoring) has a lower ceiling than 2,400 a second, quotas must be set from that ceiling. Bookings then compete for a smaller pie, and the provider contract becomes the real capacity decision.

**Edge cases and exceptions:**

- **A token expires mid-payment.** A shopper admitted with a short-lived token meets a long 3-D Secure challenge and the token lapses before payment completes. Validate the token when the shopper enters checkout, then let that checkout session finish under its own timeout.
- **Bots holding many places.** A queue keyed by browser session lets one bot join thousands of times. Bind queue entry to an account or device signal and issue one admission token per account per sale.

#### Follow-up question and quick answer

> **Follow-up:** A brand's sale sells out in four minutes, but its booking runs for an hour. What happens to the slice?
>
> **Quick answer:** The waiting room sees its queue empty and lends the slice to other brands' queues at once. The owning brand still pays for the booking. Offer a partial refund if it releases the slice early in the calendar, so honest early release becomes the habit.

> 🔗 **Go deeper:** [Deep dive 2: the virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Q66. Random shedding drops checkouts but keeps recommendations](#perf-m02/h-q66-random-shedding-drops-checkouts-but-keeps-recommendations)

### Q63. Queue-depth autoscaling overruns a core banking ceiling

> **Scenario.** A bank's payment-instruction consumers on AKS read from Service Bus and scale with KEDA on queue length. At a quarter-end peak, the backlog reaches 2 million messages, KEDA scales to 200 pods, and the core banking system, which accepts at most 800 TPS, starts throttling. Slow calls outlive message locks, messages are redelivered, and the load on core banking quadruples. Why is queue depth the wrong scaling signal here, and how do you make downstream capacity set the pace?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when payment instructions pile up at quarter-end, the system adds more workers to clear the pile, but they all push into a core system that takes 800 a second. It chokes, work is repeated, and payments end up stuck or set aside.

**The everyday analogy:** a petrol station with a long queue on the road. The manager sends 50 more attendants onto the forecourt; they crowd the pumps, and drivers who wait too long rejoin the back, so each car is counted twice. The pumps, not the queue, should decide how many cars enter. Where the analogy breaks: a driver who rejoins still fills up once, but a redelivered instruction can execute twice, which is why idempotency is part of the fix.

#### Architectural answer

**1. Root cause / core challenge**

Queue depth measures demand. The constraint is the core banking system's 800 TPS. Scaling consumers on demand adds concurrency against a fixed ceiling, so it adds queueing inside the core, not throughput. KEDA's Service Bus scaler targets a message count per replica (default 5), so 2 million messages ask for far more pods than the 200 cap. The scaler will always hit the maximum at quarter-end.

Little's law makes the damage visible. With 200 pods each processing, say, 16 messages at a time (illustrative), 3,200 calls are in flight. At 800 TPS the core can complete them only at 3,200 ÷ 800 = 4 s each on average, before throttling and retries make it worse.

Then the lock feedback loop starts:

- The Service Bus lock duration defaults to 1 minute and can be set to at most 5 minutes. The .NET processor renews locks automatically, but only up to `MaxAutoLockRenewalDuration`, which defaults to 5 minutes.
- Calls stuck behind throttling and retries outlive the lock. The message becomes visible again, another pod takes it, and a second call for the same instruction starts while the first may still be running.
- After the max delivery count (default 10), instructions land in the dead-letter queue: payment instructions parked at quarter-end.

Several attempts per instruction is how the core's load quadruples. Once that happens, it can't recover by itself.

**How to prove it:** correlate the delivery count distribution, lock-lost exceptions and core 429s with the pod count. Count core calls per instruction ID. Anything above 1 is amplification.

**2. Production architectural fix**

1. **Make in-flight work, not pods, the control variable.** In-flight = target throughput × healthy latency. Aim at 90% of the ceiling, 720 TPS. With a core latency of 200 ms, that is 720 × 0.2 = 144 concurrent calls, for example 18 pods × 8 concurrent calls each. Fixed concurrency is self-pacing: if the core slows, throughput falls without adding load.
2. **Cap KEDA from the downstream ceiling.** Keep the queue scaler for scale-from-zero, but set `maxReplicaCount` from the in-flight budget (18 here), not from the backlog.
3. **Adapt when the core changes.** The core's capacity varies with branch traffic and batch jobs. Add an adaptive limiter per pod that grows concurrency slowly while latency is healthy and halves it on 429s or a latency jump (AIMD). Or use a shared token bucket at 720 TPS in front of the core.
4. **Keep calls shorter than locks.**

```csharp
// shape only - check the current docs
var processor = client.CreateProcessor("payment-instructions",
    new ServiceBusProcessorOptions {
        MaxConcurrentCalls = 8,       // 18 pods x 8 = 144 in flight
        PrefetchCount = 0,            // no locks ageing in a buffer
        AutoCompleteMessages = false,
        MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(5) });
// Core call timeout: 10 s, far below the lock duration.
// On a 429, schedule a delayed copy or back off while holding the lock;
// a plain abandon redelivers at once and spends a delivery.
```

5. **Make redelivery harmless.** Send the instruction ID as an idempotency key to the core. If the core can't take one, keep an inbox table and query the core by reference before submitting again.
6. **Tell the business the drain time.** 2,000,000 ÷ 720 is about 2,800 s, roughly 46 minutes. If some instructions have an earlier cut-off, give them their own queue and a reserved share of the 144 slots.

```mermaid
flowchart LR
  A["Service Bus"] --> B["Consumer pods, fixed concurrency"]
  B --> C["Adaptive limiter, 720 TPS target"]
  C --> D["Core banking, 800 TPS ceiling"]
  D -->|"latency and 429 rate"| C
  B -->|"idempotency key"| D
```

7. **Prove it.** Load test with a core simulator capped at 800 TPS and a 2 million message backlog. To pass, throughput holds flat near 720, core 429s and redeliveries are zero, and every instruction ID reaches the core exactly once.

**3. Key trade-offs**

- The backlog drains no faster than the core allows. That is the truth the old design hid behind 200 pods.
- An adaptive limiter needs tuning and can oscillate. Start with a static cap and add adaptation once you have data.
- Priority queues ask the business to rank payments, which is a policy decision, not a technical one.
- **Where this stops working:** when the drain time at 720 TPS breaks a regulatory or scheme cut-off, consumer design can't help. You need more core capacity, a bulk interface on the core, or a scheduled pre-run before the peak.

**Edge cases and exceptions:**

- **Scale-in during the drain.** KEDA removes a pod that still holds locked messages, and they reappear only when the locks expire, which looks like a redelivery storm. On shutdown, stop receiving, finish in-flight calls and set the pod's termination grace period longer than the core call timeout.
- **Throttling counts as a delivery.** Each abandon increments the delivery count, so a long throttle can dead-letter perfectly good instructions. On a 429, back off inside the lock or reschedule a delayed copy and complete the original, and alert on dead-letters by reason.

#### Follow-up question and quick answer

> **Follow-up:** Why not raise the lock duration to 5 minutes and be done?
>
> **Quick answer:** It hides the symptom and makes crashes worse: a dead pod's messages stay invisible for 5 minutes. The calls are slow because you're overloading the core. Fix the concurrency, and 1-minute locks are plenty.

> 🔗 **Go deeper:** [Q252. Peek-lock held across 90-second core-banking calls](#sa-m06/h-q252-peek-lock-held-across-90-second-core-banking-calls) · [The real ceilings: partitions, sessions, brokers and databases](#messaging-dapr-keda/h-the-real-ceilings-partitions-sessions-brokers-and-databases) · [Backpressure](#sd-resilience/h-backpressure)

### Q64. Forty thousand chat comments a second nobody can read

> **Scenario.** A live-streaming app's chat for a 3-million-viewer stream receives 40,000 comments a second, yet no viewer can read more than about ten a second. The pipeline queues every comment for every viewer, delivery lag reaches 90 s, and the gateway's memory climbs until pods are killed. Where do you shed: at ingest, during fan-out or per viewer? How do you rank what survives, such as the creator, moderators, friends and paid highlights, and which metrics show the experience improved?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** in a huge live stream, viewers write far more chat than anyone could read. The app tries to show every message to every viewer, falls 90 seconds behind and runs out of memory, so chat is useless exactly when the stream is most popular.

**The everyday analogy:** a radio phone-in with thousands of callers. A producer screens the lines, puts a handful on air and every listener hears the same broadcast; nobody plays every call to every listener a minute late. Where the analogy breaks: radio callers wait on hold, while unchosen comments here are held nowhere; dropping them early is the point, because a held comment is memory and lag.

#### Architectural answer

**1. Root cause / core challenge**

The pipeline tries to deliver 40,000 × 3,000,000 = 120 billion messages a second. A viewer can read about 10 a second, so the useful volume is about 30 million a second, 4,000 times less. Everything above that is queued in gateway memory, where it ages until it is worthless. Ninety seconds of lag means every viewer is reading comments about a moment that has already passed.

So the question isn't how to deliver faster. It's deciding, once, which few comments a second are worth showing, and dropping the rest before they cost memory.

**How to prove it:** compare per-connection send-buffer depth and age with the gateway's memory. They rise together. Then measure on clients the age of comments at render time, which is the 90 s.

**2. Production architectural fix**

Shed at all three points, with a different job at each.

1. **At ingest: cut noise, not voices.**
   - Rate-limit each user (for example, one comment every 2 seconds in very large rooms).
   - Collapse duplicates and emoji floods into counters ("+3,400 hearts") instead of messages.
   - Run spam and toxicity filters here, so dropped messages never travel further.
2. **During fan-out: choose a shared broadcast lane.** A per-stream ranker, sharded so that each shard sees a slice of the 40,000, picks the top few comments every 250 ms. The result is a lane of about 8 a second that is identical for everyone, so it is encoded once and sent as one batched frame per viewer every 500 ms. That is 6 million frames a second across the fleet, instead of 120 billion messages.
3. **Per viewer: a small personal lane plus a hard cap.**
   - The personal lane carries the viewer's own comments (always echoed at once), replies and mentions, and friends' comments. Index friendships by sender, so a comment is pushed only to the viewers who follow its author and are watching.
   - Each connection has a bounded ring buffer (for example 50 messages) that drops the oldest. A slow client gets the latest, never a backlog. Gateway memory becomes constant per connection.

```mermaid
flowchart LR
  A["40,000 comments a second"] --> B["Ingest filters and rate limits"]
  B --> C["Sharded ranker"]
  C --> D["Broadcast lane, about 8 a second"]
  B --> E["Personal lane: own, replies, friends"]
  D --> F["Gateway, bounded buffer per viewer"]
  E --> F
  F --> G["3 million viewers"]
```

4. **Rank what survives into the broadcast lane:**
   1. Creator and moderators, always, with a pinned slot.
   2. Paid highlights. Sell them as scarce: a fixed number per minute, each guaranteed delivery and a minimum display time.
   3. Then everyone else, scored by quality (account age, toxicity, language match), and sampled fairly so the same few voices don't dominate.

   Offer language-specific lanes in global streams.
5. **Metrics that show it worked:**

| Metric | Target (illustrative) |
|---|---|
| Comment age at render, p95 | Under 2 s |
| Own-comment echo, p95 | Under 500 ms |
| Paid highlight delivery | 100% within 2 s |
| Gateway memory per connection | Flat during the peak |
| Share of active commenters shown to others at least once | Rising |
| Comments per viewer-minute, watch time | Not falling |

   Compare against holdback streams of similar size, because engagement metrics alone are noisy.

**3. Key trade-offs**

- Most comments are never seen by most viewers. That was already true at 90 s of lag. Now the choice is deliberate.
- Ranking can feel unfair. Fair sampling and "your comment was seen by N people" feedback help.
- Paid priority needs a cap, or it turns the chat into an advertising feed.
- **Where this stops working:** in small rooms, where every comment is readable. Below about 10 comments a second, switch the ranker off and deliver everything in order.

**Edge cases and exceptions:**

- **Mass reconnect after a network blip.** Three million clients reconnect together, and each asks for what it missed. Send only the current buffer snapshot, never history, and have clients reconnect with jittered backoff.
- **The ranker's merge step stalls.** Shards are parallel, but the step that picks the final top comments every 250 ms is a single point. If it misses a tick, let each shard publish its own local pick, so the broadcast lane thins rather than goes silent.

#### Follow-up question and quick answer

> **Follow-up:** A moderator deletes a comment that is already in 3 million buffers. How fast does it disappear?
>
> **Quick answer:** Send a delete event on the broadcast lane with top priority. Clients remove it on receipt, and gateways drop it from any buffer that hasn't sent it yet. With 500 ms batching, the comment is gone within about a second for connected viewers.

> 🔗 **Go deeper:** [Load shedding and degradation](#sd-resilience/h-load-shedding-and-degradation) · [Fan-out amplification](#sd-case-news-feed/h-fan-out-amplification)

### Q65. Fraud workers at 92 percent utilisation and a 2-second queue

> **Scenario.** A payment processor's asynchronous fraud stage runs 120 workers, each taking 12 ms per message, giving a capacity of 10,000 messages a second. Arrivals average 9,200 a second, so utilisation is 92%, and although no worker is ever idle for long, queueing pushes p99 to 2 s against a 100 ms objective. Explain why latency rises so sharply near saturation, how many workers you need for the objective at this arrival rate, and what headroom you keep for bursts.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the fraud workers look busy but coping, yet messages wait up to two seconds instead of a tenth of one. Running machines nearly flat out turns every small rush into a long wait, and late fraud decisions risk real money.

**The everyday analogy:** a railway ticket hall at Diwali with 120 windows. If each window has its own line, one slow customer at window 37 traps everyone behind them while window 38 sits idle; one snake queue feeding every window keeps people moving with the same staff. Where the analogy breaks: people in the hall hop to a shorter line, which softens the damage; a partition-bound consumer can't hand its messages to an idle neighbour.

#### Architectural answer

**1. Root cause / core challenge**

Waiting time is set by utilisation and variability, not by spare capacity on average. Kingman's approximation for one server:

> mean wait ≈ ρ ÷ (1 − ρ) × (Ca² + Cs²) ÷ 2 × service time

At ρ = 0.92, the first factor is 11.5. At 0.75 it is 3. Moving from 75% to 92% busy almost quadruples the wait. Ca and Cs are the coefficients of variation of arrivals and service times, so bursts and slow messages multiply it again.

Now the twist. If all 120 workers pulled from **one shared queue**, 92% would be fine. Queueing theory for 120 pooled servers with random arrivals (M/M/c) gives a p99 wait of about 4 ms here. A 2 s p99 tells you at least one of these is true:

- **Each worker has its own queue.** For example, one Event Hubs or Kafka partition per worker, processed in order. Each is then a single server at 92%.
- **Service time is highly variable.** Some messages call a slow lookup.
- **Arrivals are bursty.** A one-second rate above 10,000 builds a backlog that the 800 a second of spare capacity drains slowly.

I simulated these cases (lognormal service times, mean 12 ms; bursts of 2 s at 1.3 times the mean every 10 s; illustrative):

| Design | Workers | ρ | p99 |
|---|---|---|---|
| Queue per worker, service CV 2 | 120 | 0.92 | about 2.3 s |
| Queue per worker, service CV 1 | 120 | 0.92 | about 0.6 s |
| Queue per worker, service CV 1 | 250 | 0.44 | about 110 ms |
| Shared queue, CV 1, steady arrivals | 120 | 0.92 | about 60 ms |
| Shared queue, CV 1, bursts | 120 | 0.92 | about 400 ms |
| Shared queue, CV 1, bursts | 150 | 0.74 | about 60 ms |
| Shared queue, CV 2, steady arrivals | 150 | 0.74 | about 100 ms |

The first row matches the incident. That points to partitioned queues with a long service tail.

**How to prove it:** check whether consumers own partitions. Plot per-worker queue depth, since a few hot partitions show up at once. Take the service-time histogram (p50, p99, CV), and count arrivals at one-second resolution, not per minute.

**2. Production architectural fix**

1. **Pool the work.** Let workers pull from a shared queue (competing consumers), or process several messages from each partition concurrently where per-key ordering allows, for example ordering by card, not by partition. Pooling 120 workers turns 120 single-server queues at 92% into one 120-server queue, which is far more tolerant.
2. **Cut the service-time tail.** With CV 2, the 12 ms mean hides a p99 of about 100 ms in service alone, so no worker count meets the objective. Put a deadline on the slow lookup inside the stage, cache it, or route the rare slow cases to a side queue.
3. **Size for the burst, not the mean.**
   - The worker count needed for the objective at steady 9,200 a second, pooled, with CV 1: about 125, which already meets 100 ms.
   - With bursts at 1.3 times the mean (11,960 a second), the busy workers needed are 11,960 × 0.012 = 144. **Provision 150**: 74% average utilisation, 96% during a 2-second burst.
   - If you must keep one queue per worker, the M/M/1 formula p99 = ln(100) ÷ (μ − λ) needs μ − λ ≥ 46 a second, so each worker can take at most 37 messages a second. That means 9,200 ÷ 37 ≈ 250 workers. Not pooling doubles the bill.
4. **Headroom rule.** Keep average utilisation at or below about 75%, and keep the p99 one-second arrival rate below about 95% of pooled capacity. Check any burst against drain time: excess messages ÷ spare capacity must be well under 100 ms.
5. **Prove it.** Run a load test with recorded, bursty arrival traces (an open model, not a fixed number of virtual users), and confirm with Little's law: messages in system = arrival rate × time in system.

**3. Key trade-offs**

- 150 workers cost 25% more than 120, which is still far cheaper than 250 partition-bound workers.
- Pooling across partitions gives up strict per-partition ordering. Order per key instead.
- Autoscaling doesn't replace headroom here. A burst lasts seconds, and scale-out takes longer.
- **Where this stops working:** when arrivals grow faster than capacity planning (a merchant onboarding, a fraud attack), fixed headroom is used up. Then admission control or shedding the lowest-value scoring must take over.

**Edge cases and exceptions:**

- **Retries hidden inside the worker.** An internal retry with backoff turns a 12 ms message into a 500 ms one (illustrative) and quietly raises service-time CV. Count retries as service time, and move retried messages to a side queue instead of retrying in place.
- **Prefetch rebuilds private queues.** Even on a shared queue, a worker that prefetches a large batch holds those messages in its own buffer, behind its own slow message. Keep prefetch to a few messages per worker.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why you can't run at 92% if the workers keep up on average.
>
> **Quick answer:** At 92%, every small burst becomes a queue that takes seconds to drain, because only 8% of capacity is spare. Paying 25% more for 150 workers buys the 100 ms objective. The cost of missing it is late fraud decisions on real money.

> 🔗 **Go deeper:** [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool) · [Q166. Closed-model test hides on-sale queueing](#perf-m04/h-q166-closed-model-test-hides-on-sale-queueing)

### Q66. Random shedding drops checkouts but keeps recommendations

> **Scenario.** A marketplace's 30 teams each built their own load shedding. On Black Friday the storefront shed by request priority, but search, pricing and inventory shed at random, so 18% of checkouts failed while recommendation and analytics calls kept getting through. How do you define enterprise criticality tiers, propagate them on every request through Front Door, APIM, the service mesh and queues, and prove each team sheds in the agreed order before the next peak?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** On the busiest shopping day of the year, back-office systems threw work away at random. Nearly one in five shoppers who tried to pay failed, while nice-to-haves such as recommendations kept running: lost orders on the day that matters most.

**The everyday analogy:** At a hospital triage desk, the nurse puts a coloured wristband on every patient, and X-ray, the lab and the pharmacy all read the band, not the order of arrival. Without it, a cardiac case waits behind a sprained ankle in every department. Where the analogy breaks: a hospital never sends the ankle home untreated, whereas shedding really drops T3 work, which is safe only because its callers can live without it.

#### Architectural answer

**1. Root cause / core challenge**

Priority was decided at the edge and forgotten one hop later. The storefront knew a checkout from a recommendation, but pricing and inventory only saw "a request". Random shedding at a shared dependency treats a checkout and an analytics ping as equals. Worse, it compounds along the path.

Do the arithmetic (illustrative). If pricing drops 10% at random and inventory drops 9%, a checkout that needs both succeeds 0.90 × 0.91 = 82% of the time. That is the 18% failure rate. Meanwhile recommendations, which need neither, sail through and keep consuming the capacity checkout needed. This is priority inversion at estate scale.

The core challenge is that criticality is a property of the **journey**, not of the service. Pricing serves both a checkout (must succeed) and a browse tile (can fail). Only a tag carried on the request lets pricing tell them apart.

**How to prove it:** split each service's shed or 503 count by the originating journey, using trace data. You will see equal shed rates for checkout and recommendation traffic at pricing and inventory, and zero shedding at the recommendation service.

**2. Production architectural fix**

1. **Publish four tiers, owned centrally.**
   - **T0 revenue:** cart-to-order, payment, order confirmation.
   - **T1 shopping:** product page, search, browse prices.
   - **T2 enhancing:** recommendations, reviews, badges.
   - **T3 deferrable:** analytics, telemetry, batch syncs.
   The architecture board owns the catalogue. Product owners propose a tier; T0 is scarce on purpose.
2. **Stamp the tier at the edge, and never trust the client.** A Front Door rule set (Standard or Premium) overwrites a request header such as `x-criticality` per route, so a client cannot claim T0. APIM re-validates it per API or product with `set-header` and `exists-action="override"`.
3. **Carry it everywhere.**
   - HTTP and gRPC: put it in W3C `baggage` (the .NET 10 default propagator writes that header), so it rides with the trace context without code in every handler.
   - Mesh: an Istio `VirtualService` header match can route T2 and T3 traffic for heavy services (search) to a separate subset, with `DestinationRule` connection-pool caps. That is a bulkhead per tier.
   - Queues: Service Bus has no native message priority. Use the Priority Queue pattern: one queue per tier, or topic subscriptions filtered on a `Priority` property, with consumers draining T0 first. Copy the tier into the message's application properties explicitly.
4. **One shedding contract in one shared library.** A middleware with a partitioned limiter keyed by tier (ASP.NET Core's rate-limiting middleware supports partitioned limiters) sheds in order: T3 first, then T2, T1, and T0 last. Rejections return 503 with `Retry-After`. Callers of T2 degrade silently instead of retrying.
5. **Prove the order before the peak.** Run Azure Load Testing at 1.5x and 2x forecast peak against a production-like environment, with Chaos Studio or mesh fault injection slowing pricing. The pass rule: at 2x load, T3 is at least 90% shed **before** any T0 request is shed (illustrative threshold). Every service emits `shed_total` by tier; a dashboard ranks teams by conformance.

```mermaid
flowchart LR
    U["Shopper"] --> AFD["Azure Front Door<br/>rule set stamps tier"]
    AFD --> AP["API Management<br/>overrides and checks tier"]
    AP --> SVC["Services on AKS<br/>tier in baggage"]
    SVC --> PR["Pricing<br/>sheds T3, T2, T1, then T0"]
    SVC --> Q0["Service Bus<br/>T0 queue"]
    SVC --> Q3["Service Bus<br/>T3 queue"]
    Q0 --> W["Workers drain T0 first"]
    Q3 --> W
```

**Who decides and how success is measured.** The chief architect and the head of SRE own the tier catalogue and the shedding standard; the commerce leadership signs off which journeys are T0. Success is checkout success rate at peak, the share of services passing the shed-order test (target 100% of T0 dependencies), and T0 capacity cost per order.

**3. Key trade-offs**

- **Central tiers versus team autonomy:** one catalogue ends the arguments under pressure but needs a review path for new journeys.
- **Header trust:** the edge must overwrite, or tiers become self-declared and everyone claims T0.
- **Per-tier subsets:** real isolation, but extra pods and idle headroom for T0.
- **Queue per tier:** simple and clear, but more entities to monitor.

**Where this stops working:** if T0 demand alone exceeds capacity, ordering cannot help; you need edge admission control, such as a waiting room (see [Q62](#perf-m02/h-q62-two-overlapping-flash-sales-on-one-shared-checkout)).

**Edge cases and exceptions:**

- **A T0 request that makes optional calls.** A checkout page that also fetches "you may also like" carries T0, so the recommendation call is never shed. Rule: the outgoing tier is the *less* critical of the incoming tag and the call's own.
- **Baggage arriving from outside.** The edge overwrites `x-criticality`, but a client can also send `baggage: criticality=T0`, which the library may read instead. Strip inbound `baggage` at the edge, and on calls to third parties.
- **Shedding your own eyes.** If autoscaling and alerting metrics are tagged T3, the peak sheds them first and you fly blind. Keep probes and scaling metrics outside the tiers.

#### Follow-up question and quick answer

> **Follow-up:** A team says its service is "only T1" but sits on the T0 path. Which tier does it run at?
>
> **Quick answer:** The request's tier, not the service's. A service runs every tier its callers send, so it must shed by the incoming tag. A dependency that cannot read the tag is a T0 risk and goes on the remediation list first.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Deep dive 9 · Priority queues, retries and the DLQ](#sd-case-news-feed/h-deep-dive-9-priority-queues-retries-and-the-dlq) · [Q104. Black Friday kill switches nobody has tested](#perf-m02/h-q104-black-friday-kill-switches-nobody-has-tested)

### Q67. Eleven minutes of consumer lag nobody pushed back on

> **Scenario.** An online retailer publishes order events to Event Hubs with 32 partitions. During a sale, an enrichment call inside the consumer slows from 15 ms to 400 ms, so consumer lag grows to 11 minutes while producers keep publishing at full rate. Warehouse pick lists and confirmation emails go out late, and same-day delivery promises are missed. Which component should feel the pressure, and do you bound in-flight work per partition, skip the enrichment or scale consumers to the partition count?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** Orders flow in fine, but the system that tells the warehouse what to pack falls further behind every second because one small lookup got slow. Same-day delivery promises break, and the retailer pays in refunds and reputation.

**The everyday analogy:** Picture a post office at Diwali with 32 counters, each clerk phoning head office to check every address before serving the next parcel. When the call stretches to minutes, the pile grows, yet people outside keep posting and never notice. The fix is a clerk who works several parcels while on hold, keeping one house's parcels in order. Where the analogy breaks: a post office never bins parcels after an hour; Event Hubs deletes events once retention passes, read or not.

#### Architectural answer

**1. Root cause / core challenge**

Event Hubs is a log, not a queue with feedback. It decouples producers from consumers by design, so producers never feel consumer lag. They are only throttled when the namespace's throughput units or processing units run out on **ingress**.

The consumer, meanwhile, is bound by Little's law. With one event in flight per partition (the default shape of a handler that awaits each event):

- At 15 ms: 32 ÷ 0.015 = about 2,130 events a second.
- At 400 ms: 32 ÷ 0.4 = 80 events a second.

If the sale publishes 1,200 order events a second (illustrative), the consumer falls behind by 1,120 a second. Lag measured in time then grows almost one-for-one with the wall clock, which is how you reach 11 minutes.

**Scaling to the partition count is not an option if you are already there.** Learn is explicit: only one epoch consumer owns a partition in a consumer group, so the number of partitions is the maximum number of parallel consumers per group. Extra instances sit idle.

There is also a hidden cliff. Standard-tier retention defaults to **1 hour**. If lag passes retention, events are deleted unread.

**How to prove it:** per partition, compare the checkpointed sequence number with the last enqueued one, and trace the enrichment span's duration against handler duration.

**2. Production architectural fix**

**Which component should feel the pressure?** Not the checkout producers. Stopping orders because a warehouse enrichment is slow couples revenue to a back-office dependency. The pressure belongs on the consumer and on the enrichment dependency, and the business should see it as an explicit change of promise.

1. **Now: protect the deadlines that matter.** Split the work. Pick lists and confirmation emails do not need the slow enrichment on their critical path. Send them from the raw event, with a cached or default enrichment value, and fill in the enriched fields later.
2. **One consumer group per outcome.** Warehouse, email and enrichment each read the hub through their own consumer group, so one slow step cannot hold the others.
3. **Bound in-flight work per partition.** Process events concurrently within a partition while keeping order **per order ID**:
   - Little's law sizes it: (1,200 ÷ 32) × 0.4 s = 15 in flight per partition; allow 24 for bursts.
   - Run events for different keys in parallel, events for one key in sequence.
   - Checkpoint only up to the lowest contiguous completed sequence number, so a crash replays rather than skips.
4. **Check that the enrichment service can take it.** 32 × 24 = 768 concurrent calls. If enrichment slowed **because it is overloaded**, more concurrency makes it worse. Ramp concurrency and watch its latency: flat means an external delay you can parallelise; rising means you must cap concurrency and degrade.
5. **Guard the enrichment call.** Give it a timeout near its normal p99 (for example 50 ms, illustrative), a cache, and a fallback value. A timed-out enrichment becomes a later repair event, not a blocked partition.
6. **Alert on time, not count.** Alert when the oldest unprocessed event is older than the business promise allows (for example 2 minutes for pick lists), and page well before lag reaches half the retention period.
7. **Last-resort pressure on producers.** Only if lag threatens retention: lengthen retention (Premium allows more), or shed the least valuable event types at publish.

```csharp
// shape only - check the current docs
var options = new EventProcessorClientOptions {
    TrackLastEnqueuedEventProperties = true };
// In the handler: dispatch by order ID into a bounded
// per-partition worker set (for example 24 slots), and
// checkpoint the lowest contiguous completed event.
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Concurrency within a partition | 15-20x throughput at 400 ms | Per-key ordering and checkpoint code to own |
| Enrichment off the critical path | Pick lists on time | Two writes; consumers see partial data first |
| More partitions | More parallel owners | Fixed after creation below Premium; key-to-partition mapping changes |

**Where this stops working:** a single hot key (one huge merchant's orders) still processes in sequence, and if enrichment is itself the saturated resource, no consumer design helps; you must add enrichment capacity or drop the enrichment.

**Edge cases and exceptions:**

- **A poison event freezes the checkpoint.** If one event always fails, the lowest contiguous completed sequence number stops moving, and a restart replays everything after it. Cap retries per event, park it with its order ID in a dead-letter store, and count it as completed.
- **Rebalancing replays the in-flight window.** A new partition owner starts from the last checkpoint, so up to 24 events per partition run twice. Make pick lists and emails idempotent on order ID plus event type.
- **Defaults that are not safe.** A default customer segment is harmless; a defaulted hazardous-goods flag is not. List which fields may be defaulted, and hold only the orders that need the rest.

#### Follow-up question and quick answer

> **Follow-up:** Why not just let the Functions scale controller add instances?
>
> **Quick answer:** It cannot pass the partition count: the 33rd instance owns nothing. The limit is per-partition concurrency, which is a code change, not a scale setting.

> 🔗 **Go deeper:** [Q67. Event Hubs consumers capped by 32 partitions](#sa-m02/h-q67-event-hubs-consumers-capped-by-32-partitions) · [Backpressure](#sd-resilience/h-backpressure) · [Q65. Fraud workers at 92 percent utilisation and a 2-second queue](#perf-m02/h-q65-fraud-workers-at-92-percent-utilisation-and-a-2-second-queue)

### Q68. New Year upload backlog on a fixed GPU farm

> **Scenario.** A short-video social app ingests uploads in 14 regions, but transcoding runs on a fixed GPU farm in another cloud, sized for 4,000 concurrent jobs. On New Year's Eve uploads rise ninefold, the backlog reaches three hours, and creators repost clips, which adds still more load. Do you apply regional backpressure, publish a low-resolution rendition first, or burst into on-demand cloud GPUs, and how do you build the return on investment for bursting against the cost of a backlog?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** On the busiest night of the year, new videos take hours to appear, so creators upload them again and the line grows longer. Creators miss their midnight moment, and the app loses the views and advertising it would have earned.

**The everyday analogy:** Imagine a wedding buffet with one tandoor sized for an ordinary evening. At midnight every guest arrives, and anyone without naan orders again. The caterer hands out a quick roti now and the full plate later, and books a second tandoor in the hall next door weeks ahead rather than carrying dough across town. Where the analogy breaks: hungry guests eventually leave, but queued jobs never do, so the backlog will not drain by itself.

#### Architectural answer

**1. Root cause / core challenge**

A fixed farm has a fixed service rate. By Little's law, 4,000 concurrent jobs at an average of 60 s per job (illustrative) completes about 67 jobs a second. If a normal evening uses 40% of that, a ninefold rise asks for 360%. The queue grows at 260% of capacity for every minute of peak, and nothing in the system pushes back.

Two second-order effects make it worse:

- **Reposts are user retries.** A creator who sees "processing" for an hour uploads again. Each repost is a full new job, so the backlog feeds itself, exactly like a client retry storm.
- **Full ladder before publish.** If a post waits for every rendition, each job costs the whole ladder, although the first viewer only needs one.

There is also a data-gravity cost: every original crosses clouds before it is transcoded, so egress grows with the peak.

**How to prove it:** plot arrivals, completions and queue age by region, and count uploads whose content hash matches a pending job.

**2. Production architectural fix**

Do all three, in order of cost: cut the waste, then reorder the work, then buy capacity.

1. **Kill the amplification (hours).** Hash each upload at ingest; if the same creator re-uploads the same clip, attach it to the pending job and show an honest ETA ("about 25 minutes"). This turns retries into no-ops.
2. **First playable rendition first.** Split each job into a priority class "first rendition" (one mid-resolution rendition) and a deferred class "rest of ladder". The post goes live after the first. If the first rendition costs about 20% of the full ladder (illustrative), the farm's effective publish rate rises about fivefold during the peak, and the deferred work fills the quiet hours after midnight.
3. **Burst near the uploads.** Run burst transcoders on GPU VMs in the ingest regions, so originals never leave the region they arrived in.
   - On-demand capacity is not guaranteed on the busiest night of the year. Book it with **on-demand capacity reservations**, which guarantee capacity per region or zone and are billed at pay-as-you-go rates whether used or not. Supported GPU series include NCasT4_v3 and newer; ND-series and NCads H100 v5 are not supported, and older GPU series are being retired (check the current list).
   - Request quota weeks ahead: quota and capacity are separate checks.
   - Reserve only the peak hours plus a ramp; delete the reservation afterwards.
4. **Regional backpressure last.** If all else is full, slow uploads per region with an honest ETA, never a silent stall. This is the only option that loses the moment for creators, so it is the fallback.

**The ROI model.** Put both sides in the same unit, cost per minute of backlog:

- **Cost of backlog per minute** = posts delayed past their moment × value lost per delayed post (engagement and ad impressions, from your own A/B data) + duplicate jobs × cost per job + extra cross-cloud egress.
- **Cost of burst** = reserved GPU-hours × rate + egress avoided (a saving) + engineering to keep a second transcoding path warm.
- Bursting wins when the backlog cost of the forecast peak hours exceeds the reservation cost for the same hours. Recompute each year from the previous peak; the first two steps often shrink the burst needed by more than half.

**Who decides.** The platform investment board approves the burst capability and its annual reservation window; FinOps owns cost per transcoded minute; the creator product lead owns the ETA promise. Success is p95 time-to-first-playable on New Year's Eve, repost rate, and cost per transcoded minute against a normal night.

**3. Key trade-offs**

- **Dedup:** cheap and immediate, but needs a hash on ingest and a clear "still processing" UX.
- **First rendition first:** fast publish, but early viewers on large screens see lower quality for a while.
- **Reserved burst:** guaranteed capacity, but you pay for it whether used or not, and you run two transcoding paths.
- **Regional backpressure:** protects the farm but costs creators the moment.

**Where this stops working:** if peaks become frequent rather than seasonal, reserved bursting costs more than resizing the base farm, and the right move is to move base capacity to the ingest side.

**Edge cases and exceptions:**

- **Near-duplicate reposts.** A clip trimmed by one second has different bytes, so the content hash misses it. Also match on creator plus a pending job of similar duration, and ask "replace your earlier upload?"
- **Work for posts that no longer exist.** Creators delete stuck posts. Check status at dequeue and drop cancelled jobs: one lookup saves a GPU minute.
- **Two encoders, one ladder.** If burst GPUs and the farm produce different keyframe intervals or segment boundaries, players glitch when switching between their renditions. Pin encoder settings on both paths and test the switch before the night.

#### Follow-up question and quick answer

> **Follow-up:** Why not burst in the farm's own cloud, next to the existing pipeline?
>
> **Quick answer:** Then every extra upload still pays cross-cloud egress at the worst moment, and the farm cloud's capacity on that night is just as uncertain. Transcoding where the bytes already are removes a transfer from the critical path.

> 🔗 **Go deeper:** [Load shedding and degradation](#sd-resilience/h-load-shedding-and-degradation) · [Q94. GPU model-load cold start and a locked environment](#sa-m02/h-q94-gpu-model-load-cold-start-and-a-locked-environment)

### Q69. Twelve business lines share one scheme rate cap

> **Scenario.** A universal bank's connection to a domestic payment scheme is capped at 500 messages a second, a limit set by the scheme operator, and 12 business lines share it. At quarter-end, treasury's bulk transfers fill the link, the queue reaches 40 minutes, and retail salary payments miss the scheme cut-off. How do you allocate the capacity between business lines, using reserved quotas, priority queues or weighted fair queuing, and what governance and chargeback stop one line from starving the rest?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** The bank has one pipe to the national payment system, 500 payments a second, shared by twelve departments with no rules. At quarter-end one department filled it and salaries arrived late: real harm to customers, and a regulatory problem.

**The everyday analogy:** Think of a toll plaza with one metered lane. First come, first served lets one haulier's convoy of a thousand lorries block the ambulance behind it. A sensible plaza guarantees each company slots per minute, lends unused ones, and waves through anyone with a deadline. Where the analogy breaks: a plaza can open an extra booth, but the scheme's 500 a second is a contract, and going over it gets you rejected, not slowed.

#### Architectural answer

**1. Root cause / core challenge**

The link is a single server with a hard service rate: 500 messages a second, or 1.8 million an hour. A FIFO queue in front of it gives every message the same priority, so whoever submits first wins. A 40-minute queue means about 1.2 million messages were ahead of the salary file.

Treasury did nothing wrong; the system had no notion of **deadline** or **share**. Two numbers make the conflict visible (illustrative):

- A 1 million-message treasury bulk run needs 2,000 s, about 33 minutes, of the whole link.
- A 2 million-payment salary file due within 2 hours of cut-off needs 2,000,000 ÷ 7,200 = about 280 messages a second, more than half the link.

In FIFO order, neither fits beside the other.

**How to prove it:** per business line, chart submit time, send time and cut-off time per message, and the share of the 500/s each line consumed by minute.

**2. Production architectural fix**

Compare the three options honestly:

| Option | Strength | Failure |
|---|---|---|
| Reserved quotas | Guaranteed floor | Idle reserved capacity is wasted |
| Strict priority | Urgent goes first | Low classes starve indefinitely |
| Weighted fair queuing | Shares capacity, work-conserving | Knows shares, not deadlines |

Use a hierarchy of all three, in one scheme gateway that is the only sender:

1. **A paced sender below the cap.** One token bucket at, for example, 475 messages a second (illustrative), leaving margin for clock drift and scheme rejections that must be resent. The bank never relies on the scheme to throttle it.
2. **Guaranteed floors for regulated deadlines.** Each line gets a minimum share during its cut-off windows, for example salaries 150/s in the two hours before the retail cut-off. Unused floor is lent to others at once (work-conserving), so nothing is wasted.
3. **Weighted fair queuing above the floors.** Deficit round robin across the 12 line queues by agreed weights. A line with a huge batch queues behind **itself**, not in front of everyone.
4. **Deadline promotion.** A message whose cut-off is close moves into an urgent lane served first (earliest deadline first), capped at, say, 40% of the link so it cannot starve the rest.
5. **Bulk by booking.** Treasury's quarter-end runs are booked in a capacity calendar into windows that do not collide with salary peaks, with a submission time that fits: 33 minutes of link time starts at least 60 minutes before its own cut-off.
6. **Admission at submit.** When a line submits a file, the gateway computes its expected completion time from the schedule and rejects or warns immediately if it cannot meet its cut-off, rather than discovering it 40 minutes later.

```text
 line queues (12)        scheduler         scheme link
 salaries  --+
 treasury  --+--> floors -> WFQ -> EDF --> 475/s pacer
 cards     --+    (lend)   (weights) (cap)   (cap 500/s)
 ...       --+
```

**Governance and chargeback.**

- A payments capacity council (heads of payment operations, treasury, retail and operational risk) sets floors, weights and booking rules each quarter, and is the only body that can change them.
- Chargeback has two parts: a fixed charge for each line's reserved floor and weight, plus a usage charge per message, with a premium for messages sent in booked peak windows. A line that wants more priority pays for it visibly.
- Lines that submit late lose deadline promotion, so late submission is not a free way to jump the queue.

**How success is measured.** Per line: the percentage of messages submitted at least 60 minutes before cut-off that settle before it (target 100%), link utilisation in peak windows, and minutes of queue per line at quarter-end. Operational-resilience impact tolerances for salary payments become a measured objective, not an assumption.

**3. Key trade-offs**

- **Pacing at 475/s** gives up 5% of the link for predictability.
- **Floors** protect deadlines but add a schedule that someone must maintain.
- **Deadline promotion** helps the urgent but can be gamed unless late submission is penalised.

**Where this stops working:** if the sum of all lines' deadline-bound volume exceeds 500/s × the time to cut-off, no scheduler fixes it; you need a second scheme connection, earlier submission, or a different rail for bulk.

**Edge cases and exceptions:**

- **Rejects eat link time.** Format errors come back as rejects to resend, spending the same 475/s twice. Validate files against scheme rules at submission.
- **Deadlines that move.** Bank holidays and clock changes shift cut-offs, and an EDF scheduler with hard-coded times promotes the wrong messages on those days. Load deadlines from the scheme's published calendar.
- **Catch-up after a scheme outage.** After an outage every line has a backlog and a deadline at once, and the 40% urgent cap may not cover it. Agree the catch-up order in the council beforehand, not mid-incident.

#### Follow-up question and quick answer

> **Follow-up:** Treasury argues its payments are larger in value, so they should always go first. How do you answer?
>
> **Quick answer:** Value decides the urgent lane only when it carries a deadline risk. A million salary payments missing cut-off harms more customers, triggers more complaints and may breach impact tolerances. Treasury gets certainty instead: a booked window it can plan around.

> 🔗 **Go deeper:** [Q63. Queue-depth autoscaling overruns a core banking ceiling](#perf-m02/h-q63-queue-depth-autoscaling-overruns-a-core-banking-ceiling) · [Algorithm 1: token bucket](#sd-resilience/h-algorithm-1-token-bucket)

### Q70. Breaking-news pushes that arrive 40 minutes late

> **Scenario.** A news and social app sends a breaking-news push to 80 million devices. The push providers throttle with 429 responses, retries pile up, the queue grows to 300 million messages, and many alerts land 40 minutes late, after the story has moved on, while routine engagement pushes still compete for the same quota. How do you add deadlines and priorities to messages, drop work that is no longer worth doing, and size the send rate to what the providers accept?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** When big news breaks, the app tries to alert 80 million phones, but the push services accept only so many a minute. Alerts land 40 minutes late, and urgent alerts about old news teach people to switch notifications off.

**The everyday analogy:** Picture a railway junction announcer allowed so many announcements a minute, with "platform change for the express leaving in five minutes" competing with "keep your luggage with you". A good announcer reads the express first, drops it once the train has gone, and lets a newer platform change replace the old one. Where the analogy breaks: the whole concourse hears one announcement, but push is one message per device, so 80 million people means 80 million sends.

#### Architectural answer

**1. Root cause / core challenge**

Start with the provider's ceiling, because it sets everything else. FCM's HTTP v1 API has a default downstream quota of **600,000 messages a minute per project**, about 10,000 a second, and returns `429 RESOURCE_EXHAUSTED` until the quota refills. Topic fan-out is no escape: FCM says a fan-out rate of 10,000 QPS per project is "not uncommon" but not guaranteed, and topics are optimised for throughput, not latency.

So the arithmetic is brutal:

- 80 million ÷ 10,000 a second = 8,000 s, about **2.2 hours**, through one FCM project.
- In the first 10 minutes you can reach at most about 6 million devices.

APNs is a separate service with no published aggregate rate. Sending iOS pushes direct to APNs, rather than through FCM, takes them out of the FCM quota.

The 300 million queue is the multiplication: immediate retries of 429s, engagement pushes in the same queue, and no expiry, so a stale alert keeps its place in line.

**How to prove it:** chart sends, 429s and quota by minute, and delivery lateness (send time minus creation time) by message class.

**2. Production architectural fix**

1. **Every message carries a deadline and a class.** Breaking news: deadline creation + 15 minutes (illustrative), class 0. Engagement: deadline hours away, class 2.
2. **Tell the providers too.**
   - FCM: set `android.ttl` to the remaining validity (the default is 4 weeks), `priority` HIGH for breaking news, and a per-story `collapse_key`.
   - APNs: set `apns-expiration` to the deadline (the FCM backend defaults it to 30 days), `apns-priority` 10, and `apns-collapse-id` per story, so an update replaces an undelivered alert.
3. **Separate queues, strict priority with preemption.** When a class-0 fan-out starts, engagement sends pause. They have hours of slack; breaking news has minutes.
4. **Drop work that is no longer worth doing.** At dequeue, before each send: discard if past deadline, or if a newer version of the same story exists. Expired drops are a metric, not a failure.
5. **Pace to the quota, never past it.** A token bucket per provider project at about 90% of quota (9,000 a second for FCM, illustrative). On 429, cut the rate multiplicatively and climb back slowly (AIMD), with jitter. No immediate retries; a 429 means "slower", not "again".
6. **Spend the scarce minutes on the right devices.** Since only about 6 million devices fit in 10 minutes, order the audience: users opted into breaking news, then recently active users in the story's region, then everyone else. The tail of the audience gets the alert later or not at all, which is better than everyone getting it 40 minutes late.
7. **Raise the ceiling properly.** Send iOS direct to APNs over multiple long-lived HTTP/2 connections, as Apple recommends for volume. Ask the provider for a quota increase; FCM grants limited, conditional increases (check the current docs).

```json
{ "message": {
    "token": "DEVICE_TOKEN",
    "notification": { "title": "Breaking", "body": "..." },
    "android": { "ttl": "900s", "priority": "HIGH",
                 "collapse_key": "story-48213" },
    "apns": { "headers": { "apns-expiration": "1765801800",
              "apns-priority": "10",
              "apns-collapse-id": "story-48213" } } } }
```

Shape only - check the current docs.

**Metrics that prove it improved:** delivery lateness p50 and p95 for class 0 (target: most alerts within the deadline); share of the target audience reached within 10 minutes; expired-dropped and superseded-dropped counts; 429 rate held near zero; open rate on breaking alerts.

**3. Key trade-offs**

- **Audience ordering** means some users never get the alert; that is a product decision, so make it explicit.
- **Dropping expired messages** loses work you paid to queue, but sending it late costs trust and quota.
- **Direct APNs** adds a second integration and token management.
- **Pausing engagement pushes** lowers their volume during news peaks.

**Where this stops working:** if the business requires all 80 million devices within minutes, per-device push cannot do it on default quotas; you need negotiated provider capacity, or an in-app channel for users who are already online.

**Edge cases and exceptions:**

- **Dead tokens spend live quota.** Uninstalled devices still burn quota and return errors (`UNREGISTERED` from FCM, 410 from APNs). Remove those tokens daily, so a news night does not pay for months of churn.
- **Corrections are not updates.** If a wrong alert was already delivered, collapsing cannot fix it. Record who received each version and send the correction to them at class 0, never as a droppable update.
- **Midnight in someone's time zone.** Ordering by region can wake people at 3 a.m. Apply local quiet hours to all but alerts editors mark truly urgent.

#### Follow-up question and quick answer

> **Follow-up:** Why not split the audience across several FCM projects to multiply the quota?
>
> **Quick answer:** A device token belongs to the app's registered project, so you cannot freely move devices between projects, and working around a provider's quota invites enforcement. Ask for the increase, and reduce the need by ranking the audience.

> 🔗 **Go deeper:** [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [Telling callers they've been limited](#sd-resilience/h-telling-callers-they-ve-been-limited)

> **Mini-challenge:** A bank's core ledger accepts at most 1,000 TPS (illustrative). Three business lines feed it payments, and the platform board proposes the "fair" answer: a static third each, 333 TPS. At quarter-end, retail must send a 1.44-million-payment salary file within 60 minutes, treasury has 1.5 million bulk transfers due within 90 minutes, and the statements line is idle. Does the static split work, and what enterprise standard would you write instead?

<details><summary>Answer</summary>

It fails the deadline that matters most. Retail at 333 TPS needs 1,440,000 ÷ 333, about 4,320 s or 72 minutes, so salaries miss the cut-off by 12 minutes while statements' 333 TPS sits unused. Treasury needs about 4,500 s, 75 minutes, and makes its 90 only by luck. Static quotas guarantee floors but waste idle capacity ([Q69](#perf-m02/h-q69-twelve-business-lines-share-one-scheme-rate-cap)). The standard: one paced sender at 95% of the ceiling, 950 TPS; guaranteed floors in cut-off windows (retail 450 TPS); and weighted fair queuing that lends unused floor at once. Retail then finishes in 1,440,000 ÷ 450 = 3,200 s, about 53 minutes, and treasury takes the other 500 TPS: 1,500,000 ÷ 500 = 3,000 s, 50 minutes. Consumers scale to an in-flight budget, not queue depth: at a healthy 200 ms core latency, 950 × 0.2 = 190 concurrent calls across the estate ([Q63](#perf-m02/h-q63-queue-depth-autoscaling-overruns-a-core-banking-ceiling)). Lines pay for the floors they book in a capacity calendar.

</details>

## Timeouts, retries, circuit breakers and bulkheads (Q71–Q79)

### Q71. Downstream work outlives a 2-second payment deadline

> **Scenario.** A payments API promises an answer in 2 s and calls five services in sequence, each through the .NET standard resilience handler with its defaults of a 10-second attempt timeout and a 30-second total timeout. When the FX-rate service slows, the API returns 504 at 2 s, but the downstream calls keep running for up to 30 s, consuming capacity and leaving orphaned fund holds. How do you propagate a deadline through every hop, and cancel work nobody is waiting for?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** The payments system gives up at 2 seconds, but the services behind it keep working for up to 30. They burn capacity nobody needs and can leave money on hold after the customer was told the payment failed.

**The everyday analogy:** In a restaurant kitchen at Friday rush, table 12 has left, but nobody tells the chefs: they keep cooking five courses, and a lobster stays set aside for a diner already in a taxi. The fix is a ticket marked "serve by 8:15", so a chef handed a 20-minute dish at 8:14 bins it at once. Where the analogy breaks: a wasted dish is obvious, while a fund hold looks perfectly valid, so it needs an explicit release.

#### Architectural answer

**1. Root cause / core challenge**

Each hop has its own clock, and none of them knows the customer stopped waiting. The standard resilience handler's defaults (Learn) are a 30 s total timeout, three retries with exponential back-off from 2 s and jitter, and a 10 s attempt timeout. So a single dependency call may legitimately run for 30 s. The API's 2 s is enforced only at the top.

When the API gives up, two things go wrong:

- **Capacity.** Every abandoned call keeps a thread, a connection and a downstream slot for up to 30 s. During an FX slowdown at, say, 500 requests a second (illustrative), Little's law gives 500 × 30 = 15,000 concurrent orphaned calls instead of 500 × 2 = 1,000.
- **Correctness.** The fund-hold service completes after the API has already told the client "failed". The client retries with a new request and places a second hold.

**How to prove it:** in traces, find downstream spans that end after their root request span ended, and count fund holds with no matching completed payment.

**2. Production architectural fix**

1. **One absolute deadline, set at the edge.** The API computes `deadline = arrival + 1.9 s` (a 100 ms reserve to answer in time) and passes the **remaining budget in milliseconds** on every hop, for example in a header such as `x-request-budget-ms` (name illustrative). Relative budgets avoid clock skew between hosts.
2. **Every hop derives its token from the budget.** Link `HttpContext.RequestAborted` with a token that cancels after the remaining budget minus a local reserve. Pass that token to every `HttpClient`, database and SDK call.
3. **Make the resilience handler obey the budget.** Override the defaults for this path: total timeout no larger than the API budget, attempt timeouts set from each dependency's measured p99, and retries only when the remaining budget exceeds the next attempt's expected duration. A retry that cannot finish in time is pure waste.
4. **Fail fast on arrival.** A hop that receives less budget than its p50 rejects at once with a "deadline exceeded" error, doing no work.
5. **gRPC hops do it for free.** gRPC has first-class deadlines, and the gRPC client factory's `EnableCallContextPropagation` passes the deadline and cancellation token to child calls.
6. **Split the budget from measurements, not wishes.** Example split of 1.9 s across five sequential hops (illustrative): auth 100 ms, FX 250 ms, limits 200 ms, hold 400 ms, posting 600 ms, leaving 350 ms of slack for queueing. Each team's p99 must sit inside its slice; that is the latency contract.
7. **Make holds safe to abandon.**
   - Every hold carries the idempotency key of the payment and an expiry (for example 120 s, illustrative).
   - On cancellation, the API writes a "release hold" command through an outbox, so release happens even if the API crashes.
   - A client retry with the same idempotency key finds the existing hold instead of creating a second one.
   - The 504 response tells the client the outcome is unknown and gives a status URL.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Payments API
    participant F as FX service
    participant H as Hold service
    C->>A: POST payment, idempotency key K
    A->>F: budget 1,800 ms
    F-->>A: rate after 1,500 ms
    A->>H: budget 300 ms
    H-->>A: hold placed, expires in 120 s
    Note over A: budget gone at 1.9 s
    A-->>C: 504 outcome unknown, status URL
    A->>H: release hold K via outbox
```

```csharp
// shape only - check the current docs
var budgetMs = int.Parse(ctx.Request.Headers["x-request-budget-ms"]);
using var cts = CancellationTokenSource
    .CreateLinkedTokenSource(ctx.RequestAborted);
cts.CancelAfter(TimeSpan.FromMilliseconds(budgetMs - 50));
// pass cts.Token to every call; forward remaining budget
```

**3. Key trade-offs**

- **Budget plumbing** needs every team and SDK to honour a token; one hop that ignores it breaks the chain. Check it in CI (see [Q75](#perf-m02/h-q75-seventy-services-and-four-resilience-libraries-disagree)).
- **Fewer retries** inside the budget mean more visible errors, but each error is honest and cheap.
- **Hold expiry** frees funds automatically but needs a reconciliation job for edge cases.

**Where this stops working:** an operation that cannot be cancelled once started, such as a message already sent to a card scheme, needs a different contract: accept asynchronously and return 202 with a status URL, rather than pretending it fits in 2 s.

**Edge cases and exceptions:**

- **A budget header you did not set.** A caller can send `x-request-budget-ms: 600000`, or garbage that makes `int.Parse` throw. The edge overwrites it; each hop takes the smaller of the received budget and its own maximum, defaulting when it is missing or invalid.
- **Time spent waiting before the handler runs.** The budget starts when the handler reads the header, so 200 ms in the accept queue under load is invisible. Stamp arrival at the ingress proxy and subtract it.
- **Release can beat the hold.** If cancellation fires while the hold call is in flight, the release can arrive first and find nothing. Make release a tombstone keyed by K, so a later hold for K is refused; expiry is the backstop.

#### Follow-up question and quick answer

> **Follow-up:** Should the FX service stop work the moment the token fires, even mid-database transaction?
>
> **Quick answer:** Yes for reads and anything uncommitted: roll back and return. Once a write commits, the deadline does not undo it; the caller relies on idempotency and compensation, not on cancellation.

> 🔗 **Go deeper:** [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [Q410. WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call) · [Q243. Per-attempt timeouts that duplicate transfer POSTs](#sa-m05/h-q243-per-attempt-timeouts-that-duplicate-transfer-posts)

### Q72. Hedging search requests against a 900 ms tail

> **Scenario.** A marketplace's product search fans out to 60 index shards. Its p50 is 40 ms, but p99 is 900 ms, because at any moment one shard is usually in a long garbage-collection pause. An engineer proposes hedging: send a duplicate shard request after 120 ms, the 95th percentile. How much extra load does that add, when does hedging make a tail worse instead of better, and how do you cap it so a slow-because-overloaded shard is not hit twice?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** Search asks 60 machines at once and waits for the slowest. Usually one is briefly frozen tidying its memory, so some searches take almost a second, and waiting shoppers start to leave.

**The everyday analogy:** Sixty friends meet at a cricket ground and cannot sit until the last is through the gates; one is always stuck at a gate whose scanner is rebooting. Hedging is texting that friend a spare ticket after two minutes to use another gate. Where the analogy breaks: at the ground you can see which gate is jammed, but a hedging client sees only time passing, so it cannot tell a frozen gate from a packed stadium.

#### Architectural answer

**1. Root cause / core challenge**

Fan-out turns a rare shard delay into a common query delay. A query waits for the slowest of 60 shards. If each shard request exceeds 120 ms 5% of the time, independently:

- P(at least one of 60 is slow) = 1 − 0.95^60 = about **95%**.

So almost every query has a straggler, and when that straggler is in a GC pause lasting most of a second, the query's p99 is 900 ms.

**Extra load from hedging at p95:**

- Per shard: about 5% more requests, because only the slowest 5% trigger a duplicate.
- Per query: 60 × 0.05 = 3 hedges on average.
- That holds only if the losing request is **cancelled** when the winner returns; otherwise the duplicates keep consuming shard time.

The published evidence is strong when the conditions hold. "The Tail at Scale" (Communications of the ACM, 2013) reports that hedging after a 10 ms delay cut the 99.9th percentile for a 1,000-key read from 1,800 ms to 74 ms, with only about 2% more requests.

**The conditions** are the whole question: hedging works when slowness is **uncorrelated and local** (a GC pause on one replica) and fails when slowness is **load** (the whole shard set is busy).

**How to prove which you have:** correlate slow shard responses with GC pause events on that replica. If slow responses line up with pauses and other replicas of the same shard are fast at that moment, hedging will help.

**2. Production architectural fix**

1. **Hedge to a different replica, never the same one.** A duplicate sent through the same load-balancer path may land on the paused node. The .NET standard hedging handler hedges the original URL by default with a 2 s delay; configure routing so the hedge picks another replica of the same shard.
2. **Make the delay adaptive.** Use a rolling per-shard p95, not a fixed 120 ms. Under load, a fixed threshold silently becomes the p50, and the hedge rate jumps from 5% to 50%.
3. **A hedge budget.** Cap hedges at, for example, 5% of primary requests per client with a token bucket (illustrative). When tokens run out, no hedges. gRPC's hedging policy pairs with retry throttling for exactly this.
4. **Respect server pushback.** A shard that is shedding or has a deep queue returns a signal (a 429, a header, or gRPC pushback); the client stops hedging to that shard. This is the guard against hitting a slow-because-overloaded shard twice.
5. **Cancel the loser.** On the first response, cancel the other. Better still, use tied requests: both replicas queue the request, and whichever starts first tells the other to drop it.
6. **Fix the cause too.** Tune the heap and GC settings, or let a replica signal "pausing" so the balancer routes around it. Hedging hides GC; it does not remove it.
7. **Prove it.** Turn hedging on for 1% of traffic, compare query p99, shard QPS and shard CPU against control, then ramp. Re-run at 1.5x peak load: the hedge rate must stay near the budget.

**When hedging makes the tail worse:**

- Whole-cluster slowness: every request crosses p95, hedges double the load, and latency spirals (a metastable loop).
- Only one replica per shard.
- A delay set too low (near p50), which nearly doubles load at all times.
- Non-idempotent or expensive requests.

**3. Key trade-offs**

| Setting | Gain | Cost |
|---|---|---|
| Delay at p95 | About 5% extra load | Tail cut only beyond p95 |
| Delay at p90 | Deeper tail cut | About 10% extra load |
| Tied requests | Near-zero wasted work | Replica-to-replica cancellation to build |

**Where this stops working:** once the shard tier runs hot (above roughly 70-80% utilisation, illustrative), queueing makes slowness correlated, and the right fix is more replicas or fewer shards per query, not more hedging.

**Edge cases and exceptions:**

- **Replicas that disagree.** Two replicas can sit at different index versions, so page 2 may show duplicates or gaps. Pin a query to an index snapshot, or de-duplicate product IDs when merging.
- **Cancellation that the shard ignores.** Cancelling the loser stops the client waiting; the shard stops only if it checks. Measure shard CPU in the 1% experiment, not just request counts.
- **Replicas that pause together.** Replicas with the same start time, heap and traffic can collect garbage in step, so the hedge lands on a paused node too. Stagger restarts and check pause correlation across replicas.

#### Follow-up question and quick answer

> **Follow-up:** Could you return partial results instead of hedging?
>
> **Quick answer:** Yes, and for search it is often better: answer at 150 ms from the 59 shards that replied, and mark the result as possibly incomplete. Combine both: hedge first, then cut off at the deadline.

> 🔗 **Go deeper:** [Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency) · [Pattern: Hedging](#dp-resilience/h-pattern-hedging) · [Q97. Feed outage that outlived its 90-second trigger](#perf-m02/h-q97-feed-outage-that-outlived-its-90-second-trigger)

### Q73. Default breaker settings trip on deliberate shedding

> **Scenario.** A social feed service calls a ranking model at 20,000 RPS through the .NET standard resilience handler, whose breaker defaults are a 10% failure ratio, 100 minimum calls, a 30-second sampling window and a 5-second break. Under load, the ranking service deliberately sheds 12% of requests with 429s, the breaker trips every few minutes, and each break sends every user to the chronological fallback feed, cutting engagement by 7%. Should shedding count as failure, and how do you tune the breaker for this dependency?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** The ranking service says "too busy, skip this one" to 12% of requests. The feed treats that as broken, switches every user to a plain timeline for five seconds at a time, and engagement falls 7%.

**The everyday analogy:** A popular chaat stall at a mela tells one customer in eight "come back in a minute". The manager decides it is broken and shuts it to everyone for five minutes, again and again. Where the analogy breaks: the manager could walk over and look, but a breaker sees only status codes, so the 429-versus-503 contract is its only way to tell busy from broken.

#### Architectural answer

**1. Root cause / core challenge**

The scenario's defaults match Learn. The detail that matters is what the breaker counts: the standard handler's retry and breaker both handle HTTP 500 and above, **408 and 429**, plus `HttpRequestException` and `TimeoutRejectedException`. So every deliberate shed counts as a failure.

The arithmetic:

- 20,000 RPS × 30 s = 600,000 calls per window, far above the 100-call minimum.
- 12% shed is above the 10% ratio, so the breaker opens.
- Each 5 s break sends 20,000 × 5 = **100,000 requests** to the chronological feed, although 88% of them would have been ranked.

Two loops make it worse:

- **Retries amplify the shed.** The same handler retries 429s up to three times. Retrying shed requests raises the load on a service that is shedding precisely because it is overloaded, so it sheds more.
- **Breaker cycling.** When the break ends, all callers return at once; the ranking service, still busy, sheds again, and the breaker trips again.

A 429 is a **healthy** dependency protecting itself. A breaker exists for a **sick** dependency. Treating one as the other turns a 12% partial degradation into a 100% one.

**How to prove it:** plot breaker state changes against the ranking service's 429 rate and its 5xx rate. Breaks will line up with 429 peaks while 5xx stays near zero.

**2. Production architectural fix**

1. **Exclude 429 from the breaker.** The breaker counts 5xx, timeouts and connection failures only.
2. **Do not retry 429 here.** A ranked feed is worth something only now. At most, retry once if `Retry-After` fits inside the remaining request budget.
3. **Degrade per request, not per break.** A shed request gets a fallback for that one user, so 12% of users degrade, not all.
4. **Use a better fallback than chronological.** In order: a cached ranked feed for this user (for example up to 10 minutes old, illustrative), then a lighter ranking model, then chronological. Measure engagement for each; cached ranking usually loses far less than 7%.
5. **Tune the breaker for real sickness.** Example (illustrative): failure ratio 50%, sampling 10 s, minimum throughput 500, break 5 s. At 20,000 RPS, a dead ranking service still trips it within seconds, but normal noise never does.
6. **Client-side adaptive throttling.** Track the ratio of accepted to attempted calls over a short window and reject locally, with the fallback, in proportion to recent rejections. This stops sending requests the ranking service will shed anyway, and it needs no breaker.
7. **Shed by value, together.** Pass the user's criticality (for example active session versus background refresh) so the ranking service sheds background refreshes first.

```csharp
// shape only - check the current docs
builder.AddStandardResilienceHandler(o =>
{
    o.CircuitBreaker.FailureRatio = 0.5;
    o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(10);
    // sampling must be at least twice the attempt timeout (default 10 s)
    o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(2); // illustrative
    o.CircuitBreaker.MinimumThroughput = 500;
    o.CircuitBreaker.ShouldHandle = a => ValueTask.FromResult(
        a.Outcome.Exception is not null ||
        (int?)a.Outcome.Result?.StatusCode >= 500);
    o.Retry.ShouldHandle = a => ValueTask.FromResult(
        a.Outcome.Exception is HttpRequestException);
});
```

**Metrics that prove it:** share of feed requests served ranked (fresh), ranked (cached) and chronological; breaker opens per day (target near zero); ranking 429 rate; engagement by fallback type.

**3. Key trade-offs**

- **Ignoring 429 in the breaker** means you rely on the dependency's own shedding being correct; if it sheds 90%, you need the adaptive throttle as backstop.
- **Cached ranked feeds** cost memory and can show slightly stale items.
- **A higher failure ratio** detects real outages a little later, by seconds at this volume.

**Where this stops working:** if the ranking service sheds with 503 or times out instead of returning 429, the client cannot tell shedding from sickness; fix the contract first, or count only timeouts and connection failures.

**Edge cases and exceptions:**

- **Not every 429 is shedding.** A gateway in front of ranking may send 429 because *your* client used up its quota: "over your contract", not "overloaded". Ask for a reason header and treat quota 429s as a capacity request.
- **`Retry-After` in two shapes.** It can be seconds or an HTTP date; code that parses only seconds ignores a date. Parse both, and use your own backoff when absent.
- **Breaker state is per process.** A quiet pod at 40 RPS (illustrative) makes 400 calls per 10 s window, below a minimum throughput of 500, so it never trips, even on a dead ranker. Size the minimum from per-pod traffic, not fleet traffic.

#### Follow-up question and quick answer

> **Follow-up:** What if the ranking service's 429s come with `Retry-After: 30`?
>
> **Quick answer:** Treat it as a rate signal, not a per-request instruction: lower your send rate for that window and serve fallbacks. Thirty seconds is longer than any feed request's budget, so retrying after it is pointless.

> 🔗 **Go deeper:** [Pattern: Circuit breaker](#dp-resilience/h-pattern-circuit-breaker) · [Q236. Circuit breaker for a slow odds validator](#sa-m05/h-q236-circuit-breaker-for-a-slow-odds-validator) · [Q78. Adaptive concurrency limits for 300 services](#perf-m02/h-q78-adaptive-concurrency-limits-for-300-services)

### Q74. One member firm algorithm starves every other member

> **Scenario.** A market operator's order-entry gateway serves 400 member firms through one pool of 2,000 concurrent request slots. At the open, one member's algorithm sends 30,000 orders a second, and order-acknowledgement p99 for every other member rises from 3 ms to 1.9 s. The regulator expects fair and non-discriminatory access. Do you isolate by member, by member class or by message type, how do you size each compartment, and what evidence shows the regulator that no member can degrade another?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** At the open, one firm's algorithm flooded the exchange's front door, and every other firm's orders slowed from 3 milliseconds to nearly 2 seconds. For an exchange that breaks the rule of fair access, not just a latency target.

**The everyday analogy:** A bank branch has one queue, and a business arrives with ten thousand cheques. A well-run branch limits items per visit, keeps a never-queued desk for stopping cheques, and gives businesses their own windows with identical rules. Where the analogy breaks: a teller's extra minute harms nobody, but acknowledgement time is what an exchange sells, so milliseconds of unequal queueing are a real disadvantage.

#### Architectural answer

**1. Root cause / core challenge**

The slot count is not the bottleneck. By Little's law, 2,000 slots at 3 ms supports about 667,000 acknowledgements a second. The real limit is the matching engine's service rate. Once one member pushes the engine past it, slots fill with orders waiting for the engine, and a single shared FIFO makes every member wait behind the flood. A 1.9 s p99 is queueing, not processing.

So the pool gives the flooding member a share of the venue **proportional to its sending rate**. That is the opposite of fair access.

The regulatory frame matters. Under MiFID II, RTS 7 Article 18 requires trading venues to have order-throttling arrangements, including limits on orders per second over pre-defined intervals, and addresses equal treatment among members where a throttle is not directed at an individual member (check the current text; RTS 7 amendments are in progress).

**How to prove it:** per member, chart orders submitted, orders admitted, and acknowledgement latency, all by millisecond around the open. One member's submit curve will match everyone's latency curve.

**2. Production architectural fix**

Use all three isolation axes, each for a different job:

1. **By message type: risk-reducing messages never wait.** Cancels, mass-cancels and kill-switch messages get a reserved lane, for example 10% of slots (illustrative), served before new orders. A member trying to pull its quotes in a fast market must never queue behind another member's new orders.
2. **By member: a published per-session throttle.** Each member session has an orders-per-second limit at the gateway, enforced with a token bucket and a small burst allowance. Excess orders are rejected at once with a throttle reject code, never queued. This bounds any one member's impact by construction.
3. **By member class: entitlements set by role.** Market makers with quoting obligations get higher limits than order-routing brokers, and every member of a class gets the **same** parameters. Fairness here means same rules for the same class, published in the rulebook.
4. **Fair queuing into the engine.** Admitted orders go into per-member queues served by deficit round robin, so a member bursting within its limit queues behind **its own** orders only.
5. **Size the compartments from the engine, not the slots.**
   - Engine capacity at the open, for example 60,000 orders a second, run at 80% target = 48,000 (illustrative).
   - Reserve 10% for the cancel lane: 4,800.
   - Split the remaining 43,200 by class weight, then equally within a class. Unused capacity is lent out (work-conserving), but no member may exceed, say, 2x its entitlement, so lending cannot rebuild the flood.

```mermaid
flowchart LR
    M1["Member sessions"] --> T["Per-session throttle<br/>token bucket, reject excess"]
    T --> CL["Cancel lane<br/>reserved, served first"]
    T --> NQ["Per-member queues<br/>new orders"]
    NQ --> DRR["Deficit round robin<br/>class weights"]
    CL --> ME["Matching engine"]
    DRR --> ME
```

**Evidence for the regulator:**

- The throttle parameters per class, published to members and versioned under change control.
- Daily reports per member: orders submitted, throttled, admitted, and acknowledgement p50, p99 and p99.9.
- A recurring "noisy member" test in the conformance environment: replay a recorded open at 2x volume while one test member floods at 10x its limit. The pass rule: every other member's acknowledgement p99 stays within, for example, 1 ms of baseline (illustrative).
- Member-visible throttle counters, so a member can check its own treatment.

**Who decides.** The venue's market operations and risk committee set the parameters; compliance owns the regulator dialogue; changes go through member notice periods. Success is the noisy-member test passing every release and no cross-member latency correlation at the open.

**3. Key trade-offs**

| Axis | Gain | Cost |
|---|---|---|
| Per member | Hard isolation | 400 compartments; idle capacity unless lent |
| Per class | Simple, equal treatment | Two members of a class can still collide |
| Per message type | Risk reduction protected | Lane sizing to review |

**Where this stops working:** if the matching engine itself is single-threaded per instrument, one member concentrating on one hot instrument still slows that book for others; you need per-instrument limits as well as per-member limits.

**Edge cases and exceptions:**

- **Many sessions, one member.** Twenty sessions multiply a per-session limit. Also enforce a limit per member ID across sessions.
- **The cancel lane as a side door.** A first-served lane invites cancel-replace loops. Count an amend as a new order, and cap each member's share of the lane.
- **Escalation with side effects.** If repeated breaches end in disconnection, cancel-on-disconnect can pull all of a member's resting quotes in a fast market. Publish the steps (reject, warn, disconnect) and what each does to orders.

#### Follow-up question and quick answer

> **Follow-up:** The flooding member says rejecting its orders is discriminatory. How do you respond?
>
> **Quick answer:** The throttle is the same published limit for every member of its class, applied the same way, and the member sees its own counters. Unlimited access for one member is what discriminated against the other 399.

> 🔗 **Go deeper:** [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [Q69. Twelve business lines share one scheme rate cap](#perf-m02/h-q69-twelve-business-lines-share-one-scheme-rate-cap)

### Q75. Seventy services and four resilience libraries disagree

> **Scenario.** An online retailer's 70 services use four different resilience libraries with whatever timeout and retry values each team chose. A review of last year's severity-1 incidents finds that 60% involved a caller whose timeout was shorter than its dependency's own timeout or retry chain, so work continued after the caller gave up. How do you set an enterprise timeout-budget standard, decide what belongs in the mesh and what in the libraries, and check it automatically in CI and in chaos tests?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** Seventy services each picked their own time limits, so callers often gave up while the work they started ran on. Most of last year's worst outages came from that mismatch, invisible from any one team's settings.

**The everyday analogy:** A builder promises handover on Friday. The plumber promised Thursday, but the plumber's supplier ships "within seven working days" and tries twice. Each promise looks reasonable; together they cannot be kept. Where the analogy breaks: a building contract can be renegotiated, but a missed request deadline usually means the customer has gone, or retried and doubled the work.

#### Architectural answer

**1. Root cause / core challenge**

Timeouts are a property of the **call graph**, but each team set them on one edge. The failure the review found is an inversion: caller A gives up after 2 s, while its dependency B may legitimately run for 1 + 3 attempts × 10 s. The work goes on, holds capacity, and A's own retry sends more.

Hidden layers make it worse:

- Istio retries HTTP requests **twice by default**, and its HTTP timeout is disabled by default.
- A library with three retries behind a mesh with two retries means 4 × 3 = 12 attempts per call. Two such hops deep is 144.

So nobody can read the real worst case from any single config file.

**The invariant you want** is simple to state: for every edge A to B, B's worst case, including all its retries and its own downstream calls, must finish before A's timeout for that call, minus a margin.

**How to prove the 60% finding repeats:** in traces, count child spans that end after their parent ended ("orphan work"), per edge.

**2. Production architectural fix**

1. **The standard: deadlines, not guesses.**
   - Every request carries a remaining budget from the edge (see [Q71](#perf-m02/h-q71-downstream-work-outlives-a-2-second-payment-deadline)). A hop never waits longer than the budget it received.
   - Retries happen at **one** layer only, and only if the remaining budget fits another attempt.
   - Three named profiles replace free-form values: `interactive-read`, `interactive-write` (no automatic retry unless idempotent) and `batch`.
2. **Mesh versus library: split by what each can know.**
   - **Mesh owns transport:** mTLS, connect timeout, outlier detection, and retries only on `connect-failure` and `refused-stream`, which never reached the application. Set the default HTTP retry policy accordingly.
   - **Library owns meaning:** per-call deadline, idempotency-aware retries, breaker with a business fallback. Only the code knows whether a POST is safe to repeat.
3. **One library, four adapters.** The platform team ships one resilience package built on the .NET resilience stack, with the profiles baked in. Teams on the other libraries get thin adapters that read the same profile config, and a deadline to migrate.
4. **Declare the graph.** Each service's repo has a dependency manifest: callee, profile, timeout. CI joins all manifests with the mesh config, computes each edge's worst case, and fails the build on an inversion or a double retry layer.
5. **Check at runtime with traces.** A daily query flags orphan work per edge:

```kusto
// shape only - check table and column names
AppDependencies
| where TimeGenerated > ago(1d)
| project DepId = Id, Caller = AppRoleName, Target,
    DepEnd = TimeGenerated + DurationMs * 1ms
| join kind=inner (AppRequests
    | project ParentId, Callee = AppRoleName,
        ReqEnd = TimeGenerated + DurationMs * 1ms)
  on $left.DepId == $right.ParentId
| where ReqEnd > DepEnd + 100ms
| summarize Orphans = count() by Caller, Callee
```

6. **Chaos tests that target the invariant.** Inject latency with Istio fault injection, or Chaos Studio where its AKS faults fit your cluster (check which are GA), on one dependency at a time, at 1.5x its p99 and at 10x. Pass rule: no orphan spans, and the caller's error appears within its budget.

**Rollout and governance.** The architecture board owns the standard; the platform team owns the library and the CI check. Phase 1: the 15 services on the checkout path, with the CI check in warn mode. Phase 2: enforce for those, warn for the rest. Phase 3: all 70. Success: zero inversions in CI, orphan-work ratio per edge, and the share of severity-1 incidents involving timeouts, against last year's 60%.

**3. Key trade-offs**

- **Library-owned retries** need code changes, but only the code knows idempotency.
- **Turning off mesh retries** loses free protection against some transient faults; keeping connect-failure retries keeps most of it.
- **Manifests** can drift from code; the trace check catches what CI misses.
- **One library** reduces choice; adapters buy time for teams on other stacks.

**Where this stops working:** asynchronous hops (queues, events) have no caller waiting, so a timeout budget does not apply; they need message deadlines and expiry instead.

**Edge cases and exceptions:**

- **Streams have no single response time.** Server-sent events, gRPC streams and WebSockets stay open by design, so CI flags each as an inversion. Give them a profile with idle timeouts and heartbeats.
- **Parallel versus sequential calls.** A hop's worst case sums sequential calls but takes the maximum of parallel ones. Record the call shape in the manifest, or the budget is wrong.
- **Sampling hides orphans.** With four libraries sampling independently, the join loses child spans and orphan counts read low. Make parent-based sampling part of the standard.

#### Follow-up question and quick answer

> **Follow-up:** Why not put all timeouts and retries in the mesh, so teams need no library at all?
>
> **Quick answer:** The mesh cannot see deadlines inside a request's work, cannot tell an idempotent POST from a payment, and cannot run a business fallback. It is the right place for transport faults, the wrong place for meaning.

> 🔗 **Go deeper:** [Where each strategy lives: client, server, gateway or mesh](#dp-resilience/h-where-each-strategy-lives-client-server-gateway-or-mesh) · [Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit) · [Q239. Retry amplification across five layers](#sa-m05/h-q239-retry-amplification-across-five-layers)

### Q76. Hidden SDK retries turn throttling into 28-second checkouts

> **Scenario.** During a flash sale, a checkout service exhausts the provisioned RU/s on its Cosmos DB cart container. The Cosmos DB .NET SDK retries rate-limited requests up to nine times by default, and the team's own three-attempt retry policy wraps each SDK call, so throttling surfaces as slowness, not errors: checkout p99 climbs to 28 s and abandonment triples. How do you make throttling fail fast and visibly, and when is it right to retry a 429 at all?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** When the cart database hit its capacity limit, the software quietly retried instead of saying "busy". Shoppers stared at a spinner for up to 28 seconds, three times as many gave up, and no error alarm fired.

**The everyday analogy:** Office lifts at 9 a.m.: your colleague's rule is "if a lift is full, wait for nine more, and repeat the whole thing three times". You arrive twenty minutes late, and nobody learns the lifts were the problem. Better: one full lift, then the stairs, and a note to facilities. Where the analogy breaks: Cosmos DB throughput is split by partition, so one busy floor (a hot partition) can stall while other lifts run empty.

#### Architectural answer

**1. Root cause / core challenge**

The scenario's default is right. `MaxRetryAttemptsOnRateLimitedRequests` defaults to **9**, so a throttled request is sent up to 10 times, and `MaxRetryWaitTimeOnRateLimitedRequests` defaults to **30 s** of cumulative waiting. Wrapped in the team's three attempts, one call may wait up to about 90 s before an error surfaces.

The effect is worse than slowness:

- **Throttling is invisible.** The SDK absorbs the 429s, so the application logs only long durations. No alert on errors fires.
- **Retries keep the container saturated.** Each retry spends more RU/s, so the queue never drains during the sale.
- **Held resources spread the damage.** By Little's law, checkout requests that used to take 100 ms now hold threads and connections for 28 s: 280 times the concurrency at the same arrival rate, and everything else in the service slows down.

**How to prove it:** Cosmos DB metrics show Total Requests split by status code with many 429s, and Normalized RU Consumption at 100%, possibly on one partition key range only. SDK diagnostics on slow calls show the retry count and the time spent waiting.

**2. Production architectural fix**

1. **Now: one retry owner, short waits.** For the interactive client, set `MaxRetryAttemptsOnRateLimitedRequests` to 1 or 2 and `MaxRetryWaitTimeOnRateLimitedRequests` to about 1 s (illustrative). Remove 429 from the outer policy, so the outer layer never retries a throttled call.
2. **Separate clients per workload.** A singleton `CosmosClient` per workload class: interactive (short retries) and batch (keep the generous defaults, since a background job can wait).
3. **Fail fast, visibly, and kindly.** Surface a 429 as a typed "busy" error, count it, alert on it, and give the shopper something useful: keep the cart change in local state and retry in the background, or show "busy, try again" within a second instead of a 28 s spinner.
4. **Fix capacity.** Check whether the throttling is global or one hot partition:
   - Global: autoscale with a higher maximum before the sale, or provision ahead of the drop.
   - Hot partition: the key design is the problem, and more RU/s barely helps.
5. **Protect checkout from its neighbours.** Priority-based execution is GA (since November 2025): when consumption passes provisioned RU/s, Low requests are throttled first. Mark cart and checkout operations High and anything else on the container Low. It is best-effort and reserves nothing, so it complements capacity rather than replacing it.

```csharp
// shape only - check the current docs
var interactive = new CosmosClient(endpoint, credential,
    new CosmosClientOptions {
        MaxRetryAttemptsOnRateLimitedRequests = 2,
        MaxRetryWaitTimeOnRateLimitedRequests =
            TimeSpan.FromSeconds(1),
        PriorityLevel = PriorityLevel.High });
```

**When is it right to retry a 429?** Only when all four hold:

- The service's retry hint is short, and the wait fits inside the request's remaining deadline.
- The operation is idempotent, or uses an idempotency key.
- The throttling is a burst, not a sustained state. A steady, high 429 rate is a capacity problem that retries make worse.
- Exactly one layer is retrying.

Batch and background work meets these easily; an interactive checkout rarely does beyond one quick retry.

**Metrics that prove it improved:** checkout p99 during the next sale, 429 count visible on the dashboard, SDK retry count per request near zero for interactive calls, and abandonment rate.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Short SDK retries | Fast, visible failure | More errors shown to callers |
| More RU/s or autoscale ceiling | Fewer 429s | Spend during the sale |
| Priority-based execution | Checkout served first | Best-effort; lower priorities starve |

**Where this stops working:** if one hot logical partition is the limit, no retry setting or extra RU/s fixes it; you must change the partition key or spread the hot item's writes.

**Edge cases and exceptions:**

- **The background retry that lands late.** A cart change retried later can overwrite a newer one. Send writes with the item's ETag, so a stale retry fails instead of winning.
- **Timeouts are not 429s.** A 429 means the write did not run; a timeout means it may have. An outer policy retrying timeouts can add a line twice, so use idempotent upserts keyed by line ID.
- **Raising RU/s is not always instant.** A large increase can need new physical partitions, created in the background over time (check the current docs). Raise the ceiling days before the sale.

#### Follow-up question and quick answer

> **Follow-up:** The team asks for the SDK's retries set to zero so their own policy decides everything. Good idea?
>
> **Quick answer:** It works if their policy honours the retry-after hint and the deadline, and retries only 429 once. Most home-grown policies do not, so prefer one short SDK retry and no outer retry on 429.

> 🔗 **Go deeper:** [Q665. Priority-based execution for batch and balance reads](#sa-m14/h-q665-priority-based-execution-for-batch-and-balance-reads) · [Q666. Low default priority throttles checkout first](#sa-m14/h-q666-low-default-priority-throttles-checkout-first) · [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm)

### Q77. Twelve gateway units disagree about a sick mainframe

> **Scenario.** A bank exposes mainframe account services through API Management, with 12 gateway units across three regions and a backend circuit breaker on each mainframe backend. Because each gateway instance trips its breaker on its own observations, some units keep sending traffic when a CICS region degrades, and the extra load burns MIPS the bank pays for by the hour. Where should breaker state live for a shared legacy dependency, and is a coordinated breaker worth its added latency and complexity?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** The mainframe got sick, but its twelve gateways each decided alone whether to stop sending traffic, so some kept hammering it. The bank pays for mainframe processing by use, so the confusion cost real money and slowed recovery.

**The everyday analogy:** Twelve lifeguards guard one beach with one dangerous current. Each closes only their stretch when they see swimmers struggling, so quiet stretches stay open. A coastguard tower watching the whole current should raise one red flag they all obey. Where the analogy breaks: a flag is seen instantly, but gateways read a cache a few seconds old, so for those seconds each acts on its own view.

#### Architectural answer

**1. Root cause / core challenge**

The behaviour is documented. Learn says API Management's backend circuit breaker rules are approximate: gateway instances don't synchronise and apply the rules from their own observations. A backend can also have only one breaker rule.

So with 12 units and a count-based rule, for example 10 failures in 1 minute per instance (illustrative):

- The estate needs up to 120 failures before every unit trips.
- A unit with little traffic may never reach 10 and keeps sending.
- A degrading CICS region often answers **slowly** rather than with errors. A rule built on status-code ranges does not see slowness until timeouts turn into errors (check how your rule counts backend timeouts).

Every request a degraded region accepts burns CPU, and every retry burns more. The cost model makes the timing matter: under traditional sub-capacity pricing, software charges follow the peak rolling four-hour average of MSUs; under consumption-based Tailored Fit Pricing, total consumption. Either way, load during a degradation is expensive.

The deeper issue: **the gateways are the wrong place to decide alone**. Each sees one-twelfth of the traffic; only the mainframe sees all of it.

**How to prove it:** align breaker trip times per gateway unit with CICS response time and MSU usage by minute. You will see units tripping minutes apart while MSU stays high.

**2. Production architectural fix**

Layer three protections, from authoritative to local:

1. **Admission at the dependency itself.** Put the real limit where all traffic meets: CICS transaction class limits (`MAXACTIVE`) and workload-manager goals, or a concurrency limit in the mainframe integration layer. This is the one place that sees the whole load, and it protects MIPS whatever the gateways do.
2. **A coordinated health signal, off the hot path.** A small controller reads CICS health every few seconds (response time, task count, MSU rate) and publishes a state: `healthy`, `degraded` or `open`, plus an estate-wide request budget.
   - Gateways read the state from an external Redis-compatible cache with `cache-lookup-value`, cached locally for a few seconds.
   - In `degraded`, each unit enforces `limit-concurrency` or a rate limit of budget ÷ 12; in `open`, it answers at once with 503 and a fallback (cached balance with an "as of" time, where the product allows).
   - The request path pays a local cache read, not a network hop per request.
3. **Keep the per-instance breakers as a fast backstop**, tuned to trip on a failure **ratio** that low-traffic units can reach.
4. **No retries into the mainframe from the gateway**, and none from clients on 503; retries are where MIPS goes to die.

```mermaid
flowchart LR
    CICS["CICS regions"] --> HC["Health controller<br/>reads CICS and MSU every 5 s"]
    HC --> RC["Shared state in Redis<br/>healthy, degraded, open"]
    RC --> GW["API Management<br/>12 gateway units, cached read"]
    GW --> ADM["Integration layer<br/>concurrency limit"]
    ADM --> CICS
```

**Is coordination worth it?** Compare per year (illustrative method): MSU consumed during degradations by traffic the gateways should have stopped, times the cost per MSU-hour, plus incident minutes, against the cost of the controller and cache. A coordinated **signal** adds a few seconds of reaction time and no per-request latency, so it usually pays. A coordinated **per-request breaker** (a shared store read on every call) adds a cross-region hop of tens of milliseconds and a new single point of failure, and rarely pays.

**Standard and governance.** A standard for shared legacy dependencies: each must have one admission controller at the dependency, a published capacity budget per consumer, and a health state that every gateway reads. The mainframe capacity owner and the API platform owner jointly own it; chargeback is in MSU per consuming channel. Success is MSU during degradations, time from degradation to estate-wide brownout, and failed customer calls.

**3. Key trade-offs**

- **Admission at the mainframe** is authoritative but needs mainframe-side change and skills.
- **Shared health state** adds a component to run, and a stale state must fail safe (treat as `degraded`).
- **Fallback balances** keep the app useful but must show their age.

**Where this stops working:** if the gateways also front non-mainframe backends with different failure modes, one estate-wide state is too coarse; publish a state per backend and per CICS region.

**Edge cases and exceptions:**

- **Recovery stampede.** Flipping from `open` to `healthy` sends all twelve units' traffic back at once, and the region trips again. Ramp the budget back in steps (for example 10%, 25%, 50%, 100%, illustrative).
- **The batch window looks like sickness.** Overnight batch legitimately raises response times, and a fixed threshold throttles online customers for it. Use workload-manager goal attainment, or thresholds per time window.
- **The controller goes blind.** If its telemetry flows through the sick system, the signal stops when you need it. Treat missing telemetry as `degraded`, and give operations a manual override.

#### Follow-up question and quick answer

> **Follow-up:** Why not route all traffic through one region's gateway so there is only one breaker?
>
> **Quick answer:** You would trade a breaker-coordination problem for a regional single point of failure and extra latency for two regions. Coordinate the signal, not the traffic.

> 🔗 **Go deeper:** [Q316. Slow region never trips the pool's breaker](#sa-m07/h-q316-slow-region-never-trips-the-pool-s-breaker) · [Pattern: Circuit breaker](#dp-resilience/h-pattern-circuit-breaker) · [Q101. A shared token service takes down 300 applications](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications)

### Q78. Adaptive concurrency limits for 300 services

> **Scenario.** A social platform's 300 services protect themselves with static rate limits and timeouts tuned by hand, and after each traffic shift a third of them are either throttling healthy traffic or letting overload through. The platform team proposes adaptive concurrency limits in the service mesh, which adjust each limit from measured latency, as the default. How do you evaluate the proposal, roll it out across teams without a fleet-wide incident, and measure whether it beats the static limits on tail latency and goodput?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** Three hundred services have hand-set limits that go stale whenever traffic shifts, so a third either turn away good customers or let too many in. The proposal: each service sets its own limit from how quickly it answers.

**The everyday analogy:** A theme-park ride operator lets more people into the queue line when riders move at the usual pace, and fewer when it slows, without knowing the day's attendance. Where the analogy breaks: the operator can see a coach party arriving, but the limiter sees only time, so a shift towards expensive requests looks exactly like overload.

#### Architectural answer

**1. Root cause / core challenge**

Static limits encode last quarter's capacity. A rate limit in requests per second is wrong as soon as the request mix, payload size or instance count changes. Concurrency is the better quantity: by Little's law, the right in-flight limit is throughput at the knee of the latency curve times latency at that point, and it moves whenever the service changes.

Adaptive concurrency measures this instead of guessing. Envoy's adaptive concurrency filter (gradient controller) works like this:

- It periodically measures a baseline latency, minRTT, by pinning concurrency to a minimum (3 by default) for a short window, with jitter so hosts do not measure at once.
- Each sampling window, it takes a latency percentile (sampleRTT) and computes a gradient: (minRTT + buffer) ÷ sampleRTT.
- New limit = gradient × old limit + headroom. Latency above the baseline shrinks the limit; latency near the baseline grows it.

**The risks a bar-raiser looks for:**

- **Latency is an ambiguous signal.** A service with cheap and expensive endpoints sees latency rise when the mix shifts, not only when it is overloaded, and throttles healthy traffic.
- **Measurement windows dip throughput.** While pinned to the minimum, excess requests are rejected; Envoy's docs suggest enabling retries for those 503s, but retries add load.
- **It fights the autoscaler.** The limiter keeps CPU moderate, so a CPU-based HPA never scales out, and the service stays at its limit.
- **Platform support.** On the AKS Istio add-on, `EnvoyFilter` is allowed but issues from it are outside the add-on's support scope, and the add-on may restrict filter types (check the current support policy). Istio has no first-class API for this filter.

**Worked example:** take a service whose minRTT is 20 ms with a 2 ms buffer, an old limit of 100 and a headroom of 7 (all illustrative). A busy window samples 44 ms: gradient = 22 ÷ 44 = 0.5, new limit 0.5 × 100 + 7 = 57. A calm window samples 21 ms: gradient about 1.05, limit about 112. Across the fleet, a third of 300 is about 100 services needing a manual change per shift; the limiter makes it window by window.

**2. Production architectural fix**

1. **Bench first, on goodput** (successful responses within the latency objective per second, not raw throughput). Pick 10 services covering the shapes: uniform cheap requests, bimodal endpoints, fan-out callers, batch-heavy. With Azure Load Testing, ramp each from 0.5x to 2x capacity and replay a traffic shift. Static and adaptive run side by side; the winner keeps goodput flat past saturation instead of collapsing, with lower admitted p99.
2. **Decide the enforcement point.** If the mesh route is unsupported on your platform, use an in-process adaptive limiter in the shared service library. Same algorithm, supported, and it can see endpoint cost classes.
3. **Shadow mode across the fleet.** Compute the adaptive limit and log "would reject" without rejecting, for two to four weeks. Flag services where shadow rejections exceed, say, 0.1% at normal load (illustrative): those are bimodal and need per-route limits.
4. **Canary by tier, never tier-0 first.** Enforce on low-criticality services, then the middle tiers, then the revenue path last. Each wave is gated on automated checks: goodput, error rate and p99 against the previous week; automatic rollback on regression.
5. **Guardrails on the algorithm.** A floor (never below, for example, 50% of the old static limit) and a ceiling, per-route limits for bimodal services, rejections returned as 503 with a no-retry hint, and mesh retries for them capped by budget.
6. **Fix the autoscaling interaction.** Scale on in-flight concurrency or rejection rate, not CPU alone, so a service at its limit grows.
7. **A kill switch per service**, by config, that reverts to the static limit in seconds.

**Measure it on the fleet.** Per traffic shift: goodput at peak, admitted p99 and p99.9, false rejections (rejections while CPU is below 60%, illustrative), minutes to adapt, and the number of manual limit changes per quarter. The proposal wins if goodput at 1.5x load improves and manual changes fall towards zero without raising p99 at normal load.

**Who decides.** The architecture board approves it as the default after the bench and shadow phases; teams may opt out with a written reason.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Mesh filter | No code change per team | Support boundary; ambiguous for mixed endpoints |
| Library limiter | Supported, route-aware | Library adoption across 300 services |
| Static limits | Predictable | Wrong after every traffic shift |

**Where this stops working:** when latency rises for reasons other than load (a slow downstream dependency, a cold cache), a latency-driven limiter cuts traffic to a service that has spare capacity; there, limit by downstream budgets or queue time instead.

**Edge cases and exceptions:**

- **Too few requests to measure.** A handful of requests per window gives a noisy sampleRTT, so the limit swings. Keep low-traffic services static, or lengthen their windows.
- **Long-lived streams count as concurrency.** Open streams make a service look permanently full. Exclude streaming routes and limit them by connection count.
- **A baseline taken while cold.** A cold pod measures an inflated minRTT, then admits too much once warm. Mark it ready only after warm-up.

#### Follow-up question and quick answer

> **Follow-up:** How does adaptive concurrency interact with the breaker defaults in [Q73](#perf-m02/h-q73-default-breaker-settings-trip-on-deliberate-shedding)?
>
> **Quick answer:** Badly if left alone: the limiter's rejections look like failures to callers' breakers, which trip and send everything to fallback. Callers must treat limiter rejections as shedding, not sickness.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Q75. Seventy services and four resilience libraries disagree](#perf-m02/h-q75-seventy-services-and-four-resilience-libraries-disagree) · [Bulkheads](#sd-resilience/h-bulkheads)

### Q79. Mobile send timeouts below server p99 double write load

> **Scenario.** A messaging app's mobile clients time out a message send after 5 s and retry at once. During evening peaks, the send path's server-side p99 is 6 s, so about 30% of sends are retried while the first attempt is still in flight. Writes to the message store double at the worst moment and users see duplicate messages. How do you align client timeouts with server percentiles, make sends idempotent cheaply, and shorten the server path so retries stop feeding the overload?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** Your phone gives up on a message after 5 seconds and quietly sends it again, but the first copy was only slow, not lost. On busy evenings almost a third of messages go out twice, the message store does double work at its weakest moment, and people see their own words repeated in the chat. It looks careless to users, and you pay twice for the same capacity.

**The everyday analogy:** A restaurant kitchen at Friday rush is taking 6 minutes a plate, but diners have been told to chase after 5. Each impatient diner orders again, the waiter writes a fresh ticket, and the kitchen cooks two identical curries, which slows every other table. Give each order a ticket number the diner keeps, and the chef simply says "already on the pass" to the repeat. Where the analogy breaks: a diner can glance at the kitchen and see the dish coming; a phone has no view of the server, so only the shared ID and a server deadline tell it what happened.

#### Architectural answer

**1. Root cause / core challenge**

The client timeout sits **inside** the server's latency distribution. If 30% of sends take longer than 5 s, the timeout is firing at roughly the server's p70, not at its tail. Three things follow:

- **The retry is not a replacement, it is extra work.** The first attempt is still running and usually succeeds, so each timed-out send produces two writes, two fan-outs and two push notifications. At 30% retried, writes rise to at least 1.3 per message, and a retry that also times out retries again.
- **The loop feeds itself.** By Little's law, requests in flight equal arrival rate times time in system. When send latency climbs from 1 s to 5 s at the same arrival rate, in-flight work rises five times. Retries add arrivals on top, which raises utilisation, which raises latency, which causes more timeouts. This is a retry storm, and it peaks exactly when the store is weakest.
- **Duplicates appear because the server mints the message ID**, so it cannot tell a retry from a new message.

**How to prove it:**

- Plot the server latency histogram for the send endpoint at peak, with a line at 5 s. The share of mass beyond it should match the client timeout rate.
- Count server requests that complete after the client has gone, and estimate duplicates by grouping writes on sender, conversation and body hash within 10 s.

**2. Production architectural fix**

1. **Stop the immediate retry (hours).** Push remote config: exponential back-off with full jitter (for example 1 s, 2 s, 4 s, illustrative), at most two retries, and a retry budget. The UI shows a "sending" clock, so users don't tap send again.
2. **Make the send idempotent at the cost of one write.** The client generates the message ID when the user taps send, as a time-ordered ID (UUIDv7 or ULID), and keeps it in a local outbox until acknowledged. Every retry reuses it. The server makes it the primary key within the conversation:
   - In Azure Cosmos DB, use `id = clientMessageId` with partition key `conversationId`. A duplicate create returns **409 Conflict**, which the server maps to success with the original server sequence number. No read-before-write, no separate idempotency table and no TTL to tune.
   - In SQL, a unique index on (conversation, client message ID) with insert-if-absent does the same.
   - Fan-out, push and recipient devices also dedupe on that ID, so a duplicate that slips through renders once.

```csharp
// shape only - check the current docs
try {
    await container.CreateItemAsync(msg,
        new PartitionKey(msg.ConversationId), cancellationToken: ct);
} catch (CosmosException e) when (e.StatusCode == HttpStatusCode.Conflict) {
    msg = await container.ReadItemAsync<Message>(msg.Id,
        new PartitionKey(msg.ConversationId), cancellationToken: ct);
}
return Accepted(msg.ServerSeq);
```

3. **Align the timeouts as a rule.** The server enforces a deadline below the client's: if it can't commit in, say, 2 s (illustrative), it fails fast with 503 and `Retry-After`. The client sends its remaining budget in a header, and the server skips expired work. The client timeout must exceed the server deadline plus a network allowance, so no client abandons work the server will still finish.
4. **Shorten the server path.** An acknowledgement should mean "durably accepted", not "delivered". Trace the 6-second p99; the usual culprits are synchronous fan-out to group members, a push-provider call and a hot conversation partition. Make send one write plus the ack, and run fan-out, push and indexing from the change feed. A p99 under 500 ms at peak (illustrative) puts the 5-second timeout ten times above the tail, so retries fall to the rate of real network failures.
5. **Shed before working.** When store throttling or queue depth crosses a threshold, reject early with 429 and `Retry-After`: a fast refusal is cheaper than a slow success that gets retried.
6. **Guardrails.** SLOs on writes per unique message (target 1.0) and the 409 rate; a release check fails if the client timeout is under three times the server p99.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Client-minted ID as primary key | Dedupe is free; works across reconnects | Clients must persist an outbox; old app versions need a server fallback |
| Ack at durable append | Send p99 drops by seconds | "Sent" no longer means "delivered"; needs delivered and read receipts |
| Server deadline plus fast 503 | Bounded work per request | Users see more explicit "retrying" states at peak |

**Where this stops working:** idempotency removes duplicates but not load. If the store is saturated by first attempts alone, 409s still cost a write each, and only shorter service time, more partitions or shedding will bring latency down.

**Edge cases and exceptions:**

- **The phone forgets the ID it minted.** A reinstall or cleared storage wipes the outbox before the ack, and the user resends under a new ID, which the server rightly treats as a new message. Keep the sender, conversation and body-hash check as a short-window fallback for this case, and flag a likely duplicate rather than silently dropping it.
- **Same ID, different body.** A client bug, or an edit made before the ack, sends the same ID with new text. Treating every 409 as success hands back the old text as if it were the new one. Compare a body hash on conflict and return a distinct error so the client can resolve it.

#### Follow-up question and quick answer

> **Follow-up:** Why not simply raise the client timeout to 30 s?
>
> **Quick answer:** It hides the queue rather than draining it: connections stay open, users stare at a spinner, and mobile networks drop long requests anyway, so you still need idempotent retries. Fix the server tail and the ID first; then a modest timeout is safe.

> 🔗 **Go deeper:** [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm) · [Q75. Seventy services and four resilience libraries disagree](#perf-m02/h-q75-seventy-services-and-four-resilience-libraries-disagree)

> **Mini-challenge:** A social app's comment button works like this: the phone times out after 3 s and retries twice, the API gateway retries 429s and 5xx twice, and the comment service's database SDK retries throttled calls three times. The gateway's breaker trips at a 10% failure ratio and counts 429s. During a cup final, the comment store sheds 15% of writes with 429s and its p99 reaches 4 s. Predict the worst case, then fix it.

<details><summary>Answer</summary>

Retries multiply across layers: 3 phone attempts × 3 gateway attempts × 4 SDK attempts = up to 36 store calls for one tap, all aimed at a store that is shedding because it is already overloaded ([Q76](#perf-m02/h-q76-hidden-sdk-retries-turn-throttling-into-28-second-checkouts)). The 3 s phone timeout sits inside a 4 s p99, so the first attempt often succeeds after the phone has given up, and a server-minted ID turns that into a duplicate comment ([Q79](#perf-m02/h-q79-mobile-send-timeouts-below-server-p99-double-write-load)). Meanwhile 15% shed is above the 10% ratio, so the breaker opens and fails every comment for the length of each break: a healthy dependency protecting itself is treated as a dead one ([Q73](#perf-m02/h-q73-default-breaker-settings-trip-on-deliberate-shedding)). The fix is one retry owner, the phone, with a client-generated comment ID, back-off with jitter and a timeout above the server p99. The gateway doesn't retry, the SDK gets one short retry, and the breaker counts only 5xx, timeouts and connection failures.

</details>

## Multi-tier caching and invalidation (Q80–Q88)

### Q80. Four stacked TTLs delay price changes 41 minutes

> **Scenario.** A global electronics retailer caches its catalogue at four tiers: Front Door for 20 minutes, an API Management response cache for 10, Azure Managed Redis for 10 and an in-process cache for 1. A price cut can take up to 41 minutes to reach every shopper, and 0.6% of orders now fail at payment because the basket price differs from the price shown. Explain how the TTLs stack, and decide which tiers should hold prices at all and how you invalidate the rest.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** When a price drops, some shoppers keep seeing the old price for up to 41 minutes, because four layers of caching each hold their own copy. The page shows one price, the basket charges another, and 0.6% of orders fail at payment. That is lost sales and irritated customers at exactly the moment a promotion should be winning them.

**The everyday analogy:** Picture a railway timetable change. Head office updates the master; a regional clerk recopies it every 10 minutes, the station master copies the regional sheet every minute, a platform assistant every 10, and the board at the gate is refreshed every 20. Each copier stamps the sheet with the time they copied it, not the time head office changed it, so a passenger can read a timetable 41 minutes out of date. Where the analogy breaks: a clerk could phone ahead when the timetable changes; a cache tier hears nothing unless you build the event that tells it.

#### Architectural answer

**1. Root cause / core challenge**

Each tier starts a **fresh** clock when it fills from the tier below, unaware of how old the data already is. Walk the worst case from the database outwards:

```text
t0     price changes in the database
t0+10  Redis copy (filled just before t0) expires
t0+11  in-process copy (filled from Redis) expires
t0+21  APIM response copy (filled from service) expires
t0+41  Front Door copy (filled from APIM) expires
```

So the worst case is the **sum**, 10 + 1 + 10 + 20 = 41 minutes. The tiers would only bound each other if each passed on the remaining lifetime, for example an `Age` header or a reduced `max-age`. APIM's `cache-store` keeps each entry for the `duration` its policy sets, and Front Door sets its lifetime from `s-maxage`, then `max-age`, then `Expires` on the response it receives, so in practice every hop restarts the clock.

The payment failures follow directly. The product page shows the price from one tier, while basket and payment read another, so two prices coexist for up to 41 minutes. The 0.6% is the share of orders placed inside those windows.

**How to prove it:** change the price of a canary SKU and poll each tier directly (Front Door, APIM, the service, Redis) every 30 s, logging a price version from each. Join basket and payment logs on the displayed and charged versions.

```mermaid
flowchart LR
    DB["Price database"] --> R["Azure Managed Redis<br/>10 min"]
    R --> L1["In-process cache<br/>1 min"]
    L1 --> AP["API Management<br/>response cache 10 min"]
    AP --> FD["Azure Front Door<br/>20 min"]
    FD --> S["Shopper sees price"]
    R --> B["Basket and payment<br/>read Redis"]
```

**2. Production architectural fix**

Decide per tier, by what each tier is good at:

1. **Front Door: hold product content, not prices.** Descriptions, specifications and images are slow-changing and expensive to render; keep them at the edge with a long `s-maxage`. Remove prices from the cached product response, or address them by version (step 4).
2. **API Management: drop the response cache for catalogue price operations.** It duplicates Redis, refreshes only on its fixed duration, and has no clean way to evict one SKU when a price event arrives (check the current docs for any per-entry removal you rely on). Keep APIM for policy and rate limiting.
3. **Redis: make it the single shared price cache, updated by events.** The pricing service publishes `PriceChanged` with a monotonic version. A consumer writes the new price and version to Redis within about a second. Writes carrying a lower version than the stored one are ignored, so out-of-order events cannot roll a price back.
4. **In-process: keep it, but invalidate it.** Each pod subscribes to an invalidation channel and evicts the SKU on `PriceChanged`. Cut the TTL to 30 s as a safety net for missed messages. The page fetches prices from a small endpoint, for example `/prices?skus=…`, that reads this L1 and Redis.
5. **Make payment tolerant of the residual window.** The displayed price carries a signed token (SKU, price, version, expiry of, say, 15 minutes). At payment, a lower current price is charged; a higher one within the token's life is honoured or shown to the shopper before the pay button, as commercial policy decides. A mismatch becomes a rule, not a failure.
6. **Schedule known changes.** Planned price cuts are published ahead with an effective-from time, so every tier holds both prices and switches on the clock with nothing to invalidate.
7. **Guardrail.** The canary SKU runs every 5 minutes in every region; alert if any tier serves an old version for more than 60 s. Track the payment mismatch rate as an SLO.

After the change, worst-case staleness is the L1 safety TTL, about 30 s, and typically under 2 s; the 0.6% should drop towards zero because the token absorbs what remains.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Prices out of edge and APIM caches | Staleness bounded by Redis and L1 | Price endpoint load moves to the service; size Redis and L1 for it |
| Event-driven Redis updates | Seconds, not minutes | A pipeline to run and monitor for lag |
| Signed price token | No hard failures at payment | Commercial must own the honour policy |

**Where this stops working:** with dynamic pricing that changes hot SKUs every few seconds, per-SKU invalidation chatter dominates; switch to version-in-key with very short TTLs, or stream prices to the page.

**Edge cases and exceptions:**

- **A new pod misses the event it was born during.** If it warms from Redis and only then subscribes to invalidations, a `PriceChanged` published in between is lost until the 30-second TTL. Subscribe first, then warm, and keep the higher version when the two race.
- **Prices hiding in content.** A description that says "now only 499", or a banner image with the price drawn on it, rides Front Door's long TTL and escapes the price endpoint entirely. Lint content for currency patterns and keep promotional prices out of cached copy and images.

#### Follow-up question and quick answer

> **Follow-up:** Last Black Friday the origin melted without edge caching. Can prices go back on Front Door?
>
> **Quick answer:** Yes, with a short `s-maxage` such as 30 s on a separate price route, so the worst case is 30 s plus the L1 window, not 41 minutes. Origin load is then about one fill per PoP per hot SKU every 30 s, which is small and predictable, and the price token absorbs the rest.

> 🔗 **Go deeper:** [Q152. Stale European prices after a successful purge](#sa-m04/h-q152-stale-european-prices-after-a-successful-purge) · [Q532. Missed pub/sub invalidation strands 150 L1 caches](#sa-m11/h-q532-missed-pub-sub-invalidation-strands-150-l1-caches) · [Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part)

### Q81. Caching 400 million timelines for 22 percent who log in

> **Scenario.** A social network precomputes every user's home timeline in Redis. Its 400 million accounts would need about 38 TB of memory, but only 22% of users open the app on a given day, and the rest of the cache is rarely read. Do you cache only active users' timelines and build the rest on read, tier memory by activity, or shrink each entry to post IDs, and what cold-start latency and hit ratio do you commit to for a returning user?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** The app keeps a ready-made feed in memory for every one of 400 million accounts, though fewer than a quarter open the app on any day. Most of that 38 TB is paid for, kept up to date and never read. The bill is memory and write capacity spent on people who aren't there.

**The everyday analogy:** A newspaper vendor prints a full, personalised edition for every flat in a 400-flat housing society and slides it under each door at dawn, although only 88 households read it. Worse, the same front-page story is reprinted in every edition. The sensible vendor keeps one copy of each story in the society reading room, hands each reader a slip of headlines, and only prints for flats where someone is home. Where the analogy breaks: an unread paper costs once and goes to recycling; an unread cached timeline costs memory every hour and a fan-out write for every new post, indefinitely.

#### Architectural answer

**1. Root cause / core challenge**

Do the division first: 38 TB over 400 million accounts is about **95 KB per timeline**. A timeline is a list of pointers, and 95 KB means each entry carries the post itself: text, author block, counts. The same popular post is copied into millions of timelines. Two separate wastes are stacked:

- **Duplication.** Post bodies are stored once per follower instead of once per post.
- **Cold memory.** 78% of timelines are not read on a given day, yet each is kept fully hydrated and kept up to date by fan-out on every new post.

The second waste also costs write capacity: every post fans out into timelines nobody will open today.

**How to prove it:** sample 10,000 keys and measure `MEMORY USAGE` split by field; compute the share of timeline reads that hit keys untouched for 7, 30 and 90 days; count fan-out writes per post that land on users inactive for 30 days.

**2. Production architectural fix**

Do all three options, in this order, because each shrinks the next one's problem.

1. **Shrink each entry to post IDs.** Store the newest 300 entries (to match the sizing used elsewhere in this Learning Lab) as packed 8-byte time-ordered IDs in one string value. Hydrate posts at read time from a separate post cache, where each post exists once and hot posts stay hot.

```text
per timeline: 300 IDs x 8 bytes   = about 2.4 KB
daily active: 400M x 22% = 88M users
88M x 2.4 KB raw                  = about 211 GB
x2 for keys, allocator, headroom  = about 420 GB
(illustrative planning factors)
```

   That is about 40 times smaller per entry (95 KB to 2.4 KB), and about 90 times smaller in total (38 TB to about 420 GB) once only daily active users are cached.
2. **Tier by activity.**
   - **Hot (opened in the last 7 days):** in-memory Azure Managed Redis. These users get fan-out on write.
   - **Warm (8 to 30 days):** the Flash Optimized tier fits this profile on paper. Learn says it keeps all keys in RAM and moves cold values to NVMe, and it suits read-heavy access concentrated on a subset of keys with values large relative to key names. Its sizes run from 250 GB to 4,500 GB, with the A2000 and A4500 SKUs in preview, and it doesn't support active geo-replication, so plan regions accordingly. Learn also says it suits write-heavy work poorly, so stop fan-out to warm users: on open, top up the stored snapshot by merging only posts newer than its watermark.
   - **Cold (over 30 days):** no stored timeline. Stop fanning out to them at all.

   About 20% of Azure Managed Redis memory is reserved for replication and buffers, so size on the usable figure.
3. **Build on read for cold users.** On open, read the user's follow list, fetch the latest post IDs for each followee from per-author recent-post lists (one pipelined batch across shards), and merge them. Celebrity accounts are already merged at read time in a hybrid fan-out, so the path exists.
4. **Pre-warm and return fast.** Build a timeline before sending that user a re-engagement push. For a cold build, merge only the first 20 posts, return them, and finish in the background.

**What you commit to (illustrative numbers, prove them in a load test):**

| Returning user | Commitment |
|---|---|
| Active in last 7 days | Timeline hit; feed p99 as today |
| 8 to 30 days | Warm-tier hit plus top-up merge; p99 plus about 30 ms |
| Over 30 days | Cold build; first page p99 under 300 ms |
| Session hit ratio | At least 97% of feed opens served from a stored timeline |

Measure it with a `timeline_source` tag (hot, warm, built) on every feed request, and plot p99 per source alongside the share of each.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| IDs plus post cache | About 40 times less memory per timeline | A hydration hop; the post cache becomes critical |
| Activity tiers | Memory follows usage | Tier moves and two cache products to run |
| Build on read | No memory or fan-out for dormant users | Slower first open; a merge path to keep fast |

**Where this stops working:** if a user follows thousands of very active accounts, a cold merge touches too many lists to meet the first-page target; keep a stored timeline for heavy followers regardless of activity, or cap the merge to the most recently active followees.

**Edge cases and exceptions:**

- **The returning-user race.** A dormant user opens the app, you build their timeline, and only then re-enrol them in fan-out; a post published in that gap lands in neither. Enrol first, then build, and dedupe the merge by post ID.
- **A re-engagement campaign wakes millions at once.** Pushing tens of millions of dormant users in one burst (illustrative) turns cold builds into a stampede on the per-author lists. Send pushes in waves sized to the build path's measured capacity, pre-warming each wave first.

#### Follow-up question and quick answer

> **Follow-up:** A celebrity posts and 30 million dormant followers would have been fanned out to. What happens now?
>
> **Quick answer:** Nothing at write time: dormant users have no stored timeline, and celebrity posts are pulled at read time anyway. Write load per post now scales with active followers only, which is the main capacity win alongside the memory saving.

> 🔗 **Go deeper:** [Timeline cache memory](#sd-case-news-feed/h-timeline-cache-memory) · [Q505. Choosing tiers for 400 GB cold and 25 GB hot](#sa-m11/h-q505-choosing-tiers-for-400-gb-cold-and-25-gb-hot) · [Q515. Sixty million followers in one sorted set](#sa-m11/h-q515-sixty-million-followers-in-one-sorted-set)

### Q82. Stale FX rates outlive a 30-second quote window

> **Scenario.** A cross-border payments app serves 50,000 FX quotes a second from three cache tiers, and its terms promise to honour a quoted rate for 30 s. After a regional failover, in-process caches in the surviving region kept serving a rate 45 s old, and customers in two regions were quoted from different rate versions within the same minute. How do you version rates through every tier, bind each quote to the rate it used, and keep that tight freshness without losing the cache's throughput?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** A payments app promises customers it will honour a quoted exchange rate for 30 seconds. After a regional outage, the surviving region kept quoting a rate that was already 45 seconds old, and two regions quoted different rates in the same minute. That is real money: the firm honours rates the market has already left behind.

**The everyday analogy:** An airport money-changer's booth chalks rates on a board, and a runner from head office brings new figures. After a fire drill the runner stops coming, but the clerk re-chalks the same figure every time a customer looks at it, so the board always looks freshly written. The fix is to write next to each rate the time it left head office, and close the window when that time gets too old. Where the analogy breaks: a human clerk would notice the runner had gone quiet; software notices only if you send a heartbeat and alert on its absence.

#### Architectural answer

**1. Root cause / core challenge**

The caches measured freshness by **time since cached**, not by **age of the rate**. That works only while updates keep arriving. Two failure mechanisms fit the evidence:

- **The update stream went silent, and nobody noticed.** If the surviving region's pods were fed from a publisher or invalidation channel homed in the failed region, no new rates arrived, and the old ones stayed "fresh".
- **Sliding expiration on hot keys.** At 50,000 quotes a second, a sliding TTL is renewed on every read, so a popular pair never expires. A 45-second-old rate is exactly what that produces.

The cross-region skew has a separate cause: rate versions were not globally ordered. Each region either consumed the feed independently, or a version counter restarted on failover, so "version 17" in one region could be older than "version 1023" in the other.

Note what the terms actually require. Honouring a quote for 30 s is a promise about **binding**, not about every region seeing the same rate at the same instant. Rates move within a minute anyway. The defect is quoting from a rate that was already 45 s old when quoted.

**How to prove it:** check the cache options for `SlidingExpiration`; graph, per region, the time since the last rate message received by each pod during the failover; compare the version and source timestamp on quotes from both regions in the same minute.

**Worked example:** the exposure is the rate's age plus the honour window, not the window alone.

```text
Oldest bookable rate  = 45 s + 30 s honour = 75 s
Stale window          = 40 s (illustrative)
Region's quote share  = 25,000/s (illustrative)
Quotes on a dead rate = 25,000 x 40 = 1,000,000
```

**2. Production architectural fix**

1. **Carry age and version in the data.** Every rate is (pair, epoch, sequence, rate, source timestamp). Each tier stores the whole tuple. At quote time the service checks `now - sourceTimestamp` against a maximum age, for example 5 s (illustrative; treasury sets it from rate volatility), and refuses anything older. Use absolute expiry only, never sliding.
2. **Push updates with a heartbeat.** The rate publisher emits every change plus a heartbeat each second per stream. Pods keep an in-memory table updated from the stream. If no heartbeat arrives for 3 s, the pod marks itself degraded and reads through to Redis; if Redis's copy is also past the maximum age, it **stops quoting** and returns "rates unavailable". Failing closed is cheaper than honouring a stale rate for 30 s.
3. **Make versions monotonic across failover.** One leader per currency pair publishes, holding a lease in a strongly consistent store. A failover increments the epoch, so (epoch, sequence) only ever increases. Every tier ignores a lower version than the one it holds. Both regions consume the same leader's output.
4. **Bind the quote to its rate.** A quote is a token: quote ID, pair, epoch and sequence, rate with spread, customer, and `expiresAt` 30 s after issue, signed with an HMAC key loaded into memory at start-up. Execution verifies the signature and expiry, then claims the quote ID once (`SET NX` with a short TTL) so it cannot be executed twice, and books at the bound rate. Store the token with the trade for audit.
5. **Keep throughput.** The hot path is a dictionary read and an HMAC: microseconds per quote. Spread over, say, 20 pods (illustrative), 50,000 quotes a second is 2,500 per pod. Redis leaves the quote path entirely; it is touched only on degradation and at execution, which is a fraction of quotes.
6. **Prove it.** Emit `rate_age_ms` on every quote as a histogram per region and pair, and alert on p99 above the maximum age. Rehearse a regional failover with Chaos Studio in a pre-production copy, asserting zero quotes beyond maximum age and no version going backwards.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fail closed on stale rates | No quote is honoured on an old rate | Brief "rates unavailable" during failover |
| Signed stateless quotes | No write per quote at 50,000 a second | Key rotation and verification logic to own |
| Single leader per pair | Monotonic versions everywhere | A lease service; failover takes seconds |

**Where this stops working:** if the business needs the same rate everywhere at the same moment, such as a daily published rate, a stream is the wrong model; publish the rate ahead with an effective-from time, and every tier switches on the clock.

**Edge cases and exceptions:**

- **Clock skew fakes freshness.** `now - sourceTimestamp` compares two clocks; a pod running 3 s slow makes every rate look 3 s younger. Monitor publisher-to-pod skew and fail the pod's readiness check if it exceeds a fraction of the maximum age.
- **Quiet markets look like dead feeds.** Overnight, a thinly traded pair may genuinely not change for minutes, and a pure source-timestamp check would refuse every quote. Have the publisher re-stamp an unchanged rate as "confirmed at" on each heartbeat, so age measures the feed, not market activity.

#### Follow-up question and quick answer

> **Follow-up:** Treasury asks for a wider spread instead of refusing quotes when rates are stale. Acceptable?
>
> **Quick answer:** Only as a bounded policy: a spread that grows with rate age up to a hard maximum, still with the age on the token. Without the ceiling, you are back to quoting from a feed that may be minutes dead.

> 🔗 **Go deeper:** [Q37. Detecting stale market data](#fin-interview-tier2/h-q37-market-data-went-stale-for-4-1-seconds-while-prices-kept-displaying-how-do-you-detect-and-handle-stale-market-data) · [The market data staleness guard](#fin-trading-anatomy/h-4-the-market-data-staleness-guard) · [Stale-while-revalidate with probabilistic early refresh](#sd-caching/h-stale-while-revalidate-with-probabilistic-early-refresh)

### Q83. Twenty-five brands and two CDNs purge at different speeds

> **Scenario.** A retail group runs 25 brand storefronts across two CDN vendors, each brand with its own cache rules. A global purge completes in about 90 s on one vendor and up to 15 minutes on the other, so at every campaign launch some shoppers see old prices for a quarter of an hour. The combined edge bill is 2.3 million a year. How do you set a group standard for cache keys, tag-based purging and TTLs, and is a single CDN worth the loss of vendor redundancy?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** At every campaign launch, some shoppers see old prices for up to a quarter of an hour, because one of the two CDN vendors takes far longer to clear its copies. Twenty-five brands each set their own rules, so nobody can fix it in one place or see what it costs. The group pays 2.3 million a year for an edge that is wrong at its most visible moments.

**The everyday analogy:** A wedding buffet has printed menu cards on 25 tables, supplied by two print shops. When the caterer swaps a dish, one shop reprints in 90 seconds and the other in 15 minutes, so half the guests go looking for paneer that is no longer there. The better venue prints no dish names on the table cards at all: they say "see the board", and one board at the entrance changes in seconds. Where the analogy breaks: guests read the board once; browsers and edges re-read the pointer every 30 s, so that freshness costs a small request each time.

#### Architectural answer

**1. Root cause / core challenge**

The group is using **purge as a correctness mechanism**. Purge is asynchronous everywhere, and its speed is a vendor property you don't control. Learn, for example, says a Front Door purge can take up to 10 minutes to reach all PoPs and accepts up to 100 URLs per request, by path or wildcard; it documents no tag-based purge. So the group's freshness at launch equals the **slowest** vendor's purge, and a quarter of an hour of wrong prices is the designed outcome.

Twenty-five sets of cache rules make it worse:

- **Inconsistent cache keys.** Brands that key on query strings or cookies create variants a path purge may miss or must enumerate.
- **No shared vocabulary.** Some brands purge by path, some by wildcard, some purge everything, which refills origins in a burst at launch.
- **Cost is invisible per brand.** The 2.3 million is one number, so nobody can see which brand's rules fragment the cache.

**How to prove it:** at the next launch, run synthetic probes from 20 regions per vendor, reading a version marker in the body every 10 s, and plot purge-to-fresh time per vendor and brand. Export each brand's cache-key rules into one table.

**Worked example:**

```text
Bill per brand = 2.3 million / 25 = 92,000 a year
Launch traffic = 2,000 sessions/min (illustrative)
Slow-vendor purge, half the traffic:
  1,000 x 15 min  = up to 15,000 stale sessions
30 s pointer, both vendors:
  2,000 x 0.5 min = up to 1,000 stale sessions
```

**2. Production architectural fix**

Publish an **Edge Standard** owned by a central edge platform team, approved by the architecture board.

1. **Content classes, each with a freshness mechanism:**

| Class | Example | TTL and method |
|---|---|---|
| Immutable | Hashed JS, CSS, images | One year; new file name per release; never purged |
| Catalogue | Product and category HTML | Short `s-maxage` (minutes); tag purge where supported |
| Price-bearing | Prices, promotions, stock | Never depends on purge: not edge-cached, or versioned URL behind a short-TTL pointer |

2. **Launches flip a pointer, not a purge.** Campaign content and prices are published under new versioned URLs before launch. At launch, a tiny pointer document with a 30-second TTL (illustrative) switches to the new version. Staleness becomes the pointer TTL on **both** vendors, about 30 s, whatever their purge speed.
3. **Cache-key rules.** Query-string allowlists only; no cookies in the key; normalised path case; `Vary` limited to `Accept-Encoding`. Brand deviations need a recorded exception.
4. **One purge API.** An internal service accepts purge by tag or path and maps it to each vendor. For a vendor without tags, it keeps a tag-to-URL index and fans out batched path purges. Every purge is logged with its probe-measured completion time.
5. **Config from one source.** Both vendors' configurations are generated from one schema in IaC, with nightly drift checks.

**Is a single CDN worth it?** Put numbers on both sides:

- **Gain:** volume pricing, one configuration and one skill set. Model it as a percentage of the 2.3 million (for example 10% to 20%, illustrative, from the tender).
- **Loss:** exposure to a vendor-wide outage. Expected cost is probability per year times hours times online revenue per hour, plus the deterministic cost of a slow cut-over.
- **Middle path:** primary plus a warm secondary carrying 5% to 10% of traffic through DNS weighting (illustrative), so its config and caches are proven. Because launches no longer rely on purge, the slow vendor's purge speed stops mattering.

My recommendation: fix freshness with the standard first, then decide on vendors after two peak seasons of per-brand cost and outage data, not in the heat of a launch incident.

**Governance and funding.** The edge platform team owns the standard, the purge API and the probes. FinOps allocates the edge bill per brand by bytes and requests, so a brand with a poor hit ratio pays for it. Success measures: stale-price minutes per launch (target under 1), purge-to-fresh p99 per vendor, hit ratio per brand, and edge cost per thousand orders.

**Rollout:** wave 1 moves price-bearing paths on all 25 brands to versioned URLs; wave 2 enforces the cache-key rules through config generation; wave 3 is the vendor decision.

**3. Key trade-offs**

- **Versioned prices:** launch freshness independent of vendors, but brand templates must change.
- **Central purge API:** one behaviour for 25 brands, but a platform dependency to keep highly available.
- **Two vendors versus one:** resilience and price tension against lowest-common-denominator features; one vendor is cheaper but a single failure domain for all 25 brands.

**Where this stops working:** if a brand needs edge compute or personalisation features only one vendor offers, the shared standard forces either an exception or a single vendor; and if a resilience regulation or contract requires an independent edge path, consolidation is off the table whatever the savings.

**Edge cases and exceptions:**

- **The browser keeps its own copy.** `s-maxage` governs shared caches only; if the pointer also carries a long `max-age`, a shopper's browser keeps the old pointer after the edge has moved on. Give the pointer a browser lifetime of zero or a few seconds, separate from its edge TTL.
- **Open tabs outlive the launch.** A shopper who loaded the page before the flip keeps the old versioned prices until they navigate. Check prices at basket and payment against the current version, as Q80's signed token does.

#### Follow-up question and quick answer

> **Follow-up:** A brand director says the pointer adds latency to every product page. True?
>
> **Quick answer:** It adds one small, edge-cached request, typically a hit, so a few milliseconds at the PoP. Compare that with 15 minutes of wrong prices and payment-time failures at every launch.

> 🔗 **Go deeper:** [Q152. Stale European prices after a successful purge](#sa-m04/h-q152-stale-european-prices-after-a-successful-purge) · [Q28. Static content hosting and cache busting](#dp-interview-senior/h-q28-how-do-you-design-static-content-hosting-and-how-does-cache-busting-work) · [Q80. Four stacked TTLs delay price changes 41 minutes](#perf-m02/h-q80-four-stacked-ttls-delay-price-changes-41-minutes)

### Q84. Live manifests with a 2-second TTL hammer the origin

> **Scenario.** A live-streaming social app's most popular stream draws 900,000 manifest requests a second. Manifests for its six renditions are cached for 2 s at about 180 edge locations, but cache nodes within each location miss independently and do not collapse concurrent requests, so origin load scales with nodes, renditions and refreshes rather than viewers. During a global event, the packaging origin reaches 100% CPU and segments arrive late. Estimate what origin load should be, then decide between an origin shield tier, request collapsing and longer segments, and what each costs in glass-to-glass latency.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** When a big live event starts, hundreds of thousands of viewers' players ask the CDN for the latest playlist every second. The CDN's servers each ask the origin separately instead of sharing one answer, so the origin drowns, video segments arrive late and viewers watch a spinning wheel at the moment that matters most.

**The everyday analogy:** At a packed cricket ground, 900,000 fans want the score. Each stand has 16 ushers, and whenever a fan asks, an usher jogs to the scorer's box, even if another usher from the same stand is already on the way. The fix: the second usher waits for the first to return and shares the answer, and only three stewards ever knock on the scorer's door. Where the analogy breaks: fans wait patiently; a cache waiting on a fill has a timer, and when it fires it releases everyone to the origin at once.

#### Architectural answer

**1. Root cause / core challenge**

Estimate three levels of origin load. Assume 16 cache nodes per location (illustrative; take the real figure from the vendor).

```text
Ideal, one fetch per rendition per TTL:
  6 renditions / 2 s                  = 3 req/s
One fetch per location:
  180 x 3                             = 540 req/s
One fetch per node, no collapsing:
  180 x 16 x 3                        = 8,640 req/s
Per node: 900,000 / 2,880 nodes       = about 312 req/s
  per rendition                       = about 52 req/s
Misses queued during a 100 ms fetch   = about 5 extra
  so roughly 8,640 x 6                = about 52,000 req/s
Same, with a 500 ms fetch             = about 230,000 req/s
```

The last two lines are the real problem. Without collapsing, every request that arrives while a fill is in flight also misses, so origin load grows with **viewers times origin latency**. As the packager slows, more requests miss, and it slows further: a feedback loop, not a capacity shortfall. The origin should see tens of requests a second; it is seeing hundreds of thousands.

**How to prove it:** in origin logs, count manifest requests per rendition per second and the number of distinct edge node IPs; plot that count against origin response time. A rising curve confirms the loop.

```mermaid
flowchart LR
    V["900,000 req/s<br/>viewers"] --> E["180 edge locations<br/>nodes collapse misses"]
    E --> SH["Origin shield<br/>3 regional caches"]
    SH --> P["Packaging origin<br/>about 9 req/s manifests"]
    P --> ST["Segment storage"]
    E --> ST2["Segments cached<br/>long TTL, immutable"]
```

**2. Production architectural fix**

1. **Request collapsing on every node.** One fill per key per node; other requests wait for it. Origin load falls from about 52,000 to 8,640 requests a second and stops depending on origin latency. **Glass-to-glass cost: none**, because waiters would have waited for the same fetch.
2. **An origin shield tier.** Edge nodes miss to a few regional shield caches, say three (illustrative), which also collapse. Origin load becomes 3 shields times 3 = about 9 requests a second. **Cost:** one extra hop on a miss, tens of milliseconds. Watch the TTL stacking: a 2-second shield plus a 2-second edge can serve a manifest up to 4 s old unless the edge honours `Age`. Set each tier's TTL to about half the target duration, or pass the remaining lifetime down.
3. **Check what your CDN offers.** Front Door's caching page says each edge site manages its own cache, and it does not document an origin-shield tier or request collapsing; check the current docs or your vendor. If the CDN lacks them, build the shield yourself: two or three regional reverse proxies in front of the packager, with NGINX's `proxy_cache_lock on` and `proxy_cache_use_stale updating`. Lower `proxy_cache_lock_timeout` from its 5-second default to below the segment duration; otherwise a slow fill holds viewers for up to 5 s and then releases them all to the origin, uncached.
4. **Longer segments, last.** Moving from 2-second to 6-second segments means manifests change a third as often, so origin load falls about threefold at every level. But RFC 8216 says a client should not start less than three target durations from the end of the playlist. That puts the player at least about 6 s behind live with 2-second segments, and about 18 s with 6-second ones, before encoding and packaging. On a social stream where chat reacts to the action, 18 s breaks the experience.
5. **Separate segments from manifests.** Segments are immutable: cache them with a long TTL so only manifests refresh.

**Recommendation:** collapsing plus a shield, keep 2-second segments. Origin manifest load drops from about 52,000 to about 9 requests a second, with no loss of latency.

**Prove it** in a load test that replays the event's request curve through the real edge: origin requests per rendition per second (target: shields times renditions over TTL), shield hit ratio, segment lateness (packager publish to first edge byte), rebuffer ratio, and glass-to-glass latency measured with a burned-in clock on a test stream.

**3. Key trade-offs**

| Option | Origin load | Glass-to-glass cost |
|---|---|---|
| Collapsing only | About 8,640 req/s | None |
| Shield plus collapsing | About 9 req/s | Tens of ms on a miss; TTL stacking if unmanaged |
| 6-second segments | About a third of current | About 12 s more behind live |

**Where this stops working:** for interaction that needs sub-2-second latency, such as co-hosting or live auctions, HTTP manifest polling is the wrong model; use a push-based real-time media path and accept a per-viewer connection cost.

**Edge cases and exceptions:**

- **A collapsed error is a shared error.** If the single fill gets a 500 or times out, every waiter receives that failure together. Cache errors for a second at most, and add `error` and `timeout` to `proxy_cache_use_stale` so viewers get the previous manifest instead.
- **Low-latency HLS multiplies the keys.** Blocking playlist reloads add query parameters naming the next segment and part, so each request is a distinct cache key, and collapsing only works if it keys on exactly those parameters. Check that your shield and CDN normalise them, or collapsing quietly stops working.

#### Follow-up question and quick answer

> **Follow-up:** Why not just scale the packaging origin out for the event?
>
> **Quick answer:** Because load scales with viewers times origin latency, so any shortfall feeds itself; you would be buying capacity for duplicate work. Collapse first, then size the origin for a few dozen requests a second plus segment fills.

> 🔗 **Go deeper:** [Deep dive 7: CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door) · [Q550. Two-second live scores at 200,000 RPS](#sa-m11/h-q550-two-second-live-scores-at-200-000-rps) · [Stampede fixes](#sd-caching/h-stampede-fixes)

### Q85. Blocked cards still approved from a 15-minute cache

> **Scenario.** A card issuer's 40 microservices each cache customer and card status with TTLs chosen by their own teams. An internal audit finds that a card blocked for suspected fraud can still be approved for up to 15 minutes, and the regulator has asked for a remediation plan. Removing the caches would triple authorisation load on the core. How do you classify data by its maximum tolerated staleness, which data needs push invalidation, and how do you prove compliance without losing the throughput the caches provide?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** When a card is blocked for fraud, some of the bank's systems keep approving it for up to 15 minutes because they read an old copy of its status. A fraudster can keep spending in that window, the bank carries the loss, and the regulator now wants a credible plan. Simply throwing the copies away would triple the load on the core banking system.

**The everyday analogy:** A motorway toll plaza waves cars through against a printed list of valid tags, reprinted every 15 minutes. When police flag a stolen car, waiting for the next reprint is far too slow, yet reprinting the whole list every second would jam the printer. So every booth gets a short stop list clipped beside the barrier, updated by radio within seconds and checked first. Where the analogy breaks: an unsure attendant radios the control room by instinct; a service checks the source of truth only if its code is written to fail closed.

#### Architectural answer

**1. Root cause / core challenge**

Each team chose a TTL to protect **its** service's latency, and nobody owned the **business** question: how stale may this fact be when it drives a decision? A card block is a safety control, so its staleness budget is seconds, but it was stored like a customer's display name.

Notice the asymmetry. The dangerous direction is one-way: an **active** card that has just been **blocked**. Blocks are rare compared with authorisations, perhaps thousands a day against millions of authorisations (illustrative). You don't need every cache to be fresh; you need **the few recent changes** to override every cache.

**How to prove it:** inventory every cache holding card or customer status (code search for cache clients, plus Redis key-prefix scans), with TTL and the decision it feeds. Then in a test environment, block a test card and time how long each service still approves it.

**Worked example:** the overlay is small because blocks are rare, and the window is what the fraudster exploits.

```text
Status changes/day (illustrative) = 2,000
Authorisations/day (illustrative) = 5,000,000
Overlay for 24 h = about 2,000 keys, a few hundred KB
Retry every 30 s, 15 min TTL = up to 30 approvals
Same, 2 s overlay budget     = at most 1
```

**2. Production architectural fix**

1. **Classify data by maximum tolerated staleness.** The risk function sets the classes; architecture publishes them as a standard:

| Class | Budget | Examples | Mechanism |
|---|---|---|---|
| S0 safety | 2 s end to end | Block, lost or stolen, fraud hold | Push overlay, fail closed |
| S1 financial | 60 s | Limits, temporary credit changes | Push invalidation plus short TTL |
| S2 descriptive | 15 min | Names, product configuration | TTL only |
| S3 reference | Hours | Merchant category tables | TTL plus versioned reload |

   Budgets are illustrative; the risk owner signs them off.
2. **Add a negative overlay for S0.** Card management publishes every status change as an event to a Service Bus topic. A small consumer maintains a **recent-changes set** in Azure Managed Redis, holding every card whose status changed in the last 24 hours with its new status and version. Every authorisation checks the overlay first: one key lookup, sub-millisecond. If the overlay has the card, its status wins over any local cache. The set holds thousands of entries, not millions, so it stays tiny and hot.
3. **Fail closed on doubt.** If the overlay cannot be reached within its timeout, authorisation falls back to the core for that card. If the core is also unavailable, the existing stand-in rules apply. Never approve from a cache whose freshness you cannot confirm.
4. **Push invalidation for S1.** The same events evict entries in each service's cache, with a 60-second TTL as a safety net.
5. **Keep the caches for everything else.** The positive "active" status can stay cached for minutes, because the overlay overrides it within seconds. Authorisation load on the core rises only by overlay misses during an outage, not threefold.

```mermaid
flowchart LR
    CM["Card management"] --> T["Service Bus<br/>status-changed topic"]
    T --> OV["Overlay writer"]
    OV --> R["Azure Managed Redis<br/>recent changes 24 h"]
    T --> INV["Cache eviction<br/>in 40 services"]
    A["Authorisation service"] --> R
    A --> LC["Local status cache<br/>minutes"]
    A --> CORE["Core banking<br/>fallback"]
```

**Proving compliance.**

- **Continuous production evidence.** A synthetic job blocks a dedicated test card every 10 minutes, attempts an authorisation, and records block-to-decline time. Publish p99 and maximum daily; alert if any exceeds 2 s.
- **Cache registry.** Each service declares its cached fields and class in a manifest; CI fails if a field tagged S0 or S1 is cached without the overlay or invalidation library.
- **Quarterly game day.** Drop the event pipeline and show that authorisations fail closed or fall back to the core, never approve.

**Governance.** The CRO owns the classes and budgets; the architecture authority owns the standard and library; each service owner attests. Remediation is phased: the eight services on the authorisation path first (weeks), then the rest. Success measures: block-to-decline p99, core authorisation load (should stay flat), and the share of services passing the registry check.

**3. Key trade-offs**

- **Overlay versus shorter TTLs everywhere:** the overlay keeps throughput and cuts staleness to seconds, but adds a critical dependency that needs zone redundancy and a tested fail-closed path.
- **Fail closed:** safer, but outage of the overlay raises core load; size the core's fallback capacity for the overlay's worst plausible outage.
- **Central standard:** consistent evidence, but 40 teams adopt a shared library and lose some freedom over caching.

**Where this stops working:** if status changes stop being rare, for example a mass reissue that changes millions of cards in an hour, the overlay grows into a second copy of the card table; pre-stage such bulk changes or run them through the core path with capacity booked in advance.

**Edge cases and exceptions:**

- **Block and unblock race.** A card blocked by mistake and unblocked seconds later can arrive out of order, leaving it blocked or, worse, active. The overlay writer compares versions and keeps the higher; Service Bus sessions keyed by card ID also give per-card ordering.
- **Overlay retention shorter than a cache's TTL.** If any service caches card status for longer than 24 hours, the overlay entry expires first and the stale "active" resurfaces. Keep overlay retention above the longest TTL of any cache holding status, and enforce it through the cache registry.
- **Stand-in outside your walls.** When the issuer is unreachable, the card scheme may authorise on its behalf from its own stand-in lists, which your overlay never sees. Push S0 blocks to the scheme as well, and include that path in the game day.

#### Follow-up question and quick answer

> **Follow-up:** Why not just drop the TTL on card status to 5 s everywhere?
>
> **Quick answer:** It roughly triples reads to the core, the outcome the issuer cannot afford, and still leaves a 5-second window that varies by team. The overlay gives a tighter guarantee at a fraction of the load, because it only carries what changed.

> 🔗 **Go deeper:** [Q531. Regulated tariff freshness beyond CDC lag](#sa-m11/h-q531-regulated-tariff-freshness-beyond-cdc-lag) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database) · [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)

### Q86. Personalisation drops the edge hit ratio to 31 percent

> **Scenario.** A beauty marketplace adds personalised banners and an A/B-test cookie to its product pages. Because both now vary the cache key, the edge hit ratio falls from 92% to 31%, origin traffic rises sixfold, and product-page p95 doubles from 600 ms to 1.2 s. Do you vary by a dozen audience segments instead of users, compose the page at the edge, or cache a shared shell and personalise in the browser, and how do you measure the effect on conversion?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** The store started showing personalised banners and testing page variations, which quietly made every product page unique to each visitor. The CDN can no longer reuse pages, the servers build almost every page from scratch, and pages take twice as long to load, which costs sales.

**The everyday analogy:** A sweet shop at Diwali used to pre-pack hundreds of identical boxes of mithai. Then someone decided every box should have the customer's name iced on a sweet inside, so nothing can be packed ahead and the queue goes round the block. The smart shop goes back to identical boxes and sticks a printed name label on the lid at the counter, a two-second job. Where the analogy breaks: the shopkeeper can see who is at the counter; the CDN can't see the shopper's segment, which is why the label goes on in the browser, a moment after the box arrives.

#### Architectural answer

**1. Root cause / core challenge**

A cache works when many requests share one key. Personalised banners make the product page effectively unique per user, and the A/B cookie multiplies whatever variants remain. The miss share went from 8% to 69%, so product-page renders at the origin rose roughly eightfold; the sixfold rise in total origin traffic fits once unaffected traffic such as assets is included. The p95 doubled because most page views now pay a full origin render, and the origin is running hotter.

The deeper issue is that a small, volatile part of the page (one banner) now controls the cacheability of the large, stable part (product details, images, reviews).

**How to prove it:** in the edge access log, split hit ratio by path and by the presence of the A/B and personalisation cookies; compare distinct cache keys per product before and after the release; trace origin time for a product page to show render, not network, dominates.

**2. Production architectural fix**

Compare the three options with numbers first:

- **Vary by segments.** 12 segments times 2 A/B arms is 24 variants per product. A long-tail product viewed 100 times a day per PoP (illustrative) splits into 24 thin slices, most of which miss. Front Door keys only on path and query string, and its FAQ says a request header can't be a cache key, so segment keying would mean putting the segment in the URL, which leaks into shared links and search indexing.
- **Edge composition.** Assemble fragments at the edge. It works on CDNs with edge compute or fragment includes, but Front Door documents neither (check the current docs), so it means another vendor or another hop, plus per-request compute cost.
- **Shared shell plus browser personalisation.** One cached page for everyone; the banner arrives from a small API. This keeps the hit ratio and moves only the cheap part to the origin.

Choose the shell:

1. **Make the product page identical for everyone.** Remove personalisation and experiment logic from the server-rendered HTML. Exclude both cookies from caching decisions: the page must never vary by them, and the origin must not send `Set-Cookie` or `private` on it (Learn notes Front Door strips `Set-Cookie` from cacheable responses anyway).
2. **Serve the banner from a personalisation endpoint.** For example `/personalise?product=123` returns about 2 KB of JSON: segment, banner ID, experiment arm. It is `Cache-Control: private, no-store`, reads the user's segment from Azure Managed Redis, and targets p95 under 50 ms (illustrative). Its cost per page view is a cache read, not a page render.
3. **Protect the page's own metrics.** Reserve the banner's space in the layout so it causes no layout shift, and load it after the main product image, so Largest Contentful Paint comes from the cached shell.
4. **Run experiments in the right place.** Banner and copy tests assign the arm in the browser from a stable user hash. Tests that change server-rendered layout run one at a time per page type, with the arm as an allowlisted query parameter: two variants, not one per user.
5. **Guardrail.** A contract test fails the build if a product-page response carries `Set-Cookie`, `private` or a cookie-dependent body. Alert when the product-route hit ratio falls below 85% (illustrative).

**Measuring the effect on conversion.** Treat the architecture change as an experiment:

- Assign users by stable hash to the old path (origin-personalised) or the new shell, for at least two full weekly cycles.
- **Primary metric:** conversion and revenue per visitor. **Diagnostics:** product-page p95 and LCP from real-user monitoring, banner render time, banner click-through, add-to-basket rate. **Guardrail:** cumulative layout shift.
- Size the test beforehand. A 1% relative change in conversion needs a large sample; compute it from the baseline rate rather than stopping when a dashboard looks good.

Expect the hit ratio to return near 90%, origin renders to fall back towards the old level, and p95 to return towards 600 ms. The banner appears a moment later than before; the test tells you whether that costs more than the faster page earns.

**3. Key trade-offs**

| Option | Hit ratio | Cost |
|---|---|---|
| Segment variants | Falls with catalogue tail | URL pollution; fragile keys |
| Edge composition | High | Vendor features, per-request edge compute |
| Shell plus browser | Near the old 92% | Banner renders after the shell; client code |

**Where this stops working:** if most of the page is personalised (prices per loyalty tier, personal stock promises), there is little shared shell left to cache; serve the page from a fast origin with fragment caching in the service, and stop expecting the edge to help.

**Edge cases and exceptions:**

- **The header leaks personalisation back in.** A mini-basket count or a greeting with the shopper's first name in the shared header makes the shell per-user again. Move every per-user fragment, not just the banner, to the client call, and extend the contract test to the header.
- **The banner call fails or is blocked.** Content blockers and flaky networks stop the personalisation request and leave the reserved space empty. Bake a default, non-personalised banner into the shell and replace it only on success.

#### Follow-up question and quick answer

> **Follow-up:** Search engines see the shell without the banner. Does that hurt?
>
> **Quick answer:** It helps: crawlers get the stable product content, which is what ranks, and no personalised data is indexed. The banner was never content you wanted crawled.

> 🔗 **Go deeper:** [Q153. UTM tags and a consent cookie collapse the hit ratio](#sa-m04/h-q153-utm-tags-and-a-consent-cookie-collapse-the-hit-ratio) · [Q545. Unkeyed header poisons the cached homepage](#sa-m11/h-q545-unkeyed-header-poisons-the-cached-homepage) · [Where to cache: the layers](#sd-caching/h-2-where-to-cache-the-layers)

### Q87. Ninety Redis clusters and a 61 percent median hit ratio

> **Scenario.** A social media group spends 1.4 million a month on 90 Redis clusters owned by 35 teams. The median hit ratio is 61%, 30 clusters sit below 40%, and nobody can say which caches still protect a database and which only add a network hop. How do you build a cost-per-useful-hit model, decide which caches to shrink, merge or remove, and set a governance rule that keeps new caches from repeating the pattern?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** Thirty-five teams run 90 caches costing 1.4 million a month, and nobody can say which ones still earn their keep. Many rarely hit, so for most reads they are just an extra stop on the way to the database. You may be paying a lot for something that slows you down.

**The everyday analogy:** A company leases 90 pool cars, and the fleet report says the median car is used on 61% of days. That says nothing about value: what matters is how many trips would otherwise have needed a taxi, and how dear that taxi is. A car used twice a week for airport runs can earn more than one used daily for a five-minute hop people could walk. Where the analogy breaks: a car's lease shows up on a statement every month; a cache's avoided origin cost stays invisible until you bypass it and watch the origin.

#### Architectural answer

**1. Root cause / core challenge**

Hit ratio is the wrong measure of a cache's worth. A 35% hit ratio in front of an expensive aggregation can save more than a 95% hit ratio in front of a database point read that is already served from the database's own buffer pool. What matters is **what each hit avoids** and **what each miss adds**: a miss costs a Redis round trip **plus** the origin call.

Three patterns usually explain low ratios:

- **TTL shorter than the reuse interval.** Keys expire before anyone asks again, so the cache is a write-only store.
- **Mixed keyspaces.** One cluster holds a hot keyspace and a cold one, and the cluster-level ratio hides both.
- **Caches that outlived their origin problem.** The database was scaled or redesigned, and the cache stayed.

At 1.4 million a month across 90 clusters, the average cluster costs about 15,600 a month, which is real money for something nobody can justify.

**2. Production architectural fix**

1. **Define a useful hit and price it.** A useful hit is one whose miss would have cost the origin something that matters: capacity you would otherwise buy, or a latency objective you would otherwise miss.

```text
C  = cluster cost per month
Hu = useful hits per month
c0 = origin cost of serving one read
cm = extra cost of a miss (one Redis RTT)

cost per useful hit = C / Hu
net value = Hu x c0 - C - misses x cm
Keep if cost per useful hit < c0
```

   Price `c0` from the origin's bill: request units per read times price, or the vCore share per thousand queries.
2. **Measure, per keyspace, not per cluster.** Azure Managed Redis platform metrics give `cachehits`, `cachemisses`, `usedmemory` and `evictedkeys`. Learn notes the rate metrics recently changed their default aggregation from Total to Average, so fix old dashboards and alerts before you compare clusters. Add a `cache.keyspace` attribute to client telemetry through the shared library, so you get hit ratio and latency per key prefix.
3. **Run a bypass test for anything in doubt.** Route 5% of reads around the cache for a day (illustrative) and measure origin load and end-to-end p99. That is the empirical value of the cache, and it settles arguments quickly.
4. **Decide per cluster:**

| Finding | Action |
|---|---|
| Low value, cheap or idle origin | Remove; read the origin directly |
| High hits on a small working set, much idle memory | Shrink to a smaller SKU |
| TTL shorter than reuse interval | Fix the TTL before judging |
| Several small clusters, same domain and tier | Merge with key prefixes and access policies |
| Low ratio, high value per hit | Keep; maybe grow |

   Azure Managed Redis does not support scaling down, so "shrink" means creating a smaller instance and migrating. Merge only within a criticality tier, so a social-graph experiment cannot evict the login path's keys.

**Governance rule for new caches.** Before provisioning, a team registers a **cache case**: the origin it protects, expected hit ratio, `c0`, TTL rationale tied to the reuse interval, owner and cost centre. The platform provisions caches only from that registration. The shared client library emits keyspace metrics by default. FinOps reports cost per useful hit per cluster each quarter and charges it back to the owning team; a cluster whose cost per useful hit exceeds `c0` for two consecutive quarters gets a remove-or-merge plan. Default to in-process caching (for example `HybridCache`) before a shared cluster when data is per-pod hot.

**Who decides and how success is measured:** the platform architecture board owns the rule, FinOps owns the numbers, team leads own their clusters. Measures: monthly spend, cluster count, median cost per useful hit, and unchanged origin p99 and capacity after each removal.

**3. Key trade-offs**

- **Removal:** saves money and a hop, but you lose a buffer against future origin trouble; keep a documented re-enable path.
- **Merging:** fewer, better-used clusters, but shared failure domains and noisy neighbours.
- **Chargeback:** makes cost visible, but teams may under-cache; the model must also price latency objectives.

**Where this stops working:** when a cache protects the origin only at peaks, average cost per hit looks poor all year; judge it on peak protection, with a load test showing the origin's behaviour without it, not on monthly averages.

**Edge cases and exceptions:**

- **Caches that are really databases.** Sessions, rate-limit counters, locks and leaderboards have no origin to fall back to, so hit ratio and bypass tests mean nothing. Classify them as stores, exclude them from the model, and judge them on durability and failover instead.
- **Bypass reads, never writes.** If a bypass test also skips cache writes or invalidations, the cache holds stale data when traffic returns to it. Bypass the read path only, and keep writes and evictions flowing throughout.

#### Follow-up question and quick answer

> **Follow-up:** A team says its 30% hit-ratio cache stays because it once prevented an outage. How do you respond?
>
> **Quick answer:** Ask for the bypass test at peak load. If the origin holds its p99 without the cache, the cache is insurance you can buy more cheaply with origin headroom; if it doesn't, the cache earns its keep and the model should say so.

> 🔗 **Go deeper:** [Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be) · [Q501. Sequencing 180 caches before two retirement dates](#sa-m11/h-q501-sequencing-180-caches-before-two-retirement-dates) · [Q522. A sick cache slower than no cache](#sa-m11/h-q522-a-sick-cache-slower-than-no-cache)

### Q88. Balance cache meant to cut mainframe MIPS

> **Scenario.** To cut mainframe MIPS by 35%, a bank's modernisation programme serves account balances from Azure Managed Redis, fed by change data capture from the mainframe database. On salary day, 8 million credits post in 20 minutes, capture lag reaches 4 minutes, and customers see old balances while overdraft decisions use stale figures. Do you keep the cache for low-risk reads only, route reads to the mainframe while lag is high, or change the capture design, and how do you weigh the MIPS saving against the risk?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** The bank copies balances from the mainframe into a fast cache to save mainframe costs. On salary day the copying falls 4 minutes behind, so customers see out-of-date balances and overdraft decisions use the wrong figures. That means wrongly declined payments, complaints, and possibly lending money that isn't there.

**The everyday analogy:** On a hospital ward, a porter carries lab results to the whiteboard outside each bay. On a quiet day the board is a minute behind; on a busy morning, four. Visitors are fine reading "as at 09:14", but the doctor deciding a dose should ring the lab when the board is running late. Where the analogy breaks: staff can see the porter's queue; software knows the board is late only if the pipeline publishes a watermark and every read carries it.

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic shows the capture pipeline is under-sized for the peak:

```text
Arrivals: 8,000,000 / 1,200 s     = about 6,700 changes/s
If apply rate mu is steady and lag ends at 240 s:
  backlog = (6,700 - mu) x 1,200 s
  lag     = backlog / mu = 240 s
  => mu is about 5,600 changes/s
```

Capture applies at about 83% of the salary-day arrival rate. Any rate under 100% builds a backlog for as long as the burst lasts, so lag is a function of burst length, and a longer burst would mean a longer lag.

The second problem is a design flaw: **every** reader treats the cache as current. A balance display and an overdraft decision have different staleness budgets, but they read the same value with no way of knowing its age. Note the direction of the error: on salary day, stale balances are mostly **too low** (credits not yet applied), so decisions decline wrongly, which is a conduct and complaints problem. But direct debits post the same morning, and a stale balance that misses a debit is **too high**, which is a credit-loss problem.

**How to prove it:** stamp each cache entry with the source commit timestamp; graph capture lag (now minus last applied source timestamp) per partition across salary day; join overdraft decisions to the account's true balance at decision time to count wrong outcomes in each direction.

**2. Production architectural fix**

Do all three, in this order.

1. **Make staleness visible on every read.** The capture pipeline publishes a watermark: the latest source commit time fully applied. Every balance read returns the value **and** its as-at time.
2. **Route by purpose and lag.**
   - **Display reads** (app, web): always from the cache, labelled "balance as at 09:14:05". Customers tolerate a labelled delay far better than a silently wrong figure.
   - **Decision reads** (overdraft, payment authorisation): from the cache only while lag is under a risk-set budget, for example 30 s (illustrative). Above it, they go to the mainframe. Decision reads are a small share of all balance reads, so routing them costs a fraction of the original MIPS.
   - **Conservative fallback:** if the mainframe is constrained, decide on cached balance minus debits known to be scheduled since the watermark, never plus credits not yet seen.
3. **Fix the capture design.** Size apply for twice the peak (about 13,000 changes a second, illustrative) by partitioning apply by account: ordering matters per account only, so partitions run in parallel. Batch writes into Redis with pipelining. Pre-scale on the salary-day calendar, which is known a year ahead. Ask the CDC vendor what log reading costs on the mainframe side, because capture consumes MIPS too and the saving is net of it.
4. **Guardrails.** Alert on lag above 15 s; a synthetic posting on a test account every minute measures end-to-end freshness; a game day replays a salary-day volume through capture in a test environment before each quarter-end.

**Weighing the saving against the risk.** Put both in one currency:

- **Saving:** MIPS avoided per month, net of capture cost and decision-read routing. Routing decision reads during lag might turn a 35% target into 30% to 32% (illustrative).
- **Risk:** expected loss from decisions on stale balances (wrong approvals times average exposure times loss rate), plus the cost of wrong declines (complaints, redress, call-centre minutes), plus regulatory exposure for misleading balance information.

Present it to the CRO and CIO jointly. The CRO sets the staleness budget for decisions; the CIO owns the MIPS target. The programme reports both every month: MIPS saved, lag p99 on peak days, decisions served from each source, and wrong-decision counts.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Cache for display only | Most of the MIPS saving | Decisions still hit the mainframe |
| Lag-aware routing | Safe decisions, saving kept on normal days | Mainframe must absorb decision reads at peaks |
| Faster capture | Lag bounded at peaks | Engineering effort; capture's own MIPS |

**Where this stops working:** if decision reads grow to dominate (for example, real-time payments checking balance on every transaction), routing them to the mainframe during lag erases the saving; then the balance must be owned in the cloud with the mainframe as a downstream, which is a core-banking migration, not a cache.

**Edge cases and exceptions:**

- **One hot account holds back everyone.** With apply partitioned by account, a corporate payroll account taking thousands of postings stalls its partition, and a single global watermark then marks every account stale. Keep a watermark per partition and route each decision by its own partition's lag.
- **Capture restarts replay changes.** After a restart, a CDC reader typically resumes from its last checkpoint and re-sends some changes. Keep the last applied log position per account and ignore anything at or below it, or a replay double-counts credits.
- **Ledger balance is not available balance.** Card authorisation holds often live in a different system from the posted ledger the CDC reads, so even a perfectly fresh cache overstates what the customer can spend. Bring holds into the same cache entry, or have decision reads subtract them from their own source.

#### Follow-up question and quick answer

> **Follow-up:** Why not suspend the cache entirely on salary day?
>
> **Quick answer:** That moves all balance reads, display included, back to the mainframe on its busiest morning, exactly when MIPS are dearest. Label display reads and reroute only decisions; the mainframe then sees a small, predictable extra load.

> 🔗 **Go deeper:** [Q531. Regulated tariff freshness beyond CDC lag](#sa-m11/h-q531-regulated-tariff-freshness-beyond-cdc-lag) · [Q85. Blocked cards still approved from a 15-minute cache](#perf-m02/h-q85-blocked-cards-still-approved-from-a-15-minute-cache) · [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times)

> **Mini-challenge:** A lender's 30 services read account-freeze and credit-limit status from Redis fed by change data capture, then cache it in-process, behind an API gateway response cache and in the mobile app's HTTP cache. After an audit finding, the architecture board proposes one rule: "every cache tier gets a 30-second TTL". On the busiest day, 3 million status changes arrive in 15 minutes and capture applies 2,500 a second. What is the worst-case staleness, and what rule would you write instead?

<details><summary>Answer</summary>

Not 30 seconds. Each tier restarts its clock when it fills from the one below, so the three TTLs add up to 90 s ([Q80](#perf-m02/h-q80-four-stacked-ttls-delay-price-changes-41-minutes)). Capture lag comes on top. Arrivals are 3,000,000 ÷ 900 s, about 3,333 a second, against 2,500 applied. The backlog at the end of the burst is (3,333 − 2,500) × 900, about 750,000 changes, so lag is 750,000 ÷ 2,500 = 300 s ([Q88](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)). A freeze can stay invisible for 390 s, six and a half minutes, while the short TTLs raise origin load for names and addresses that never needed it. Write the rule by data class instead ([Q85](#perf-m02/h-q85-blocked-cards-still-approved-from-a-15-minute-cache)). Freezes are a safety class with a budget of seconds: push them into a small recent-changes overlay that is checked first and fails closed. Limits get push invalidation plus a short TTL, and descriptive data keeps long TTLs. The gateway and app tiers hold no safety data, and every read carries its as-at time.

</details>

## Serialisation, protocols and connection overhead (Q89–Q96)

### Q89. JSON price ticks burn 62 percent of gateway CPU

> **Scenario.** A retail brokerage streams prices over WebSockets to 50,000 trading terminals at 400,000 updates a second. Each tick is a JSON message of about 380 bytes, and profiling shows JSON encoding takes 62% of the gateway's CPU, while client devices drop frames during volatile opens. Do you move to a binary encoding, send only changed fields, encode once per instrument instead of per client, or all three, and how do you prove the gain with production-shaped traffic?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** The brokerage turns every price update into text separately for each screen that wants it, so the same work is done twenty times over. That burns most of the gateway's CPU, and trading screens get more updates than they can draw during busy opens, so they stutter exactly when traders care most.

**The everyday analogy:** A school teacher has one correction for the class but writes it by hand in each of 40 exercise books, and rewrites it every time a number changes. Writing it once on the blackboard serves the whole class, and pupils only need the latest number, not every crossed-out draft. Where the analogy breaks: a blackboard reaches every pupil for free; each socket still pays its own encryption and write, which no amount of encode-once removes.

#### Architectural answer

**1. Root cause / core challenge**

The gateway serialises the **same tick once per subscriber**. 400,000 deliveries a second is a fan-out figure: if the market produces, say, 20,000 distinct instrument updates a second with an average of 20 subscribers each (illustrative), the gateway runs 400,000 serialisations where 20,000 would do. That is why encoding, not networking, tops the profile.

Bandwidth is the second cost: 400,000 times 380 bytes is about 152 MB/s, roughly 1.2 Gbit/s of egress before WebSocket framing and TLS.

The client frame drops have the same cause seen from the other end. At a volatile open, a busy instrument may tick hundreds of times a second. A terminal that renders every tick spends its frame budget parsing and repainting numbers no human can read.

**How to prove it:** count serialisation calls per second against distinct ticks per second; a ratio near the average fan-out confirms per-client encoding. On clients, record ticks received and frames dropped per second during the open.

**2. Production architectural fix**

Do all three, in the order that needs the fewest client changes first.

1. **Encode once per tick (server only, days).** Serialise each tick once into a pooled byte buffer and write the same bytes to every subscribed socket. Encoding cost becomes proportional to distinct ticks, about a twentieth of today's in the illustration, so the 62% share should fall to a few per cent. What remains is per-socket work you cannot share: framing, TLS encryption and the write itself.
2. **Conflate per tier, not per client.** Publish each instrument as a few fixed-rate streams, for example every tick, 10 per second and 4 per second (illustrative). Each stream keeps only the latest value per interval and is encoded once. UI terminals subscribe to a conflated tier; API clients that need every tick get the full stream as a separate product. Per-client conflation would force per-client encoding again; per-tier conflation keeps step 1's saving. This also fixes the frame drops: a terminal receives at most 10 updates per instrument per second.
3. **Send changed fields in a binary encoding (needs a client release).** Most ticks change two to four fields (bid, ask, last, size). Encode each tier's update as a delta against the previous update **in that tier**, with a per-instrument sequence number, so every subscriber to the tier receives identical bytes. Clients detect a gap from the sequence and request a snapshot. A binary delta is typically tens of bytes instead of 380 (illustrative; measure it). If the gateway is ASP.NET Core SignalR, its MessagePack hub protocol is built in; note Learn's caveats that MessagePack is case-sensitive and does not preserve `DateTime.Kind`. For raw WebSockets, a fixed-layout binary schema is simplest.
4. **Client rendering.** Apply updates into a model and repaint once per animation frame, not once per message.

**Proving the gain with production-shaped traffic.**

- **Capture a real open.** Record the full tick stream of the most volatile open in the last quarter, with timestamps.
- **Reproduce the subscription shape.** Build 50,000 simulated terminals whose subscriptions follow the production distribution, which is heavily skewed: a few instruments carry most subscribers. Uniform subscriptions understate fan-out and flatter the result.
- **Replay at 1x and 3x speed** against one gateway pod per variant. Measure CPU per million deliveries, p99 tick-to-wire latency, egress bytes per second, allocation rate and GC pause time.
- **Clients:** replay the conflated stream into the terminal on reference hardware and record frame time p99 and dropped frames.
- **Canary in production.** Route a small share of terminals to a gateway pod with the change, and compare the same metrics side by side for a week of opens.

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Encode once | Largest CPU cut; no client change | Buffer pooling and lifetime care |
| Tiered conflation | Bounded client work and bandwidth | Terminals no longer see every tick; must be disclosed |
| Binary deltas | Smaller frames, cheaper parsing | Client release; snapshot and gap logic |

**Where this stops working:** for clients that must see every tick in order, such as algorithmic API users, conflation is not allowed and fan-out per instrument is small; there the cost is per-socket TLS and writes, and the lever is more gateway capacity or a multicast-style market data product.

**Edge cases and exceptions:**

- **One slow terminal pins shared buffers.** A terminal on poor Wi-Fi can't drain its socket, and the pooled bytes stay referenced until its write completes, so memory grows with the slowest client. Cap each socket's queue, then drop the client to a slower tier or disconnect it with a reason.
- **Status changes must not wait for the next interval.** A trading halt is a state change, not a price tick. Send status events immediately on every tier, outside conflation, so no screen shows a tradable price on a halted instrument.

#### Follow-up question and quick answer

> **Follow-up:** Compliance asks whether conflation means a client could trade on a price it never saw.
>
> **Quick answer:** Orders are priced and checked at the order gateway against the live book, not against the terminal's display, so conflation affects only what is shown. Disclose the display rate, and timestamp every displayed price so the client can see its age.

> 🔗 **Go deeper:** [Q43. Live prices to 1 million retail clients](#fin-interview-tier3/h-q43-stream-live-prices-to-1-million-connected-retail-clients-market-data-went-stale-for-4-1-seconds-last-month-while-prices-kept-displaying-design-it-so-that-can-t-happen-silently-again) · [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state)

### Q90. Six cold TLS connections per mobile checkout

> **Scenario.** A marketplace serving South-East Asia finds that its mobile checkout opens a new connection for each of its six API calls, because an intermediate proxy closes idle connections after 5 s. With a 180 ms round trip, TCP and TLS 1.2 handshakes add about 540 ms to each call before any data flows, and checkout p95 is 4.8 s. How do you restore connection reuse, where do you terminate TLS, and is TLS 1.3 early data safe for checkout requests?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** Every step of the mobile checkout reconnects from scratch to a distant server, because something in the middle hangs up after 5 idle seconds. Each reconnect costs over half a second before any work starts, so shoppers in South-East Asia wait nearly 5 seconds to pay, and some give up at the till.

**The everyday analogy:** You ring a bank's call centre on another continent with six questions. The operator hangs up after 5 seconds of silence, so for each question you redial, wait for the line and answer the same security questions again. A local branch that keeps one line open to head office lets you ask all six in one short call. Where the analogy breaks: nobody can replay your phone call to the bank, but an attacker can replay TLS 1.3 early data, which is why that shortcut stays away from checkout.

#### Architectural answer

**1. Root cause / core challenge**

The scenario's arithmetic holds: TCP takes one round trip and a full TLS 1.2 handshake two more, so 3 times 180 ms is 540 ms before the first request byte. Then the request itself takes another round trip:

```text
Per cold call:  3 RTT handshake + 1 RTT request
              = 4 x 180 ms = 720 ms
Six calls in sequence: 6 x 720 ms = about 4.3 s
Plus server time                  = about 4.8 s p95
```

Network setup, not the servers, is most of the checkout. The 5-second idle timeout is the trigger: a shopper pauses longer than 5 s between steps, the proxy drops the connection, and the next call starts from nothing. The distance compounds it, because every round trip crosses 180 ms to a far origin.

**How to prove it:** client network telemetry per request (new connection or reused, DNS, connect, TLS and first-byte times); the proxy's idle-timeout setting and its connection-close counters.

```mermaid
sequenceDiagram
    participant A as Mobile app
    participant E as Front Door PoP nearby
    participant O as Checkout origin
    A->>E: TCP and TLS 1.3, 2 short RTT, once
    A->>E: six calls on one HTTP/2 connection
    E->>O: forwarded on warm pooled connections
    O-->>E: responses
    E-->>A: responses, connection kept for next step
```

**2. Production architectural fix**

1. **Find and fix the 5-second proxy.** If it is yours (an ingress, a gateway, a corporate-style forward proxy in the path), raise its idle timeout well above the client's pool keep-alive, so the **client** always closes first. If a server closes first, a client can send a request on a connection that is being torn down, which fails and, for a POST, raises the retry-safety question. Front Door's client keep-alive is 90 s and not configurable, so set the app's idle keep-alive below that.
2. **Use one HTTP/2 connection per host.** Front Door supports HTTP/2 to clients by default. Six calls multiplex over one connection, so there is one handshake per checkout at most, and parallel calls stop queuing behind each other.
3. **Terminate TLS close to the shopper.** Put checkout behind Front Door, so TLS ends at a nearby PoP. If the PoP is 30 ms away (illustrative), a new TCP plus TLS 1.3 connection costs about 60 ms instead of 540 ms. Front Door then forwards to the origin over its own connections, re-encrypted (Learn's TLS page calls this TCP split), so the long-haul leg rarely pays a handshake. Front Door supports TLS 1.2 and 1.3; set TLS 1.2 as the minimum and let modern clients negotiate 1.3, which needs one round trip for a full handshake instead of two.
4. **Warm the connection** with a cheap request when the basket opens.
5. **Reduce the calls.** Six sequential calls are an API design smell; a checkout backend-for-frontend that fans out server-side turns six long-haul round trips into one.

Illustratively, checkout p95 could fall from 4.8 s to under 1.5 s; confirm it with real-user monitoring split by country and network type.

**Is TLS 1.3 early data safe for checkout?** No. RFC 8470 says the primary risk of early data is that an attacker can capture and **replay** it, and that clients must not send unsafe methods such as POST in early data unless the server says otherwise. A checkout POST that places an order or captures a payment is exactly the request you must not replay. An idempotency key would deduplicate a replay, but you would be relying on one control for a payment. Front Door's TLS documentation does not mention early data, so treat it as unavailable there and check the current docs. Session resumption on TLS 1.3 already makes reconnects cheap without the replay risk; reserve early data, if ever, for safe GETs such as catalogue reads.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Longer proxy idle timeout | Reuse restored | More idle connections held on the proxy |
| Edge TLS termination | Handshakes over 30 ms, not 180 ms | Another hop and service in the trust chain |
| HTTP/2 multiplexing | One handshake, parallel calls | Head-of-line blocking at TCP on lossy mobile links |
| Early data | Saves one RTT on resumption | Replay risk; not for checkout |

**Where this stops working:** on very lossy mobile links, one TCP connection carrying everything stalls all streams when a packet is lost; there, HTTP/3 over QUIC wins, but Front Door's FAQ lists HTTP and HTTP/2 only, so it would need another edge or a direct path.

**Edge cases and exceptions:**

- **HTTP/2 doesn't help across hostnames.** If the six calls go to separate `cart`, `pay` and `api` subdomains, the client opens a connection per host. A connection can serve another host only when the certificate covers it and the name resolves to the same address, so put checkout behind one hostname.
- **Network switches kill connections anyway.** Moving from Wi-Fi to mobile data changes the client's IP, and every TCP connection dies, keep-alive or not. Warm a fresh connection on the app's network-change callback before the next checkout step.

#### Follow-up question and quick answer

> **Follow-up:** The proxy turns out to be a mobile carrier's, and you can't change it. Now what?
>
> **Quick answer:** Make reconnects cheap rather than rare: terminate at a nearby PoP, use TLS 1.3 with session resumption, and collapse the six calls into one. A reconnect then costs about two short round trips instead of three long ones.

> 🔗 **Go deeper:** [TLS 1.3: the secure handshake](#sd-networking/h-tls-1-3-the-secure-handshake) · [HTTP/1.1, HTTP/2 and HTTP/3](#sd-networking/h-http-1-1-http-2-and-http-3) · [TLS from end to end](#az-load-balancing/h-tls-from-end-to-end)

### Q91. Two-megabyte feed pages on 3G networks

> **Scenario.** A social app's feed API returns 2.1 MB of JSON for a 50-post page, largely because each post embeds a full author object, comment previews and every image rendition URL. On 3G networks, feed p95 is 7 s and data use is the top complaint. Do you normalise repeated objects, let clients choose fields, switch compression from gzip to Brotli, or adopt Protocol Buffers, and how do you balance payload size against server CPU and client parse time?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** Each page of the feed sends 2.1 MB of data, mostly the same author details and image links repeated over and over. On slow mobile networks the feed takes 7 seconds to appear and eats people's data plans, which is the top complaint, worst of all on cheap phones.

**The everyday analogy:** A florist sends 50 bouquets to one office, and with every bouquet goes a full copy of the shop's catalogue and the same photo framed in twelve sizes. Vacuum-sealing the parcels makes the van lighter, but the receptionist still has to unpack every catalogue. Send one catalogue to the office and one photo per bouquet, and both the van and the receptionist win. Where the analogy breaks: unpacking costs a person a few minutes once; on a phone, parsing costs battery and dropped frames on every page of the feed.

#### Architectural answer

**1. Root cause / core challenge**

2.1 MB over 50 posts is about 42 KB per post, for a post whose own text and metadata is perhaps 1 KB. The rest is repetition and things the screen never shows:

- **Repeated authors.** A 50-post page may have 20 distinct authors, plus the authors of every comment preview, each embedded in full.
- **Every rendition URL.** A device shows one rendition per image, but receives all of them.
- **Comment previews** for posts the user will scroll past.

Compression hides some of this on the wire, because repeated JSON compresses well, but the client still **decompresses and parses** 2.1 MB. On a low-end Android phone, parsing and allocating that much JSON costs real time and battery, so 3G users pay twice: transfer and parse.

**How to prove it:** measure the page's raw and compressed size; break the raw bytes down by field path across a sample of responses; record client parse time and transfer time separately in real-user monitoring, split by network class and device tier.

**2. Production architectural fix**

Fix the data model first; encoding changes come last because they shave a smaller remaining slice.

1. **Normalise repeated objects.** Return `posts`, plus a `users` map keyed by ID and trimmed to what a card shows (name, handle, avatar URL, verified flag). Each author appears once per page.
2. **Send one image reference, not every rendition.** Return an image ID and a URL template, and let the client pick a size from its screen width and pixel density, or have the server choose from client hints. Twelve URLs per image become one.
3. **Cut what the first screen doesn't need.** Return two comment preview IDs rather than full threads, and shrink the first page to 15 to 20 posts with prefetch of the next page as the user scrolls. Time to first post matters more than posts per request.
4. **Allow field selection, but bounded.** Let each client version request a named shape (persisted queries or a small set of `view=` profiles) rather than arbitrary field lists. Arbitrary shapes fragment caches and make server cost unpredictable.
5. **Then tune compression.** Feed responses are personalised and uncacheable, and Front Door compresses only on cached routes, so compress at the origin. ASP.NET Core's response compression middleware supports Brotli and gzip, and in .NET 11 adds Zstandard as a default and prefers it when the client accepts it; check which encodings your mobile HTTP stack advertises. Brotli at a moderate level usually beats gzip on JSON by a modest margin; measure CPU per response at the level you choose, since the highest levels are too slow for dynamic responses. The middleware leaves `EnableForHttps` off by default because of CRIME and BREACH; assess whether feed responses mix secrets with attacker-controlled text before enabling it.
6. **Protocol Buffers only if parse time still dominates.** After steps 1 to 3, the raw payload may be well under a tenth of today's (illustrative). Protobuf removes field names and is cheaper to parse; once compressed, its size advantage over normalised JSON narrows, but its parse-time advantage on low-end devices can remain. Decide from measured parse time on your slowest supported device, not from payload size alone.

**Balancing size, server CPU and parse time.** Track one budget per feed page: wire bytes, server CPU per request and client parse time at p95 on the low-end device tier. Each change should improve one without breaking the others:

| Change | Wire bytes | Server CPU | Client parse |
|---|---|---|---|
| Normalise, one rendition, smaller page | Large drop | Lower (less to build) | Large drop |
| Brotli instead of gzip | Small drop | Higher at high levels | Unchanged |
| Protobuf | Small drop after compression | Usually lower | Lower |

Illustrative target: first page under 100 KB raw and under 25 KB on the wire, with feed p95 on 3G under 2 s. Prove it with real-user monitoring by network class and with data per session, the complaint users actually make.

**3. Key trade-offs**

- **Normalisation:** big win, but clients must join objects; old app versions need the old shape for a while, so version the endpoint.
- **Named field profiles:** smaller payloads per screen, but more shapes to test and cache.
- **Brotli:** cheap to adopt, but a modest gain and more CPU at high levels.
- **Protobuf:** faster parsing, but schema tooling on every client and harder debugging.

**Where this stops working:** if most bytes are media rather than JSON, payload work on the API barely moves the 3G experience; then rendition choice, image formats and lazy loading are the levers.

**Edge cases and exceptions:**

- **IDs that JavaScript can't count.** Once authors live in a map keyed by ID, numeric 64-bit IDs beyond JavaScript's safe-integer limit (2 to the power 53) lose precision in some JSON parsers, so two users can collide. Send IDs as strings.
- **Protobuf can't tell zero from missing by default.** In proto3 a plain integer field set to 0 looks the same as an absent one, so "0 likes" and "likes not sent" are indistinguishable. Mark fields that need the difference as `optional`, or always send them in that field profile.

#### Follow-up question and quick answer

> **Follow-up:** Product wants GraphQL so each screen asks for exactly what it needs. Does that solve it?
>
> **Quick answer:** It solves over-fetching but not repetition unless the client normalises responses, and arbitrary queries make server cost unpredictable. Use persisted queries so each app version has a fixed set of shapes you can measure and capacity-plan.

> 🔗 **Go deeper:** [Q516. Four-megabyte pages saturate bandwidth, not CPU](#sa-m11/h-q516-four-megabyte-pages-saturate-bandwidth-not-cpu) · [Envelope and payload](#messaging-schemas/h-envelope-and-payload)

### Q92. Nine sidecar hops eat half a payments budget

> **Scenario.** A payment processor's authorisation path crosses nine services in a sidecar-based mesh with mutual TLS. Each sidecar pair adds about 0.4 ms at p50 but 3 ms at p99, so the mesh costs roughly 27 ms of a 50 ms p99 budget, and the risk team wants every hop kept encrypted. Do you collapse services on the hot path, adopt a sidecarless mesh mode, or exempt the path from the mesh with its own TLS, and how do you measure the overhead honestly?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a card payment has to be approved in under 50 ms, and on the way it passes through nine services that each check identities and encrypt the hop. Someone added up the worst-case delay of each check and concluded the checks eat half the time. If that's true, approvals time out and shoppers see declined cards; if it isn't, you could spend a quarter re-platforming for nothing.

**The everyday analogy:** picture a gated housing society where a delivery passes nine internal gates, and each guard checks the courier's ID. Most guards take a few seconds; now and then one is on the phone. Adding up every guard's worst minute assumes all nine are on the phone at once, which only happens if something makes them busy together, like a shift change at all gates. Where the analogy breaks: you can't just sack the guards, because the risk team still needs every gate checked; you can only move the check somewhere cheaper.

#### Architectural answer

**1. Root cause / core challenge**

The 27 ms figure is 9 pairs × 3 ms. That adds up per-hop p99s, and **percentiles don't add**. If the nine pairs stalled independently, the chance that a request meets at least one pair's p99 is 1 − 0.99⁹, about 8.6%. A typical p99 request would then carry one 3 ms stall plus eight p50 traversals: about 3 + 8 × 0.4 = **6.2 ms**, not 27.

So the real number lies between 6 and 27 ms, and *where* it lies tells you the cause:

- **Close to 6 ms:** the stalls are independent. The mesh costs about an eighth of the budget, and the other 44 ms is your problem, not the mesh's.
- **Close to 27 ms:** the stalls are **correlated**. Common causes are CPU throttling of `istio-proxy` containers on the same busy nodes, GC pauses in the apps that line up with proxy queueing, and connection churn that repeats mTLS handshakes. Then the cause is shared, and so is the fix.

Also note that "every hop encrypted" requires **encryption and workload authentication**, not a sidecar. And nine synchronous services on a 50 ms path is the deeper tax: each hop also pays serialisation, a pool wait and its own tail.

**How to measure honestly:**

1. Run two identical canary deployments of the whole path, one meshed and one not (app-level TLS), on the same node pool. Feed both a mirrored or replayed production mix at peak rate. Compare **end-to-end** p99 and p99.9. That difference is the mesh's true cost.
2. Per hop, compare Istio's `istio_request_duration_milliseconds` from the source reporter with the destination reporter and with the app's own server span. The gap is proxy time.
3. Correlate slow traces with proxy CPU throttling (`container_cpu_cfs_throttled_periods_total`).

**2. Production architectural fix**

1. **Measure first (one week),** then tune before you re-platform: proxy CPU requests without tight limits, `DestinationRule` connection pooling and scoped proxy config.
2. **Collapse the hot path.** Draw the critical path from traces. Services that are always called together, in sequence, with no independent scaling or release need, become one deployable with in-process calls. Typical candidates are limits plus fee calculation, or token lookup plus account status. Going from nine services to four removes five hops of *everything*: proxy, serialisation, pool wait and tail. Nothing else on this list does that.
3. **Exempt the remaining hot path from sidecars, but keep it encrypted.** Use app-level mTLS:
   - Kestrel requires client certificates; `HttpClient` presents a workload certificate over long-lived HTTP/2 connections. The handshake happens once per connection, so steady-state TLS cost is symmetric encryption in microseconds.
   - Your PKI (for example cert-manager or a Key Vault-backed issuer) issues and rotates certificates, so expiry becomes a control you own.
   - The rest of the estate stays in the mesh.
4. **Sidecarless modes: evaluate, don't bet the deadline on them.**
   - Istio ambient mode has been GA upstream since 1.24. It uses a per-node ztunnel for L4 mTLS and adds waypoint proxies only where you need L7. But the AKS Istio add-on (Learn page updated 2026-11-20) **doesn't support ambient yet**, so adopting it means a self-managed Istio and losing add-on support.
   - Cilium mTLS for AKS uses a per-node ztunnel with SPIRE identities. It was announced in **public preview** in March 2026.
   - ACNS WireGuard encrypts only traffic between nodes, carries no workload identity, and Learn states it **isn't FIPS-compliant**. A payments risk team will likely reject it as the only control.
5. **Guardrail.** Set a hop budget in the path's performance standard, for example "authorisation crosses at most four synchronous services" (illustrative). Add a CI load test that fails if the meshed-versus-unmeshed p99 delta exceeds an agreed figure.

**3. Key trade-offs**

| Option | Latency gain | Cost and risk |
|---|---|---|
| Collapse services | Largest: removes whole hops | Bigger deployables; teams must share a release train |
| App-level mTLS on the hot path | Removes proxy time | You own certificates, rotation and policy in code; two security models |
| Ambient, self-managed | Lower per-hop cost, no per-pod proxy | No AKS add-on support; you own upgrades |
| Cilium mTLS | No per-pod proxy | Preview; check policy limits |

**Where this stops working:** if the canary shows the true mesh delta is under about 5 ms, re-platforming buys little. The budget is lost in the services themselves, so collapsing hops and fixing their own tails wins.

**Edge cases and exceptions:**

- **Connection churn undoes app-level mTLS.** If a service builds a new `HttpClient` per call, every hop pays a full handshake and you may end up slower than with the sidecar. Use `IHttpClientFactory` or a shared client, and count handshakes in the canary.
- **Mirrored payment traffic has side effects.** A mirrored authorisation that reaches a real processor charges a real card twice. Point both canaries at a processor stub or the scheme's test environment, never the live connection.
- **Shared nodes blur the comparison.** True except when meshed pods' proxies steal CPU from the unmeshed canary on the same node; then the measured delta is understated. Give each canary its own identical nodes, or alternate runs and compare.

#### Follow-up question and quick answer

> **Follow-up:** The risk team says app-level mTLS is "just code" and can't be audited like a mesh policy. How do you answer?
>
> **Quick answer:** Make it a platform library with no per-team options, and add a network policy that drops plaintext ports on the namespace. Then prove it continuously: a scheduled probe tries plaintext and wrong-certificate connections to every hot-path service and alerts if either succeeds. That evidence beats a mesh setting nobody tests.

> 🔗 **Go deeper:** [Q90. Sidecar mesh tax on a nine-hop chain](#sa-m02/h-q90-sidecar-mesh-tax-on-a-nine-hop-chain) · [Q206. Mandated mesh sidecars break low-latency budgets](#perf-m04/h-q206-mandated-mesh-sidecars-break-low-latency-budgets) · [Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh)

### Q93. Fourteen sequential Redis round trips per cart view

> **Scenario.** A fashion retailer's cart service makes 14 sequential Redis calls to render one cart: items, prices, stock, promotions and saved-for-later. In-zone calls take 0.6 ms, but half the pods talk to a primary in another availability zone at 1.4 ms, so Redis alone adds up to 20 ms and cart p99 is 180 ms. Do you pipeline, batch with multi-key reads, move logic into a server-side script or reshape the data, and what does zone affinity cost in resilience?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** to show one shopping cart, the service asks the cache fourteen questions, one after another, waiting for each answer before asking the next. Every question is answered almost instantly; the waiting is the walk there and back. Shoppers on half the servers wait longer because their cache sits in another building.

**The everyday analogy:** a student at a reference library hands the librarian one request slip, waits for the book, then hands over the next slip, fourteen times. Handing over all the slips at once would cut the visit to minutes, except that some slips can only be written after reading the first book's reading list. Where the analogy breaks: the "books" live in several stack rooms (shards), so one bundle of slips really means sending several runners in parallel, not one librarian carrying everything.

#### Architectural answer

**1. Root cause / core challenge**

Each Redis command is microseconds of server work. The cost is the **round trip**, paid 14 times in sequence: 14 × 1.4 ms = 19.6 ms for cross-zone pods, and 14 × 0.6 = 8.4 ms in-zone. The commands wait on each other only because the code awaits each one before sending the next.

- **Redis is at most 20 ms of a 180 ms p99.** A perfect fix saves about 11%, so trace the other 160 ms too: pricing, promotion rules, serialisation, thread-pool waits.
- **The data has dependencies.** You need the item list before you know which SKUs to read, so the minimum is about **three stages**, not one round trip.

On Azure Managed Redis, the cluster layout shapes the fix. Learn says every instance is clustered internally. With the **OSS** policy, all keys in a multi-key command must map to the same hash slot. With the **Enterprise** policy, only `DEL`, `MSET`, `MGET`, `EXISTS`, `UNLINK` and `TOUCH` may cross slots. Primary and replica shards are spread across nodes, and in zone-capable regions the nodes are spread across zones by default.

**How to prove it:** a span per Redis command in the cart trace, plus a count of round trips per request, shows the serial pattern and the stage boundaries.

**2. Production architectural fix**

1. **Pipeline within each stage.** StackExchange.Redis multiplexes and pipelines commands when you issue them without awaiting each one. Fire all the stage's reads, then await them together. Under the OSS policy the client routes each key to its shard's endpoint concurrently, so you avoid the `CROSSSLOT` errors that a single cross-slot `MGET` would raise.

```csharp
// shape only - check the current docs
var cart = await db.HashGetAllAsync($"cart:{{{cartId}}}");
var skus = ParseSkus(cart);
var price = skus.Select(s => db.StringGetAsync($"price:{s}")).ToArray();
var stock = skus.Select(s => db.StringGetAsync($"stock:{s}")).ToArray();
var promo = skus.Select(s => db.StringGetAsync($"promo:{s}")).ToArray();
await Task.WhenAll(price.Concat(stock).Concat(promo));
```

   This takes the path from 14 round trips to 2 or 3, which is about 3 to 4 ms cross-zone.
2. **Reshape the per-cart data.** Put items and saved-for-later in **one hash per cart** with a hash tag, such as `cart:{id}`. One `HGETALL` then replaces several calls. Snapshot each item's price and its version at add-to-cart time. You still re-check the live price at checkout, but the view doesn't need a fresh read for every line.
3. **Don't move logic into a Lua script here.** In a cluster, a script's keys must share one slot. Price, stock and promotions are per-SKU and shared across all carts, so they can't share a slot with the cart. A script would force you to copy catalogue data into every cart's slot.
4. **Treat zone affinity as a weak lever on this service.** The docs describe primaries spread across nodes and zones. They describe no way to pin a primary to the client's zone or to read from a replica. So "make every pod in-zone" isn't something you control (check the current docs). After pipelining, the zone penalty is 2 to 3 extra round trips of 0.8 ms, about 2 ms, which is not worth a resilience trade.
5. **Add an in-process near cache for hot, slowly changing keys.** Promotion rules and size charts, for example, can have a TTL of seconds. Keep it out of anything that decides price at payment.
6. **Guardrail.** Alert when round trips per request (from span counts) pass a set number.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Pipeline per stage | 14 round trips down to about 3; small code change | Stage dependencies stay; failures arrive as many task errors |
| Reshape into a per-cart hash | Fewer keys, one read | Migration; price snapshot needs a re-check at checkout |
| Lua script | One round trip | Breaks with per-SKU keys in a cluster; blocks the shard while it runs |
| Pin to one zone | About 2 ms after pipelining | A zone loss takes the cache and the pods together |

**Where this stops working:** if the cart grows to hundreds of lines, pipelined fan-out becomes a burst of hundreds of commands per view. Then precompute a cart view document on change and read it in one call.

**Edge cases and exceptions:**

- **One failed command in a pipelined stage.** `Task.WhenAll` throws the first exception, but the other reads may have succeeded. Inspect each task and render a partial cart, for example without promotions, instead of failing the whole view.
- **A misplaced hash tag.** `cart:{id}` spreads carts across slots, but a typo such as `{cart}:id` maps every cart to one slot and one shard. Add a test that asserts carts land on many slots.

#### Follow-up question and quick answer

> **Follow-up:** Why not run a non-zone-redundant cache in the same zone as the pods and fail over to another zone's cache if that zone dies?
>
> **Quick answer:** You save about 2 ms after pipelining and buy a cold, empty cache at the moment you lose a zone, when load per surviving zone jumps by half. Keep the cache zone-redundant and spend the effort on round-trip count.

> 🔗 **Go deeper:** [Q195. Cross-zone hops double chat delivery p99](#perf-m04/h-q195-cross-zone-hops-double-chat-delivery-p99) · [Q521. Cold cache after a zonal loss floods Azure SQL](#sa-m11/h-q521-cold-cache-after-a-zonal-loss-floods-azure-sql)

### Q94. Six billion JSON events a day versus Avro

> **Scenario.** A social platform publishes 6 billion events a day across 400 event types to Event Hubs. Most are JSON averaging 4.2 KB, while the few teams on Avro average 0.9 KB for similar events. Throughput units, storage and downstream compute grow with bytes, not events, but 120 consuming teams parse JSON directly. How do you build the business case, govern schemas through a registry and migrate producers and consumers without a flag day?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the platform pays for its event pipeline by the byte, and most teams send bulky text events about four and a half times bigger than a compact binary format would be. Switching saves real capacity, but 120 teams read those events with their own code, so changing the format carelessly breaks them all at once.

**The everyday analogy:** a post office at Diwali charges each sender by weight or by number of parcels, whichever is higher. Families sending sweets in heavy gift boxes pay by weight; once they switch to flat packs, the per-parcel charge becomes the bill, and lighter packing saves nothing more. Where the analogy breaks: anyone can open a flat pack, but an Avro event can't be read without its schema, so the "unpacking instructions" (the registry) become part of every delivery.

#### Architectural answer

**1. Root cause / core challenge**

Do the arithmetic first, because it sets the size of the prize and its ceiling.

- **Bytes:** 6 billion × 4.2 KB = about 25 TB a day, or about **290 MB/s** on average. On Avro, at 0.9 KB, that drops to about 5.4 TB a day, or **63 MB/s**.
- **Events:** 6 billion ÷ 86,400 = about **69,000 events a second**.

Learn defines a Standard throughput unit as up to 1 MB/s **or** 1,000 events/s of ingress, **whichever comes first**. So:

| | Ingress TUs by bytes | Ingress TUs by events |
|---|---|---|
| JSON today | about 290 | about 70 |
| Avro | about 63 | about 70 |

Today bytes bind. After the move, the **event count** binds at about 70. The capacity saving is therefore about 76%, not the 79% that the byte ratio suggests. Every figure here is an average; size for peak with your own peak-to-mean ratio. A Standard namespace tops out at 40 TUs, so this estate already spans many namespaces or runs on Premium or Dedicated, and the saving shows up as fewer processing or capacity units.

The 4.2 KB isn't only format: JSON repeats field names in every event, and events embed whole objects. Some of Avro's gain is binary encoding; some is schema discipline that drops unused fields.

The real constraint is the **120 consuming teams**. Each one parses raw JSON with its own code, so the payload format is a hidden contract with 120 parties.

**2. Production architectural fix**

1. **Build the case on unit cost.** Use cost per million events and cost per TB stored, for each stage: ingress capacity, retention and capture storage, and consumer CPU for parsing. Measure parse CPU on a sample of consumers. Binary decoding of a known schema is usually cheaper than JSON parsing, but measure it rather than assume. Present three numbers to the funding forum:
   - the run-rate saving at today's volume;
   - the saving at next year's forecast;
   - the one-off migration cost in team-weeks.
2. **Take the cheap win first.** The Event Hubs Kafka overview says gzip producer compression is supported on Premium and Dedicated. JSON with repeated field names compresses well, so turning on compression can cut bytes on the wire within weeks while the format migration runs. Check how compressed bytes count against capacity in the current docs before you bank the saving.
3. **Govern through Schema Registry.** It is supported on Standard, Premium and Dedicated, and organises schemas into schema groups with their own access control. Learn lists Avro, JSON Schema and Protobuf formats, but **schema evolution with compatibility modes is supported for Avro only**. So the standard says:
   - Every event type registers a schema before production use. JSON teams start with JSON Schema for validation.
   - New and high-volume types use Avro, with **Backward** compatibility on the group.
   - The schema group is owned by the producing domain. The platform team owns the registry, the serialiser libraries and the CI check.
4. **Migrate without a flag day.** Do it consumer-first:
   - The platform team ships one deserialiser package per language. It reads the content-type header and decodes either JSON or Avro, with a registry schema ID, into the same object.
   - Consumers adopt the package. This is the long tail, so track adoption per event type.
   - When every registered consumer of an event type is on the package (consumer groups are visible on the hub), that type's producer switches to Avro. Its consumers notice nothing.
   - Order the work by bytes: the top 20 event types are probably most of the 25 TB.
5. **Measure success** as bytes per event and TU or PU count per namespace, reported monthly to the funding forum, with a target date for the top 20 types.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Compression only | Weeks to deliver; no consumer change | Producer and consumer CPU; doesn't fix bloated payloads |
| Avro plus registry | About 76% less capacity; schema evolution checks | 120 consumers adopt a library; registry becomes a dependency |
| Protobuf | Compact, strong tooling | No compatibility checks in the registry today |
| Stay on JSON with JSON Schema | Validation, no format change | Bytes stay high |

**Where this stops working:** once the event count binds at about 70 TUs, further byte savings buy nothing in ingress capacity. Beyond that point, the lever is fewer events, through batching or dropping low-value types, not smaller ones.

**Edge cases and exceptions:**

- **Avro additions need defaults.** Under Backward compatibility, a new field with no default can't be read from old data, and the registry rejects the schema. Make "every new field has a default" a lint rule.
- **Replays reach the past.** A consumer that rewinds to the start of retention, or reads Capture files, will meet JSON events long after the producer switched. Keep the dual-format deserialiser until the last JSON event leaves retention, and for archives, keep it permanently.
- **Invisible consumers.** Teams reading captured files straight from storage don't appear as consumer groups. Check storage access logs before you declare an event type fully migrated.

#### Follow-up question and quick answer

> **Follow-up:** The registry is now on every producer's and consumer's path. What happens if it is unavailable?
>
> **Quick answer:** The serialisers cache schemas by ID, so steady-state traffic keeps flowing on cached schemas. Only a new schema version, or a cold consumer that sees an unknown ID, needs the registry. Make that a tested failure mode: start a consumer with the registry blocked and confirm it fails loudly rather than skipping events.

> 🔗 **Go deeper:** [Schema registries: a bouncer at the door](#messaging-schemas/h-schema-registries-a-bouncer-at-the-door) · [Serialisation formats](#messaging-schemas/h-serialisation-formats) · [Q91. Two-megabyte feed pages on 3G networks](#perf-m02/h-q91-two-megabyte-feed-pages-on-3g-networks)

### Q95. Copybook to JSON conversion caps mainframe throughput

> **Scenario.** A bank's mainframe publishes transactions over IBM MQ in EBCDIC copybook format, and a central integration tier converts each one to JSON before cloud services consume it. The tier adds 45 ms at p99 and tops out at 6,000 messages a second, while the year-end batch peaks at 9,000, so the backlog runs past the morning online window. Do you scale the tier, convert closer to the consumers, move to change data capture or pass binary through, and who owns the canonical format?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank's mainframe sends transactions in an old record format, and one central team converts every message before anyone else can use it. At year end the converter can't keep up, a backlog builds overnight, and morning online banking starts behind. The question is whether to make the converter bigger or stop needing it.

**The everyday analogy:** think of an embassy where every foreign letter goes to one translation desk, and the clerk signs a register after each letter before picking up the next. In peak season the queue reaches the street. Where the analogy breaks: a human translator really is slow per letter, but converting a record takes microseconds, so here the queue comes from the signing (per-message commits), not the translating.

#### Architectural answer

**1. Root cause / core challenge**

The backlog arithmetic is simple. At a 9,000 a second peak against a 6,000 ceiling, the queue grows by 3,000 messages a second, which is **10.8 million an hour**. A three-hour peak (illustrative) leaves 32 million messages. After the peak, the tier drains at only its spare capacity, so the backlog runs into the morning.

Converting EBCDIC text and packed decimals to JSON costs microseconds of CPU, not 45 ms. A ceiling of 6,000 a second with 45 ms p99 points elsewhere:

- **Per-message commits.** Each get, convert and put runs in its own unit of work, so the tier is bound by MQ syncpoint round trips, not by conversion.
- **Ordering forced into a few consumers.** "Keep order" is often enforced as a single consumer per queue, when the real need is order **per account**.
- **A generic mapping engine** building an intermediate model per message.

Little's law: 6,000 a second × 45 ms is only about 270 messages in flight. The tier is concurrency-bound.

**How to prove it:** compare CPU on the tier at peak (likely low) with MQ commit counts and the number of active consumers per queue. Then profile one instance at full rate.

The deeper issue is **ownership**. A central team owns a translation of data it doesn't understand. Every new field needs a ticket to them, and every consumer gets the same JSON whether it needs 10 fields or 400.

**2. Production architectural fix**

1. **Before this year-end: remove the bottleneck in the tier.**
   - Batch under syncpoint, for example commit every 100 messages or 50 ms, whichever comes first (illustrative).
   - Partition by account key across many consumers, so order holds per account and parallelism rises.
   - Load test at 12,000 a second, which is the 9,000 peak plus a third for headroom.
   - This is cheap, keeps the current contract, and doesn't touch the mainframe.
2. **Next: convert at the edge of each consumer domain, and stop converting centrally.**
   - Publish the raw record to an Event Hubs topic with headers for copybook name and version. The platform supplies a decoder library generated from the copybook, so each consumer decodes only the fields it needs.
   - Bytes on the wire fall too, because packed binary is smaller than JSON.
   - The central tier becomes a pass-through bridge, which scales horizontally because it does no work per field.
3. **For state replication, use change data capture.** Consumers that only want "the latest balance or transaction state" can be fed from log-based CDC on the mainframe database instead of MQ messages. That suits read models. It doesn't suit consumers that need business events with intent, such as "payment rejected because of limit". Keep MQ for those.
4. **Own the canonical format in the domain.**
   - The core banking domain team owns the copybook-to-schema mapping as a versioned schema in the registry.
   - The integration platform owns the bridge, the decoder generator and the throughput SLO.
   - The architecture board owns the rule that no central team transforms domain data.
5. **Measure:** set an SLO for end-to-end lag from MQ put to consumer commit, for example 99% under 5 s at 12,000 a second (illustrative). Add a year-end readiness load test as a release gate every autumn.

```mermaid
flowchart LR
  MF["Mainframe<br/>IBM MQ"] --> BR["Bridge<br/>batch commit,<br/>key-partitioned"]
  BR --> EH["Event Hubs"]
  EH --> C1["Payments domain<br/>decodes own fields"]
  EH --> C2["Fraud domain<br/>decodes own fields"]
  DB2["Mainframe database"] --> CDC["Log-based CDC"]
  CDC --> RM["Read models<br/>balances, history"]
  REG["Schema registry<br/>owned by core banking"] -.-> C1
  REG -.-> C2
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Fix commits and partitioning | Fast; probably clears 9,000 | Central tier still owns every field |
| Decode at consumers | Removes the central bottleneck and its backlog | Every consumer team takes a library; copybook changes need versioning |
| Log-based CDC | No MQ publish; good for read models | Loses business intent; the CDC product and its MIPS cost need checking |
| Scale the tier only | No design change | Pays for more of a design that is concurrency-bound |

**Where this stops working:** if consumers need cross-record business events, such as a whole payment with its postings, neither raw records nor CDC rows carry them. Then the mainframe or a domain service must publish proper events, and conversion stays a domain concern.

**Edge cases and exceptions:**

- **A hot account caps its own partition.** Order per account means one account's messages go to one consumer, so a large corporate account at year end runs at one consumer's speed. Sub-key by sub-account or payment run where the business confirms order isn't needed across them.
- **A failed batch replays the whole batch.** Committing every 100 messages means a crash mid-batch redelivers up to 100. Consumers must be idempotent on the transaction ID before you raise the batch size.
- **Copybooks that change shape.** `REDEFINES` and `OCCURS DEPENDING ON` make record layouts vary per record, and code pages differ between systems. The generated decoder must handle both, with golden-file tests from real mainframe extracts.

#### Follow-up question and quick answer

> **Follow-up:** How do you stop a copybook change at the mainframe from breaking 30 consumers on the first night?
>
> **Quick answer:** Every copybook version is registered before deployment, and the bridge rejects (parks) any record whose header names an unregistered version. Consumers run a contract test in CI against the newest registered version. The mainframe change can't be promoted until that test is green for every registered consumer.

> 🔗 **Go deeper:** [Q60. Checkout waits on an on-premises ERP six times](#perf-m02/h-q60-checkout-waits-on-an-on-premises-erp-six-times) · [Versioning strategies](#messaging-schemas/h-versioning-strategies)

### Q96. One central gateway for 900 APIs including gRPC

> **Scenario.** A global retailer's architecture board wants every one of its 900 APIs, including internal service-to-service traffic, to pass through one API Management estate for policy and analytics. Measurements show the gateway adds 6 to 9 ms at p99 per hop. The inventory teams' gRPC streaming services also break, because the chosen v2 tier does not support gRPC APIs. Which traffic belongs on the central gateway, which on a mesh or direct path, and how do you express that as a standard?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the architecture board wants every API call, even calls between the company's own services, to pass through one central gateway so it can see and control everything. Each pass adds several milliseconds, a checkout passes it several times, and some streaming services can't pass through it at all. The aim is visibility and control without making every journey slower.

**The everyday analogy:** a cricket ground puts spectators through turnstiles at the main gate, which is right: tickets, bag checks, counts. Now imagine making the players and groundstaff use the same turnstiles every time they walk from the dressing room to the nets, and the heavy roller simply doesn't fit through. Where the analogy breaks: stewards inside the ground can still see the players, but in software, traffic that skips the gateway is invisible unless every service emits traces.

#### Architectural answer

**1. Root cause / core challenge**

The board is solving a governance problem (one place for policy and analytics) with a data-path control. The latency bill grows with call depth:

- A checkout that crosses five internal services pays the gateway five times: 30 to 45 ms of p99, before any work.
- At peak, that also means a gateway sized for the whole east-west call volume, which is several times the north-south volume.
- Internal calls through a shared gateway add a shared failure domain to every journey.

The gRPC failure is a support boundary, not a tuning problem. Learn's gRPC page says gRPC APIs are supported in the **self-hosted gateway** and, in preview, in the managed gateway of **classic-tier** instances created from January 2026. It says gRPC APIs **aren't currently supported in the v2 tiers** at all. Streaming inventory services can't be put behind the chosen v2 gateway as gRPC APIs at all.

**How to prove the cost:** trace a sample of journeys and count gateway spans per request. Multiply by the measured 6 to 9 ms p99 per hop, and compare with each journey's latency budget.

**2. Production architectural fix**

1. **Write the standard as a placement rule by traffic class:**

| Traffic class | Path | Why |
|---|---|---|
| External: public, partner, mobile | Central API Management | Products, keys, quotas, monetisation and developer portal |
| Cross-domain internal, request-response | API Management **only** if it needs a product or quota; otherwise direct | One gateway hop at most per journey |
| Within a domain, service to service | Direct, or mesh, with mTLS and workload identity | No policy a gateway adds that the platform doesn't |
| gRPC streaming | Direct or mesh; self-hosted gateway only if API Management policy is truly required | v2 tiers don't support gRPC APIs |

2. **Add a hop budget.** Each journey may cross the central gateway once, at the edge, unless the architecture forum grants an exception with a budget impact attached.
3. **Deliver the analytics another way.** The board wants the gateway mainly for "who calls what, how often and how fast". OpenTelemetry traces and metrics from every service, with a standard set of attributes (caller, API, version, status), give the same dependency map and per-API p99. They also cover calls that never touch a gateway. Publish an internal API catalogue from the specifications in source control, not from gateway traffic.
4. **Apply consistent policy without a central hop:**
   - Authentication: tokens validated in each service by a shared library.
   - Rate limits: in-service limiters or mesh policy.
   - Required fields, versioning and deprecation: lint the OpenAPI and `.proto` files in CI against the standard.
5. **For the inventory streams:** run them direct over HTTP/2 with mTLS, behind an internal load balancer that supports long-lived HTTP/2 connections. If they must be exposed to partners with API Management policies, use the self-hosted gateway, which the overview page lists for the Developer and Premium tiers. Check tier availability for your estate.
6. **Govern and measure.**
   - The architecture board owns the standard and the exception register.
   - The platform team owns gateway capacity and the telemetry baseline.
   - Report gateway hops per journey and gateway cost per million external calls each quarter.
   - Success means internal calls through the central gateway trend to zero, and no journey loses its p99 budget to gateway hops.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Everything through API Management | One policy point; simple story | 6 to 9 ms p99 per hop; shared blast radius; gRPC streams unsupported on v2 |
| Edge-only gateway plus telemetry | Latency budget kept; smaller gateway | Policy spreads to libraries and CI; needs strong platform ownership |
| Mesh for east-west | Uniform mTLS and traffic policy | Sidecar or proxy cost per hop, and a mesh to run |

**Where this stops working:** if internal APIs are monetised or charged back per call between business units with contractual quotas, gateway products and keys earn their hop. Put those specific APIs on the gateway, not the whole estate.

**Edge cases and exceptions:**

- **Long-lived HTTP/2 connections defeat L4 balancing.** A layer-4 load balancer spreads connections, not requests, so a gRPC client pins to one pod for hours. Use client-side balancing or an L7 proxy, and set a maximum connection age on the servers.
- **The same API, two consumers.** An internal API later sold to a partner needs both paths: a gateway route for the partner and the direct route for internal callers, to one backend. Classify by consumer, not by API.

#### Follow-up question and quick answer

> **Follow-up:** Security says direct internal calls are a blind spot. What do you give them?
>
> **Quick answer:** Workload identity on every call, deny-by-default network policy between namespaces, and traces that record caller identity. That gives security a who-called-whom record for all traffic, which a gateway can't, because gateways only see what passes through them. Add an alert for any new service-to-service edge that isn't in the catalogue.

> 🔗 **Go deeper:** [What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do) · [Q486. Where gRPC pays across 40 JSON services](#sa-m10/h-q486-where-grpc-pays-across-40-json-services) · [API gateway vs BFF vs service mesh](#dp-cheatsheet/h-api-gateway-vs-bff-vs-service-mesh)

> **Mini-challenge:** A grocery app's basket screen makes four API calls in sequence to an origin 150 ms away. A proxy closes idle connections after 5 s, so every call opens a fresh TCP connection and does a full TLS 1.2 handshake. Each call also makes 12 sequential Redis reads at 1 ms each. The team's plan is a faster Redis tier that halves read time. Estimate what that plan saves, and say what you would do first.

<details><summary>Answer</summary>

Count round trips. A cold call pays TCP (one round trip), the TLS 1.2 handshake (two) and the request itself (one): 4 × 150 = 600 ms, so four calls take 2,400 ms ([Q90](#perf-m02/h-q90-six-cold-tls-connections-per-mobile-checkout)). Redis costs 4 × 12 × 1 = 48 ms, and halving it saves 24 ms, 1% of the screen. Restore connection reuse instead. One connection, cold once, then three warm calls at one round trip each gives 600 + 3 × 150 = 1,050 ms, a saving of 1,350 ms, more than 50 times the Redis plan. Terminate TLS 1.3 at a nearby edge and keep HTTP/2 connections alive past the shopper's pauses, and the remaining round trips get shorter too. Then pipeline Redis by dependency stage, about three stages instead of 12 serial awaits: 4 × 3 × 1 = 12 ms ([Q93](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view)). Finally, ask whether the four calls should be one.

</details>

## Cascading failures, metastable states and hot-path isolation (Q97–Q104)

### Q97. Feed outage that outlived its 90-second trigger

> **Scenario.** A social app's feed cache restarted and was unavailable for 90 s. Afterwards, the feed did not recover: client retries and a cold cache held the timeline database at 100% CPU, load stayed at three times normal, and the feed was degraded for two hours until evening traffic fell. Which feedback loop kept the system in this metastable state after the trigger had gone, how do you break it during the incident, and what design changes make it recover alone next time?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the feed's cache was off for only a minute and a half, yet the feed stayed broken for two hours. The outage kept itself alive: retries and an empty cache overloaded the database, and the overloaded database stopped the cache from refilling. Users saw a broken feed long after the original fault was fixed.

**The everyday analogy:** a restaurant kitchen at Friday rush spills its prepared sauces. Every dish is now cooked from scratch, tickets run late, and waiters cancel and re-fire orders that are 20 minutes old. Worse, the cooks bin each cancelled half-made sauce instead of keeping it for the next order, so the prep never builds back up until the dining room empties. Where the analogy breaks: diners eventually go home, but app clients retry automatically within seconds, so software never gets a natural lull unless you create one.

#### Architectural answer

**1. Root cause / core challenge**

This is a **metastable failure**. The trigger, a 90-second cache restart, was gone. A sustaining loop kept the system in a bad state that was stable on its own. Two loops fed each other.

- **The cold-cache loop.** At, say, a 95% hit ratio (illustrative), the database sees 5% of reads. A cold cache sends it 100%, which is 20 times its normal read load. The database saturates, so queries slow past the client timeout. Here is the trap: the cache fills only when a database read **succeeds**. Timed-out reads never populate it. So the hit ratio can't climb, and the database stays saturated.
- **The retry loop.** Each timed-out request is retried by the app, and often by a mid-tier as well. The database does work for requests whose callers have already left. **Goodput**, the useful completions, falls even as the load stays at three times normal.

The system recovered only when evening traffic fell below the level where the database could finish requests inside the timeout. Then the cache started filling and both loops unwound.

**How to prove it:**

- Plot the cache hit ratio, database CPU, the share of database queries finishing after the client deadline, and retries as a share of requests (from the `Retry-Attempt` or a custom header) on one timeline.
- The signature is a flat, low hit ratio and a retry share far above normal, long after the cache was healthy again.

```mermaid
flowchart LR
  A["Cache cold"] --> B["All reads hit database"]
  B --> C["Database saturated"]
  C --> D["Queries outlive<br/>client timeout"]
  D --> E["Clients retry"]
  E --> B
  D --> F["Results discarded,<br/>cache never filled"]
  F --> A
```

**Worked example:** take a normal read rate of 1,000 feed requests a second (illustrative) and the 95% hit ratio above.

- Warm: the database sees 1,000 × 5% = 50 reads a second.
- Cold, first attempts only: 1,000 reads a second, 20 times normal.
- Add retries until offered load reaches the scenario's three times normal: about 3,000 reads a second.
- If the database can complete only about 400 reads a second (illustrative), 2,600 attempts a second queue or fail. Queueing pushes most of those 400 past the client timeout, so they're discarded rather than cached, and the hit ratio barely moves.

**2. Production architectural fix**

**During the incident: drop offered load below capacity, then let the cache fill.**

1. **Cut retries.** Switch client retries off through remote config, and set server responses to `503` with `Retry-After` and jittered back-off.
2. **Admit only what the database can finish.** Put a concurrency limit in front of the database at about its saturation point. Reject the excess immediately rather than queue it. Fast rejection is what makes the admitted requests succeed.
3. **Serve degraded feeds.** Return a stale or "top posts" feed from a separate small cache so users see something.
4. **Warm deliberately.** Pre-load the timelines of the most active users from a background job at a rate the database can sustain.

**Afterwards: make the system recover on its own.**

1. **Retry budgets.** Retries may be at most about 10% of requests per client and per service (illustrative). Retry only at one layer, the edge, never at every hop.
2. **Cache fill independent of the caller.** When a database read starts, it completes and populates the cache even if the original caller has timed out. Use request coalescing so that 1,000 misses on one key make one query.
3. **Don't lose the cache on restart.** Use a replicated cache with failover, so a node restart doesn't empty it. For a planned restart, warm the replacement first.
4. **Prefer recent work.** Under overload, drop requests that have waited longer than their caller's deadline, or serve the queue newest-first, so the database works only on requests someone is still waiting for.
5. **Test recovery, not just failure.** Run a game day at peak traffic: drop the cache for 90 s and check that p99 and hit ratio return to baseline within an agreed time, for example 10 minutes (illustrative). Make that a release gate for the feed.

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Retry budget | Removes the amplification | Some transient failures surface to users |
| Database admission limit | Goodput stays high under overload | Visible errors for the shed share |
| Fill-on-completion and coalescing | Cache warms even while callers time out | Database does work nobody waits for, once per key |
| Replicated cache | No cold start on node loss | Roughly double cache memory |

**Where this stops working:** if the database can't serve even the warm-up traffic at normal peak, recovery needs extra capacity or a pre-built snapshot. In that case restore timelines from a persisted copy rather than rebuilding them from the database.

**Edge cases and exceptions:**

- **Synchronised expiry.** Everything cached during recovery expires at the same moment, one TTL later, and triggers a second cold wave. Add random jitter to TTLs for entries filled in bulk.
- **Clients you can't reconfigure.** Old app versions in the field may ignore remote config and keep retrying hard. Server-side admission control and `Retry-After` must protect you even from clients you can't update.
- **Caching the failure.** Fill-on-completion can store an error or an empty timeline that came from a timed-out dependency. Cache only good results, and give genuine empty results (a brand-new user) a short TTL.

#### Follow-up question and quick answer

> **Follow-up:** How do you know, before the next incident, whether the system is metastable at today's traffic?
>
> **Quick answer:** Find the load at which a cold cache can still warm. Replay traffic at 50%, 75% and 100% of peak against a cold cache in a load-test environment and record the time to recover at each. If recovery fails above some level, that level is your vulnerable zone. You either keep peak traffic below it or add capacity and fixes until it is above peak.

> 🔗 **Go deeper:** [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm) · [Q521. Cold cache after a zonal loss floods Azure SQL](#sa-m11/h-q521-cold-cache-after-a-zonal-loss-floods-azure-sql) · [Q79. Mobile send timeouts below server p99 double write load](#perf-m02/h-q79-mobile-send-timeouts-below-server-p99-double-write-load)

### Q98. Recommendations deploy drags checkout to 4 seconds

> **Scenario.** A marketplace's product pages, checkout, recommendations and analytics share one AKS node pool, one Azure Managed Redis and one database cluster. A new recommendations model ships with an expensive feature lookup, Redis CPU reaches 95%, and checkout p99 rises from 300 ms to 4 s on a normal weekday. Which shared resources do you split to isolate the revenue path, do you move to cells or dedicated pools, and how do you justify the extra cost?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a new recommendations feature made one shared cache very busy, and checkout, which uses the same cache, slowed from a third of a second to four seconds. Nothing in checkout broke; it was stuck in a queue behind someone else's work. Slow checkout means abandoned baskets, so the question is how much separation the revenue path needs.

**The everyday analogy:** a railway station has one ticket window. A commuter needs a single ticket for the train leaving in two minutes, but a tour group ahead is buying 200 tickets one by one. The commuter's transaction is tiny; the wait is not. Where the analogy breaks: a station master can wave the commuter to the front, but Redis has no priority lane or per-client quota, so a separate window is the only reliable fix.

#### Architectural answer

**1. Root cause / core challenge**

A shared resource near saturation makes **every** caller queue, whatever their priority. Use the M/M/1 shape as intuition: waiting time grows with ρ ÷ (1 − ρ). At 50% utilisation that factor is 1; at 95% it is 19. Checkout's handful of Redis calls each waited behind the recommendations model's feature lookups. A few milliseconds per call became hundreds, and checkout's retries and timeouts did the rest.

The deploy was not the failure. The failure is that nothing stopped one workload's cost from landing on another's latency:

- Redis has no per-client quota, so the only way to isolate it is to give each workload its own capacity.
- The shared node pool lets recommendations pods compete for CPU on the same nodes as checkout.
- The shared database lets heavy analytics queries take buffer pool and I/O from checkout.

**How to prove it:**

- Redis CPU and server-side latency on one timeline with the recommendations rollout.
- Checkout's traces, showing Redis span time rising from about 1 ms to hundreds.
- Commands per second by key prefix, which attributes the load to the feature lookup.

**2. Production architectural fix**

1. **Mitigate now.** Roll back or flag off the new model's feature lookup. Recommendations falls back to the previous model or to a precomputed "popular" list. Checkout recovers within minutes.
2. **Split by criticality, starting with the resource that failed.**
   - **Redis:** give checkout and cart their own Azure Managed Redis instance, sized for checkout peak with headroom. Recommendations features move to their own instance or a proper feature store. Analytics gets none.
   - **Node pools:** create a dedicated checkout pool with a taint, and matching tolerations and node affinity on checkout pods. Give every pod requests that reflect real use, so recommendations can't starve checkout on a shared node. Recommendations and analytics share a "best effort" pool.
   - **Database:** move analytics reads to a replica or the analytics store. Give recommendations its own read path. Checkout keeps the primary.
3. **Cells or dedicated pools?** These solve different problems.
   - **Dedicated pools and instances by criticality** stop interference **between workloads**. That is today's problem.
   - **Cells**, which are full copies of the stack each serving a slice of customers, limit the blast radius of a bad deploy or data **within** a workload.

   Do criticality isolation now. Consider cells for checkout later, if a bad checkout deploy is the next risk.
4. **Guardrails.**
   - Gate deploys with a canary: recommendations ships to 5% of traffic with an automatic rollback if Redis CPU on its instance passes 70% or the checkout p99 SLO burns (illustrative thresholds).
   - Every new model must state its expected Redis operations per request in the design review.
   - Alert on shared-resource utilisation above 70%, not on 95%.

**Justifying the cost.** Put it in the architecture forum's terms:

- Cost of isolation: one extra Redis instance plus a dedicated node pool, at a monthly cost the FinOps team can quote.
- Cost of interference: minutes of checkout degradation per year × revenue per minute × the conversion loss at 4 s p99. Your own experiment data, not industry figures, gives the conversion loss.
- If one incident like this costs more than a year of isolation, the decision is easy. Record it as an ADR, with the incident as evidence.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Dedicated Redis for checkout | Removes the failure that happened | Second instance to run and pay for; data that both need must be duplicated or read from two places |
| Dedicated node pool | No CPU contention for checkout | Lower bin-packing efficiency; more idle headroom |
| Analytics off the primary | Protects checkout I/O | Replica lag for analytics |
| Cells | Bounds deploy blast radius | Much more infrastructure and routing; doesn't fix cross-workload sharing |

**Where this stops working:** if checkout itself is the heavy user of the shared resource, isolation only moves the queue. Then fix checkout's own demand, with fewer calls or a cheaper data shape, or scale its dedicated instance.

**Edge cases and exceptions:**

- **Shared resources you didn't list.** Checkout can still share cluster DNS, the ingress controller and outbound SNAT ports with recommendations. Walk checkout's trace hop by hop and list every shared component, not just the three that failed.
- **A 5% canary hides the bill.** On its own instance, recommendations at 5% won't push Redis anywhere near 70%. Gate on cost per request (operations per page view) extrapolated to full traffic, not on raw CPU.

#### Follow-up question and quick answer

> **Follow-up:** Product says the new model lifts conversion by 2%. Can it share checkout's Redis if it is that valuable?
>
> **Quick answer:** Value doesn't change queueing maths. The model can have as much capacity as its value justifies, on its own instance, with a budget for operations per request. What it can't have is the ability to raise checkout's latency.

> 🔗 **Go deeper:** [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform) · [Q241. Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards)

### Q99. Two regions at 65 percent cannot absorb each other

> **Scenario.** A payment gateway runs active-active in two Azure regions, each at 65% CPU at peak, to process 14,000 TPS. During a regional incident, all traffic moves to the survivor, which needs 130% of its capacity. Autoscaling takes eight minutes to add nodes, and the survivor falls over as well, turning a regional incident into a full outage. How do you plan capacity for failover, what do you shed during the first minutes, and how do you test it without risking production?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the payment gateway runs in two regions so it can survive losing one, but each region is too full to take the other's traffic. When a region failed, the survivor was overloaded within seconds and collapsed too. Adding servers takes eight minutes, which is far too slow to help.

**The everyday analogy:** a city has two hospital emergency departments, each about two-thirds full on a busy night. One closes after a power cut and every ambulance diverts to the other, which now needs a third more beds than it has, and calling in off-duty staff takes hours. A good triage desk sends minor injuries to a clinic so the cardiac cases still get a bed. Where the analogy breaks: patients don't come back every few seconds when kept waiting, but payment clients retry, so overload raises the arrivals instead of just lengthening the queue.

#### Architectural answer

**1. Root cause / core challenge**

Each region carries 7,000 TPS at 65% CPU, so each region's ceiling is about 7,000 ÷ 0.65 = **10,800 TPS**. The survivor received 14,000. Above 100%, queues grow without bound, latency passes every timeout, clients retry, and the offered load rises above 14,000. The survivor didn't slow down; it collapsed.

The eight minutes of autoscaling was never going to save it. For eight minutes the region ran at 130%, and the cluster autoscaler adds nodes only after pods go pending. Learn also notes a node pool can back off for up to 30 minutes after failed scale-up attempts. A region-wide failover is exactly when the surviving region's capacity is in demand by every other customer failing over too.

The design flaw: **active-active was sized for efficiency, not for losing a region.** Two regions at 65% is not resilient; it is two single points of failure.

**2. Production architectural fix**

1. **Size for N−1.** Pick a target utilisation for the survivor, for example 80% (illustrative). Each region then needs 14,000 ÷ 0.8 = **17,500 TPS** of capacity, so each runs at 40% normally. That costs about 60% more capacity than today.
2. **Or add a third region.** Each carries about 4,700 TPS. On losing one, each survivor takes 7,000, which needs 8,750 TPS of capacity. Total capacity is 26,250 TPS, against 35,000 for two regions sized for N−1. That is a quarter less, if your data and residency design allows three regions.
3. **Hold the capacity, don't hope for it.**
   - Keep the N−1 node count **running**: set the node pool minimum at that level during business peaks.
   - Use AKS capacity reservation groups on the node pools for the extra headroom, so the VMs are guaranteed when you scale.
   - Run low-priority overprovisioning pods that real pods preempt instantly.
4. **Shed in the first minutes.** Do it at the edge, by criticality, automatically:
   - Keep authorisations and captures for card-present and e-commerce payments.
   - Defer refunds, settlement-file generation, merchant reporting and balance enquiries. Queue them with a deadline, or return `503` with `Retry-After`.
   - Apply per-merchant concurrency caps so one large merchant's retries can't take the headroom.
   - Have the survivor's admission control cap admitted TPS at its tested ceiling and reject the rest fast. A 10% rejection is a bad hour; collapse is a full outage.
5. **Make failover gradual where you can.** Use weighted routing to move traffic in steps rather than all at once when the failure is a slow degradation, not a hard loss.
6. **Test without risking production.**
   - **Load test** the single region at 14,000 TPS plus a retry surge, in a production-like environment with Azure Load Testing, until it holds at 80%.
   - **Game day in production at low traffic:** shift weight from one region to the other in 10% steps, watching p99 and error budget, with a pre-agreed abort. Repeat at higher traffic each quarter as confidence grows.
   - **Fault injection** with Chaos Studio on a staging pair: kill a region's ingress and check that shedding fires and the survivor stays inside its SLO.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Two regions at 40% | Survives a region loss | About 60% more capacity than today |
| Three regions at about 53% | Survives a region loss with less spare | Three-way data replication, residency and operations |
| Reservations and overprovisioning | Guaranteed fast capacity | You pay for reserved capacity whether used or not |
| Shedding at the edge | Keeps payments flowing | Some merchants see deferred non-critical services |

**Where this stops working:** if the payment state needs synchronous cross-region writes, losing a region also changes the write path, and the survivor's latency profile changes too. Then the capacity plan must be tested with the data tier in its failed-over mode, not just the compute.

**Edge cases and exceptions:**

- **Regional vCPU quota.** Capacity on paper doesn't help if the subscription's regional quota caps the scale-up. Raise quotas to the N−1 figure in both regions ahead of time.
- **Grey failure and flapping.** A region that is slow but passes health probes keeps its traffic, or traffic swings back and forth between regions. Fail over on SLO signals such as error rate and p99, with hysteresis so it doesn't flip back within minutes.
- **Clients that don't follow.** Merchants with long DNS caches or pinned IPs keep sending to the dead region. Keep DNS TTLs short and test failover with real merchant integrations, not only synthetic clients.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why it should pay for 60% more capacity that sits idle 364 days a year.
>
> **Quick answer:** It isn't idle insurance; it is the difference between a regional incident and a full outage. Price one full outage, with penalties, scheme reporting and lost volume, against a year of headroom. Then offer the three-region design or reservations as the cheaper way to buy the same survival.

> 🔗 **Go deeper:** [Q176. Losing one zone overloads the other two](#perf-m04/h-q176-losing-one-zone-overloads-the-other-two) · [Q181. Region evacuation capacity that was never funded](#perf-m04/h-q181-region-evacuation-capacity-that-was-never-funded) · [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days)

### Q100. One group chat crashes every message worker

> **Scenario.** A messaging app with 120 million users processes messages on a shared pool of 400 workers. A malformed message in a 500,000-member group chat crashes any worker that handles it; redelivery passes it from worker to worker, and within 12 minutes every user's delivery has stopped. How do you use cells or shuffle sharding to limit the blast radius, how many users would each design expose to one bad conversation, and how do you quarantine the poison message?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** one broken message in a giant group chat crashes any server that tries to deliver it, then gets handed to the next server, which also crashes. Within twelve minutes no one in the app gets any messages. The fix is to make sure one bad conversation can only ever reach a few servers, and to set it aside automatically.

**The everyday analogy:** at an airport, a bag with a broken strap jams any baggage belt it rides on, and handlers keep moving it to the next belt to "try again". Soon every belt is stopped and every flight's luggage is stuck. Give each flight two fixed belts out of many, and a jamming bag can stop only its own two. Where the analogy breaks: a jammed belt is obvious to everyone, but a crashed worker records nothing, which is why the worker must write "attempt started" before it touches the message.

#### Architectural answer

**1. Root cause / core challenge**

Three things combined:

- **Any worker can take any message.** The poison message can reach all 400.
- **A crash loses the evidence.** A worker that crashes never records the failure, so the broker just redelivers. On Service Bus, for example, the lock expires, the delivery count rises, and the message reaches the dead-letter queue only after the maximum delivery count, which Learn gives as **10 by default**. Each attempt also costs a full lock duration plus a worker restart.
- **A crash takes innocent messages with it.** Every message in flight on the crashed worker is redelivered too. Their counts rise, and the restart wave keeps the whole pool busy restarting instead of processing.

So one bad message in one conversation became a fleet-wide outage.

**Worked example:** why one message reached all 400 workers. A group message is usually fanned out into delivery batches. If the 500,000 members are split into batches of 1,000 (illustrative), the malformed payload becomes **500 poison copies**. Each copy can crash up to 10 workers before the default maximum delivery count dead-letters it: up to 5,000 crashes against a pool of 400. Spread over 720 s, that is about seven crashes a second, enough to keep all 400 workers in a permanent restart wave.

**2. Production architectural fix**

1. **Contain the blast radius by assignment.** Assign each **conversation** (not each user) to workers deterministically.

   - **Cells.** Split the 400 workers into 20 cells of 20. Each conversation hashes to one cell. One poison conversation can take down one cell, which serves **5%** of conversations: roughly 6 million users' worth of traffic, if spread evenly (illustrative).
   - **Shuffle sharding.** Give each conversation a random pair of workers out of 400. There are C(400, 2) = **79,800** pairs. The poison conversation kills its two workers. Another conversation loses both of its workers only if it drew that exact pair: about 1 in 79,800, or **about 1,500 users** out of 120 million (illustrative, assuming even spread). Conversations that share one worker still have the other.

```mermaid
flowchart LR
  P["Poison conversation<br/>workers 17 and 203"] --> W17["Worker 17 crashes"]
  P --> W203["Worker 203 crashes"]
  A["Conversation A<br/>workers 17 and 88"] --> W88["Worker 88 still serves"]
  B["Conversation B<br/>workers 5 and 310"] --> OK["Unaffected"]
```

   The 500,000 members of the bad group still have their other conversations, which map to other workers. The bad group is the only thing fully lost.

2. **Detect poison by conversation, not just by message.**
   - Before processing, write "attempt started, message X, conversation Y" to a fast store. A crash leaves an unmatched start.
   - Two unmatched starts for the same conversation inside a short window trip a **per-conversation breaker**. That conversation's messages are parked in a quarantine queue, and the workers move on.
   - Lower the broker's maximum delivery count on this queue, for example to 3, as a backstop.
3. **Stop a bad payload from crashing the process.**
   - Validate at ingest: size, schema, nesting depth and encoding, rejected with an error to the sender before the message enters the pipeline.
   - Parse untrusted content in an isolated step with its own memory and time limits, so a parser failure becomes an exception, not a process crash.
4. **Quarantine workflow.** Parked conversations alert the on-call engineer with the message ID and the crash signature. After a fix, replay the quarantined messages in order. Members of the parked group see "delivery delayed" rather than silence.
5. **Prove it.** Inject a synthetic poison message in staging at peak load. The pass criteria: no more than two workers crash, the conversation is parked within an agreed time (for example 60 s, illustrative), and fleet throughput dips by under 1%.

**3. Key trade-offs**

| Design | Exposure to one bad conversation | Cost |
|---|---|---|
| Shared pool | Every user | None, until it fails |
| 20 cells of 20 | About 5% of conversations | Uneven load per cell; hot conversations need care |
| Shuffle sharding, pairs | About 1 in 79,800 fully lost | Routing table per conversation; ordering needs one owner at a time |
| Per-conversation breaker | Stops repeat crashes | A fast store on the hot path |

Ordering matters here. A conversation needs one active owner at a time, so the pair is "primary plus fallback", not two parallel consumers.

**Where this stops working:** if the bad input is not tied to a conversation, for example a malformed attachment type that any chat can send, sharding by conversation doesn't contain it. Then ingest validation and process isolation are the real defence.

**Edge cases and exceptions:**

- **Changing the pool size moves conversations.** With simple modulo hashing, growing from 400 to 440 workers reassigns most conversations at once. Use consistent or rendezvous hashing, so only a small share moves, and hand over ownership cleanly to keep order.
- **Replay as a second incident.** Replaying twelve minutes of a 500,000-member group's messages at once hits its two workers with a burst. Rate-limit the replay.

#### Follow-up question and quick answer

> **Follow-up:** Why not just catch every exception in the worker so nothing ever crashes?
>
> **Quick answer:** Do that too, but some failures end the process anyway: a stack overflow can't be caught in .NET, and the container runtime kills a pod that passes its memory limit. Even caught exceptions need a per-key breaker, or the same message loops forever. Containment has to assume a crash will happen.

> 🔗 **Go deeper:** [Q446. One poison message stops every mortgage pod](#sa-m09/h-q446-one-poison-message-stops-every-mortgage-pod) · [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison) · [Pattern: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps)

### Q101. A shared token service takes down 300 applications

> **Scenario.** An insurer-and-bank group's 300 applications all validate sessions against one internal token service. When that service's database slowed for 20 minutes, token issuance p99 rose to 9 s, callers' thread pools filled, and online banking, claims and payments all failed together, although their own systems were healthy. How do you map these hidden shared dependencies across the estate, set a standard for static stability when a control-plane dependency fails, and prioritise which teams fix first?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** 300 applications ask one internal service "is this user allowed in?" on every request. When that service slowed down, every application slowed with it, and online banking, claims and payments all failed together even though nothing was wrong with them. The task is to find every hidden shared dependency like this and make apps survive when one fails.

**The everyday analogy:** imagine an office building where every door swipe rings the front desk to confirm the badge. When the front desk phone line crackles, nobody gets through any door on any floor. Modern badge readers check a tamper-proof signature on the card itself and need the desk only to issue new badges. Where the analogy breaks: a guard can confiscate a badge instantly, but a locally validated token stays valid until it expires unless you push revocations out.

#### Architectural answer

**1. Root cause / core challenge**

The token service is a **control-plane** dependency (it decides who may act) used as if it were part of every request's **data plane**. Two design choices turned a slow database into a group-wide outage:

- **Online validation per request.** Each app asked the service on every call instead of validating signed tokens locally. A 9 s p99 in one service became a 9 s floor for 300 apps.
- **No bulkhead or deadline.** Callers waited on unbounded or long timeouts. With Little's law, a pool of 200 threads (illustrative) at 9 s per call sustains only about 22 calls a second, so every pool filled within seconds and unrelated requests queued behind it.

The organisational root cause: nobody owned the question "what does each app depend on, and what happens when it slows?". The dependency was hidden because it was a shared library default, not a visible design decision.

**2. Production architectural fix**

1. **Map the hidden shared dependencies, from data, in about four weeks.**
   - Build a dependency graph from distributed traces (Application Insights dependency telemetry or OpenTelemetry), network flow logs and DNS query logs.
   - Rank nodes by **fan-in**: how many applications call them synchronously.
   - Label every node with fan-in above a threshold as a **Tier-0 shared dependency**. Expect identity, tokens, configuration, secrets, DNS, feature flags and service discovery.
2. **Set a static stability standard for Tier-0 dependencies.** An app must keep serving its existing users for at least the dependency's tolerated outage (for example 60 minutes, illustrative) if the dependency is slow or down. Concretely:
   - **Validate tokens locally.** Use signed tokens checked against cached signing keys. ASP.NET Core's JwtBearer, for example, refreshes signing-key metadata on a schedule and keeps using the keys it already holds between refreshes (check the current docs for failure behaviour). No per-request call.
   - **Last-known-good for everything else.** Configuration, secrets and flags are cached and used when the source is unreachable.
   - **Issue tokens ahead of need.** Service-to-service tokens refresh well before expiry, so a short outage passes unnoticed.
   - **Bound every remaining call.** Each synchronous Tier-0 call has a deadline of tens of milliseconds and its own small bulkhead, so it can never take the app's main pool.
   - **Degrade by tier.** If new logins fail, existing sessions continue. The decision about how long to extend a session is the security team's, written down in advance.
3. **Fix the token service itself.** Signing keys live in memory, so issuance doesn't need the database on the hot path. Its database is sized and isolated, and its SLO is set at Tier-0, stricter than any consumer's.
4. **Prioritise the remediation.** Score each app by business criticality (payments and online banking first), multiplied by calls per second to Tier-0 dependencies, multiplied by the absence of a cache or local validation. The first 20 apps usually carry most of the risk. The platform team ships a shared library that makes the right behaviour the default, so most fixes are an upgrade, not a redesign.
5. **Govern and measure.**
   - The architecture review board owns the standard. The CTO's risk forum tracks it as an operational-resilience item, because regulators in most jurisdictions expect firms to stay within impact tolerances for important business services when a shared dependency fails.
   - Success means each Tier-1 app passes a quarterly chaos test: block the token service for 30 minutes and show existing sessions keep working.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Local token validation | Removes per-request dependency | Revocation is no longer instant; needs short lifetimes or a revocation feed |
| Last-known-good caches | Survives control-plane outages | Risk of acting on stale config; needs a maximum age |
| Session grace on failure | Users keep working | Security accepts a bounded window of reduced checking |
| Fan-in ranking | Fixes the riskiest first | Needs tracing coverage that may not exist yet |

**Where this stops working:** some decisions must be online, for example instant revocation after detected account takeover, or step-up authentication for a high-value payment. For those, keep the online check, but scope it to those operations with a strict deadline and a defined failure mode, not to every request.

**Edge cases and exceptions:**

- **Key rotation during an outage.** If the token service starts signing with a new key that apps couldn't fetch, every new token fails validation everywhere. Publish the new key in the metadata well before signing with it.
- **Cold starts have no cache.** A pod scaled out during the outage starts with no signing keys or last-known-good config. Persist the last-known-good copy where new instances can load it.

#### Follow-up question and quick answer

> **Follow-up:** Security objects that local validation means a revoked session stays valid until the token expires. How do you close that gap?
>
> **Quick answer:** Shorten access-token lifetimes to minutes and push revocation events to apps that hold a small deny-list in memory. Apps get near-instant revocation for the sessions that matter, without a synchronous call per request.

> 🔗 **Go deeper:** [Q198. Token introspection on every call inflates p99](#sa-m04/h-q198-token-introspection-on-every-call-inflates-p99) · [Tokens in every service](#services-gateways/h-tokens-in-every-service) · [Composite SLAs: the maths every architect must do by hand](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand)

### Q102. A fast-failing pod attracts 40 percent of traffic

> **Scenario.** A ticketing marketplace balances traffic with a least-outstanding-requests policy. One pod loses its cache connection and starts returning 500s in 2 ms instead of serving requests in 80 ms, so it always looks the least busy and draws 40% of all traffic. The site's error rate jumps to 38% while every other pod is healthy. Why does the balancer reward the broken pod, and how do outlier detection, health signals and error-aware balancing stop it?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the load balancer sends each request to whichever server looks least busy. One server is broken and rejects every request almost instantly, so it never looks busy, and it ends up receiving 40% of all traffic. Nearly four in ten customers get an error while every other server sits half idle.

**The everyday analogy:** at a supermarket, shoppers join the till with the shortest queue. One till's card reader is broken, and its cashier says "sorry, can't take that" in two seconds flat, so it always has the shortest queue and attracts more and more shoppers. Where the analogy breaks: a turned-away shopper remembers and walks to another till, but a balancer has no memory of outcomes unless you give it one through outlier detection.

#### Architectural answer

**1. Root cause / core challenge**

Least-outstanding-requests balancing measures **busyness**, not **success**. By Little's law, outstanding requests = arrival rate × time in system:

- A healthy pod at 80 ms with 1 request outstanding serves about 12 requests a second.
- The broken pod at 2 ms with 1 request outstanding can absorb about **500 a second**: 40 times more before it looks equally busy.

So the balancer keeps choosing it. With power-of-two-choices, which Envoy uses for least-request with equal weights, the broken pod wins almost every comparison it appears in. Its share settles wherever its 2 ms capacity meets the sampling odds; here that is 40%. Then 40% of traffic × roughly 95% failure ≈ **38%** site-wide errors. One pod out of many caused it, and every healthy pod was underused.

This is the **fast-failure black hole**. A failing instance is faster than a working one, so any balancer that rewards speed or idleness rewards failure.

Why didn't health checks catch it? The liveness or readiness probe probably checks only that the process answers, and it does. The pod's own failure, a lost cache connection, is invisible to it.

**How to prove it:** split request rate and 5xx by pod (from mesh or ingress metrics). One pod shows a high request share, near-100% 5xx and very low latency. The others show normal latency and a lower request rate than usual.

**2. Production architectural fix**

1. **Mitigate.** Delete or cordon the pod. Its replacement reconnects to the cache.
2. **Outlier detection: eject on errors.** In Istio, `DestinationRule` outlier detection ejects a host after `consecutive5xxErrors`. The defaults per the Istio reference are 5 errors, a 10 s interval and a 30 s base ejection time. At 500 requests a second, five consecutive 500s take 10 ms, so the pod is ejected within moments (check the current docs for exact timing).
   - Keep **`maxEjectionPercent`** bounded. The default is 10%. Raise it if you run few pods, but never to 100%, or a dependency failure that hits every pod ejects them all.

```yaml
# shape only - check the current docs
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata: { name: tickets }
spec:
  host: tickets
  trafficPolicy:
    loadBalancer: { simple: LEAST_REQUEST }
    outlierDetection:
      consecutive5xxErrors: 5
      interval: 5s
      baseEjectionTime: 30s
      maxEjectionPercent: 30
```

3. **Health that reflects the pod's own ability to serve.** The readiness probe should fail when **this pod** can't reach the cache, for example after several consecutive failed reconnects. Kubernetes then removes it from endpoints.
   - Be careful: if the shared cache is down for **everyone**, every pod goes unready together and the outage becomes total. Combine the per-pod readiness check with a rule that readiness fails only if the pod's failure rate is far above its peers. Or degrade instead: serve without the cache (slower, from the database) rather than return 500s.
4. **Error-aware balancing.** Make errors look expensive to the balancer. In the app, a pod whose dependency is down can add a short delay before failing, or answer `503` so the client retries on another pod. Envoy also offers success-rate and failure-percentage outlier detection, which compare hosts against the cluster or a fixed threshold. Use these where consecutive-error counting is too crude.
5. **Guardrail.**
   - Alert on per-pod request-share skew: any pod above twice its fair share.
   - Alert on per-pod error rate, not just site error rate.
   - Add a chaos test: break one pod's cache connection at peak load and check ejection within 30 s and site errors under 1%.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Outlier detection | Ejects black-hole pods in seconds | Can eject healthy pods if errors come from bad requests; bound the eject share |
| Dependency-aware readiness | Pod leaves rotation on its own | A shared dependency outage can make every pod unready |
| Degrade without cache | Users still served | Database load rises; must be capacity-planned |
| Round robin instead | No reward for fast failure | Worse tail latency with uneven pods |

**Where this stops working:** if the broken pod returns `200` with wrong or empty content, error-based ejection sees nothing. Then you need semantic health signals, such as response size or a business success rate per pod, compared with peers.

**Edge cases and exceptions:**

- **The panic threshold.** Envoy has a panic threshold: when too many hosts are ejected or unhealthy, it balances across all of them, broken ones included. Know its value and keep ejections well below it.
- **The pod comes back still broken.** After the ejection time, the pod returns and pulls traffic again. Envoy lengthens each repeat ejection, but only readiness that reflects the real fault stops the cycle.

#### Follow-up question and quick answer

> **Follow-up:** Why not just switch to round robin, which can't be fooled by speed?
>
> **Quick answer:** Round robin still sends the broken pod its fair share, so you would have about 1 in N requests failing instead of 40%. That is better, but not fixed. And you lose least-request's tail benefit for healthy pods. Keep least-request and add outlier detection; the problem is a missing error signal, not the algorithm.

> 🔗 **Go deeper:** [Q487. Sixteen gRPC pods and three doing the work](#sa-m10/h-q487-sixteen-grpc-pods-and-three-doing-the-work) · [Q73. Default breaker settings trip on deliberate shedding](#perf-m02/h-q73-default-breaker-settings-trip-on-deliberate-shedding)

### Q103. Sixty-four services on the critical path of one post

> **Scenario.** A social network has 1,100 microservices, and tracing shows that creating a post touches 64 of them synchronously. Each claims 99.95% availability, yet the post journey achieves only about 96.9%, and its p99 is set by whichever service is slowest at the moment. How do you explain the compounding to the executive team, set criticality tiers and dependency rules for the whole estate, and fund the work to shorten the critical path?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** posting a message waits on 64 separate services, and each is very reliable on its own. Multiply 64 small chances of failure together and roughly one post in thirty fails, and about every other post is slowed by some service's bad moment. The executive question is why "very reliable parts" make an unreliable journey, and what to change.

**The everyday analogy:** a government office where a form needs 64 stamps from 64 clerks before you may leave the building. Each clerk is at their desk almost all the time, yet with 64 of them, the chance that at least one is away when you arrive is no longer small. Change the rule so you need six stamps to leave and the other 58 are added later by post, and your visit is quick and nearly always complete. Where the analogy breaks: a clerk is either present or absent, but a service usually degrades by being slow, so the tail latency compounds as well as availability.

#### Architectural answer

**1. Root cause / core challenge**

The scenario's arithmetic is right: 0.9995⁶⁴ ≈ **0.9685**, about 96.9%. Each service's 99.95% allows about 22 minutes of failure a month. The journey's 3.15% failure is about **23 hours a month** of failure-equivalent, because each service fails at a different moment and any one of them breaks the post.

Latency compounds in the same way. If each service meets its p99 99% of the time, the chance that a post hits **at least one** service at its p99 is 1 − 0.99⁶⁴, about **47%**. Roughly every other post is slowed by some service's tail. The journey's median is shaped by the services' p99s.

The cause is architectural, not operational. Creating a post needs maybe six things to happen **before** the user sees "posted": authenticate, validate, store the post, store the media reference, check the policy for blocked content, and acknowledge. The other 58 services (notifications, fan-out, ranking signals, analytics, recommendations, counters, search indexing) were put on the critical path because calling them synchronously was the easiest way to build it.

**For the executive team, use one picture:** 64 light bulbs wired in series. Each is very reliable, but the string goes dark if any one fails. Rewire it so only six are in series, and the rest are on their own circuit.

**2. Production architectural fix**

1. **Set criticality tiers for the estate.**
   - **Tier 1:** on a revenue- or trust-critical journey's synchronous path. Strict SLOs, on-call, capacity tests.
   - **Tier 2:** user-visible but deferrable.
   - **Tier 3:** internal or analytical.
2. **Write the dependency rules.**
   - A Tier-1 service may call another service synchronously only if that service is also Tier 1.
   - Calls to Tier 2 or 3 are asynchronous, or "soft": a strict deadline, a fallback, and no effect on the response if they fail. A soft dependency doesn't compound availability, because its failure doesn't fail the journey.
   - Each Tier-1 journey has a **synchronous dependency budget**, for example at most eight hard dependencies (illustrative). With eight at 99.95%, the journey reaches about 99.6%, without any service getting more reliable.
3. **Shorten the post path.** Write the post and its media reference, publish a "post created" event, and acknowledge. Fan-out, notifications, counters, indexing and ranking consume the event. Content policy stays synchronous if the risk policy requires a check before publication. This is the classic outbox pattern: the post and the event are written in one transaction.
4. **Fund it like a product, not a clean-up.**
   - Name a **journey owner** for "create post", accountable for its end-to-end SLO.
   - Fund a fixed share of each affected team's capacity, for example 15% for two quarters (illustrative), through the portfolio board, with the journey SLO as the success measure.
   - The business case uses your own data: failed and slow posts per day, the effect of post latency on posting rate from past experiments, and the incident hours attributed to the journey.
5. **Measure and govern.**
   - Publish the journey's real-user success rate and p99, and the count of hard dependencies taken from traces weekly, on one dashboard.
   - The architecture forum reviews any new hard dependency on a Tier-1 path, and CI blocks undeclared ones by checking traces from integration tests against a declared dependency list.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Asynchronous fan-out | Removes most hard dependencies | Followers and counters are eventually consistent; seconds of lag |
| Soft dependencies with fallbacks | Failures stop compounding | Fallback paths to build and test |
| Dependency budget | Keeps the path short | Teams lose the easy synchronous call; exceptions need governance |
| Raising each service to 99.99% | Smaller change per team | Expensive, and 0.9999⁶⁴ is still only about 99.4% |

**Where this stops working:** some checks must stay synchronous for legal or trust reasons, such as blocking known illegal content before it is visible. If those checks are many and slow, the lever becomes consolidating them into one well-provisioned Tier-1 service, not making them asynchronous.

**Edge cases and exceptions:**

- **Failures overlap.** The product formula assumes independent failures. Services that share a cluster, DNS or database fail together, so measure the journey's real success rate rather than trusting the arithmetic.
- **Asynchronous doesn't mean optional.** A fan-out consumer that is down for hours means followers never see the post. Add a second SLO, such as "visible in followers' feeds within 30 s" (illustrative), so failures don't just move out of sight.
- **Read-your-own-writes.** After the change, the author may refresh and find their post or post count missing. Serve the author's own view from the write path until the event is processed.

#### Follow-up question and quick answer

> **Follow-up:** A director asks why you can't just demand 99.99% from every team instead.
>
> **Quick answer:** It costs far more per team, and the maths still loses: 64 services at 99.99% give about 99.4%. Removing 56 hard dependencies gets you further for less money, and it also cuts the latency tail, which better availability per service doesn't.

> 🔗 **Go deeper:** [The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain) · [Step 1: decide what leaves the critical path](#messaging-why/h-step-1-decide-what-leaves-the-critical-path) · [Q53. Seven synchronous hops blow an instant-payment deadline](#perf-m02/h-q53-seven-synchronous-hops-blow-an-instant-payment-deadline)

### Q104. Black Friday kill switches nobody has tested

> **Scenario.** A retail group's degradation playbook lists 40 feature flags to switch off on Black Friday, in order, to protect checkout. Nobody knows how much capacity each one frees: last year, turning off reviews saved almost nothing, while live stock badges were consuming 30% of database reads. How do you build a capacity cost for each feature, govern who may switch flags under pressure, and test the playbook at production scale before the peak?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the Black Friday plan is a list of 40 features to switch off in order to protect checkout, but nobody has measured what each switch saves. Last year the first switches saved almost nothing, while one small feature was quietly eating 30% of database reads. Under pressure, a wrongly ordered list wastes the minutes that matter.

**The everyday analogy:** a hot-air balloon is losing height and the crew's checklist says to throw out the cushions first, then the picnic basket. Nobody weighed anything, and the sandbags that would actually help are item 30. Where the analogy breaks: ballast is gone for good, while a flag can be switched back, but a flag also takes time to bite (refresh intervals, caches), whereas a sandbag drops at once.

#### Architectural answer

**1. Root cause / core challenge**

The playbook was ordered by **perceived** value: "reviews feel optional", not by **measured** cost. Two failures followed:

- **Cost is invisible per feature.** Reviews were probably served from a CDN or cache, so switching them off saved almost nothing. Live stock badges hit the database on every product view, so they were the 30% nobody saw.
- **Kill switches are untested code paths.** A flag that hasn't been switched at peak may not reduce load at all. The call might still be made with the result thrown away, or a cache may keep serving. It may even raise load if the fallback is expensive.

A kill switch is only useful if you know three numbers: **capacity freed**, **revenue at risk**, and **time to take effect**.

**Worked example:** suppose the database runs at 90% of its read capacity at peak (illustrative).

| Action | Reads removed | Database utilisation after |
|---|---|---|
| Reviews off (cached, saves about 1%, illustrative) | 1% of 90 | about 89% |
| Stock badges off (30% of reads, from the scenario) | 30% of 90 = 27 | about 63% |

If each flag takes two minutes to switch and confirm (illustrative), the badge flag sitting thirtieth on a perceived-value list arrives about an hour into the incident. Ranked by cost, it is first.

**2. Production architectural fix**

1. **Attribute cost per feature.**
   - Tag every span, database query and cache key with a `feature` attribute: an OpenTelemetry span attribute, a SQL comment or query tag, a Redis key prefix.
   - From production telemetry, compute per feature: database reads, CPU-seconds and cache operations per 1,000 page views, and the share of each shared resource it consumes at peak.
   - Put the results in a **feature capacity register**, refreshed monthly. Stock badges would have shown up at 30% of database reads in the first week.
2. **Measure the switch, not just the feature.** For each flag, switch it off for a small share of traffic (for example 5%, illustrative) at a normal peak hour. Measure the change in database reads, CPU and conversion against the control group. This gives you capacity freed, conversion cost and time to effect for each switch.
3. **Re-order the playbook by value.** Rank flags by capacity freed per unit of revenue at risk. Group them into stages that each free a known share of the bottleneck resource, such as "stage 1 frees 35% of database reads at an estimated 0.2% conversion cost" (illustrative). Drop flags that free nothing; they waste minutes in an incident.
4. **Govern who may switch flags.**
   - **Pre-authorised stages:** the incident commander may switch stages 1 and 2 without asking, because the business owners approved the trade in advance.
   - **Stages with commercial impact,** such as turning off promotions or a payment method, need the named business duty manager's approval, recorded in the incident channel.
   - All flag changes go through one service with an audit trail. Flags live in a managed store such as Azure App Configuration. Know its refresh behaviour: the .NET feature-flag provider refreshes every **30 seconds by default** (Learn), so a switch takes up to that long, plus any cache TTL. Write that delay into the playbook.
5. **Test at production scale before the peak.**
   - **Rehearsal 1, about eight weeks out:** in a production-sized environment, replay last year's peak traffic shape with Azure Load Testing. Drive the database to its limit, run the playbook stage by stage, and record how much each stage freed and how fast.
   - **Rehearsal 2, about four weeks out:** in production during a quiet window, switch each stage for a small traffic share and confirm the effect matches the register.
   - **Freeze:** after the final rehearsal, no new features without a register entry and a tested kill switch.
6. **Measure success:** on the day, checkout p99 stays inside its SLO, every stage used frees what the register predicted (within an agreed margin), and nobody switches a flag outside the playbook.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Per-feature attribution | Real capacity numbers | Instrumentation in every team; telemetry volume |
| Partial-traffic flag tests | Real conversion and capacity data | Small revenue cost during tests |
| Pre-authorised stages | Seconds to act under pressure | Business must agree the trade in advance |
| Production-scale rehearsal | Confidence on the day | Environment cost and weeks of engineering time |

**Where this stops working:** if the bottleneck is checkout itself, such as payment provider limits or the order database, no number of non-checkout flags will help. Then the playbook needs admission control on checkout, such as a waiting room, not more switches.

**Edge cases and exceptions:**

- **Flags interact.** Two flags that read the same cached data free less together than the sum; others free more. Test stages cumulatively, in playbook order, not only flag by flag.
- **A 5% test is lost in noise.** Switching a flag for 5% of traffic barely moves total database load. Measure cost per 1,000 page views in the treatment group, not total load.
- **Channels lag differently.** Web servers refresh flags in seconds, but a mobile app may read flags only at launch, and CDN-cached pages keep the old behaviour until they expire. Measure time to effect per channel and write each into the playbook.

#### Follow-up question and quick answer

> **Follow-up:** A team says its feature can't be switched off because the page breaks without it. What do you require?
>
> **Quick answer:** Every feature on a peak-traffic page must have a tested "off" state, even if it is only a static placeholder. Make that a launch criterion. A feature without an off state is a hard dependency of checkout's capacity, and it has to be capacity-planned like one.

> 🔗 **Go deeper:** [Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code) · [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio) · [Q66. Random shedding drops checkouts but keeps recommendations](#perf-m02/h-q66-random-shedding-drops-checkouts-but-keeps-recommendations)

> **Mini-challenge:** A social network's "send message" journey has 12 hard synchronous dependencies at 99.9% each. One of them is a shared feature-flag service that every app calls on every request. The CTO's plan is to fund all 12 teams to reach 99.95% and buy the flag service a bigger tier. A principal architect counters: make the flag service soft and cut the path to five hard dependencies. Whose plan wins, and why does the flag service worry you most?

<details><summary>Answer</summary>

Do the compounding first ([Q103](#perf-m02/h-q103-sixty-four-services-on-the-critical-path-of-one-post)). Today the journey gets 0.999^12, about 98.8%, which is roughly 8.6 hours of failure in a 30-day month. Twelve teams at 99.95% give 0.9995^12, about 99.4%. Five hard dependencies at the old 99.9% give 0.999^5, about 99.5%. Shortening the path beats a year of SLO work across twelve teams. The flag service is a control-plane dependency sitting on every request's data path ([Q101](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications)). If its p99 rises to 5 s, a 200-thread pool completes only 200 ÷ 5 = 40 calls a second per pod (Little's law), and every journey stalls together. A bigger tier doesn't fix that, but static stability does. Each app caches last-known-good flags and refreshes them in the background. Any call that remains gets a deadline of tens of milliseconds and a small bulkhead. Govern it as a Tier-0 rule, with fan-in mapped from traces.

</details>

## Check your understanding

1. **At quarter-end, KEDA scales payment consumers in front of a core banking system to 200 pods on queue depth. What saturates first, and what should set the pace instead?**

<details><summary>Answer</summary>

The core banking system's 800 TPS ceiling saturates first, because queue depth measures demand, not capacity. More pods add concurrency against a fixed limit, calls outlive message locks, redeliveries start and core load quadruples. Pace from the downstream instead. In-flight = target throughput × healthy latency, so 720 TPS × 0.2 s = 144 concurrent calls, for example 18 pods × 8 each, with `maxReplicaCount` capped at 18 and idempotency keys so redelivery is harmless. See [Q63](#perf-m02/h-q63-queue-depth-autoscaling-overruns-a-core-banking-ceiling).

</details>

2. **A feed cache restarts and is down for 90 s. Afterwards, what saturates first, and why does the cache not refill by itself?**

<details><summary>Answer</summary>

The timeline database saturates first. A cold cache sends it every read, about 20 times its normal read load at a 95% hit ratio, so queries outlive the client timeout. The cache fills only when a database read succeeds, so timed-out reads never populate it, and client retries hold load at three times normal. The two loops keep the system in a metastable state after the trigger has gone. Cut retries and admit only what the database can finish, and the cache can fill ([Q97](#perf-m02/h-q97-feed-outage-that-outlived-its-90-second-trigger)).

</details>

3. **What happens if a live stream's edge cache nodes don't collapse concurrent misses and the origin's fetch time rises from 100 ms to 500 ms?**

<details><summary>Answer</summary>

Every request that arrives while a fill is in flight also misses, so origin load grows with viewers times origin latency. In the [Q84](#perf-m02/h-q84-live-manifests-with-a-2-second-ttl-hammer-the-origin) estimate, about 52,000 manifest requests a second at a 100 ms fetch becomes about 230,000 at 500 ms, and the slower origin causes still more misses. That is a feedback loop, not a capacity gap. Request collapsing alone brings it down to about 8,640 a second, and an origin shield on top brings it to about 9.

</details>

4. **What happens if two active-active regions each run at 65% CPU to process 14,000 TPS between them, and one region is lost?**

<details><summary>Answer</summary>

Each region handles 7,000 TPS at 65%, so its ceiling is about 7,000 ÷ 0.65 = 10,800 TPS. The survivor receives 14,000, about 130% of its capacity. Queues grow without bound, latency passes every timeout, retries push the offered load higher still, and eight minutes of autoscaling arrives too late. The survivor collapses, so a regional incident becomes a full outage. Size for N−1 (17,500 TPS per region, run at 80% after a failover) and shed by criticality in the first minutes ([Q99](#perf-m02/h-q99-two-regions-at-65-percent-cannot-absorb-each-other)).

</details>

5. **A search fans out to 60 shards, and its p99 is set by garbage-collection pauses that hit one replica at a time. Would you hedge, and what would change your answer?**

<details><summary>Answer</summary>

Hedge, because the slowness is uncorrelated and local. Send a duplicate to a different replica of the same shard after the rolling p95. That adds about 5% load per shard, or three hedges per query, provided the losing request is cancelled. Cap it with a hedge budget, and stop hedging to any shard that signals pushback. If the slowness is load, with the whole shard set busy, hedging piles work onto overloaded shards and makes the tail worse, so don't hedge ([Q72](#perf-m02/h-q72-hedging-search-requests-against-a-900-ms-tail)).

</details>

6. **A customer makes a transfer, then checks their balance. Would you serve the balance from an event-fed projection or from a synchronous query to the ledger domain?**

<details><summary>Answer</summary>

Use a synchronous query to the ledger domain's own query API, with read-your-writes: pass the transfer's commit sequence and read from a replica that has reached it. The customer is asking the system of record about their own action. In [Q56](#perf-m02/h-q56-event-driven-by-default-slows-balance-enquiries), four queues and three projections turned 180 ms into a 2.4 s p99, with balances up to 40 s stale. Use events to tell other domains what happened, and keep projections for statements and analytics.

</details>

7. **A service's 300-thread pool calls a dependency that normally answers in 50 ms. The dependency's latency rises to 6 s. How many calls a second can the pool now complete, and what follows?**

<details><summary>Answer</summary>

Little's law says throughput = concurrency ÷ time in system. Normally the pool completes 300 ÷ 0.05 = 6,000 calls a second. At 6 s it completes 300 ÷ 6 = 50 a second, a 120-fold fall. Anything arriving faster than that queues for a thread, so unrelated requests wait behind the slow dependency, as 300 applications did behind one token service in [Q101](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications). Give the call its own small bulkhead and a deadline of tens of milliseconds.

</details>

8. **A query fans out to 40 shards, and each shard request is slow 2% of the time, independently. What share of queries meet at least one slow shard, and how many hedges per query would hedging at the 98th percentile add?**

<details><summary>Answer</summary>

P(at least one slow) = 1 − 0.98^40. Since 0.98^10 is about 0.817, 0.98^40 is about 0.817^4, or 0.446, so about 55% of queries meet a straggler. Hedging only the slowest 2% adds 40 × 0.02 = 0.8 hedges per query, about 2% more shard load, as long as each losing request is cancelled. Fan-out turns a rare shard delay into a common query delay ([Q72](#perf-m02/h-q72-hedging-search-requests-against-a-900-ms-tail)).

</details>

> **Module 2 is complete.** The answers continue in [Module 3 answers](#perf-m03).

## Sources

- [EPC: SEPA Instant Credit Transfer, 10-second maximum execution time](https://www.europeanpaymentscouncil.eu/index.cfm/sepa-instant-payments/sepa-instant-credit-transfer-sct-inst/)
- [ECB: Instant Payments Regulation, daily sanctions check of payment service users (Article 5d)](https://www.ecb.europa.eu/paym/retail/instant_payments/html/instant_payments_regulation.en.html)
- [ESMA: one year to go for T+1 settlement (11 October 2027; allocation and confirmation rules from 7 December 2026)](https://esma.europa.eu/press-news/esma-news/one-year-go-t1-settlement-regulatory-framework-complete-now-lets-make-it)
- [Deloitte: EU T+1 roadmap, allocations and confirmations targeted by 23:00](https://www.deloitte.com/uk/en/blogs/ecrs/pan-european-t-plus-one-transition-is-gaining-momentum-with-publication-of-the-eu-t-plus-one-roadmap.html)
- [Microsoft Learn: Service Bus message transfers, locks and settlement (1-minute default lock, 5-minute maximum)](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-transfers-locks-settlement)
- [Microsoft Learn: Service Bus dead-letter queues (max delivery count default 10)](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [.NET API: ServiceBusProcessorOptions.MaxConcurrentCalls (default 1)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusprocessoroptions.maxconcurrentcalls)
- [.NET API: ServiceBusProcessorOptions.MaxAutoLockRenewalDuration (default 5 minutes)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusprocessoroptions.maxautolockrenewalduration)
- [KEDA: Azure Service Bus scaler (messageCount default 5)](https://keda.sh/docs/2.20/scalers/azure-service-bus/)
- [Build resilient HTTP apps: standard resilience and hedging handler defaults (.NET)](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience)
- [CosmosClientOptions.MaxRetryAttemptsOnRateLimitedRequests (default 9)](https://learn.microsoft.com/en-in/dotnet/api/microsoft.azure.cosmos.cosmosclientoptions.maxretryattemptsonratelimitedrequests?view=azure-dotnet)
- [CosmosClientOptions.MaxRetryWaitTimeOnRateLimitedRequests (default 30 s)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.azure.cosmos.cosmosclientoptions.maxretrywaittimeonratelimitedrequests?view=azure-dotnet)
- [Priority-based execution in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/priority-based-execution)
- [General availability: priority-based execution in Azure Cosmos DB (Nov 2025)](https://devblogs.microsoft.com/cosmosdb/general-availability-priority-based-execution-in-azure-cosmos-db/)
- [API Management backends: circuit breaker and pools](https://learn.microsoft.com/en-us/azure/api-management/backends)
- [Event Hubs features: partitions, epoch consumers and consumer groups](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-features)
- [Envoy adaptive concurrency filter](https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/adaptive_concurrency_filter)
- [Istio traffic management: default timeout and retries](https://istio.io/latest/docs/concepts/traffic-management/)
- [Istio-based service mesh add-on for AKS: limitations and EnvoyFilter](https://learn.microsoft.com/en-us/azure/aks/istio-about)
- [Support policy for the AKS Istio add-on](https://learn.microsoft.com/en-us/azure/aks/istio-support-policy)
- [FCM throttling and quotas](https://firebase.google.com/docs/cloud-messaging/throttling-and-quotas)
- [FCM topic messaging: fan-out limits](https://firebase.google.com/docs/cloud-messaging/android/topic-messaging)
- [FCM HTTP v1 message resource: ttl, priority, collapse_key, APNs defaults](https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages)
- [Sending notification requests to APNs: apns-expiration, apns-priority, apns-collapse-id](https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns)
- [RTS 7 (Delegated Regulation (EU) 2017/584) Article 18: order throttling arrangements](https://www.handbook.fca.org.uk/techstandards/MIFID-MIFIR/2017/reg_del_2017_584_oj/chapter-ii/022.html)
- [Azure Front Door rule set server variables and request header actions](https://learn.microsoft.com/en-us/azure/frontdoor/rule-set-server-variables)
- [Priority Queue pattern (Azure Architecture Center)](https://learn.microsoft.com/azure/architecture/patterns/priority-queue)
- [gRPC deadlines and cancellation in .NET (EnableCallContextPropagation)](https://learn.microsoft.com/aspnet/core/grpc/deadlines-cancellation)
- [gRPC request hedging guide](https://grpc.io/docs/guides/request-hedging)
- [The Tail at Scale (Communications of the ACM, 2013)](https://research.google/pubs/pub40801/)
- [IBM Tailored Fit Pricing for IBM Z](https://www.ibm.com/support/z-content-solutions/tailored-fit-pricing)
- [On-demand capacity reservation (supported GPU series, billing)](https://learn.microsoft.com/en-us/azure/virtual-machines/capacity-reservation-overview)
- [Front Door caching: cache expiration order, Set-Cookie, query strings, per-edge caches](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [Front Door cache purge: path formats, up to 10 minutes to propagate](https://learn.microsoft.com/en-us/azure/frontdoor/cache-purge)
- [Front Door FAQ: 100 URLs per purge request, 90-second keep-alive, HTTP/2 to clients, HTTP/1.1 to origins, no header cache keys](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-faq)
- [Front Door compression: gzip and Brotli, 1 KB to 8 MB, caching required](https://learn.microsoft.com/en-us/azure/frontdoor/standard-premium/how-to-compression)
- [Front Door TLS: TLS 1.2 and 1.3, TLS offload at the edge](https://learn.microsoft.com/en-us/azure/frontdoor/end-to-end-tls)
- [Front Door routing architecture: unicast PoP selection](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-routing-architecture?pivots=front-door-standard-premium)
- [API Management cache-store policy: fixed duration, built-in cache shared per region](https://learn.microsoft.com/en-us/azure/api-management/cache-store-policy)
- [Azure Managed Redis overview: tiers, Flash Optimized sizes, geo-replication by tier](https://learn.microsoft.com/en-us/azure/redis/overview)
- [Azure Managed Redis architecture: Flash Optimized keys in RAM, 20% reserved memory, no scale-down](https://learn.microsoft.com/en-us/azure/redis/architecture)
- [Azure Managed Redis monitoring reference: cachehits, cachemisses, usedmemory, evictedkeys](https://learn.microsoft.com/en-us/azure/redis/monitor-cache-reference)
- [ASP.NET Core response compression: Brotli, gzip, Zstandard defaults, CRIME and BREACH](https://learn.microsoft.com/en-us/aspnet/core/performance/response-compression)
- [SignalR MessagePack hub protocol](https://learn.microsoft.com/en-us/aspnet/core/signalr/messagepackhubprotocol)
- [Azure Cosmos DB HTTP status codes: 409 Conflict on a duplicate id](https://learn.microsoft.com/en-us/rest/api/cosmos-db/http-status-codes-for-cosmosdb)
- [RFC 8470: Using Early Data in HTTP (425 Too Early)](https://www.rfc-editor.org/rfc/rfc8470.html)
- [RFC 8216: HTTP Live Streaming (three target durations, reload timing)](https://www.rfc-editor.org/rfc/rfc8216.html)
- [NGINX proxy module: proxy_cache_lock and proxy_cache_use_stale updating](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)
- [Istio ambient mode overview](https://istio.io/latest/docs/ambient/overview/)
- [Istio ambient mode reaches GA in 1.24](https://istio.io/blog/2024/ambient-reaches-ga/)
- [ACNS WireGuard encryption concepts (scope, FIPS, throughput note)](https://learn.microsoft.com/en-us/azure/aks/container-network-security-wireguard-encryption-concepts)
- [Cilium mTLS for AKS public preview (Tech Community, March 2026)](https://techcommunity.microsoft.com/blog/azurenetworkingblog/announcing-public-preview-cilium-mtls-encryption-for-azure/4504423)
- [Event Hubs scalability: throughput units, processing units, partitions](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability)
- [Event Hubs Schema Registry concepts](https://learn.microsoft.com/en-us/azure/event-hubs/schema-registry-concepts)
- [Event Hubs for Apache Kafka overview (compression)](https://learn.microsoft.com/en-us/azure/event-hubs/azure-event-hubs-apache-kafka-overview)
- [API Management: import a gRPC API (tier support)](https://learn.microsoft.com/en-us/azure/api-management/grpc-api)
- [API Management self-hosted gateway overview](https://learn.microsoft.com/en-us/azure/api-management/self-hosted-gateway-overview)
- [API Management protocols and ciphers](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-manage-protocols-ciphers)
- [Istio DestinationRule reference: outlier detection defaults, LEAST_REQUEST](https://istio.io/latest/docs/reference/config/networking/destination-rule/)
- [Envoy outlier detection](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/outlier)
- [Envoy load balancers: least request](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers)
- [AKS cluster autoscaler overview](https://learn.microsoft.com/en-us/azure/aks/cluster-autoscaler-overview)
- [AKS capacity reservation groups for node pools](https://learn.microsoft.com/azure/aks/use-capacity-reservation-groups)
- [App Configuration feature flags in a .NET background service (30-second default refresh)](https://learn.microsoft.com/en-us/azure/azure-app-configuration/quickstart-feature-flag-dotnet-background-service)
