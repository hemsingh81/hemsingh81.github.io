---
title: Module 2 answers · Application and distributed-systems performance (Q53–Q104)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full answers to the Module 2 performance engineering scenarios, at Solution Architect and Enterprise Architect level. Topics are waiting calls and background calls, time budgets, overload, timeouts, retries, breakers and bulkheads, caching, data formats and connection cost, and chain failures. Each answer gives the root cause, the production fix, the costs, the limit of the fix, and a harder follow-up question.
---

This page answers 52 questions about speed in applications and in systems spread over many services. You'll see how waiting, retries, caches and shared parts decide what users feel. These problems are easier once you know which step is holding the others up.

## Learning objectives

After reading this page, you'll be able to:

- Decide which steps a user must wait for, and which can run in the background.
- Keep queues, retries and time limits from making an overload worse.
- Choose cache layers and message formats that stay fast and correct.
- Stop one slow or broken part from bringing down the whole system.

## In short

This page has the full answers to Module 2 of the performance engineering interview bank. The scenarios come from banking, e-commerce and social networks. They cover these topics:

- Calls that wait for a reply (synchronous) and work done later (asynchronous).
- Latency budgets (how much time each step may use).
- Backpressure (telling senders to slow down) and load shedding (refusing some work).
- Timeouts, retries, circuit breakers and bulkheads (separate limits, so one failure stays small).
- Caching at several levels, and removing old cached data.
- The cost of data formats and network connections.
- Cascading failures (one failure causes the next).

**All 52 answers are here: Q53–Q104.** 30 are at Solution Architect level and 22 at Enterprise Architect level. Each answer says which. The previous module is [Module 1 answers](#perf-m01). The next module is [Module 3 answers](#perf-m03). The titles are also in the [master index](#perf-index/h-module-2-application-and-distributed-systems-performance-q53-q104).

We checked product behaviour, defaults, limits, versions and dates in December 2026. We used Microsoft Learn and other official documentation. The pages we used are listed under Sources.

- Some scenarios assume something the documentation does not confirm. The answer then says so.
- Anything we could not confirm is marked "check the current docs".
- Code marked "shape only" shows the idea. It is not a tested script.
- Times, volumes and ratios that are not in a scenario are illustrative.
- We give no prices, except the figures in the scenarios.
- All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon. Then an everyday scene that works the same way. Then where that comparison is not true. |
| **1. Root cause / core challenge** | The resource that runs out first. The hidden limit or dependency. How to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | First reduce the harm. Then fix it for the long term. Then add a guardrail (an automatic safety check). Enterprise Architect answers also say how all teams keep following it: the standard, the funding or the rules. |
| **3. Key trade-offs** | What the fix costs. The last point says where it stops working. |
| **Edge cases and exceptions** | Unusual inputs, timing clashes and platform exceptions that change the answer. What to do about each. |
| **Follow-up** | The interviewer's next, harder question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example**. It uses the scenario's numbers in the maths. Each section ends with a **mini-challenge**. The page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read.
>
> 1. Use 30 seconds to name the resource that runs out first. Give a number for it.
> 2. Use two minutes to give the fix, in order.
> 3. Use 30 seconds for the trade-offs.
>
> Interviewers notice if you ask for a bigger server size before you name the real limit.

## Synchronous versus asynchronous orchestration and latency budgets (Q53–Q61)

### Q53. Seven synchronous hops blow an instant-payment deadline

> **Scenario.** A pan-European instant-payments processor runs seven steps on every payment, one after another. They are sanctions screening, fraud scoring, limits, ledger posting, the fee engine, customer notification and the scheme gateway. Its internal deadline is 5 seconds. At 1,200 TPS (transactions per second), the chain's p99 is 3.8 s. At month-end, at 3,000 TPS, p99 reaches 6.2 s. Then 0.8% of payments time out and are rejected. Which steps must stay on the critical path, and which move to after the ledger commit? How do you share the 5-second budget between them?

> **The idea:** Each step a user waits for adds its own queue and delay. Keep only the steps that decide the result, and do the rest afterwards.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every instant payment waits for seven checks, one after another. On the busiest day of the month, the line at each check grows. Some payments then run out of time. So "instant" fails at the worst moment, and customers see it.

**The everyday analogy:** think of an airport on a busy holiday. Every passenger must pass seven desks in a row. One desk sells souvenirs. Another posts a postcard home. On the busiest day, the souvenir line makes people miss flights. Move souvenirs and postcards to after the gate. Then only the desks that decide if you can fly are in your way.

Where the analogy is not true: a waiting passenger costs the earlier desks nothing. A waiting payment keeps holding resources at every earlier step. These are a thread, a connection and a reservation of money in the ledger (the account records).

#### Architectural answer

**1. Root cause / core challenge**

Seven steps in a row means seven queues. Queues grow faster than load grows. At month-end, 2.5 times more payments arrive.

Look at one step that is 35% busy at 1,200 TPS:

- At 3,000 TPS it is about 88% busy.
- Waiting time grows with ρ/(1−ρ). ρ is how busy the step is, from 0 to 1.
- So the value goes from about 0.5 to about 7.
- Waiting is then roughly 13 times worse. This is an estimate for one server.

One or two steps this busy are enough to move the whole chain's p99 from 3.8 s to 6.2 s.

Little's law says: items in the system = arrival rate × time each one stays.

- 3,000 TPS × about 3 s average = about 9,000 payments in progress.
- Each one holds a thread, a connection and often a ledger reservation.

Fees and notification should never be in this waiting chain. They do not change whether money moves.

Sanctions screening on every payment is also an old practice. This applies to instant euro credit transfers. The amended SEPA Regulation (the Instant Payments Regulation) has Article 5d.

It requires payment providers (PSPs) to check their own users against EU targeted financial sanctions, at least daily. That is a check on each customer, not on each payment. Your policy may still need a payment check against other lists.

If so, keep it, but match against a list held in memory.

The outer limit comes from the euro instant payment scheme (SCT Inst). It allows at most 10 seconds from start to end. Your 5 s deadline leaves the rest to the clearing service (CSM) and the receiver's bank.

**How to prove it:**

- Record one trace span (a timed record) for each step.
- At month-end, draw each step's p99 against how busy it is: CPU, connections in use, queue depth.
- The step whose line turns upwards first is the one to fix.
- For each timeout, record which step was running when the deadline ended.

**2. Production architectural fix**

1. **Sort each step with one question: does its answer decide if money moves now, or how much?**

| Step | Decides now? | Where it goes |
|---|---|---|
| Sanctions | Yes, for lists still checked on each payment | Critical path (the steps the payment waits for), in memory |
| Fraud | Yes | Critical path, with a strict deadline |
| Limits | Yes | Critical path, with a local counter |
| Ledger | Yes | Reserve the money before the gateway. Finalise after. |
| Scheme gateway | Yes | Critical path |
| Fee engine | No. The price is known in advance. | After the ledger commit (the save) |
| Notification | No | After the ledger commit |

2. **Move fees and notification after the commit. Use a transactional outbox.**
   - An outbox is a table of messages to send, saved together with the data.
   - The ledger writes the payment entry and an outbox row in one commit.
   - A relay process then publishes "payment settled". The fee posting and notification services receive it.
   - Maybe the fee must be in the same ledger entry. Then read the price from a table held in the process memory. Refresh it when prices change. This takes microseconds, so it is not an extra step.
3. **Divide the 5 s by who controls each part.** You do not control the scheme part. So give it the biggest share, and keep a reserve (illustrative):

| Part | p99 time budget |
|---|---|
| Receive and validate | 50 ms |
| Sanctions, in memory | 100 ms |
| Fraud | 150 ms |
| Limits | 30 ms |
| Ledger reserve | 100 ms |
| Gateway, CSM and receiver's bank | 3,000 ms |
| Ledger finalise | 100 ms |
| Reserve for timing changes and one retry | 1,470 ms |

   Your internal steps add up to 530 ms. The old chain spent most of its 6.2 s waiting in queues inside those steps.

4. **Pass one deadline along the whole chain.**
   - Set an exact end time when the payment arrives.
   - Each step sets its timeout to the smaller of two values: its own share, or the time left.
   - A step refuses work that it cannot finish in time.
   - Before the gateway call, check the time left. If it is less than the scheme's share, reject early and release the reservation. This is better than a timeout inside the scheme.
5. **Give each critical step its own pool** (a fixed set of connections or workers). Size it as peak TPS × p99 latency.
   - Fraud needs 3,000 × 0.15 s = 450 calls at the same time.
   - Add some spare on top.
6. **Prove it** with a load test at 4,500 TPS (1.5 times month-end), using a fake scheme. The internal steps must stay under 530 ms at p99. They must cause no rejected payments.

**3. Key trade-offs**

- Fees are posted after the commit. For a short time the balance does not include them. Show them as pending.
- Daily customer screening is only as good as that job is up to date. So give the job its own SLO (a target for how well it must work).
- Strict deadlines turn slow successes into fast failures. So give fraud a backup answer that is not an automatic refusal.
- **Where this stops working:** sometimes the CSM or the receivers' banks are the slow part at month-end. Then no internal change helps. The scheme's own timeout and status-check rules decide the result. The 1,470 ms reserve is all you control.

**Edge cases and exceptions:**

- **Server clocks do not agree.** All steps compare the time with one end time. Say one server's clock is 300 ms fast (illustrative). It then rejects payments that still had time. So also pass the time left in milliseconds. Each step subtracts the time it used. Raise an alert when the measured difference between server clocks is large.
- **A timeout after you have called the gateway.** You no longer know if the scheme made the payment. Do not release the reservation as if the payment failed. Mark it "unknown". Ask the scheme for the status first. Only then refund, retry or tell the customer anything.

#### Follow-up question and quick answer

> **Follow-up:** The fraud team says scoring after the ledger commit would save 150 ms. Why not?
>
> **Quick answer:** The receiver's bank credits an instant payment at once. To get the money back, you must request a recall, and the other side may refuse. So the fraud decision must come before the gateway. Calculate the expensive fraud inputs earlier, but keep the decision in the waiting chain.

> 🔗 **Go deeper:** [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Q175. Cold secondary region breaks the instant-payment deadline](#perf-m04/h-q175-cold-secondary-region-breaks-the-instant-payment-deadline)

### Q54. Eleven synchronous calls inside one checkout

> **Scenario.** A fashion marketplace's order service makes 11 calls, one by one, before it shows "order confirmed". These are tax, inventory, payment, fraud, loyalty points, recommendations, gift wrap, email, analytics, warehouse allocation and a partner tracker. Checkout p50 is 380 ms and p99 is 2.9 s. During a 20x flash sale, the loyalty service's p99 reaches 4 s. It holds checkout threads until checkout itself stops. Which steps must finish before confirmation, and which become events? What does the shopper see if loyalty points arrive 10 minutes late?

> **The idea:** If checkout waits for eleven systems, any slow or broken one affects it. Wait only for what makes the order real and paid.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** checkout waits for eleven systems before the shopper sees "order confirmed". Several of them do not decide if the order is real. During a big sale, one unimportant system slows down. It then slows every order, on the day that earns the most.

**The everyday analogy:** think of a busy restaurant on a Friday. The waiter will not bring your main dish yet. First the dessert chef and the person writing thank-you cards must reply. When the dessert chef is late, every waiter stands waiting. Nobody takes new orders, and the whole room stops. Bring the main dish when it is cooked. Let dessert and the card come later.

Where the analogy is not true: diners notice if dessert never comes. A lost loyalty message disappears and nobody notices. So you must compare records and alert on waiting messages.

#### Architectural answer

**1. Root cause / core challenge**

Checkout works only if all 11 systems work. Its speed depends on the slowest one. The p50 is 380 ms but the p99 is 2.9 s. This shows the slow tail.

- One call is in its own slowest 1% with a chance of 1%.
- With 11 calls, the chance that at least one is slow is 1 − 0.99^11.
- That is about 10%.
- So one checkout in ten meets a slow system.

The full stop comes from Little's law. Requests waiting on loyalty = checkout rate × loyalty time.

- Take a normal rate of 150 checkouts a second (illustrative).
- At 20 times that, it is 3,000 a second.
- 3,000 a second × 4 s = 12,000 requests waiting on loyalty alone.

Any fixed set of threads or connections smaller than that becomes full. Then tax, payment and inventory calls must wait behind loyalty calls. A minor service stopped the part that earns money, because nothing kept them separate.

**How to prove it:**

- Compare the number of requests in progress in checkout (or the thread queue length) with loyalty's p99 during the sale. They rise together.
- Look at the traces. Some checkouts that never reached loyalty are also waiting. They could not get a thread.

**2. Production architectural fix**

1. **Sort the 11 calls with the shopper's one question: "is this order real and paid?"**

| Must finish before "confirmed" | Becomes an event (a message handled later) after commit |
|---|---|
| Tax (calculated at the basket, checked again only if the address changed) | Loyalty points earned |
| Fraud | Recommendations |
| Inventory reservation | Gift wrap instruction |
| Payment authorisation | Email |
| | Analytics |
| | Warehouse allocation |
| | Affiliate tracker |

   The shopper already chose gift wrap. The order saves that choice. The wrap service learns about it from the event. At checkout, warehouse allocation only needs to reserve stock somewhere in the network. Choosing the warehouse can happen later.

2. **Save once, publish once.**
   - Write the order and an `OrderPlaced` outbox row in one transaction.
   - A relay publishes it to a topic (a message channel). Each consumer has its own subscription.
   - So a slow loyalty consumer only builds up its own queue.
   - Every consumer is idempotent on the order ID (handling the same message twice has no extra effect).
   - The affiliate tracker decides money owed to partners. So deliver its messages at least once, and compare with orders every day.
3. **Make the other four calls shorter.**
   - Run tax and fraud at the same time. Then reserve stock. Then authorise payment.
   - Give each call a bulkhead (its own limit of calls at one time).
   - Give each a timeout based on its measured p99, and a backup answer.
   - If fraud times out, use a simple rule-based score. Do not refuse the order.
4. **What the shopper sees when points are late.**
   - The confirmation page shows "You'll earn 240 points" (illustrative). Checkout calculates this itself, from cached earning rules and the basket.
   - The account page shows the points as pending until the loyalty service adds them.
   - If they are still missing after an hour, a checking job sends the order event again.
   - The shopper sees that the promise is kept. The points do not simply go missing.
5. **Guardrail.**
   - Alert on the p99 outbox delay, and on the age of waiting messages in each subscription.
   - Run a load test that slows loyalty to 4 s. Checkout p99 must not change.

**3. Key trade-offs**

- Points that stay pending for ten minutes cause some support calls. A clear "pending" label usually costs less than a stopped sale.
- Seven consumers and an outbox add more parts. Someone must now own consumer delay, failed messages (dead letters) and sending messages again.
- Running tax and fraud at the same time loses a little information. Fraud cannot see the final tax amount. This rarely matters.
- **Where this stops working:** when the shopper pays with points. Loyalty is then a way to pay, not an extra step. Spending points must stay a waiting call, with its own bulkhead and timeout. If loyalty is down, hide "pay with points". Do not block checkout.

**Edge cases and exceptions:**

- **The payment is authorised, but saving the order fails.** The shopper's money is held, and there is no order. So save the order as pending before you authorise. Run a clean-up job. After a few minutes, it cancels any authorisation that has no saved order.
- **The cancel arrives before the points.** A shopper cancels within seconds. The loyalty consumer is behind, and processes `OrderCancelled` before `OrderPlaced`. Put an order version number on every event. Consumers apply only newer versions. Then they never add points for a cancelled order.

#### Follow-up question and quick answer

> **Follow-up:** Marketing says recommendations on the confirmation page make shoppers buy more. Do they stay synchronous?
>
> **Quick answer:** Show the confirmation page without them. After the page loads, the browser asks for recommendations, with a 150 ms server budget and an empty list as backup. You keep the extra sales, and saving the order never waits for a ranking model.

> 🔗 **Go deeper:** [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q184. Per-service p99 targets miss checkout budget](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget)

### Q55. Nine-second photo post made asynchronous

> **Scenario.** A photo-sharing app does everything while the poster waits: upload, conversion into five sizes, automatic moderation and sending to followers. At p95, the poster waits 9 s before the post appears. Product wants the author to see the post in under 1 s. If work moves to the background, followers see it later, and a post may show before moderation ends. How do you design the background pipeline and the author's view of their own post? Which measures prove it feels faster, without harmful content being visible for longer?

> **The idea:** The author only needs to see their own post. Work meant for the audience can run in the background.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** after tapping "Post", people wait nine seconds. In that time the app does work that only their followers need. The wait stops people posting. Then the business loses the content that brings everyone else back.

**The everyday analogy:** think of a post office at Diwali. The clerk stamps your parcel and gives you a receipt. You leave in seconds. Sorting, the check for banned items and delivery happen later. The check happens before the van leaves, not after the parcel arrives.

Where the analogy is not true: a receipt is never taken back. But the author's early copy can still change to "couldn't post" if moderation blocks it.

#### Architectural answer

**1. Root cause / core challenge**

The 9 s is mostly work that only followers need. The author needs one thing: to see their post. The other work is all for the audience:

- converting the photo into five renditions (size versions)
- moderation (checking for harmful content)
- fan-out (copying the post to every follower's feed)

Fan-out costs more when there are more followers.

The scenario suggests a choice that is not real. "Async means a post may show before moderation" is true only if fan-out runs before the moderation result. Make moderation the gate before fan-out. Then followers never see an unchecked post. The author sees only their own upload, which they already have.

So other users are not exposed to harmful content for longer. The time can even get shorter. A separate moderation stage is easier to keep fast than a 9 s waiting chain under load.

**How to prove the current split:** break the 9 s into spans (timed steps in a trace). Expect conversion and fan-out to take most of it, with moderation in the middle.

**Worked example:** an illustrative split of the 9 s p95:

- Upload: 2.0 s.
- Five renditions, one after another: 4.0 s.
- Moderation: 1.5 s.
- Fan-out: 1.5 s.

Now upload while the user types the caption. Do the rest after the response. Then the author waits only to save the post row, about 0.3 s. That is roughly 30 times faster.

**2. Production architectural fix**

1. **Upload before "Post".**
   - The user picks a photo.
   - The client asks for an upload URL that lasts a short time and can only write. This is a user-delegation SAS on Blob Storage (the valet-key pattern).
   - The upload starts while the user writes the caption.
   - Tapping "Post" then only sends the details about the post.
2. **Create the post in under 1 s.** The API writes the post row with `state = processing` and `visibility = author-only`. It also writes an outbox event (a message saved with the row, to be sent later). It returns the post ID. Target p95 is under 300 ms on the server.
3. **Let the author read their own write.**
   - The client puts the local image into the profile and feed at once (optimistic UI: show success before it is confirmed). It is tracked by post ID.
   - The server reads the author's own "recent posts" from the primary store for a few minutes after a write. It does not use a replica or feed cache that may be behind.
   - The author's session holds the time of the last write. So any server can apply this rule.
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

   Moderation runs on the first, small rendition. So it does not wait for all five. The other renditions run in parallel. Fan-out starts on "allow" and uses each rendition as it is ready. Accounts with very many followers use fan-out on read (followers fetch the post when they open the feed). So a celebrity post does not create a hundred million writes.

5. **Time budgets (illustrative):**
   - Fast rendition p95: 1.5 s.
   - Moderation result p95: 2 s.
   - Visible to followers p95: under 10 s for normal accounts.
6. **Measures that prove both goals:**

| Question | Metric |
|---|---|
| Did the author's wait fall? | Time from tap to visible, measured on the client, p50 and p95 (target under 1 s) |
| Do followers wait too long? | From post created to the first view by a follower, p95 |
| Did harmful content stay visible longer? | Views by non-authors before a moderation result (must be 0) |
| Is moderation keeping up? | Result time p95 and p99, age of the queue |
| Did safety results change? | Views of posts that were later removed, per 1,000 removals |

   Run it as a holdback experiment: keep 5% of users on the old path. Then you can compare both safety and speed.

**3. Key trade-offs**

- Followers see posts a few seconds later than the author does. For a photo feed, nobody notices. For breaking news, they do.
- The early copy on screen must handle failure. If conversion or moderation rejects the post, the author's copy needs a clear "couldn't post" message.
- A queued pipeline needs alerts on waiting work. If moderation is down, posts are now late instead of failing.
- **Where this stops working:** when people must check a large share of posts. Holding fan-out then makes followers wait minutes or hours. You then need risk levels. Publish trusted accounts using the fast automatic check. Hold only high-risk posts.

**Edge cases and exceptions:**

- **Edits after "allow".** The author changes the photo or caption after the post is live. Treat each version as new content that goes through moderation again. Followers keep seeing the last allowed version until the new one passes.
- **Delete before the result.** The author deletes while conversion is still running. A late fan-out worker then publishes the post anyway. Write a tombstone (a "deleted" marker). Every stage checks the post's state before it acts. Then a queued job cannot bring back a deleted post.

#### Follow-up question and quick answer

> **Follow-up:** A follower opens the author's profile directly before the moderation result. What do they see?
>
> **Quick answer:** Nothing new. For everyone except the author, the profile shows only posts that passed, the same as fan-out. The gate belongs to the post. Every read path checks it, not only the fan-out worker.

> 🔗 **Go deeper:** [Pattern: Claim Check](#dp-claim-check-async/h-pattern-claim-check) · [Deep dive 1 · Fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Q20. Read-your-writes consistency](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency)

### Q56. Event-driven by default slows balance enquiries

> **Scenario.** A retail bank has 140 teams. Its board ordered "event-driven by default". Two years later, a mobile balance check passes through four queues and three projections. Its p99 is 2.4 s. The old mainframe transaction took 180 ms. Customers see old balances for up to 40 s after a transfer, so call-centre volume is up 15%. How do you rewrite the company standard to say when a simple request and reply is right? What speed evidence must each team show?

> **The idea:** Events are good for telling other parts that something happened. A question that needs an answer now is better as a direct request and reply.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank made a rule so its systems would not depend on each other. Now the simplest question, "how much money do I have?", is slow and sometimes wrong. Customers who just moved money see the old balance and phone the bank.

**The everyday analogy:** think of a cricket ground. The scorer's book is always right. But runners update the big scoreboard by passing notes through four people and three small boards. People who just saw a six see the old score for half a minute. Some phone the ground to ask why.

Where the analogy is not true: 30,000 people cannot all read the scorer's book. That is why projections (copies of data built for reading) exist. The standard keeps them for heavy reads across several areas. It bans them only where fresh data is the whole point.

#### Architectural answer

**1. Root cause / core challenge**

The rule answered the wrong question. Events (messages saying "this happened") are the right way to tell other domains (business areas) a fact. They are the wrong way to answer a customer's question about their own money.

- Each queue adds broker time, consumer batching and polling.
- Each projection adds a write and a read.
- Seven asynchronous steps give 2.4 s at p99 when the system is quiet.
- Under load, the delay of the slowest projection decides how old the data is. Here it is 40 s.

The cost is no longer only an IT cost. A 15% rise in call-centre volume is a running cost with a price for each call. That is the business reason to change the standard.

**How to prove it:**

- Put the original time on each event. For each read model, chart how old events are when they reach the projection (a histogram).
- Every minute, make test transfers from a test account. Measure the time until the balance API shows them.
- Tag call-centre contacts by reason, so you can count "balance not updated" calls.

**Worked example:** a rough, illustrative split of the 2.4 s:

- Four queues at about 300 ms each (broker hand-off, prefetch, polling) is 1.2 s.
- Three projections at about 400 ms each is another 1.2 s.
- The mainframe did this with one 180 ms read.

Say the call centre took 200,000 contacts a month before (illustrative). Then 15% is 30,000 extra a month. Multiply by the cost per contact. That is the budget for the fix.

**2. Production architectural fix**

1. **Rewrite the standard as a rule for choosing, not one default.**

| The caller needs | Use |
|---|---|
| An answer from the system of record (the master data), mainly after the caller's own action | A direct request and reply to the service that owns the data |
| An immediate yes or no to a command | A waiting call, with a deadline |
| To tell other domains a fact | Events |
| Long-running work, or work sent to many places | Events, or a workflow |
| A large number of queries across domains | A projection, only if it is fresh enough at peak |

   The rule is: "events between domains, request and reply for queries inside the owning domain". A projection is allowed on a user-facing path only with a published staleness budget (how old the data may be).

2. **Fix the balance check first.**
   - Serve it from the ledger domain's own query API.
   - That API reads its database, or a replica with read-your-writes. Pass the commit sequence number from the transfer, and wait until the replica has it.
   - Keep the projections for statements and analytics.
   - Target p99 is 250 ms, close to the mainframe's 180 ms.
3. **Evidence each team must show at design review and at every major release:**
   - A **journey latency budget**: a p99 limit for each hop. Together they meet the journey target. Measure it in a peak load test (1.5 times the forecast peak).
   - A **staleness budget** for every read model on a user path, with the measured p99 age of events at peak.
   - The **number of hops** from the user to the system of record. Give a reason for every asynchronous hop.
   - A **production SLI** (measured service level) for both: p99 latency and p99 data age, on the team's dashboard.
4. **Check it automatically.** A test in the build pipeline reads the list of service dependencies. It flags any user query that crosses an asynchronous hop without a stated staleness budget.
5. **Governance (who decides).**
   - The design authority owns the standard. Domain architects approve exceptions as ADRs (decision records) with an end date.
   - The ledger and payment journeys go first, because they cause the call-centre cost. Then the top 20 customer journeys. Then the automatic check for everyone.
   - The call-centre saving pays for the fix: tagged contacts × cost per contact.
6. **Measure success** like this:
   - "Old balance" contacts return to the level before the programme.
   - Balance p99 is at or below 250 ms.
   - Every read model on a user path stays inside its staleness budget at month-end peak.

**3. Key trade-offs**

- Waiting calls tie availability together. The balance screen now needs the ledger domain to be up. Keep that path short: one hop to the owner. As a backup, show the last known balance with a clear label.
- Owners must now be big enough for the read load they used to send to projections.
- Teams will think the rule is a step backwards. Explain it as the board's goal (less dependence between systems) with a speed limit, not a retreat.
- **Where this stops working:** when the owning store cannot handle the reads, for example on salary day. Then a projection or cache is right again. It needs updates pushed to it and a read-your-writes token. So the standard must allow this, with evidence.

**Edge cases and exceptions:**

- **The person receiving did nothing.** The token helps only the customer who made the transfer. The person receiving at the same bank has no token. So their balance may be behind. Serve both from the owner's query API. Remember that the token protects only the person who acted.
- **"Available balance" crosses domains.** Card holds live in another domain. So teams build a cross-domain projection again under a new name. The standard must name one owner for available balance. That owner receives holds as commands or events, and answers the query itself.

#### Follow-up question and quick answer

> **Follow-up:** A team says its projection meets a 2-second staleness budget on average. Is that enough?
>
> **Quick answer:** No. The budget is a p99 at peak, measured from the event's original time. It is not an average on a quiet day. Ask for the chart of data ages from the last month-end, and a test-transfer check. Averages hide exactly the 40-second cases that customers phone about.

> 🔗 **Go deeper:** [CQRS, explained simply](#services-data/h-cqrs-explained-simply) · [Q15. Enterprise staleness budget for 60 teams](#perf-m01/h-q15-enterprise-staleness-budget-for-60-teams) · [Q154. Offloading balance enquiries from the mainframe](#perf-m03/h-q154-offloading-balance-enquiries-from-the-mainframe)

### Q57. Workflow engine caps order throughput at 25,000 a minute

> **Scenario.** A grocery delivery marketplace runs order fulfilment through one central workflow engine with 18 steps. Each order writes about 14 state changes to the engine's store. Peak demand is forecast at 40,000 orders a minute. But the store throttles at 25,000, so the backlog grows by 15,000 orders every peak minute. Choreography (each service reacts to events, with no central controller) would remove this limit but lose the full view. Do you shard the orchestrator, move the busy steps to choreography, or mix both? How do you prove the new limit?

> **The idea:** A workflow engine saves its progress many times for each order. Its limit is the number of writes, not the number of orders.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** one system moves each grocery order through 18 steps. It writes so many records per order that its storage stops at 25,000 orders a minute. Demand will be 40,000. So 15,000 orders pile up in every minute of peak, and delivery times are missed.

**The everyday analogy:** think of a hospital ward. Nurses queue at one desk to write every small action in one book: temperature taken, pillow fixed, medicine given. Write in the book only what must never be done twice, such as giving medicine. Keep routine checks on the chart by the bed. Open a second desk for half the beds.

Where the analogy is not true: in an emergency, a nurse can skip the desk and write later. A workflow engine (software that runs steps in order) cannot improvise. So every step that is not recorded must be safe to repeat after a crash.

#### Architectural answer

**1. Root cause / core challenge**

The limit is the number of writes, not the number of orders.

- 40,000 orders a minute × 14 transitions (state changes) = 560,000 writes a minute, about 9,300 a second.
- The store's limit of 25,000 orders a minute × 14 = 350,000 writes a minute, about 5,800 a second.
- So you need about 1.6 times the write capacity.
- To keep 25% spare room, you need about 2.1 times.

Check three things before you choose:

- **Write amplification (one action causing many writes).** In most engines, one "transition" is several store operations: a history entry, a queue message, sometimes a timer. Count operations per order, not transitions.
- **Hot keys (one very busy part).** The store may be split by something like dark-store ID (a delivery-only shop). Then the throttling may come from one busy partition. Splitting by order alone will not help.
- **Checkpoints you do not need.** Many of the 14 transitions record steps with no effect outside the system. These could safely run again.

A one-hour peak with today's design leaves 15,000 × 60 = 900,000 orders waiting. For grocery delivery times, that is a business outage.

**How to prove it:** use the engine's metrics to count store operations for each order type. Also group the throttle events by partition key.

**2. Production architectural fix**

Use a mix of methods. Cut writes before you shard (split the data across several stores).

1. **Cut checkpoints.**
   - Save state only where the workflow does something it must not repeat: taking payment, giving out the picking job, sending the courier, refund.
   - Group steps that always give the same result (price check, substitution rules, time slot check) into one activity with one checkpoint.
   - Say you go from 14 transitions to 6 (illustrative). Then 40,000 × 6 = 240,000 writes a minute.
   - That fits under the 350,000 limit, at about 69% of capacity.
2. **Use choreography for the side steps, not the main path.**
   - Status updates, customer messages, ETA updates, loyalty and analytics do not decide what happens to the order.
   - The orchestrator (central controller) sends one event for each main step. Those services listen for it.
   - This removes writes from the store, and you keep control of money and stock.
3. **Shard what is left.**
   - Run N copies of the engine, each with its own store. Choose the copy by a hash of the order ID.
   - With 6 transitions, N = 2 gives about 35% use per shard at peak. A failure also affects fewer orders.
   - Keep N a power of two, so you can split again.
   - Some workflows must work across many orders, such as picking waves in each dark store. Keep those on a separate, low-volume orchestrator, split by store.
4. **Keep the full view on purpose.** You lose the view with choreography only when nobody records the steps.
   - Every step sends an event with the order ID and step name to an order-timeline store.
   - This is true for steps inside and outside the orchestrator.
   - Traces carry the same correlation ID (one ID that links all the records).
   - Operations staff get one timeline for each order. It is built from events, not from the engine's own history.
5. **Prove the new limit.**
   - Step load test: raise the load to 60,000 orders a minute (1.5 times the forecast). Use the real mix of steps, timers and failures. Hold each level for 15 minutes.
   - To pass: no store throttles, a backlog that does not grow, and order-to-dispatch p99 within its target.
   - Keep pushing until throttles appear. Record that point as the official limit.
   - Catch-up test: create a 15-minute backlog and measure how long it takes to clear at peak.
6. **Guardrail.** Alert when writes per order go above the budget. A new step that adds checkpoints then shows as a cost in the build pipeline, not at the next peak.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Shard only | No change to workflow code | 2.1 times the stores, the same wasted writes |
| Choreograph busy steps | Takes load off the store | Logic is spread across teams; needs a timeline store |
| Fewer checkpoints | The cheapest extra capacity | More steps run again after a crash; activities must be idempotent |
| All three together | About 2.5 times spare capacity with small changes | More design work at the start |

**Where this stops working:** when most of the remaining writes come from timers on each order (time slot reminders, substitution deadlines). Then cutting checkpoints helps very little. Move timers to a separate scheduler, or shard more.

**Edge cases and exceptions:**

- **Orders already running on the old version.** Orders that started with 14 checkpoints must finish on that workflow version, or replay (rebuilding state from history) breaks. Run both versions side by side. Send only new orders to the smaller one. Switch between peaks, because a grocery order can stay open for hours.
- **Sharding again later.** A new value of N changes the shard for existing order IDs. So a status query for an old order goes to the wrong shard. Give the routing rule a version number, and record each order's shard when you create it.

#### Follow-up question and quick answer

> **Follow-up:** Why not just buy the next size of the engine's store?
>
> **Quick answer:** It gives you one step up, and you pay for it every month. It does not help if one busy partition causes the throttle. First measure operations per order and throttles per partition. If the waste is in checkpoints, removing them is cheaper. It also keeps working at the next peak.

> 🔗 **Go deeper:** [Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration) · [Q208. Central orchestrator turned distributed monolith](#sa-m05/h-q208-central-orchestrator-turned-distributed-monolith)

### Q58. Fraud model overruns a 40 ms authorisation slice

> **Scenario.** A card company's processor gives fraud scoring 40 ms of its 150 ms authorisation budget. The feature lookup and the model together take 22 ms at p50. In Friday evening peaks of 18,000 authorisations a second, they take 65 ms at p99. So 1.5% of payments use a simple rules score instead. Do you prepare features in advance, score later and reverse the payment if needed, or change the model? When time runs out, how do you balance fraud losses against wrongly refused payments?

> **The idea:** A time budget must be met in the slowest cases, not only the typical one. Do work in advance, and decide what happens when time runs out.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when you tap your card, the bank has a very short time to check for fraud. On busy Friday evenings, the smart check is too slow for 1.5% of payments. Those get a simple backup rule. That means more fraud gets through, or more honest customers are refused.

**The everyday analogy:** think of a road toll booth on a holiday weekend. The fast lane works because a tag on the car is read ahead of time. Nobody asks questions at the window. When the reader is slow, the gate opens using a simple rule. Features prepared in advance are the tag. A model with fewer inputs is a reader that works with half a signal.

Where the analogy is not true: the toll company can find the number plate later. But an approved card payment sends goods that you cannot get back. You can only stop the next payment.

#### Architectural answer

**1. Root cause / core challenge**

The p50 is 22 ms but the p99 is 65 ms. So the problem is the slow tail, not normal speed. The p99 is three times the p50. The usual causes at peak:

- The feature lookup (getting the model's input data) makes several reads to a remote store. These are card velocity (how often the card is used), merchant risk, device history. The scoring step waits for the slowest read. So the slow tails of all reads add up.
- Totals such as "spend in the last hour" are calculated when the request arrives.
- At 18,000 a second, the scoring pods fight for CPU and pause for garbage collection (memory clean-up).

The 1.5% is important:

- 18,000 × 0.015 = 270 payments a second.
- That is about 970,000 an hour.
- Your weakest model decides all of them.

"Score later and reverse" does not work for card authorisation. After you approve, the merchant can take the money and send the goods. A later score can block the card for the **next** payment, but it cannot undo this one.

**How to prove it:** split the fraud trace span into "feature fetch" and "model inference" (running the model). Then chart each one against CPU throttling and memory clean-up pause time on Friday evening. In most cases, the fetch causes most of the tail.

**2. Production architectural fix**

1. **Prepare features in advance.**
   - A stream processor reads every authorisation.
   - It updates totals for each card and merchant (counts and sums over moving time windows).
   - It stores them as one record per key, in a memory store close to the scorer.
   - The live path then does one or two single-record reads, about 1 to 3 ms at p99 (measure yours). It no longer calculates totals on demand.
2. **Score inside the service.** Load the model into the authorisation service, or into a sidecar (helper container) on the same node. Do not call a remote endpoint. Turn the decision trees into native code or use a fast runtime. Limit the number and depth of trees: compare p99 at peak with model quality.
3. **Give the scorer its own capacity.**
   - Scorings running at once = 18,000 × 0.022 s ≈ 400, at p50 time.
   - Provide CPU cores for that, plus spare room.
   - Set the CPU request equal to the limit, so pods are not slowed at peak.
4. **Make the deadline smart.** Set an internal deadline of 35 ms, so the answer still reaches the switch within 40 ms.
   - If a feature read has not returned by its p95, send a second copy of the read (hedging).
   - If some features are still missing at the deadline, use a **reduced-feature model**. This is a model trained to work with fewer inputs. Do not use the simple rules.
5. **Choose the action at the deadline by expected cost, for each customer segment (group).** For a payment with fraud probability *p*:
   - The cost of approving is *p* × average fraud loss.
   - The cost of declining is (1 − *p*) × the cost of a false decline. That includes lost card fees, a lost purchase and the risk that the customer leaves.
   - Approve when *p* is below: cost of a false decline ÷ (fraud loss + cost of a false decline).

   Illustrative: a fraud loss costs 40 times as much as a false decline. Then approve when *p* is below 1/41, about 2.4%. Calculate *p* with the reduced model, and set the limit for each segment. A small payment with the card present and a large online payment get very different answers.
6. **Keep a second check that runs later.** A slower, richer model scores every approved payment within seconds. It can block the card, ask for extra proof on the next payment, or alert the customer. That limits the loss to one payment.
7. **Prove it.** Replay a recorded Friday peak at 1.5 times the rate through the new path. Run it in shadow mode (results recorded, not used) next to the old model. Track, for each segment: how often the backup is used, fraud basis points (fraud loss per 10,000 units of money) and the false-decline rate.

**3. Key trade-offs**

| Option | Latency effect | Risk |
|---|---|---|
| Features prepared in advance | Removes most of the tail | A streaming pipeline to run; features are seconds behind events |
| A smaller, compiled model | Lower and steadier p99 | It may catch slightly less fraud |
| Score later and reverse | Removes almost all delay on the path | This fraud is still approved; wrong as the main control |
| Reduced-feature model at the deadline | Better backup decisions | A second model to train and watch |

**Where this stops working:** the card network may cut the time budget. Or a new model may really need more than about 30 ms of computing. Then the reduced-feature path becomes the normal path. You then need two stages: a fast first check and a slower review.

**Edge cases and exceptions:**

- **A brand-new card.** Its first payment has no history. So the prepared features are empty, and default values can look like low risk. Make "no history" its own feature or segment, with a stricter limit.
- **Ten fast payments on one card.** Two of them may be scored at the same time on different pods, before either one updates the counter. Make the live counter an atomic increment (add one in a single safe step) that returns the new value. Score with that value, not with a value read earlier.

#### Follow-up question and quick answer

> **Follow-up:** The prepared velocity features are two seconds behind. A fraudster makes ten payments in one second. What happens?
>
> **Quick answer:** Keep one small live counter for the most important signal: payments per card in the last few seconds. Update it with an atomic increment in the same store. That costs one write per authorisation. Everything that changes more slowly stays prepared in advance.

> 🔗 **Go deeper:** [Q37. Fraud features spread across three stores](#perf-m01/h-q37-fraud-features-spread-across-three-stores) · [Pattern: Hedging](#dp-resilience/h-pattern-hedging)

### Q59. Two million internal calls a second to one profile service

> **Scenario.** A social network's user-profile service now gets 2.1 million requests a second. 70% are internal calls from 60 product teams, which fetch profiles while building their own replies. Its p99 of 85 ms is the minimum time for 23 user journeys. Its cluster costs more than the feed it serves. Do you push profile data by events into each user team's own read copy, build a shared cache platform, or keep direct calls with limits? How do you control and pay for the choice?

> **The idea:** When millions of calls fetch data that rarely changes, the answer is being asked for again and again. A shared, controlled cache removes most of them.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** one service stores people's names and photos. It gets over two million requests a second. Most come from the company's own teams, asking the same thing again and again. Every product waits on it. It costs more to run than the feed that users come for.

**The everyday analogy:** think of an office where 60 departments phone reception every time they need a colleague's phone number. They do not keep a list on their desks. Instead, print the list. Send a correction slip when someone moves. Phone only to ask "is this person still allowed in the building?".

Where the analogy is not true: a printed list can be months old. Push invalidation (telling every copy to drop old data) brings the delay down to seconds. But this works only if every copy gets the change. Deleting a user's data has the same problem.

#### Architectural answer

**1. Root cause / core challenge**

70% of 2.1 million is 1.47 million internal requests a second. Almost all ask for the same few fields, which change slowly. Profile data is mostly read.

A display name or avatar (profile picture) changes rarely. But it is read on every feed item, comment and notification. Each team fetches it with a waiting call.

So one shared fact becomes a busy path for 60 teams.

That has three costs:

- **A minimum delay.** A user journey that waits for a profile call cannot be faster than its p99 of 85 ms. With several calls in one request, the slowest one sets the time.
- **Money.** The profile cluster is sized for the internal copies of requests, not for users. That is why it costs more than the feed.
- **Nobody owns the choice.** Calls are free for the caller. So nobody has a reason to cache.

**How to prove it:** use traces to rank callers by number of calls and fields read. Usually a few teams make most calls. Most calls need only a "profile card": name, handle, avatar URL and verified badge. Also measure how often those fields change per user per day.

**2. Production architectural fix**

Do not choose one option for all data. Choose by type of field.

| Field class | Examples | Freshness need | Delivery |
|---|---|---|---|
| Profile card | Name, handle, avatar URL, badge | Seconds to minutes | Shared cache platform with near-cache and push invalidation |
| Data used in queries | Interests for ranking, locale for search | Minutes | The consumer's own read model, fed by events, approved one case at a time |
| Safety and privacy | Blocks, visibility, account status | Immediate | A waiting call to the owner, with quotas (call limits) |

1. **The profile team provides and owns a client library.** It has:
   - a near-cache (a small cache inside the calling service), with a TTL (lifetime) of seconds
   - a shared distributed cache behind it
   - removal of old entries when a `ProfileChanged` event arrives

   Say 95% of reads are found in the near-cache (illustrative). Then 1.47 million internal requests become about 74,000 that leave the pod. Most of those are answered by the distributed cache, not the service.
2. **Allow a team's own copy only with a reason.** A team may need to search or join profile data in large amounts. It can keep its own copy if it does all of these:
   - registers it in the data catalogue (the list of data stores)
   - meets the erasure SLA (a deletion must reach every copy within the promised time)
   - states a staleness budget (how old the data may be)
3. **Keep safety fields as waiting calls.** An old block list is a safety incident, not a speed win. These calls stay on the owner, with a limit for each team at the gateway or mesh.
4. **Pay for it in a way that rewards the right behaviour.**
   - The platform budget pays for the library and shared cache. So using them is free for teams.
   - Direct calls above a team's quota are charged to that team, at the measured cost per million calls. So teams pay for calls they could have cached.
   - Publish a monthly report (showback) for each team: calls, cost and effect on p99.
5. **Decide who owns what.**
   - The architecture council owns the field classes and the rule.
   - The profile team owns the event format, the library and its SLOs.
   - Data protection approves any new read model.
6. **Introduce it in phases.**
   - Phase 1: the top 10 callers use the library. They make most calls (confirm from traces).
   - Phase 2: make it the default in service templates.
   - Phase 3: turn on quotas and charging for direct calls.
7. **Measure success** by:
   - internal requests leaving pods (target under 10% of today)
   - p99 of the 23 journeys
   - profile cluster cost per daily active user
   - time for a deletion to reach every copy

**3. Key trade-offs**

- A near-cache can show an old card for up to its TTL plus the event delay. That is fine for names and avatars. It is why safety fields are left out.
- A shared cache can fail for everyone at once. The library must then use the last value in the near-cache, then a reduced card. It must never flood the profile service with calls.
- Every read-model copy adds privacy work: one more place to delete data, and one more item to audit.
- **Where this stops working:** when profile fields change often (live status, or who is online). Then the removal messages are almost as many as the reads. Treat that data as a separate streaming service, not part of the profile.

**Edge cases and exceptions:**

- **A celebrity changes their avatar.** One event removes an entry held in thousands of near-caches. They all fetch it again at once. Put the new card inside the event itself. Let the library join many misses for the same key into one call.
- **Old library versions.** Sixty teams use different versions. So a fix to invalidation takes months to reach everyone. The profile team publishes a lowest supported version. It rejects or flags calls from older versions, which it finds from a request header.

#### Follow-up question and quick answer

> **Follow-up:** A user changes their display name to remove an offensive one. How long can people still see the old name?
>
> **Quick answer:** For the profile card: the event delay plus the near-cache TTL, a few seconds by design. If the trust and safety team needs it at once, the change event carries a "purge" flag. The library then deletes the entry when the event arrives, without waiting for the TTL.

> 🔗 **Go deeper:** [Distributed caching](#sd-caching) · [Q87. Ninety Redis clusters and a 61 percent median hit ratio](#perf-m02/h-q87-ninety-redis-clusters-and-a-61-percent-median-hit-ratio)

### Q60. Checkout waits on an on-premises ERP six times

> **Scenario.** A global home-improvement shop's cloud checkout calls its on-premises ERP (business management system) for price and stock six times, one after another, over ExpressRoute. Each call adds a 28 ms round trip. On Black Friday the ERP's own p99 reaches 400 ms, so checkout p99 goes above 2.5 s. The ERP licence is per processor core, and it cannot be made bigger before the peak. Do you run the calls in parallel, group them, or copy price and stock to the cloud with a limit on data age? How do you compare the extra licence cost with the cost of a data-change pipeline?

> **The idea:** Calls made one after another add up, both the network time and the slow cases. Group them, or keep a local copy of the data.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** for every checkout, the cloud shop asks an old in-house system six questions, one after another. On the busiest day, that system gets slow. Checkout then gets slow six times over. Because of its licence, you cannot buy more of it in time.

**The everyday analogy:** think of a hardware shop. The assistant walks to the storeroom once for each item on your list. On sale day, the storeroom worker has a crowd around him. Taking the whole list in one trip is batching. A whiteboard at the counter, updated when stock moves, is replication (keeping a copy).

Where the analogy is not true: two counters reading the same whiteboard can both sell the last tin of paint. So popular items need spare stock held back, and one official reservation.

#### Architectural answer

**1. Root cause / core challenge**

ERP (enterprise resource planning) is the company's central system for stock, prices and orders. Six calls one after another multiply both the distance and the ERP's slow tail.

- The network alone costs 6 × 28 = 168 ms.
- When all six are in the ERP's slow tail, 6 × (28 + 400) is about 2.6 s. That is the checkout p99 you see.

Each option fixes a different part:

- **Running calls in parallel** removes the adding up, but not the tail.
  - The path waits for the slowest of six.
  - The chance that at least one call is in the ERP's slowest 1% is 1 − 0.99^6, about 6%.
  - So the path p99 is higher than the ERP's p99, roughly 430 to 500 ms.
  - The ERP also gets six requests at the same time per checkout, at its busiest moment.
- **Batching** turns six round trips into one, and six ERP requests into one bigger query. It is better on both counts. But checkout still depends on the ERP's Black Friday p99.
- **Replicating** (copying the data to the cloud) removes the ERP from the read path completely.

The ERP is a bottleneck with fixed capacity, licensed per CPU core. You cannot grow it in time. So any design that keeps checkout reads on it leaves Black Friday depending on it.

**How to prove it:** trace the six spans. Split each one into ExpressRoute round trip and ERP server time. Record ERP CPU through the Black Friday peak.

**2. Production architectural fix**

1. **Now, before the peak: batch.** Make one call per checkout with all the lines. That is 28 ms plus one ERP response. It cuts the ERP request rate by six times, which also lowers its p99.
2. **The long-term fix: replicate, and set how old each type of data may be.**
   - **Price** changes are planned. Publish price lists with their start dates to a cloud store ahead of time. So a 10:00 price change is already in the cloud at 09:00. Planned changes have zero delay. Unplanned changes arrive within seconds by change data capture (reading each database change as it happens).
   - **Stock** changes all the time. Use log-based change data capture from the ERP database into a stream, then into a cloud stock store. Promise a delay limit, such as 5 s at p99 (illustrative), and alert when the delay is longer.
   - **Be exact at the moment of purchase.** Checkout reads cloud stock. Committing the order makes one official reservation, done later in the background by default. It becomes a waiting call only when cloud stock for an item is below a safety buffer (stock held back). So the last few units cannot be sold twice.
3. **Calculate the risk of overselling.**
   - Risk per SKU (product code) ≈ sales rate × data delay.
   - A SKU selling 20 a second with a 5 s delay can oversell up to 100 units when it runs out.
   - So the safety buffer for popular SKUs is about that size. Slow sellers need almost none.
4. **Compare the licence and the data pipeline as cost per checkout.**

| Cost line | More ERP cores | Change-data pipeline |
|---|---|---|
| At the start | Hardware, and a licence for the full term even if needed only at peak | Work to build it, capture tools, cloud stores |
| Running | Licence and support per core per year | Stream, store, on-call staff |
| Speed gained | ERP p99 falls; distance and one-by-one calls remain | Checkout reads at cloud speed; ERP off the read path |
| Risk | ERP is still one bottleneck at peak | Old data and overselling, limited by buffers |

   Turn both into cost per checkout over the year, and cost per millisecond of p99 saved. You pay the licence all year for a few peak days. The pipeline also serves search, stores and apps. So share its cost among them.

5. **Who decides.** The enterprise architecture board and the finance partner decide, using this cost model and the measured data delay. The ERP owner agrees the most load that capture may add, because log-based capture still uses some ERP database resources. Measure success by checkout p99, ERP CPU at peak, oversell incidents and pipeline delay p99.

**3. Key trade-offs**

- Replication creates a second copy of the data. You must compare the two and alert on delay.
- Safety buffers hide some stock that could be sold, on popular items.
- Batching is quick to do, but the ERP's peak behaviour stays on the checkout path.
- **Where this stops working:** when stock is really limited and many people want it (one-off releases). Then a delay limit is not enough. The reservation must be official and fast. So move it to a cloud reservation service that becomes the owner of stock for those items.

**Edge cases and exceptions:**

- **Prices change at midnight in many time zones.** A basket priced at 23:59 and paid at 00:01 crosses a start date. Record the price version on the basket. Honour it for a short time. Store each price list with the store's time zone.
- **ExpressRoute fails.** Checkout keeps reading cloud stock, but reservations cannot reach the ERP. Put the reservations in a queue. While the link is down, limit sales of each SKU to its safety buffer. Pause popular SKUs once the buffer is used.

#### Follow-up question and quick answer

> **Follow-up:** The ERP vendor says change data capture cancels their support. What now?
>
> **Quick answer:** Use the vendor's supported way of sending data out (business events or an integration module). Do this instead of reading the database log, even if it is slower. Set the data delay and safety buffers to match. Get the supported option in writing before the design is final.

> 🔗 **Go deeper:** [Change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure) · [Q152. ERP caps flash-sale reservations at 300 TPS](#perf-m03/h-q152-erp-caps-flash-sale-reservations-at-300-tps)

### Q61. Overnight post-trade batch meets a T+1 cutoff

> **Scenario.** A European securities firm matches and confirms 4 million trades in a 5.5-hour overnight batch. The batch runs across nine systems from three suppliers. Settlement is moving to T+1 (one day after the trade), so confirmation must finish on the trade date. Market close brings peaks of 900 trades a second. Do you make the batch shorter, run small batches often, or move to event streaming? Which steps need their own speed targets? How do you order the change across suppliers without missing a settlement run?

> **The idea:** A deadline is one total budget shared by all the steps. Give each step its own target, and stop waiting for one big night batch.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the firm confirms each day's trades in one long job at night. From 2027, trades settle (money and shares change hands) one day sooner. So confirmations must finish on the trade day itself. A night job starts too late. A missed confirmation becomes a failed settlement and a fine.

**The everyday analogy:** think of a newspaper. Reporters write all day, but page setting starts at 21:00 for printing at 23:00. On a big news day the pages are not ready, however fast the page setters work, because the stories waited for hours. A live news site sets each story as soon as it arrives.

Where the analogy is not true: an editor can see the pile of stories on the desk. But nine vendor systems hide their waiting work. That is why phase 1 measures before rebuilding.

#### Architectural answer

**1. Root cause / core challenge**

First, the dates and words.

- ESMA (the EU markets regulator) confirms that the EU moves to T+1 settlement (one day after the trade) on **11 October 2027**.
- The new rules for allocations (which client accounts get the shares) and confirmations apply from **7 December 2026**. So they are already in force.
- The EU industry plan expects allocations and confirmations on the trade date, by **23:00 CET on trade date**.
- "Affirmation" is the US word for the same step. So read the scenario's "affirm on trade date" as "allocate and confirm by 23:00 on T" (T means the trade day).

Now the maths.

- 4 million trades in 5.5 hours is an average of about 200 trades a second.
- The market close produces 900 a second.
- Even a batch that started when the market closed would end around 23:00, with no spare time.
- Night batches rarely start at the close.

Making the batch faster is not enough. The real problem is the **start time**. Trades wait for hours before anything happens to them.

Batch processing also hides queues. Say the slowest system handles 300 a second while the close sends 900. The waiting work grows by 600 a second. A 15-minute peak at the close (illustrative) leaves 540,000 trades waiting for that one system.

**How to prove it:** for each of the nine systems, measure:

- the most it can process per second
- what starts it (event, file or timetable)
- how long each trade waits before it goes in

Chart "trades confirmed by hour" for a heavy day against the 23:00 line.

**2. Production architectural fix**

1. **Set a target for each stage. The 23:00 deadline is the total budget** (illustrative targets):

| Stage | Objective |
|---|---|
| Trade recorded and booked | p99 within 5 minutes of the trade |
| Adding details and settlement instructions | p99 within 10 minutes |
| Allocation received | Depends on the client; chase any trade older than 60 minutes |
| Confirmation sent after allocation | p99 within 15 minutes |
| Confirmation matched | 99.5% by 22:00, 100% by 23:00 |
| Settlement instruction sent | Same evening |

   Report two SLIs (measures): the age of the oldest trade not yet confirmed, and the chart of trades confirmed by hour.

2. **Stream where a system can. Use micro-batches where it cannot.** Streaming means handling each trade as it arrives. Do that for systems with event or API connections. Systems that only take files run micro-batches (small batches) every 10 to 15 minutes. That cuts their delay to minutes, without waiting for the vendor to rebuild.
3. **Size every stage for the close, not the average.**
   - Each stage must handle 900 trades a second × 1.5 spare room = 1,350 a second.
   - If it cannot, its waiting work after the close must clear before the stage deadline.
   - Write that into vendor contracts as speed and capacity terms, with test proof.
4. **Make the change in order, without risking any day's settlement.**
   - Phase 1, now: add measurements to all nine systems, and move file-only stages to micro-batches. The risk is low, and it shows where work waits.
   - Phase 2: stream trade recording, adding details and confirmation for one market or asset type, next to the batch. Compare the results every day until they match for several weeks.
   - Phase 3: move the other asset types in groups. Each group can go back to batch.
   - Make no changes in the weeks around 11 October 2027. Finish the move with at least one quarter-end after it.
5. **Who decides.** A T+1 programme board owns the stage targets. It includes operations, the three vendors and compliance. Every week it reviews the confirmed-by-hour chart, and every trade that missed 23:00, grouped by reason.

**3. Key trade-offs**

- Streaming puts load on vendor systems all day, not in one batch window. Some licences or capacity plans expect one window.
- Micro-batches are a middle way: easy to adopt, but each stage can add one interval of delay.
- Running both systems side by side doubles operations work for months.
- **Where this stops working:** when clients send allocations late, no internal pipeline can meet 23:00. The fix is then in client setup, electronic allocation and deadlines in contracts, not technology.

**Edge cases and exceptions:**

- **Changes and cancellations.** In a stream, a change can reach confirmation before the first trade has finished adding details. Give every message the trade ID and a version number. Each stage drops anything older than the version it has already processed.
- **Size for the worst day, not just a heavy day.** Index rebalances (when market indexes change their members) and quarter-ends. They can bring several times a normal close. Size each stage from the heaviest day in last year's history, and practise it.

#### Follow-up question and quick answer

> **Follow-up:** One vendor cannot take more than 300 trades a second until its next big release, in 2028. What do you do?
>
> **Quick answer:** Put a durable queue (one that does not lose messages) in front of it. Feed it all the time from the close until the queue is empty. Check that it empties before the stage deadline: 540,000 ÷ 300 is 30 minutes, and longer while trades keep arriving. If it cannot, send the late extra work to a second copy of the system, or to a team that handles it by hand. Put the vendor's release in the contract as a milestone.

> 🔗 **Go deeper:** [Q165. Market close surge across vendor-throttled tiers](#perf-m04/h-q165-market-close-surge-across-vendor-throttled-tiers) · [Q149. Rehosted COBOL batch overruns the night](#perf-m03/h-q149-rehosted-cobol-batch-overruns-the-night)

> **Mini-challenge:** A sneaker shop's checkout calls six services one after another. Their p50 times (illustrative) are: tax 40 ms, inventory reservation 60 ms, fraud 90 ms, payment authorisation 250 ms. Then loyalty 70 ms and email 50 ms. An engineer's pull request runs all six together in one `Task.WhenAll`. It says "checkout drops from 560 ms to 250 ms, job done". Is the maths right? Is the design right? What would you release instead, for a shoe launch with 2,000 checkouts a second?

<details><summary>Answer</summary>

The maths is right:

- One after another: 40 + 60 + 90 + 250 + 70 + 50 = 560 ms.
- In parallel: 250 ms.

The design is wrong in two ways.

- Payment would be approved before fraud decides and before stock is reserved. So you charge cards for orders you then cancel.
- Loyalty and email stay on the waiting path. If loyalty's p99 reaches 3 s, Little's law says 2,000 × 3 = 6,000 checkouts will be waiting on points. That is the freeze in [Q54](#perf-m02/h-q54-eleven-synchronous-calls-inside-one-checkout).

Parallel calls also wait for the slowest one. So 1 − 0.99^6, about 6%, of checkouts hit at least one p99 ([Q60](#perf-m02/h-q60-checkout-waits-on-an-on-premises-erp-six-times)).

Release this instead:

1. Save the order with an outbox event. The event drives loyalty and email.
2. Run tax and fraud in parallel (90 ms).
3. Reserve stock (60 ms).
4. Authorise payment (250 ms).

That is 400 ms at p50, with four calls on the path. Give each its own bulkhead, and a deadline set when the request arrives ([Q53](#perf-m02/h-q53-seven-synchronous-hops-blow-an-instant-payment-deadline)).

</details>

## Backpressure, queueing and load shedding (Q62–Q70)

### Q62. Two overlapping flash sales on one shared checkout

> **Scenario.** A retail group's 14 national online shops share one checkout platform that handles 3,000 orders a second. Each country plans its own flash sales. Last month two sales overlapped. Traffic reached 60 times normal, both sales failed, and 40,000 baskets were abandoned in 15 minutes. How do you control who gets in across the group, for example with a shared waiting room, a limit per brand and a capacity booking calendar? Who pays when one brand's sale uses another's spare capacity?

> **The idea:** A shared system past its limit slows down for everyone. So control how many get in before they reach it.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** fourteen country shops share one checkout, and two of them held big sales at the same time. Checkout was flooded and both sales failed. 40,000 shoppers who were ready to pay gave up. Nobody had booked or divided the shared capacity.

**The everyday analogy:** think of one wedding hall with one kitchen, booked by two families for the same evening. Both buffets run out of food, and each family blames the other. Three things would have helped both. A booking diary. A separate entry queue for each, with numbered tokens. And guests waiting outside and not in the kitchen.

Where the analogy is not true: you can see a kitchen's limit. A platform's real limit is set by its slowest shared part. So the number you can book must come from a load test.

#### Architectural answer

**1. Root cause / core challenge**

Both sales failed together because nothing stopped more than 3,000 orders a second from entering checkout. When a shared system is past its limit, it does not serve the first 3,000 and refuse the rest. Instead:

- Everyone slows down.
- Requests time out.
- Clients retry.
- Goodput (orders actually completed) falls far below the capacity.

40,000 abandoned carts in 15 minutes is about 44 a second. These shoppers were already inside checkout. That is the most expensive place to lose them.

There were also two management gaps. Nobody could see that two sales were at the same time. And no rule said which capacity belonged to whom.

**How to prove it:** chart, over the incident, the checkout requests let in, completed orders and p99 latency. Goodput falls as demand rises past the breaking point. That fall shows that admission control (limiting who gets in) is missing.

**2. Production architectural fix**

1. **Decide what can be sold.** Load-test to find the platform's real limit (3,000 orders a second). Plan to let in at most 80% of it: 2,400 a second. The other 600 is spare room for retries, slow payments and mistakes.
2. **A capacity booking calendar.**
   - A brand books a share, in orders a second, for a time window, at least two weeks before.
   - The platform accepts bookings only while the total stays at or below 2,400 in every minute.
   - So two sales at the same time are seen when booking. They can then move or share, and are not found at 10:00 on the day.
3. **One waiting-room service with a queue for each brand.**
   - Shoppers wait on a cheap page that is cached at the edge, never inside checkout.
   - Each brand's queue lets shoppers in at its booked rate, plus a fair share of any capacity nobody is using. Borrowed capacity is taken back first when its owner needs it.
   - A shopper who is let in gets a short-lived signed admission token (brand, session, expiry time). The checkout gateway refuses any checkout call without a valid token. So nobody can skip the queue with a direct link.
4. **Apply the same limits inside.** Give each brand a bulkhead (its own limit of calls at one time) at the checkout gateway that matches its share. Extra requests get a 429 (too many requests) with `Retry-After`, which sends them back to the waiting room. Keep limits for each client in the Front Door WAF (web firewall) as a rough second protection against bots.
5. **Who pays.**
   - **Booked capacity is charged, used or not.** A brand pays for the share it reserves, because spare room costs money even when idle.
   - **Borrowed capacity is free but can be taken back.** A sale with no booking runs on whatever is spare, and is queued first.
   - **The everyday capacity is charged by order volume.** It is shared by use.

   With this model, one brand cannot use up another brand's spare room. The waiting room enforces the booking, and the bill follows the booking.
6. **Who decides.** A group capacity council owns the calendar and rules. It includes the platform team, finance and one marketing lead per region. Brand marketing cannot announce a sale without a confirmed booking. Exceptions need the council's approval, and a share moved from another brand by agreement.
7. **Measure success** by:
   - rate let in compared with rate booked, per brand
   - checkout p99 during sales
   - carts abandoned inside checkout (near zero)
   - people who leave the waiting room
   - share of admitted shoppers who buy
   - effect of one brand on another during overlaps (should be zero)

**3. Key trade-offs**

- Waiting rooms make shopping harder, and some shoppers leave the queue. That is still better than failing inside checkout, but measure it.
- If booked capacity costs money, brands may book too little. Let them buy more at short notice from spare capacity.
- A central calendar slows marketing's decisions. So make booking self-service, with an instant answer.
- **Where this stops working:** a shared service outside the platform (payment provider, fraud scoring) may have a limit below 2,400 a second. Then set quotas from that limit. Brands compete for less, and the contract with the provider becomes the real capacity decision.

**Edge cases and exceptions:**

- **A token expires during payment.** A shopper with a short-lived token gets a long 3-D Secure check (the bank's extra proof step). The token expires before payment finishes. Check the token when the shopper enters checkout. Then let that checkout session finish under its own timeout.
- **Bots holding many places.** If the queue is keyed by browser session, one bot can join thousands of times. Link a queue place to an account or device signal. Give one admission token per account per sale.

#### Follow-up question and quick answer

> **Follow-up:** A brand's sale sells out in four minutes, but its booking is for one hour. What happens to its share?
>
> **Quick answer:** The waiting room sees the brand's queue is empty. It lends the share to other brands' queues at once. The brand that booked still pays. Offer part of the money back if it releases the share early in the calendar, so early release becomes a habit.

> 🔗 **Go deeper:** [Deep dive 2: the virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Q66. Random shedding drops checkouts but keeps recommendations](#perf-m02/h-q66-random-shedding-drops-checkouts-but-keeps-recommendations)

### Q63. Queue-depth autoscaling overruns a core banking ceiling

> **Scenario.** A bank's payment-instruction consumers on AKS read from Service Bus and scale with KEDA (a tool that scales on events) based on queue length. At a quarter-end peak, the backlog reaches 2 million messages. KEDA grows to 200 pods. The core banking system accepts at most 800 TPS, and it starts refusing calls. Slow calls last longer than the message locks, so messages are delivered again, and load on core banking becomes four times higher. Why is queue length the wrong signal for scaling here? How do you make the downstream limit set the speed?

> **The idea:** Adding consumers adds more calls, but the system behind them still has a fixed limit. Limit the work in progress, not the number of pods.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** at quarter-end, payment instructions pile up. The system adds more workers to clear the pile. But they all push into a core system that can take only 800 a second. The core system chokes, work is done again, and payments get stuck or set aside.

**The everyday analogy:** think of a petrol station with a long queue on the road. The manager sends 50 more staff to the pumps. They crowd the pumps. Drivers who wait too long join the back again, so each car is counted twice. The number of pumps should decide how many cars come in, not the length of the queue.

Where the analogy is not true: a driver who joins again still buys fuel only once. But a payment instruction delivered again can run twice. That is why idempotency (safe to repeat) is part of the fix.

#### Architectural answer

**1. Root cause / core challenge**

Queue depth (messages waiting) measures demand. The limit is the core banking system's 800 TPS. Adding consumers when demand grows adds more calls at once against a fixed limit. So it adds waiting inside the core, not more completed work.

KEDA (the tool that scales pods from queue size) aims for a number of messages per pod (default 5). So 2 million messages ask for far more pods than the maximum of 200. It will always reach the maximum at quarter-end.

Little's law shows the damage.

- Say 200 pods each handle 16 messages at a time (illustrative).
- Then 3,200 calls are in progress.
- The core finishes only 800 a second.
- So each call takes 3,200 ÷ 800 = 4 s on average, before throttling and retries make it worse.

Then a loop starts with message locks. A lock hides a message from other consumers while one works on it.

- The Service Bus lock lasts 1 minute by default, and at most 5 minutes. The .NET processor renews locks automatically, but only up to `MaxAutoLockRenewalDuration`, which is 5 minutes by default.
- Calls slowed by throttling and retries last longer than the lock. The message becomes visible again. Another pod takes it. A second call for the same instruction starts while the first may still be running.
- After the maximum delivery count (default 10), instructions go to the dead-letter queue (for failed messages). So payment instructions sit there at quarter-end.

Several tries for each instruction is how the load on the core becomes four times bigger. After that, the core cannot recover by itself.

**How to prove it:** compare the delivery counts, lock-lost errors and core 429s with the number of pods. Count core calls for each instruction ID. Any number above 1 means extra load.

**2. Production architectural fix**

1. **Control the calls in progress, not the number of pods.**
   - Calls in progress = target rate × normal latency.
   - Aim at 90% of the limit: 720 TPS.
   - With a core latency of 200 ms, that is 720 × 0.2 = 144 calls at once.
   - For example, 18 pods × 8 calls at once each.
   - A fixed number of calls sets its own pace. If the core slows, the rate falls, and no load is added.
2. **Set KEDA's maximum from the core's limit.** Keep the queue scaler so it can start from zero. But set `maxReplicaCount` from the budget of calls in progress (18 here), not from the backlog.
3. **Adjust when the core changes.** The core's capacity changes with branch traffic and batch jobs. Choose one of these:
   - An adaptive limiter in each pod. It raises the number of calls slowly while latency is good. It halves it on 429s or a jump in latency (AIMD: add slowly, cut fast).
   - A shared token bucket (a rate limiter) set to 720 TPS in front of the core.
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

5. **Make a second delivery harmless.** Send the instruction ID to the core as an idempotency key. If the core cannot take one, keep an inbox table (a record of handled messages). Ask the core by reference number before you send again.
6. **Tell the business how long it will take to clear.** 2,000,000 ÷ 720 is about 2,800 s, roughly 46 minutes. Some instructions may have an earlier deadline. Give them their own queue and a reserved part of the 144 call places.

```mermaid
flowchart LR
  A["Service Bus"] --> B["Consumer pods, fixed concurrency"]
  B --> C["Adaptive limiter, 720 TPS target"]
  C --> D["Core banking, 800 TPS ceiling"]
  D -->|"latency and 429 rate"| C
  B -->|"idempotency key"| D
```

7. **Prove it.** Load test with a fake core limited to 800 TPS and a backlog of 2 million messages. To pass: the rate stays steady near 720, there are no core 429s or second deliveries, and every instruction ID reaches the core exactly once.

**3. Key trade-offs**

- The backlog clears no faster than the core allows. The old design hid this fact behind 200 pods.
- An adaptive limiter needs tuning and can swing up and down. Start with a fixed limit, and add adjustment when you have data.
- Priority queues ask the business to rank payments. That is a policy decision, not a technical one.
- **Where this stops working:** when clearing at 720 TPS misses a legal or payment scheme deadline. Changing the consumers cannot help. You need more core capacity, a bulk interface on the core, or an early run before the peak.

**Edge cases and exceptions:**

- **Removing pods while clearing the backlog.** KEDA removes a pod that still holds locked messages. They come back only when the locks expire. This looks like a flood of second deliveries. On shutdown: stop taking messages, finish the calls in progress, and give the pod more time to stop than the core call timeout.
- **A throttle counts as a delivery.** Each time a message is given back, the delivery count goes up. So a long throttle can send good instructions to the dead-letter queue. On a 429, wait and retry while holding the lock. Or schedule a delayed copy and complete the original. Alert on dead-letters by reason.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the lock time to 5 minutes?
>
> **Quick answer:** It hides the sign of the problem and makes crashes worse. A dead pod's messages stay hidden for 5 minutes. The calls are slow because you are overloading the core. Fix the number of calls at once, and 1-minute locks are enough.

> 🔗 **Go deeper:** [Q252. Peek-lock held across 90-second core-banking calls](#sa-m06/h-q252-peek-lock-held-across-90-second-core-banking-calls) · [The real ceilings: partitions, sessions, brokers and databases](#messaging-dapr-keda/h-the-real-ceilings-partitions-sessions-brokers-and-databases) · [Backpressure](#sd-resilience/h-backpressure)

### Q64. Forty thousand chat comments a second nobody can read

> **Scenario.** A live-streaming app's chat for a stream with 3 million viewers gets 40,000 comments a second. Yet no viewer can read more than about ten a second. The system queues every comment for every viewer. Delivery falls 90 s behind, and gateway memory grows until pods are killed. Where do you drop messages: when they arrive, when they are sent out, or for each viewer? How do you rank what to keep, such as creator, moderator, friend and paid messages? Which measures show the experience got better?

> **The idea:** Sending every message to every viewer creates far more than anyone can read. Choose what to drop early, on purpose.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** in a very big live stream, viewers write far more chat than anyone can read. The app tries to show every message to every viewer. It falls 90 seconds behind and runs out of memory. So chat does not work exactly when the stream is most popular.

**The everyday analogy:** think of a radio phone-in show with thousands of callers. A producer checks the calls and puts a few on air. Every listener hears the same programme. Nobody plays every call to every listener a minute late.

Where the analogy is not true: radio callers wait on the line. Here, comments that are not chosen are not kept anywhere. Removing them early is the aim, because a kept comment uses memory and adds delay.

#### Architectural answer

**1. Root cause / core challenge**

The system tries to deliver 40,000 × 3,000,000 = 120 billion messages a second. A viewer can read about 10 a second. So the useful amount is about 30 million a second, which is 4,000 times less.

Everything above that waits in gateway memory until it is worthless. With 90 seconds of delay, every viewer reads comments about a moment that is already over.

So the question is not how to deliver faster. You must choose, once, which few comments a second are worth showing. Drop the rest before they use memory.

**How to prove it:** compare the size and age of each connection's send buffer with the gateway's memory. They rise together. Then measure on the client how old comments are when shown. That is the 90 s.

**2. Production architectural fix**

Drop comments at all three points, with a different job at each.

1. **When comments arrive: remove noise, not people.**
   - Limit each user's rate (for example, one comment every 2 seconds in very large rooms).
   - Join repeated messages and emoji floods into counters ("+3,400 hearts").
   - Run spam and abuse filters here, so dropped messages go no further.
2. **While sending out: choose one shared stream of comments.**
   - A ranker (a service that scores comments) works for each stream. It is split into shards, and each shard sees part of the 40,000.
   - Every 250 ms it picks the best few comments.
   - The result is a "broadcast lane" of about 8 comments a second, the same for everyone.
   - So it is prepared once and sent to each viewer as one group every 500 ms.
   - That is 6 million frames (data packets) a second across all servers, not 120 billion messages.
3. **For each viewer: a small personal lane and a fixed limit.**
   - The personal lane holds the viewer's own comments (always shown at once), replies, mentions and friends' comments. Store friendships by sender, so a comment is pushed only to watching viewers who follow its author.
   - Each connection has a ring buffer of fixed size (for example 50 messages) that drops the oldest. A slow client gets the newest ones, never a pile. So gateway memory per connection stays the same.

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

4. **Rank what goes into the broadcast lane:**
   1. The creator and moderators, always, with a fixed place.
   2. Paid highlights. Sell only a few: a fixed number per minute. Each one is sure to be delivered and shown for a minimum time.
   3. Then everyone else, scored by quality (account age, abuse score, language match). Pick fairly, so the same few people do not take over.

   In worldwide streams, offer a lane for each language.
5. **Measures that show it worked:**

| Metric | Target (illustrative) |
|---|---|
| Comment age when shown, p95 | Under 2 s |
| Seeing your own comment, p95 | Under 500 ms |
| Paid highlight delivery | 100% within 2 s |
| Gateway memory per connection | Stays the same during the peak |
| Share of active commenters shown to others at least once | Rising |
| Comments per viewer-minute, watch time | Not falling |

   Compare with similar streams that keep the old system, because engagement numbers alone change a lot by chance.

**3. Key trade-offs**

- Most viewers never see most comments. That was already true with 90 s of delay. Now you choose on purpose.
- Ranking can feel unfair. Fair picking and a "your comment was seen by N people" message help.
- Paid priority needs a limit, or the chat becomes a stream of adverts.
- **Where this stops working:** in small rooms, where people can read every comment. Below about 10 comments a second, turn the ranker off and deliver everything in order.

**Edge cases and exceptions:**

- **Everyone reconnects after a short network fault.** Three million clients reconnect together, and each asks for what it missed. Send only what is in the buffer now, never the history. Make clients wait a random, growing time before they reconnect.
- **The final merge step stops.** Shards work in parallel, but one step picks the final top comments every 250 ms. That step is a single point of failure. If it misses a turn, let each shard send its own best picks. Then the lane shows fewer comments, but is not silent.

#### Follow-up question and quick answer

> **Follow-up:** A moderator deletes a comment that is already in 3 million buffers. How fast does it disappear?
>
> **Quick answer:** Send a delete event on the broadcast lane with top priority. Clients remove the comment when the event arrives. Gateways remove it from any buffer that has not sent it yet. With groups every 500 ms, the comment is gone within about a second for connected viewers.

> 🔗 **Go deeper:** [Load shedding and degradation](#sd-resilience/h-load-shedding-and-degradation) · [Fan-out amplification](#sd-case-news-feed/h-fan-out-amplification)

### Q65. Fraud workers at 92 percent utilisation and a 2-second queue

> **Scenario.** A payment processor's background fraud step runs 120 workers. Each takes 12 ms per message, so capacity is 10,000 messages a second. On average 9,200 arrive each second, so utilisation (how busy they are) is 92%. No worker is idle for long, but queueing pushes p99 to 2 s against a 100 ms target. Explain why delay rises so sharply near full load. How many workers do you need to meet the target at this rate? How much spare room do you keep for bursts?

> **The idea:** The busier workers are, the longer work waits, and the wait rises sharply near full load. Some spare capacity is needed to keep delay low.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the fraud workers (programs that check for fraud) look busy but able to cope. Yet messages wait up to two seconds instead of a tenth of a second. Running machines almost completely full turns every small rush into a long wait. A late fraud decision puts real money at risk.

**The everyday analogy:** think of a railway ticket hall at Diwali with 120 windows. If each window has its own line, one slow customer at window 37 holds up everyone behind them, while window 38 is empty. One long line that feeds every window keeps people moving, with the same staff.

Where the analogy is not true: people in a hall can move to a shorter line, which helps. A consumer tied to one partition cannot give its messages to a free neighbour.

#### Architectural answer

**1. Root cause / core challenge**

Waiting time depends on utilisation (how busy workers are) and on variation. It does not depend only on the average spare capacity. Kingman's formula estimates the wait for one server:

> mean wait ≈ ρ ÷ (1 − ρ) × (Ca² + Cs²) ÷ 2 × service time

Here ρ is utilisation. Ca and Cs measure how uneven arrivals and service times are (coefficient of variation, CV).

- At ρ = 0.92, the first part is 11.5.
- At 0.75, it is 3.
- So going from 75% to 92% busy makes the wait almost four times longer.
- Bursts (sudden rushes) and slow messages make it even longer.

Now the surprise. If all 120 workers took work from **one shared queue**, 92% would be fine. For 120 shared servers with random arrivals (the M/M/c queue model), the p99 wait here is about 4 ms. A p99 of 2 s means at least one of these is true:

- **Each worker has its own queue.** For example, one Event Hubs or Kafka partition per worker, handled in order. Each is then a single server that is 92% busy.
- **Service time varies a lot.** Some messages call a slow lookup.
- **Arrivals come in bursts.** A rate above 10,000 in one second builds a backlog. The 800 a second of spare capacity clears it slowly.

I simulated these cases. Service times follow a lognormal pattern (mostly short, a few very long) with a mean of 12 ms. Bursts last 2 s at 1.3 times the average, every 10 s. All illustrative:

| Design | Workers | ρ | p99 |
|---|---|---|---|
| Queue per worker, service CV 2 | 120 | 0.92 | about 2.3 s |
| Queue per worker, service CV 1 | 120 | 0.92 | about 0.6 s |
| Queue per worker, service CV 1 | 250 | 0.44 | about 110 ms |
| Shared queue, CV 1, steady arrivals | 120 | 0.92 | about 60 ms |
| Shared queue, CV 1, bursts | 120 | 0.92 | about 400 ms |
| Shared queue, CV 1, bursts | 150 | 0.74 | about 60 ms |
| Shared queue, CV 2, steady arrivals | 150 | 0.74 | about 100 ms |

The first row matches what happened. That suggests separate partition queues with a few very slow messages.

**How to prove it:**

- Check whether each consumer owns partitions.
- Chart the queue depth for each worker. A few busy partitions show up at once.
- Record the spread of service times (p50, p99, CV).
- Count arrivals for each second, not each minute.

**2. Production architectural fix**

1. **Share the work.**
   - Let workers take messages from one shared queue (competing consumers).
   - Or process several messages from each partition at the same time, where order by key still works. For example, keep order by card, not by partition.
   - Sharing turns 120 one-server queues at 92% into one queue with 120 servers. That copes much better with busy times.
2. **Cut the slow tail of service time.** With CV 2, the average of 12 ms hides a p99 of about 100 ms in processing alone. Then no number of workers meets the target. Put a time limit on the slow lookup inside the step, cache it, or send the rare slow cases to a side queue.
3. **Size for the burst, not the average.**
   - With a steady 9,200 a second, one shared queue and CV 1, about 125 workers already meet 100 ms.
   - With bursts at 1.3 times the average (11,960 a second), you need 11,960 × 0.012 = 144 busy workers.
   - **Provide 150.** That is 74% busy on average, and 96% during a 2-second burst.
   - If you must keep one queue per worker, use the M/M/1 formula (one server): p99 = ln(100) ÷ (μ − λ). Here μ is how many messages a worker can handle per second, and λ is how many arrive. You need μ − λ ≥ 46 a second. So each worker can take at most 37 messages a second.
   - That means 9,200 ÷ 37 ≈ 250 workers. Not sharing doubles the bill.
4. **Spare room rule.**
   - Keep average utilisation at or below about 75%.
   - Keep the p99 of the one-second arrival rate below about 95% of total capacity.
   - Check how long any burst takes to clear: extra messages ÷ spare capacity must be well under 100 ms.
5. **Prove it.** Load test with recorded, uneven arrival patterns (an open model, where requests arrive at a set rate, not a fixed number of test users). Check with Little's law: messages in the system = arrival rate × time in the system.

**3. Key trade-offs**

- 150 workers cost 25% more than 120. That is still much cheaper than 250 workers tied to partitions.
- Sharing across partitions gives up strict order within a partition. Keep order by key instead.
- Autoscaling does not replace spare room here. A burst lasts seconds, and adding pods takes longer.
- **Where this stops working:** arrivals may grow faster than your capacity plan (a new big merchant, a fraud attack). Then the spare room is used up. Then you must limit what comes in, or drop the least valuable scoring.

**Edge cases and exceptions:**

- **Retries hidden inside the worker.** A retry inside the worker, with a wait, can turn a 12 ms message into a 500 ms one (illustrative). It also quietly makes service times more uneven. Count retries as service time. Move messages that need a retry to a side queue, instead of retrying on the spot.
- **Prefetch creates private queues again.** Prefetch means taking messages early. Even with a shared queue, a worker that takes a big group holds them behind its own slow message. Keep prefetch to a few messages per worker.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why you cannot run at 92% if the workers keep up on average.
>
> **Quick answer:** At 92%, every small burst becomes a queue that takes seconds to clear, because only 8% of capacity is spare. Paying 25% more for 150 workers buys the 100 ms target. Missing it means late fraud decisions on real money.

> 🔗 **Go deeper:** [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool) · [Q166. Closed-model test hides on-sale queueing](#perf-m04/h-q166-closed-model-test-hides-on-sale-queueing)

### Q66. Random shedding drops checkouts but keeps recommendations

> **Scenario.** A marketplace's 30 teams each built their own load shedding (refusing some work to protect the rest). On Black Friday the shop front refused requests by priority. But search, pricing and inventory refused them at random. So 18% of checkouts failed while recommendation and analytics calls still got through. How do you define company-wide importance levels and pass them on every request through Front Door, APIM, the service mesh and queues? How do you prove every team drops work in the agreed order before the next peak?

> **The idea:** Load shedding means refusing some work to save the rest. Every service must know how important a request is, or it refuses the wrong ones.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** on the busiest shopping day of the year, the back-office systems threw work away at random. Almost one in five shoppers who tried to pay failed. Extra features such as recommendations kept running. So orders were lost on the most important day.

**The everyday analogy:** think of a hospital emergency desk. A nurse puts a coloured band on every patient. X-ray, the lab and the pharmacy all read the band, not the arrival order. Without bands, a heart patient waits behind a twisted ankle in every department.

Where the analogy is not true: a hospital never sends the ankle patient home without treatment. Shedding really does drop the lowest work (T3). That is safe only because its callers can manage without it.

#### Architectural answer

**1. Root cause / core challenge**

The system knew each request's priority at the edge (the front door) and forgot it one step later. The shop front knew a checkout from a recommendation. But pricing and inventory only saw "a request".

Random shedding (refusing work) at a shared service treats a checkout and an analytics message as equal. It also adds up along the path.

The maths (illustrative):

- Pricing drops 10% at random, and inventory drops 9%.
- A checkout that needs both succeeds 0.90 × 0.91 = 82% of the time.
- That is the 18% failure rate.

Recommendations need neither service. So they pass easily and keep using capacity that checkout needed. This is priority inversion (less important work beats important work) across the whole company's systems.

The main problem: importance belongs to the **user journey**, not to the service. Pricing serves both a checkout (must succeed) and a browse tile (may fail). Only a tag on the request lets pricing tell them apart.

**How to prove it:** use trace data to split each service's refused or 503 requests by the journey they came from. You will see equal refusal rates for checkout and recommendation traffic at pricing and inventory, and none at the recommendation service.

**2. Production architectural fix**

1. **Publish four tiers (levels), owned centrally.**
   - **T0 revenue:** cart to order, payment, order confirmation.
   - **T1 shopping:** product page, search, browsing prices.
   - **T2 enhancing:** recommendations, reviews, badges.
   - **T3 can wait:** analytics, telemetry (system data), batch syncs.

   The architecture board owns the list. Product owners suggest a tier. T0 is given out rarely, on purpose.
2. **Set the tier at the edge, and never trust the client.** A Front Door rule set (Standard or Premium) does this for each route. It overwrites a request header such as `x-criticality`. So a client cannot claim T0. APIM checks it again for each API or product, with `set-header` and `exists-action="override"`.
3. **Pass it everywhere.**
   - HTTP and gRPC: put it in W3C `baggage` (a standard header that passes values along). The .NET 10 default propagator writes that header. So it travels with the trace data, without code in every handler.
   - Mesh: an Istio `VirtualService` header match can send T2 and T3 traffic for heavy services (search) to a separate group of pods. Add `DestinationRule` connection limits. That is a bulkhead (separate limit) for each tier.
   - Queues: Service Bus has no built-in message priority. Use the Priority Queue pattern: one queue per tier, or topic subscriptions that filter on a `Priority` property. Consumers empty T0 first. Copy the tier into the message's application properties yourself.
4. **One shedding rule in one shared library.**
   - A middleware (code that runs on every request) limits each tier separately. ASP.NET Core's rate-limiting middleware supports partitioned limiters like this.
   - It refuses T3 first, then T2, then T1, and T0 last.
   - Refused requests get 503 with `Retry-After`.
   - Callers of T2 carry on without the data and do not retry.
5. **Prove the order before the peak.**
   - Run Azure Load Testing at 1.5x and 2x the forecast peak, against a copy close to production.
   - Make pricing slow with Chaos Studio or mesh fault injection.
   - To pass: at 2x load, at least 90% of T3 is refused **before** any T0 request is refused (illustrative limit).
   - Every service reports `shed_total` by tier. A dashboard ranks teams by how well they follow the rule.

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

**Who decides and how success is measured.** The chief architect and the head of SRE (site reliability) own the tier list and the shedding standard. The commerce leaders approve which journeys are T0. Success means:

- checkout success rate at peak
- the share of services that pass the shedding order test (target 100% of services that T0 depends on)
- the cost of T0 capacity for each order

**3. Key trade-offs**

- **Central tiers or team freedom:** one list ends arguments under pressure. But new journeys need a way to be reviewed.
- **Trusting headers:** the edge must overwrite them. Otherwise teams and clients choose their own tier, and everyone claims T0.
- **Groups of pods per tier:** real separation, but extra pods, and spare capacity kept idle for T0.
- **A queue per tier:** simple and clear, but more queues to watch.

**Where this stops working:** if T0 demand alone is more than capacity, ordering cannot help. You need to limit entry at the edge, for example with a waiting room (see [Q62](#perf-m02/h-q62-two-overlapping-flash-sales-on-one-shared-checkout)).

**Edge cases and exceptions:**

- **A T0 request that makes optional calls.** A checkout page also fetches "you may also like". The request is T0, so the recommendation call is never refused. Rule: the outgoing tier is the *less* important of the incoming tag and the call's own tier.
- **Baggage that comes from outside.** The edge overwrites `x-criticality`. But a client can also send `baggage: criticality=T0`, and the library may read that instead. Remove incoming `baggage` at the edge, and on calls to other companies.
- **Losing your own monitoring.** If autoscaling and alert data are tagged T3, the peak drops them first. Then you cannot see anything. Keep health checks and scaling data outside the tiers.

#### Follow-up question and quick answer

> **Follow-up:** A team says its service is "only T1", but it is on the T0 path. Which tier does it run at?
>
> **Quick answer:** The request's tier, not the service's. A service runs every tier its callers send. So it must shed by the incoming tag. A dependency that cannot read the tag is a risk for T0, and is first on the list to fix.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Deep dive 9 · Priority queues, retries and the DLQ](#sd-case-news-feed/h-deep-dive-9-priority-queues-retries-and-the-dlq) · [Q104. Black Friday kill switches nobody has tested](#perf-m02/h-q104-black-friday-kill-switches-nobody-has-tested)

### Q67. Eleven minutes of consumer lag nobody pushed back on

> **Scenario.** An online shop publishes order events to Event Hubs with 32 partitions. During a sale, a call inside the consumer that adds extra data slows from 15 ms to 400 ms. Consumer lag grows to 11 minutes, while producers keep publishing at full speed. Warehouse pick lists and confirmation emails go out late, and same-day delivery promises are missed. Which part should feel the pressure? Do you limit work in progress per partition, skip the extra data, or add consumers up to the number of partitions?

> **The idea:** A log of events doesn't slow the sender when readers fall behind. The reader side must control its own work and watch its delay.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** orders come in without problems. But the system that tells the warehouse what to pack falls further behind every second, because one small lookup became slow. Same-day delivery promises are broken. The shop pays in refunds and reputation.

**The everyday analogy:** think of a post office at Diwali with 32 counters. Each clerk phones head office to check every address before serving the next parcel. When each call takes minutes, the pile grows. But people outside keep posting and never notice. The fix is a clerk who works on several parcels while waiting on the phone, and keeps the parcels for one house in order.

Where the analogy is not true: a post office never throws parcels away after an hour. Event Hubs deletes events when the retention time (how long data is kept) ends, read or not.

#### Architectural answer

**1. Root cause / core challenge**

Event Hubs is a log (a stored list of events), not a queue that pushes back. By design, it separates producers (senders) from consumers (readers). So producers never feel that consumers are behind. They are slowed only when the namespace runs out of throughput units or processing units for **ingress** (incoming data).

The consumer is limited by Little's law. Say it handles one event at a time per partition. That is the usual result when the code waits for each event.

- At 15 ms: 32 ÷ 0.015 = about 2,130 events a second.
- At 400 ms: 32 ÷ 0.4 = 80 events a second.

Say the sale sends 1,200 order events a second (illustrative). Then the consumer falls behind by 1,120 a second. The delay in time grows almost as fast as the clock. That is how you reach 11 minutes.

**More instances do not help once you have one per partition.** Microsoft Learn says clearly that only one epoch consumer owns a partition in a consumer group. So the number of partitions is the most parallel consumers you can have per group. Extra instances do nothing.

There is also a hidden danger. On the Standard tier, retention is **1 hour** by default. If the delay passes that, events are deleted before anyone reads them.

**How to prove it:** for each partition, compare the last saved position (checkpoint sequence number) with the last event added. Also compare the time of the enrichment step (adding extra data) with the time of the whole handler.

**2. Production architectural fix**

**Which part should feel the pressure?** Not the checkout that sends orders. Stopping orders because a warehouse lookup is slow ties sales to a back-office service. The pressure belongs on the consumer and on the lookup service. The business should see it as a clear change to its promise.

1. **Now: protect the deadlines that matter.** Split the work. Pick lists (what to pack) and confirmation emails do not need the slow lookup first. Send them from the raw event, with a cached or default value. Fill in the extra fields later.
2. **One consumer group per result.** Warehouse, email and enrichment each read the hub with their own consumer group. Then one slow step cannot hold back the others.
3. **Limit the events in progress for each partition.** Process events at the same time within a partition, but keep order **for each order ID**:
   - Little's law gives the size: (1,200 ÷ 32) × 0.4 s = 15 in progress per partition. Allow 24 for bursts.
   - Run events with different keys in parallel. Run events with the same key one after another.
   - Save the checkpoint only up to the last number where all earlier events are finished. Then a crash repeats events instead of skipping them.
4. **Check that the lookup service can cope.**
   - 32 × 24 = 768 calls at the same time.
   - If the lookup slowed **because it is overloaded**, more calls make it worse.
   - Raise the number slowly and watch its latency.
   - Flat latency means an outside delay that you can run in parallel. Rising latency means you must limit calls and offer less.
5. **Protect the lookup call.** Give it a timeout near its normal p99 (for example 50 ms, illustrative), a cache and a backup value. A lookup that times out becomes a repair event for later. It does not block the partition.
6. **Alert on time, not on count.** Alert when the oldest waiting event is older than the business promise allows (for example 2 minutes for pick lists). Call an engineer well before the delay reaches half the retention time.
7. **Pressure on senders only as a last step.** Do this only if the delay threatens retention. Keep data longer (Premium allows more), or drop the least valuable event types when sending.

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
| Parallel work within a partition | 15-20x more events handled at 400 ms | You must write and own the code for key order and checkpoints |
| Lookup moved off the main path | Pick lists on time | Two writes; readers see partial data first |
| More partitions | More parallel owners | Cannot change after creation below Premium; which key goes to which partition changes |

**Where this stops working:** one very busy key (one huge merchant's orders) is still processed one at a time. And if the lookup service is the thing that is full, no consumer design helps. You must add capacity to it or drop the lookup.

**Edge cases and exceptions:**

- **One bad event stops the checkpoint.** If an event always fails, the checkpoint cannot move past it. A restart then repeats everything after it. Limit retries for each event. Put it aside with its order ID in a dead-letter store (for failed messages), and count it as done.
- **Moving partitions repeats the work in progress.** A new owner of a partition starts from the last checkpoint. So up to 24 events per partition run twice. Make pick lists and emails idempotent (safe to repeat) using order ID plus event type.
- **Some default values are not safe.** A default customer group is harmless. A default "dangerous goods" flag is not. List which fields may use a default. Hold only the orders that need the others.

#### Follow-up question and quick answer

> **Follow-up:** Why not just let the Functions scale controller add instances?
>
> **Quick answer:** It cannot go above the number of partitions. The 33rd instance owns nothing. The limit is the number of events in progress per partition. That is a code change, not a scaling setting.

> 🔗 **Go deeper:** [Q67. Event Hubs consumers capped by 32 partitions](#sa-m02/h-q67-event-hubs-consumers-capped-by-32-partitions) · [Backpressure](#sd-resilience/h-backpressure) · [Q65. Fraud workers at 92 percent utilisation and a 2-second queue](#perf-m02/h-q65-fraud-workers-at-92-percent-utilisation-and-a-2-second-queue)

### Q68. New Year upload backlog on a fixed GPU farm

> **Scenario.** A short-video social app receives uploads in 14 regions. But video conversion runs on a fixed group of GPUs (graphics processors) in another cloud, sized for 4,000 jobs at once. On New Year's Eve, uploads rise nine times. The backlog reaches three hours, and creators upload clips again, which adds more load. Do you slow uploads by region, publish a low-resolution version first, or rent extra cloud GPUs when needed? How do you compare the cost of renting with the cost of a backlog?

> **The idea:** A fixed set of machines finishes work at a fixed speed. When more arrives, the backlog grows until you add capacity or ask for less work.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** on the busiest night of the year, new videos take hours to appear. So creators upload them again, and the line gets longer. Creators miss their midnight moment. The app loses the views and advert money it would have earned.

**The everyday analogy:** think of a wedding buffet with one tandoor (clay oven), sized for a normal evening. At midnight every guest arrives, and anyone without bread orders again. The caterer gives a quick roti now and the full plate later. Weeks before, they also book a second tandoor in the hall next door, so dough is not carried across town.

Where the analogy is not true: hungry guests give up in the end. Jobs in a queue never do. So the backlog will not clear by itself.

#### Architectural answer

**1. Root cause / core challenge**

A farm (a group of GPU machines that convert video) with a fixed size has a fixed speed. By Little's law, 4,000 jobs at once, at an average of 60 s each (illustrative), completes about 67 jobs a second.

Say a normal evening uses 40% of that. Then nine times more work asks for 360%. So in every minute of peak, the queue grows by 260% of capacity. Nothing in the system pushes back.

Two side effects make it worse:

- **A repost is a retry by the user.** A creator sees "processing" for an hour and uploads again. Each repost is a full new job. So the backlog feeds itself, just like a storm of client retries.
- **All sizes before publishing.** A post may wait for every rendition (size version) in the full set, called the ladder. Then each job costs the whole ladder, although the first viewer needs only one.

There is also a data-moving cost. Every original crosses to another cloud before it is converted. So egress (charges for data leaving) grows with the peak.

**How to prove it:** chart arrivals, completed jobs and queue age for each region. Count uploads whose content hash (a fingerprint of the file) matches a waiting job.

**2. Production architectural fix**

Do all three, cheapest first: cut the waste, then change the order of work, then buy capacity.

1. **Stop the extra copies (takes hours to do).** Make a hash of each upload when it arrives. If the same creator uploads the same clip again, link it to the waiting job. Show an honest estimate ("about 25 minutes"). Then a retry does no extra work.
2. **Make the first playable version first.**
   - Split each job into two classes: "first rendition" (one medium size) with high priority, and "rest of ladder" for later.
   - The post goes live after the first one.
   - Say the first rendition costs about 20% of the full ladder (illustrative). Then the farm publishes about five times faster during the peak.
   - The delayed work fills the quiet hours after midnight.
3. **Add capacity near the uploads.** Run extra converters on GPU VMs in the regions where videos arrive. Then originals never leave their region.
   - On-demand machines are not promised on the busiest night of the year. Book them with **on-demand capacity reservations**. These guarantee capacity in a region or zone. You pay the pay-as-you-go rate whether you use it or not.
   - Supported GPU types include NCasT4_v3 and newer. ND-series and NCads H100 v5 are not supported, and older GPU types are being retired (check the current list).
   - Ask for quota (your allowed limit) weeks before. Quota and capacity are checked separately.
   - Reserve only the peak hours plus time to build up. Delete the reservation afterwards.
4. **Slow uploads by region, last.** If everything else is full, slow uploads in each region and show an honest estimate. Never just stall without saying. This is the only choice that loses the moment for creators, so it is the backup.

**The return on money model.** Measure both sides in the same way: cost per minute of backlog.

- **Cost of backlog per minute** =
  - posts that miss their moment × value lost per late post (engagement and advert views, from your own A/B tests)
  - plus repeated jobs × cost per job
  - plus extra cloud-to-cloud data charges
- **Cost of extra capacity** =
  - reserved GPU hours × price
  - minus data charges you avoid (a saving)
  - plus engineering work to keep a second conversion path ready
- Extra capacity wins when the backlog cost of the forecast peak hours is more than the reservation cost for those hours. Calculate again each year from the last peak. The first two steps often cut the extra capacity needed by more than half.

**Who decides.** The platform investment board approves the extra capacity and its yearly booking time. FinOps (cloud cost team) owns cost per converted minute. The creator product lead owns the promised wait time. Success is measured by:

- p95 time until first playable on New Year's Eve
- repost rate
- cost per converted minute, compared with a normal night

**3. Key trade-offs**

- **Removing duplicates:** cheap and quick, but you need a hash on upload and a clear "still processing" screen.
- **First rendition first:** posts appear fast, but early viewers on big screens see lower quality for a while.
- **Reserved extra capacity:** it is sure to be there, but you pay even if unused, and you run two conversion paths.
- **Slowing uploads by region:** protects the farm, but creators lose their moment.

**Where this stops working:** if peaks become common, not yearly, reserving extra capacity costs more than a bigger base farm. Then move the base capacity to where uploads arrive.

**Edge cases and exceptions:**

- **Almost-the-same reposts.** A clip cut by one second has different bytes, so the hash misses it. Also match on the creator plus a waiting job of similar length, and ask "replace your earlier upload?"
- **Work for posts that are gone.** Creators delete stuck posts. Check the status when a job is taken from the queue, and drop cancelled jobs. One lookup saves a GPU minute.
- **Two converters, one set of sizes.** The extra GPUs and the farm may cut video at different keyframe intervals or segment points. Then players glitch when they switch between their versions. Fix the same settings on both paths, and test switching before the night.

#### Follow-up question and quick answer

> **Follow-up:** Why not add capacity in the farm's own cloud, next to the current pipeline?
>
> **Quick answer:** Then every extra upload still pays the cloud-to-cloud data charge at the worst moment. And that cloud's capacity on that night is just as uncertain. Converting where the data already is removes a data move from the main path.

> 🔗 **Go deeper:** [Load shedding and degradation](#sd-resilience/h-load-shedding-and-degradation) · [Q94. GPU model-load cold start and a locked environment](#sa-m02/h-q94-gpu-model-load-cold-start-and-a-locked-environment)

### Q69. Twelve business lines share one scheme rate cap

> **Scenario.** A universal bank's link to a national payment scheme is limited to 500 messages a second by the scheme operator. 12 business lines share it. At quarter-end, large transfers from treasury fill the link. The queue reaches 40 minutes, and retail salary payments miss the scheme's cut-off time. How do you share the capacity between business lines, with reserved limits, priority queues or weighted fair queuing? What rules and internal charges stop one line from leaving others with nothing?

> **The idea:** A fixed link shared by many users needs rules about who goes first. A simple first-come queue lets one heavy sender delay everyone.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank has one link to the national payment system, 500 payments a second. Twelve departments share it, with no rules. At quarter-end one department filled it, and salaries arrived late. This harmed customers and caused a problem with the regulator.

**The everyday analogy:** think of a toll booth with one lane that lets through a fixed number. With first come, first served, one company's line of a thousand lorries blocks an ambulance behind it. A sensible booth gives each company a fixed number of places per minute. It lends out unused places. And it lets anyone with a deadline go through.

Where the analogy is not true: a toll plaza can open another booth. But the payment system's 500 a second is a contract. Going over it gets you rejected, not slowed.

#### Architectural answer

**1. Root cause / core challenge**

The link is a single server with a fixed speed: 500 messages a second, or 1.8 million an hour. A FIFO queue (first in, first out) in front of it gives every message the same priority. So whoever sends first wins. A 40-minute queue means about 1.2 million messages were ahead of the salary file.

Treasury (the bank's money management team) did nothing wrong. The system had no idea of **deadline** or **share**. Two numbers show the conflict (illustrative):

- A treasury bulk run of 1 million messages needs 2,000 s of the whole link, about 33 minutes.
- A salary file of 2 million payments due within 2 hours of the cut-off (deadline). It needs 2,000,000 ÷ 7,200 = about 280 messages a second. That is more than half the link.

In first-come order, they cannot both fit.

**How to prove it:** for each business line, chart each message's submit time, send time and cut-off time. Also chart each line's share of the 500/s for each minute.

**2. Production architectural fix**

Compare the three options honestly:

| Option | Strength | Failure |
|---|---|---|
| Reserved quotas | A sure minimum | Reserved capacity that is idle is wasted |
| Strict priority | Urgent goes first | Low classes may wait for ever |
| Weighted fair queuing (sharing by set weights) | Shares capacity and never sits idle | Knows shares, not deadlines |

Use all three in layers, in one payment gateway that is the only sender:

1. **Send steadily, below the limit.** Use one token bucket (a rate limiter) at, for example, 475 messages a second (illustrative). This leaves room for small clock differences and rejected messages that must be sent again. The bank never depends on the payment system to slow it down.
2. **A sure minimum for legal deadlines.** Each line gets a minimum share during its cut-off times. For example, salaries get 150/s in the two hours before the retail cut-off. An unused minimum is lent to others at once, so nothing is wasted.
3. **Fair sharing above the minimums.** Take turns between the 12 line queues by agreed weights (deficit round robin). A line with a huge batch waits behind **itself**, not in front of everyone.
4. **Move urgent messages up.** A message close to its cut-off moves to an urgent lane, served first (earliest deadline first). Limit this lane to, say, 40% of the link, so it cannot block the rest.
5. **Book bulk runs.** Treasury books its quarter-end runs in a capacity calendar, in time slots that avoid salary peaks. The submit time must fit: a run that needs 33 minutes of link time starts at least 60 minutes before its own cut-off.
6. **Check when a file is submitted.** The gateway calculates when the file will finish, based on the schedule. If it cannot meet its cut-off, the gateway rejects or warns at once, not 40 minutes later.

```text
 line queues (12)        scheduler         scheme link
 salaries  --+
 treasury  --+--> floors -> WFQ -> EDF --> 475/s pacer
 cards     --+    (lend)   (weights) (cap)   (cap 500/s)
 ...       --+
```

**Who decides, and who pays.**

- A payments capacity council sets minimums, weights and booking rules every quarter. It includes the heads of payment operations, treasury, retail and operational risk. Only this council can change them.
- Charging has two parts: a fixed charge for each line's reserved minimum and weight, plus a charge for each message. Messages in booked peak times cost more. A line that wants more priority pays for it, and everyone can see it.
- Lines that submit late lose the move to the urgent lane. So being late is not a free way to jump the queue.

**How success is measured.** For each line:

- the share of messages, submitted at least 60 minutes before cut-off, that settle before it (target 100%)
- link use in peak times
- minutes of queue per line at quarter-end

The bank's limits for salary payment disruption (impact tolerances) become a measured target, not a guess.

**3. Key trade-offs**

- **Sending at 475/s** gives up 5% of the link to be predictable.
- **Minimums** protect deadlines, but someone must keep the schedule up to date.
- **Moving urgent messages up** helps, but lines can cheat unless late submission is punished.

**Where this stops working:** all lines' deadline payments may be more than 500/s × the time until cut-off. No scheduler can fix that. You need a second connection to the payment system, earlier submission, or another payment route for bulk.

**Edge cases and exceptions:**

- **Rejected messages use link time.** Format errors come back to be sent again, using the same 475/s twice. Check files against the payment system's rules when they are submitted.
- **Deadlines that move.** Bank holidays and clock changes move cut-offs. A scheduler with fixed times in code then moves the wrong messages up on those days. Load deadlines from the payment system's published calendar.
- **Catching up after the payment system was down.** Then every line has a backlog and a deadline at once. The 40% urgent limit may not be enough. The council should agree the catch-up order before it happens, not during the incident.

#### Follow-up question and quick answer

> **Follow-up:** Treasury says its payments are worth more money, so they should always go first. How do you answer?
>
> **Quick answer:** Value decides the urgent lane only when there is also a deadline risk. A million salary payments that miss the cut-off harm more customers, cause more complaints and may break impact tolerances. Treasury gets certainty instead: a booked time slot it can plan around.

> 🔗 **Go deeper:** [Q63. Queue-depth autoscaling overruns a core banking ceiling](#perf-m02/h-q63-queue-depth-autoscaling-overruns-a-core-banking-ceiling) · [Algorithm 1: token bucket](#sd-resilience/h-algorithm-1-token-bucket)

### Q70. Breaking-news pushes that arrive 40 minutes late

> **Scenario.** A news and social app sends a breaking-news alert to 80 million devices. The push providers throttle with 429 responses. Retries pile up and the queue grows to 300 million messages. Many alerts arrive 40 minutes late, when the story is old. Ordinary marketing pushes still use the same quota. How do you give messages deadlines and priorities, drop work that is no longer useful, and set the send rate to what providers accept?

> **The idea:** A provider limits how fast you may send. Sending faster only builds a queue, so send urgent messages first and drop old ones.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when big news happens, the app tries to alert 80 million phones. But the push services accept only so many a minute. Alerts arrive 40 minutes late. Urgent alerts about old news teach people to turn notifications off.

**The everyday analogy:** think of a railway station announcer who may make only so many announcements a minute. "The express leaving in five minutes has changed platform" competes with "keep your bags with you". A good announcer reads the express message first. They drop it once the train has gone. A newer platform change replaces the old one.

Where the analogy is not true: the whole station hears one announcement. Push is one message for each device. So 80 million people means 80 million sends.

#### Architectural answer

**1. Root cause / core challenge**

Start with the provider's limit, because it decides everything else.

- FCM (Firebase Cloud Messaging, Google's push service) HTTP v1 API has a default quota of **600,000 messages a minute per project**. That is about 10,000 a second.
- When you pass it, it returns `429 RESOURCE_EXHAUSTED` (too many requests) until the quota refills.
- Topics (send once to a group) do not avoid the limit. FCM says a send-out rate of 10,000 QPS per project is "not uncommon", but it is not promised. Topics are built for volume, not speed.

So the maths is harsh:

- 80 million ÷ 10,000 a second = 8,000 s. That is about **2.2 hours** through one FCM project.
- In the first 10 minutes you can reach about 6 million devices at most.

APNs (Apple Push Notification service) is a separate service with no published total rate. Send iOS pushes straight to APNs, not through FCM. Then they do not count against the FCM quota.

The queue of 300 million comes from three things multiplying:

- retrying 429s at once
- marketing (engagement) pushes in the same queue
- no expiry time, so an old alert keeps its place in line

**How to prove it:** chart sends, 429s and quota use for each minute. Also chart lateness (send time minus creation time) for each type of message.

**2. Production architectural fix**

1. **Give every message a deadline and a class.** Breaking news: deadline is creation time + 15 minutes (illustrative), class 0. Marketing: deadline hours away, class 2.
2. **Tell the providers too.**
   - FCM: set `android.ttl` to the time the message is still useful (the default is 4 weeks). Set `priority` HIGH for breaking news. Set a `collapse_key` for each story.
   - APNs: set `apns-expiration` to the deadline (FCM's backend sets it to 30 days by default). Set `apns-priority` 10, and `apns-collapse-id` for each story. Then an update replaces an alert not yet delivered.
3. **Separate queues, with strict priority.** When a class-0 send starts, marketing sends pause. They have hours of spare time. Breaking news has minutes.
4. **Drop work that is no longer useful.** Check each message when it leaves the queue, before sending. Throw it away if it is past its deadline, or a newer version exists. Count expired drops as a measure, not as failures.
5. **Send at the quota speed, never faster.** Use a token bucket (rate limiter) for each provider project. Set it at about 90% of quota (9,000 a second for FCM, illustrative). On a 429, cut the rate by a large share and raise it slowly (AIMD), with jitter (random delay). Do not retry at once. A 429 means "slower", not "again".
6. **Use the few early minutes for the right devices.** Only about 6 million devices fit in 10 minutes. So order the audience:
   - users who asked for breaking news
   - then recently active users in the story's region
   - then everyone else

   The last users get the alert later or not at all. That is better than everyone getting it 40 minutes late.
7. **Raise the limit properly.** Send iOS straight to APNs over several long-lived HTTP/2 connections, as Apple advises for large volumes. Ask the provider for more quota. FCM gives limited increases, with conditions (check the current docs).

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

This shows the shape only - check the current docs.

**Measures that prove it got better:**

- lateness p50 and p95 for class 0 (target: most alerts within the deadline)
- share of the target audience reached within 10 minutes
- counts of messages dropped as expired or replaced
- 429 rate kept near zero
- open rate of breaking alerts

**3. Key trade-offs**

- **Ordering the audience** means some users never get the alert. That is a product decision, so say it openly.
- **Dropping expired messages** loses work you paid to queue. But sending late costs trust and quota.
- **Sending straight to APNs** adds a second connection to build, and device tokens (device addresses) to manage.
- **Pausing marketing pushes** means fewer of them during news peaks.

**Where this stops working:** if the business needs all 80 million devices within minutes, push per device cannot do it on default quotas. You need extra capacity agreed with the provider, or an in-app channel for users who are already online.

**Edge cases and exceptions:**

- **Dead tokens use live quota.** Devices that removed the app still use quota and return errors (`UNREGISTERED` from FCM, 410 from APNs). Delete those tokens every day. Then a news night does not pay for months of users leaving.
- **A correction is not an update.** If a wrong alert already arrived, replacing cannot fix it. Record who received each version. Send the correction to them at class 0, never as an update that can be dropped.
- **Midnight in someone's time zone.** Ordering by region can wake people at 3 a.m. Apply local quiet hours to all alerts except those editors mark as truly urgent.

#### Follow-up question and quick answer

> **Follow-up:** Why not split the audience across several FCM projects to get more quota?
>
> **Quick answer:** A device token belongs to the project the app is registered in. So you cannot freely move devices between projects. Also, avoiding a provider's quota this way may bring action against you. Ask for the increase, and need less by ranking the audience.

> 🔗 **Go deeper:** [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [Telling callers they've been limited](#sd-resilience/h-telling-callers-they-ve-been-limited)

> **Mini-challenge:** A bank's core ledger accepts at most 1,000 TPS (illustrative). Three business lines send it payments. The platform board proposes the "fair" answer: a fixed third each, 333 TPS. At quarter-end, retail must send a salary file of 1.44 million payments within 60 minutes. Treasury has 1.5 million bulk transfers due within 90 minutes. The statements line has nothing to send. Does the fixed split work? What company standard would you write instead?

<details><summary>Answer</summary>

It fails the most important deadline.

- Retail at 333 TPS needs 1,440,000 ÷ 333, about 4,320 s or 72 minutes. So salaries miss the cut-off by 12 minutes, while the statements line's 333 TPS sits unused.
- Treasury needs about 4,500 s, 75 minutes. It meets its 90 only by luck.

Fixed quotas promise minimums but waste idle capacity ([Q69](#perf-m02/h-q69-twelve-business-lines-share-one-scheme-rate-cap)).

The standard:

- One steady sender at 95% of the limit: 950 TPS.
- Sure minimums during cut-off times (retail 450 TPS).
- Weighted fair queuing that lends out unused minimums at once.

Then retail finishes in 1,440,000 ÷ 450 = 3,200 s, about 53 minutes. Treasury takes the other 500 TPS: 1,500,000 ÷ 500 = 3,000 s, 50 minutes.

Consumers are sized by calls in progress, not queue depth. At a normal core latency of 200 ms, 950 × 0.2 = 190 calls at once across all lines ([Q63](#perf-m02/h-q63-queue-depth-autoscaling-overruns-a-core-banking-ceiling)). Lines pay for the minimums they book in a capacity calendar.

</details>

## Timeouts, retries, circuit breakers and bulkheads (Q71–Q79)

### Q71. Downstream work outlives a 2-second payment deadline

> **Scenario.** A payments API promises a reply in 2 s. It calls five services one after another, each through the .NET standard resilience handler with defaults: 10 seconds per attempt and 30 seconds in total. When the exchange-rate service slows, the API returns 504 at 2 s. But the calls behind it keep running for up to 30 s. They use capacity and leave money holds that nobody owns. How do you pass one deadline through every step, and cancel work that nobody is waiting for?

> **The idea:** Each service has its own timer and doesn't know the caller has given up. Pass one shared deadline down the whole chain.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the payments system gives up after 2 seconds. But the services behind it keep working for up to 30. They use capacity that nobody needs. They can also leave money held after the customer was told the payment failed.

**The everyday analogy:** think of a restaurant kitchen on a busy Friday. The people at table 12 have left, but nobody tells the chefs. They keep cooking five courses. A lobster stays put aside for a person already in a taxi. The fix is a note on each order: "serve by 8:15". Then a chef who gets a 20-minute dish at 8:14 throws the order away at once.

Where the analogy is not true: a wasted dish is easy to see. A money hold looks perfectly correct. So it needs a clear release.

#### Architectural answer

**1. Root cause / core challenge**

Each step (hop) has its own clock. None of them knows the customer stopped waiting. The standard resilience handler (.NET's built-in retry and timeout settings) has these defaults (Microsoft Learn):

- a total timeout of 30 s
- three retries, with waits that start at 2 s and double, plus jitter (random delay)
- a 10 s timeout for each attempt

So one call to another service may correctly run for 30 s. The API's limit of 2 s is applied only at the top.

When the API gives up, two things go wrong:

- **Capacity.** Every abandoned call keeps a thread, a connection and a place in the other service for up to 30 s.
  - Say the currency (FX) service slows at 500 requests a second (illustrative).
  - Little's law gives 500 × 30 = 15,000 orphaned calls (calls nobody waits for) at once.
  - With a 2 s limit, it would be 500 × 2 = 1,000.
- **Correctness.** The service that holds funds finishes after the API has already told the client "failed". The client tries again with a new request and places a second hold.

**How to prove it:** in traces, find spans in other services that end after the first request's span ended. Count fund holds with no matching completed payment.

**2. Production architectural fix**

1. **One fixed deadline, set at the edge.**
   - The API calculates `deadline = arrival + 1.9 s`. It keeps 100 ms to answer in time.
   - On every hop, it passes the **time left in milliseconds**. For example, in a header such as `x-request-budget-ms` (name illustrative).
   - Passing time left, not a clock time, avoids clock differences between machines.
2. **Every hop creates its stop signal from the time left.** Link `HttpContext.RequestAborted` with a token (a cancel signal). It fires after the time left, minus a small local reserve. Pass that token to every `HttpClient`, database and SDK call.
3. **Make the resilience handler follow the budget.** Change the defaults on this path:
   - total timeout no larger than the API budget
   - attempt timeouts set from each service's measured p99
   - retry only when the time left is more than the next attempt usually takes

   A retry that cannot finish in time is pure waste.
4. **Refuse early.** A hop that receives less time than its p50 refuses at once with a "deadline exceeded" error. It does no work.
5. **gRPC does this for free.** gRPC has deadlines built in. In the gRPC client factory, `EnableCallContextPropagation` passes the deadline and cancel token to further calls.
6. **Divide the budget from measurements, not wishes.** Example split of 1.9 s over five steps in a row (illustrative):
   - auth 100 ms
   - FX 250 ms
   - limits 200 ms
   - hold 400 ms
   - posting 600 ms
   - this leaves 350 ms spare for queueing

   Each team's p99 must fit inside its share. That is the agreed speed promise.
7. **Make holds safe to abandon.**
   - Every hold carries the payment's idempotency key (so a repeat is recognised) and an end time (for example 120 s, illustrative).
   - On cancellation, the API writes a "release hold" command through an outbox. So the release happens even if the API crashes.
   - A client retry with the same key finds the existing hold. It does not create a second one.
   - The 504 (timeout) response tells the client the result is unknown, and gives a status link.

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

- **Passing the budget** needs every team and SDK to respect the token. One hop that ignores it breaks the chain. Check this in the build pipeline (see [Q75](#perf-m02/h-q75-seventy-services-and-four-resilience-libraries-disagree)).
- **Fewer retries** within the budget mean more visible errors. But each error is honest and cheap.
- **Holds that expire** free money automatically. But a matching job must handle unusual cases.

**Where this stops working:** some actions cannot be cancelled once started, such as a message already sent to a card network. These need a different agreement: accept the request and return 202 (accepted) with a status link. Do not pretend it fits in 2 s.

**Edge cases and exceptions:**

- **A budget header you did not set.** A caller can send `x-request-budget-ms: 600000`, or rubbish that makes `int.Parse` throw an error. The edge overwrites it. Each hop takes the smaller of the received budget and its own maximum. It uses a default when the value is missing or wrong.
- **Waiting before your code starts.** The budget starts when your code reads the header. So 200 ms in the waiting queue under load cannot be seen. Record the arrival time at the entry proxy and subtract it.
- **The release can arrive before the hold.** If cancel fires while the hold call is on its way, the release can arrive first and find nothing. Make release leave a "cancelled" marker for key K, so a later hold for K is refused. The end time is the last protection.

#### Follow-up question and quick answer

> **Follow-up:** Should the FX service stop work the moment the token fires, even in the middle of a database transaction?
>
> **Quick answer:** Yes for reads and anything not yet committed (saved): undo it and return. Once a write is committed, the deadline does not undo it. The caller then relies on idempotency and compensation (an action that reverses it), not on cancellation.

> 🔗 **Go deeper:** [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [Q410. WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call) · [Q243. Per-attempt timeouts that duplicate transfer POSTs](#sa-m05/h-q243-per-attempt-timeouts-that-duplicate-transfer-posts)

### Q72. Hedging search requests against a 900 ms tail

> **Scenario.** A marketplace's product search sends each query to 60 index shards. p50 is 40 ms, but p99 is 900 ms, because at any moment one shard is usually paused for garbage collection (memory clean-up). An engineer suggests hedging: after 120 ms, the 95th percentile, send a second copy of the shard request. How much extra load does that add? When does hedging make slow requests worse? How do you limit it so an overloaded shard is not hit twice?

> **The idea:** Hedging means sending a second copy of a slow request and using the first answer. It helps with rare slowness, but needs a limit under load.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** search asks 60 machines at once and waits for the slowest one. Usually one is frozen for a moment while it cleans its memory. So some searches take almost a second, and waiting shoppers start to leave.

**The everyday analogy:** sixty friends meet at a cricket ground. They cannot sit down until the last one is through the gates. One is always stuck at a gate where the scanner is restarting. Hedging means sending that friend a spare ticket after two minutes, to use another gate.

Where the analogy is not true: at the ground you can see which gate is blocked. A hedging client sees only time passing. So it cannot tell one frozen gate from a full stadium.

#### Architectural answer

**1. Root cause / core challenge**

Fan-out (asking many machines) turns a rare slow shard (piece of the data) into a common slow search. A search waits for the slowest of 60 shards. Say each shard request takes more than 120 ms 5% of the time, and these are independent:

- P(at least one of 60 is slow) = 1 − 0.95^60 = about **95%**.

So almost every search has one slow shard. When that shard is in a GC pause (memory clean-up) lasting most of a second, the search p99 is 900 ms.

**Extra load from hedging (sending a second copy) at p95:**

- Per shard: about 5% more requests, because only the slowest 5% cause a copy.
- Per search: 60 × 0.05 = 3 extra copies on average.
- This is true only if the losing request is **cancelled** when the winner returns. Otherwise the copies keep using shard time.

The published evidence is strong when the conditions are met. "The Tail at Scale" (Communications of the ACM, 2013) reports a test that read 1,000 keys. Hedging after a 10 ms wait cut the 99.9th percentile from 1,800 ms to 74 ms, with only about 2% more requests.

**The conditions** are the real question:

- Hedging works when slowness is **separate and local** (a GC pause on one replica, or copy).
- It fails when slowness comes from **load** (all the shards are busy).

**How to prove which you have:** compare slow shard replies with GC pauses on that replica. If slow replies match pauses, and other copies of the same shard are fast at that moment, hedging will help.

**2. Production architectural fix**

1. **Send the copy to a different replica, never the same one.** A copy that goes the same route through the load balancer may reach the paused machine. The .NET standard hedging handler sends the second request to the original URL by default, after 2 s. Set up routing so the copy goes to another replica of the same shard.
2. **Let the wait time adjust itself.** Use a moving p95 for each shard, not a fixed 120 ms. Under load, a fixed value quietly becomes the p50. Then the share of hedged requests jumps from 5% to 50%.
3. **A hedge budget.** Limit hedges to, for example, 5% of the main requests for each client, with a token bucket (illustrative). When the tokens are gone, send no hedges. gRPC's hedging policy works with retry throttling for exactly this.
4. **Listen when the server pushes back.** A shard that is refusing work or has a long queue sends a signal (a 429, a header, or gRPC pushback). The client stops hedging to that shard. This protects a shard that is slow because it is overloaded from being hit twice.
5. **Cancel the loser.** On the first reply, cancel the other. Better still, use tied requests: both replicas queue the request, and the one that starts first tells the other to drop it.
6. **Fix the cause too.** Tune the memory and GC settings, or let a replica signal "pausing" so the load balancer avoids it. Hedging hides GC pauses. It does not remove them.
7. **Prove it.**
   - Turn hedging on for 1% of traffic.
   - Compare search p99, shard QPS and shard CPU with the unchanged group.
   - Then increase it.
   - Run again at 1.5x peak load: the hedge rate must stay near the budget.

**When hedging makes the tail worse:**

- The whole cluster is slow: every request passes p95, hedges double the load, and latency spirals. This loop keeps itself going (metastable).
- Only one replica for each shard.
- A wait set too low (near p50), which almost doubles load all the time.
- Requests that are not safe to repeat, or are expensive.

**3. Key trade-offs**

| Setting | Gain | Cost |
|---|---|---|
| Wait until p95 | About 5% extra load | Cuts the tail only beyond p95 |
| Wait until p90 | Cuts more of the tail | About 10% extra load |
| Tied requests | Almost no wasted work | You must build cancelling between replicas |

**Where this stops working:** once the shards run hot (above roughly 70-80% busy, illustrative), queues make many of them slow together. Then the right fix is more replicas, or fewer shards per search, not more hedging.

**Edge cases and exceptions:**

- **Replicas that disagree.** Two replicas can have different index versions. So page 2 may repeat or miss products. Keep one search on one index snapshot, or remove repeated product IDs when joining results.
- **Cancel that the shard ignores.** Cancelling the loser stops the client waiting. The shard stops only if it checks for this. In the 1% test, measure shard CPU, not just request counts.
- **Replicas that pause together.** Replicas with the same start time, memory size and traffic may clean memory at the same moments. Then the copy also reaches a paused machine. Restart them at different times, and check whether their pauses match.

#### Follow-up question and quick answer

> **Follow-up:** Could you return partial results instead of hedging?
>
> **Quick answer:** Yes, and for search it is often better. Answer at 150 ms using the 59 shards that replied, and mark the result as possibly incomplete. You can use both: hedge first, then stop at the deadline.

> 🔗 **Go deeper:** [Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency) · [Pattern: Hedging](#dp-resilience/h-pattern-hedging) · [Q97. Feed outage that outlived its 90-second trigger](#perf-m02/h-q97-feed-outage-that-outlived-its-90-second-trigger)

### Q73. Default breaker settings trip on deliberate shedding

> **Scenario.** A social feed service calls a ranking model 20,000 times a second through the .NET standard resilience handler. The circuit breaker (it stops calls for a while after failures) has these defaults: 10% failure ratio, 100 minimum calls, a 30-second sampling window and a 5-second break. Under load, the ranking service refuses 12% of requests on purpose with 429s. The breaker opens every few minutes. Each time, every user gets the simple time-ordered feed, and engagement falls 7%. Should refused requests count as failures? How do you tune the breaker for this service?

> **The idea:** A circuit breaker stops calls to a service that is failing. A deliberate "slow down" reply is not the same as a failure.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the ranking service says "too busy, skip this one" to 12% of requests. The feed treats this as broken. It switches every user to a simple time-ordered feed for five seconds at a time. Engagement falls 7%.

**The everyday analogy:** a popular snack stall at a fair tells one customer in eight "come back in a minute". The manager decides the stall is broken and closes it to everyone for five minutes, again and again.

Where the analogy is not true: the manager could walk over and look. A circuit breaker sees only status codes. So agreeing what 429 and 503 mean is its only way to tell busy from broken.

#### Architectural answer

**1. Root cause / core challenge**

A circuit breaker stops calls to a service that keeps failing. The scenario's default settings match Microsoft Learn. What matters is what the breaker counts. In the standard handler, both retry and breaker act on:

- HTTP 500 and above
- **408 and 429**
- `HttpRequestException` and `TimeoutRejectedException`

So every deliberate refusal (shed) counts as a failure.

The maths:

- 20,000 RPS × 30 s = 600,000 calls in each window, far above the minimum of 100 calls.
- 12% refused is above the 10% limit, so the breaker opens.
- Each 5 s break sends 20,000 × 5 = **100,000 requests** to the time-ordered feed. But 88% of them would have been ranked.

Two loops make it worse:

- **Retries add to the shedding.** The same handler retries 429s up to three times. Retrying refused requests adds load to a service that is refusing because it is overloaded. So it refuses more.
- **The breaker goes round and round.** When the break ends, all callers return at once. The ranking service is still busy and refuses again. The breaker opens again.

A 429 means a **healthy** service protecting itself. A breaker is for a **sick** service. Treating one like the other turns a 12% partial problem into a 100% problem.

**How to prove it:** chart the breaker's state changes against the ranking service's 429 rate and 5xx rate. Breaks will match peaks of 429, while 5xx stays near zero.

**2. Production architectural fix**

1. **Leave 429 out of the breaker.** The breaker counts only 5xx, timeouts and connection failures.
2. **Do not retry 429 here.** A ranked feed is useful only now. At most, retry once if the `Retry-After` wait fits inside the request's time left.
3. **Reduce quality per request, not per break.** A refused request gets a backup feed for that one user. So 12% of users get less, not all.
4. **Use a better backup than time order.** In this order:
   - a saved ranked feed for this user (for example up to 10 minutes old, illustrative)
   - then a smaller, faster ranking model
   - then time order

   Measure engagement for each. A saved ranked feed usually loses far less than 7%.
5. **Tune the breaker for real sickness.** Example (illustrative): failure share 50%, sampling window 10 s, minimum of 500 calls, break 5 s. At 20,000 RPS, a dead ranking service still opens it within seconds. Normal noise never does.
6. **Limit calls on the client side.** Track the share of accepted calls over a short window. Refuse some calls locally, using the backup feed, in proportion to recent refusals. This stops sending requests the ranking service will refuse anyway. It needs no breaker.
7. **Refuse by value, together.** Pass the importance of the request (for example an active user, or a background refresh). The ranking service then drops background refreshes first.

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

**Measures that prove it:**

- share of feed requests served ranked (fresh), ranked (saved) and time-ordered
- breaker openings per day (target near zero)
- ranking service 429 rate
- engagement for each type of backup

**3. Key trade-offs**

- **Ignoring 429 in the breaker** means you trust the service's own shedding to be correct. If it refuses 90%, you need the client-side limit as a backup.
- **Saved ranked feeds** use memory and can show slightly old items.
- **A higher failure share** notices real outages a little later: by seconds at this volume.

**Where this stops working:** the ranking service may refuse with 503, or just time out, instead of returning 429. Then the client cannot tell shedding from sickness. Fix this agreement first, or count only timeouts and connection failures.

**Edge cases and exceptions:**

- **Not every 429 is shedding.** A gateway in front of ranking may send 429 because *your* client used up its quota. That means "over your limit", not "overloaded". Ask for a reason header. Treat quota 429s as a need for more capacity.
- **`Retry-After` has two forms.** It can be a number of seconds or a date and time. Code that reads only seconds ignores a date. Read both, and use your own wait when it is missing.
- **Each process has its own breaker.** A quiet pod at 40 RPS (illustrative) makes 400 calls per 10 s window. That is below the minimum of 500, so it never opens, even if the ranker is dead. Set the minimum from the traffic per pod, not for the whole fleet.

#### Follow-up question and quick answer

> **Follow-up:** What if the ranking service's 429s come with `Retry-After: 30`?
>
> **Quick answer:** Treat it as a signal about your rate, not about one request. Lower your sending rate for that time and serve backup feeds. Thirty seconds is longer than any feed request's budget, so retrying after it is useless.

> 🔗 **Go deeper:** [Pattern: Circuit breaker](#dp-resilience/h-pattern-circuit-breaker) · [Q236. Circuit breaker for a slow odds validator](#sa-m05/h-q236-circuit-breaker-for-a-slow-odds-validator) · [Q78. Adaptive concurrency limits for 300 services](#perf-m02/h-q78-adaptive-concurrency-limits-for-300-services)

### Q74. One member firm algorithm starves every other member

> **Scenario.** A market operator's order gateway serves 400 member firms from one shared pool of 2,000 request slots. When the market opens, one member's program sends 30,000 orders a second. Order reply p99 for every other member rises from 3 ms to 1.9 s. The regulator expects fair and equal access. Do you separate by member, by type of member or by type of message? How do you size each part, and what proof shows the regulator that no member can slow another?

> **The idea:** A shared pool lets one heavy user take all the places. Give each user or message type its own limit, based on the slowest shared part.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** when the market opened, one firm's automatic trading program flooded the exchange's entry point. Every other firm's orders slowed from 3 milliseconds to almost 2 seconds. For an exchange, that breaks the rule of fair access, not just a speed target.

**The everyday analogy:** a bank branch has one queue, and a business arrives with ten thousand cheques. A well-run branch limits items per visit. It keeps a desk with no queue for stopping cheques. It gives businesses their own windows, with the same rules for all.

Where the analogy is not true: a bank clerk taking one extra minute harms nobody. But an exchange sells fast order confirmation. So a few milliseconds of unfair waiting is a real disadvantage.

#### Architectural answer

**1. Root cause / core challenge**

The number of slots (places for orders in progress) is not the limit. By Little's law, 2,000 slots at 3 ms can handle about 667,000 confirmations a second. The real limit is the speed of the matching engine (the program that matches buyers and sellers).

One member pushes the engine past its speed. Then slots fill with orders waiting for it. One shared FIFO queue (first in, first out) makes every member wait behind the flood.

A p99 of 1.9 s is waiting time, not work time.

So the shared pool gives the flooding member a share of the exchange **in proportion to how fast it sends**. That is the opposite of fair access.

The law matters here. Under MiFID II (EU market rules), RTS 7 Article 18 says trading venues must have order throttling (limiting) in place. This includes limits on orders per second over set time periods.

It also covers equal treatment of members where a throttle does not target one member. (Check the current text. Changes to RTS 7 are in progress.)

**How to prove it:** for each member, chart orders sent, orders let in and confirmation time, by millisecond around the opening. One member's sending chart will have the same shape as everyone's delay chart.

**2. Production architectural fix**

Separate members in all three ways. Each does a different job.

1. **By message type: messages that reduce risk never wait.** Cancels, mass cancels and kill-switch (emergency stop) messages get a reserved lane, for example 10% of slots (illustrative). They are served before new orders. A member trying to remove its prices in a fast market must never wait behind another member's new orders.
2. **By member: a published limit for each session (connection).** Each member session has a limit of orders per second at the gateway. A token bucket (rate limiter) applies it, with a small allowance for bursts. Extra orders are rejected at once with a "throttled" code. They are never queued. This limits how much any one member can affect others, by design.
3. **By member type: limits set by role.** Market makers (firms that must keep quoting prices) get higher limits than brokers that only pass on orders. Every member of one type gets the **same** settings. Fair here means the same rules for the same type, published in the rulebook.
4. **Fair queuing into the engine.** Accepted orders go into one queue per member. The queues take turns (deficit round robin). So a member sending a burst within its limit waits behind **its own** orders only.
5. **Size each part from the engine, not the slots.**
   - Say the engine can take 60,000 orders a second at the opening. Run it at an 80% target = 48,000 (illustrative).
   - Reserve 10% for the cancel lane: 4,800.
   - Split the other 43,200 by weight for each member type, then equally within a type.
   - Lend unused capacity to others, so nothing sits idle. But no member may pass, say, 2x its share. Then lending cannot create the flood again.

```mermaid
flowchart LR
    M1["Member sessions"] --> T["Per-session throttle<br/>token bucket, reject excess"]
    T --> CL["Cancel lane<br/>reserved, served first"]
    T --> NQ["Per-member queues<br/>new orders"]
    NQ --> DRR["Deficit round robin<br/>class weights"]
    CL --> ME["Matching engine"]
    DRR --> ME
```

**Proof for the regulator:**

- The limits for each member type, published to members, with versions and change control.
- A daily report for each member: orders sent, throttled and accepted, and confirmation p50, p99 and p99.9.
- A regular "noisy member" test in the test environment. Replay a recorded opening at 2x volume while one test member floods at 10x its limit. To pass, every other member's confirmation p99 stays within, for example, 1 ms of normal (illustrative).
- Throttle counts that members can see, so each can check how it was treated.

**Who decides.** The exchange's market operations team and risk committee set the limits. Compliance handles talks with the regulator. Changes follow the notice period for members. Success means the noisy-member test passes at every release, and members' delays at the opening do not move together.

**3. Key trade-offs**

| Axis | Gain | Cost |
|---|---|---|
| Per member | Strong separation | 400 separate parts; capacity is idle unless lent |
| Per class | Simple, equal treatment | Two members of one type can still get in each other's way |
| Per message type | Risk-reducing actions are protected | Lane size must be reviewed |

**Where this stops working:** the matching engine may use one thread for each instrument (a share or other product). Then one member sending only on a busy instrument still slows that order book for others. You need limits per instrument as well as per member.

**Edge cases and exceptions:**

- **Many sessions, one member.** Twenty sessions multiply a per-session limit. Also set a limit per member ID, across all sessions.
- **The cancel lane used as a back door.** A lane served first invites loops of cancel and replace. Count a change to an order as a new order. Limit each member's share of the lane.
- **Stronger action with side effects.** Say repeated breaking of the limit ends in disconnection. "Cancel on disconnect" can then remove all of a member's waiting prices in a fast market. Publish the steps (reject, warn, disconnect) and what each does to orders.

#### Follow-up question and quick answer

> **Follow-up:** The flooding member says rejecting its orders is unfair to it. How do you reply?
>
> **Quick answer:** The limit is the same published limit for every member of its type, applied the same way. The member can see its own counts. Unlimited access for one member is what treated the other 399 unfairly.

> 🔗 **Go deeper:** [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [Q69. Twelve business lines share one scheme rate cap](#perf-m02/h-q69-twelve-business-lines-share-one-scheme-rate-cap)

### Q75. Seventy services and four resilience libraries disagree

> **Scenario.** An online shop's 70 services use four different resilience libraries. Each team chose its own timeout and retry values. The shop reviewed last year's severity-1 (most serious) incidents. In 60% of them, the caller's timeout was shorter than the called service's own timeout or retry chain. So work went on after the caller gave up. How do you set one company standard for timeout budgets? What belongs in the service mesh and what in the libraries? How do you check it automatically in the build pipeline and in chaos tests (planned failures)?

> **The idea:** A caller should not give up before the service it calls has finished trying. That only works with one rule for the whole chain.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** seventy services each chose their own time limits. So callers often gave up while the work they started kept running. Most of last year's worst failures came from this mismatch. No team could see it from its own settings.

**The everyday analogy:** a builder promises to hand over a house on Friday. The plumber promised Thursday. But the plumber's supplier sends parts "within seven working days" and may try twice. Each promise sounds fine. Together they cannot be kept.

Where the analogy is not true: a building contract can be agreed again. But a missed request deadline usually means the customer has gone, or has tried again and doubled the work.

#### Architectural answer

**1. Root cause / core challenge**

Timeouts belong to the **whole chain of calls**, but each team set them for one link only. The review found they are the wrong way round (an inversion). Caller A gives up after 2 s.

But the service it calls, B, may correctly run for 1 + 3 attempts × 10 s. The work continues and uses capacity. Then A's own retry sends more.

Hidden layers make it worse:

- Istio (the service mesh, which handles calls between services) retries HTTP requests **twice by default**. Its HTTP timeout is off by default.
- A library with three retries behind a mesh with two retries means 4 × 3 = 12 attempts per call. Two such steps deep is 144.

So nobody can find the real worst case in any one config file.

**The rule you want** is easy to say. For every link from A to B: B's worst case, with all its retries and further calls, must finish before A's timeout. Leave some margin.

**How to prove the 60% finding happens again:** in traces, count spans (timed steps) in a called service that end after the parent span ended. This is "orphan work" (work nobody waits for). Count it for each link.

**2. Production architectural fix**

1. **The standard: deadlines, not guesses.**
   - Every request carries the time left, set at the edge (see [Q71](#perf-m02/h-q71-downstream-work-outlives-a-2-second-payment-deadline)). A step never waits longer than the time it received.
   - Retries happen at **one** layer only, and only if the time left allows another attempt.
   - Three named profiles replace free values: `interactive-read`, `interactive-write` (no automatic retry unless safe to repeat) and `batch`.
2. **Mesh or library: split by what each can know.**
   - **The mesh handles the network:** mTLS (both sides prove identity), connect timeout, removing bad servers (outlier detection), and retries only on `connect-failure` and `refused-stream`. Those requests never reached the application. Set the default HTTP retry policy to match.
   - **The library handles meaning:** a deadline per call, retries that know if repeating is safe, and a circuit breaker with a business backup. Only the code knows whether a POST is safe to repeat.
3. **One library, four adapters.** The platform team provides one resilience package built on the .NET resilience stack, with the profiles inside. Teams on other libraries get a small adapter that reads the same profile settings, and a date to move.
4. **Write down the call graph.** Each service's repository has a file listing its dependencies: what it calls, the profile and the timeout. CI (the build pipeline) joins all these files with the mesh settings. It works out each link's worst case. It fails the build on an inversion or on two layers of retries.
5. **Check in production with traces.** A daily query flags orphan work for each link:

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

6. **Chaos tests (deliberately breaking things) aimed at the rule.**
   - Add delay with Istio fault injection, or Chaos Studio where its AKS faults fit your cluster (check which are GA).
   - Do one dependency at a time, at 1.5x its p99 and at 10x.
   - To pass: no orphan spans, and the caller's error appears within its budget.

**Rollout and who decides.** The architecture board owns the standard. The platform team owns the library and the CI check.

- Phase 1: the 15 services on the checkout path, with the CI check only warning.
- Phase 2: enforce it for those, warn for the others.
- Phase 3: all 70.

Success means no inversions in CI and a lower share of orphan work on each link. It also means fewer severity-1 (most serious) incidents involving timeouts than last year's 60%.

**3. Key trade-offs**

- **Retries in the library** need code changes. But only the code knows if a call is safe to repeat.
- **Turning off mesh retries** loses free protection against some short faults. Keeping retries for connection failures keeps most of it.
- **The dependency files** can fall behind the code. The trace check catches what CI misses.
- **One library** gives less choice. Adapters give time to teams on other tools.

**Where this stops working:** asynchronous steps (queues, events) have no caller waiting. So a timeout budget does not apply. They need message deadlines and expiry instead.

**Edge cases and exceptions:**

- **Streams have no single response time.** Server-sent events, gRPC streams and WebSockets stay open on purpose. So CI flags each one as an inversion. Give them a profile with idle timeouts and heartbeats (regular "still alive" messages).
- **Calls in parallel or in order.** For calls one after another, add their worst cases. For parallel calls, take the largest. Record which it is in the file, or the budget is wrong.
- **Sampling hides orphans.** Traces often keep only a sample. With four libraries sampling separately, some child spans are lost and orphan counts look low. Make "follow the parent's sampling choice" part of the standard.

#### Follow-up question and quick answer

> **Follow-up:** Why not put all timeouts and retries in the mesh, so teams need no library at all?
>
> **Quick answer:** The mesh cannot see deadlines inside the work of a request. It cannot tell a POST that is safe to repeat from a payment. It cannot run a business backup. It is the right place for network faults, and the wrong place for meaning.

> 🔗 **Go deeper:** [Where each strategy lives: client, server, gateway or mesh](#dp-resilience/h-where-each-strategy-lives-client-server-gateway-or-mesh) · [Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit) · [Q239. Retry amplification across five layers](#sa-m05/h-q239-retry-amplification-across-five-layers)

### Q76. Hidden SDK retries turn throttling into 28-second checkouts

> **Scenario.** During a flash sale, a checkout service uses up all the request units on its Cosmos DB cart container. The Cosmos DB .NET SDK retries rate-limited requests up to nine times by default. The team's own three-attempt retry wraps every SDK call. So throttling looks like slowness, not errors: checkout p99 rises to 28 s and three times as many people give up. How do you make throttling fail fast and be visible? When is it right to retry a 429 at all?

> **The idea:** Retries inside retries multiply. Only one layer should retry, and throttling should be seen quickly, not hidden as slowness.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the cart database reached its capacity limit. The software quietly retried instead of saying "busy". Shoppers watched a loading spinner for up to 28 seconds. Three times as many gave up, and no error alarm sounded.

**The everyday analogy:** think of office lifts at 9 a.m. Your colleague's rule is "if a lift is full, wait for nine more, and do all of that three times". You arrive twenty minutes late, and nobody learns the lifts were the problem. Better: try one full lift, then take the stairs, and send a note to the building team.

Where the analogy is not true: Cosmos DB capacity is split by partition (part of the data). So one busy floor (a hot partition) can be stuck while other lifts run empty.

#### Architectural answer

**1. Root cause / core challenge**

The default in the scenario is correct. `MaxRetryAttemptsOnRateLimitedRequests` is **9** by default. So a throttled (refused for going too fast) request is sent up to 10 times.

`MaxRetryWaitTimeOnRateLimitedRequests` is **30 s** of total waiting by default. With the team's own three attempts around it, one call may wait up to about 90 s before an error appears.

The effect is worse than slowness:

- **Throttling cannot be seen.** The SDK absorbs the 429s. So the application logs only long durations. No error alert fires.
- **Retries keep the container full.** Each retry uses more RU/s (request units per second, the database's measure of capacity). So the queue never empties during the sale.
- **Held resources spread the damage.**
  - By Little's law, checkout requests that used to take 100 ms now hold threads and connections for 28 s.
  - That is 280 times more requests in progress at the same arrival rate.
  - Everything else in the service slows down.

**How to prove it:** Cosmos DB metrics show Total Requests split by status code, with many 429s. Normalized RU Consumption is at 100%, maybe on one partition key range only. SDK diagnostics on slow calls show the retry count and the time spent waiting.

**2. Production architectural fix**

1. **Now: one owner of retries, short waits.** For the client that serves shoppers, set `MaxRetryAttemptsOnRateLimitedRequests` to 1 or 2. Set `MaxRetryWaitTimeOnRateLimitedRequests` to about 1 s (illustrative). Remove 429 from the outer policy, so the outer layer never retries a throttled call.
2. **Separate clients for each type of work.** Use one shared `CosmosClient` per type. These are interactive (short retries) and batch (keep the generous defaults, because a background job can wait).
3. **Fail fast, openly and kindly.**
   - Turn a 429 into a clear "busy" error type. Count it and alert on it.
   - Give the shopper something useful. Keep the cart change locally and retry in the background. Or show "busy, try again" within a second, not a 28 s spinner.
4. **Fix capacity.** Check whether all partitions are throttled or only one hot one:
   - All: use autoscale with a higher maximum before the sale, or add capacity before the launch.
   - One hot partition: the key design is the problem, and more RU/s barely helps.
5. **Protect checkout from its neighbours.** Priority-based execution is GA (since November 2025). When use goes above the provisioned RU/s, Low priority requests are throttled first. Mark cart and checkout work High and everything else on the container Low. It tries its best but reserves nothing. So it adds to capacity and does not replace it.

```csharp
// shape only - check the current docs
var interactive = new CosmosClient(endpoint, credential,
    new CosmosClientOptions {
        MaxRetryAttemptsOnRateLimitedRequests = 2,
        MaxRetryWaitTimeOnRateLimitedRequests =
            TimeSpan.FromSeconds(1),
        PriorityLevel = PriorityLevel.High });
```

**When is it right to retry a 429?** Only when all four are true:

- The service says to wait only a short time, and the wait fits inside the request's time left.
- The action is idempotent (safe to repeat), or uses an idempotency key.
- The throttling is a short burst, not lasting. A steady, high rate of 429s is a capacity problem, and retries make it worse.
- Only one layer is retrying.

Batch and background work meets these easily. A checkout with a waiting shopper rarely does, beyond one quick retry.

**Measures that prove it got better:**

- checkout p99 during the next sale
- 429 count shown on the dashboard
- SDK retries per request near zero for interactive calls
- abandonment rate (shoppers who give up)

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Short SDK retries | Failure is fast and visible | Callers see more errors |
| More RU/s or a higher autoscale limit | Fewer 429s | Money spent during the sale |
| Priority-based execution | Checkout is served first | Not guaranteed; lower priorities wait |

**Where this stops working:** if one busy logical partition is the limit, no retry setting or extra RU/s fixes it. You must change the partition key, or spread the writes of the busy item.

**Edge cases and exceptions:**

- **A background retry that arrives late.** A cart change retried later can overwrite a newer one. Send writes with the item's ETag (its version tag), so an old retry fails instead of winning.
- **A timeout is not a 429.** A 429 means the write did not run. A timeout means it may have run. An outer policy that retries timeouts can add a line twice. So use idempotent upserts (insert or update) keyed by line ID.
- **Raising RU/s is not always instant.** A large increase may need new physical partitions, created in the background over time (check the current docs). Raise the limit days before the sale.

#### Follow-up question and quick answer

> **Follow-up:** The team asks to set the SDK's retries to zero, so their own policy decides everything. Is that a good idea?
>
> **Quick answer:** It works if their policy obeys the retry-after hint and the deadline, and retries a 429 only once. Most home-made policies do not. So prefer one short SDK retry, and no outer retry on 429.

> 🔗 **Go deeper:** [Q665. Priority-based execution for batch and balance reads](#sa-m14/h-q665-priority-based-execution-for-batch-and-balance-reads) · [Q666. Low default priority throttles checkout first](#sa-m14/h-q666-low-default-priority-throttles-checkout-first) · [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm)

### Q77. Twelve gateway units disagree about a sick mainframe

> **Scenario.** A bank offers mainframe account services through API Management, with 12 gateway units in three regions and a circuit breaker on each mainframe backend. Each gateway instance opens its breaker based only on what it sees itself. So when a CICS region slows down, some units keep sending traffic. The extra load uses MIPS (mainframe processing power) that the bank pays for by the hour. Where should breaker state live for a shared old system? Is a shared breaker worth its extra delay and complexity?

> **The idea:** Each gateway copy only sees its own failures. Protect a shared old system at one point that sees all the traffic.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the mainframe became sick. Its twelve gateways each decided alone whether to stop sending traffic. So some kept sending a lot. The bank pays for mainframe processing by how much it uses. So the confusion cost real money and slowed recovery.

**The everyday analogy:** twelve lifeguards watch one beach with one dangerous current. Each closes only their own part when they see swimmers in trouble. So quiet parts stay open. A rescue tower that watches the whole current should raise one red flag that they all obey.

Where the analogy is not true: everyone sees a flag at once. But gateways read a cache that is a few seconds old. For those seconds, each one acts on its own view.

#### Architectural answer

**1. Root cause / core challenge**

This behaviour is documented. Microsoft Learn says circuit breaker rules for API Management backends are approximate. Gateway instances do not share state. Each applies the rules from what it sees itself. A backend can also have only one breaker rule.

So take 12 units and a rule based on a count, for example 10 failures in 1 minute per instance (illustrative):

- The whole set may need up to 120 failures before every unit stops.
- A unit with little traffic may never reach 10, so it keeps sending.
- A failing CICS region (part of the mainframe that runs transactions) often answers **slowly**, not with errors. A rule based on status codes does not see slowness until timeouts turn into errors. (Check how your rule counts backend timeouts.)

Every request that a sick region accepts uses CPU, and every retry uses more. Mainframe pricing makes the timing important:

- Under traditional sub-capacity pricing, software charges follow the highest rolling four-hour average of MSUs (units of mainframe capacity).
- Under consumption-based Tailored Fit Pricing, they follow total use.

Either way, load during a slowdown is expensive.

The deeper problem: **the gateways are the wrong place to decide alone**. Each sees one-twelfth of the traffic. Only the mainframe sees all of it.

**How to prove it:** line up the time each gateway unit's breaker opens with CICS response time and MSU use, minute by minute. You will see units opening minutes apart while MSU stays high.

**2. Production architectural fix**

Add three layers of protection, from the most reliable to the most local:

1. **Control entry at the mainframe itself.** Put the real limit where all traffic meets. Use CICS transaction class limits (`MAXACTIVE`) and workload-manager goals, or a limit on calls at once in the mainframe integration layer. This is the one place that sees the whole load. It protects MIPS (mainframe computing power) whatever the gateways do.
2. **One shared health signal, not on the request path.** A small controller reads CICS health every few seconds (response time, task count, MSU rate). It publishes a state, `healthy`, `degraded` or `open`, plus a request budget for the whole set.
   - Gateways read the state from an external Redis-compatible cache with `cache-lookup-value`, and keep it locally for a few seconds.
   - In `degraded`, each unit applies `limit-concurrency`, or a rate limit of budget ÷ 12.
   - In `open`, it answers at once with 503 and a backup (the last saved balance with an "as of" time, where the product allows).
   - A request only reads a local cache. It does not make a network call each time.
3. **Keep the breaker on each instance as a fast backup.** Set it to open on a **share** of failures that low-traffic units can also reach.
4. **The gateway never retries into the mainframe**, and clients do not retry on 503. Retries waste MIPS fastest of all.

```mermaid
flowchart LR
    CICS["CICS regions"] --> HC["Health controller<br/>reads CICS and MSU every 5 s"]
    HC --> RC["Shared state in Redis<br/>healthy, degraded, open"]
    RC --> GW["API Management<br/>12 gateway units, cached read"]
    GW --> ADM["Integration layer<br/>concurrency limit"]
    ADM --> CICS
```

**Is coordination worth it?** Compare per year (illustrative method):

- Benefit side: MSU used during slowdowns by traffic the gateways should have stopped, times the cost per MSU-hour, plus minutes of incidents.
- Cost side: the controller and the cache.

A shared **signal** adds a few seconds of reaction time, but no delay per request. So it usually pays off. A shared **breaker checked on every request** (reading a shared store on each call) adds tens of milliseconds to cross regions. It also adds a new single point of failure. It rarely pays off.

**Standard and who decides.** Write a standard for shared old systems. Each must have:

- one entry controller at the system itself
- a published capacity budget for each consumer
- a health state that every gateway reads

The mainframe capacity owner and the API platform owner own it together. Costs are charged back in MSU to each channel that uses it. Success is measured by MSU during slowdowns, time from a slowdown until all gateways reduce service (brownout), and failed customer calls.

**3. Key trade-offs**

- **Control at the mainframe** is the most reliable, but needs changes and skills on the mainframe side.
- **Shared health state** adds a component to run. If the state is old, it must fail safe (treat it as `degraded`).
- **Backup balances** keep the app useful, but must show how old they are.

**Where this stops working:** the gateways may also serve other backends that fail in other ways. Then one state for everything is too rough. Publish a state for each backend and each CICS region.

**Edge cases and exceptions:**

- **A rush on recovery.** Switching from `open` to `healthy` sends the traffic of all twelve units back at once, and the region fails again. Raise the budget in steps (for example 10%, 25%, 50%, 100%, illustrative).
- **Night batch looks like sickness.** Overnight batch work raises response times in a normal way. A fixed limit would then slow online customers. Use whether workload-manager goals are met, or different limits for different times.
- **The controller cannot see.** Its data may come through the sick system, so the signal stops when you need it. Treat missing data as `degraded`, and give operations a manual switch.

#### Follow-up question and quick answer

> **Follow-up:** Why not send all traffic through one region's gateway, so there is only one breaker?
>
> **Quick answer:** You would swap a coordination problem for one point of failure in one region, and add delay for the other two regions. Share the signal, not the traffic.

> 🔗 **Go deeper:** [Q316. Slow region never trips the pool's breaker](#sa-m07/h-q316-slow-region-never-trips-the-pool-s-breaker) · [Pattern: Circuit breaker](#dp-resilience/h-pattern-circuit-breaker) · [Q101. A shared token service takes down 300 applications](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications)

### Q78. Adaptive concurrency limits for 300 services

> **Scenario.** A social platform's 300 services protect themselves with fixed rate limits and timeouts set by hand. After each change in traffic, a third of them either refuse good traffic or let too much through. The platform team suggests adaptive concurrency limits in the service mesh as the default. These change each limit based on measured delay. How do you judge the idea, roll it out without breaking everything, and measure whether it beats fixed limits on slowest requests and useful work done?

> **The idea:** A concurrency limit caps how many requests are in progress. It can adjust itself from measured delay, but test it before you trust it.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** three hundred services have limits set by hand. These go out of date whenever traffic changes. So a third of them either refuse good customers or let too many in. The idea: each service sets its own limit from how fast it answers.

**The everyday analogy:** think of a worker at a theme-park ride. They let more people into the line when riders move at the normal speed, and fewer when it slows. They do not need to know how many came that day.

Where the analogy is not true: the worker can see a bus full of visitors arriving. The limiter sees only time. So a change to more costly requests looks just like overload.

#### Architectural answer

**1. Root cause / core challenge**

Fixed limits record last quarter's capacity. A limit in requests per second is wrong as soon as the mix of requests, their size or the number of instances changes. Concurrency (requests in progress) is a better measure.

By Little's law, the right limit is throughput at the knee (where latency starts to rise sharply) times latency at that point. It moves whenever the service changes.

Adaptive concurrency measures this instead of guessing. Envoy (the proxy used in service meshes) has an adaptive concurrency filter, with a gradient controller. It works like this:

- From time to time it measures a normal latency, called minRTT. It holds the limit at a small minimum (3 by default) for a short time. The timing is random, so hosts do not all measure at once.
- In each time window, it takes a latency percentile (sampleRTT). It calculates a gradient (a ratio): (minRTT + buffer) ÷ sampleRTT.
- New limit = gradient × old limit + headroom (a small extra).
- Latency above normal makes the limit smaller. Latency near normal makes it bigger.

**The risks a senior interviewer looks for:**

- **Latency is an unclear signal.** A service with cheap and costly endpoints sees latency rise when the mix changes, not only under overload. Then it blocks healthy traffic.
- **Measuring lowers throughput.** While held at the minimum, extra requests are refused. Envoy's docs suggest retrying those 503s. But retries add load.
- **It works against the autoscaler.** The limiter keeps CPU moderate. So an autoscaler based on CPU (HPA) never adds pods, and the service stays at its limit.
- **Platform support.** On the AKS Istio add-on, `EnvoyFilter` is allowed, but problems from it are outside the add-on's support. The add-on may also limit filter types (check the current support policy). Istio has no official API for this filter.

**Worked example** (all numbers illustrative): a service has minRTT 20 ms, a 2 ms buffer, an old limit of 100 and headroom of 7.

- A busy window measures 44 ms: gradient = 22 ÷ 44 = 0.5. New limit = 0.5 × 100 + 7 = 57.
- A calm window measures 21 ms: gradient is about 1.05. Limit is about 112.

Across all services, a third of 300 is about 100 services that need a manual change at each traffic shift. The limiter makes the change window by window.

**2. Production architectural fix**

1. **Test first, and measure goodput.** Goodput means successful answers within the latency target per second, not raw volume.
   - Pick 10 services with different shapes: simple cheap requests, two very different kinds of endpoint, services that call many others, and batch-heavy ones.
   - With Azure Load Testing, raise each from 0.5x to 2x capacity, and replay a traffic shift.
   - Run fixed and adaptive limits side by side.
   - The winner keeps goodput steady past full load instead of collapsing, with lower p99 for accepted requests.
2. **Decide where to apply the limit.** If the mesh way is not supported on your platform, use an adaptive limiter inside the shared service library. It is the same method, it is supported, and it can see which endpoints are costly.
3. **Shadow mode on all services.** Calculate the adaptive limit and log "would refuse" without refusing, for two to four weeks. Flag services where these pass, say, 0.1% at normal load (illustrative). Those have mixed endpoints and need a limit for each route.
4. **Release in stages (canary), never tier-0 (the most critical) first.** Apply it to low-importance services first, then the middle levels, and the money path last. Each stage must pass automatic checks: goodput, error rate and p99 against the week before. It rolls back automatically if things get worse.
5. **Safety limits on the method.**
   - A lowest value (for example never below 50% of the old fixed limit) and a highest value.
   - Limits for each route, for mixed services.
   - Refusals sent as 503 with a "do not retry" hint, and mesh retries for them limited by a budget.
6. **Fix the clash with autoscaling.** Scale on requests in progress or refusal rate, not CPU alone. Then a service at its limit gets bigger.
7. **An off switch for each service**, in config, that goes back to the fixed limit in seconds.

**Measure it across all services.** For each traffic shift:

- goodput at peak
- p99 and p99.9 of accepted requests
- false refusals (refusals while CPU is below 60%, illustrative)
- minutes to adjust
- number of manual limit changes per quarter

The idea wins if goodput at 1.5x load improves, and manual changes fall towards zero, without raising p99 at normal load.

**Who decides.** The architecture board approves it as the default after the test and shadow stages. Teams may opt out with a written reason.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Mesh filter | No code change for teams | Limited support; unclear signal for mixed endpoints |
| Library limiter | Supported and knows the route | 300 services must adopt the library |
| Static limits | Easy to predict | Wrong after every traffic change |

**Where this stops working:** latency may rise for reasons other than load (a slow service you call, an empty cache). Then a limiter based on latency cuts traffic to a service that has spare capacity. In that case, limit by the budget of the called service, or by time spent in the queue.

**Edge cases and exceptions:**

- **Too few requests to measure.** With only a few requests per window, sampleRTT jumps around, so the limit does too. Keep low-traffic services fixed, or make their windows longer.
- **Long-lived streams count as requests in progress.** Open streams make a service look always full. Leave streaming routes out, and limit them by number of connections.
- **Measuring while cold.** A new pod that is not warmed up measures a high minRTT. Then it accepts too much once warm. Mark it ready only after warm-up.

#### Follow-up question and quick answer

> **Follow-up:** How does adaptive concurrency work together with the breaker defaults in [Q73](#perf-m02/h-q73-default-breaker-settings-trip-on-deliberate-shedding)?
>
> **Quick answer:** Badly if nobody changes anything. The limiter's refusals look like failures to the callers' breakers. The breakers open and send everything to the backup. Callers must treat limiter refusals as shedding, not sickness.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Q75. Seventy services and four resilience libraries disagree](#perf-m02/h-q75-seventy-services-and-four-resilience-libraries-disagree) · [Bulkheads](#sd-resilience/h-bulkheads)

### Q79. Mobile send timeouts below server p99 double write load

> **Scenario.** A messaging app's phone clients give up on sending a message after 5 s and retry at once. At evening peaks, the server's p99 for sending is 6 s. So about 30% of sends are retried while the first try is still running. Writes to the message store double at the worst time, and users see the same message twice. How do you match client timeouts to server speed? How do you make sends safe to repeat at low cost? How do you shorten the server path so retries stop adding to the overload?

> **The idea:** If the client gives up too soon and retries, the server does the work twice. Match the time limits and make sending safe to repeat.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** your phone gives up on a message after 5 seconds and quietly sends it again. But the first copy was only slow, not lost. On busy evenings, almost a third of messages are sent twice. The message store does double work at its weakest moment. People see their own words twice in the chat. It looks careless, and you pay twice for the same capacity.

**The everyday analogy:** think of a busy restaurant kitchen where each plate takes 6 minutes. But diners were told to complain after 5. Each impatient diner orders again. The waiter writes a new ticket, and the kitchen cooks two of the same curry. That slows every other table. Instead, give each order a ticket number that the diner keeps. Then the chef just says "already coming" to the repeat.

Where the analogy is not true: a diner can look at the kitchen and see the dish coming. A phone cannot see the server. Only the shared ID and a server deadline tell it what happened.

#### Architectural answer

**1. Root cause / core challenge**

The phone's timeout is **inside** the normal range of server times. If 30% of sends take more than 5 s, the timeout fires at about the server's p70, not at its slow tail. Three things follow:

- **The retry does not replace the first try. It is extra work.** The first try is still running and usually succeeds. So each timed-out send makes two writes, two fan-outs and two push alerts. With 30% retried, writes rise to at least 1.3 per message. A retry that also times out retries again.
- **The loop feeds itself.** By Little's law, requests in progress = arrival rate × time in the system. When send time goes from 1 s to 5 s at the same arrival rate, work in progress is five times more. Retries add more arrivals. That raises load, which raises latency, which causes more timeouts. This is a retry storm, and it is worst exactly when the store is weakest.
- **Duplicates appear because the server creates the message ID.** So it cannot tell a retry from a new message.

**How to prove it:**

- Chart how server times are spread for the send endpoint at peak, with a line at 5 s. The share above the line should match the phones' timeout rate.
- Count server requests that finish after the phone has gone. Estimate duplicates by grouping writes with the same sender, chat and message text hash (fingerprint) within 10 s.

**2. Production architectural fix**

1. **Stop the instant retry (takes hours).** Send a settings change to the app: retry with growing waits and full jitter (random delay). For example, 1 s, 2 s, 4 s (illustrative). At most two retries, with a retry budget. The screen shows a "sending" clock, so users do not tap send again.
2. **Make sending idempotent (safe to repeat) for the cost of one write.**
   - The phone creates the message ID when the user taps send. It is an ID ordered by time (UUIDv7 or ULID).
   - The phone keeps the message in a local outbox until the server confirms it. Every retry uses the same ID.
   - The server makes it the primary key inside the chat.
   - In Azure Cosmos DB, use `id = clientMessageId` with partition key `conversationId`. Creating it twice returns **409 Conflict**. The server turns that into success, with the original server sequence number. No read before write, no separate table of seen IDs, and no expiry time to tune.
   - In SQL, a unique index on (conversation, client message ID) with insert-if-absent does the same.
   - Fan-out, push and the receiving devices also remove duplicates by that ID. So a duplicate that gets through shows only once.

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

3. **Make timeouts agree, as a rule.**
   - The server sets a deadline shorter than the phone's. If it cannot save within, say, 2 s (illustrative), it fails fast with 503 and `Retry-After`.
   - The phone sends its time left in a header. The server skips work whose time is up.
   - The phone's timeout must be longer than the server deadline plus network time. Then no phone gives up on work the server will still finish.
4. **Make the server path shorter.**
   - A confirmation should mean "safely saved", not "delivered".
   - Trace the 6-second p99. The usual causes are waiting on fan-out to group members, a call to the push provider, and a very busy chat partition.
   - Make send just one write plus the confirmation. Run fan-out, push and indexing from the change feed (the stream of database changes).
   - A p99 under 500 ms at peak (illustrative) puts the 5-second timeout ten times above the slow tail. Then retries happen only for real network failures.
5. **Refuse before doing work.** When store throttling or queue depth passes a limit, refuse early with 429 and `Retry-After`. A fast refusal is cheaper than a slow success that gets retried.
6. **Guardrails.** Set SLOs on writes per unique message (target 1.0) and on the rate of 409s. A release check fails if the phone timeout is less than three times the server p99.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Phone creates the ID, used as primary key | Removing duplicates is free; works after reconnecting | Phones must store an outbox; old app versions need a server backup method |
| Confirm once safely saved | Send p99 falls by seconds | "Sent" no longer means "delivered"; you need delivered and read ticks |
| Server deadline plus fast 503 | Limited work per request | Users see "retrying" more often at peak |

**Where this stops working:** idempotency removes duplicates but not load. The store may be full with first tries alone. Each 409 still costs one write. Then only faster processing, more partitions or shedding will lower latency.

**Edge cases and exceptions:**

- **The phone forgets the ID it made.** A reinstall or cleared storage deletes the outbox before confirmation. The user sends again with a new ID, and the server correctly treats it as a new message. Keep the sender, chat and text hash check as a backup for a short time window. Flag a likely duplicate instead of dropping it silently.
- **Same ID, different text.** A bug in the app, or an edit before confirmation, sends the same ID with new text. If every 409 counts as success, the old text is returned as if it were new. Compare a text hash on conflict. Return a different error, so the app can fix it.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the phone timeout to 30 s?
>
> **Quick answer:** It hides the queue instead of clearing it. Connections stay open, users watch a spinner, and mobile networks drop long requests anyway. So you still need safe retries. Fix the slow server tail and the ID first. Then a moderate timeout is safe.

> 🔗 **Go deeper:** [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm) · [Q75. Seventy services and four resilience libraries disagree](#perf-m02/h-q75-seventy-services-and-four-resilience-libraries-disagree)

> **Mini-challenge:** A social app's comment button works like this. The phone times out after 3 s and retries twice. The API gateway retries 429s and 5xx twice. The comment service's database SDK retries throttled calls three times. The gateway's breaker opens at a 10% failure share and counts 429s. During a cup final, the comment store refuses 15% of writes with 429s, and its p99 reaches 4 s. Predict the worst case, then fix it.

<details><summary>Answer</summary>

**The worst case.** Retries multiply across layers: 3 phone tries × 3 gateway tries × 4 SDK tries = up to 36 store calls for one tap. All of them hit a store that is refusing because it is already overloaded ([Q76](#perf-m02/h-q76-hidden-sdk-retries-turn-throttling-into-28-second-checkouts)).

**Duplicates.** The 3 s phone timeout is inside a 4 s p99. So the first try often succeeds after the phone has given up. If the server creates the ID, that becomes a duplicate comment ([Q79](#perf-m02/h-q79-mobile-send-timeouts-below-server-p99-double-write-load)).

**The breaker.** 15% refused is above the 10% limit. So the breaker opens and fails every comment during each break. A healthy service protecting itself is treated as a dead one ([Q73](#perf-m02/h-q73-default-breaker-settings-trip-on-deliberate-shedding)).

**The fix:**

- One owner of retries: the phone. It creates the comment ID, waits longer each time with jitter, and has a timeout above the server p99.
- The gateway does not retry.
- The SDK gets one short retry.
- The breaker counts only 5xx, timeouts and connection failures.

</details>

## Multi-tier caching and invalidation (Q80–Q88)

### Q80. Four stacked TTLs delay price changes 41 minutes

> **Scenario.** A global electronics shop caches its catalogue in four layers. They are Front Door for 20 minutes and an API Management response cache for 10. Then Azure Managed Redis for 10 and a cache inside the app for 1. A price cut can take up to 41 minutes to reach every shopper. 0.6% of orders now fail at payment because the basket price differs from the price shown. Explain how the TTLs (cache lifetimes) add up. Which layers should hold prices at all, and how do you clear the others?

> **The idea:** Stacked caches can add their lifetimes together. Data that must be fresh needs fewer layers or a way to remove old copies.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** when a price drops, some shoppers still see the old price for up to 41 minutes. That is because four layers of cache each keep their own copy. The page shows one price, and the basket charges another. 0.6% of orders fail at payment. That means lost sales and annoyed customers, just when a sale should attract them.

**The everyday analogy:** think of a railway timetable change. Head office updates the master copy. A regional clerk copies it every 10 minutes. The station master copies the regional sheet every minute. A platform helper copies it every 10, and the board at the gate is updated every 20. Each one writes the time they copied it, not the time head office changed it. So a passenger can read a timetable that is 41 minutes old.

Where the analogy is not true: a clerk could phone ahead when the timetable changes. A cache layer hears nothing unless you build the message that tells it.

#### Architectural answer

**1. Root cause / core challenge**

A TTL (time to live) is how long a cache keeps a copy. Each layer starts a **new** clock when it copies from the layer below. It does not know how old the data already is. Follow the worst case from the database outwards:

```text
t0     price changes in the database
t0+10  Redis copy (filled just before t0) expires
t0+11  in-process copy (filled from Redis) expires
t0+21  APIM response copy (filled from service) expires
t0+41  Front Door copy (filled from APIM) expires
```

So the worst case is the **sum**: 10 + 1 + 10 + 20 = 41 minutes. The layers would limit each other only if each passed on the time left, for example with an `Age` header or a smaller `max-age`. In practice every step starts the clock again:

- APIM's `cache-store` keeps each entry for the `duration` its policy sets.
- Front Door sets its lifetime from `s-maxage`, then `max-age`, then `Expires` on the response it receives.

The payment failures follow directly. The product page shows the price from one layer. The basket and payment read from another. So two prices exist at once for up to 41 minutes. The 0.6% is the share of orders placed in those windows.

**How to prove it:** change the price of a test (canary) SKU, or product code. Ask each layer directly (Front Door, APIM, the service, Redis) every 30 s, and log a price version from each. Compare basket and payment logs for the version shown and the version charged.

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

Decide for each layer by what it is good at:

1. **Front Door: keep product content, not prices.** Descriptions, specifications and images change slowly and are costly to build. Keep them at the edge with a long `s-maxage`. Remove prices from the cached product response, or give them a version in the address (step 4).
2. **API Management: remove the response cache for catalogue price calls.** It repeats what Redis does. It refreshes only on its fixed time. It has no clean way to remove one SKU when a price event arrives (check the current docs for any per-entry removal you depend on). Keep APIM for policy and rate limits.
3. **Redis: make it the one shared price cache, updated by events.**
   - The pricing service publishes `PriceChanged` with a version number that only goes up.
   - A consumer writes the new price and version to Redis within about a second.
   - A write with a lower version than the stored one is ignored. So events in the wrong order cannot bring back an old price.
4. **In the process (the app's own memory): keep it, but remove old entries.**
   - Each pod listens on a channel for removal messages, and removes the SKU on `PriceChanged`.
   - Cut the TTL to 30 s, as a safety net for missed messages.
   - The page gets prices from a small endpoint, for example `/prices?skus=…`. It reads this first-level cache (L1) and Redis.
5. **Let payment cope with the short time that remains.**
   - The price shown carries a signed token (SKU, price, version, expiry of, say, 15 minutes).
   - At payment, if the current price is lower, charge the lower one.
   - If it is higher and the token is still valid, keep the shown price, or show the new one before the pay button. Business policy decides.
   - A mismatch then follows a rule, not an error.
6. **Schedule known changes.** Publish planned price cuts early, with a start time. Every layer holds both prices and switches at that time. Nothing needs to be removed.
7. **Guardrail.** The test SKU runs every 5 minutes in every region. Alert if any layer serves an old version for more than 60 s. Track the payment mismatch rate as an SLO (target).

After the change, the oldest a price can be is the L1 safety TTL, about 30 s. It is usually under 2 s. The 0.6% should fall towards zero, because the token covers what is left.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Prices removed from edge and APIM caches | Age is limited by Redis and L1 | The price endpoint load moves to the service; size Redis and L1 for it |
| Redis updated by events | Seconds, not minutes | A pipeline to run and watch for delay |
| Signed price token | No failed payments | The business must own the rule about which price to honour |

**Where this stops working:** with dynamic pricing that changes popular SKUs every few seconds, removal messages for each SKU become most of the work. Then put the version in the cache key with a very short TTL, or stream prices to the page.

**Edge cases and exceptions:**

- **A new pod misses an event.** It may fill its cache from Redis and only then start listening. A `PriceChanged` sent in between is lost until the 30-second TTL ends. Start listening first, then fill, and keep the higher version if the two clash.
- **Prices hidden in content.** A description that says "now only 499", or a banner picture with the price drawn on it, gets Front Door's long TTL. It never goes through the price endpoint. Check content automatically for money patterns, and keep sale prices out of cached text and images.

#### Follow-up question and quick answer

> **Follow-up:** Last Black Friday the origin (the source servers) failed without edge caching. Can prices go back on Front Door?
>
> **Quick answer:** Yes, with a short `s-maxage` such as 30 s on a separate price route. Then the worst case is 30 s plus the L1 time, not 41 minutes. Origin load is then about one refill per PoP (edge location) per popular SKU every 30 s. That is small and predictable, and the price token covers the rest.

> 🔗 **Go deeper:** [Q152. Stale European prices after a successful purge](#sa-m04/h-q152-stale-european-prices-after-a-successful-purge) · [Q532. Missed pub/sub invalidation strands 150 L1 caches](#sa-m11/h-q532-missed-pub-sub-invalidation-strands-150-l1-caches) · [Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part)

### Q81. Caching 400 million timelines for 22 percent who log in

> **Scenario.** A social network prepares every user's home timeline in advance and keeps it in Redis. Its 400 million accounts would need about 38 TB of memory. But only 22% of users open the app on a given day, and most of the cache is rarely read. Do you cache only active users' timelines and build the others when read, use cheaper memory for less active users, or keep only post IDs? What slow first load and what hit ratio do you promise a returning user?

> **The idea:** A cache is memory you pay for, even if nobody reads it. Store less for each user, and only prepare in advance for active users.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the app keeps a ready-made feed in memory for every one of 400 million accounts. Fewer than a quarter open the app on any day. Most of that 38 TB is paid for and kept up to date, but never read. The company pays for memory and writes for people who are not there.

**The everyday analogy:** a newspaper seller prints a full personal edition for every flat in a block of 400 flats. They push it under each door at dawn, but only 88 homes read it. Worse, the same front-page story is printed again in every edition. A sensible seller keeps one copy of each story in a shared reading room. Each reader gets a list of headlines, and the seller prints only for homes where someone is in.

Where the analogy is not true: an unread paper costs money once and is recycled. An unread cached timeline costs memory every hour, and a write for every new post, for ever.

#### Architectural answer

**1. Root cause / core challenge**

Divide first: 38 TB over 400 million accounts is about **95 KB per timeline** (a user's feed list). A timeline should be a list of pointers. 95 KB means each entry holds the whole post: text, author details and counts.

The same popular post is copied into millions of timelines. There are two kinds of waste on top of each other:

- **Copies.** The post body is stored once for every follower, not once for every post.
- **Unused memory.** 78% of timelines are not read on a given day. Yet each is kept full and updated on every new post.

The second waste also costs writes. Every post is copied into timelines that nobody will open today. This copying is called fan-out.

**How to prove it:**

- Take a sample of 10,000 keys and measure `MEMORY USAGE` for each field.
- Work out the share of timeline reads that use keys untouched for 7, 30 and 90 days.
- Count the fan-out writes per post that go to users inactive for 30 days.

**2. Production architectural fix**

Do all three options, in this order. Each one makes the next problem smaller.

1. **Keep only post IDs in each entry.**
   - Store the newest 300 entries (to match the sizes used elsewhere in this Learning Lab).
   - Pack them as 8-byte IDs ordered by time, in one string value.
   - At read time, fetch the post content from a separate post cache. There each post exists once, and popular posts stay in memory.

```text
per timeline: 300 IDs x 8 bytes   = about 2.4 KB
daily active: 400M x 22% = 88M users
88M x 2.4 KB raw                  = about 211 GB
x2 for keys, allocator, headroom  = about 420 GB
(illustrative planning factors)
```

   That is about 40 times smaller per entry (95 KB to 2.4 KB). Once you cache only daily active users, it is about 90 times smaller in total (38 TB to about 420 GB).

2. **Split users into levels by activity.**
   - **Hot (opened in the last 7 days):** Azure Managed Redis in memory. These users get fan-out on write.
   - **Warm (8 to 30 days):** the Flash Optimized tier fits this on paper.
     - Microsoft Learn says it keeps all keys in RAM and moves rarely used values to NVMe (fast disk).
     - It suits reads that mostly hit a small part of the keys, with values that are large compared with key names.
     - Sizes run from 250 GB to 4,500 GB. The A2000 and A4500 SKUs are in preview.
     - It does not support active geo-replication (copies in other regions that accept writes), so plan regions for that.
     - Learn also says it is poor for write-heavy work. So stop fan-out to warm users. When they open the app, update the stored copy by adding only posts newer than the last one it has.
   - **Cold (over 30 days):** store no timeline. Stop fan-out to them completely.

   About 20% of Azure Managed Redis memory is kept for replication and buffers. So size using the usable amount.
3. **Build the feed when a cold user reads it.**
   - When they open the app, read who they follow.
   - Fetch each followed account's latest post IDs from its recent-post list (one grouped request across shards).
   - Merge them.

   Celebrity accounts are already merged at read time in a mixed (hybrid) fan-out. So this path already exists.
4. **Prepare early and answer fast.** Build the timeline before you send that user a "come back" push. For a cold build, merge only the first 20 posts, return them, and finish in the background.

**What you promise (illustrative numbers; prove them in a load test):**

| Returning user | Commitment |
|---|---|
| Active in last 7 days | Stored timeline found; feed p99 as today |
| 8 to 30 days | Warm level plus adding new posts; p99 plus about 30 ms |
| Over 30 days | Built from nothing; first page p99 under 300 ms |
| Session hit ratio | At least 97% of feed openings served from a stored timeline |

Measure this with a `timeline_source` tag (hot, warm, built) on every feed request. Chart p99 for each source next to the share of each.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| IDs plus post cache | About 40 times less memory per timeline | One more fetch step; the post cache becomes critical |
| Activity levels | Memory follows real use | Moving users between levels, and two cache products to run |
| Build on read | No memory or fan-out for inactive users | Slower first opening; a merge path to keep fast |

**Where this stops working:** a user may follow thousands of very active accounts. A cold merge then reads too many lists to meet the first-page target. Keep a stored timeline for people who follow many accounts, however active they are. Or merge only the most recently active accounts they follow.

**Edge cases and exceptions:**

- **A returning user and a gap.** An inactive user opens the app. You build their timeline, and only then add them back to fan-out. A post published in between is in neither. So add them back first, then build, and remove duplicates by post ID when merging.
- **A "come back" campaign wakes millions at once.** Say you push to tens of millions of inactive users at once (illustrative). This makes a rush of cold builds on the recent-post lists. Send pushes in groups sized to the measured capacity of the build path. Prepare each group's feeds first.

#### Follow-up question and quick answer

> **Follow-up:** A celebrity posts, and 30 million inactive followers would have received it by fan-out. What happens now?
>
> **Quick answer:** Nothing at write time. Inactive users have no stored timeline, and celebrity posts are pulled when reading anyway. Now the write load for each post grows only with active followers. Together with the memory saving, that is the main capacity gain.

> 🔗 **Go deeper:** [Timeline cache memory](#sd-case-news-feed/h-timeline-cache-memory) · [Q505. Choosing tiers for 400 GB cold and 25 GB hot](#sa-m11/h-q505-choosing-tiers-for-400-gb-cold-and-25-gb-hot) · [Q515. Sixty million followers in one sorted set](#sa-m11/h-q515-sixty-million-followers-in-one-sorted-set)

### Q82. Stale FX rates outlive a 30-second quote window

> **Scenario.** A cross-border payments app serves 50,000 exchange-rate quotes a second from three cache layers. Its terms promise to keep a quoted rate for 30 s. After a region failover (switch to another region), caches inside the app in the other region kept serving a rate 45 s old. Customers in two regions got quotes from different rate versions within the same minute. How do you version rates through every layer, tie each quote to the rate it used, and keep that freshness without losing the cache's throughput?

> **The idea:** A cache timer counts from when data was saved, not when it was made. Carry the age and version with the data itself.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a payments app promises to keep a quoted exchange rate for 30 seconds. A whole region failed. Afterwards, the other region kept quoting a rate that was already 45 seconds old. Two regions quoted different rates in the same minute. That costs real money: the firm must honour rates the market has already left behind.

**The everyday analogy:** think of a money changer's booth at an airport. Rates are written in chalk on a board, and a messenger brings new figures from head office. After a fire drill the messenger stops coming. But the clerk writes the same figure again every time a customer looks. So the board always looks newly written. The fix: write next to each rate the time it left head office, and close the window when that time is too old.

Where the analogy is not true: a human clerk would notice that the messenger stopped coming. Software notices only if you send a heartbeat (a regular "still alive" message) and alert when it is missing.

#### Architectural answer

**1. Root cause / core challenge**

The caches measured freshness by **time since saved**, not by **age of the rate**. That works only while updates keep arriving. Two causes fit the evidence:

- **The update stream stopped, and nobody noticed.** The surviving region's pods may have received rates from a publisher or removal channel based in the failed region. Then no new rates arrived, and old ones still looked "fresh".
- **Sliding expiry on popular keys.** Sliding expiry restarts the clock at every read. At 50,000 quotes a second, a popular currency pair never expires. A 45-second-old rate is exactly what this produces.

The difference between regions has another cause. Rate versions did not have one global order. Each region may have read the feed on its own. Or a version counter started again after failover. Then "version 17" in one region could be older than "version 1023" in the other.

Look at what the promise really says. Keeping a quote for 30 s is a promise about **the price you are bound to**. It is not a promise that every region sees the same rate at the same moment.

Rates move within a minute anyway. The fault is quoting from a rate that was already 45 s old.

**How to prove it:**

- Check the cache settings for `SlidingExpiration`.
- For each region, chart the time since each pod last received a rate message during the failover.
- Compare the version and source timestamp on quotes from both regions in the same minute.

**Worked example:** the risk period is the rate's age plus the time you keep the quote, not only the second.

```text
Oldest bookable rate  = 45 s + 30 s honour = 75 s
Stale window          = 40 s (illustrative)
Region's quote share  = 25,000/s (illustrative)
Quotes on a dead rate = 25,000 x 40 = 1,000,000
```

**2. Production architectural fix**

1. **Carry age and version inside the data.**
   - Every rate is (pair, epoch, sequence, rate, source timestamp). Epoch is a number that goes up at each failover.
   - Every layer stores the whole group.
   - When quoting, the service checks `now - sourceTimestamp` against a maximum age. An example is 5 s (illustrative; treasury sets it from how fast rates move). It refuses anything older.
   - Use only fixed (absolute) expiry, never sliding.
2. **Push updates with a heartbeat.**
   - The rate publisher sends every change, plus a heartbeat every second on each stream.
   - Pods keep a table in memory, updated from the stream.
   - If no heartbeat arrives for 3 s, the pod marks itself degraded and reads from Redis instead.
   - If Redis's copy is also too old, the pod **stops quoting** and returns "rates unavailable".
   - Refusing (failing closed) costs less than keeping an old rate for 30 s.
3. **Keep versions going up, even after failover.**
   - One leader for each currency pair publishes. It holds a lease (a time-limited lock) in a strongly consistent store.
   - A failover adds one to the epoch, so (epoch, sequence) only ever goes up.
   - Every layer ignores a version lower than the one it has.
   - Both regions read the same leader's output.
4. **Tie the quote to its rate.**
   - A quote is a token. It holds quote ID, pair, epoch and sequence, rate with spread (the firm's margin), customer, and `expiresAt` 30 s after it is made.
   - It is signed with an HMAC key (a secret signing key) loaded into memory at start-up.
   - At execution, check the signature and expiry. Then claim the quote ID once (`SET NX` with a short TTL), so it cannot run twice. Book at the promised rate.
   - Store the token with the trade for audit.
5. **Keep the speed.**
   - The main path is one memory lookup and one HMAC: microseconds per quote.
   - Over, say, 20 pods (illustrative), 50,000 quotes a second is 2,500 per pod.
   - Redis is no longer on the quote path. It is used only when degraded and at execution, which is a small part of quotes.
6. **Prove it.**
   - Record `rate_age_ms` on every quote, as a histogram for each region and pair. Alert when p99 is above the maximum age.
   - Practise a region failover with Chaos Studio in a copy of production. Check that no quote is older than the maximum age and no version goes backwards.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Refuse when rates are old | No quote is honoured on an old rate | Short "rates unavailable" during failover |
| Signed quotes with no stored state | No write per quote at 50,000 a second | You must own key changes and checking code |
| One leader per pair | Versions always go up everywhere | A lease service; failover takes seconds |

**Where this stops working:** the business may need the same rate everywhere at once, such as a daily published rate. Then do not use a stream. Publish the rate early with a start time, and every layer switches at that time.

**Edge cases and exceptions:**

- **Clock differences make old look new.** `now - sourceTimestamp` compares two clocks. A pod whose clock is 3 s slow makes every rate look 3 s younger. Watch the clock difference between publisher and pod. Mark the pod not ready if it is more than a small part of the maximum age.
- **A quiet market looks like a dead feed.** At night, a rarely traded pair may not change for minutes. A check on the source time alone would refuse every quote. Have the publisher add a "confirmed at" time to an unchanged rate on each heartbeat. Then age measures the feed, not market activity.

#### Follow-up question and quick answer

> **Follow-up:** Treasury asks for a wider spread instead of refusing quotes when rates are old. Is that acceptable?
>
> **Quick answer:** Only as a limited rule: the spread grows with the rate's age, up to a hard maximum. The age is still on the token. Without the maximum, you are quoting again from a feed that may have been dead for minutes.

> 🔗 **Go deeper:** [Q37. Detecting stale market data](#fin-interview-tier2/h-q37-market-data-went-stale-for-4-1-seconds-while-prices-kept-displaying-how-do-you-detect-and-handle-stale-market-data) · [The market data staleness guard](#fin-trading-anatomy/h-4-the-market-data-staleness-guard) · [Stale-while-revalidate with probabilistic early refresh](#sd-caching/h-stale-while-revalidate-with-probabilistic-early-refresh)

### Q83. Twenty-five brands and two CDNs purge at different speeds

> **Scenario.** A retail group runs 25 brand shops on two CDN (content delivery network) suppliers, and each brand has its own cache rules. A global purge (clear all copies) takes about 90 s on one supplier and up to 15 minutes on the other. So at every campaign launch, some shoppers see old prices for a quarter of an hour. The total edge bill is 2.3 million a year. How do you set one group standard for cache keys, tag-based purging and TTLs? Is one CDN worth losing the backup supplier?

> **The idea:** Removing old copies from a CDN takes time you don't control. Publishing new content under a new address avoids waiting for removal.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** at every campaign launch, some shoppers see old prices for up to a quarter of an hour. One of the two CDN providers takes much longer to clear its copies. A CDN (content delivery network) is servers near users that keep copies of pages. Twenty-five brands each set their own rules. So nobody can fix it in one place or see what it costs. The group pays 2.3 million a year for an edge that is wrong at its most visible moments.

**The everyday analogy:** a wedding buffet has printed menu cards on 25 tables, made by two print shops. The caterer changes a dish. One shop reprints in 90 seconds and the other in 15 minutes. So half the guests look for a paneer dish that is gone. A better hall prints no dish names on the table cards. The cards say "see the board", and one board at the door changes in seconds.

Where the analogy is not true: guests read the board once. Browsers and edge servers check the pointer (a small file that says which version is current) every 30 s. So that freshness costs one small request each time.

#### Architectural answer

**1. Root cause / core challenge**

The group depends on **purge** (asking the CDN to delete its copies) to be correct. Purge takes time everywhere, and you do not control each provider's speed. For example, Microsoft Learn says:

- a Front Door purge can take up to 10 minutes to reach all PoPs (edge locations)
- it accepts up to 100 URLs per request, by path or wildcard
- it describes no purge by tag

So the group's freshness at launch equals the **slowest** provider's purge. A quarter of an hour of wrong prices is what the design produces.

Twenty-five sets of cache rules make it worse:

- **Different cache keys** (what counts as the same page). Brands that include query strings or cookies create many versions. A path purge may miss them, or you must list each one.
- **No shared words.** Some brands purge by path, some by wildcard, and some purge everything. Purging everything sends a rush to the origin (source servers) at launch.
- **Cost per brand cannot be seen.** The 2.3 million is one number. So nobody can see which brand's rules split the cache into many copies.

**How to prove it:** at the next launch, run test requests from 20 regions for each provider. Read a version marker in the page every 10 s. Chart the time from purge to fresh, for each provider and brand. Put every brand's cache key rules into one table.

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

Publish an **Edge Standard**, owned by a central edge platform team and approved by the architecture board.

1. **Types of content, each with its own way to stay fresh:**

| Class | Example | TTL and method |
|---|---|---|
| Never changes | JS, CSS and images with a hash in the name | One year; new file name at each release; never purged |
| Catalogue | Product and category HTML | Short `s-maxage` (minutes); purge by tag where supported |
| Contains a price | Prices, promotions, stock | Never depends on purge: not cached at the edge, or a versioned URL behind a short-TTL pointer |

2. **At launch, switch a pointer. Do not purge.**
   - Before launch, publish campaign content and prices at new URLs with a version.
   - At launch, a tiny pointer file with a 30-second TTL (illustrative) switches to the new version.
   - The oldest a page can be is then the pointer TTL on **both** providers, about 30 s, whatever their purge speed.
3. **Cache key rules.** Only listed query strings are allowed. No cookies in the key. Paths are made the same case. `Vary` is limited to `Accept-Encoding`. A brand that differs needs a written exception.
4. **One purge API.** An internal service accepts a purge by tag or path and translates it for each provider. For a provider without tags, it keeps a list of which URLs belong to each tag, and sends path purges in groups. Every purge is logged with its completion time, measured by test requests.
5. **Config from one source.** Both providers' settings are generated from one format in infrastructure as code (IaC). A nightly check finds differences (drift).

**Is one CDN worth it?** Put numbers on both sides:

- **Gain:** a better price for volume, one configuration and one set of skills. Model it as a share of the 2.3 million (for example 10% to 20%, illustrative, from the tender).
- **Loss:** a failure of that one provider affects everything. Expected cost = chance per year × hours × online revenue per hour, plus the fixed cost of a slow switch.
- **Middle path:** one main provider, and a second kept ready with 5% to 10% of traffic through DNS weighting (illustrative). This proves its config and caches work. Launches no longer depend on purge, so the slow provider's purge speed stops mattering.

My advice: fix freshness with the standard first. Then decide on providers after two peak seasons of cost and failure data for each brand, not during a launch incident.

**Who decides and who pays.** The edge platform team owns the standard, the purge API and the test requests. FinOps (cloud cost team) shares the edge bill between brands by data and requests. So a brand with a poor hit ratio pays for it. Success measures:

- minutes of old prices per launch (target under 1)
- p99 time from purge to fresh, per provider
- hit ratio per brand
- edge cost per thousand orders

**Rollout:**

- Wave 1 moves pages with prices, on all 25 brands, to versioned URLs.
- Wave 2 enforces the cache key rules by generating the config.
- Wave 3 is the decision on providers.

**3. Key trade-offs**

- **Versioned prices:** launch freshness no longer depends on providers, but brand page templates must change.
- **One purge API:** the same behaviour for 25 brands, but a shared platform that must stay highly available.
- **Two providers or one:** two give safety if one fails and price competition, but you can use only features both have. One is cheaper, but one failure affects all 25 brands.

**Where this stops working:** a brand may need edge computing or personalisation that only one provider offers. Then the shared standard forces an exception or a single provider. And a resilience law or contract may require a separate edge path. Then one provider is not an option, whatever the saving.

**Edge cases and exceptions:**

- **The browser keeps its own copy.** `s-maxage` controls shared caches only. If the pointer also has a long `max-age`, the browser keeps the old pointer after the edge has changed. Give the pointer a browser lifetime of zero or a few seconds, separate from its edge TTL.
- **Open tabs live past the launch.** A shopper who loaded the page before the switch keeps the old versioned prices until they move to another page. Check prices at basket and payment against the current version, as the signed token in Q80 does.

#### Follow-up question and quick answer

> **Follow-up:** A brand director says the pointer slows every product page. Is that true?
>
> **Quick answer:** It adds one small request, cached at the edge and usually found there. So it costs a few milliseconds at the edge location. Compare that with 15 minutes of wrong prices and failed payments at every launch.

> 🔗 **Go deeper:** [Q152. Stale European prices after a successful purge](#sa-m04/h-q152-stale-european-prices-after-a-successful-purge) · [Q28. Static content hosting and cache busting](#dp-interview-senior/h-q28-how-do-you-design-static-content-hosting-and-how-does-cache-busting-work) · [Q80. Four stacked TTLs delay price changes 41 minutes](#perf-m02/h-q80-four-stacked-ttls-delay-price-changes-41-minutes)

### Q84. Live manifests with a 2-second TTL hammer the origin

> **Scenario.** A live-streaming social app's most popular stream gets 900,000 manifest (playlist file) requests a second. Manifests for its six quality levels are cached for 2 s at about 180 edge locations. But cache servers inside each location miss separately and do not join identical requests. So origin load grows with servers, quality levels and refreshes, not with viewers. During a global event, the origin that packages video hits 100% CPU and video pieces arrive late. Estimate what origin load should be. Then choose between an origin shield layer, request collapsing (joining identical requests) and longer video pieces. What does each add to the delay from camera to screen?

> **The idea:** When many caches miss the same file together, they all ask the origin. Joining identical requests means the origin answers once.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when a big live event starts, hundreds of thousands of video players ask the CDN for the newest playlist every second. The CDN's servers each ask the origin (source server) on their own, instead of sharing one answer. So the origin is flooded, video pieces arrive late, and viewers see a loading wheel at the most important moment.

**The everyday analogy:** at a full cricket ground, 900,000 fans want the score. Each stand has 16 helpers. Whenever a fan asks, a helper runs to the score box, even if another helper from the same stand is already going. The fix: the second helper waits for the first to return and shares the answer. And only three senior staff ever knock on the score box door.

Where the analogy is not true: fans wait patiently. A cache waiting for a reply has a timer. When the timer ends, it lets everyone go to the origin at once.

#### Architectural answer

**1. Root cause / core challenge**

A manifest is the playlist file that lists the next video pieces (segments). A rendition is one quality level of the video. Estimate the origin load at three levels. Assume 16 cache servers (nodes) per location (illustrative; get the real number from the provider).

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

The last two lines show the real problem. Request collapsing means many requests for the same file share one fetch. Without it, every request that arrives while a fetch is running also misses the cache.

So origin load grows with **viewers × origin delay**. When the packager (the server that makes the pieces) slows down, more requests miss, and it slows more. It is a loop that feeds itself, not just too little capacity.

The origin should get tens of requests a second. It gets hundreds of thousands.

**How to prove it:** in origin logs, count manifest requests for each rendition per second, and the number of different edge server addresses. Chart that count against origin response time. A rising curve confirms the loop.

```mermaid
flowchart LR
    V["900,000 req/s<br/>viewers"] --> E["180 edge locations<br/>nodes collapse misses"]
    E --> SH["Origin shield<br/>3 regional caches"]
    SH --> P["Packaging origin<br/>about 9 req/s manifests"]
    P --> ST["Segment storage"]
    E --> ST2["Segments cached<br/>long TTL, immutable"]
```

**2. Production architectural fix**

1. **Request collapsing on every server.**
   - One fetch per key per server. Other requests wait for it.
   - Origin load falls from about 52,000 to 8,640 requests a second, and no longer depends on origin delay.
   - **Extra delay from camera to screen (glass-to-glass): none**, because waiting requests would have waited for the same fetch anyway.
2. **An origin shield layer** (a middle cache in front of the origin).
   - Edge servers that miss go to a few regional shield caches, say three (illustrative). These also collapse requests.
   - Origin load becomes 3 shields × 3 = about 9 requests a second.
   - **Cost:** one extra step on a miss, tens of milliseconds.
   - Watch for TTLs adding up. A 2-second shield plus a 2-second edge can serve a manifest up to 4 s old, unless the edge respects `Age`. Set each layer's TTL to about half the segment length, or pass the time left downwards.
3. **Check what your CDN offers.**
   - Front Door's caching page says each edge site manages its own cache. It does not describe a shield layer or request collapsing. Check the current docs or your provider.
   - If the CDN lacks them, build the shield yourself. Put two or three regional reverse proxies (go-between servers) in front of the packager. Use NGINX's `proxy_cache_lock on` and `proxy_cache_use_stale updating`.
   - Lower `proxy_cache_lock_timeout` from its default of 5 seconds to less than the segment length. Otherwise a slow fetch holds viewers for up to 5 s, then sends them all to the origin, with no caching.
4. **Longer segments, as the last option.**
   - Going from 2-second to 6-second segments means manifests change a third as often. So origin load falls about three times at every level.
   - But RFC 8216 (the HLS streaming standard) says a player should not start less than three segment lengths from the end of the playlist.
   - So the player is at least about 6 s behind live with 2-second segments, and about 18 s with 6-second ones. Encoding and packaging come on top.
   - On a social stream where chat reacts to the action, 18 s spoils it.
5. **Treat segments and manifests separately.** Segments never change. Cache them with a long TTL, so only manifests are refreshed.

**Advice:** use collapsing plus a shield, and keep 2-second segments. Origin manifest load falls from about 52,000 to about 9 requests a second, with no extra delay.

**Prove it** with a load test that replays the event's request pattern through the real edge. Measure:

- origin requests per rendition per second (target: shields × renditions ÷ TTL)
- shield hit ratio
- segment lateness (from packager publishing to first byte at the edge)
- rebuffer ratio (share of time viewers see loading)
- glass-to-glass delay, measured with a clock burned into a test stream

**3. Key trade-offs**

| Option | Origin load | Glass-to-glass cost |
|---|---|---|
| Collapsing only | About 8,640 req/s | None |
| Shield plus collapsing | About 9 req/s | Tens of ms on a miss; TTLs add up if not managed |
| 6-second segments | About a third of today | About 12 s more behind live |

**Where this stops working:** some features need less than 2 seconds of delay, such as co-hosting or live auctions. Then fetching HTTP playlists again and again is the wrong model. Use a real-time media path where the server pushes, and accept the cost of a connection per viewer.

**Edge cases and exceptions:**

- **One shared fetch means one shared error.** If the single fetch gets a 500 or times out, every waiting request fails together. Cache errors for a second at most. Add `error` and `timeout` to `proxy_cache_use_stale`, so viewers get the previous manifest instead.
- **Low-latency HLS creates many more keys.** It asks the server to hold a playlist request until the next piece is ready. The request has query parameters naming the next segment and part. So each request is a different cache key. Collapsing works only if it keys on exactly those parameters. Check that your shield and CDN treat them the same way, or collapsing quietly stops working.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add more packaging origin servers for the event?
>
> **Quick answer:** Because load grows with viewers × origin delay. So any shortage feeds itself, and you would be buying capacity to do the same work again and again. Collapse requests first. Then size the origin for a few dozen requests a second plus segment fetches.

> 🔗 **Go deeper:** [Deep dive 7: CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door) · [Q550. Two-second live scores at 200,000 RPS](#sa-m11/h-q550-two-second-live-scores-at-200-000-rps) · [Stampede fixes](#sd-caching/h-stampede-fixes)

### Q85. Blocked cards still approved from a 15-minute cache

> **Scenario.** A card company's 40 microservices each cache customer and card status, with TTLs chosen by their own teams. An internal audit finds that a card blocked for suspected fraud can still be approved for up to 15 minutes. The regulator wants a plan to fix it. Removing the caches would triple the authorisation load on the core. How do you group data by how old it may be at most? Which data needs push invalidation (the source tells caches to drop it)? How do you prove you meet the rules without losing the caches' throughput?

> **The idea:** Each kind of data has a safe maximum age. Safety facts, such as a blocked card, need to be pushed out at once.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a card is blocked for fraud. But some of the bank's systems keep approving it for up to 15 minutes, because they read an old copy of its status. A criminal can keep spending in that time. The bank pays the loss, and the regulator now wants a believable plan. Just removing the copies would triple the load on the core banking system.

**The everyday analogy:** a motorway toll booth lets cars through using a printed list of valid tags, reprinted every 15 minutes. When police report a stolen car, waiting for the next print is far too slow. But reprinting the whole list every second would jam the printer. So each booth gets a short stop list next to the gate. It is updated by radio within seconds and checked first.

Where the analogy is not true: an unsure worker radios the control room by habit. A service checks the source of truth only if its code is written to refuse when in doubt (fail closed).

#### Architectural answer

**1. Root cause / core challenge**

Each team chose a TTL to keep **its own** service fast. Nobody owned the **business** question: how old may this fact be when it decides something? A card block is a safety control. So it may be only seconds old. But it was stored like a customer's display name.

Notice that only one direction is dangerous: an **active** card that has just been **blocked**. Blocks are rare compared with authorisations (payment approvals), perhaps thousands a day against millions (illustrative). You do not need every cache to be fresh. You need **the few recent changes** to override every cache.

**How to prove it:** list every cache that holds card or customer status (search code for cache clients, and scan Redis key prefixes). Record each TTL and the decision it affects. Then, in a test environment, block a test card and time how long each service still approves it.

**Worked example:** the extra layer is small because blocks are rare. The time window is what the criminal uses.

```text
Status changes/day (illustrative) = 2,000
Authorisations/day (illustrative) = 5,000,000
Overlay for 24 h = about 2,000 keys, a few hundred KB
Retry every 30 s, 15 min TTL = up to 30 approvals
Same, 2 s overlay budget     = at most 1
```

**2. Production architectural fix**

1. **Sort data by the oldest it may safely be.** The risk team sets the classes. Architecture publishes them as a standard:

| Class | Budget | Examples | Mechanism |
|---|---|---|---|
| S0 safety | 2 s end to end | Block, lost or stolen, fraud hold | A pushed override list, fail closed |
| S1 financial | 60 s | Limits, temporary credit changes | Pushed removal plus a short TTL |
| S2 descriptive | 15 min | Names, product configuration | TTL only |
| S3 reference | Hours | Merchant category tables | TTL plus reload by version |

   The times are illustrative. The risk owner approves them.

2. **Add an override list for S0 (a "negative overlay").**
   - Card management publishes every status change as an event to a Service Bus topic.
   - A small consumer keeps a **set of recent changes** in Azure Managed Redis. It holds every card whose status changed in the last 24 hours, with its new status and version.
   - Every authorisation checks this list first: one key lookup, under a millisecond.
   - If the card is in the list, that status wins over any local cache.
   - The list holds thousands of entries, not millions. So it stays very small and fast.
3. **Refuse when in doubt (fail closed).** If the list cannot be reached within its timeout, authorisation asks the core system about that card. If the core is also down, the existing stand-in rules apply. Never approve from a cache when you cannot confirm it is fresh.
4. **Push removal for S1.** The same events remove entries from each service's cache. A 60-second TTL is the safety net.
5. **Keep the caches for everything else.** The "active" status can stay cached for minutes, because the override list wins within seconds. Load on the core rises only for lookups that fail during a fault, not three times.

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

- **Constant proof from production.** An automatic job blocks a special test card every 10 minutes, tries a payment, and records the time from block to refusal. Publish p99 and maximum each day. Alert if any is above 2 s.
- **A list of caches.** Each service lists its cached fields and their class in a file. The build pipeline fails if an S0 or S1 field is cached without the override list or the removal library.
- **A practice day every quarter.** Stop the event pipeline, and show that authorisations refuse or ask the core, and never approve.

**Who decides.** The CRO (chief risk officer) owns the classes and time limits. The architecture authority owns the standard and library. Each service owner confirms their service follows it. Fix in stages: the eight services on the authorisation path first (weeks), then the rest. Success measures:

- p99 time from block to refusal
- core authorisation load (should stay the same)
- share of services that pass the cache list check

**3. Key trade-offs**

- **Override list or shorter TTLs everywhere:** the list keeps throughput and cuts data age to seconds. But it adds a critical dependency. It needs to run in several zones, with a tested fail-closed path.
- **Fail closed:** safer. But if the list is down, core load rises. So size the core's backup capacity for the worst likely outage of the list.
- **One central standard:** the proof is the same everywhere. But 40 teams must adopt a shared library and lose some freedom in caching.

**Where this stops working:** status changes may stop being rare, for example replacing millions of cards in an hour. Then the list grows into a second copy of the card table. Prepare such bulk changes early, or run them through the core path with capacity booked before.

**Edge cases and exceptions:**

- **Block and unblock in the wrong order.** A card is blocked by mistake and unblocked seconds later. The messages can arrive out of order. The card stays blocked or, worse, stays active. The writer of the list compares versions and keeps the higher one. Service Bus sessions keyed by card ID also keep each card's messages in order.
- **The list forgets before a cache does.** If any service caches card status for longer than 24 hours, the list entry ends first. The old "active" comes back. Keep list entries longer than the longest TTL of any cache holding status. Check this through the list of caches.
- **Approval by others.** When the bank cannot be reached, the card network may approve for it, using its own stand-in lists. Your override list never sees this. Send S0 blocks to the card network too, and include that path in the practice day.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set the TTL on card status to 5 s everywhere?
>
> **Quick answer:** It makes reads from the core roughly three times higher, which the bank cannot afford. It still leaves a 5-second window, and it differs by team. The override list gives a stronger promise with much less load, because it holds only what changed.

> 🔗 **Go deeper:** [Q531. Regulated tariff freshness beyond CDC lag](#sa-m11/h-q531-regulated-tariff-freshness-beyond-cdc-lag) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database) · [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)

### Q86. Personalisation drops the edge hit ratio to 31 percent

> **Scenario.** A beauty marketplace adds personal banners and an A/B-test cookie to its product pages. Both now change the cache key. The edge hit ratio falls from 92% to 31%. Origin traffic rises six times, and product-page p95 doubles from 600 ms to 1.2 s. Do you vary by a dozen audience groups instead of single users? Do you build the page at the edge? Or do you cache a shared page and add personal parts in the browser? How do you measure the effect on sales?

> **The idea:** A cache helps only when many people can share one saved copy. Keep the page shared, and add personal parts separately.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the shop started showing personal banners and testing page versions. This quietly made every product page different for each visitor. The CDN can no longer reuse pages. The servers build almost every page from nothing. Pages take twice as long to load, and that costs sales.

**The everyday analogy:** a sweet shop at Diwali used to pack hundreds of identical boxes of sweets in advance. Then someone decided every box must have the customer's name written in icing on a sweet inside. So nothing can be packed early, and the queue goes round the street. A smart shop goes back to identical boxes and sticks a printed name label on the lid at the counter. That takes two seconds.

Where the analogy is not true: the shopkeeper can see who is at the counter. The CDN cannot see which customer group the shopper is in. So the label is added in the browser, a moment after the box arrives.

#### Architectural answer

**1. Root cause / core challenge**

A cache works when many requests share one key (one saved copy). Personal banners make the product page almost unique for each user. The A/B test cookie multiplies any versions that are left.

- The miss share went from 8% to 69%. So product pages built at the origin rose about eight times.
- Total origin traffic rose six times. That fits once traffic that was not affected, such as images and files, is included.
- The p95 doubled because most page views now wait for a full page build at the origin, and the origin is busier.

The deeper problem: a small part that changes often (one banner) now decides whether the large, stable part (product details, images, reviews) can be cached.

**How to prove it:** in the edge access log, split the hit ratio by path and by whether the A/B and personalisation cookies are present. Compare the number of different cache keys per product before and after the release.

Trace the origin time for one product page to show that building it, not the network, takes most of the time.

**2. Production architectural fix**

First compare the three options with numbers:

- **A version per customer group (segment).**
  - 12 segments × 2 A/B versions is 24 versions of each product page.
  - A rarely visited product with 100 views a day per PoP (edge location) (illustrative) splits into 24 thin parts, and most miss.
  - Front Door builds the key only from path and query string. Its FAQ says a request header cannot be part of the key. So the segment would have to go in the URL. It then appears in shared links and search results.
- **Edge composition** (putting page pieces together at the edge). This works on CDNs that can run code at the edge or include pieces. Front Door describes neither (check the current docs). So it means another provider or another step, plus computing cost on every request.
- **A shared page plus personalisation in the browser.** One cached page for everyone. The banner comes from a small API. This keeps the hit ratio, and only the cheap part goes to the origin.

Choose the shared page (the "shell"):

1. **Make the product page the same for everyone.** Remove personalisation and test logic from the HTML built on the server. Do not let either cookie affect caching. The page must never differ because of them. The origin must not send `Set-Cookie` or `private` on it. (Microsoft Learn notes that Front Door removes `Set-Cookie` from cacheable responses anyway.)
2. **Get the banner from a personalisation address.**
   - For example, `/personalise?product=123` returns about 2 KB of JSON: customer group, banner ID and test version.
   - It sends `Cache-Control: private, no-store`.
   - It reads the user's group from Azure Managed Redis.
   - Target p95 is under 50 ms (illustrative).
   - Its cost per page view is one cache read, not a page build.
3. **Protect the page's own speed measures.** Keep empty space for the banner in the layout, so the page does not jump. Load the banner after the main product image. Then the Largest Contentful Paint (time until the biggest item shows) comes from the cached page.
4. **Run tests in the right place.**
   - Banner and text tests choose the version in the browser from a fixed hash of the user.
   - Tests that change the server layout run one at a time for each page type. The version is an allowed query parameter. That gives two versions, not one per user.
5. **Guardrail.** An automatic test fails the build if a product page response has `Set-Cookie`, `private`, or content that depends on cookies. Alert when the product page hit ratio falls below 85% (illustrative).

**Measuring the effect on sales (conversion).** Treat the design change as an experiment:

- Put users, by a fixed hash, on the old path (built at the origin) or the new shared page. Run it for at least two full weeks.
- **Main measure:** conversion (share of visitors who buy) and revenue per visitor.
- **Supporting measures:** product page p95 and LCP from real users' browsers, banner display time, banner clicks, add-to-basket rate.
- **Guardrail:** cumulative layout shift (how much the page jumps).
- Decide the test size before you start. A 1% relative change in conversion needs a large sample. Calculate it from the current rate. Do not stop just because a dashboard looks good.

Expect the hit ratio to return to near 90%, origin page builds to fall towards the old level, and p95 to return towards 600 ms. The banner appears a little later than before. The test tells you whether that costs more than the faster page earns.

**3. Key trade-offs**

| Option | Hit ratio | Cost |
|---|---|---|
| Segment variants | Falls for rarely viewed products | Messy URLs; fragile keys |
| Edge composition | High | Needs provider features, and edge computing on each request |
| Shell plus browser | Near the old 92% | Banner appears after the page; code in the browser |

**Where this stops working:** most of the page may be personal (a price for each loyalty level, personal stock promises). Then little shared page is left to cache. Then serve the page from a fast origin that caches pieces inside the service, and do not expect the edge to help.

**Edge cases and exceptions:**

- **The header makes the page personal again.** The shared header may show a small basket count, or a greeting with the shopper's first name. This makes the page different for each user. Move every personal piece to the browser call, not just the banner. Make the automatic test check the header too.
- **The banner call fails or is blocked.** Ad blockers and bad networks can stop the request and leave an empty space. Put a default banner, not personal, into the page. Replace it only when the call succeeds.

#### Follow-up question and quick answer

> **Follow-up:** Search engines see the page without the banner. Does that do harm?
>
> **Quick answer:** It helps. Search robots get the stable product content, which is what gets ranked, and no personal data is stored by them. You never wanted the banner in search results.

> 🔗 **Go deeper:** [Q153. UTM tags and a consent cookie collapse the hit ratio](#sa-m04/h-q153-utm-tags-and-a-consent-cookie-collapse-the-hit-ratio) · [Q545. Unkeyed header poisons the cached homepage](#sa-m11/h-q545-unkeyed-header-poisons-the-cached-homepage) · [Where to cache: the layers](#sd-caching/h-2-where-to-cache-the-layers)

### Q87. Ninety Redis clusters and a 61 percent median hit ratio

> **Scenario.** A social media group spends 1.4 million a month on 90 Redis clusters owned by 35 teams. The median hit ratio is 61%, and 30 clusters are below 40%. Nobody can say which caches still protect a database and which only add an extra network step. How do you work out the cost per useful hit? How do you decide which caches to shrink, merge or remove? What rule stops new caches from doing the same?

> **The idea:** A cache is worth keeping when its hits save something expensive. Hit ratio alone doesn't tell you that.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** thirty-five teams run 90 caches that cost 1.4 million a month. Nobody can say which ones are still worth it. Many rarely find the data (a hit). So for most reads they are just an extra stop on the way to the database. You may be paying a lot for something that makes you slower.

**The everyday analogy:** a company rents 90 shared cars. A report says the middle (median) car is used on 61% of days. That says nothing about value. What matters is how many trips would otherwise need a taxi, and how much the taxi costs. A car used twice a week for airport trips can be worth more than one used every day for a five-minute trip people could walk.

Where the analogy is not true: a car's rent appears on a bill every month. The cost a cache saves at the origin cannot be seen until you go around the cache and watch the origin.

#### Architectural answer

**1. Root cause / core challenge**

Hit ratio (share of reads found in the cache) is the wrong measure of a cache's value. Compare:

- A cache with a 35% hit ratio in front of an expensive calculation.
- A cache with a 95% hit ratio in front of a simple database read that the database already serves from its own memory.

The first can save more than the second. What matters is **what each hit avoids** and **what each miss adds**. A miss costs a trip to Redis **plus** the call to the source.

Three patterns usually explain low hit ratios:

- **Data expires before anyone asks again.** The TTL (lifetime) is shorter than the time between reads. So the cache is written to but never read.
- **Mixed groups of keys.** One cluster holds a popular group and a rarely used group. The cluster's total ratio hides both.
- **The cache outlived the problem.** The database was made bigger or redesigned, and the cache stayed.

1.4 million a month over 90 clusters is about 15,600 a month each on average. That is real money for something nobody can explain.

**2. Production architectural fix**

1. **Define a useful hit and give it a price.** With a useful hit, a miss would have cost the source something that matters. That is capacity you would otherwise buy, or a speed target you would otherwise miss.

```text
C  = cluster cost per month
Hu = useful hits per month
c0 = origin cost of serving one read
cm = extra cost of a miss (one Redis RTT)

cost per useful hit = C / Hu
net value = Hu x c0 - C - misses x cm
Keep if cost per useful hit < c0
```

   Get the price `c0` from the source's bill: request units per read × price, or the share of CPU cores per thousand queries.

2. **Measure each group of keys (keyspace), not each cluster.**
   - Azure Managed Redis gives the metrics `cachehits`, `cachemisses`, `usedmemory` and `evictedkeys`.
   - Microsoft Learn notes that the rate metrics recently changed their default from Total to Average. So fix old dashboards and alerts before you compare clusters.
   - Add a `cache.keyspace` label to client data through the shared library. Then you get hit ratio and latency for each key prefix (start of the key name).
3. **Run a bypass test for any doubtful cache.** Send 5% of reads around the cache for a day (illustrative). Measure source load and total p99. That shows the real value of the cache, and ends arguments quickly.
4. **Decide for each cluster:**

| Finding | Action |
|---|---|
| Low value, and the source is cheap or idle | Remove it; read the source directly |
| Many hits on a small set of data, much unused memory | Move to a smaller size |
| TTL shorter than the time between reads | Fix the TTL before judging |
| Several small clusters for the same area and importance level | Join them, with key prefixes and access rules |
| Low hit ratio, high value for each hit | Keep it; maybe make it bigger |

   Azure Managed Redis cannot be scaled down. So "smaller" means creating a smaller instance and moving to it. Join clusters only within the same importance level. Then a social feature test cannot push out the login path's keys.

**Rule for new caches.** Before a cache is created, the team registers a **cache case**:

- the source it protects
- expected hit ratio
- `c0`
- why this TTL, linked to the time between reads
- owner and cost centre

The platform creates caches only from this registration. The shared client library sends key group metrics by default. Every quarter, FinOps (cloud cost team) reports cost per useful hit for each cluster and charges it to the owning team.

If a cluster's cost per useful hit is above `c0` for two quarters in a row, it gets a plan to remove or join it. When data is popular within one pod, use a cache inside the process (for example `HybridCache`) before a shared cluster.

**Who decides and how success is measured:** the platform architecture board owns the rule, FinOps owns the numbers, and team leads own their clusters. Measures:

- monthly spend
- number of clusters
- median cost per useful hit
- source p99 and capacity unchanged after each removal

**3. Key trade-offs**

- **Removing:** saves money and a network step. But you lose protection against future source problems. Keep a written way to turn it on again.
- **Joining:** fewer, better used clusters. But one failure affects more teams, and heavy users can disturb others.
- **Charging teams:** shows the cost. But teams may then cache too little. So the model must also put a value on speed targets.

**Where this stops working:** some caches protect the source only at busy times. Their average cost per hit looks bad all year. Judge them on protection at peak, with a load test showing how the source behaves without them, not on monthly averages.

**Edge cases and exceptions:**

- **Caches that are really databases.** Sessions, rate limit counters, locks and leaderboards have no source to go back to. So hit ratio and bypass tests mean nothing for them. Class them as data stores, leave them out of this model, and judge them on keeping data and failover.
- **Skip reads, never writes.** If a bypass test also skips cache writes or removals, the cache holds old data when traffic returns. Skip only the read path. Keep writes and removals running all the time.

#### Follow-up question and quick answer

> **Follow-up:** A team says its cache with a 30% hit ratio stays, because it once prevented an outage. How do you reply?
>
> **Quick answer:** Ask for the bypass test at peak load. If the source keeps its p99 without the cache, then the cache is insurance that spare source capacity can give more cheaply. If it does not, the cache is worth its cost, and the model should show that.

> 🔗 **Go deeper:** [Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be) · [Q501. Sequencing 180 caches before two retirement dates](#sa-m11/h-q501-sequencing-180-caches-before-two-retirement-dates) · [Q522. A sick cache slower than no cache](#sa-m11/h-q522-a-sick-cache-slower-than-no-cache)

### Q88. Balance cache meant to cut mainframe MIPS

> **Scenario.** To cut mainframe MIPS by 35%, a bank serves account balances from Azure Managed Redis, fed by change data capture from the mainframe database. On salary day, 8 million payments in arrive within 20 minutes. Capture lag reaches 4 minutes. Customers see old balances, and overdraft decisions use old numbers. Do you use the cache only for low-risk reads, send reads to the mainframe while lag is high, or change the capture design? How do you weigh the MIPS saving against the risk?

> **The idea:** A copy fed from another system falls behind when changes arrive faster than it applies them. Show its age, and don't use old data for risky decisions.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank copies balances from the mainframe into a fast cache to save mainframe costs. On salary day the copying falls 4 minutes behind. So customers see old balances, and overdraft decisions use wrong numbers. That means payments wrongly refused, complaints, and maybe lending money that is not there.

**The everyday analogy:** on a hospital ward, a helper carries lab results to the whiteboard by each group of beds. On a quiet day the board is a minute behind. On a busy morning, four minutes. Visitors are happy to read "as at 09:14". But a doctor choosing a dose should phone the lab when the board is running late.

Where the analogy is not true: staff can see the helper's pile. Software knows the board is late only if the data pipeline publishes a marker of how far it has got, and every read carries it.

#### Architectural answer

**1. Root cause / core challenge**

The maths shows that the copying pipeline is too small for the peak. Change data capture (CDC) reads each database change and sends it on:

```text
Arrivals: 8,000,000 / 1,200 s     = about 6,700 changes/s
If apply rate mu is steady and lag ends at 240 s:
  backlog = (6,700 - mu) x 1,200 s
  lag     = backlog / mu = 240 s
  => mu is about 5,600 changes/s
```

The pipeline applies changes at about 83% of the salary-day arrival rate. Any rate below 100% builds a backlog for as long as the rush lasts. So the delay depends on how long the rush is. A longer rush means a longer delay.

The second problem is a design fault: **every** reader treats the cache as current. Showing a balance and deciding an overdraft can accept different data ages. But they read the same value and cannot tell how old it is. Note which way the error goes:

- On salary day, old balances are mostly **too low** (money received is not yet added). So the bank refuses payments wrongly. That is a problem of fair treatment and complaints.
- But direct debits are taken the same morning. An old balance that misses a debit is **too high**. That causes lending losses.

**How to prove it:**

- Put the source save time on each cache entry.
- Chart the copying delay (now minus the newest applied source time) for each partition through salary day.
- Compare each overdraft decision with the account's true balance at that moment, to count wrong results in each direction.

**2. Production architectural fix**

Do all three, in this order.

1. **Show the data's age on every read.** The pipeline publishes a watermark: the latest source save time that is fully applied. Every balance read returns the value **and** the time it was correct.
2. **Choose the source by purpose and delay.**
   - **Reads for display** (app, web): always from the cache, labelled "balance as at 09:14:05". Customers accept a labelled delay much better than a number that is silently wrong.
   - **Reads for decisions** (overdraft, payment approval): from the cache only while the delay is within a limit set by risk. For example, 30 s (illustrative). Above that, go to the mainframe. Decision reads are a small share of all balance reads. So sending them there costs a small part of the original MIPS (mainframe computing power).
   - **Safe backup:** if the mainframe is limited, decide using the cached balance minus debits known to be planned since the watermark. Never add money received that you have not yet seen.
3. **Fix the pipeline design.**
   - Size the applying step for twice the peak (about 13,000 changes a second, illustrative).
   - Split the applying work by account. Order matters only within one account, so partitions run in parallel.
   - Write to Redis in groups (pipelining).
   - Add capacity before salary days, which are known a year ahead.
   - Ask the CDC vendor what reading the log costs on the mainframe. Capture also uses MIPS, and the saving is what is left after it.
4. **Guardrails.** Alert when the delay is above 15 s. Every minute, make a test entry on a test account to measure freshness from start to end. Before each quarter-end, hold a practice day that sends a salary-day volume through the pipeline in a test environment.

**Compare the saving with the risk.** Put both in money:

- **Saving:** MIPS saved per month, after capture cost and decision reads sent to the mainframe. Sending decision reads there during delays might turn a 35% target into 30% to 32% (illustrative).
- **Risk:**
  - expected loss from decisions on old balances (wrong approvals × average amount at risk × loss rate)
  - plus the cost of wrong refusals (complaints, compensation, call-centre minutes)
  - plus regulatory risk for giving customers misleading balance information

Present it to the CRO (chief risk officer) and CIO (chief information officer) together. The CRO sets how old data may be for decisions. The CIO owns the MIPS target. Every month the programme reports both: MIPS saved, delay p99 on peak days, decisions served from each source, and number of wrong decisions.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Cache for display only | Most of the MIPS saving | Decisions still use the mainframe |
| Choose the source by delay | Safe decisions; saving kept on normal days | Mainframe must take decision reads at peaks |
| Faster capture | Delay stays limited at peaks | Engineering work; capture's own MIPS |

**Where this stops working:** decision reads may grow to be most of the reads (for example, instant payments checking the balance on every transaction). Then sending them to the mainframe during delays removes the saving.

The balance must then be owned in the cloud, with the mainframe receiving updates. That is a core banking move, not a cache.

**Edge cases and exceptions:**

- **One busy account holds back everyone.** Work is split by account. A company salary account with thousands of entries slows its partition. A single watermark for everything then marks every account as old. Keep a watermark for each partition. Make each decision use its own partition's delay.
- **A restart sends changes again.** After a restart, a CDC reader usually starts from its last saved point and sends some changes again. Keep the last applied log position for each account. Ignore anything at or before it. Otherwise money received is counted twice.
- **Recorded balance is not the money you can spend.** CDC reads the recorded ledger. Card holds (money reserved for card payments) are often in a different system. So even a fully fresh cache shows too much spending money. Put holds into the same cache entry, or make decision reads subtract them from their own source.

#### Follow-up question and quick answer

> **Follow-up:** Why not turn the cache off completely on salary day?
>
> **Quick answer:** That sends all balance reads, including display, back to the mainframe on its busiest morning, exactly when MIPS cost most. Label the display reads and move only the decisions. Then the mainframe gets a small extra load that you can predict.

> 🔗 **Go deeper:** [Q531. Regulated tariff freshness beyond CDC lag](#sa-m11/h-q531-regulated-tariff-freshness-beyond-cdc-lag) · [Q85. Blocked cards still approved from a 15-minute cache](#perf-m02/h-q85-blocked-cards-still-approved-from-a-15-minute-cache) · [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times)

> **Mini-challenge:** A lender's 30 services read account freeze and credit limit status from Redis, filled by change data capture. They then cache it in memory, behind an API gateway response cache and in the mobile app's HTTP cache. After an audit finding, the architecture board proposes one rule: "every cache layer gets a 30-second TTL". On the busiest day, 3 million status changes arrive in 15 minutes, and capture applies 2,500 a second. What is the oldest the data can be, and what rule would you write instead?

<details><summary>Answer</summary>

Not 30 seconds.

- Each layer starts its clock again when it copies from the layer below. So the three TTLs add up to 90 s ([Q80](#perf-m02/h-q80-four-stacked-ttls-delay-price-changes-41-minutes)).
- The capture delay comes on top.
- Changes arrive at 3,000,000 ÷ 900 s, about 3,333 a second, but only 2,500 are applied.
- The backlog at the end of the rush is (3,333 − 2,500) × 900, about 750,000 changes.
- So the delay is 750,000 ÷ 2,500 = 300 s ([Q88](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)).

A freeze can stay hidden for 390 s, six and a half minutes. Meanwhile the short TTLs add source load for names and addresses that never needed them.

Write the rule by type of data instead ([Q85](#perf-m02/h-q85-blocked-cards-still-approved-from-a-15-minute-cache)):

- Freezes are a safety class with a limit of seconds. Push them into a small list of recent changes that is checked first and fails closed.
- Limits get pushed removal plus a short TTL.
- Descriptive data keeps long TTLs.
- The gateway and app layers hold no safety data, and every read shows the time it was correct.

</details>

## Serialisation, protocols and connection overhead (Q89–Q96)

### Q89. JSON price ticks burn 62 percent of gateway CPU

> **Scenario.** A retail brokerage sends prices over WebSockets to 50,000 trading screens at 400,000 updates a second. Each update is a JSON message of about 380 bytes. Profiling shows that JSON encoding uses 62% of the gateway's CPU. Users' devices also drop frames when the market opens with big price moves. Do you move to a binary format, send only changed fields, encode once per share instead of once per user, or all three? How do you prove the gain with traffic like production?

> **The idea:** Turning data into bytes costs CPU each time you do it. Do it once for each update and send the same result to everyone.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the brokerage turns every price update into text again for each screen that wants it. So the same work is done twenty times. That uses most of the gateway's CPU. At busy market openings, trading screens get more updates than they can draw. They stutter exactly when traders care most.

**The everyday analogy:** a teacher has one correction for the class. She writes it by hand in each of 40 exercise books, and again each time a number changes. Writing it once on the board serves the whole class. Pupils need only the newest number, not every crossed-out one.

Where the analogy is not true: a board reaches every pupil for free. But each network connection (socket) still pays its own encryption and writing. Encoding once does not remove that.

#### Architectural answer

**1. Root cause / core challenge**

A tick is one price update. The gateway serialises (turns into bytes) the **same tick once for each subscriber**. 400,000 deliveries a second is a fan-out number. Say the market produces 20,000 different instrument updates a second, with 20 subscribers each on average (illustrative).

Then the gateway serialises 400,000 times, where 20,000 would do. That is why encoding, not the network, is at the top of the CPU profile.

Bandwidth is the second cost: 400,000 × 380 bytes is about 152 MB/s. That is roughly 1.2 Gbit/s of outgoing data, before WebSocket framing and TLS (encryption).

Dropped screen frames on the client have the same cause, seen from the other side. At a busy opening, one popular instrument may change hundreds of times a second. A terminal that draws every change spends its frame time reading and redrawing numbers that no person can read.

**How to prove it:** count serialisation calls per second and different ticks per second. A ratio close to the average fan-out confirms encoding per client. On clients, record ticks received and frames dropped per second during the opening.

**2. Production architectural fix**

Do all three. Start with the one that needs the fewest client changes.

1. **Encode once per tick (server only, days of work).**
   - Turn each tick into bytes once, in a reused (pooled) buffer. Write the same bytes to every subscribed socket.
   - Encoding cost then depends on the number of different ticks, about a twentieth of today's in this example. So the 62% share should fall to a few per cent.
   - What is left is work per socket that cannot be shared: framing, TLS encryption and the write itself.
2. **Combine updates per level, not per client.** This is called conflation: keep only the newest value in each time slot.
   - Publish each instrument as a few streams with fixed rates, for example every tick, 10 per second and 4 per second (illustrative).
   - Each stream keeps only the latest value per slot and is encoded once.
   - Screens subscribe to a combined stream. API clients that need every tick get the full stream as a separate product.
   - Combining for each client would force encoding per client again. Combining per level keeps the saving from step 1.
   - This also fixes the dropped frames: a terminal gets at most 10 updates per instrument per second.
3. **Send only changed fields, in a binary format (needs a client release).**
   - Most ticks change two to four fields (bid, ask, last, size).
   - Encode each level's update as a delta (the difference) from the previous update **in that level**, with a sequence number for each instrument. Then every subscriber to the level gets the same bytes.
   - Clients notice a missing number and ask for a snapshot (the full current values).
   - A binary delta is usually tens of bytes, not 380 (illustrative; measure it).
   - If the gateway is ASP.NET Core SignalR, its MessagePack protocol is built in. Microsoft Learn warns that MessagePack is case-sensitive and does not keep `DateTime.Kind`.
   - For raw WebSockets, a binary format with fixed positions is simplest.
4. **Drawing on the client.** Apply updates to the data model, and redraw once per screen frame, not once per message.

**Proving the gain with traffic like production.**

- **Record a real opening.** Save the full tick stream, with times, from the most volatile opening in the last quarter.
- **Copy the subscription pattern.** Build 50,000 fake terminals that subscribe in the same way as real ones. This is very uneven: a few instruments have most of the subscribers. Even subscriptions make fan-out look smaller and the result look better.
- **Replay at 1x and 3x speed**, against one gateway pod for each variant. Measure CPU per million deliveries, p99 time from tick to network, outgoing bytes per second, memory allocation rate and GC pause time (memory clean-up).
- **Clients:** replay the combined stream into the terminal on standard hardware. Record frame time p99 and dropped frames.
- **Trial in production (canary).** Send a small share of terminals to a gateway pod with the change. Compare the same measures side by side over a week of openings.

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Encode once | Biggest CPU cut; no client change | Careful handling of reused buffers |
| Combined streams by level | Limited client work and bandwidth | Terminals no longer see every tick; you must tell users |
| Binary deltas | Smaller messages, cheaper to read | Client release; snapshot and gap handling |

**Where this stops working:** some clients must see every tick in order, such as trading programs using the API. You may not combine for them, and each instrument has few of them. There the cost is encryption and writing per socket.

The fix is more gateway capacity, or a market data product that broadcasts to many at once (multicast).

**Edge cases and exceptions:**

- **One slow terminal holds shared buffers.** A terminal on bad Wi-Fi cannot empty its connection. The shared bytes stay in memory until its write finishes. So memory grows with the slowest client. Limit each connection's queue. Then move the client to a slower stream, or disconnect it with a reason.
- **Status changes must not wait for the next time slot.** A trading halt is a change of state, not a price update. Send status messages at once on every stream, outside the combining. Then no screen shows a price you can trade on a stopped instrument.

#### Follow-up question and quick answer

> **Follow-up:** Compliance asks whether combining updates means a client could trade on a price it never saw.
>
> **Quick answer:** Orders are priced and checked at the order gateway against the live order book, not against the screen. So combining changes only what is shown. Tell users the screen update rate, and put a time on every price shown, so they can see how old it is.

> 🔗 **Go deeper:** [Q43. Live prices to 1 million retail clients](#fin-interview-tier3/h-q43-stream-live-prices-to-1-million-connected-retail-clients-market-data-went-stale-for-4-1-seconds-last-month-while-prices-kept-displaying-design-it-so-that-can-t-happen-silently-again) · [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state)

### Q90. Six cold TLS connections per mobile checkout

> **Scenario.** A marketplace in South-East Asia finds that its mobile checkout opens a new connection for each of its six API calls. This is because a proxy in between closes idle connections after 5 s. With a 180 ms round trip, TCP and TLS 1.2 handshakes (connection set-up steps) add about 540 ms to each call before any data moves. Checkout p95 is 4.8 s. How do you get connection reuse back, where do you end TLS, and is TLS 1.3 early data safe for checkout requests?

> **The idea:** Every new secure connection needs several trips before any data moves. Reusing connections, and ending them nearer the user, saves that time.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every step of the mobile checkout connects to a far server from the beginning again. That is because something in the middle hangs up after 5 quiet seconds. Each new connection takes over half a second before any work starts. So shoppers in South-East Asia wait nearly 5 seconds to pay, and some give up.

**The everyday analogy:** you phone a bank's call centre on another continent with six questions. The operator hangs up after 5 seconds of silence. So for each question you dial again, wait, and answer the same security questions. A local branch that keeps one line open to head office lets you ask all six in one short call.

Where the analogy is not true: nobody can replay your phone call to the bank. But an attacker can replay TLS 1.3 early data. So that shortcut must not be used for checkout.

#### Architectural answer

**1. Root cause / core challenge**

TLS is the encryption for web traffic. A handshake is the set of messages that starts a connection. The scenario's maths is correct:

- TCP (the basic connection) takes one round trip (there and back).
- A full TLS 1.2 handshake takes two more.
- So 3 × 180 ms = 540 ms before the first byte of the request.

Then the request itself takes another round trip:

```text
Per cold call:  3 RTT handshake + 1 RTT request
              = 4 x 180 ms = 720 ms
Six calls in sequence: 6 x 720 ms = about 4.3 s
Plus server time                  = about 4.8 s p95
```

Setting up the network, not the servers, is most of the checkout time. The 5-second idle timeout causes it. A shopper pauses more than 5 s between steps, the proxy (go-between server) drops the connection, and the next call starts from nothing.

Distance makes it worse, because every round trip is 180 ms to a far origin.

**How to prove it:** record network data on the client for each request (new or reused connection; DNS, connect, TLS and first-byte times). Check the proxy's idle timeout setting and its counts of closed connections.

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

1. **Find and fix the 5-second proxy.**
   - It may be yours: an ingress, a gateway, or a forward proxy on the path. Raise its idle timeout well above the time the client keeps connections open. Then the **client** always closes first.
   - If a server closes first, a client can send a request on a closing connection. It fails. For a POST, you then must ask if retrying is safe.
   - Front Door keeps client connections for 90 s, and you cannot change it. So set the app's idle keep-alive below that.
2. **Use one HTTP/2 connection per host.** Front Door supports HTTP/2 to clients by default. Six calls share one connection (multiplexing). So there is at most one handshake per checkout. Parallel calls also stop waiting behind each other.
3. **End the encryption close to the shopper.**
   - Put checkout behind Front Door, so TLS ends at a nearby PoP (edge location).
   - Say the PoP is 30 ms away (illustrative). A new TCP plus TLS 1.3 connection costs about 60 ms instead of 540 ms.
   - Front Door then sends to the origin over its own connections, encrypted again. Learn's TLS page calls this TCP split. So the long part rarely pays for a handshake.
   - Front Door supports TLS 1.2 and 1.3. Set TLS 1.2 as the minimum and let new clients choose 1.3. It needs one round trip for a full handshake instead of two.
4. **Open the connection early** with a cheap request when the basket opens.
5. **Make fewer calls.** Six calls in a row show a poor API design. A backend-for-frontend (one server API made for this app) that makes the calls on the server side turns six long round trips into one.

As an illustration, checkout p95 could fall from 4.8 s to under 1.5 s. Confirm it with data from real users, split by country and network type.

**Is TLS 1.3 early data safe for checkout?** No. Early data means sending the request together with the first handshake message.

- RFC 8470 says the main risk is that an attacker can capture and **replay** it.
- It also says clients must not send unsafe methods such as POST in early data, unless the server says it is allowed.
- A checkout POST that places an order or takes a payment is exactly the request you must not replay.
- An idempotency key would catch a replay. But then one control alone protects a payment.
- Front Door's TLS documentation does not mention early data. So treat it as not available there, and check the current docs.
- TLS 1.3 session resumption (reusing earlier keys) already makes reconnecting cheap, without the replay risk. Keep early data, if ever, for safe GETs such as reading the catalogue.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Longer proxy idle timeout | Connections are reused again | The proxy holds more idle connections |
| Edge TLS termination | Handshakes travel 30 ms, not 180 ms | One more step and service you must trust |
| HTTP/2 multiplexing | One handshake, parallel calls | On mobile links that lose data, one lost packet delays all streams |
| Early data | Saves one round trip when resuming | Replay risk; not for checkout |

**Where this stops working:** some mobile links lose a lot of data. There, one TCP connection carries everything, so one lost packet stops all streams. There HTTP/3 over QUIC is better. But Front Door's FAQ lists only HTTP and HTTP/2. So you would need another edge provider or a direct path.

**Edge cases and exceptions:**

- **HTTP/2 does not help across different host names.** Say the six calls go to separate `cart`, `pay` and `api` subdomains. Then the client opens one connection per host. One connection can serve another host only if the certificate covers it and the name points to the same address. So put checkout behind one host name.
- **Changing networks breaks connections anyway.** Moving from Wi-Fi to mobile data changes the phone's IP address. Every TCP connection dies, keep-alive or not. When the app sees the network change, open a new connection before the next checkout step.

#### Follow-up question and quick answer

> **Follow-up:** The proxy turns out to belong to a mobile network company, and you cannot change it. What now?
>
> **Quick answer:** Make reconnecting cheap instead of rare. End TLS at a nearby PoP, use TLS 1.3 with session resumption, and join the six calls into one. A reconnect then costs about two short round trips instead of three long ones.

> 🔗 **Go deeper:** [TLS 1.3: the secure handshake](#sd-networking/h-tls-1-3-the-secure-handshake) · [HTTP/1.1, HTTP/2 and HTTP/3](#sd-networking/h-http-1-1-http-2-and-http-3) · [TLS from end to end](#az-load-balancing/h-tls-from-end-to-end)

### Q91. Two-megabyte feed pages on 3G networks

> **Scenario.** A social app's feed API returns 2.1 MB of JSON for a page of 50 posts. This is mostly because each post includes a full author object, comment previews and every image size's URL. On 3G networks, feed p95 is 7 s, and data use is the top complaint. Do you send repeated objects only once, let clients choose fields, change compression from gzip to Brotli, or use Protocol Buffers? How do you balance message size against server CPU and the time the phone takes to read it?

> **The idea:** Large responses are slow on weak networks. Send each repeated object once, and leave out what the screen never shows.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each page of the feed sends 2.1 MB of data. Most of it is the same author details and image links, repeated again and again. On slow mobile networks, the feed takes 7 seconds to appear and uses up people's data plans. This is the top complaint, worst on cheap phones.

**The everyday analogy:** a flower shop sends 50 bunches to one office. With every bunch goes a full copy of the shop's catalogue, and the same photo framed in twelve sizes. Packing the parcels tightly makes the van lighter. But the receptionist must still unpack every catalogue. Send one catalogue to the office and one photo per bunch. Then both the van and the receptionist gain.

Where the analogy is not true: unpacking takes a person a few minutes once. On a phone, parsing (reading the data) costs battery and dropped frames on every page of the feed.

#### Architectural answer

**1. Root cause / core challenge**

2.1 MB over 50 posts is about 42 KB per post. The post's own text and details are perhaps 1 KB. The rest is repetition and things the screen never shows:

- **Repeated authors.** A page of 50 posts may have 20 different authors, plus the authors of each comment preview. Each is included in full.
- **Every image size's address.** A device shows one size of each image, but receives all of them.
- **Comment previews** for posts the user will scroll past.

Compression hides some of this on the network, because repeated JSON compresses well. But the phone still **decompresses and parses** 2.1 MB. On a cheap Android phone, reading that much JSON takes real time and battery. So 3G users pay twice: to download and to parse.

**How to prove it:** measure the page's raw size and compressed size. Split the raw bytes by field path across a sample of responses. In data from real users, record parse time and download time separately, split by network type and phone level.

**2. Production architectural fix**

Fix the data shape first. Change the format last, because it saves only from the smaller amount that is left.

1. **Send repeated objects once.** Return `posts`, plus a `users` map keyed by ID, with only what a card shows (name, handle, avatar URL, verified flag). Each author appears once per page. This is called normalising.
2. **Send one image reference, not every size.** Return an image ID and a URL pattern. The phone picks a size from its screen width and pixel density, or the server chooses from client hints. Twelve URLs per image become one.
3. **Cut what the first screen does not need.** Return two comment preview IDs, not full threads. Make the first page 15 to 20 posts, and fetch the next page early as the user scrolls. Time to the first post matters more than posts per request.
4. **Let clients choose fields, within limits.** Each app version asks for a named shape (saved queries, or a small set of `view=` options). It cannot ask for any list of fields. Free choice creates too many cached versions and makes server cost hard to predict.
5. **Then tune compression.**
   - Feed responses are personal and cannot be cached. Front Door compresses only on cached routes. So compress at the origin.
   - ASP.NET Core's response compression middleware supports Brotli and gzip. In .NET 11 it adds Zstandard as a default and prefers it when the client accepts it. Check which types your mobile HTTP library says it accepts.
   - Brotli at a middle level usually beats gzip on JSON by a small amount. Measure CPU per response at your level. The highest levels are too slow for responses built on demand.
   - The middleware leaves `EnableForHttps` off by default because of the CRIME and BREACH attacks. Before turning it on, check if feed responses mix secrets with text an attacker controls.
6. **Use Protocol Buffers only if parse time is still the biggest part.**
   - After steps 1 to 3, the raw data may be well under a tenth of today's (illustrative).
   - Protocol Buffers (a binary format) removes field names and is cheaper to parse.
   - After compression, its size is not much smaller than normalised JSON. But it can still parse faster on cheap phones.
   - Decide from measured parse time on your slowest supported phone, not from data size alone.

**Balancing size, server CPU and parse time.** Keep one budget per feed page. Track bytes sent, server CPU per request, and phone parse time at p95 on cheap phones. Each change should improve one without harming the others:

| Change | Wire bytes | Server CPU | Client parse |
|---|---|---|---|
| Normalise, one image size, smaller page | Large drop | Lower (less to build) | Large drop |
| Brotli instead of gzip | Small drop | Higher at high levels | Unchanged |
| Protobuf | Small drop after compression | Usually lower | Lower |

Illustrative target: first page under 100 KB raw and under 25 KB sent, with feed p95 on 3G under 2 s. Prove it with data from real users by network type, and with data used per session, which is what users complain about.

**3. Key trade-offs**

- **Normalisation:** a big gain, but the app must join the objects. Old app versions need the old shape for a while, so give the endpoint a version.
- **Named field profiles:** smaller data for each screen, but more shapes to test and cache.
- **Brotli:** easy to adopt, but a small gain, and more CPU at high levels.
- **Protobuf:** faster parsing, but you need schema tools on every client, and debugging is harder.

**Where this stops working:** if most bytes are pictures and video, not JSON, work on the API barely changes the 3G experience. Then the levers are image size, image formats and loading only when needed (lazy loading).

**Edge cases and exceptions:**

- **IDs too big for JavaScript.** Once authors are in a map keyed by ID, remember that JavaScript has a safe integer limit (2 to the power 53). Above it, accuracy is lost. Some JSON parsers then round 64-bit IDs, and two users can collide. Send IDs as text.
- **Protobuf cannot tell zero from missing by default.** In proto3, a number field set to 0 looks the same as a missing one. So "0 likes" and "likes not sent" look alike. Mark fields that need the difference as `optional`, or always send them in that field profile.

#### Follow-up question and quick answer

> **Follow-up:** Product wants GraphQL, so each screen asks for exactly what it needs. Does that solve it?
>
> **Quick answer:** It stops sending unused fields. It does not stop repetition unless the client normalises the responses. And free queries make server cost hard to predict. Use saved (persisted) queries, so each app version has a fixed set of shapes that you can measure and plan capacity for.

> 🔗 **Go deeper:** [Q516. Four-megabyte pages saturate bandwidth, not CPU](#sa-m11/h-q516-four-megabyte-pages-saturate-bandwidth-not-cpu) · [Envelope and payload](#messaging-schemas/h-envelope-and-payload)

### Q92. Nine sidecar hops eat half a payments budget

> **Scenario.** A payment processor's authorisation path passes through nine services in a sidecar-based service mesh (a proxy next to each service) with mutual TLS. Each pair of sidecars adds about 0.4 ms at p50 but 3 ms at p99. So the mesh uses about 27 ms of a 50 ms p99 budget. The risk team wants every step to stay encrypted. Do you merge services on the busy path, use a mesh mode without sidecars, or take the path out of the mesh with its own TLS? How do you measure the extra time honestly?

> **The idea:** A sidecar is a small helper that handles traffic for a service. Each one on the path adds delay, so measure before you remove them.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a card payment must be approved in under 50 ms. On the way it passes nine services, and each checks identity and encrypts the step. Someone added up the worst delay of each check and decided the checks use half the time. If that is true, approvals time out and shoppers see declined cards. If it is not, you could spend three months rebuilding for nothing.

**The everyday analogy:** think of a guarded housing estate where a delivery passes nine gates, and each guard checks the driver's ID. Most guards take a few seconds. Now and then one is on the phone. Adding up every guard's worst minute assumes all nine are on the phone at the same time. That happens only if something makes them busy together, such as a shift change at all gates.

Where the analogy is not true: you cannot just remove the guards, because the risk team still needs every gate checked. You can only move the check to a cheaper place.

#### Architectural answer

**1. Root cause / core challenge**

A sidecar is a helper proxy that runs next to each service. A service mesh is all these proxies together. The 27 ms number is 9 pairs × 3 ms. It adds the p99 of each step, but **percentiles do not add up**.

- Say the nine pairs stall independently.
- The chance that a request meets at least one pair's p99 is 1 − 0.99⁹, about 8.6%.
- A typical p99 request then has one 3 ms stall plus eight normal (p50) passes. That is about 3 + 8 × 0.4 = **6.2 ms**, not 27.

So the real number is between 6 and 27 ms. *Where* it falls tells you the cause:

- **Near 6 ms:** the stalls happen separately. The mesh uses about an eighth of the budget. The other 44 ms is your problem, not the mesh's.
- **Near 27 ms:** the stalls happen **together**. Common causes are:
  - CPU throttling of `istio-proxy` containers on the same busy machines
  - memory clean-up (GC) pauses in the apps that match proxy queueing
  - connections closing and opening often, which repeats mTLS handshakes (both sides proving who they are)

  Then the cause is shared, and so is the fix.

Also, "every hop encrypted" needs **encryption and identity for each service**. It does not need a sidecar. And nine services that wait for each other on a 50 ms path is the bigger cost. Each step also pays for turning data into bytes, waiting for a connection and its own slow tail.

**How to measure honestly:**

1. Run two identical test copies (canaries) of the whole path on the same node pool. One has the mesh. One has no mesh and encrypts in the app. Send both a copy or replay of real traffic at peak rate. Compare **end-to-end** p99 and p99.9. The difference is the mesh's true cost.
2. For each step, compare Istio's `istio_request_duration_milliseconds` reported by the caller, by the receiver, and the app's own server span. The gap is proxy time.
3. Match slow traces with proxy CPU throttling (`container_cpu_cfs_throttled_periods_total`).

**2. Production architectural fix**

1. **Measure first (one week).** Then tune before you rebuild. Tune CPU requests for proxies without tight limits, `DestinationRule` connection pooling, and proxy config limited to what each service needs.
2. **Shorten the critical path.**
   - Draw the path from traces.
   - Some services are always called together, one after another, and never need to scale or release separately. Join them into one deployable, with calls inside the process.
   - Typical examples are limits plus fee calculation, or token lookup plus account status.
   - Going from nine services to four removes five steps of *everything*: proxy, byte conversion, connection wait and slow tail. Nothing else on this list does that.
3. **Remove sidecars from the rest of the critical path, but keep encryption.** Use mTLS in the application:
   - Kestrel (the .NET web server) requires client certificates. `HttpClient` shows a service certificate over long-lived HTTP/2 connections. The handshake happens once per connection. So normal encryption costs only microseconds.
   - Your certificate system (PKI, for example cert-manager or a Key Vault-backed issuer) creates and renews certificates. So expiry becomes something you control.
   - The rest of the systems stay in the mesh.
4. **Modes without sidecars: test them, but do not depend on them for the deadline.**
   - Istio ambient mode has been GA in the open-source project since 1.24. It uses one ztunnel (a shared encryption proxy) per node for mTLS at network level (L4). It adds waypoint proxies only where you need application level (L7). But the AKS Istio add-on (Learn page updated 2026-11-20) **does not support ambient yet**. So using it means running Istio yourself and losing add-on support.
   - Cilium mTLS for AKS uses a ztunnel on each node with SPIRE identities. It was announced in **public preview** in March 2026.
   - ACNS WireGuard encrypts only traffic between nodes. It has no service identity. Learn says it **is not FIPS-compliant** (a US security standard). A payments risk team will probably refuse it as the only control.
5. **Guardrail.** Put a limit on steps into the speed standard for the path, for example "authorisation passes at most four waiting services" (illustrative). Add a load test to the build pipeline that fails if the p99 difference with and without the mesh is above an agreed number.

**3. Key trade-offs**

| Option | Latency gain | Cost and risk |
|---|---|---|
| Collapse services | Biggest: removes whole steps | Bigger deployables; teams must release together |
| App-level mTLS on the hot path | Removes proxy time | You own certificates, renewal and policy in code; two security models |
| Ambient, self-managed | Lower cost per step, no proxy in each pod | No AKS add-on support; you own upgrades |
| Cilium mTLS | No proxy in each pod | Preview; check the limits of its rules |

**Where this stops working:** if the test copies show the true mesh cost is under about 5 ms, rebuilding gains little. The time is lost in the services themselves. So joining services and fixing their own slow tails wins.

**Edge cases and exceptions:**

- **New connections remove the gain of app mTLS.** If a service creates a new `HttpClient` for each call, every step pays a full handshake. You may end up slower than with the sidecar. Use `IHttpClientFactory` or one shared client, and count handshakes in the test copy.
- **Copied payment traffic has side effects.** A copied authorisation that reaches a real payment processor charges a real card twice. Point both test copies at a fake processor or the card network's test system, never the live one.
- **Shared machines blur the comparison.** The meshed pods' proxies may take CPU from the non-meshed copy on the same node. Then the measured difference looks smaller than it is. Give each copy its own identical nodes, or run them in turns and compare.

#### Follow-up question and quick answer

> **Follow-up:** The risk team says mTLS in the app is "just code" and cannot be audited like a mesh rule. How do you answer?
>
> **Quick answer:** Make it a platform library with no team-specific options. Add a network rule that blocks unencrypted ports in the namespace. Then prove it all the time: a scheduled test tries plain and wrong-certificate connections to every critical service, and alerts if either works. That proof is better than a mesh setting that nobody tests.

> 🔗 **Go deeper:** [Q90. Sidecar mesh tax on a nine-hop chain](#sa-m02/h-q90-sidecar-mesh-tax-on-a-nine-hop-chain) · [Q206. Mandated mesh sidecars break low-latency budgets](#perf-m04/h-q206-mandated-mesh-sidecars-break-low-latency-budgets) · [Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh)

### Q93. Fourteen sequential Redis round trips per cart view

> **Scenario.** A fashion shop's cart service makes 14 Redis calls, one after another, to show one cart: items, prices, stock, offers and saved-for-later. Calls inside one zone take 0.6 ms. But half the pods talk to a primary in another availability zone, at 1.4 ms. So Redis alone adds up to 20 ms, and cart p99 is 180 ms. Do you pipeline (send many calls at once), read many keys in one call, move logic into a script on the server, or change how data is stored? What does keeping calls in one zone cost in resilience?

> **The idea:** Each separate call to a cache pays a full network trip. Sending many commands together pays for fewer trips.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** to show one shopping cart, the service asks the cache fourteen questions, one after another. It waits for each answer before asking the next. Each answer comes almost at once. The waiting is the travel there and back. Shoppers on half the servers wait longer, because their cache is in another building.

**The everyday analogy:** a student at a library hands the librarian one request slip and waits for the book. Then comes the next slip, fourteen times. Handing over all the slips at once would make the visit much shorter. But some slips can be written only after reading the first book's reading list.

Where the analogy is not true: the books are in several storerooms (shards). So one bundle of slips really means sending several helpers at the same time, not one librarian carrying everything.

#### Architectural answer

**1. Root cause / core challenge**

Each Redis command takes microseconds of work on the server. The cost is the **round trip** (there and back), paid 14 times in a row:

- 14 × 1.4 ms = 19.6 ms for pods in another zone.
- 14 × 0.6 = 8.4 ms in the same zone.

The commands wait for each other only because the code waits for each one before sending the next.

- **Redis is at most 20 ms of a 180 ms p99.** A perfect fix saves about 11%. So trace the other 160 ms too: pricing, promotion rules, data conversion, waiting for a free thread.
- **The data depends on other data.** You need the list of items before you know which product codes to read. So the minimum is about **three stages**, not one round trip.

On Azure Managed Redis, the cluster layout affects the fix. Microsoft Learn says every instance is a cluster inside. A hash slot is the group a key belongs to.

- With the **OSS** policy, all keys in a multi-key command must be in the same hash slot.
- With the **Enterprise** policy, only `DEL`, `MSET`, `MGET`, `EXISTS`, `UNLINK` and `TOUCH` may cross slots.
- Primary and copy shards are spread across nodes. In regions with zones, the nodes are spread across zones by default.

**How to prove it:** record a span for each Redis command in the cart trace, and count round trips per request. This shows the one-by-one pattern and where each stage ends.

**2. Production architectural fix**

1. **Pipeline within each stage.** Pipelining means sending many commands without waiting for each reply.
   - StackExchange.Redis does this when you send commands without awaiting each one.
   - Send all the stage's reads, then await them together.
   - Under the OSS policy, the client sends each key to its own shard at the same time. So you avoid the `CROSSSLOT` errors that one `MGET` across slots would give.

```csharp
// shape only - check the current docs
var cart = await db.HashGetAllAsync($"cart:{{{cartId}}}");
var skus = ParseSkus(cart);
var price = skus.Select(s => db.StringGetAsync($"price:{s}")).ToArray();
var stock = skus.Select(s => db.StringGetAsync($"stock:{s}")).ToArray();
var promo = skus.Select(s => db.StringGetAsync($"promo:{s}")).ToArray();
await Task.WhenAll(price.Concat(stock).Concat(promo));
```

   The path goes from 14 round trips to 2 or 3, which is about 3 to 4 ms between zones.

2. **Change the shape of the cart data.**
   - Put items and saved-for-later in **one hash per cart** with a hash tag, such as `cart:{id}`. The tag is the part of the key that picks the slot.
   - One `HGETALL` then replaces several calls.
   - Save each item's price and price version when it is added to the cart. You still check the live price at checkout, but the view does not need a new read for every line.
3. **Do not move the logic into a Lua script here** (a script that runs inside Redis). In a cluster, a script's keys must be in one slot. Price, stock and promotions belong to each product and are shared by all carts. So they cannot be in the cart's slot. A script would force you to copy catalogue data into every cart's slot.
4. **Keeping pods and cache in one zone helps little here.** The docs say primaries are spread across nodes and zones. They describe no way to fix a primary in the client's zone or to read from a copy. So "make every pod in the same zone" is not in your control (check the current docs). After pipelining, the other zone costs 2 to 3 round trips of 0.8 ms extra, about 2 ms. That is not worth losing safety for.
5. **Add a small cache inside the service** for popular data that changes slowly. Promotion rules and size charts, for example, can have a TTL of seconds. Never use it to decide the price at payment.
6. **Guardrail.** Alert when round trips per request (counted from spans) pass a set number.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Pipeline per stage | 14 round trips down to about 3; small code change | Stages still depend on each other; failures arrive as many task errors |
| Reshape into a per-cart hash | Fewer keys, one read | Data must be moved; saved price needs a check at checkout |
| Lua script | One round trip | Fails with per-product keys in a cluster; blocks the shard while it runs |
| Pin to one zone | About 2 ms after pipelining | Losing the zone loses the cache and the pods together |

**Where this stops working:** if carts grow to hundreds of lines, pipelining becomes a burst of hundreds of commands per view. Then build a ready cart view document whenever the cart changes, and read it in one call.

**Edge cases and exceptions:**

- **One command fails in a pipelined group.** `Task.WhenAll` reports the first error, but other reads may have worked. Check each task, and show part of the cart, for example without promotions, instead of failing the whole page.
- **A hash tag in the wrong place.** `cart:{id}` spreads carts across slots. But a typing mistake such as `{cart}:id` puts every cart in one slot and one shard. Add a test that checks carts fall in many slots.

#### Follow-up question and quick answer

> **Follow-up:** Why not run a cache without zone redundancy in the pods' zone? Then switch to another zone's cache if that zone fails?
>
> **Quick answer:** You save about 2 ms after pipelining. In return you get a cold, empty cache exactly when you lose a zone, while the load on each remaining zone jumps by half. Keep the cache zone-redundant and work on the number of round trips.

> 🔗 **Go deeper:** [Q195. Cross-zone hops double chat delivery p99](#perf-m04/h-q195-cross-zone-hops-double-chat-delivery-p99) · [Q521. Cold cache after a zonal loss floods Azure SQL](#sa-m11/h-q521-cold-cache-after-a-zonal-loss-floods-azure-sql)

### Q94. Six billion JSON events a day versus Avro

> **Scenario.** A social platform publishes 6 billion events a day, of 400 types, to Event Hubs. Most are JSON, averaging 4.2 KB. The few teams using Avro average 0.9 KB for similar events. Throughput units, storage and compute after that grow with bytes, not events. But 120 consuming teams read JSON directly. How do you build the business case, control message formats (schemas) through a registry, and move senders and readers without a single switch day?

> **The idea:** Some costs grow with the number of bytes, not the number of events. A smaller message format saves money if you change over safely.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the platform pays for its event pipeline by size in bytes. Most teams send large text events, about four and a half times bigger than a compact binary format. Changing saves real capacity. But 120 teams read these events with their own code. A careless format change breaks them all at once.

**The everyday analogy:** a post office at Diwali charges each sender by weight or by number of parcels, whichever is higher. Families sending sweets in heavy gift boxes pay by weight. Once they change to flat packs, the charge per parcel becomes the bill. Making packs lighter saves nothing more.

Where the analogy is not true: anyone can open a flat pack. But an Avro event cannot be read without its schema (the description of its fields). So the "opening instructions", kept in the registry, become part of every delivery.

#### Architectural answer

**1. Root cause / core challenge**

Do the maths first. It shows how much you can gain, and the limit.

- **Bytes:** 6 billion × 4.2 KB = about 25 TB a day, or about **290 MB/s** on average. In Avro (a compact binary format), at 0.9 KB, that falls to about 5.4 TB a day, or **63 MB/s**.
- **Events:** 6 billion ÷ 86,400 = about **69,000 events a second**.

Microsoft Learn says a Standard throughput unit (TU) is up to 1 MB/s **or** 1,000 events/s of incoming data, **whichever comes first**. So:

| | Ingress TUs by bytes | Ingress TUs by events |
|---|---|---|
| JSON today | about 290 | about 70 |
| Avro | about 63 | about 70 |

Today the bytes set the limit. After the change, the **number of events** sets the limit, at about 70. So the capacity saving is about 76%, not the 79% that the size ratio suggests.

- All these numbers are averages. Size for peak with your own peak-to-average ratio.
- A Standard namespace has a maximum of 40 TUs. So this system already uses many namespaces, or runs on Premium or Dedicated. The saving then shows as fewer processing or capacity units.

The 4.2 KB is not only the format. JSON repeats field names in every event, and events include whole objects. Part of Avro's gain is binary encoding. Part is strict schemas that remove unused fields.

The real limit is the **120 teams that read the events**. Each one reads raw JSON with its own code. So the data format is a hidden agreement with 120 parties.

**2. Production architectural fix**

1. **Make the case with cost per unit.** Use cost per million events and cost per TB stored, for each stage. The stages are incoming capacity, retention and capture storage, and consumer CPU for reading. Measure reading CPU on a sample of consumers. Reading binary data with a known schema is usually cheaper than reading JSON. But measure it; do not assume. Show three numbers to the funding meeting:
   - the yearly saving rate at today's volume
   - the saving at next year's forecast
   - the one-time cost of the change, in team-weeks
2. **Take the easy gain first.** The Event Hubs Kafka overview says producers can use gzip compression on Premium and Dedicated. JSON with repeated field names compresses well. So compression can cut bytes within weeks, while the format change goes on. Check in the current docs how compressed bytes count against capacity before you count the saving.
3. **Control it through Schema Registry** (a store of schemas).
   - It is supported on Standard, Premium and Dedicated. It puts schemas into schema groups with their own access rules.
   - Learn lists Avro, JSON Schema and Protobuf formats. But **schema changes with compatibility checks are supported for Avro only**.

   So the standard says:
   - Every event type registers a schema before production use. JSON teams start with JSON Schema to check their data.
   - New and high-volume types use Avro, with **Backward** compatibility (new readers can read old data) on the group.
   - The producing area owns the schema group. The platform team owns the registry, the serialiser libraries and the build check.
4. **Change without one big switch day.** Change the readers first:
   - The platform team provides one reading (deserialiser) package per programming language. It reads the content-type header and reads either JSON or Avro (with a registry schema ID) into the same object.
   - Consumers start using the package. This takes the longest, so track progress for each event type.
   - When every registered consumer of an event type uses the package (consumer groups are visible on the hub), that type's producer changes to Avro. Its consumers notice nothing.
   - Order the work by size: the top 20 event types are probably most of the 25 TB.
5. **Measure success** as bytes per event, and TU or PU count per namespace. Report monthly to the funding meeting, with a target date for the top 20 types.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Compression only | Done in weeks; no consumer change | CPU on producers and consumers; does not fix oversized data |
| Avro plus registry | About 76% less capacity; checks on schema changes | 120 consumers adopt a library; you depend on the registry |
| Protobuf | Compact, strong tools | No compatibility checks in the registry today |
| Stay on JSON with JSON Schema | Data checking, no format change | Bytes stay high |

**Where this stops working:** once the event count sets the limit at about 70 TUs, saving more bytes gains nothing in incoming capacity. After that, you need fewer events (send in batches or drop low-value types), not smaller ones.

**Edge cases and exceptions:**

- **New Avro fields need default values.** With Backward compatibility, a new field with no default cannot be read from old data. So the registry rejects the schema. Make "every new field has a default" an automatic check.
- **Replays go back in time.** A consumer may rewind to the start of retention, or read Capture files. It will find JSON events long after the producer changed. Keep the two-format reader until the last JSON event has left retention. For archives, keep it for ever.
- **Readers you cannot see.** Teams that read captured files straight from storage do not show as consumer groups. Check storage access logs before you say an event type is fully moved.

#### Follow-up question and quick answer

> **Follow-up:** The registry is now on the path of every producer and consumer. What happens if it is down?
>
> **Quick answer:** The libraries keep schemas in memory by ID. So normal traffic keeps flowing with saved schemas. Only a new schema version, or a newly started consumer that sees an unknown ID, needs the registry. Test this failure: start a consumer with the registry blocked. Check that it fails with a clear error and does not skip events.

> 🔗 **Go deeper:** [Schema registries: a bouncer at the door](#messaging-schemas/h-schema-registries-a-bouncer-at-the-door) · [Serialisation formats](#messaging-schemas/h-serialisation-formats) · [Q91. Two-megabyte feed pages on 3G networks](#perf-m02/h-q91-two-megabyte-feed-pages-on-3g-networks)

### Q95. Copybook to JSON conversion caps mainframe throughput

> **Scenario.** A bank's mainframe publishes transactions over IBM MQ in EBCDIC copybook format (an old mainframe format). A central integration layer converts each one to JSON before cloud services use it. The layer adds 45 ms at p99 and can handle at most 6,000 messages a second. The year-end batch peaks at 9,000, so the backlog runs into the morning online hours. Do you make the layer bigger, convert nearer to the users of the data, move to change data capture, or pass the binary data through? Who owns the standard format?

> **The idea:** A central converter can become the narrowest point in the pipeline. When work arrives faster than it converts, the backlog keeps growing.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank's mainframe sends transactions in an old record format. One central team converts every message before anyone else can use it. At year end, the converter cannot keep up. A backlog builds overnight, and online banking starts the morning behind. The question is whether to make the converter bigger or stop needing it.

**The everyday analogy:** think of an embassy where every foreign letter goes to one translation desk. The clerk signs a record book after each letter before picking up the next. In busy season the queue reaches the street.

Where the analogy is not true: a human translator really is slow for each letter. Converting a record takes microseconds. So here the queue comes from the signing (saving after each message), not from the translating.

#### Architectural answer

**1. Root cause / core challenge**

A copybook is the file that describes the layout of a mainframe record. The backlog maths is simple:

- The peak is 9,000 a second and the limit is 6,000.
- So the queue grows by 3,000 messages a second, which is **10.8 million an hour**.
- A three-hour peak (illustrative) leaves 32 million messages.
- After the peak, the converters clear it only with their spare capacity. So the backlog continues into the morning.

Turning EBCDIC (mainframe text code) and packed decimals (a compact number format) into JSON costs microseconds of CPU, not 45 ms. A limit of 6,000 a second with a p99 of 45 ms points to something else:

- **A commit for every message.** Each get, convert and put runs as its own transaction. So the converters are limited by MQ (message queue) save round trips, not by converting.
- **Order forced into a few consumers.** "Keep order" is often done with a single consumer per queue. But the real need is order **for each account**.
- **A general mapping engine** that builds a middle data model for every message.

Little's law: 6,000 a second × 45 ms is only about 270 messages in progress. The limit is the number of things done at once.

**How to prove it:** look at CPU on the converters at peak (probably low). Compare it with MQ commit counts and the number of active consumers per queue. Then measure one instance in detail at full rate.

The deeper problem is **ownership**. A central team owns the translation of data it does not understand. Every new field needs a ticket to them. Every consumer gets the same JSON, whether it needs 10 fields or 400.

**2. Production architectural fix**

1. **Before this year end: remove the bottleneck in the converters.**
   - Save in batches, for example every 100 messages or 50 ms, whichever comes first (illustrative).
   - Split the work by account key across many consumers. Order is then kept for each account, and more work runs at once.
   - Load test at 12,000 a second: the 9,000 peak plus a third spare.
   - This is cheap, keeps the current message format, and does not change the mainframe.
2. **Next: convert in each consumer's own area, and stop converting centrally.**
   - Publish the raw record to an Event Hubs topic, with headers for the copybook name and version.
   - The platform provides a decoding library generated from the copybook. So each consumer decodes only the fields it needs.
   - Less data travels too, because packed binary is smaller than JSON.
   - The central layer just passes messages through. It is easy to add copies of it, because it does no work on each field.
3. **To copy state, use change data capture (CDC).**
   - Some consumers only want "the latest balance or transaction state". Feed them from log-based CDC on the mainframe database instead of MQ messages.
   - That suits read models.
   - It does not suit consumers that need business events with a meaning, such as "payment rejected because of limit". Keep MQ for those.
4. **The business area owns the standard format.**
   - The core banking team owns the mapping from copybook to schema, as a versioned schema in the registry.
   - The integration platform team owns the pass-through link, the decoder generator and the speed target.
   - The architecture board owns this rule: no central team transforms another area's data.
5. **Measure:**
   - Set a target for total delay, from putting on MQ to the consumer saving it. For example, 99% under 5 s at 12,000 a second (illustrative).
   - Every autumn, add a year-end readiness load test that must pass before release.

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
| Fix commits and partitioning | Fast; probably passes 9,000 | The central team still owns every field |
| Decode at consumers | Removes the central bottleneck and its backlog | Every consumer team uses a library; copybook changes need versions |
| Log-based CDC | No MQ sending needed; good for read models | Loses the business meaning; check the CDC product and its MIPS cost |
| Scale the tier only | No design change | Pays for more of a design limited by work at once |

**Where this stops working:** some consumers need business events that join several records, such as a whole payment with its account entries. Neither raw records nor CDC rows carry these. Then the mainframe or a business service must publish proper events, and conversion stays with that business area.

**Edge cases and exceptions:**

- **A busy account limits its own partition.** Order per account means one account's messages go to one consumer. So a large company account at year end runs at one consumer's speed. Split it by sub-account or payment run, where the business confirms order is not needed between them.
- **A failed batch runs again as a whole.** Saving every 100 messages means a crash in the middle sends up to 100 again. Consumers must be idempotent (safe to repeat) on the transaction ID before you make batches bigger.
- **Copybooks with changing layouts.** `REDEFINES` and `OCCURS DEPENDING ON` make the layout differ between records. Text code pages also differ between systems. The generated decoder must handle both. Test it against saved correct examples from real mainframe data.

#### Follow-up question and quick answer

> **Follow-up:** How do you stop a mainframe copybook change from breaking 30 consumers on the first night?
>
> **Quick answer:** Every copybook version is registered before release. The pass-through link refuses (and sets aside) any record whose header names a version that is not registered. Consumers run a contract test (checks the agreed format) in their build pipeline against the newest version. The mainframe change cannot go live until this test passes for every registered consumer.

> 🔗 **Go deeper:** [Q60. Checkout waits on an on-premises ERP six times](#perf-m02/h-q60-checkout-waits-on-an-on-premises-erp-six-times) · [Versioning strategies](#messaging-schemas/h-versioning-strategies)

### Q96. One central gateway for 900 APIs including gRPC

> **Scenario.** A global shop group's architecture board wants all 900 APIs, including calls between internal services, to go through one API Management system for rules and reporting. Tests show the gateway adds 6 to 9 ms at p99 for each pass. The stock teams' gRPC streaming services also break, because the chosen v2 tier does not support gRPC APIs. Which traffic belongs on the central gateway, and which on a mesh or direct path? How do you write that as a standard?

> **The idea:** A central gateway adds delay every time a request passes through it. Use it where you need its rules, not on every internal call.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the architecture board wants every API call to go through one central gateway, so it can see and control everything. This includes calls between the company's own services. Each pass adds several milliseconds. A checkout passes it several times. Some streaming services cannot pass through it at all. The goal is to see and control, without making every journey slower.

**The everyday analogy:** a cricket ground makes fans go through entry gates at the main door. That is right: tickets, bag checks, counting. Now imagine making players and ground staff use the same gates every time they walk from the changing room to the practice area. And the big pitch roller does not fit through at all.

Where the analogy is not true: guards inside the ground can still see the players. In software, traffic that skips the gateway cannot be seen, unless every service sends traces.

#### Architectural answer

**1. Root cause / core challenge**

The board is solving a control problem (one place for rules and reports) by putting everything on one data path. The delay grows with the number of calls in a chain:

- A checkout that passes five internal services pays the gateway five times: 30 to 45 ms of p99, before any work.
- At peak, the gateway must also be sized for all internal (east-west) calls, which are several times the number of outside (north-south) calls.
- Internal calls through one shared gateway mean one failure can affect every journey.

The gRPC failure is a support limit, not a tuning problem. Microsoft Learn's gRPC page says:

- gRPC APIs are supported in the **self-hosted gateway**.
- They are also supported, in preview, in the managed gateway of **classic-tier** instances created from January 2026.
- gRPC APIs **are not currently supported in the v2 tiers** at all.

So the streaming inventory services cannot be put behind the chosen v2 gateway as gRPC APIs.

**How to prove the cost:** trace a sample of journeys and count gateway spans per request. Multiply by the measured p99 of 6 to 9 ms per pass. Compare with each journey's time budget.

**2. Production architectural fix**

1. **Write the standard as a rule for each type of traffic:**

| Traffic class | Path | Why |
|---|---|---|
| Outside: public, partner, mobile | Central API Management | Products, keys, quotas, charging and developer portal |
| Between business areas, request and reply | API Management **only** if it needs a product or quota; otherwise direct | At most one gateway pass per journey |
| Within one area, service to service | Direct, or mesh, with mTLS and workload identity | The gateway adds no rule the platform does not already give |
| gRPC streaming | Direct or mesh; self-hosted gateway only if API Management rules are truly needed | v2 tiers do not support gRPC APIs |

   Here mTLS means both sides prove who they are, and workload identity means each service has its own identity.

2. **Add a limit on passes.** Each journey may pass the central gateway once, at the edge. An exception needs the architecture forum's approval, with the effect on the time budget stated.
3. **Get the reports another way.** The board wants the gateway mainly to know "who calls what, how often and how fast".
   - OpenTelemetry traces and metrics from every service, with standard labels (caller, API, version, status), give the same map of dependencies and p99 per API.
   - They also cover calls that never touch a gateway.
   - Publish an internal API list from the API descriptions in source control, not from gateway traffic.
4. **Apply the same rules without a central pass:**
   - Sign-in checks: each service checks tokens with a shared library.
   - Rate limits: limiters inside services, or mesh rules.
   - Required fields, versions and retiring old APIs: check the OpenAPI and `.proto` files against the standard in the build pipeline.
5. **For the inventory streams:**
   - Run them directly over HTTP/2 with mTLS, behind an internal load balancer that supports long-lived HTTP/2 connections.
   - If partners must use them with API Management rules, use the self-hosted gateway. The overview page lists it for the Developer and Premium tiers. Check which tiers you have.
6. **Decide ownership and measure.**
   - The architecture board owns the standard and the list of exceptions.
   - The platform team owns gateway capacity and the basic monitoring data.
   - Every quarter, report gateway passes per journey and gateway cost per million outside calls.
   - Success means internal calls through the central gateway fall towards zero, and no journey loses its p99 budget to gateway passes.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Everything through API Management | One place for rules; simple to explain | 6 to 9 ms p99 per pass; one failure affects all; gRPC streams not supported on v2 |
| Gateway at the edge only, plus monitoring data | Time budget kept; smaller gateway | Rules spread across libraries and build checks; needs a strong platform team |
| Mesh for east-west | The same mTLS and traffic rules everywhere | A proxy cost on each step, and a mesh to run |

**Where this stops working:** some internal APIs may be sold, or charged per call between business units, with agreed quotas. Then gateway products and keys are worth the extra pass. Put only those APIs on the gateway, not everything.

**Edge cases and exceptions:**

- **Long-lived HTTP/2 connections defeat network-level (L4) balancing.** An L4 load balancer spreads connections, not requests. So a gRPC client stays on one pod for hours. Balance on the client side or use an application-level (L7) proxy, and set a maximum connection age on the servers.
- **The same API with two kinds of user.** Say an internal API is later sold to a partner. It needs both paths to the same backend: a gateway route for the partner, and a direct route internally. Sort by who calls, not by API.

#### Follow-up question and quick answer

> **Follow-up:** Security says direct internal calls cannot be seen. What do you give them?
>
> **Quick answer:** Give an identity for each service on every call. Add network rules that block traffic between namespaces by default. Add traces that record who called. This gives security a who-called-whom record for all traffic. A gateway cannot do that, because it sees only what passes through it. Add an alert for any new link between services that is not in the list.

> 🔗 **Go deeper:** [What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do) · [Q486. Where gRPC pays across 40 JSON services](#sa-m10/h-q486-where-grpc-pays-across-40-json-services) · [API gateway vs BFF vs service mesh](#dp-cheatsheet/h-api-gateway-vs-bff-vs-service-mesh)

> **Mini-challenge:** A grocery app's basket screen makes four API calls one after another to an origin server 150 ms away. A proxy closes idle connections after 5 s. So every call opens a new TCP connection and does a full TLS 1.2 handshake. Each call also makes 12 Redis reads one by one, at 1 ms each. The team plans a faster Redis tier that halves read time. Estimate what the plan saves, and say what you would do first.

<details><summary>Answer</summary>

Count the round trips.

- A call on a new connection pays for TCP (one round trip), the TLS 1.2 handshake (two) and the request itself (one).
- That is 4 × 150 = 600 ms. So four calls take 2,400 ms ([Q90](#perf-m02/h-q90-six-cold-tls-connections-per-mobile-checkout)).
- Redis costs 4 × 12 × 1 = 48 ms. Halving it saves 24 ms, 1% of the screen time.

Reuse the connection instead.

- One new connection, then three calls on it at one round trip each: 600 + 3 × 150 = 1,050 ms.
- That saves 1,350 ms, more than 50 times the Redis plan.

Then:

- End TLS 1.3 at a nearby edge location, and keep HTTP/2 connections open longer than the shopper's pauses. The other round trips get shorter too.
- Pipeline Redis by dependency stage: about three stages instead of 12 waits in a row, 4 × 3 × 1 = 12 ms ([Q93](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view)).
- Finally, ask whether the four calls should be one.

</details>

## Cascading failures, metastable states and hot-path isolation (Q97–Q104)

### Q97. Feed outage that outlived its 90-second trigger

> **Scenario.** A social app's feed cache restarted and was down for 90 s. After that, the feed did not recover. Client retries and an empty cache kept the timeline database at 100% CPU. Load stayed at three times normal. The feed stayed poor for two hours, until evening traffic fell. Which feedback loop kept the system in this metastable state (stuck bad state) after the first cause was gone? How do you break it during the incident? What design changes make it recover by itself next time?

> **The idea:** Sometimes a system stays broken after the cause is gone. Retries and empty caches keep the load high until you break the loop.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the feed's cache was off for only a minute and a half. But the feed stayed broken for two hours. The failure kept itself going. Retries and an empty cache overloaded the database. The overloaded database then stopped the cache from filling. Users saw a broken feed long after the first fault was fixed.

**The everyday analogy:** a busy restaurant kitchen spills all its ready-made sauces. Every dish is now cooked from nothing. Orders run late. Waiters cancel and send again orders that are 20 minutes old. Worse, the cooks throw away each half-made sauce from a cancelled order instead of keeping it for the next one. So the stock of sauce never builds up until the dining room empties.

Where the analogy is not true: diners go home in the end. Apps retry automatically within seconds. So software never gets a quiet moment unless you create one.

#### Architectural answer

**1. Root cause / core challenge**

This is a **metastable failure**: the cause is gone, but the system stays broken. The trigger, a 90-second cache restart, was over. A loop kept the system in a bad state that held itself in place. Two loops fed each other.

- **The empty cache loop.**
  - Say the cache answers 95% of reads (illustrative). Then the database gets 5% of reads.
  - An empty cache sends it 100%, which is 20 times its normal read load.
  - The database is overloaded, so queries take longer than the client's timeout.
  - Here is the trap: the cache fills only when a database read **succeeds**. Reads that time out never fill it.
  - So the hit ratio cannot rise, and the database stays overloaded.
- **The retry loop.** The app retries each timed-out request, and often a middle layer retries too. The database does work for requests whose callers have left. **Goodput** (useful completed work) falls, while the load stays at three times normal.

The system recovered only when evening traffic fell low enough for the database to finish requests within the timeout. Then the cache began to fill, and both loops stopped.

**How to prove it:**

- On one timeline, chart these. Cache hit ratio and database CPU. Share of database queries that finish after the client's deadline. Retries as a share of requests (from the `Retry-Attempt` header or your own header).
- The sign is a flat, low hit ratio and a retry share far above normal, long after the cache was healthy again.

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

- With a full cache: the database sees 1,000 × 5% = 50 reads a second.
- With an empty cache, first tries only: 1,000 reads a second, 20 times normal.
- Add retries until the load reaches the scenario's three times normal: about 3,000 reads a second.
- Say the database can complete only about 400 reads a second (illustrative). Then 2,600 tries a second wait or fail.
- Waiting pushes most of those 400 past the client timeout. So their results are thrown away, not cached, and the hit ratio hardly moves.

**2. Production architectural fix**

**During the incident: bring the load below capacity, then let the cache fill.**

1. **Cut retries.** Turn client retries off with a remote settings change. Make the server answer `503` with `Retry-After` and growing, random waits.
2. **Accept only what the database can finish.** Put a limit on requests at once in front of the database, about at its full point. Reject the rest at once; do not queue them. Fast rejection is what lets the accepted requests succeed.
3. **Serve simpler feeds.** Return an old feed or a "top posts" feed from a separate small cache, so users see something.
4. **Fill the cache on purpose.** A background job loads the timelines of the most active users, at a rate the database can keep up.

**Afterwards: make the system recover by itself.**

1. **Retry budgets.** Retries may be at most about 10% of requests for each client and service (illustrative). Retry at one layer only, the edge, never at every step.
2. **Fill the cache even if the caller leaves.** Once a database read starts, let it finish and fill the cache, even if the caller has timed out. Join identical misses (request coalescing), so 1,000 misses on one key make one query.
3. **Do not lose the cache on restart.** Use a replicated cache with failover, so a node restart does not empty it. Before a planned restart, fill the replacement first.
4. **Do recent work first.** Under overload, drop requests that have waited longer than their caller's deadline, or serve the newest first. Then the database works only on requests someone is still waiting for.
5. **Test recovery, not only failure.** Hold a practice day at peak traffic. Remove the cache for 90 s. Check that p99 and hit ratio return to normal within an agreed time, for example 10 minutes (illustrative). Make this a condition for releasing the feed.

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Retry budget | Removes the extra load from retries | Users see some short failures |
| Database admission limit | Useful work stays high under overload | Visible errors for the refused share |
| Fill when done, plus coalescing | Cache fills even while callers time out | Database does some work nobody waits for, once per key |
| Replicated cache | No empty cache when a node is lost | About double the cache memory |

**Where this stops working:** the database may not cope even with the cache-filling load at normal peak. Then recovery needs more capacity, or a saved copy made earlier. Restore the timelines from that saved copy instead of building them again from the database.

**Edge cases and exceptions:**

- **Everything expires at once.** Items cached during recovery all expire at the same moment, one TTL later. This causes a second wave of misses. Add random jitter (a small variation) to TTLs for items loaded in bulk.
- **Apps you cannot change.** Old app versions may ignore remote settings and keep retrying hard. Server-side limits and `Retry-After` must protect you even from apps you cannot update.
- **Caching the failure.** Fill-when-done can save an error, or an empty timeline that came from a timed-out service. Cache only good results. Give a real empty result (a brand-new user) a short TTL.

#### Follow-up question and quick answer

> **Follow-up:** How do you know, before the next incident, if the system can get stuck like this at today's traffic?
>
> **Quick answer:** Find the load at which an empty cache can still fill. In a load test environment, replay traffic at 50%, 75% and 100% of peak against an empty cache, and record the recovery time for each. If recovery fails above some level, that level is your danger zone. Keep peak traffic below it, or add capacity and fixes until it is above peak.

> 🔗 **Go deeper:** [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm) · [Q521. Cold cache after a zonal loss floods Azure SQL](#sa-m11/h-q521-cold-cache-after-a-zonal-loss-floods-azure-sql) · [Q79. Mobile send timeouts below server p99 double write load](#perf-m02/h-q79-mobile-send-timeouts-below-server-p99-double-write-load)

### Q98. Recommendations deploy drags checkout to 4 seconds

> **Scenario.** A marketplace's product pages, checkout, recommendations and analytics share one AKS node pool, one Azure Managed Redis and one database cluster. A new recommendations model ships with a costly feature lookup. Redis CPU reaches 95%, and checkout p99 rises from 300 ms to 4 s on a normal weekday. Which shared resources do you split to protect the money-making path? Do you move to cells or dedicated pools, and how do you justify the extra cost?

> **The idea:** A shared resource that is nearly full slows everyone who uses it. Separate the important path from work that can wait.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a new recommendations feature made one shared cache very busy. Checkout uses the same cache, and it slowed from a third of a second to four seconds. Nothing in checkout was broken. It was waiting in a queue behind other work. A slow checkout means lost baskets. So the question is how much separation the money path needs.

**The everyday analogy:** a railway station has one ticket window. A commuter needs one ticket for a train leaving in two minutes. But a tour group ahead is buying 200 tickets one by one. The commuter's purchase is tiny, but the wait is not.

Where the analogy is not true: a station manager can wave the commuter to the front. Redis has no priority lane and no limit per client. So a separate window is the only reliable fix.

#### Architectural answer

**1. Root cause / core challenge**

A shared resource that is nearly full makes **every** caller wait, however important. Think of the M/M/1 queue model (one server): waiting grows with ρ ÷ (1 − ρ), where ρ is how busy it is.

- At 50% busy, that value is 1.
- At 95%, it is 19.

Checkout's few Redis calls each waited behind the recommendations model's feature lookups (reads of model input data). A few milliseconds per call became hundreds. Checkout's retries and timeouts did the rest.

The deploy was not the real failure. The failure is that nothing stopped one workload's cost from adding to another's delay:

- Redis has no quota per client. So the only way to separate workloads is to give each its own capacity.
- The shared node pool lets recommendations pods compete for CPU on the same machines as checkout.
- The shared database lets heavy analytics queries take memory cache (buffer pool) and disk capacity away from checkout.

**How to prove it:**

- Put Redis CPU and server latency on one timeline with the recommendations release.
- Check checkout's traces: Redis span time rises from about 1 ms to hundreds.
- Count commands per second by key prefix. This shows the load comes from the feature lookup.

**2. Production architectural fix**

1. **Stop the harm now.** Roll back, or turn off with a flag, the new model's feature lookup. Recommendations uses the previous model or a ready-made "popular" list. Checkout recovers within minutes.
2. **Separate by importance, starting with the resource that failed.**
   - **Redis:** give checkout and cart their own Azure Managed Redis instance, sized for checkout peak with spare room. Recommendations features move to their own instance or a proper feature store. Analytics gets none.
   - **Node pools:** create a separate pool for checkout with a taint (a mark that keeps other pods out). Add matching tolerations and node affinity on checkout pods. Give every pod resource requests that match real use, so recommendations cannot take CPU from checkout on a shared node. Recommendations and analytics share a "best effort" pool.
   - **Database:** move analytics reads to a replica (copy) or the analytics store. Give recommendations its own read path. Checkout keeps the primary.
3. **Cells or separate pools?** They solve different problems.
   - **Separate pools and instances by importance** stop workloads from disturbing **each other**. That is today's problem.
   - **Cells** are full copies of the system, each serving a share of customers. They limit the damage of a bad release or bad data **within** one workload.

   Separate by importance now. Think about cells for checkout later, if a bad checkout release is the next risk.
4. **Guardrails.**
   - Check releases with a canary (small trial): recommendations goes to 5% of traffic. It rolls back automatically if Redis CPU on its instance passes 70% or checkout's p99 target is being used up fast (illustrative limits).
   - Every new model must state its expected Redis operations per request in the design review.
   - Alert when a shared resource is above 70% used, not at 95%.

**Justifying the cost.** Put it in words the architecture forum uses:

- Cost of separation: one more Redis instance plus a separate node pool, at a monthly cost the FinOps (cloud cost) team can give.
- Cost of disturbance: minutes of slow checkout per year × revenue per minute × the lost sales at a p99 of 4 s. Take the lost sales figure from your own experiments, not from industry numbers.
- If one incident like this costs more than a year of separation, the decision is easy. Record it as an ADR (decision record), with the incident as proof.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Dedicated Redis for checkout | Removes the failure that happened | A second instance to run and pay for; data both need must be copied or read from two places |
| Dedicated node pool | No CPU competition for checkout | Machines are packed less well; more idle spare room |
| Analytics off the primary | Protects checkout's disk use | Analytics reads slightly old data |
| Cells | Limits damage from a release | Much more infrastructure and routing; does not fix sharing between workloads |

**Where this stops working:** if checkout itself is the heavy user of the shared resource, separating only moves the queue. Then reduce checkout's own demand, with fewer calls or a cheaper data shape, or make its own instance bigger.

**Edge cases and exceptions:**

- **Shared parts you did not list.** Checkout may still share cluster DNS, the entry controller and outgoing network ports (SNAT) with recommendations. Follow checkout's trace step by step and list every shared part, not only the three that failed.
- **A 5% trial hides the cost.** On its own instance, recommendations at 5% will not push Redis near 70%. So judge by cost per request (operations per page view), scaled up to full traffic, not by raw CPU.

#### Follow-up question and quick answer

> **Follow-up:** Product says the new model raises sales by 2%. Can it share checkout's Redis if it is that valuable?
>
> **Quick answer:** Value does not change queue maths. The model can have as much capacity as its value pays for, on its own instance, with a budget for operations per request. What it cannot have is the power to raise checkout's latency.

> 🔗 **Go deeper:** [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform) · [Q241. Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards)

### Q99. Two regions at 65 percent cannot absorb each other

> **Scenario.** A payment gateway runs active-active in two Azure regions, each at 65% CPU at peak, handling 14,000 TPS. In a regional incident, all traffic moves to the other region, which then needs 130% of its capacity. Autoscaling takes eight minutes to add nodes. The other region fails too, so one region's problem becomes a full outage. How do you plan capacity for failover, what do you drop in the first minutes, and how do you test it without risking production?

> **The idea:** If one region fails, the other must take all its traffic. Plan that spare capacity before the failure.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the payment gateway runs in two regions, so that it can survive losing one. But each region is too full to take the other's traffic. When one region failed, the other was overloaded within seconds and failed too. Adding servers takes eight minutes, which is far too slow to help.

**The everyday analogy:** a city has two hospital emergency rooms, each about two-thirds full on a busy night. One closes after a power cut, and every ambulance goes to the other. It now needs a third more beds than it has. Calling in staff who are off duty takes hours. A good entry desk sends small injuries to a clinic, so that heart patients still get a bed.

Where the analogy is not true: patients do not come back every few seconds when made to wait. Payment apps retry. So overload adds more arrivals, instead of only making the queue longer.

#### Architectural answer

**1. Root cause / core challenge**

Each region handles 7,000 TPS at 65% CPU. So each region's maximum is about 7,000 ÷ 0.65 = **10,800 TPS**. The remaining region received 14,000.

Above 100%:

- queues grow without end
- latency passes every timeout
- clients retry
- the load rises above 14,000

The remaining region did not just slow down. It collapsed.

Eight minutes of autoscaling could never save it. For eight minutes the region ran at 130%. The cluster autoscaler adds machines only after pods are waiting.

Microsoft Learn also says a node pool can wait up to 30 minutes after failed attempts to scale up. When a whole region fails, every other customer is also moving to the remaining region. So its capacity is in high demand exactly then.

The design fault: **active-active (both regions serving) was sized to be efficient, not to survive losing a region.** Two regions at 65% are not resilient. They are two single points of failure.

**2. Production architectural fix**

1. **Size for N−1** (enough even with one region lost).
   - Choose a target use for the remaining region, for example 80% (illustrative).
   - Each region then needs 14,000 ÷ 0.8 = **17,500 TPS** of capacity.
   - So each runs at 40% normally.
   - That is about 60% more capacity than today.
2. **Or add a third region.**
   - Each region handles about 4,700 TPS.
   - If one is lost, each remaining region takes 7,000, which needs 8,750 TPS of capacity.
   - Total capacity is 26,250 TPS, compared with 35,000 for two regions sized for N−1.
   - That is a quarter less, if your data and data location rules allow three regions.
3. **Keep the capacity; do not just hope for it.**
   - Keep the N−1 number of machines **running**: set the node pool minimum to that level during busy business times.
   - Use AKS capacity reservation groups on the node pools for the extra spare room. Then the machines are sure to be there when you scale.
   - Run low-priority placeholder pods that real pods can push out at once.
4. **Shed in the first minutes.** Do it at the edge, by importance, automatically:
   - Keep authorisations (approvals) and captures (taking the money) for card and online payments.
   - Delay refunds, settlement file creation, merchant reports and balance checks. Queue them with a deadline, or return `503` with `Retry-After`.
   - Limit requests at once for each merchant, so one big merchant's retries cannot take all the spare room.
   - The remaining region's entry control limits accepted TPS to its tested maximum and rejects the rest quickly. Rejecting 10% means a bad hour. Collapse means a full outage.
5. **Move traffic gradually where you can.** When the failure is a slow worsening, not a sudden loss, move traffic in steps using weighted routing.
6. **Test without risking production.**
   - **Load test** one region at 14,000 TPS plus a surge of retries, until it holds at 80%. Use Azure Load Testing in a copy close to production.
   - **Practice day in production at low traffic:** move traffic from one region to the other in 10% steps. Watch p99 and the error budget, with a stop rule agreed before. Repeat at higher traffic each quarter as confidence grows.
   - **Fault injection** (causing failures on purpose) with Chaos Studio on a pair of test regions: stop one region's entry point. Check that shedding starts and the other region stays within its target.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Two regions at 40% | Survives losing a region | About 60% more capacity than today |
| Three regions at about 53% | Survives losing a region with less spare | Data copied three ways, location rules and more operations |
| Reservations and overprovisioning | Fast capacity that is sure to be there | You pay for reserved capacity whether used or not |
| Shedding at the edge | Payments keep flowing | Some merchants see less important services delayed |

**Where this stops working:** if payment data must be written to the other region before confirming, losing a region also changes how writes work. Then the remaining region's latency changes too. The capacity plan must then be tested with the database in its failed-over state, not only the servers.

**Edge cases and exceptions:**

- **Regional CPU quota.** Capacity on paper does not help if the subscription's regional limit (quota) stops the scale-up. Raise quotas in both regions to the N−1 level before you need them.
- **Half-broken and switching back and forth.** A region that is slow but passes health checks keeps its traffic. Or traffic jumps between the regions again and again. Switch based on service measures such as error rate and p99. Add a delay before switching back, so it does not flip within minutes.
- **Clients that do not follow.** Merchants that cache DNS for a long time, or use fixed IP addresses, keep sending to the dead region. Keep DNS TTLs short, and test the switch with real merchant systems, not only test clients.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why it should pay for 60% more capacity that sits unused 364 days a year.
>
> **Quick answer:** It is not wasted. It is the difference between a problem in one region and a full outage. Put a price on one full outage, including fines, reports to the payment network and lost payments. Compare it with a year of spare capacity. Then offer the three-region design or reservations as a cheaper way to get the same survival.

> 🔗 **Go deeper:** [Q176. Losing one zone overloads the other two](#perf-m04/h-q176-losing-one-zone-overloads-the-other-two) · [Q181. Region evacuation capacity that was never funded](#perf-m04/h-q181-region-evacuation-capacity-that-was-never-funded) · [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days)

### Q100. One group chat crashes every message worker

> **Scenario.** A messaging app with 120 million users processes messages with a shared group of 400 workers. A broken message in a group chat of 500,000 members crashes any worker that handles it. It is delivered again to the next worker, and within 12 minutes nobody receives messages. How do you use cells or shuffle sharding (give each customer a different small mix of servers) to limit the damage? How many users would each design expose to one bad chat? How do you set the poison message aside?

> **The idea:** One bad message can crash every worker it reaches. Limit which workers can get it, so only a few users are affected.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** one broken message in a very big group chat crashes any server that tries to deliver it. Then it is given to the next server, which also crashes. Within twelve minutes, nobody in the app gets any messages. The fix: make sure one bad chat can only ever reach a few servers, and set it aside automatically.

**The everyday analogy:** at an airport, a bag with a broken strap jams any luggage belt it goes on. Workers keep moving it to the next belt to "try again". Soon every belt has stopped and every flight's bags are stuck. Instead, give each flight two fixed belts out of many. Then a jamming bag can stop only its own two.

Where the analogy is not true: everyone can see a jammed belt. But a crashed worker records nothing. So the worker must write "attempt started" before it touches the message.

#### Architectural answer

**1. Root cause / core challenge**

A poison message is one that crashes whoever processes it. Three things combined:

- **Any worker can take any message.** So the poison message can reach all 400.
- **A crash loses the evidence.** A crashed worker never records the failure, so the broker (message system) just sends it again. On Service Bus, for example:
  - the lock expires
  - the delivery count goes up
  - the message reaches the dead-letter queue (for failed messages) only after the maximum delivery count, which Microsoft Learn says is **10 by default**

  Each try also costs a full lock time plus a worker restart.
- **A crash takes innocent messages with it.** Every message in progress on the crashed worker is sent again too. Their counts rise. The wave of restarts keeps the whole pool busy restarting, not processing.

So one bad message in one chat became an outage for the whole system.

**Worked example:** why one message reached all 400 workers.

- A group message is usually split into delivery batches (fan-out).
- Say the 500,000 members are split into batches of 1,000 (illustrative). The bad content becomes **500 poison copies**.
- Each copy can crash up to 10 workers before the default maximum delivery count moves it to the dead-letter queue.
- That is up to 5,000 crashes, against a pool of 400.
- Over 720 s, that is about seven crashes a second. This is enough to keep all 400 workers restarting all the time.

**2. Production architectural fix**

1. **Limit the damage by how you assign work.** Assign each **conversation** (not each user) to workers by a fixed rule.

   - **Cells.** Split the 400 workers into 20 cells of 20. Each conversation is mapped to one cell by a hash. One poison conversation can then take down one cell. That cell serves **5%** of conversations: about 6 million users' worth of traffic, if spread evenly (illustrative).
   - **Shuffle sharding.** Give each conversation a random pair of workers out of 400.
     - There are C(400, 2) = **79,800** possible pairs.
     - The poison conversation kills its two workers.
     - Another conversation loses both workers only if it got exactly that pair. The chance is about 1 in 79,800, or **about 1,500 users** out of 120 million (illustrative, if spread evenly).
     - Conversations that share only one worker still have the other.

```mermaid
flowchart LR
  P["Poison conversation<br/>workers 17 and 203"] --> W17["Worker 17 crashes"]
  P --> W203["Worker 203 crashes"]
  A["Conversation A<br/>workers 17 and 88"] --> W88["Worker 88 still serves"]
  B["Conversation B<br/>workers 5 and 310"] --> OK["Unaffected"]
```

   The 500,000 members of the bad group still have their other chats, which use other workers. Only the bad group is fully lost.

2. **Detect poison by conversation, not only by message.**
   - Before processing, write "attempt started, message X, conversation Y" to a fast store. A crash leaves a start with no finish.
   - Two unfinished starts for the same conversation within a short time open a **breaker for that conversation**. Its messages are set aside in a quarantine queue (a holding queue), and the workers move on.
   - As a backup, lower the broker's maximum delivery count on this queue, for example to 3.
3. **Stop bad content from crashing the process.**
   - Check messages when they arrive: size, format, depth of nesting and text encoding. Reject bad ones with an error to the sender, before the message enters the pipeline.
   - Read untrusted content in a separate step with its own memory and time limits. Then a reading failure becomes an error, not a crash.
4. **What happens to set-aside chats.**
   - The engineer on call gets an alert with the message ID and the crash details.
   - After a fix, send the set-aside messages again in order.
   - Members of that group see "delivery delayed", not silence.
5. **Prove it.** Put a fake poison message into a test system at peak load. To pass:
   - no more than two workers crash
   - the conversation is set aside within an agreed time (for example 60 s, illustrative)
   - total throughput falls by less than 1%

**3. Key trade-offs**

| Design | Exposure to one bad conversation | Cost |
|---|---|---|
| Shared pool | Every user | None, until it fails |
| 20 cells of 20 | About 5% of conversations | Uneven load between cells; busy chats need care |
| Shuffle sharding, pairs | About 1 in 79,800 fully lost | A routing table per chat; order needs one owner at a time |
| Per-conversation breaker | Stops repeated crashes | A fast store on the main path |

Order matters here. A conversation needs one active owner at a time. So the pair means "main worker plus backup", not two workers at once.

**Where this stops working:** the bad input may not belong to one conversation, for example a broken attachment type that any chat can send. Then splitting by conversation does not contain it. Checking on arrival and separating the reading step are the real defence.

**Edge cases and exceptions:**

- **Changing the pool size moves conversations.** With simple remainder (modulo) hashing, growing from 400 to 440 workers moves most conversations at once. Use consistent or rendezvous hashing, so only a small share moves. Hand over ownership cleanly to keep the order.
- **Sending again causes a second incident.** Sending twelve minutes of a 500,000-member group's messages at once hits its two workers with a burst. Limit the rate.

#### Follow-up question and quick answer

> **Follow-up:** Why not just catch every error in the worker, so nothing ever crashes?
>
> **Quick answer:** Do that too. But some failures end the process anyway. A stack overflow cannot be caught in .NET. The container system kills a pod that passes its memory limit. Even caught errors need a breaker per key, or the same message loops for ever. A containment design must assume a crash will happen.

> 🔗 **Go deeper:** [Q446. One poison message stops every mortgage pod](#sa-m09/h-q446-one-poison-message-stops-every-mortgage-pod) · [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison) · [Pattern: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps)

### Q101. A shared token service takes down 300 applications

> **Scenario.** An insurer-and-bank group's 300 applications all check user sessions with one internal token service. That service's database slowed for 20 minutes. Token issuing p99 rose to 9 s, and callers' thread pools filled. Online banking, claims and payments all failed together, although their own systems were healthy. How do you find these hidden shared dependencies across all systems? How do you set a standard for static stability (keep working when the control service fails)? Which teams fix first?

> **The idea:** A shared service on every request can take everything down with it. Callers should keep working for a while when it fails.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** 300 applications ask one internal service "is this user allowed in?" on every request. When that service slowed, every application slowed too. Online banking, claims and payments all failed together, although nothing was wrong with them. The task: find every hidden shared dependency like this, and make apps survive when one fails.

**The everyday analogy:** think of an office building where every door card swipe phones the front desk to check the badge. When the desk's phone line is bad, nobody gets through any door on any floor. Modern card readers check a signature on the card itself that cannot be faked. They need the desk only to make new cards.

Where the analogy is not true: a guard can take a badge away at once. But a token checked locally stays valid until it expires, unless you send out cancellations.

#### Architectural answer

**1. Root cause / core challenge**

A token is a signed pass that proves who you are. The token service belongs to the **control plane** (it decides who may act). But it was used as part of the **data plane** (the path of every request). Two design choices turned a slow database into a group-wide outage:

- **An online check for every request.** Each app asked the service on every call, instead of checking signed tokens itself. A p99 of 9 s in one service became a minimum of 9 s for 300 apps.
- **No separate limits or deadlines.**
  - Callers waited with no timeout or a very long one.
  - By Little's law, a pool of 200 threads (illustrative) at 9 s per call handles only about 22 calls a second.
  - So every pool filled within seconds, and unrelated requests waited behind.

The deeper company cause: nobody owned the question "what does each app depend on, and what happens when it slows?". The dependency was hidden, because it came from a shared library's default, not from a visible design choice.

**2. Production architectural fix**

1. **Find the hidden shared dependencies from data, in about four weeks.**
   - Build a map of dependencies from distributed traces (Application Insights dependency data or OpenTelemetry), network flow logs and DNS query logs.
   - Rank each item by **fan-in**: how many applications call it and wait.
   - Label every item with fan-in above a limit as a **Tier-0 shared dependency** (the most critical level). Expect identity, tokens, configuration, secrets, DNS, feature flags and service discovery.
2. **Set a "keeps working" (static stability) standard for Tier-0 dependencies.** Each dependency has an allowed outage time (for example 60 minutes, illustrative). If it is slow or down, apps must keep serving current users at least that long. In practice:
   - **Check tokens locally.** Check signed tokens against saved signing keys. For example, ASP.NET Core's JwtBearer refreshes the key information on a schedule. Between refreshes, it keeps using the keys it has (check the current docs for what happens on failure). No call for each request.
   - **Last good value for everything else.** Keep configuration, secrets and flags in a cache, and use them when the source cannot be reached.
   - **Get tokens before you need them.** Tokens between services are renewed well before they expire. Then a short outage is not noticed.
   - **Limit every call that remains.** Each waiting call to Tier-0 has a deadline of tens of milliseconds, and its own small bulkhead (separate limit). So it can never use up the app's main pool.
   - **Reduce service in levels.** If new logins fail, current sessions carry on. The security team decides, in writing and in advance, how long a session may be extended.
3. **Fix the token service itself.** Signing keys are kept in memory, so creating a token does not need the database on the main path. Its database is properly sized and separate. Its SLO is set at Tier-0, stricter than any consumer's.
4. **Fix the riskiest apps first.**
   - Score each app. Multiply business importance (payments and online banking first) × calls per second to Tier-0 dependencies × whether it lacks a cache or local check.
   - The first 20 apps usually carry most of the risk.
   - The platform team provides a shared library that does the right thing by default. So most fixes are an upgrade, not a redesign.
5. **Decide ownership and measure.**
   - The architecture review board owns the standard.
   - The CTO's risk meeting tracks it as a resilience item. Regulators in most countries expect firms to stay within allowed disruption limits (impact tolerances) for important services when a shared dependency fails.
   - Success means each Tier-1 app passes a chaos test every quarter. In the test, block the token service for 30 minutes and show that current sessions keep working.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Local token validation | Removes the call on every request | Cancelling access is no longer instant; needs short lifetimes or a cancellation feed |
| Last-known-good caches | Survives control system outages | May act on old config; needs a maximum age |
| Session grace on failure | Users keep working | Security accepts a limited time of weaker checking |
| Fan-in ranking | Fixes the riskiest first | Needs tracing that may not exist yet |

**Where this stops working:** some decisions must be checked online. Examples are cancelling access at once after an account takeover, or extra proof for a large payment. Keep the online check for those actions only, with a strict deadline and a clear rule for failure. Do not use it on every request.

**Edge cases and exceptions:**

- **Changing the signing key during an outage.** The token service starts signing with a new key that apps could not fetch. Then every new token fails everywhere. Publish the new key in the key information well before you sign with it.
- **A new pod has no cache.** A pod added during the outage starts with no signing keys and no saved config. Save the last good copy where new instances can load it.

#### Follow-up question and quick answer

> **Follow-up:** Security says that with local checks, a cancelled session stays valid until the token expires. How do you close that gap?
>
> **Quick answer:** Make access tokens last only minutes. Push cancellation events to apps, which keep a small block list in memory. Apps then cancel the sessions that matter almost at once, without a call on every request.

> 🔗 **Go deeper:** [Q198. Token introspection on every call inflates p99](#sa-m04/h-q198-token-introspection-on-every-call-inflates-p99) · [Tokens in every service](#services-gateways/h-tokens-in-every-service) · [Composite SLAs: the maths every architect must do by hand](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand)

### Q102. A fast-failing pod attracts 40 percent of traffic

> **Scenario.** A ticketing marketplace balances traffic by sending each request to the pod with the fewest open requests. One pod loses its cache connection. It returns 500 errors in 2 ms instead of serving requests in 80 ms. So it always looks the least busy and gets 40% of all traffic. The site's error rate jumps to 38% while every other pod is healthy. Why does the load balancer reward the broken pod? How do outlier detection (spotting the odd one), health checks and error-aware balancing stop this?

> **The idea:** A broken server that fails fast looks free to a load balancer. It must check success, not only how busy each server is.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the load balancer sends each request to the server that looks least busy. One server is broken and rejects every request almost at once. So it never looks busy, and it gets 40% of all traffic. Almost four in ten customers get an error while every other server is half idle.

**The everyday analogy:** in a supermarket, shoppers join the shortest queue. One till's card reader is broken. Its cashier says "sorry, I cannot take that" in two seconds. So it always has the shortest queue and gets more and more shoppers.

Where the analogy is not true: a turned-away shopper remembers and goes to another till. A load balancer remembers no results, unless you give it that memory through outlier detection (removing bad servers).

#### Architectural answer

**1. Root cause / core challenge**

"Least outstanding requests" balancing measures **how busy** a server is, not **whether it succeeds**. By Little's law, requests in progress = arrival rate × time in the system:

- A healthy pod taking 80 ms, with 1 request in progress, serves about 12 requests a second.
- The broken pod taking 2 ms, with 1 request in progress, can take about **500 a second**. That is 40 times more before it looks just as busy.

So the balancer keeps choosing it. Envoy, for equal weights, picks two pods at random and chooses the less busy one (power of two choices). The broken pod wins almost every comparison it is in.

Its share settles where its 2 ms speed meets the chance of being picked. Here that is 40%. Then 40% of traffic × roughly 95% failure ≈ **38%** errors for the whole site.

One pod of many caused it, and every healthy pod was under-used.

This is the **fast-failure black hole**: a failing server is faster than a working one. So any balancer that rewards speed or idleness rewards failure.

Why did health checks not catch it? The liveness or readiness probe probably checks only that the process answers, and it does. The pod's own problem, a lost cache connection, is invisible to the probe.

**How to prove it:** split request rate and 5xx by pod (from mesh or entry-point metrics). One pod shows a high share of requests, almost 100% 5xx and very low latency. The others show normal latency and fewer requests than usual.

**2. Production architectural fix**

1. **Stop the harm.** Delete or cordon (stop using) the pod. Its replacement connects to the cache again.
2. **Outlier detection: remove pods with errors.**
   - In Istio, `DestinationRule` outlier detection removes (ejects) a server after `consecutive5xxErrors`.
   - By the Istio reference, the defaults are 5 errors, a 10 s interval and a 30 s base removal time.
   - At 500 requests a second, five 500 errors in a row take 10 ms. So the pod is removed almost at once (check the current docs for exact timing).
   - Keep **`maxEjectionPercent`** limited. The default is 10%. Raise it if you run few pods, but never to 100%. Otherwise a dependency failure that hits every pod removes them all.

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

3. **A health check that shows if this pod can serve.**
   - The readiness probe should fail when **this pod** cannot reach the cache, for example after several failed reconnects in a row. Kubernetes then stops sending it traffic.
   - Be careful. If the shared cache is down for **everyone**, every pod becomes not ready at once, and the outage is total.
   - So fail readiness only if this pod's failure rate is far above the others'. Or reduce service instead: work without the cache (slower, from the database) rather than return 500s.
4. **Balancing that notices errors.** Make errors look expensive to the balancer.
   - In the app, a pod whose dependency is down can wait a short time before failing. Or it can answer `503` so the client retries on another pod.
   - Envoy also offers outlier detection by success rate and by failure share. These compare servers with the rest of the cluster or with a fixed limit. Use them when counting errors in a row is too rough.
5. **Guardrail.**
   - Alert when traffic is uneven: any pod with more than twice its fair share of requests.
   - Alert on the error rate of each pod, not only of the whole site.
   - Add a chaos test: break one pod's cache connection at peak load. Check it is removed within 30 s and site errors stay under 1%.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Outlier detection | Removes black-hole pods in seconds | Can remove healthy pods if errors come from bad requests; limit the share removed |
| Dependency-aware readiness | Pod leaves traffic on its own | A shared dependency outage can make every pod not ready |
| Degrade without cache | Users are still served | Database load rises; capacity must be planned |
| Round robin instead | Fast failure gets no reward | Slower tail when pods are uneven |

**Where this stops working:** the broken pod may return `200` with wrong or empty content. Then removal based on errors sees nothing. You need signals about the meaning of replies, such as response size or a business success rate for each pod, compared with the others.

**Edge cases and exceptions:**

- **The panic threshold.** Envoy has a panic threshold: when too many servers are removed or unhealthy, it sends traffic to all of them, including broken ones. Know its value and keep removals well below it.
- **The pod returns still broken.** After the removal time, the pod comes back and attracts traffic again. Envoy removes it for longer each time. But only a readiness check that shows the real fault stops the loop.

#### Follow-up question and quick answer

> **Follow-up:** Why not just change to round robin (taking turns), which speed cannot fool?
>
> **Quick answer:** Round robin still gives the broken pod its fair share. So about 1 in N requests would fail instead of 40%. That is better, but not fixed. And you lose the faster tail that least-request gives healthy pods. Keep least-request and add outlier detection. The problem is a missing error signal, not the method.

> 🔗 **Go deeper:** [Q487. Sixteen gRPC pods and three doing the work](#sa-m10/h-q487-sixteen-grpc-pods-and-three-doing-the-work) · [Q73. Default breaker settings trip on deliberate shedding](#perf-m02/h-q73-default-breaker-settings-trip-on-deliberate-shedding)

### Q103. Sixty-four services on the critical path of one post

> **Scenario.** A social network has 1,100 microservices. Tracing shows that creating a post calls 64 of them while the user waits. Each claims 99.95% availability, yet the post journey reaches only about 96.9%. The slowest service at that moment sets its p99. How do you explain to the leaders how these numbers add up? How do you set importance levels and dependency rules for all systems? How do you pay for the work to shorten the critical path?

> **The idea:** When one action needs many services, their failures add together. Fewer services on the path gives better availability and speed.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** posting a message waits for 64 separate services. Each one is very reliable by itself. But 64 small chances of failure add up, so about one post in thirty fails. About every other post is slowed by some service's bad moment. The leaders ask: why do "very reliable parts" make an unreliable journey, and what should change?

**The everyday analogy:** a government office where a form needs 64 stamps from 64 clerks before you may leave the building. Each clerk is at their desk almost all the time. Yet with 64 of them, the chance that at least one is away when you come is no longer small. Change the rule: you need six stamps to leave, and the other 58 are added later by post. Then your visit is quick and almost always complete.

Where the analogy is not true: a clerk is either there or not. A service usually fails by being slow. So slow tails add up too, not only outages.

#### Architectural answer

**1. Root cause / core challenge**

The scenario's maths is right:

- 0.9995⁶⁴ ≈ **0.9685**, about 96.9%.
- Each service at 99.95% may fail about 22 minutes a month.
- The journey's 3.15% failure equals about **23 hours a month** of failure. That is because each service fails at a different time, and any one of them breaks the post.

Latency (delay) adds up the same way. Say each service meets its p99 99% of the time. Then the chance that a post meets **at least one** service at its p99 is 1 − 0.99⁶⁴, about **47%**.

So about every other post is slowed by some service's slow tail. The journey's normal (median) time is shaped by the services' p99s.

The cause is the design, not the operations. Creating a post needs about six things **before** the user sees "posted":

- check who the user is
- validate the post
- save the post
- save the link to the media
- check the rules for blocked content
- confirm to the user

The other 58 services (notifications, fan-out, ranking signals, analytics, recommendations, counters, search indexing) are also on the critical path. That is because a direct waiting call was the easiest way to build them.

**For the leadership team, use one picture:** 64 light bulbs wired in one line (in series). Each is very reliable, but the whole line goes dark if any one fails. Rewire it so only six are in the line, and the others have their own circuit.

**2. Production architectural fix**

1. **Set levels of importance for all services.**
   - **Tier 1:** on the waiting path of a journey that matters for money or trust. Strict targets (SLOs), on-call engineers, capacity tests.
   - **Tier 2:** users see it, but it can wait.
   - **Tier 3:** internal or analysis.
2. **Write the dependency rules.**
   - A Tier 1 service may call another service and wait only if that service is also Tier 1.
   - Calls to Tier 2 or 3 are asynchronous, or "soft". A soft call has a strict deadline and a backup, and has no effect on the reply if it fails. A soft dependency does not add to the failure chance, because its failure does not fail the journey.
   - Each Tier 1 journey has a **budget of waiting dependencies**, for example at most eight hard ones (illustrative). With eight at 99.95%, the journey reaches about 99.6%, without making any service more reliable.
3. **Shorten the post path.**
   - Write the post and its media link, publish a "post created" event, and confirm.
   - Fan-out, notifications, counters, indexing and ranking read the event.
   - The content check stays a waiting call if the risk rules require a check before publishing.
   - This is the classic outbox pattern: the post and the event are saved in one transaction.
4. **Fund it like a product, not a clean-up.**
   - Name a **journey owner** for "create post", responsible for its target from start to end.
   - Fund a fixed share of each affected team's time, for example 15% for two quarters (illustrative), through the portfolio board. The journey's target is the measure of success.
   - Build the business case from your own data. Use failed and slow posts per day, how post delay affected posting in past experiments, and incident hours caused by the journey.
5. **Measure and control.**
   - On one dashboard, publish the journey's success rate from real users, its p99, and the number of hard dependencies, taken from traces each week.
   - The architecture forum reviews every new hard dependency on a Tier 1 path. The build pipeline blocks undeclared ones: it compares traces from integration tests with the declared list.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Asynchronous fan-out | Removes most hard dependencies | Followers and counters catch up later; seconds of delay |
| Soft dependencies with fallbacks | Failures stop adding up | Backup paths to build and test |
| Dependency budget | Keeps the path short | Teams lose the easy waiting call; exceptions need approval |
| Raising each service to 99.99% | Smaller change for each team | Expensive, and 0.9999⁶⁴ is still only about 99.4% |

**Where this stops working:** some checks must stay waiting calls for legal or trust reasons. An example is blocking known illegal content before anyone can see it. If those checks are many and slow, join them into one well-sized Tier 1 service. Do not make them asynchronous.

**Edge cases and exceptions:**

- **Failures happen together.** Multiplying assumes each failure is separate. Services that share a cluster, DNS or database fail together. So measure the journey's real success rate, and do not only trust the maths.
- **Asynchronous does not mean optional.** If a fan-out consumer is down for hours, followers never see the post. Add a second target, such as "visible in followers' feeds within 30 s" (illustrative), so failures do not just move out of sight.
- **Seeing your own post.** After the change, the author may refresh and not find their post or post count. Show the author's own view from where it was written, until the event is processed.

#### Follow-up question and quick answer

> **Follow-up:** A director asks why you cannot just require 99.99% from every team instead.
>
> **Quick answer:** It costs much more for each team, and the maths still loses: 64 services at 99.99% give about 99.4%. Removing 56 hard dependencies goes further for less money. It also shortens the slow tail, which better reliability for each service does not.

> 🔗 **Go deeper:** [The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain) · [Step 1: decide what leaves the critical path](#messaging-why/h-step-1-decide-what-leaves-the-critical-path) · [Q53. Seven synchronous hops blow an instant-payment deadline](#perf-m02/h-q53-seven-synchronous-hops-blow-an-instant-payment-deadline)

### Q104. Black Friday kill switches nobody has tested

> **Scenario.** A retail group's plan for overload lists 40 feature flags to turn off on Black Friday, in order, to protect checkout. Nobody knows how much capacity each one frees. Last year, turning off reviews saved almost nothing, while live stock labels were using 30% of database reads. How do you work out the capacity cost of each feature, control who may switch flags under pressure, and test the plan at production size before the peak?

> **The idea:** Turning a feature off helps only if it uses real capacity. Measure what each switch frees before you need it.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the Black Friday plan is a list of 40 features to turn off to protect checkout. But nobody has measured what each switch saves. Last year the first switches saved almost nothing. Meanwhile, one small feature was quietly using 30% of database reads. Under pressure, a list in the wrong order wastes the minutes that matter.

**The everyday analogy:** a hot-air balloon is losing height. The crew's list says to throw out the cushions first, then the picnic basket. Nobody weighed anything. The heavy sandbags that would really help are item 30.

Where the analogy is not true: thrown sandbags are gone for good, but a feature flag can be turned on again. A flag also takes time to work (refresh times, caches), while a sandbag drops at once.

#### Architectural answer

**1. Root cause / core challenge**

A kill switch (or feature flag) turns a feature off quickly. The list was ordered by what people **thought** the value was ("reviews feel optional"), not by **measured** cost. Two failures followed:

- **The cost of each feature cannot be seen.** Reviews were probably served from a CDN or cache, so turning them off saved almost nothing. Live stock labels read the database on every product view. They were the 30% nobody saw.
- **Kill switches are untested code.** A flag that was never switched at peak may not reduce load at all. The call may still be made and the result thrown away, or a cache may keep serving. It may even add load if the backup is expensive.

A kill switch is useful only if you know three numbers: **capacity freed**, **sales at risk** and **time to take effect**.

**Worked example:** say the database runs at 90% of its read capacity at peak (illustrative).

| Action | Reads removed | Database utilisation after |
|---|---|---|
| Reviews off (cached, saves about 1%, illustrative) | 1% of 90 | about 89% |
| Stock badges off (30% of reads, from the scenario) | 30% of 90 = 27 | about 63% |

Say each flag takes two minutes to switch and confirm (illustrative). Then the stock label flag, thirtieth on a list ordered by opinion, is reached about an hour into the incident. Ordered by cost, it is first.

**2. Production architectural fix**

1. **Find the cost of each feature.**
   - Label every span, database query and cache key with a `feature` name. Use an OpenTelemetry span attribute, a SQL comment or query tag, a Redis key prefix.
   - From production data, work out these for each feature: database reads, CPU seconds and cache operations per 1,000 page views. Also work out its share of each shared resource at peak.
   - Put the results in a **list of feature capacity**, updated monthly. Stock labels would have shown up at 30% of database reads in the first week.
2. **Measure the switch, not just the feature.** For each flag, turn it off for a small share of traffic (for example 5%, illustrative). Do this at a normal busy hour. Compare database reads, CPU and sales with the unchanged group. This gives you, for each switch: capacity freed, lost sales and time to take effect.
3. **Reorder the list by value.**
   - Rank flags by capacity freed for each unit of sales at risk.
   - Group them into stages that each free a known share of the bottleneck. For example, "stage 1 frees 35% of database reads at about 0.2% lost sales" (illustrative).
   - Remove flags that free nothing. They waste minutes in an incident.
4. **Decide who may switch flags.**
   - **Approved in advance:** the incident commander may switch stages 1 and 2 without asking, because business owners agreed the trade before.
   - **Stages with money effects,** such as turning off promotions or a payment method, need approval. The named business duty manager gives it, recorded in the incident chat.
   - All flag changes go through one service that records who did what.
   - Flags are kept in a managed store such as Azure App Configuration. Know how often it refreshes: the .NET feature flag provider refreshes every **30 seconds by default** (Microsoft Learn). So a switch takes up to that long, plus any cache TTL. Write that delay into the plan.
5. **Test at production size before the peak.**
   - **Practice 1, about eight weeks before:** in a copy the size of production, replay last year's peak traffic with Azure Load Testing. Push the database to its limit, run the plan stage by stage, and record how much each stage freed and how fast.
   - **Practice 2, about four weeks before:** in production at a quiet time, switch each stage for a small share of traffic. Check that the effect matches the list.
   - **Freeze:** after the last practice, no new features without an entry in the list and a tested kill switch.
6. **Measure success.** On the day:
   - checkout p99 stays within its target
   - every stage used frees what the list predicted (within an agreed margin)
   - nobody switches a flag outside the plan

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Per-feature attribution | Real capacity numbers | Every team must add labels; more monitoring data |
| Partial-traffic flag tests | Real sales and capacity data | A little lost revenue during tests |
| Pre-authorised stages | Action in seconds under pressure | The business must agree the trade in advance |
| Production-scale rehearsal | Confidence on the day | Cost of the environment and weeks of engineering time |

**Where this stops working:** the bottleneck may be checkout itself, such as payment provider limits or the order database. Then no number of other flags will help. You need to limit entry to checkout, such as with a waiting room, not more switches.

**Edge cases and exceptions:**

- **Flags affect each other.** Two flags that read the same cached data free less together than the two added up. Others free more. Test stages added together, in plan order, not only one by one.
- **A 5% test is hidden in noise.** Switching a flag for 5% of traffic barely changes total database load. Measure cost per 1,000 page views in the test group, not total load.
- **Different channels react at different speeds.** Web servers refresh flags in seconds. A mobile app may read flags only when it starts. Pages cached on the CDN keep the old behaviour until they expire. Measure the time to take effect for each channel, and write each into the plan.

#### Follow-up question and quick answer

> **Follow-up:** A team says its feature cannot be turned off, because the page breaks without it. What do you require?
>
> **Quick answer:** Every feature on a busy page must have a tested "off" state, even if it is only a fixed placeholder. Make this a condition for release. A feature with no off state is a hard dependency on checkout's capacity, and you must plan capacity for it that way.

> 🔗 **Go deeper:** [Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code) · [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio) · [Q66. Random shedding drops checkouts but keeps recommendations](#perf-m02/h-q66-random-shedding-drops-checkouts-but-keeps-recommendations)

> **Mini-challenge:** A social network's "send message" journey has 12 hard waiting dependencies at 99.9% each. One is a shared feature flag service that every app calls on every request. The CTO's plan is to pay all 12 teams to reach 99.95%, and buy a bigger size for the flag service. A principal architect disagrees: make the flag service soft, and cut the path to five hard dependencies. Whose plan wins, and why does the flag service worry you most?

<details><summary>Answer</summary>

Multiply the chances first ([Q103](#perf-m02/h-q103-sixty-four-services-on-the-critical-path-of-one-post)).

- Today the journey gets 0.999^12, about 98.8%. That is roughly 8.6 hours of failure in a 30-day month.
- Twelve teams at 99.95% give 0.9995^12, about 99.4%.
- Five hard dependencies at the old 99.9% give 0.999^5, about 99.5%.

A shorter path beats a year of reliability work by twelve teams.

The flag service is a control-plane service (it controls behaviour) that sits on the data path of every request ([Q101](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications)). If its p99 rises to 5 s, a pool of 200 threads (illustrative) completes only 200 ÷ 5 = 40 calls a second per pod. This is Little's law. Every journey then stops together.

A bigger size does not fix that. "Keeps working without it" (static stability) does:

- Each app saves the last good flags and refreshes them in the background.
- Any call that remains has a deadline of tens of milliseconds and a small bulkhead.
- Make it a Tier-0 rule, and map who depends on what from traces.

</details>

## Check your understanding

1. **At quarter-end, KEDA scales payment consumers in front of a core banking system to 200 pods on queue depth. What fills up first, and what should set the pace instead?**

<details><summary>Answer</summary>

The core banking system's limit of 800 TPS fills up first. Queue depth measures demand, not capacity. More pods add more calls at once against a fixed limit. Calls then last longer than message locks, messages are delivered again, and load on the core becomes four times bigger.

Set the pace from the core instead:

- Calls in progress = target rate × normal latency.
- So 720 TPS × 0.2 s = 144 calls at once, for example 18 pods × 8 each.
- Set `maxReplicaCount` to 18 at most.
- Use idempotency keys, so a second delivery is harmless.

See [Q63](#perf-m02/h-q63-queue-depth-autoscaling-overruns-a-core-banking-ceiling).

</details>

2. **A feed cache restarts and is down for 90 s. Afterwards, what fills up first, and why does the cache not refill by itself?**

<details><summary>Answer</summary>

The timeline database fills up first. An empty cache sends it every read. At a 95% hit ratio, that is about 20 times its normal read load. So queries take longer than the client's timeout.

The cache fills only when a database read succeeds. So reads that time out never fill it. Client retries also keep the load at three times normal. The two loops keep the system stuck (a metastable state) after the trigger has gone.

Cut retries, and accept only what the database can finish. Then the cache can fill ([Q97](#perf-m02/h-q97-feed-outage-that-outlived-its-90-second-trigger)).

</details>

3. **What happens if a live stream's edge cache servers do not join identical misses (request collapsing)? And the time to fetch from the origin rises from 100 ms to 500 ms?**

<details><summary>Answer</summary>

Every request that arrives while a fetch is running also misses. So origin load grows with viewers × origin delay.

In the [Q84](#perf-m02/h-q84-live-manifests-with-a-2-second-ttl-hammer-the-origin) estimate, about 52,000 manifest requests a second at a 100 ms fetch become about 230,000 at 500 ms. The slower origin then causes even more misses. That is a loop that feeds itself, not just too little capacity.

Request collapsing alone brings it down to about 8,640 a second. An origin shield (a middle cache) on top brings it to about 9.

</details>

4. **What happens if two active-active regions each run at 65% CPU to process 14,000 TPS between them, and one region is lost?**

<details><summary>Answer</summary>

Each region handles 7,000 TPS at 65%. So its maximum is about 7,000 ÷ 0.65 = 10,800 TPS. The remaining region receives 14,000, about 130% of its capacity.

Queues grow without end, latency passes every timeout, and retries push the load even higher. Eight minutes of autoscaling arrives too late. The remaining region collapses, so a problem in one region becomes a full outage.

Size for N−1 (17,500 TPS per region, running at 80% after a failover), and shed by importance in the first minutes ([Q99](#perf-m02/h-q99-two-regions-at-65-percent-cannot-absorb-each-other)).

</details>

5. **A search asks 60 shards at once, and memory clean-up pauses on one copy at a time set its p99. Would you hedge, and what would change your answer?**

<details><summary>Answer</summary>

Yes, hedge, because the slowness is local and separate. Send a second copy to a different replica of the same shard after the moving p95.

- This adds about 5% load per shard, or three extra copies per search, if the losing request is cancelled.
- Limit it with a hedge budget.
- Stop hedging to any shard that says it is overloaded.

If the slowness comes from load, with all the shards busy, hedging adds work to overloaded shards and makes the tail worse. Then do not hedge ([Q72](#perf-m02/h-q72-hedging-search-requests-against-a-900-ms-tail)).

</details>

6. **A customer makes a transfer, then checks their balance. Would you serve the balance from a projection fed by events, or from a direct query to the ledger domain?**

<details><summary>Answer</summary>

Use a direct query to the ledger domain's own query API, with read-your-writes. Pass the transfer's commit sequence, and read from a replica that has reached it. The customer is asking the system of record about their own action.

In [Q56](#perf-m02/h-q56-event-driven-by-default-slows-balance-enquiries), four queues and three projections turned 180 ms into a p99 of 2.4 s, with balances up to 40 s old. Use events to tell other domains what happened, and keep projections for statements and analytics.

</details>

7. **A service's pool of 300 threads calls a dependency that normally answers in 50 ms. The dependency's latency rises to 6 s. How many calls a second can the pool now complete, and what follows?**

<details><summary>Answer</summary>

Little's law says throughput = calls at once ÷ time each takes.

- Normally the pool completes 300 ÷ 0.05 = 6,000 calls a second.
- At 6 s it completes 300 ÷ 6 = 50 a second. That is 120 times less.

Anything that arrives faster waits for a thread. So unrelated requests wait behind the slow dependency, as 300 applications did behind one token service in [Q101](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications). Give the call its own small bulkhead and a deadline of tens of milliseconds.

</details>

8. **A query asks 40 shards, and each shard request is slow 2% of the time, separately. What share of queries meet at least one slow shard, and how many extra copies per query would hedging at the 98th percentile add?**

<details><summary>Answer</summary>

P(at least one slow) = 1 − 0.98^40.

- 0.98^10 is about 0.817.
- So 0.98^40 is about 0.817^4, or 0.446.
- So about 55% of queries meet a slow shard.

Hedging only the slowest 2% adds 40 × 0.02 = 0.8 extra copies per query. That is about 2% more shard load, if each losing request is cancelled. Asking many shards turns a rare shard delay into a common query delay ([Q72](#perf-m02/h-q72-hedging-search-requests-against-a-900-ms-tail)).

</details>

> **Module 2 is complete.** The answers continue in [Module 3 answers](#perf-m03).

## Summary

- Make users wait only for the steps that decide the result.
- Set one deadline and one retry owner for the whole chain of calls.
- Control what gets in. A full system that accepts more work gets slower for everyone.
- Every cache needs a stated maximum age and a way to remove old data.
- Plan for failure loops and lost capacity, and test them before a peak.

## Next steps

- [Module 3 · Cloud and infrastructure optimisation](#perf-m03)
- [Module 1 · Database and data architecture](#perf-m01)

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
