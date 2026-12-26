---
title: Module 10 answers · Real-life performance war rooms (Q454–Q500)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architect-level answers to the Module 10 performance scenarios, for Solution Architect and Enterprise Architect. They cover peak-day war rooms, recovery storms, slow damage that builds up, slow third parties, problems from releases and migrations, and proving a fix after an incident. Each answer gives the root cause, the production fix, the trade-offs, where the fix stops working, and a hard follow-up question.
---

This page answers 47 questions set in live incidents, from payday rushes to proving a fix. Each one asks what you do right now and what you change afterwards. It's good practice for staying calm and working in a clear order.

## Learning objectives

After reading this page, you'll be able to:

- Choose first actions that stop harm and protect the most important journeys.
- Explain how retries, empty caches and backlogs keep a system down.
- Find slow leaks, data growth and weak outside services before they become incidents.
- Handle risky releases and migrations with safe steps and a way back.
- Prove that a fix works and stop the same problem from returning.

## In short

This page has the full answers to Module 10 of the performance engineering interview question bank. The examples come from banking, e-commerce (online shops) and social networks.

The scenarios cover:

- peak-day war rooms (a war room is the team that handles a live incident)
- recovery storms (everything comes back at once after a failure)
- slow damage that builds up over time
- slow third-party services
- problems caused by releases and migrations
- proving the fix after an incident

**All 47 answers are here: Q454–Q500.** 25 are at Solution Architect level and 22 at Enterprise Architect level. Each answer says which. The previous module is [Module 9 answers](#perf-m09). The titles are also listed in the [master index](#perf-index/h-module-10-real-life-performance-war-rooms-q454-q500).

We checked product behaviour, defaults, limits, versions and dates in December 2026. We used Microsoft Learn and other official documentation. The pages we used are listed under Sources.

- Sometimes a scenario assumes something the documentation does not confirm. The answer says so.
- Anything we could not confirm is marked "check the current docs".
- Snippets marked "shape only" show the idea. They are not tested scripts.
- Times, volumes and ratios that are not in a scenario are illustrative (made up as examples).
- No prices are given, except the figures in the scenarios.
- All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon. Then an everyday scene that works the same way, and where that comparison stops being true. |
| **1. Root cause / core challenge** | The resource that fills up first, and the hidden limit or link. How to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | First reduce the harm. Then the lasting fix. Then the guardrail (a rule or check that stops it happening again). Enterprise Architect answers also add the standard, funding or rules that make it work across teams. |
| **3. Key trade-offs** | What the fix costs. It ends with where the fix stops working. |
| **Edge cases and exceptions** | Unusual inputs, timing problems and platform exceptions that change the answer, and what to do about each. |
| **Follow-up** | The interviewer's next, harder question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example**. It puts the scenario's numbers into the maths. Each section ends with a **mini-challenge**, and the page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read. Spend 30 seconds naming the resource that fills up first, with a number. Spend two minutes on the fix, in order. Spend 30 seconds on trade-offs. Interviewers notice when you ask for a bigger SKU (server size) before you name the real limit.

## Peak-day war rooms: payday, sale day and viral moments (Q454–Q461)

### Q454. Salary-arrived pushes trigger a self-made login surge

> **Scenario.** At 06:00 on payday, a retail bank's customer team sends "your salary has arrived" alerts to 3.1 million customers in four minutes. By 06:03, app openings are 40 times normal and login p99 has risen from 300 ms to 6 s. By 06:07 the shared token service is throttling and 22% of logins fail. Fourteen teams in the bank can send alerts, and none checks capacity first. What do you do in the next ten minutes, and what do you change so the bank stops overloading itself?

> **The idea:** A message to millions decides when they all arrive. Send alerts at the speed that login can handle.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:**

- The bank told three million people, almost at the same time, that their pay had arrived.
- Most of them opened the app to look.
- The login service could not let them all in. One in five got an error on the morning they most wanted to see their balance.
- Nobody attacked the bank. The bank attacked itself. Any of the fourteen teams could do the same tomorrow.

**The everyday analogy:** a cricket ground announces on the loudspeaker that free samosas are at gate 3. Forty thousand people stand up at the same moment. The stall can serve a hundred a minute. The queue fills the walkways and blocks people who only wanted the toilets. Next time, the steward announces it one block of seats at a time, two minutes apart.

Where the analogy stops: fans who give up and sit down are gone. Failed app logins retry automatically, so the queue makes itself bigger.

#### Architectural answer

**1. Root cause / core challenge**

A marketing schedule decided when users arrived. Nobody checked capacity.

- 3.1 million pushes in 240 seconds is about **12,900 pushes a second**.
- Say only a quarter of customers open the app within five minutes.
- That is 775,000 logins in 300 seconds.
- So about **2,600 logins a second** are added to the normal load.
- They arrive all at once (a step), not slowly (a ramp).

The token service (it issues login tokens) then behaves like every overloaded server. Little's law says: requests in progress = arrival rate × time in the system.

- At 300 ms, 2,600 logins a second means about 780 in progress.
- At 6 s it means **15,600 in progress**.

Connection pools, threads and the credential store all fill up. Latency (waiting time) rises more. The 22% that fail then retry. If each failed login retries twice, the load grows by about 1 + 0.22 + 0.05. That is roughly **1.27 times**, at the worst moment.

The deeper cause is how the company is organised. Fourteen teams can create load on a shared service. Nothing links "who may send" to "how much login can handle". Other apps also use the same token service. So payday pushes slow every app that needs a token.

**How to prove it:** on one chart, put these together:

- pushes sent per minute (from the notification platform)
- token-service request rate, p99 (the time that 99% of requests finish within) and throttle count (rejected requests)

The second curve should follow the first by 1 to 3 minutes. The token calls should carry the mobile app's client ID. Together these confirm the cause.

**2. Production architectural fix**

1. **First 15 minutes: make it stable and protect what matters.**
   - The incident commander (the person leading the response) asks the notification platform owner to **pause every queued campaign** for all fourteen teams. The salary pushes have already gone. The aim is to stop the next one.
   - **Choose cheap logins before expensive ones.** A customer with a valid refresh token (a saved pass) only needs a new token. They do not need a full password and device check. Give these refresh requests priority at the gateway. Reject new full logins first. Show a friendly "busy, try again in a minute" screen, and let the server set the retry delay.
   - The token service also has a tier that keeps no data (stateless). Add more of it only if the credential store has spare capacity. If the store is the limit, more pods only add more competition for it.
   - Tell customer service and the status page what is happening, and that money is safe.
2. **Lasting fix: one notification gateway that sends at the speed login can handle.** Every push in the bank goes through it. Each campaign states:
   - how many people it goes to
   - what they will do next (login, balance, card)
   - how many are expected to open it

   The gateway works out the send rate from the spare login capacity:

   send rate = spare logins per second ÷ (open rate × logins per open)

   Take 2,000 spare logins a second (illustrative) and a 25% open rate. The gateway then sends about 8,000 pushes a second. So 3.1 million go out in about 6.5 minutes instead of four. The token service never gets a sudden wall of traffic. Spread over 15 minutes, nobody would notice it.
3. **Do less work each time the app opens.** When the app refreshes, show the balance from a signed copy of the balance that lives a short time. Let customers who use fingerprint or face sign-in use refresh requests, not full logins.
4. **Guardrail.** A rule for the whole bank: no campaign over 100,000 people (illustrative limit) without a booked time on the peak calendar, sent through the gateway. Payday, salary and tax dates are protected periods. The token service publishes its spare capacity as a metric, and the gateway reads it.

**Who decides and how you measure.**

- The design authority (the group that approves designs) for digital channels owns the rule.
- The notification platform owner enforces it in code, not by email.
- Pay for the gateway as a shared platform.
- Measure two things each quarter. Login p99 during campaigns stays within 1.5 times normal. Incidents that the bank causes itself fall to zero.

**3. Key trade-offs**

- The last customer gets the push some minutes later. For "salary arrived" that is fine. For fraud alerts it is not. So fraud and security messages get their own priority lane, outside campaign pacing.
- A central gateway is a new shared dependency. Run it across several availability zones (separate data centres). If it fails, let only security alerts through without it.
- Fourteen teams lose some freedom. Let them book their own time slots, so it feels like a calendar, not a committee.

**Where this stops working:** sometimes the trigger is outside the bank's control, such as a news story or a competitor's outage. Then there is nothing to slow down. The token service then needs its own admission control (it decides which requests to accept) and priority rules, sized for the surge.

**Edge cases and exceptions:**

- **Phone platforms batch pushes.** Push services may deliver late or in bursts. So a slow, even send can still arrive in clumps. Measure opens, not sends. Let the gateway slow down when opens rise faster than planned.
- **Time zones.** A "06:00 local" campaign for customers abroad sends several waves. Give each wave its own limit.
- **Retry storms from old app versions.** Some old clients ignore the server's retry delay and keep sending. Limit them by app version at the gateway. Force an upgrade for versions that are too old.

#### Follow-up question and quick answer

> **Follow-up:** The marketing director says that slower sending will lose engagement, because later pushes get fewer opens. How do you answer?
>
> **Quick answer:** Show the numbers: 22% of logins failed. So the four-minute blast lost more engagement (users doing something) than any pacing could. Offer a fair test: send to half the audience over 15 minutes, then compare opens and successful logins. A push that ends in an error screen harms engagement.

> 🔗 **Go deeper:** [Q101. A shared token service takes down 300 applications](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications) · [Q70. Breaking-news pushes that arrive 40 minutes late](#perf-m02/h-q70-breaking-news-pushes-that-arrive-40-minutes-late) · [The first 15 minutes](#sre-incident-command/h-the-first-15-minutes)

### Q455. Nineteen hundred promotions stall add-to-basket

> **Scenario.** At 08:00 a fashion shop's spring sale starts with 1,900 active offers, against about 200 on a normal day. By 08:02 the pricing service is checking every basket against every rule, CPU is 97% and add-to-basket p99 has risen from 180 ms to 5 s. By 08:06 traffic is exactly as forecast, but sales conversion is half the plan. What do you turn off or cache right now, and how do you redesign offer checking and peak testing afterwards?

> **The idea:** When each request has more rules to check, the work grows even if traffic doesn't. Check only the rules that can apply.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:**

- The sale brought exactly the number of shoppers the shop expected.
- But each "add to basket" click now takes up to five seconds, so half of them give up.
- The crowd is not the cause. The price calculator checks every basket against nearly ten times more discount rules than usual.
- The capacity plan counted shoppers, not rules.

**The everyday analogy:** a supermarket cashier reads a folder of every coupon the shop has ever printed, for every item scanned. On a normal day the folder has 200 pages and the queue moves. On sale day it has 1,900 pages, and the same number of customers queue out of the door. A good cashier looks only at the coupon page for that brand.

Where the analogy stops: a slow cashier only slows their own queue. A pricing service at 97% CPU slows everyone at once.

#### Architectural answer

**1. Root cause / core challenge**

The work for each request grew. The number of requests did not.

- Say the service checks all active rules one by one (a loop).
- Then the cost of each basket grows with the number of rules.
- 1,900 ÷ 200 = **9.5 times** more work each time, with the same traffic.
- A service that used about 10% CPU on a normal peak now needs about 95%. This matches what you see.

At 97% busy, queues do the rest. In a simple model with one queue, waiting time grows with ρ ÷ (1 − ρ), where ρ is how busy the server is.

- At 50% busy that factor is 1.
- At 97% it is about **32**.

So a 180 ms call takes seconds. p99 (the time that 99% of requests finish within) reaches 5 s, while the average still looks only "slow". Add-to-basket is the click that most affects sales. So a 5 s p99 halves conversion (the share of visitors who buy), even though nothing has "failed".

The load test missed it because it used a normal-day set of 200 rules. The team tested the traffic pattern. They did not test the data.

**How to prove it:**

- a CPU profile (flame graph, a picture of where CPU time goes) of one pricing pod, showing most time in the rule-matching loop
- a chart of time per basket against number of rules checked
- a replay of 1,000 real baskets against 200 rules and then 1,900 rules in a test environment

**2. Production architectural fix**

1. **First 15 minutes: protect add-to-basket.**
   - **Do not run all the rules on the click.** Use a feature flag (an on/off switch in the software). Add-to-basket then returns the item's normal or sale price and a note: "savings calculated at basket". Run all promotion rules when the basket page opens. Run them again at checkout, where the price must be exact.
   - **Put simple discounts into the price list.** In most fashion sales, most rules are "20% off this item". Those are prices, not promotions. Publish them as sale prices and turn those rules off. Going from 1,900 rules to a few hundred multi-item rules cuts CPU at once.
   - **Memoise the result** (save it and reuse it). The key is the basket contents plus the version of the promotion set. An unchanged basket is then never calculated again.
   - **Add more pricing service instances.** The service is limited by CPU and keeps no data, so adding instances helps. It would not help a service limited by its database.
2. **Lasting fix: check only the rules that can apply.**
   - Build an **inverted index** (a lookup table) when promotions are published. It maps each SKU (product code), category and brand to the rule IDs that can apply. Each basket line looks up its possible rules, usually only a few. Only those run. Cost now grows with basket size, not with the total number of rules.
   - Turn the rules into a fast structure in memory, once for each version. Switch to a new version in one step.
   - Recalculate only what changed. Adding one item re-checks only rules for that item, plus whole-basket rules.
3. **Guardrail: run peak tests with the same data as production.**
   - Every peak load test uses a copy of the **real** promotion set planned for that day. Freeze it 48 hours before go-live.
   - Treat the number and complexity of rules as capacity limits with a budget. For example, CPU milliseconds per calculation at p99.
   - The promotion tool warns you when active rules are more than the tested set. It then requires a performance approval.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Delay the calculation at add-to-basket | Quick relief | Shoppers see savings one step later |
| Discounts as prices | Big CPU saving | The merchandising team (they set offers) must publish differently |
| Rule index | Cost grows with basket size, not rules | You must build, version and test the index |
| Peak tests with real data | Finds this before customers do | Test environments need settings like production |

**Where this stops working:** some rules apply to the whole basket, such as "spend 100, get 20 off" or "any 3 for 2" across categories. If most rules are like this, the index returns most rules for every basket.

Then you need limits on conflicting rules and on how many promotions can be combined. That is a business decision, not a code one.

**Edge cases and exceptions:**

- **Shown price and checkout price.** If the early estimate differs from the final price, consumer-protection law may apply. Never show a price lower than checkout will charge. Show "savings calculated at basket" instead of guessing.
- **Changing promotions during the sale.** A new version makes every saved result invalid at once, and the spike returns. Prepare the new version in the background. Switch pods over at slightly different, random times (jitter).
- **Exclusion rules.** "Not valid with any other offer" must be in the index too. If not, checking only possible rules will combine discounts that the full check would have blocked.

#### Follow-up question and quick answer

> **Follow-up:** The merchandising team wants 4,000 promotions next season. What do you promise?
>
> **Quick answer:** Commit to a measured time limit, not a number of rules. For example: p99 calculation under 20 ms with the planned rules and a realistic mix of baskets. Prove it in the load test 48 hours before go-live. With the rule index, the number of rules hardly matters. Whole-basket and combinable rules do matter, so limit those.

> 🔗 **Go deeper:** [Q167. Uniform test data misses merchant hot rows](#perf-m04/h-q167-uniform-test-data-misses-merchant-hot-rows) · [Q66. Random shedding drops checkouts but keeps recommendations](#perf-m02/h-q66-random-shedding-drops-checkouts-but-keeps-recommendations)

### Q456. Broadcaster share turns one comment thread hot

> **Scenario.** At 21:14 a national TV broadcaster shares a post from an unknown account on a social network. By 21:18 the post gets 9,000 views a second. Each view loads the top 50 comments, sorted by likes, from a thread that grows by 300 comments a second. By 21:22 the comments database is at 96% CPU, and comment loads on all other posts have slowed from 120 ms to 3 s. What do you do now to protect everyone else, and how do you design for busy threads afterwards?

> **The idea:** One popular post makes many people ask for the same costly result. Calculate it once and share it.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:**

- One post went viral (spread very fast) in minutes.
- Every viewer asks the database the same question: "what are the 50 most-liked comments right now?"
- The database answers it 9,000 times a second, and the answer keeps changing.
- So it has no time left for other people's comments. Millions of people who never saw this post now have a slow app.

**The everyday analogy:** at a railway enquiry desk, a famous train is late. Every passenger asks the clerk to read the whole platform list again and give them the top 50 updates. The clerk spends all day on one train, and people asking about other trains wait. The fix is a big board, updated every few seconds, that everyone reads.

Where the analogy stops: comments can be a few seconds old. A bank balance or a stock count may be wrong if it is a few seconds old. So this method suits ranking, not money.

#### Architectural answer

**1. Root cause / core challenge**

The read is expensive, and everyone asks for the same thing.

- The query is "top 50 by likes" on a thread that grows by 300 comments a second.
- So each query either sorts a growing set, or reads an index on likes that changes with every like.
- After four minutes the thread has about 300 × 240 = **72,000 comments**. Each sort costs more every second.

At 9,000 views a second, the database runs about **9,000 almost identical queries a second** for one post. They all hit the same partition (slice of the data) and the same busy rows. Those rows also receive a stream of new comments and likes.

This is a hot key (one item that gets far too much traffic), with reads and writes competing for the same data.

Every other post shares that database. So the CPU used by one thread becomes waiting time for all of them. 120 ms becomes 3 s because the database is at 96% CPU, not because their own queries got harder.

**How to prove it:**

- The database's top queries by CPU show one query pattern, mostly with one post ID.
- A request-rate metric per post (or the busiest keys found in logs) names the post.
- The delay for other posts follows database CPU, not their own query plans.

**Worked example:** use a 2-second cache per post. Use single-flight (only one request fetches, the others wait for it) on each of 60 comment-service pods (illustrative). The database then sees at most 60 ÷ 2 = 30 queries a second for this post, instead of 9,000. That is **300 times** fewer.

**2. Production architectural fix**

1. **First 15 minutes: protect everyone else.**
   - **Cache the popular answer.** Turn on a cache of top comments for each post. It has a TTL (time to live, how long it is kept) of 2 to 5 seconds, with single-flight. One pod then sends one query per TTL per post. Other callers wait for it. If you have a "hot post mode" feature flag, turn it on for this post ID.
   - **Isolate the hot post (bulkhead).** Limit how many database queries can run at once for one post ID (for example 10 per pod, illustrative). Extra requests get the cached answer or a slightly older one, never a new query.
   - **Do less work.** Show the top 20, not 50, for this post. Load more when the user scrolls.
   - **Group the likes.** Collect new likes for this post and write them once a second. Then ranking updates do not compete with reads.
2. **Lasting fix: build a special mode for hot threads.**
   - **Detect.** Count requests per post on the live stream and keep the busiest ones (top-K). When a post passes a limit (say 500 views a second, illustrative), switch it to hot mode automatically, within seconds.
   - **Prepare in advance.** In hot mode, a stream processor keeps a ready-made "top N by likes" list for each post. It stores it in a sorted set in memory (for example Azure Managed Redis). It updates it every second from the stream of comment and like events. Reads never touch the comments database.
   - **Serve from the edge where possible.** A CDN (servers close to users) can help. Top comments on a public post are the same for every signed-out viewer. So a 2 to 5 second CDN cache works for that traffic.
   - **Isolate.** Keep a permanent limit on requests per post in the comment service. Then no single key can take more than a set share of database capacity.
3. **Guardrail.** Every quarter, load-test a fake viral post: one key at 10,000 reads a second plus 500 writes a second. Alert when any single key uses more than a set share of database CPU.

**3. Key trade-offs**

- The ranking is a few seconds old. Users rarely notice. But a comment writer may not see their own comment move up at once. So show the writer's own comment from their session, not from the cache.
- Hot mode adds a stream processor and a sorted-set store that you must run. The bulkhead alone is simple and gives most of the protection.
- With per-post limits, a hot post may show slightly older data under very heavy load. That is on purpose.

**Where this stops working:** sometimes comment order must be exact and personal, ranked for each viewer by friends and interests. Then one shared top-50 cache does not work. Prepare a shared list of candidate comments, and rank it for each viewer in memory. This moves the cost from the database to the ranking layer.

**Edge cases and exceptions:**

- **Deleted or abusive comments.** A cached top-50 can show a comment that moderators have just removed. Moderation should write a "deleted" marker (tombstone) that the read path filters out. Or clear that post's cache entry on removal.
- **Switching on and off too often.** A post that keeps crossing the limit keeps changing mode and rebuilding the list. Use two limits: enter at 500 views a second, and leave only below 100 for ten minutes.
- **Waiting on a slow query.** If the one query takes 3 s, every waiting caller waits 3 s. Instead, serve the old answer while one caller fetches a new one (stale-while-revalidate).

#### Follow-up question and quick answer

> **Follow-up:** The viral post comes from a brand-new account, on a different shard from most celebrities. Does that change your design?
>
> **Quick answer:** No. Find hot keys from the traffic you see, not from follower count or account type. A list of celebrities will miss viral posts from unknown accounts. The top-K detector and the per-key limits do not care who wrote the post.

> 🔗 **Go deeper:** [9. Failure mode 4: hot keys](#sd-caching/h-9-failure-mode-4-hot-keys) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [20:10: the hot partition](#db-cosmos-partitioning/h-20-10-the-hot-partition)

### Q457. Tax-year deadline floods a shared mainframe gateway

> **Scenario.** It is 16:30 on the last day of the tax year. A banking group's three brands see savings deposits at 14 times normal. Deposits must settle before midnight to count in this year's tax-free allowance. By 16:41 the shared mainframe payments gateway has 40,000 queued messages. By 16:50 settlement takes 25 minutes instead of 30 seconds, and each brand's director demands priority. What do you decide in the war room (incident team) now? What group-wide peak calendar and capacity rules do you set afterwards?

> **The idea:** A shared gateway clears work at a fixed rate. Decide what goes first by deadline, not by who asks loudest.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:**

- It is the last day customers can use this year's tax-free savings limit.
- A rush of deposits from three brands is waiting at one shared gateway into the mainframe (a large central computer).
- Payments that normally finish in half a minute now take 25 minutes.
- Each brand's director wants to go first.
- If deposits miss midnight, customers lose the tax benefit. The group then faces complaints and may have to pay compensation.

**The everyday analogy:** a post office on the day before Diwali has one counter for parcels from three neighbourhoods. Each neighbourhood leader shouts that their parcels matter most. A sensible postmaster takes "must arrive by tomorrow" first. Everything else goes to a back room for later. Who shouts loudest does not matter.

Where the analogy stops: the postmaster can open a second counter in minutes. The capacity of a mainframe with a set limit depends on a contract and a cost decision. You cannot simply open more.

#### Architectural answer

**1. Root cause / core challenge**

Use Little's law to find the real speed.

- The queue has 40,000 messages, and the wait is about 25 minutes (1,500 seconds).
- So the gateway clears about 40,000 ÷ 1,500 ≈ **27 messages a second**.
- That number matters, not the "14 times normal" figure.

Now check the deadline.

- From 16:50 to midnight is 7 hours 10 minutes, about 25,800 seconds.
- At 27 a second, the gateway can finish about **700,000 messages** before midnight.
- So the deadline is at risk only if new messages keep arriving faster than 27 a second for hours. Or if work with no deadline uses part of the same 27 a second.

So the question is not "which brand first". It is "which work must finish tonight".

There are two more causes, both in how things are built.

- The gateway handles all message types in the order they arrive (first-in, first-out). So a statement batch or an internal money transfer waits in the same line as a deadline deposit.
- The group had no shared calendar. Each of the three brands forecast its own peak. Nobody added them together for the one gateway.

**How to prove it:**

- queue length and clearing speed per minute, split by brand and by message type
- use of the mainframe's capacity limit (at 100%)
- the share of waiting messages that are deadline deposits, compared with work that can wait

**2. Production architectural fix**

1. **First 15 minutes: decide by deadline, not by brand.**
   - The incident commander (the person leading the response) announces the rule. **Customer deposits with a deadline go first, from any brand.** Then other customer payments. Then everything that can wait. Brand directors are told, not asked, because the rule is about customers, not brands.
   - **Delay work that can wait.** In the cloud queue in front of the gateway, hold internal money transfers, statement and interest batches, and regular payments not due today. That gives the 27 a second to deposits.
   - **Ask compliance (the rules team) one question now.** Do the product terms count the deposit when the bank **received** it, or when it finished? If the received time counts, record and keep proof of the received time for every deposit before midnight. Then the slow queue is no longer a deadline problem. Check the current rules and terms. Do not assume.
   - **Ask for a temporary increase** of the mainframe limit, if the contract allows it. The CIO (head of IT) and finance decide in minutes. They compare the cost with the cost of compensation.
   - Publish the same status for all brands every 15 minutes: queue length, clearing speed and expected clear time.
2. **Lasting fix: priority levels at the gateway.**
   - Every message has a level. P1 is for deadline or legal work. P2 is for customers waiting on screen. P3 is for bulk work. The gateway serves the levels by weight (more turns for higher levels). It pauses P3 automatically when messages in the queue get older than a limit.
   - Each brand gets a **reserved share** of gateway capacity. A brand can borrow from others when they are not using theirs. Brands pay for what they reserve. This stops them asking for too much.
3. **Guardrail: one peak calendar for the whole group.**
   - Tax-year end, paydays, bank holidays, rate decisions and product launches go on one calendar. The group capacity manager owns it. Each brand sends a forecast eight weeks before. The platform team adds them up against the mainframe limit. Then they book extra capacity or delay batch work.
   - Rule: on "red" days, no batch work at P3 or lower priority runs between 12:00 and midnight. No change is made to the gateway.
   - Measure: P1 finishing time at p99 (99% finish within it) on calendar days. Also measure the gap between forecast and real peak for each brand.

**3. Key trade-offs**

| Decision | Gain | Cost |
|---|---|---|
| Deadline work first | Customers keep the tax benefit | Bulk work runs late tonight or tomorrow |
| More capacity | Clears faster | Mainframe charges. Needs the right contract terms |
| Reserved share per brand | Predictable. No shouting | Unused reserved capacity still costs money |
| Group calendar | Peaks are planned | Brands must forecast and share their plans |

**Where this stops working:** sometimes deadline work alone is more than the gateway can clear in the hours left. Then priority cannot solve it. Only more capacity can save the deadline, or proof that the received time counts. You need that decision in the first hour, not at 23:00.

**Edge cases and exceptions:**

- **Deadline messages that look like bulk work.** A brand may put many customer deposits into one file. Sort by what is inside, not by how it arrived. If not, the file gets delayed with the internal transfers.
- **Retries from impatient apps.** Customers press "pay" again. This adds to the queue and may book the payment twice. Make the gateway idempotent (the same payment ID is only processed once) before it sorts by priority.
- **Midnight in different systems.** One brand's clock may use UTC and another local time. Then "before midnight" means two different moments. Agree in advance which time record counts legally.

#### Follow-up question and quick answer

> **Follow-up:** One brand's director says their brand reserved more capacity, so it should go first. Are they right?
>
> **Quick answer:** On a normal day, reserved capacity decides the shares. In a declared incident, the rule about harm to customers is stronger. A deadline deposit from any brand goes before a payment with no deadline from the brand that reserved more. Write this exception into the capacity rules now, so the war room never argues about it again.

> 🔗 **Go deeper:** [Q160. Payday queue exposes unowned shared bottlenecks](#perf-m04/h-q160-payday-queue-exposes-unowned-shared-bottlenecks) · [Q225. Mainframe session budget across 70 cloud services](#perf-m05/h-q225-mainframe-session-budget-across-70-cloud-services) · [Q77. Twelve gateway units disagree about a sick mainframe](#perf-m02/h-q77-twelve-gateway-units-disagree-about-a-sick-mainframe)

### Q458. Black Friday bridge of 140 people cannot decide

> **Scenario.** At 00:00 a retail group starts Black Friday across 18 brands. By 00:07 checkout errors reach 9%. At 00:25 they are still 9%. 140 people are on one call. Four teams each show a green dashboard for their own service, and nobody can say which part is full. Rolling back the evening's pricing release needs three vice-presidents to approve. How do you take control in the next five minutes? What peak-day working model, signals and decision rights do you set up before the next peak?

> **The idea:** A large call with no leader can't decide. Put one person in charge and watch the whole customer journey.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:**

- It is the biggest sales night of the year, and almost one checkout in ten fails.
- After 25 minutes, nobody has done anything about it.
- Everyone is on the call, and every team says "not us".
- The obvious action is to undo the evening's release. It is waiting for three senior managers.
- The incident is long because the company cannot decide, not because the fault is hard.

**The everyday analogy:** the lights keep going off at a wedding hall. 140 relatives crowd into the fuse room, each shining a torch on the one switch they brought. Nobody is in charge. The electrician who put up new party lights that evening needs three uncles to agree before unplugging them. A good wedding planner empties the room and names one person to decide. The new lights come out first, because it is cheap to plug them back in.

Where the analogy stops: a hall has one fuse board. A checkout has dozens of shared parts, so you also need a map of what depends on what.

#### Architectural answer

**1. Root cause / core challenge**

There are three gaps. At first, none of them is technical.

- **Nobody is in command.** With 140 people on one call, deciding is impossible. If 20 people each speak for a minute, 20 minutes are gone. That is roughly what happened.
- **Teams watch parts, not the customer's path.** Each team's dashboard shows its own error rate and average delay. A checkout can fail 9% of the time while every part is "green". That is because the fault is **between** the parts. For example:
  - a shared connection pool that is full
  - a limit on parallel requests at the gateway
  - a timeout shorter than a dependency's p99 (the time 99% of its requests finish within)
  - the pricing release adding one more call for each basket line

  Averages hide full resources. Nobody is watching how full the shared resources are.
- **Approval rules are too slow for an incident.** A rollback (going back to the old version) is the cheapest action that can be undone. The timing points at the evening's release. Yet it needs three approvals at midnight.

**Worked example:**

- 140 people × 25 minutes is about 58 hours of senior staff time spent listening.
- All that time, 9% of checkouts fail every minute.
- With five leads on the main call, and at most eight people on each smaller call, the first decision would have come within minutes.

**How to prove the technical cause:**

- Search the distributed traces (records of one request across services) for failed checkouts. Group them by the first step with an error or timeout.
- Show how full each shared part on the checkout path is: pool connections in use against the maximum, queue length, CPU throttling (CPU being held back).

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
   - Say on the call: "I'm the incident commander. Everyone who isn't a lead, please drop to your team's breakout bridge (a smaller call)." Name an operations lead, a communications lead and a scribe (note taker). Set up three small calls: checkout and payments, pricing release, shared platform. Leads report every ten minutes.
   - **Watch one signal:** checkout success rate by step and by brand, taken from traces, not from team dashboards. Ask each team for one thing only: "show me how full your resources are", not "show me errors".
   - **Undo the pricing release now.** The timing matches. Undoing it is cheap and can itself be undone. Keeping it costs about 9% of orders every minute. Call the one senior manager on duty, get a yes within two minutes, and record it. If errors do not move within ten minutes, you have ruled out one cause at low cost.
   - At the same time, turn off optional work on the checkout path: recommendations, loyalty look-ups, extra address details.
2. **Lasting fix: a set way of working for peak days.**
   - **Roles.** A named peak commander and deputies for each shift. They are trained and have practised. Their authority is written down.
   - **Decision rights.** During a declared peak period, the incident commander may undo any release from the last 24 hours. They may also switch off any feature marked as safe to drop. No more approval is needed. Senior managers are told, not asked.
   - **Signals.** One dashboard per brand that follows the customer's path: success rate and p99 for browse, add-to-basket, checkout and payment. Add alerts on how fast the error budget (allowed failures) is being used. Add a board showing how full every shared part is. Every shared part on the checkout path has a named owner.
   - **Change policy.** No changes from 72 hours before the peak. Any exception needs a tested way to undo it.
3. **Guardrail.** Two practice exercises (game days) before each peak. One is technical: create a full connection pool on purpose and check that the board shows it. One is about people: run the incident call and time the first decision. Success means a decision to act within 10 minutes of an alert on the customer's path.

**3. Key trade-offs**

- A rollback approved in advance may undo a release that was not the cause. That loses a feature for one night. A 9% checkout failure costs far more.
- Small calls can hide useful talk. So leads must report, and every call can see the scribe's timeline.
- A change freeze delays real fixes. Allow an emergency route through the peak commander.

**Where this stops working:** the fault may be in a third party, such as a payment provider or fraud vendor. Then undoing releases and watching your own resources will not find it. You need a success rate for each outside service, and an agreed switch to a backup provider.

**Edge cases and exceptions:**

- **A release you cannot undo.** The pricing release may have changed data or a cache format. Then old code may fail on the new data. Every release near a peak must add the new format before removing the old one (expand-and-contract), so undoing it is safe.
- **18 brands, one bad brand.** One brand's checkout may fail while seventeen are fine. Undoing the release for all of them may harm the healthy ones. Look at the signal for each brand before you decide.
- **The commander is wrong.** A blameless review (one that does not blame people) should test the way the decision was made, not the person. Record what was known at each decision, so reviewers judge it on that.

#### Follow-up question and quick answer

> **Follow-up:** Three vice-presidents say that rollback without their approval takes away their control of important releases. How do you get their support?
>
> **Quick answer:** Give them control before the peak, not during it. They approve the list of releases that can be undone at once, and the limits that trigger it. Show how many orders the 25-minute delay lost. Their control moves from approving in the moment to approving the rule.

> 🔗 **Go deeper:** [The four roles](#sre-incident-command/h-the-four-roles) · [War-room etiquette](#sre-incident-command/h-war-room-etiquette) · [Q183. Nine hundred APIs with no shared definition of fast](#perf-m04/h-q183-nine-hundred-apis-with-no-shared-definition-of-fast)

### Q459. Surprise album drop overwhelms the licence service

> **Scenario.** At 00:00 a superstar releases a surprise album on a social music app. By 00:02 song starts are 25 times normal, and every play needs a DRM licence (copy-protection key). The CDN serves the audio easily. But by 00:05 licence p99 is 4 s and 30% of plays fail, so users retry and add more load. The licence service was sized for normal evenings. What do you do in the next 15 minutes, and how do you change licence issuing and capacity planning for the next surprise release?

> **The idea:** One small step needed for every play can stop the whole service. Protect it, and stop retries from adding load.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:**

- A famous artist released an album with no warning, and millions of fans pressed play at once.
- The music files are fine, because a content delivery network (CDN, servers close to users) sends them.
- But every song also needs a small digital key that proves the listener may play it.
- The service that gives out keys cannot keep up.
- Fans who see an error press play again, which makes it worse.

**The everyday analogy:** a cinema has a huge hall and one ticket window. A surprise premiere fills the entrance area. The hall has seats for everyone, but every person needs a ticket stamp, and people turned away join the back of the queue again. A smart manager sells one ticket for all three films, instead of one ticket per film.

Where the analogy stops: cinema visitors who are turned away wait in line. Apps retry automatically in milliseconds. So a cinema queue grows slowly, but a retry storm grows almost at once.

#### Architectural answer

**1. Root cause / core challenge**

On the path from "play" to sound, the licence service is the only step that happens for every play and every user, and cannot be cached. The CDN handles 25 times more audio, because the audio is the same for everyone. Licences are personal, so the CDN cannot help.

Two things multiply each other.

- **Retries add load.** 30% of requests fail, and apps retry up to three times at once.
  - The load is 1 + 0.3 + 0.09 + 0.027 ≈ **1.42 times** the 25-times surge.
  - That is about **35 times** normal.
- **Requests pile up.** Little's law says: requests in progress = rate × time.
  - The rate is 35 times higher.
  - p99 (the time 99% of requests finish within) is 4 s instead of, say, 100 ms (illustrative).
  - So requests in progress grow by about 35 × 40 = **1,400 times**.

Thread pools, connection pools and the key-store client all fill up, so delay grows more. This is a metastable loop (a bad state that keeps itself going). Even if no more fans arrived, the retries alone would keep the service overloaded.

Also check how licences are designed. The app may ask for a licence **for each track**, and fetch licences for the next tracks in advance. Then one album play makes many licence calls for each listener.

**How to prove it:**

- licence requests per second, split into first tries and retries (use a retry header or a try counter)
- calls per track compared with calls per session
- how full the pools are on the licence service

**2. Production architectural fix**

1. **First 15 minutes: stop the retry loop and protect first plays.**
   - **Limit what you accept, and tell apps when to retry.** At the entry to the licence service, set a limit on requests at once. Use the number it can handle at normal speed. Reject the rest at once with a 503 (service unavailable) and a random retry delay (for example 5 to 30 seconds). A quick, cheap "no" is better than a slow failure.
   - **First play before fetching ahead.** Drop or delay licence requests for upcoming tracks. A fan waiting for track 1 matters more than track 7.
   - **Make licences last longer.** Increase the licence lifetime for this release, so each listener needs fewer renewals tonight. Stay within what the rights holders (owners of the music) allow.
   - **Add instances** to the licence tier, which keeps no data. Do this after you limit requests, so new instances are not flooded while they start up.
2. **Lasting fix: fewer, cheaper licences.**
   - **One licence per listener per release, not per track.** If the content keys allow it, return the keys for the whole album in one answer. This alone divides licence calls by the number of tracks.
   - **Give the licence early.** When a listener opens the album page, request the licence in the background, before they press play.
   - **Well-behaved apps.** Apps wait longer after each failure (exponential back-off), with a random part (full jitter). They stop after a set number of tries and obey the server's retry delay. A remote off switch can stop fetching ahead for everyone.
   - **Keep licence signing close and fast.** Signing should use keys held in memory or cached locally, refreshed in the background. Do not call a remote key vault for every licence.
3. **Guardrail: plan for the surprise, not a normal evening.** Take the biggest jump in play starts seen in the last year, and multiply by a safety factor. Size the licence service for that. Also run a load test with a sudden 25 times jump and 30% forced failures. It must show the system recovers and does not get worse and worse.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fast 503 with retry delay | Breaks the loop in minutes | Some fans wait 5 to 30 seconds |
| One licence per album | Many times fewer calls | Rights holders and DRM (copy protection) vendor must agree |
| Longer lifetime | Fewer renewals | Slower to cancel access if an account is misused |
| Capacity sized for peaks | No incident | Unused capacity most evenings |

**Where this stops working:** rights holders may insist on a key per track with a short lifetime. Then you cannot use one licence per album. The licence tier itself must then grow within seconds. That means ready, warm capacity, sized for surprise releases.

**Edge cases and exceptions:**

- **Offline downloads.** Fans who download the album ask for many long-lived licences at once. A "download all" button can be worse than play. Limit downloads per user separately from play.
- **Different DRM systems per platform.** Phones and browsers may use different DRM systems with different licence servers. So one platform can fail while another is fine. Watch success for each platform, not only the total.
- **Hiding the error.** An app that shows "playing" while it waits for a licence leads to silent skipped songs. Show a short "getting ready" message, so users do not tap again.

#### Follow-up question and quick answer

> **Follow-up:** The product team asks if you can simply cache licences at the CDN, like the audio. Why not?
>
> **Quick answer:** A licence is tied to one user and device, and carries usage rules. A shared cached copy would let anyone play with someone else's licence. You can move the cheap part to the edge: checking who is asking, and saying "no" quickly when the origin (main server) is full. The licence itself stays personal.

> 🔗 **Go deeper:** [Pattern: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter) · [Q239. Retry amplification across five layers](#sa-m05/h-q239-retry-amplification-across-five-layers) · [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm)

### Q460. Rate shock overloads a shared pricing service

> **Scenario.** At 12:00 a central bank announces a surprise interest rate cut. By 12:03 a banking group's mortgage, savings and share-trading apps across four brands see 15 times normal traffic, all calling one shared rates and pricing service. By 12:08 its p99 is 5 s. Share order entry, which needs a price for every check before a trade, starts timing out while customers are only looking at mortgage rates. What do you put first right now, and how do you control priority on shared services before the next market shock?

> **The idea:** A shared service that treats all callers alike lets browsing crowd out trading. Give each group a level and its own share.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:**

- A surprise interest rate cut sent customers rushing to check mortgage and savings rates.
- All those look-ups go to one shared pricing service.
- The same service is used to approve share trades.
- Now trades fail at exactly the moment markets move, because people browsing mortgage rates use up the capacity.

**The everyday analogy:** a hospital pharmacy serves both the emergency ward and a long queue of patients collecting repeat medicines. After a big local accident, emergency orders wait behind the queue, because the pharmacy serves in order of arrival. A good hospital has a separate emergency window.

Where the analogy stops: the waiting patients still need their medicine. Browsing customers are happy to read a rate that is a minute old. That makes them much easier to serve.

#### Architectural answer

**1. Root cause / core challenge**

The shared service treats all callers the same. Brokerage pre-trade checks (checks before a share order) must be fast and have a strict time limit. Mortgage browsing does not, but there is much more of it.

Some illustrative numbers show why.

- Say the service normally runs at load N, and brokerage is 10% of it.
- It can handle 4N.
- At 15 times traffic, the load is 15N.
- Brokerage alone is 1.5N, well within capacity.
- But requests are served in order of arrival, so every caller waits in the same queue.
- So brokerage gets the same 5 s p99 (99% finish within it) as browsing, and its pre-trade timeout fails.

The data itself changed **once**, at 12:00. Every browsing call calculates or fetches a rate table that is the same for thousands of customers. Most of the load can be avoided.

There is also a gap in the rules. Nobody ever ranked the service's users by how important they are. So the only thing to do was "add more servers and hope".

**How to prove it:**

- request rate and p99 split by calling app (client ID or subscription key) and by operation
- this should show that browsing is most of the traffic while brokerage timeouts rise
- the cache hit ratio (share of reads answered from cache) for rate tables, probably near zero

**2. Production architectural fix**

1. **First 15 minutes: protect brokerage.**
   - **Route by caller.** At the API gateway, send brokerage calls to their own group of pricing service instances. Use a deployment that already exists, or copy one from the same image. Then they no longer share a queue.
   - **Limit browsing per caller.** In Azure API Management, `rate-limit-by-key` can use one counter per calling app. This limits mortgage and savings browsing and returns 429 (too many requests) with a `Retry-After` header. Microsoft Learn says the counters are kept per gateway and are never exact. So leave some margin in the limits.
   - **Answer browsing from a cache.** Publish the new rate tables once, as a read-only document with a version number. Answer browsing from a 30 to 60 second cache. That turns thousands of calculations a second into one.
2. **Lasting fix: levels of users on every shared service.**
   - **Rank the callers.** Tier 0 is trading and payment approval. Tier 1 is customer actions that move money or change data. Tier 2 is browsing, quotes and analytics. Each caller is listed in the API catalogue with a tier and a limit.
   - **Keep capacity for each tier.** Tier 0 gets its own deployment (a bulkhead, a separate section), with spare capacity sized for a market shock. Tiers 1 and 2 share. When overloaded, tier 2 requests are dropped first.
   - **Send the importance with the request.** The gateway sets a priority header (never trust one from the client). The service can then also drop by tier inside its own queues.
3. **Guardrail and rules.**
   - The design authority (approval group) for shared services approves new callers and their tier.
   - The group pays for tier 0 reserved capacity. Tier 2 callers pay per call, which discourages apps that call too often.
   - Twice a year, a practice exercise repeats a sudden 15 times jump. It checks that tier 0 p99 stays within its SLO (service level objective, the target).
   - Measure tier 0 p99 and timeout rate during every market event.

```xml
<!-- shape only - check the current docs -->
<rate-limit-by-key calls="2000" renewal-period="10"
  counter-key="@(context.Subscription.Id)"
  retry-after-header-name="Retry-After" />
```

**3. Key trade-offs**

- Reserved tier 0 capacity is partly unused on quiet days. Think of it as insurance against a trading outage on a day when markets move.
- Browsing customers see rates up to a minute old. Show "rates updated at 12:00", so they trust what they see.
- Tiers cause arguments about who is tier 0. Keep tier 0 small, and tie it to legal or contract time limits.

**Where this stops working:** tier 0 demand alone may be more than its reserved capacity, for example in a market crash where everyone trades. Then separating traffic cannot help. You need to cache prices for pre-trade checks, with a maximum age that the risk and compliance teams approve.

**Edge cases and exceptions:**

- **Hidden tier 0 callers.** A tier 2 app might call a tier 1 service that calls pricing. The request then gets the wrong priority. Pass the original tier along the whole call chain, or tag it by the user action that started it.
- **Cache stampede when new rates are published.** If every cache entry expires at once, all of them reload together. Publish by version, and let caches switch to the new version instead of expiring.
- **Brokerage needs live prices, not rate tables.** Pre-trade checks may need market prices that change every second. Caching a table does not help there. Only separation does.

#### Follow-up question and quick answer

> **Follow-up:** Each of the four brands wants its own pricing service, so it never depends on the others. Do you agree?
>
> **Quick answer:** Not for the pricing logic. One pricing model avoids four different answers to the same question. Split the **deployment** by tier, not by brand. Then trading is separated from browsing in every brand, with one model and one place that publishes rates.

> 🔗 **Go deeper:** [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [6. Priority: shoppers high, jobs low](#db-cosmos-partitioning/h-6-priority-shoppers-high-jobs-low) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform)

### Q461. Influencer video saturates the group ERP link

> **Scenario.** At 19:40 an influencer's video shows a kettle sold by one of a retail group's small brands. By 19:44 that brand's traffic is 60 times normal, and every product view checks stock in an on-premises ERP over the group's shared ExpressRoute link. By 19:49 the link is 95% full, and stock checks for all 12 brands have slowed from 40 ms to 1.2 s. What do you do now, and how do you stop one brand's viral moment from slowing the whole group again?

> **The idea:** A viral product makes thousands of identical checks across one shared link. Browsing shouldn't call the source system each time.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:**

- A video made one small brand's kettle famous for an evening.
- Each time someone looks at the kettle, the website asks the ERP (the company's main business system) "is it in stock?"
- The question travels over the group's private network link.
- The link fills up, so every brand's stock checks slow down. Shoppers on other sites wait too.

**The everyday analogy:** a block of flats has one lift. One flat has a huge party, and guests use the lift all evening. Every other resident waits, though they did nothing different. The fix is a guest list at the gate, stairs for party guests, and a rule that parties book the lift.

Where the analogy stops: party guests really need the lift. Most stock checks do not need the warehouse system at all, because the answer hardly changes from one second to the next.

#### Architectural answer

**1. Root cause / core challenge**

Browsing traffic makes synchronous calls (the page waits for the answer) over a shared link, to the system of record (the official data source). Almost all views of the viral brand are for **one product**. So thousands of identical questions a second cross the link and get the same answer.

Queueing on the link explains why everyone slows down.

- At 95% use, the waiting factor ρ ÷ (1 − ρ) is about **19**.
- At 50% it is about 1.
- So a 40 ms stock check takes over a second.

The ERP has not become slower per request. Packets wait in line, TCP (the network protocol) slows its sending, and the ERP's connection pool fills. Twelve brands share that queue.

The deeper cause is the design. It sends "is it in stock?" questions to a transaction system over a hybrid link (cloud to own data centre). These are mostly reads and need no exact answer. A product page needs "available or not", not the exact count.

**How to prove it:**

- Look at the circuit metrics `BitsOutPerSecond` and `EgressBandwidthUtilization`. Microsoft Learn lists both on the circuit resource.
- Compare them with stock-check request rate by brand and by SKU (product code), from the API gateway.
- One SKU taking most of the traffic confirms the fix.

**Worked example:**

- Traffic is 60 times normal, and 95% of views are for one SKU.
- Use a 5-second stock cache with single-flight (one caller fetches, the rest wait) on 40 gateway or app instances (illustrative).
- At most 40 ÷ 5 = **8 calls a second** for that SKU cross the link, however many views there are.

**2. Production architectural fix**

1. **First 15 minutes: protect the other eleven brands.**
   - **Cache stock for browsing.** Turn on a short stock cache (5 to 30 seconds) for product views. Group identical requests into one (request coalescing). Start with the viral SKU. Show a range ("in stock", "low stock"), not a number.
   - **Check exact stock only at add-to-basket and checkout.** That is where an exact answer matters.
   - **Limit the viral brand's stock calls** at the gateway, so it cannot take more than its share of the link. Extra views get the cached answer.
   - **Ask the network team about spare capacity.** Microsoft Learn says you can increase a circuit's bandwidth without downtime if the port has room. But you cannot reduce it later. It is a valid option, but not the first one.
2. **Lasting fix: browsing never crosses the link.**
   - **Copy stock to the cloud.** The ERP publishes each stock change as an event, using change data capture (reading changes from the database) or ERP outbound messages. A cloud store or cache receives them, and product pages read it. The link then carries only changes: a few hundred stock updates a second instead of every view.
   - **Keep the link for transactions** (reservations, orders). Give each brand a limit at the hybrid API gateway.
3. **Guardrail: rules for the whole group.**
   - No synchronous call to your own data centre on a browsing path. Architecture review rejects new ones.
   - The network platform team owns the link capacity. Each brand has a budget. Alert when `EgressBandwidthUtilization` is above 70% (illustrative). Forecast each quarter, including "one brand at 60 times".
   - The group design authority (approval group) owns these rules. Brand architects must follow them. Success means no slowdown across brands caused by one brand's traffic.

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
| Stock cache for browsing | Quick relief | Rarely, a "low stock" item shows as available |
| Stock copy in the cloud | Link carries only changes | You must run the event pipeline and check it against the ERP |
| Limits per brand | One brand cannot harm others | A viral brand gets cached answers, not live ones |
| Bigger circuit | Simple | Cannot be reduced later. Only treats the symptom |

**Where this stops working:** sometimes stock is truly limited, such as a release of 500 items. Then a cached "available" lets too many people add it to the basket. You need a reservation counter in the cloud, owned by the cloud side, and checked against the ERP later.

**Edge cases and exceptions:**

- **Late stock updates after a delivery.** If change events stop flowing, products show "out of stock" after a delivery. Alert on event delay. When the delay passes a limit, fall back to a live check with a rate limit.
- **Bots reading stock.** Viral products attract bots that check every size and colour. Bot protection at the network edge removes this load before any cache.
- **Batch traffic on the same link.** The ERP may also send price or catalogue files over the same link in the evening. That fills the link too. Run large transfers outside busy shopping hours.

#### Follow-up question and quick answer

> **Follow-up:** The finance team asks why you cannot just double the circuit and skip the replication project. What do you say?
>
> **Quick answer:** Doubling buys room for one more viral moment. You cannot take the cost back, because circuit bandwidth cannot be reduced. Copying stock to the cloud removes the dependency completely. It also makes every product page faster by the 40 ms round trip. Do both if you must, but pay for the copy as the real fix.

> 🔗 **Go deeper:** [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times) · [Q152. ERP caps flash-sale reservations at 300 TPS](#perf-m03/h-q152-erp-caps-flash-sale-reservations-at-300-tps) · [ExpressRoute](#azs-networking/h-expressroute)

> **Mini-challenge:** It is 10:02 in the war room. A trainer brand's limited release of 2,000 pairs went live at 10:00. The product page checks stock on every view. There are 12,000 views a second on one SKU. Stock-service CPU is at 96%, p99 is up from 50 ms to 2 s, and 25% of checks fail. The app retries a failed check twice, at once. One engineer proposes a 5-second cache with single-flight on the 30 product-page pods. The product owner says a cache will oversell. Who is right?

<details><summary>Answer</summary>

First, measure the problem.

- 25% fail, and there are two immediate retries.
- The load is 1 + 0.25 + 0.0625 ≈ 1.31 times.
- That is about 15,750 checks a second, not 12,000.
- At 96% busy, the waiting factor ρ ÷ (1 − ρ) is 0.96 ÷ 0.04 = 24. At 50% it is 1.
- That is how 50 ms became 2 s.

Both are right, about different questions.

- The product page only needs "available or not". A 5-second-old answer is fine there.
- The cache limits calls for that SKU to 30 ÷ 5 = 6 a second. That is about 2,600 times fewer.
- But the sale itself must never trust the cache. If it did, 2,000 pairs could become, say, 2,400 orders (illustrative).

The fix has three parts:

1. Cache the page check, with single-flight.
2. At add-to-basket, let an atomic reservation counter (it changes in one safe step) decide who gets a pair.
3. Replace immediate retries with back-off (longer waits) plus jitter (a random part).

See [Q456](#perf-m10/h-q456-broadcaster-share-turns-one-comment-thread-hot), [Q459](#perf-m10/h-q459-surprise-album-drop-overwhelms-the-licence-service) and [Q461](#perf-m10/h-q461-influencer-video-saturates-the-group-erp-link).

</details>

## Recovery storms: thundering herds and cold restarts (Q462–Q469)

### Q462. Synchronised TTLs expire a million products at once

> **Scenario.** A marketplace fills its product cache at 03:00 every day with a six-hour TTL. At 09:00:00, as the morning peak grows, all 1.2 million keys expire together. By 09:00:20 the catalogue database gets 70,000 queries a second instead of 2,000. By 09:01 product page p99 is 4 s, with many identical queries for popular items running at the same time. What do you do in the next five minutes, and which changes to expiry and cache filling stop this every morning?

> **The idea:** Keys loaded together with one lifetime expire together. Spread the expiry, and let one request refill each key.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:**

- Every night, a job loads every product into the cache at the same moment.
- Each product is set to expire in exactly six hours.
- So at 09:00, just as shoppers arrive, the whole cache empties in one second.
- Every page then asks the database at once.
- It will happen again tomorrow at 09:00 unless the expiry design changes.

**The everyday analogy:** at a hotel breakfast, staff fill every food tray at 03:00. A rule says all trays are cleared at 09:00 exactly, just as the tour groups walk in. Every guest queues at the kitchen window. The chef cooks the same omelette forty times, because nobody checks whether one is already being made.

Where the analogy stops: a real chef notices the repeated orders. A database runs every identical query in full, because each arrives as a separate request.

#### Architectural answer

**1. Root cause / core challenge**

Two problems happen together.

- **Everything expires at once (cache avalanche).** All keys were written within minutes of 03:00 with the same six-hour TTL (time to live). So they all expire within minutes of 09:00. The bulk load turned a steady flow of expiries into one big drop.
- **No request grouping (cache stampede).** When a popular product's key expires, every request that misses runs the same database query. 70,000 queries a second against a normal 2,000 is **35 times** the load, and many are copies.

The timing makes it worse. 09:00 is the morning peak, so the misses arrive on top of rising traffic. At 35 times load the database queues, and p99 reaches 4 s. Slow answers keep keys "empty" longer, so even more requests miss.

**How to prove it:**

- At 08:55, a chart of remaining TTL for cached keys shows almost all near zero.
- The database's most frequent queries show the same product IDs repeated.
- The cache miss rate per second jumps at exactly 09:00:00 every day.

**Worked example:**

- Add jitter (a random part) of ±10% to a six-hour TTL. Keys then expire over a 72-minute window.
- 1.2 million ÷ 4,320 seconds ≈ **280 expiries a second**.
- Most of those are rarely viewed products that nobody asks for.
- With request grouping on 50 pods (illustrative), a popular product causes at most 50 refills, not thousands.
- With a distributed lock (one lock shared by all pods), it causes one.

**2. Production architectural fix**

1. **First 15 minutes: refill popular items and protect the database.**
   - **Reload the popular products now, most popular first.** Run the loading job for the top products by traffic (say the top 50,000, illustrative) with random TTLs. That covers most page views in a minute or two.
   - **Limit database queries running at once** in the catalogue service (a bulkhead, with a fixed number per pod). Extra requests wait briefly for a query already running, or get a "try again" page, instead of queueing in the database.
   - **Add read replicas** (copies for reading) if the database has them. That takes minutes, so it helps the end of the incident, not the start.
2. **Lasting fix: expiry and loading designed for peaks.**
   - **Add jitter to every TTL.** Use six hours ±10 to 20%, so expiries spread out. Do the same for the loading job's writes.
   - **Group misses.** In .NET, `HybridCache` lets only one caller per key run the load function in each instance. Microsoft Learn notes this does not work across instances. With 50 pods, add a short distributed lock, or accept up to 50 refills per popular key.
   - **Soft expiry with background refresh.** After the soft TTL, keep serving the old value while one caller refreshes it (stale-while-revalidate). Remove it completely only much later.
   - **Refresh when data changes, not by the clock.** Product data changes when sellers edit it. Publish change events and update or remove those keys. The TTL is then a safety net of hours, not the main way to stay fresh.
   - **Stop the 03:00 bulk load.** Load only popular products after deployments or cache restarts. Let the rest load when someone asks.
3. **Guardrail.** Check the TTL spread every hour. Alert when more than a set share of keys (say 5%, illustrative) would expire in any one minute. Once a quarter, load-test the morning peak with an empty cache.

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

- With jitter, some products refresh earlier than six hours. That is a little more database load, but no sudden drop.
- With stale-while-revalidate, a shopper may see a price that is seconds or minutes old. Prices must be checked again at basket and checkout anyway.
- Clearing by change events needs a reliable event feed. A lost event leaves an old product until the TTL safety net catches it.

**Where this stops working:** the cache itself may restart (a failover, or the whole node losing its data). Jitter does not help then, because everything is empty at once. You need a warm standby cache, or a slow increase of traffic onto the empty cache.

**Edge cases and exceptions:**

- **"Not found" results.** A deleted or wrong product ID misses every time and goes to the database. Cache "not found" for a short time. If not, bots asking for random IDs will get past the cache.
- **Jitter on very short TTLs.** On a 10-second TTL, ±10% jitter is only one second. That does not spread much at high traffic. For short TTLs, use request grouping and background refresh instead.
- **Price changes at 09:00.** Sellers may schedule price changes for 09:00. Clearing by events then creates its own burst. Apply scheduled changes a few at a time over some minutes.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set a 24-hour TTL, so nothing expires during the day?
>
> **Quick answer:** That only moves the problem to the next load, and makes every product up to a day old. The problem is that everything expires at once and requests are not grouped. It is not the length of the TTL. Jitter, request grouping and change events fix it with any TTL.

> 🔗 **Go deeper:** [Stampede fixes](#sd-caching/h-stampede-fixes) · [Q518. HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod)

### Q463. Forty million apps resync the moment service returns

> **Scenario.** At 14:25 a social app's API returns after a 25-minute region outage. By 14:26 request rate is nine times normal. 40 million apps retry every five seconds exactly, and each downloads its full timeline and unread counts instead of only the changes (a delta). By 14:31 the API fails again, and recovery keeps going in circles. How do you bring the service back now without a third failure? What do you change in the app and server so the next recovery is smooth?

> **The idea:** Apps that all retry at the same moment can knock the service down again. Spread the retries and limit what gets in.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:**

- After a 25-minute outage, the service came back.
- Every phone that had been waiting asked for everything at once.
- Each phone retries every five seconds, at the same moments as the others.
- Each one downloads its whole feed, not just what it missed.
- The service fails again, the phones retry again, and the cycle repeats.

**The everyday analogy:** a toll gate on a highway reopens after a lorry crash. Every waiting driver drives forward at once. Drivers who do not get through in five seconds go back and try again, sounding their horns, so the gate never clears. A traffic officer lets cars through one lane at a time and tells the rest to wait ten minutes. That clears it faster.

Where the analogy stops: drivers can see the queue and choose to wait. Phones cannot see anything. They do exactly what their code says.

#### Architectural answer

**1. Root cause / core challenge**

This is a **metastable failure**: the system works at normal load, but the load of recovering keeps it down. Three things keep the loop going.

- **Retries at the same moment.** A fixed five-second wait with no jitter (random part) keeps the apps arriving in waves. 40 million apps retrying every five seconds could send up to 8 million requests a second. Even part of that gives the nine-times-normal load seen.
- **Full reload for each app.** Each app downloads its full timeline and unread counts. Say a full sync (reload) costs about 10 times a delta (only the changes) (illustrative). Then the backend work is roughly 9 × 10 = **90 times** a normal minute's work.
- **Empty caches.** After 25 minutes down, the timeline and count caches have expired or are empty. So every request goes further into the system.

Capacity that is fine for normal traffic is about 100 times too small for this recovery. And every failure guarantees another wave.

**How to prove it:**

- request rate per second shows a saw-tooth pattern that repeats every five seconds
- requests split into "full sync" and "delta"
- cache hit ratio after recovery
- number of different clients each minute (close to all 40 million)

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
   - **Control who gets in, at the edge** (the first servers users reach). Let in a fixed share of clients, for example 10% first, chosen by a hash of the user ID. Reject the rest with a 503 (service unavailable) and a **random** retry delay (say 60 to 600 seconds). Do this before login checks or any backend call, so rejecting costs almost nothing.
   - **Send a "lite sync" from the server.** A flag makes the sync endpoint return only the newest 20 items and cached unread counts. It does not return the full timeline, whatever the app asks for.
   - **Fill the caches** for the users you let in before you let in more.
   - **Increase slowly.** Raise the share in steps (10, 25, 50, 100%) every few minutes. Only do it while p99 (99% of requests finish within it) and error rate stay within target.
2. **Lasting fix: apps that recover politely.**
   - **Retry with longer and longer waits** (exponential back-off) plus full jitter, with a maximum. Always obey the server's retry delay. A fixed wait is a bug.
   - **Delta sync.** The app keeps a sync cursor (a marker of where it got to) and asks for "changes since cursor". The server returns the changes, or says "too old, fetch the first page only".
   - **Remote settings served from a CDN** (servers close to users). The server can use them to tell all apps "wait for N minutes" even when the API is down.
3. **Lasting fix: a server that protects itself.**
   - Old app versions stay in use for months. So the server must apply limits whatever the app does:
     - request limits per user
     - dropping less important work first (posting and messaging come before background refresh)
     - lite sync as a standard recovery mode
   - Write a recovery runbook (step-by-step guide). Reopen by region and by share of users. Fill caches first. Increase only when health checks pass.
4. **Guardrail.** Every quarter, run a practice exercise. Cut a region for 20 minutes, then restore it, with real app behaviour copied at large scale. Success means normal p99 again in under 10 minutes, with no second outage.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Edge control by user hash | Stable, fast recovery | Some users wait up to 10 minutes |
| Lite sync | Less work per app | Users must scroll to load older items |
| Delta sync | Much less work every day, not just in recovery | Server must store cursors and handle unusual cases |
| Back-off with jitter | No waves | Some users reconnect a little later |

**Where this stops working:** many apps may be old versions that ignore retry delays and cannot do delta sync. Then the edge must take the full retry rate. So rejecting must be cheap enough for millions of requests a second. That means rejecting at the CDN or edge firewall, not at your API.

**Edge cases and exceptions:**

- **Push messages during recovery.** A push to 40 million users saying "you have new messages" causes the same rush again. Stop non-urgent pushes until you are back to 100%.
- **The same users always go first.** If the first 10% is always the same hash range, the same users always recover first. Change the hash salt (an extra value in the hash) for each incident.
- **Cursor too old.** The outage may be longer than the time the change log is kept. Then delta sync cannot give changes. Return "first page only", never a full history.

#### Follow-up question and quick answer

> **Follow-up:** Why not just scale the API to nine times normal before you open it again?
>
> **Quick answer:** Nine times the requests is about 90 times the work, with full syncs and empty caches. The data stores behind the API usually cannot grow that fast. Scaling helps after you reduce the work per request and control who returns. First control entry and use lite sync. Scale second.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [Q445. Fourteen million duplicate pushes after a failover](#perf-m09/h-q445-fourteen-million-duplicate-pushes-after-a-failover)

### Q464. Stand-in replay crowds out live card authorisations

> **Scenario.** At 11:00 a card company loses its link to the processor, and stand-in processing approves small payments offline. At 11:12 the link returns, and the stand-in system sends all 1.1 million stored payments at full speed for recording. By 11:14 live authorisation p99 has risen from 90 ms to 1.6 s, because replay and live traffic use the same ledger writes. Some authorisations near the scheme timeout are refused. What do you do now, and how should replay be designed afterwards?

> **The idea:** Replayed payments share the database with live ones. Live work needs first place, and the replay can go slowly.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:**

- For twelve minutes, a backup system approved card payments and stored them to record later. This is called stand-in processing.
- When the link came back, the backup system sent all 1.1 million stored payments at once.
- They compete with new card payments for the same ledger (the account records).
- New payments now take so long that some are declined at the shop.
- So customers are turned away by the clean-up after an outage that had already ended.

**The everyday analogy:** a railway parcel office wrote parcels on paper while its computer was down. When the computer returns, the only clerk types in all the paper slips. Meanwhile, people who want to buy tickets wait behind the pile. A sensible office types slips in a back room and serves the counter first.

Where the analogy stops: paper slips are not urgent. The stand-in payments do matter, because until they are recorded, customers' balances look higher than they really are.

#### Architectural answer

**1. Root cause / core challenge**

The replay (sending stored payments again) was designed to be correct, not to share. It sends every stored payment as fast as the link allows. It uses the same ledger write path, with the same priority as live authorisations (approval of a payment happening now).

Live authorisations have a strict time limit: the card scheme's timeout. When ledger writes wait behind the replay, live p99 (99% finish within it) rises from 90 ms to 1.6 s. Those that pass the timeout are declined, or approved by stand-in again. Each decline is a customer turned away.

Simple maths shows the replay does not need full speed.

- 1.1 million payments at 1,000 a second take about **18 minutes**.
- At 500 a second they take about **37 minutes**.

Recording stand-in payments some minutes later does no harm, if the customer's **available balance** already includes them.

This is the hard part. While stand-in payments are not recorded, available balances are too high. So live authorisations might approve spending the customer cannot afford. So simply pausing the replay swaps a speed problem for a credit risk.

**How to prove it:**

- live authorisation p99 and ledger write queue length, charted against replay rate
- ledger lock waits (time spent waiting for a row) split into live and replay
- declines with a timeout reason code since 11:12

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
   - **Pause or slow the replay** to a low fixed rate (for example 200 a second, illustrative) at the stand-in sender. Live p99 should be normal again within a minute.
   - **Put holds on the money first.** The ledger may support light holds (a temporary block on an amount). If so, put holds for stand-in amounts on each account in bulk. This is cheaper than a full record, and makes available balances correct again.
   - **Raise the replay rate in steps** while you watch live p99. Aim to finish within an hour.
2. **Lasting fix: replay runs in a low-priority lane that adjusts itself.**
   - **Separate lanes into the ledger.** Live authorisations and replayed payments use separate queues and worker groups. Live is always served first, with capacity reserved for it.
   - **Automatic speed control.** The replay controller speeds up slowly while live p99 is under target. It halves the speed when p99 passes a limit (additive increase, multiplicative decrease). Replay then uses whatever capacity is spare.
   - **Safe to repeat (idempotent).** Each stand-in payment keeps its original ID. If the replay restarts after a crash, nothing is recorded twice.
   - **Group by account.** Put each account's payments together to reduce lock competition on the busiest accounts. Do not replay a busy account at the same time as its own live payments.
3. **Guardrail.** A test in every release: cut the processor link for 15 minutes at peak live load, then restore it. Check that live p99 stays within its SLO (service level objective, the target) while the replay finishes. Alert when live p99 rises while a replay is running.

**3. Key trade-offs**

- A slower replay means payments are recorded later. Statements and dispute systems see them some minutes later. The holds keep balances correct in the meantime.
- Two lanes and a controller are more to run than "send everything". The controller can start as a fixed rate with a manual setting.
- Each hold must be released or turned into a payment exactly once. That needs careful reconciliation (checking records match).

**Where this stops working:** after a long outage, replay at spare capacity may take hours. If stand-in limits were generous, too-high balances become a real credit risk. Then the holds must be applied **during** the outage, from the stand-in system, not afterwards.

**Edge cases and exceptions:**

- **A reversal arrives first.** A refund or reversal of a stand-in payment may arrive before the payment is recorded. The ledger must accept a reversal for a payment it does not yet know, and match it later.
- **The same payment from two places.** The card scheme's clearing file (its daily list of payments) may also contain stand-in payments. Remove duplicates using the scheme's transaction ID.
- **Very busy merchant accounts.** Many stand-in payments may go to one shop or settlement account. Grouping by account then makes one huge group. Split those accounts into several smaller sub-ledger buckets.

#### Follow-up question and quick answer

> **Follow-up:** The operations team wants the replay finished before the end-of-day batch at 22:00. Does your self-adjusting controller promise that?
>
> **Quick answer:** Not by itself, so add a deadline. The controller works out the lowest rate needed to finish in time. It alerts if live spare capacity is below that rate. Here even 500 a second finishes in about 37 minutes. So the deadline only matters after much longer outages.

> 🔗 **Go deeper:** [The replay that caused a second outage](#messaging-failures/h-the-replay-that-caused-a-second-outage) · [Q32. Simultaneous replays starve live payment projections](#perf-m01/h-q32-simultaneous-replays-starve-live-payment-projections) · [Q466. Weekend backlog drains into a capped mainframe](#perf-m10/h-q466-weekend-backlog-drains-into-a-capped-mainframe)

### Q465. Six hundred pods fetch one snapshot and crash-loop

> **Scenario.** At 05:40, after an emergency node pool replacement, a grocer's 600 pricing pods start together. Each downloads a 2 GB price file from one storage account. By 05:46 downloads are throttled and take nine minutes. Liveness probes (health checks) kill pods after three minutes and restart them, so no pod ever becomes ready. Stores open at 07:00, and tills need prices. What do you do in the next 30 minutes, and how do you change start-up, probes and file distribution afterwards?

> **The idea:** If loading takes longer than the health check allows, the pod restarts for ever. Give start-up its own time limit.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:**

- After an emergency rebuild, all 600 copies of the pricing service started at once.
- Each tried to download the same 2 GB price file (the snapshot).
- The download now takes nine minutes.
- A health check kills any pod that does not answer after three minutes.
- So every pod restarts and starts the download again.
- Nothing ever finishes, and the shop tills need prices in about an hour.

**The everyday analogy:** six hundred cooks arrive at dawn. Each queues at one library shelf to copy the same thick recipe book, which takes nine minutes. Every three minutes, a manager sends home any cook who is not cooking yet. A new cook joins the back of the queue. No meal is ever made.

Where the analogy stops: real cooks would share one copy. Each pod works alone and does not know that 599 others are reading the same book.

#### Architectural answer

**1. Root cause / core challenge**

Two separate settings combine into a loop that can never succeed.

- **The download takes longer than the health check allows.** The liveness probe (a check that the pod is still working) kills after three minutes. The download takes nine. Each pod gets about a third of the file, is killed, and starts again from zero. Kubernetes also waits longer before each restart (back-off), so the next try starts later.
- **Everyone downloads the same file at once.**
  - 600 × 2 GB = **1.2 TB**.
  - To finish in nine minutes, all pods together need about 1,200 GB ÷ 540 s ≈ **2.2 GB a second**.
  - Because of the restarts, that amount is downloaded again and again.

A note on the "one storage account" in the scenario. Microsoft Learn's scalability targets page (updated December 2026) says standard accounts have no design limit on data sent out or request rate. But the read targets apply **per blob** (file).

One blob in the hot, cool and cold tiers can serve up to 5,500 requests a second. When one partition is overloaded, Azure Storage returns 503 Server Busy.

So the slowing here is most likely from the one busy blob, plus the node network speed. It is not a limit on the whole account. This matters for the fix: spreading reads over several copies helps. A bigger account does not.

**How to prove it:**

- pod events show liveness failures at three minutes
- storage metrics show 503 answers and data sent out
- node network speed is near its limit
- container logs show downloads starting again at 0%

**2. Production architectural fix**

1. **First 15 minutes: stop the loop and get some pods ready long before 07:00.**
   - **Stop the killing.** Change the deployment to add a `startupProbe` (a check used only during start-up) that allows more time than the download. For example, 90 × 10 s = 15 minutes. While it runs, Kubernetes does not run liveness or readiness checks.
   - **Reduce, then increase.** Lower the number of pods to what the tills need at opening (say 100, illustrative). 100 × 2 GB = 200 GB. At the same total speed that is about **90 seconds** of downloading. Then add pods in groups of 100.
   - **Spread the busy blob.** Copy the snapshot to several blobs (or a few accounts). Each pod picks one by a hash of its name, so no single blob takes all the reads.
2. **Lasting fix: a start-up that does not depend on everyone at once.**
   - **Download once per node, not once per pod.** A node is one machine that runs many pods. A node-level cache fetches the snapshot once and saves it on the node's local disk. A DaemonSet (one helper per node) or a start-up step can do this. Every pricing pod on that node reads it locally. With 40 nodes (illustrative), 40 downloads replace 600.
   - **Send only changes.** Most prices do not change daily. A base snapshot plus a small daily change file cuts 2 GB to megabytes on most starts.
   - **Start from the last good copy.** Keep the previous snapshot on a saved disk or the node's local disk. Become ready using it, then refresh in the background. Do this only if business rules allow prices a few hours old at start-up.
   - **Readiness means "can price". Liveness means "is not stuck".** Liveness never depends on the snapshot.
3. **Guardrail.** Set a start-up time budget in the platform standard (for example, ready within 5 minutes when the whole fleet starts cold). Test it with a practice exercise that replaces a node pool at peak. Alert when restart counts rise across a deployment.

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
| Startup probe | Ends the loop at once | A truly stuck start takes longer to notice |
| Increase in stages | Ready pods within minutes | Less capacity at first |
| Node-level cache | Many times fewer downloads | A DaemonSet and disk space to manage |
| Change-only snapshots | Small, fast starts | Versions of base and changes must match correctly |

**Where this stops working:** prices may need to be correct to the minute at start-up, for example a legal price change at opening. Then an old local snapshot is not allowed. The snapshot must be sent to the nodes before time and checked before the pods start.

**Edge cases and exceptions:**

- **Half files that look complete.** A pod killed during download may leave a cut-off file on a shared node disk. Download to a temporary name, check a checksum (a value that proves the file is whole), then rename in one step.
- **The autoscaler adds nodes during the rush.** New nodes start empty and join the rush. Download the snapshot when a node starts, before pods are placed on it.
- **Tills that keep prices.** If tills keep yesterday's prices offline, opening may be safe even if pods are late. Confirm this with store operations before taking risky shortcuts.

#### Follow-up question and quick answer

> **Follow-up:** Would it solve this to put the snapshot inside the container image?
>
> **Quick answer:** It only moves the 2 GB into the image download. 600 pods have the same rush, unless nodes cache images or load them piece by piece. It also means building a new image for every price change. Keep code in the image. Keep data in a node cache, with change files.

> 🔗 **Go deeper:** [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Q248. Start-time standard for 400 retail container images](#perf-m05/h-q248-start-time-standard-for-400-retail-container-images) · [Q115. Slow node start-up meets a flash-sale drop](#perf-m03/h-q115-slow-node-start-up-meets-a-flash-sale-drop)

### Q466. Weekend backlog drains into a capped mainframe

> **Scenario.** It is 07:00 on Monday, after a weekend mainframe upgrade. A bank has 45 cloud integration flows. They start clearing the 3 million requests they queued in Service Bus during the outage. Each team drains at full speed. By 07:08 the mainframe is at its capacity limit, and by 07:15 35% of mobile balance checks time out. Every team says its own drain speed is reasonable. What do you do in the next hour? What company rule for catching up after outages do you set afterwards?

> **The idea:** Sending faster than a system can accept doesn't finish sooner. One shared control must set the total rate.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:**

- While the bank's main computer (mainframe) was being upgraded, 45 cloud systems saved up 3 million pieces of work for it.
- On Monday, each system sent its pile as fast as it could.
- The mainframe has a fixed maximum speed.
- So customers checking balances on their phones now fail a third of the time, at the busiest hour of the week.

**The everyday analogy:** a highway opens again after being closed all night. All 45 entry roads release their waiting lorries at once. Each road's flow looks reasonable alone. Together they block every lane, and an ambulance cannot get through. The fix is traffic lights on each entry road that release one lorry every few seconds, timed by someone watching the main road.

Where the analogy stops: a lorry that waits an hour still has to arrive. A balance check queued on Saturday is useless now. It should be thrown away, not delivered late.

#### Architectural answer

**1. Root cause / core challenge**

One shared resource with a fixed limit has 45 separate users. There is **no shared control of who may send**. Each team sees only its own queue and its own rate. Nobody can see the total.

The key point: **sending faster does not finish sooner**. The mainframe can only finish up to its limit. Sending faster only moves the queue from Service Bus (a cloud message queue), where waiting does no harm, into the mainframe's input queues. There, balance checks wait behind it.

**Worked example** (capacity numbers are illustrative; the 3 million is from the scenario):

| Item | Rate |
|---|---|
| Mainframe limit | 2,500 requests/s |
| Live Monday traffic at 07:00 | 1,500 requests/s |
| 45 flows at "reasonable" 100/s each | 4,500 requests/s |
| Demand against the limit | 6,000 / 2,500 = 240% |

- Above 100%, the queue in front of the mainframe grows by about 3,500 requests a second.
- So balance checks time out behind it.
- Requests that timed out often still run, and retries add more.
- Even if everyone behaved perfectly, the spare capacity is 1,000 requests/s.
- So the backlog needs at least 3,000,000 / 1,000 = 3,000 s, about 50 minutes.

Sending at full speed cannot beat that. It only harms live traffic.

**How to prove it:**

- the total rate of messages leaving Service Bus, compared with the limit
- the queue length at the gateway
- balance delay that follows the backlog sending rate, not live traffic

**2. Production architectural fix**

**First 15 minutes: make it stable and protect balances.**

1. **The incident commander (the person leading) pauses all 45 senders at once.** Set each queue or subscription to `ReceiveDisabled`. Messages stay stored, senders keep working, and nothing needs redeploying. Within minutes the mainframe's queue empties and balances work again.

2. **Give live work priority on the mainframe.** Ask the mainframe team to rank online balance checks above catch-up work in its workload manager (which shares out CPU). Check what your system supports.
3. **Sort the backlog by value.** Some old messages no longer matter, such as expired balance requests. Move them to the dead-letter queue (a holding area for unprocessed messages) and record them. Do not send them. Money movements and legal records must be delivered.

**Rest of the hour: release by priority within a budget.**

- Budget = limit − live − spare margin.
- That is 2,500 − 1,500 − 500 = 500 requests/s.
- Turn flows back on one priority level at a time, with fixed rates.
- The must-deliver backlog then clears in under 100 minutes, with balances healthy.
- Going faster means raising the mainframe limit for a while, which costs more in software charges. The head of core banking decides that.

**Lasting fix: a catch-up controller that the whole platform shares.**

- A shared token bucket (you need a token to send, and tokens refill at a set rate) in front of the gateway. It can be a limiter in Azure Managed Redis, or API Management rate limits per flow. Priority levels get different shares.
- It follows live load. When live load rises, the catch-up shares get smaller.
- The shared integration library (SDK) obeys it, with a limit on `MaxConcurrentCalls` and waits after failures.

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

**Guardrail: the company's rule for catch-up after an outage.**

1. Every flow that sends to a shared system of record (the official data system) registers three things. These are a priority level, how long its messages stay useful, and a top sending rate.
2. After any outage of a shared system, no flow sends on its own. The controller releases catch-up within the published budget.
3. Every planned change on such a system includes a catch-up plan. It ends early enough to clear the backlog before the busy hours.
4. Every quarter, a practice exercise queues an hour of traffic and replays it.

The architecture review board (approval group) owns the rule. The core banking platform owner owns the budget. Success means:

- balance p99 (99% finish within it) stays within its SLO (target) during every catch-up
- catch-up finishes as planned
- no old, useless messages are delivered

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Central controller | Live traffic protected. Catch-up is predictable | A shared part on a critical path. It must itself be highly available |
| Temporary higher limit | Faster catch-up | Software charges. Still needs priority order |
| Dropping old messages | Less work | Needs an agreed useful life for messages, and audit records |

**Where this stops working:** messages may arrive faster than the catch-up budget can clear them, for example after a two-day outage. Then limiting the rate only makes the wait longer. You need more capacity, or another route. For example, answer balance reads from a copy outside the mainframe.

**Edge cases and exceptions:**

- **Pausing while messages are being processed raises delivery counts.** Messages that are locked when you set `ReceiveDisabled` cannot be completed. They come back with a higher delivery count. Pausing many times can push some to the dead-letter queue. Watch it, and send them again afterwards.
- **Order across priority levels.** Flows that need order for each account must use sessions (ordered groups of messages). Send each session in order, whatever its level.
- **Timed-out work may still have happened.** A request that timed out at 07:12 might have been recorded. Sending it again needs idempotency keys (the same key is processed only once). If not, customers get double payments.

#### Follow-up question and quick answer

> **Follow-up:** One team says its flow is required by the regulator and must finish by 09:00. So the governor should not limit it. What do you say?
>
> **Quick answer:** Legal flows get the highest priority level. They go first inside the budget, not outside it. If that cannot meet 09:00, the incident commander asks the head of core banking to raise the limit for a while, and states the cost. An exception would cause the 07:15 outage again.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Q225. Mainframe session budget across 70 cloud services](#perf-m05/h-q225-mainframe-session-budget-across-70-cloud-services) · [Q464. Stand-in replay crowds out live card authorisations](#perf-m10/h-q464-stand-in-replay-crowds-out-live-card-authorisations)

### Q467. Full CDN purge sends thirty times traffic to origin

> **Scenario.** At 10:00 a short-video app finds that a bad release published wrong thumbnails. The on-call engineer purges the whole CDN cache to clear them. By 10:03 origin requests are 30 times normal and origin storage is throttling. Video start time rises from 0.8 s to 8 s worldwide, though only 2% of files were wrong. What do you do now to recover the hit ratio and origin? What purge, versioning and origin protection practices do you adopt afterwards?

> **The idea:** An edge cache protects the origin only while it holds copies. Emptying all of it sends every request to the origin.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:**

- A small set of preview pictures (thumbnails) went out wrong.
- The quickest-looking fix was to delete every copy the app keeps around the world.
- Now every viewer's request goes back to the one central store (the origin), which cannot keep up.
- Videos take ten times longer to start everywhere, to fix a problem with one file in fifty.

**The everyday analogy:** a chain of magazine shops finds a printing mistake on 2% of its magazines. It calls back every copy from every shop. Then every shop sends a van to the one printing works at the same time. The printer cannot reprint fast enough, so shops stand empty. Calling back only the wrong magazines would have left 98% of shelves full.

Where the analogy stops: a CDN "shop" refills automatically at the next customer request. So the queue at the printer forms in seconds, with no van timetable to slow it down.

#### Architectural answer

**1. Root cause / core challenge**

The CDN (content delivery network, servers close to users) protects the origin only while it holds the content. Each edge site (local CDN location) keeps its **own** cache. Azure Front Door's caching documentation says so clearly.

So a full purge (delete all) makes every site miss every file separately. The origin must then send each file to each site, all at once.

**The maths of 30 times:**

- Say the normal hit ratio (share answered by the CDN) is 97% (illustrative).
- Then the origin sees 3% of requests.
- Thirty times that is 90% of all requests.
- So the real hit ratio has fallen to about 10%.

A problem with 2% of files became a problem where 90% of requests miss.

Why video start goes from 0.8 s to 8 s:

- **The purge removed video pieces (segments) too.** Thousands of sites fetch the popular first segments at once.
- **The origin slows requests down (throttles).** Blob Storage publishes request-rate targets per file and per group of files. For one file in the hot, cool and cold tiers it is up to 5,500 reads per second (Microsoft Learn, December 2026). When overloaded, it answers 503 Server Busy.
- **Retries make it worse,** from video players and edge sites.
- **No old copy to fall back on.** Front Door can sometimes serve an expired copy when the origin fails. But purged content is gone.

**How to prove it:**

- the share of misses by URL path in the Front Door access log
- the request rate at the origin
- the storage `Transactions` metric split by response type
- video start time by region

**2. Production architectural fix**

**First 15 minutes: stop making it worse, and protect playback.**

1. **Stop all further purges and deploys.** A second purge starts the refill again.
2. **Stop thumbnails going to the origin.** Playing video matters most. A Front Door rule returns a small fixed placeholder picture for thumbnail paths for 30 minutes.
3. **Reduce retries** with the video player's remote setting for longer waits, if it has one.
4. **Keep refilled files in the cache.** On routes for video segments, which never change, choose "Override always" with long cache times.
5. **Spread the load on the origin.** The storage account may have read access to a geo-redundant copy (in a second region). If so, add that as a second origin for segments. It may be behind for brand-new uploads.

Popular files refill within minutes. Rarely watched ones refill over hours.

**Lasting fix: make purges rare and small.**

1. **Put a hash of the content in the URL** (content-addressed URLs). Publish thumbnails as `/thumbs/{videoId}/{contentHash}.jpg`. You fix a bad deploy by publishing new hashes. Nobody asks for the old files again, and copies on phones are also avoided.
2. **Purge only what you must.** The release pipeline purges exactly the paths it changed. "Purge all" needs a second person to approve. Microsoft Learn says a purge can take up to 10 minutes to reach every CDN location.
3. **Use separate routes and storage accounts** for thumbnails and video segments, so one cannot starve the other.
4. **Protect the origin.** Front Door's documentation describes a cache at each site and no middle layer you can set up (check the current docs). If refill floods are a real risk, add a cache in each region in front of storage. Spread busy files over names that start with different hashes.
5. **Apps retry politely,** with jitter (random waits) and a limit on tries. Check this at every player release.

**Guardrail:** alert when the hit ratio at the edge drops 10 points in 5 minutes, or origin requests go over three times normal. Every quarter, practise: purge a test endpoint under load and time the recovery.

**3. Key trade-offs**

| Practice | Gain | Cost |
|---|---|---|
| Content-addressed URLs | No purges. Quick, exact fixes | Every link to the file must change, including video lists and feeds |
| Purge only some paths | Small refill | The pipeline must track which paths changed |
| Cache in each region | Origin sees one fill per region | An extra layer to run and pay for, and one more step on misses |
| Placeholder thumbnails | Origin relief in minutes | The feed looks worse for a while |

**Where this stops working:** most views may be for rarely watched videos, with only a few views per file at each site. Then almost every view is a miss anyway. Versions and extra caches help little, and the origin must be sized for that miss traffic all the time.

**Edge cases and exceptions:**

- **Version in the query string, with "Ignore Query String" caching.** `thumb.jpg?v=abc123` looks like a new version. But if the route ignores query strings, Front Door serves the old cached copy. Put the version in the path, or include that parameter in the cache key.
- **A purge does not reach phones.** A purge clears edge sites, not the app's own picture cache. Users can see wrong thumbnails until that local cache expires. Only a new URL fixes it.
- **Purges ignore query strings.** Purging a path removes every query-string version of it. That is fine for clearing content. It may surprise you if some versions should stay.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn off caching for thumbnails until the bad ones are replaced?
>
> **Quick answer:** Then every thumbnail view reads from the origin, which is the flood you are fighting. Show a placeholder and fix the files. Then purge only the 2% that were wrong. Even better, publish them under new URLs.

> 🔗 **Go deeper:** [Q83. Twenty-five brands and two CDNs purge at different speeds](#perf-m02/h-q83-twenty-five-brands-and-two-cdns-purge-at-different-speeds) · [Deep dive 7 · CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door) · [6. Failure mode 1: the cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd)

### Q468. Released batch backlog misses store opening

> **Scenario.** A retail group's shared job scheduler is down from 02:00 to 05:00. At 05:00 it recovers and starts all 2,400 held jobs at once, from price feeds and stock matching to marketing reports for 25 brands. By 05:20 the shared data platform and warehouse are full. At 06:30 store-opening stock and price files for nine brands are still not ready. What do you do in the next hour, and what catch-up and priority rules do you set for the group's batch jobs afterwards?

> **The idea:** Releasing all held jobs at once makes each one slow. Run the most urgent chain first.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:**

- The system that starts the group's night jobs stopped for three hours.
- When it came back, it started all 2,400 waiting jobs together.
- So the important jobs (today's prices and stock for the shops) got the same share of computers as marketing reports nobody reads before lunch.
- Shops for nine brands are about to open without correct prices or stock numbers.

**The everyday analogy:** fog clears at an airport after three hours. The control tower lets every delayed flight take off at once. The runway cannot cope, so everyone waits, including flights with passengers who must catch another flight. A good tower gives out time slots: connecting and medical flights first, then the rest.

Where the analogy stops: a delayed flight must still fly. Many of the 02:00 marketing reports are useless by 06:00 and can be skipped.

#### Architectural answer

**1. Root cause / core challenge**

The scheduler brought back the **work**, but not the **priority**. It released 2,400 jobs at once. So the shared platform gives every job a small slice, and every job finishes late. Competing jobs also reduce the total speed: memory spills to disk, lock waits and queues for warehouse queries.

**Worked example** (shares are illustrative):

- The night's work normally fills 02:00 to 06:00, four hours at full speed.
- Say the store-opening job chains for all 25 brands are 15% of that work.
- **In priority order:** the critical work alone needs 0.15 × 4 h = 36 minutes. So it is ready by about 05:40, even starting at 05:00.
- **Sharing equally:** each critical chain moves as slowly as everything else. A chain with several steps (extract, reconcile, price, publish) finishes near the end of the four hours, around 09:00.
- **The time window:** four hours of work from 05:00 cannot all finish by 06:30 in any order. The only question is which jobs finish first.

The nine brands that missed had the longest chains.

**How to prove it:**

- the scheduler's queue length and number of running jobs from 05:00
- queued queries in the warehouse
- each brand's critical path (the longest chain of dependent jobs, a DAG), with each step's waiting and running time

**2. Production architectural fix**

**First 15 minutes: protect shop opening.**

1. **Stop the rush.** Pause every job not needed for shop opening (marketing, reporting, data science). Cancel their running warehouse queries.
2. **Run the nine brands' chains first.** The warehouse may be a Synapse dedicated SQL pool. If so, give those requests `high` workload importance. They are then run before waiting work and get locks first. Other platforms have something similar. Check yours.
3. **Give shops a safe backup.** The retail operations director decides whether shops open with yesterday's last good files, plus a small file with today's sale prices. Tell shop teams before 06:45.

**Rest of the hour:** when the nine chains finish, release the other work in priority groups, with a limit on how many run at once. Skip reports that a later run will replace anyway.

**Lasting fix: catch-up that knows priorities.**

1. **Job list.** Every job states a level (needed for shops, finance month close, analysis, or nice-to-have). It also states a deadline, an owner and when it is too old ("skip if more than four hours late").
2. **Catch-up mode in the scheduler.** After an outage, it works out the latest time each critical chain can start. It releases jobs in that order, with a limit on how many run, and skips old ones.
3. **Reserved capacity** for the shop-critical level: a separate share in the warehouse and a separate compute pool on the platform.
4. **A scheduler that can fail over,** with a standby in another zone (separate data centre). Then an outage becomes a short switch.

```text
Catch-up after a 02:00-05:00 outage (illustrative)
05:00 |== store-critical, 9 brands ==| ready 05:40
05:40 |== remaining store-critical ==| ready 06:00
06:00 |==== finance close ====|
07:00 |======= analytical, capped =======|
      best-effort: skipped if stale
```

**Guardrail: batch rules for the whole group.**

- **Priority rule:** four levels, each with a deadline target (SLO) and reserved capacity. Each brand's operations director approves its shop-critical list once a year.
- **Catch-up rule:** no scheduler releases a held backlog without catch-up mode. Twice a year, practise "scheduler down at 02:00".
- **Capacity rule:** every quarter, the data platform team forecasts how long critical jobs will take as data grows. Keep 50% spare time (illustrative) in the critical window.

The group data platform board owns these rules. Success means shop files are ready by 06:00 on 99.5% of days (illustrative), including outage days. Track the spare time of the critical chain for each brand. The group pays for reserved capacity, because a shop opening with wrong prices harms every brand.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Reserved critical capacity | Deadlines are met even after outages | Unused capacity most nights. Shared cost |
| Skipping old jobs | Less competition | Owners must agree when a job is too old. Some reports arrive later |
| Last good backup files | Shops open on time | Prices and stock up to a day old. Must be matched later |

**Where this stops working:** the critical work alone may grow longer than the time left after an outage. For example, 90 minutes of critical work after a 05:00 recovery. Then order cannot help. You must make the chain itself shorter. Process only changes, or stream price and stock updates instead of nightly files.

**Edge cases and exceptions:**

- **Hidden links between jobs.** A "marketing" job may build a look-up table that the stock chain reads. Pausing it stops the critical chain. The job list must record which data each job needs, not just job names.
- **Jobs that are not safe to run again.** A cancelled warehouse load that had added half the rows can count them twice when rerun. Critical jobs must be idempotent (safe to repeat): load into a temporary area first, then swap it in.
- **Brands in other time zones.** A brand that opens earlier has an earlier deadline. Work out the latest start times using each brand's local opening time.

#### Follow-up question and quick answer

> **Follow-up:** Twenty-five brand directors all say their marketing feeds are store-critical. How do you stop everyone moving to the top level?
>
> **Quick answer:** Link the level to cost. Shop-critical capacity is charged back to brands at a higher price. Each critical job needs a named business impact, approved by the brand's operations director. Review the list every year. Publish each brand's minutes of critical work, so the board can see who uses the reserved time.

> 🔗 **Go deeper:** [Q61. Overnight post-trade batch meets a T+1 cutoff](#perf-m02/h-q61-overnight-post-trade-batch-meets-a-t-1-cutoff) · [Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing)

### Q469. Telemetry agents flush two hours of logs at once

> **Scenario.** At 13:00 a social media group's central log intake returns after a two-hour outage. Agents on 9,000 nodes send two hours of stored monitoring data at once. By 13:04 node network links are full and feed p99 is up 60%. By 13:10 some nodes remove user-facing pods because the agents' buffers fill the disk. The monitoring meant to help is now the outage. What do you do in the next 15 minutes, and what agent and pipeline rules do you set across the group afterwards?

> **The idea:** Saved data sent all at once can fill the network and disks. Limit the rate and size, and decide which data matters.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:**

- The central system that collects logs was down for two hours.
- So the log program on every server saved everything up.
- When the system came back, all 9,000 servers sent their saved logs at once.
- That flood uses the network that users' feeds need.
- The saved files also filled the disks, so servers started removing user-facing apps to make room.

**The everyday analogy:** after a two-hour postal strike, every home in a town posts all its letters in the same five minutes. Delivery vans block the roads, so the ambulance is late. Stacks of unsent letters fill the hallways until families move their furniture into the garden.

Where the analogy stops: most old letters still matter. Most two-hour-old debug logs are worth almost nothing. So much of this backlog can simply be thrown away.

#### Architectural answer

**1. Root cause / core challenge**

The agents (log-sending programs) were missing three limits:

- no limit on how fast they send saved data again
- no limit on the saved data size that fits the node (server)
- no idea of **which data matters**

Then one shared outage made 9,000 agents send at the same moment.

**Worked example** (rates are illustrative):

- A node produces 2 MB/s of telemetry (logs and measurements).
- Two hours of saved data is 7,200 × 2 MB = 14.4 GB per node.
- That is about 130 TB across 9,000 nodes.
- If each agent sends saved data at 100 MB/s, the central system receives 900 GB/s.
- Normal is 18 GB/s, so this is 50 times its usual load.

It slows requests down, agents retry, the saved data stops draining, and new live data keeps filling the disks.

**Why user pods are removed instead of the agent:** the kubelet (the Kubernetes program on each node) chooses which pods to evict (remove) in this order:

1. whether the pod uses more than it requested
2. the pod's priority
3. how much it uses compared with its request

Agents usually have a high priority. The Kubernetes documentation suggests this for DaemonSets (one pod on every node) that you do not want removed. Also, saved data on a path of the host disk is not counted against the agent at all.

So the kubelet sees a full disk on the node and removes user pods instead.

**How to prove it:**

- network bytes sent by each process or pod
- the size of the agent's saved-data folder on each node
- "too many requests" answers from the central system
- kubelet eviction events that name disk pressure

**2. Production architectural fix**

**First 15 minutes: stop the flood, protect the feed.**

1. **Send one settings change to all agents:** stop sending old saved data and send live data only.
2. **Limit and trim saved data now.** Set a hard size limit for each output. In Fluent Bit, `storage.total_limit_size` deletes the oldest pieces when full. The OpenTelemetry Collector limits its queue with `sending_queue.queue_size`. Delete saved debug and info logs on nodes whose disks are already nearly full.
3. **Keep what must be kept.** Audit and security logs must be kept by policy. Before you delete anything else, move them to a separate sending route with a small, fixed rate.
4. **Confirm recovery.** When the disk problem ends, removed pods start again. Check that all the feed's copies are ready before you close the incident call.

**Lasting fix: a standard for agents and the data route.**

1. **Data classes.**
   - Audit and security: saved safely, sent again oldest first at a fixed rate.
   - Operational logs and metrics: limited space, oldest deleted first.
   - Debug: never saved.
2. **Resource limits for every agent.**
   - limits on CPU and memory
   - saved data on a separate disk volume with a hard size limit, never on the node's main disk
   - a network speed limit, so sending old data cannot take more than a set share of the network card (NIC), for example 10% (illustrative)
3. **Rules for sending old data.** Live data always goes first. Old data starts after a random wait of up to several minutes per node, so 9,000 agents do not start together. They slow down when told there are too many requests.
4. **A layer of regional gateways.** Agents send to OpenTelemetry Collector gateways in each region, which save data to Event Hubs (a cloud message stream). The gateways, not 9,000 nodes, take the hit when the central system is down. They send again at a speed it can handle.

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

**Guardrail:** only the platform's Helm chart (a standard install package) may install agent DaemonSets. An admission policy (a rule that blocks other installs), for example Azure Policy for AKS, enforces this. Twice a year, a practice exercise takes the log system down for an hour in one region.

It measures user p99 (99% finish within it) the whole time.

The observability (monitoring) platform team owns the standard. The engineering leadership group approves exceptions. Success means:

- user p99 stays within its SLO (target) during any log outage or re-send
- the agents' share of the network stays under its limit

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Delete oldest operational logs | Nodes stay healthy | Missing logs for the outage time |
| Regional gateway storage | Nodes never hold hours of data | Another layer to run. Event Hubs costs |
| Agent network limit | Users are protected | Old data takes longer to arrive |
| High agent priority | Agent survives when resources are short | Needs hard limits too, or it wins every fight |

**Where this stops working:** the gateway layer may fail together with the central system (the same failure domain). Then the load falls back on the nodes. You must then save data in a separate region or service. Or you accept losing operational data in long outages.

**Edge cases and exceptions:**

- **A limit that fails the wrong way.** Some agents stop reading input when full, instead of deleting. Container log files then rotate (get replaced) before they are read. So you lose the newest data, not the oldest. Test what your agent does at the limit.
- **Audit logs with a legal keeping time.** You cannot delete them. So size their storage for the longest outage you plan for, and alert at 50% full.
- **Old timestamps.** Late data with old times can fire old alerts or be missed by alert time windows. Mark re-sent data, and run alert rules only on live data.

#### Follow-up question and quick answer

> **Follow-up:** The security team says no log may ever be deleted. How does that fit with deleting the oldest operational logs?
>
> **Quick answer:** Agree the data classes with them. Security and audit events get a safe route with its own size, and are never deleted. Operational logs are "best effort" by written policy. Show the cost of keeping everything safe: every node must be sized for hours of saved data. Let the owner of the risk choose.

> 🔗 **Go deeper:** [Deployment patterns: agent, DaemonSet and gateway](#sre-otel/h-deployment-patterns-agent-daemonset-and-gateway) · [Q11. What are the QoS classes, and who gets evicted or OOM-killed first?](#k8s-interview-tier1/h-q11-what-are-the-qos-classes-and-who-gets-evicted-or-oom-killed-first)

> **Mini-challenge:** It is Saturday, 11:40. The banking group's limited mainframe is back after a 40-minute outage. It completes at most 3,000 requests a second (illustrative), and live traffic is already 1,800. Waiting behind it are 600,000 card stand-in approvals and 1.8 million messages from 30 other teams' flows. Each flow plans to send at 200 a second. The head of payments wants everything sent "at full speed to get it over with". What happens, how long must recovery take, and what do you order?

<details><summary>Answer</summary>

What happens:

- The plan sends 1,800 + 30 × 200 = 7,800 requests a second against a limit of 3,000.
- That is 260% of capacity.
- The mainframe still finishes only 3,000.
- So the extra 4,800 a second piles up in its input queues.
- Live balance and card calls wait behind them.

Sending faster does not finish sooner.

How long it takes:

- Spare capacity is 3,000 − 1,800 = 1,200 a second.
- So 2.4 million messages need at least 2,400,000 ÷ 1,200 = 2,000 s, about 33 minutes, whatever anyone does.
- Keep 400 a second spare, and the budget is 800. That means about 50 minutes.

What you order: the right order matters more than speed.

1. Stand-in approvals have left available balances too high. So put holds on those amounts first, in bulk.
2. Then record them as full payments.
3. Then release the 30 flows, highest priority first.

The lasting fix is one catch-up controller for the mainframe: budget = limit − live − spare margin. The platform owner owns it, instead of 30 separate sending rates. See [Q464](#perf-m10/h-q464-stand-in-replay-crowds-out-live-card-authorisations), [Q466](#perf-m10/h-q466-weekend-backlog-drains-into-a-capped-mainframe) and [Q468](#perf-m10/h-q468-released-batch-backlog-misses-store-opening).

</details>

## Slow-burn degradation: leaks, growth and bloat (Q470–Q477)

### Q470. Leaking payment pods all die within five minutes

> **Scenario.** Since a release nine days ago, each pod of a payments API grows from 1.2 GB to 3.6 GB. About every 30 hours it is killed for using too much memory. p99 rises from 80 ms to 400 ms in its last six hours. The same release started the pods together. At 10:15 today, 14 of 40 pods hit the limit within five minutes, and authorisation errors reach 6%. What do you do right now? How do you find the leak and catch slow memory growth before it causes another incident?

> **The idea:** A slow leak looks harmless until many pods reach the limit together. Buy time first, then find what holds the memory.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:**

- A software change nine days ago makes each copy of the payments service slowly use more memory.
- Each copy is killed and restarted about every 30 hours.
- All copies started at the same moment. So they now fill up and die at the same moment too.
- When 14 of 40 die together, the rest cannot carry the load, and 6% of card payments fail.

**The everyday analogy:** forty flats in a new building have taps fitted on the same day by the same plumber, and every tap drips at the same speed. Each sink overflows every 30 hours and gets mopped. Because the taps were fitted together, a third of the flats flood in the same five minutes. The one repair team cannot cope.

Where the analogy stops: a pod is "mopped" in seconds by a restart. The real harm is the lost capacity while many restart at once, not the flood itself.

#### Architectural answer

**1. Root cause / core challenge**

Two problems are on top of each other.

**A slow leak** (memory that is used and never freed).

- Memory grows (3.6 − 1.2) GB over 30 hours.
- 2.4 GB / 30 h = **80 MB an hour** per pod.
- The p99 rise in the last six hours comes from the garbage collector (GC, which frees unused memory). It works harder as the memory fills, with longer pauses for every request.

**Dying at the same time.** All pods started in one release, so they reach the limit together. Each restart resets that pod's clock, so they stay roughly in step. At 10:15:

- 14 of 40 pods are down, so 35% of capacity is gone.
- The other 26 carry 40 / 26 = **1.54 times** their normal load.
- Those 26 also leak, are close to their own limits and have slow GC.
- Restarted pods start cold: the .NET compiler (JIT), connection pools and caches all warm up under load.

So errors reach 6% because capacity drops suddenly, not directly because of the leak.

**How to prove it:**

- `OOMKilled` (killed for using too much memory) restart times for each pod. Look for groups.
- container memory over time from Container Insights
- `dotnet-counters` (a .NET tool that shows live measurements) on one pod

**2. Production architectural fix**

**First 15 minutes: add spare room, then break the timing.**

1. **Add copies,** from 40 to 60, if the node pools have room. That lowers the load per pod and takes the next group of deaths.
2. **Go back to the version before the change nine days ago,** if no database or contract change blocks this. A rollback restarts every pod, so change only a few at a time (small `maxSurge` and `maxUnavailable`).
3. **If you cannot roll back, restart on purpose.** Restart the pods closest to their limit one at a time, before the system kills them. With a 30-hour cycle and 40 pods, one pod every 45 minutes keeps them spread out. This is only a temporary patch.
4. **Do not raise the memory limit first.** An extra 1.2 GB buys about 15 hours. But changing the limit replaces all pods within minutes, which puts them in step again.

**Find the leak.**

1. **Managed or native?** If the GC heap size (memory managed by .NET) in `dotnet-counters` grows with process memory, the leak is managed. If only process memory grows, look at native (non-.NET) memory: unmanaged buffers, a native library, or a new `HttpClient` for each call.
2. **Compare two memory snapshots.** Use `dotnet-gcdump` on one pod at about 2 and 12 hours old, and compare counts by object type. Common causes: a static dictionary used as a cache, event handlers never removed, or an `IMemoryCache` with no size limit.
3. **Look at what changed** in the release from nine days ago. Then **repeat the problem** in a 12-hour soak test (a long run under load). Memory must stay flat after warm-up.

**Guardrail: catch the slow rise, not the final crash.**

- Alert on how fast memory **grows**, not how high it is: any pod growing more than 20 MB an hour (illustrative) after its first hour.
- Add a soak test step to the release pipeline: eight hours at production rate. Fail it if memory keeps rising.
- Use canary releases (release to a small share first) that run for at least a day. Then a slow leak shows before full release.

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
| Rollback | Removes the leak at its source | Loses the new features. Needs a safe way back |
| Planned restarts | Spread out, predictable restarts | Hides the leak. Adds changes and cold starts |
| Bigger memory limit | Buys hours | Fewer pods per node. Puts pods in step again |
| Soak test in the pipeline | Catches slow leaks before production | The eight-hour test slows releases |

**Where this stops working:** the leak may be caused by the type of traffic, not by time. For example, one merchant's unusual requests. Then a soak test with fake traffic will not show it. You need memory snapshots in production from a canary that gets a copy of some real traffic.

**Edge cases and exceptions:**

- **A cache that looks like a leak.** A cache with a size limit grows for hours and then stops. Measure the slope over 24 hours, not 2. Require a good straight-line fit before you call anyone.
- **A memory snapshot pauses the process.** On a 3 GB heap, `dotnet-gcdump` can freeze the pod for seconds. Remove the pod from the load balancer first, or use a canary.
- **Restart counts reset with new pods.** A rolled-back deployment makes new pods with zero restarts, so dashboards look healthy. For a week after the fix, watch the growth alert, not restart counts.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add a liveness probe that restarts a pod when memory passes 3 GB?
>
> **Quick answer:** It is still a sudden drop, only a lower one. All pods reach 3 GB at the same time, so the problem of dying together comes back. Planned restarts spread over time, plus a growth alert, are the safe temporary patch. The real fix is to find the leak.

> 🔗 **Go deeper:** [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [Q232. Timeline service spends 18 percent CPU in GC](#perf-m05/h-q232-timeline-service-spends-18-percent-cpu-in-gc)

### Q471. Forgotten 41-day transaction bloats the orders table

> **Scenario.** At 11:30 a shop's order status page misses its target. A lookup that took 4 ms six weeks ago now takes 140 ms on Azure Database for PostgreSQL flexible server. The orders table is nine times larger than its live rows. Autovacuum runs all the time but removes almost nothing. One reporting session has been idle inside an open transaction for 41 days. Nobody noticed the slow climb. What do you do now, in what order? Which limits and alerts do you add so it cannot build up again?

> **The idea:** Old row versions can't be removed while an old transaction is still open. End it, then clean up.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:**

- Six weeks ago, someone opened a reporting connection, started a transaction and never finished it.
- Because of this, the database keeps every old version of every changed order, in case that report needs it.
- The orders table is now nine times bigger than it should be.
- So finding one order takes 35 times longer, and shoppers checking their order status wait.

**The everyday analogy:** a library cannot throw away any old edition of any book while one reader still holds a reading-room ticket from six weeks ago. The reader might ask for the edition they started with. The reader left long ago, but never gave back the ticket. Now the shelves hold nine editions of every popular book. Librarians walk around all day but cannot remove anything.

Where the analogy stops: tearing up the ticket (ending the session) frees the old editions at once. But the shelves do not get smaller until you rebuild them.

#### Architectural answer

**1. Root cause / core challenge**

PostgreSQL uses MVCC (multi-version concurrency control). An update writes a new version of a row and leaves the old one as a **dead tuple** (dead row). Vacuum (the clean-up process) may only remove dead rows that no running transaction could still see.

The oldest open snapshot (view of the data) sets that limit, called the **xmin horizon**.

The reporting session has held this limit 41 days in the past. So every row version that became old since then must be kept. Autovacuum (automatic vacuum) scans, finds nothing it may remove, and starts again. Azure's autovacuum guide lists three things that block it: long-running transactions, prepared transactions never committed, and unused replication slots.

**Why 4 ms became 140 ms** (update count is illustrative):

- An order's status changes about eight times in its life.
- With nothing removed, a lookup by order ID follows index entries to all nine versions.
- It checks each one to see if it is visible.
- The table and indexes are nine times bigger, so much less of them fits in memory.
- Nine table reads, many from disk, plus bloated (oversized) index pages, give about the 35-times slowdown.

**There is a second clock.** A held limit also blocks freezing (marking old rows as safe). So the transaction ID age climbs towards wraparound protection (a safety stop when IDs run out). Azure Advisor gives a recommendation past 1 billion transactions.

**How to prove it:**

- `pg_stat_activity` shows the session `idle in transaction`, with a 41-day `xact_start` and the oldest `backend_xmin`.
- `pg_stat_all_tables` shows `n_dead_tup` near eight times `n_live_tup` for orders.
- The query plan for the lookup shows many more buffers (memory pages) read than rows returned.

**2. Production architectural fix**

**First 15 minutes: release the limit.**

1. **Confirm the blockers.** Check the session, then `pg_prepared_xacts` and `pg_replication_slots`. Then you fix all three causes at once.
2. **End the session.** Try to reach the report's owner for five minutes, but do not wait longer. Use `pg_terminate_backend(pid)`. If it has written nothing, ending it loses nothing. The system allowed a transaction to stay open for six weeks. That is the real finding, not the person.

**Then, in order:**

3. **Vacuum the busy table.** Run `VACUUM (VERBOSE) orders`. Do not run `VACUUM FULL`, which locks the whole table and blocks the order-status page while it runs. Plain vacuum removes the dead rows and their index entries. The space can be used again, but the file does not get smaller. Raise `autovacuum_vacuum_cost_limit` for the day, so other tables catch up.
4. **Rebuild bloated indexes while the system runs.** Use `REINDEX INDEX CONCURRENTLY` on the order-ID and status indexes. This removes index bloat without blocking writes. After steps 3 and 4, the lookup should be back near 4 ms.
5. **Get disk space back later, if you need it.** Use `pg_repack`, which Azure supports. It needs a primary key, or a unique index on a column that cannot be empty. It locks the table only briefly at the start and end. It needs free space about the size of the table. Run it outside busy hours with `--no-kill-backend`.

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

- **Time limits.** Set `idle_in_transaction_session_timeout` for the whole server (for example 30 minutes), and shorter for reporting users. On PostgreSQL 17 and later, `transaction_timeout` also limits the total length of a transaction.
- **Move reports off the main database.** Use a read replica (a copy for reading). Do not let report connections keep a transaction open while a person is thinking.
- **Alert on the oldest transaction, not on slowness.** Call someone when the oldest transaction or oldest `backend_xmin` is more than 1 hour old. Turn on `metrics.autovacuum_diagnostics` for dead-row and bloat measurements (sent every 30 minutes). Alert when dead rows pass 20% of live rows on big tables.
- **Watch wraparound.** Alert on transaction ID age well before Advisor's 1 billion limit.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| End the session | The limit is released at once | A long report fails and must be run again |
| Plain vacuum plus index rebuild | Fast recovery, nothing blocked | The table stays large on disk |
| `pg_repack` | Disk space back while running | Needs spare space. Brief full locks |
| Strict idle time limits | Cannot happen again unnoticed | Real long sessions must be redesigned |

**Where this stops working:** the business may really need reports on live data that run for hours and stay consistent. Any view held that long blocks clean-up. Such reports belong on a replica that does not send feedback to the main database.

Or on an analysis copy fed by change data capture (a stream of data changes).

**Edge cases and exceptions:**

- **A replica can block the main database.** With `hot_standby_feedback` on, a long query on a read replica holds the main database's limit, like the forgotten session did. Moving reports to a replica only helps if feedback is off, or long queries are limited there too.
- **An abandoned replication slot.** A change-capture slot whose reader stopped weeks ago blocks vacuum the same way. It also keeps the WAL (write-ahead log), which can fill the disk. Alert on how many bytes the slot is behind.
- **Ending a session that wrote data.** If `backend_xid` is set, the session wrote data, and ending it undoes those writes. Ask the owner if they mattered before you end it.

#### Follow-up question and quick answer

> **Follow-up:** You end the session, but autovacuum still takes hours to clean orders. Can you make it faster without harming checkout?
>
> **Quick answer:** For the orders table only, set `autovacuum_vacuum_cost_limit` higher and `autovacuum_vacuum_cost_delay` lower. Watch disk operations per second and checkout p99 while it runs. A manual vacuum in a quiet hour is faster still, because the autovacuum cost settings do not slow it.

> 🔗 **Go deeper:** [08:15: autovacuum is running, and doing nothing](#db-postgres-mvcc/h-08-15-autovacuum-is-running-and-doing-nothing) · [Q24. Why is a 60 GB table taking 400 GB on disk? Explain bloat and the xmin horizon.](#db-interview-tier2/h-q24-why-is-a-60-gb-table-taking-400-gb-on-disk-explain-bloat-and-the-xmin-horizon)

### Q472. Never-pruned notification inboxes creep to 85 RU

> **Scenario.** At 20:05 a social app's notification inbox starts returning throttling errors from Cosmos DB. Nothing changed today. Over 14 months, the cost of reading the inbox has crept from 6 to 85 RU. This is because notifications are never deleted and the unread query searches each user's whole history. The busiest accounts' logical partitions are now close to the 20 GB maximum. What do you do tonight to restore the inbox? How do you redesign data retention, the query and the data model afterwards?

> **The idea:** A query's cost grows with what it must check, not what it returns. Delete old data and limit the search.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:**

- Every notification the app has ever sent is still stored.
- Each time someone opens their inbox, the database searches their whole history to find the unread ones.
- That search now costs 14 times more than a year ago.
- So tonight's busy evening needs more database capacity than the app pays for, and requests are rejected.
- For the busiest accounts, the history is close to a fixed size limit.

**The everyday analogy:** a hotel front desk keeps every message ever left for every guest, in one slot per guest. To find new messages, the clerk reads through 14 months of notes every time. The famous guest's slot is about to burst.

Where the analogy stops: the clerk could just look at the top few notes. The database follows the query you wrote, and this query asks it to check every note.

#### Architectural answer

**1. Root cause / core challenge**

In Azure Cosmos DB, you pay for queries in RU (request units). A query's cost grows with the number of index entries and items it must check, not with the rows it returns.

A query like "unread notifications for this user, newest first" reads a partition (a slice of data) that only grows. So it costs more every week. Nobody changed anything, and that was the problem: **nothing is ever deleted, and the query cost grows with history size**.

**Worked example** (request rate and paid RU/s are illustrative):

| | 14 months ago | Tonight |
|---|---|---|
| RU per inbox read | 6 | 85 |
| Inbox reads at evening peak | 5,000/s | 5,000/s |
| RU/s needed | 30,000 | 425,000 |

- Say the container pays for 150,000 RU/s.
- The evening peak goes past that, and Cosmos DB returns 429 (too many requests) errors.
- Heavy users suffer twice. Their partitions cost the most to query.
- One logical partition (all data with one key) is served by one physical partition (one server slice). Microsoft Learn limits that to 10,000 RU/s.
- So paying for more RU/s cannot fix one busy heavy user.
- Learn also limits a logical partition to 20 GB, and these partitions are close to that.

**How to prove it:**

- the RU charge of the inbox query from diagnostics, split by user (heavy users cost most)
- normalised RU use for each partition key range
- storage by partition key in the Cosmos DB insights

**2. Production architectural fix**

**First 15 minutes: get inbox reads working again.**

1. **Limit the query.** Release the version, switched on by a setting, that reads only the last 30 days, first page of 50, newest first. This alone cuts the items checked a lot, because most history is older than 30 days.
2. **Pay for more throughput tonight.** Raise the autoscale maximum. It helps the many normal users. It does not help the busiest partitions.
3. **Protect the unread badge.** Serve the unread count from a cached counter. Then opening the app does not run the expensive query just to draw a red dot.

**Lasting fix: deletion, query and data design.**

1. **Delete old data automatically with TTL** (time to live). Set a default TTL on the container, for example 90 days. Give read notifications a shorter `ttl` on each item. Expired items disappear from queries at once. They are physically deleted later, in the background, using only spare RUs. So this never competes with users.
2. **Index for the query you run.** Add a composite index (an index on two or more fields) that matches the filter and sort. Then the engine reads only what it returns.

```json
{
  "compositeIndexes": [
    [ { "path": "/isRead", "order": "ascending" },
      { "path": "/createdAt", "order": "descending" } ]
  ]
}
```

   (Shape only; check the current docs.) The query then becomes `SELECT TOP 50 ... WHERE c.isRead = false ORDER BY c.createdAt DESC` inside the user's partition.

3. **Keep the top of the inbox separately.** Keep one small "inbox head" document per user with the unread count and the latest 50 notifications. Update it when something is written. Opening the inbox is then a point read (read one item by its ID), about 1 RU for a 1 KB document. Older history is loaded only when the user scrolls.
4. **Combine when writing.** "12,000 people liked your post" is one notification, not 12,000. That keeps a famous person's partition small.
5. **Use hierarchical partition keys (a key with levels) if heavy users still need more.** User ID and then month lets one user go past 20 GB. Learn recommends this over asking support for a temporary increase. You cannot change a container's partition key, so you must move to a new container.

```mermaid
flowchart LR
  ev["Notification event"] --> agg["Collapse similar events"]
  agg --> head["Inbox head document<br/>unread count, latest 50"]
  agg --> hist["History items<br/>TTL 90 days"]
  app["App opens inbox"] -->|"point read about 1 RU"| head
  app -->|"scroll only"| hist
```

**Guardrail:** track RU per inbox read as a product measure. Alert when it grows 20% over the quarter's starting value. Also alert when any logical partition is above 10 GB, half the limit.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| TTL deletion | Size and cost stay limited | Users lose old notifications. The product team must agree |
| Inbox head document | Inbox opens with a point read | One more write per notification. Very busy users' head can get contention (many writers at once) |
| Combining notifications | Small partitions for famous users | Less detail in each notification |
| Hierarchical keys | Removes the 20 GB limit | Migration. Queries should include the first key level |

**Where this stops working:** one user's inbox head may be written thousands of times a second, for example likes on a celebrity's post. Then that one document becomes too busy. Update the head on a timer from added-up counts, instead of on every event.

**Edge cases and exceptions:**

- **Turning on TTL for old data.** TTL counts from each item's last change. So a 90-day default expires most of the 14 months at once. Deletion waits for spare RUs, so expect days of background deleting and plan storage for it.
- **Marking as read restarts the clock.** An update changes the last-changed time. So a year-old notification marked read today lives another 90 days. Set a short `ttl` when you mark it read.
- **Building an index takes time.** A new composite index is built in the background. Until it is ready, the query may not use it. Check the build progress before you count on the lower RU cost.

#### Follow-up question and quick answer

> **Follow-up:** The product team says users must be able to see every notification forever. What now?
>
> **Quick answer:** Still keep the busy path small. Move notifications older than 90 days to a cheap archive, such as a separate container or analysis storage. Show them from there with a clear, slower "load more". The inbox read cost then depends on the head document, not on how long someone has been a member.

> 🔗 **Go deeper:** [Logical partitions](#db-cosmos-partitioning/h-logical-partitions) · [Q1. Celebrity go-live melts one follower partition](#perf-m01/h-q1-celebrity-go-live-melts-one-follower-partition)

### Q473. Unowned data growth pushes index maintenance into business hours

> **Scenario.** A banking group's shared SQL Managed Instance holds 60 application databases. Data grew four times in 18 months with no archiving rule. Nightly index maintenance that used to finish at 03:00 now runs until 09:40. At 09:15 today, online banking statement queries reach a p99 of 6 seconds while maintenance holds locks. No team owns data retention for the shared instance. What do you do this morning, and what retention, archiving and growth forecasting rule do you introduce across the group afterwards?

> **The idea:** Maintenance time grows with data, but the quiet window doesn't. Archive data and give it an owner.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:**

- Sixty banking apps share one database server, and none of them ever deletes old data.
- The data is now four times bigger.
- So the nightly clean-up of the indexes (the database's look-up lists) now runs well into the morning.
- While it runs, it slows customers who view their statements, which now take six seconds.
- Nobody is in charge of deciding which data can be moved out.

**The everyday analogy:** the cleaners of a shared office building used to finish by 03:00. Every company has kept every box of paper for years, so cleaning now takes until mid-morning. Staff try to walk past the mops, and nobody can tell the companies to send old boxes to storage.

Where the analogy stops: much of this maintenance is not needed at all. Rebuilding an index that is already in good shape is like mopping a clean floor.

#### Architectural answer

**1. Root cause / core challenge**

The clean-up work grows with the data, but the time allowed does not.

**The maths.**

- Say the job starts at midnight (illustrative).
- It used to take 3 hours. Now it takes 9 hours 40 minutes.
- That is about **3.2 times** as long, close to the **fourfold** data growth.
- Index rebuilds read and write every page of every index they touch, and write all of it to the log.
- 60 databases share one instance's disk speed and log writing speed.

**Why statements wait:**

- An **offline** rebuild locks the whole table with a schema lock (`Sch-M`) until it finishes. It blocks every read.
- An **online** rebuild holds long locks only briefly. But it still needs a short shared (`S`) lock at the start and an `Sch-M` lock at the end.
- While it waits for that lock behind a running query, every new statement query waits behind *it*. This is a lock queue (lock convoy).

**The management gap:** nobody owns the rules for keeping data. So nobody is allowed to move eight-year-old statement rows out of the busy tables. The problem grows every month.

**How to prove it:**

- blocking chains in `sys.dm_exec_requests` at 09:15, with the maintenance session at the front
- Query Store lock waits on statement queries
- job length growing month by month with data size

**2. Production architectural fix**

**First 15 minutes: stop maintenance and protect statements.**

1. **Stop the maintenance job now.** If the current rebuild is resumable (can be paused), `ALTER INDEX ... PAUSE` keeps its progress. If not, killing it rolls it back, which can take a while and hold locks. Check the progress and choose the shorter way.
2. **Check that statement p99** (99% finish within it) recovers as the blocking clears. Leave the other rebuilds for tonight.

**Lasting fix: do less maintenance, and make it polite.**

1. **Maintain only when needed.** Rebuild only indexes where measured page density (how full each page is) hurts real queries. Update statistics (data summaries used to plan queries) nightly instead. Jobs that rebuild everything over 30% fragmented (scattered) mostly do work that is not needed.
2. **Make the rest resumable and willing to wait.** Use resumable online rebuilds with a time limit. Let them wait at low priority, so they give way to user queries instead of starting a lock queue:

```sql
-- shape only - check the current docs
ALTER INDEX IX_Statement_Account_Date ON dbo.StatementLine
REBUILD WITH (
  ONLINE = ON (WAIT_AT_LOW_PRIORITY (MAX_DURATION = 2 MINUTES, ABORT_AFTER_WAIT = SELF)),
  RESUMABLE = ON,
  MAX_DURATION = 60 MINUTES
);
```

   `MAX_DURATION` with `RESUMABLE` pauses the rebuild after 60 minutes, and the next night continues it. `ABORT_AFTER_WAIT = SELF` makes the rebuild give up, never the customer query.

3. **Split the biggest tables by month (partition them).** Then maintenance only touches the current month, and old months are read-only.
4. **Archive old data.** Move statement lines older than the busy period (for example 13 months, illustrative) to Parquet files (a compact data format) in Azure Storage. Use `CREATE EXTERNAL TABLE AS SELECT`. They can still be queried through data virtualisation (querying files as tables) for the rare old statement. On Managed Instance you must turn on export yourself. Check the current docs.
5. **Spread the databases.** Move the two or three largest databases to their own instances. Then one app's growth cannot use up the shared time.

**Guardrail: the group rule for the life of data.**

- **Ownership.** Every database names a data owner. With compliance, the owner sets how long each type of data is kept. Legal keeping is done in the archive, not in busy transaction tables.
- **Levels.** Recent data stays online. Older data is archived and slower to query. It is deleted when the legal period ends.
- **Forecasting.** Each quarter the platform team turns data growth per database into expected maintenance time, storage and log speed. If a database will push maintenance past 05:00, act before it happens.
- **Charging.** Each app sees its storage and maintenance minutes.

The group data governance board and the chief data officer own data keeping. The database platform team owns the forecast and the maintenance standard. Success means:

- maintenance ends by 05:00, with time to spare, on every instance
- busy data size is flat or falling
- statement p99 is within its target (SLO) at 09:00

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Maintain only when needed | Much less work | Needs measurement and tuning for each index |
| Resumable, low-priority rebuilds | Never blocks customers | Rebuilds take several nights. Paused ones use extra space |
| Archive to Parquet | Small busy tables | Old statements are slower to get. Data movement must be managed |
| Move large databases out | Separation | More instances to run and pay for |

**Where this stops working:** one database's recent data alone may be too big for the night. For example, a ledger (account record) table that must stay online for seven years. Archiving cannot help then.

It needs its own instance with maintenance per partition. Or a design where old data sits in a store that only adds rows and needs no rebuilds.

**Edge cases and exceptions:**

- **Paused rebuilds cost something.** While paused, every insert and update must keep both the old and new index. So writes are slower and space doubles. Finish or cancel paused rebuilds within days, not weeks.
- **Archive and legal hold.** Data under legal hold (kept for a court case) cannot be deleted, even if the schedule says so. Check holds before any deletion.
- **Statistics after archiving.** Removing most rows changes the data a lot. Update statistics with a full scan after each archive run. If not, query plans may be bad the next morning.

#### Follow-up question and quick answer

> **Follow-up:** App teams say keeping data is not their problem, because the platform team runs the instance. Who owns it?
>
> **Quick answer:** The data owner, not the platform. The platform team owns the forecast and the guardrail. A database that breaks the shared time limit gets a notice with a date: fix it, or move to its own paid instance. Ownership becomes real when the owner's budget pays for not deciding.

> 🔗 **Go deeper:** [Data retention: keep what the law needs, and no more](#fin-compliance/h-data-retention-keep-what-the-law-needs-and-no-more) · [Q160. Payday queue exposes unowned shared bottlenecks](#perf-m04/h-q160-payday-queue-exposes-unowned-shared-bottlenecks)

### Q474. Abandoned carts without TTL fill the cache

> **Scenario.** At 19:30 on the evening before a sale, a shop's Azure Managed Redis cache is 97% full. About 60% of its keys are abandoned baskets from the last eight months, written with no expiry. Eviction now removes busy session and price keys, the hit ratio falls from 94% to 61%, and database load triples just as early-access shoppers arrive. What do you do in the next hour without losing live baskets, and what key expiry and memory rules do you set afterwards?

> **The idea:** Keys with no expiry stay until memory is full. Then the cache may remove the data you need.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:**

- For eight months, every shopping basket anyone started was saved in the fast memory store (cache) and never removed.
- The store is now almost full, so it throws things out to make room.
- It throws out exactly the things used most: signed-in sessions and prices.
- Each time it does, the main database must answer instead, just as the first sale shoppers arrive.

**The everyday analogy:** a busy café counter has a rule. When the counter is full, clear away anything with a "use by" sticker, oldest first. Months of forgotten takeaway orders have no stickers, so they stay. Staff keep throwing away today's fresh sandwiches, which have stickers, and running to the kitchen to make them again.

Where the analogy stops: café staff could spot old orders by looking. The cache cannot tell an abandoned cart from a live one, unless you give it a time or an expiry.

#### Architectural answer

**1. Root cause / core challenge**

The eviction policy (the rule for what to remove when full) turned a memory problem into a hit-ratio problem. **The default policy for Azure Managed Redis is `volatile-lru`**. Only keys with a TTL (expiry time) can be removed, least recently used first. So:

- Abandoned carts have **no TTL**, so they are never removed.
- Session and price keys **have** TTLs, so only they can be removed.

When memory is short, Redis removes exactly the busy keys and keeps eight months of dead carts. It is doing what it was set to do.

**The maths.**

- The hit ratio (share of reads found in the cache) fell from 94% to 61%.
- So misses went from 6% to 39% of reads.
- That is **6.5 times** as many database reads for cached data.
- So database load triples even before the sale peak.
- If abandoned carts use about 60% of memory, as well as 60% of keys, removing them frees more than half the cache.

**Two tempting moves are wrong tonight:**

- **Changing to `allkeys-lru`** lets live carts be removed too. If carts exist only in Redis, shoppers lose their baskets.
- **Making the cache bigger.** Microsoft Learn advises against scaling a cache that is nearly full. Scaling moves data between nodes and competes with your work for CPU, memory and network. Free memory first, then scale.

**How to prove it:**

- the `Used Memory Percentage` measure at 97%
- evicted keys (removed keys) and cache misses rising together
- `redis-cli --keystats` (or `--memkeys`) with a `cart:*` pattern, to see the size of cart keys

**2. Production architectural fix**

**First 15 minutes: protect sessions and prices.**

1. **Read prices with less help from the cache.** Turn on a short cache inside the web app's own memory for prices (a few seconds). This cuts the misses that reach the database at once.
2. **Protect the database.** Give it more capacity for the evening if it can scale while running. Turn on request grouping for price look-ups, so one miss fetches once for many requests.

**The rest of the hour: expire abandoned carts safely.**

3. **Scan, check age, set expiry.** Go through the `cart:*` keys with `SCAN` (a safe way to list keys), in small batches and slowly. For each, read the cart's last-updated field (or its idle time). If it is older than 30 days, set an `EXPIRE` of a few minutes with a random part (jitter). Live carts are not touched. Abandoned carts disappear slowly, not in one heavy burst.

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

4. **Export first if marketing needs them.** Abandoned carts may be used to send reminder adverts. If so, copy them to Blob Storage or a database before they expire.
5. **Scale after memory is back under 75%.** Learn recommends alerting on `Used Memory Percentage` and scaling when it stays above 75%. Do it tonight only if the sale forecast needs it, and at a quieter time.

**Lasting fix and memory standards.**

- **Every key has a TTL.** The shared cache library refuses writes without an expiry. Carts get a sliding TTL (restarted on each change), for example 30 days.
- **Carts are not only in the cache.** For signed-in users, the database is the official store of the cart. Redis is a cache in front of it, so removing a key never loses a basket.
- **Separate caches by eviction need.** Pure copies (prices, catalogue) can use `allkeys-lru`. Session and cart data uses a cache sized so that nothing is removed.
- **A list of key names.** Each key prefix has an owner, a TTL type and an expected size. A weekly keystats job reports size by prefix.
- **Alerts.** Warn when `Used Memory Percentage` is above 75%. Call someone when any key is evicted from the session cache.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Expire abandoned carts | Frees about half the memory without losing live carts | Scan load for an hour. Marketing data must be exported first |
| `allkeys-lru` everywhere | The cache never fills with dead keys | Live carts and sessions can be removed |
| Carts in a database | Removal cannot lose a basket | Extra write on each cart change. Slower on a miss |
| Separate caches | The right rule for each data type | More instances to run |

**Where this stops working:** the data in active use, not dead keys, may have outgrown memory. For example, a sale with three times more active shoppers. Then expiry frees too little. You must scale before the event, with load-tested spare room, while memory is still below 75%.

**Edge cases and exceptions:**

- **Carts with no time.** Older carts may have no `updatedUtc` field. `OBJECT IDLETIME` gives the time since last access, but your own read can reset it. Read the idle time first, before you touch the value.
- **Many expiries at once.** The same TTL on millions of keys makes them all expire in the same second, which causes a CPU spike. Add jitter to every expiry.
- **Active geo-replication (copies in several regions that all accept writes).** `FLUSHALL` and `FLUSHDB` are blocked on such Azure Managed Redis caches. Deletes are copied to every linked cache, so clean-up load hits all regions at once. Slow down accordingly.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set a 30-day TTL on all existing carts with one command?
>
> **Quick answer:** No single command expires keys by age, so you would still scan. The same TTL on millions of keys also makes them all expire at once 30 days later, during whatever busy time comes then. Scan, check each cart's age, and add jitter to every expiry.

> 🔗 **Go deeper:** [10. Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [Q462. Synchronised TTLs expire a million products at once](#perf-m10/h-q462-synchronised-ttls-expire-a-million-products-at-once) · [Q87. Ninety Redis clusters and a 61 percent median hit ratio](#perf-m02/h-q87-ninety-redis-clusters-and-a-61-percent-median-hit-ratio)

### Q475. Timeline keys grow fifteenfold and saturate cache network

> **Scenario.** At 20:10 a social network's timeline cache reaches its nodes' network limit, and feed p99 rises from 150 ms to 1.3 s. No release explains it. Over two years, each cached timeline has grown from 40 KB to 600 KB, as users followed more accounts and every entry gained ranking data. So the same request rate now moves 15 times more bytes. What do you do tonight, and how do you change the cache layout and add size limits so values cannot grow unnoticed?

> **The idea:** A cache is limited by bytes as well as by requests. A value that grows can fill the network.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:**

- Each person's cached feed has grown fifteen times bigger over two years, a little at a time.
- The number of people opening their feeds has not changed much.
- But every request now carries fifteen times more data.
- Tonight the network links of the cache servers are full, so feeds take almost ten times longer to load.

**The everyday analogy:** a lift in an office building is sized for people. Over two years, everyone began carrying a big box of papers on each trip. The same number of people use the lift, but now it is full after three people, and the queue downstairs grows. Nobody hired more staff, so nobody noticed.

Where the analogy stops: in the cache, each passenger reads only the top sheet of the box. So you can simply stop carrying the rest.

#### Architectural answer

**1. Root cause / core challenge**

Cache capacity planning usually counts **operations per second**. This failure is about **bytes per second**: request rate × value size. The rate stayed flat while the size grew fifteenfold, so bandwidth (data sent per second) grew fifteenfold.

**Worked example** (request rate is illustrative):

| | Two years ago | Tonight |
|---|---|---|
| Timeline reads | 20,000/s | 20,000/s |
| Value size | 40 KB | 600 KB |
| Bytes moved | 0.8 GB/s, about 6.4 Gbit/s | 12 GB/s, about 96 Gbit/s |

When the nodes' network is full, answers wait in send buffers. Redis handles commands with only a few threads in each shard (slice). So large answers also delay the small commands waiting behind them on the same connection. Waiting time rises for everyone.

**The client pays too.** Each 600 KB value is downloaded and turned back into objects on every feed request. The app shows only about 20 entries. In .NET, objects over 85,000 bytes go on the large object heap (a separate memory area).

So every read uses it, and causes more full garbage collections (memory clean-ups) in the feed service. That adds to p99 (99% finish within it).

**How to prove it:**

- cache network measures (Cache Read and Cache Write for Azure Managed Redis) at their maximum while operations per second stay flat
- bytes per operation rising over months
- `redis-cli --keystats` on `timeline:*` to see the spread of sizes
- generation 2 (gen2) garbage collection counts in the feed service

**2. Production architectural fix**

**First 15 minutes: send fewer bytes for the same feed.**

1. **Read less where you can.** If timelines are stored as sorted sets or lists, change the read to fetch only the first 50 entries (`ZRANGE` 0 to 49). Put this behind a feature flag (an on/off switch). Bytes per request fall about ten times at once.
2. **Remove ranking data from new writes.** The screen does not need it. It was used when the timeline was built. New and refreshed timelines get smaller at once.
3. **Compress new writes**, with a format flag. Readers must accept both formats. JSON with repeated field names often shrinks several times (check on your data).
4. **Reduce politely.** If p99 is still high, show a shorter first page and load more on scroll.

Do not add servers first. On Azure Managed Redis, scaling moves data between nodes and uses the same network that is already full. Microsoft Learn advises scaling before load gets too high, not during it.

**Lasting fix: change how data is stored.**

1. **Timelines hold IDs, not posts.** Store each timeline as a sorted set of post IDs ordered by rank. Keep at most, say, 800 entries using `ZREMRANGEBYRANK` (illustrative). That is about 800 × 16 bytes, around 13 KB. A page of 50 IDs is under 1 KB.
2. **Fill in posts from a post cache.** Fetch the 50 post texts from a shared post cache, sending the requests together (pipelined). Millions of timelines share popular posts. So this cache finds almost everything, and each post is stored once, not once per follower.
3. **Keep ranking data with the ranking service,** not in every timeline entry.
4. **Spread the bandwidth.** When you do scale, choose more shards over bigger ones. On Azure Managed Redis, the OSS cluster policy usually gives more network bandwidth than the Enterprise policy. You choose the policy when you create the cache, so changing it means a new cache.

**Size limits so growth cannot creep up.**

- Every key prefix has a written size budget. For example, a timeline page under 4 KB and a post under 8 KB (illustrative).
- The shared cache library records a chart of value sizes per prefix. Alert when p99 value size passes its budget, or bytes per operation grow 20% in a quarter.
- Capacity reviews plan in **bytes per second**, not operations per second, with spare room below the node's bandwidth.
- A test in the build pipeline fails if a data format change makes a cached object bigger than its budget.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| IDs plus post cache | Bytes per request fall by over 90% | Two-step read. More trips, sent together |
| Compression | Fewer bytes on the network | Client CPU. Two formats during the change |
| Limit timeline length | Size stays limited | Scrolling far back needs a fallback to the database |
| More shards | More total bandwidth | Cost. Busy keys still go to one shard |

**Where this stops working:** millions of timelines may load the same few celebrity posts at once. Then the busiest keys in the post cache put all the traffic on one shard. Add a short cache inside each app's memory for those posts, or copy the busy keys to several places.

**Edge cases and exceptions:**

- **Reading many keys across slots.** With the OSS cluster policy, one `MGET` of 50 post IDs fails if keys are in different hash slots (parts of the key space). Send single `GET` commands together instead. The client sends each to its shard at the same time.
- **Two formats during the change.** For a while the cache holds old 600 KB values and new ones. Readers must handle both. Let old keys expire, instead of rewriting them all under load.
- **Deleted posts.** An ID list may point to deleted or hidden posts. When filling in posts, skip missing or blocked ones and still return a full page.

#### Follow-up question and quick answer

> **Follow-up:** Why did no alert fire during two years of growth?
>
> **Quick answer:** The alerts watched operations per second, memory and CPU, and none of those changed much. Value size was never measured. Add value-size charts for each prefix and alert on bytes per operation, because bandwidth is what ran out.

> 🔗 **Go deeper:** [Q81. Caching 400 million timelines for 22 percent who log in](#perf-m02/h-q81-caching-400-million-timelines-for-22-percent-who-log-in) · [Step 7 · Bottlenecks, failure modes and scaling to 10×](#sd-case-news-feed/h-step-7-bottlenecks-failure-modes-and-scaling-to-10)

### Q476. Metric cardinality growth delays alerts by twelve minutes

> **Scenario.** At 21:02 a social media group's feed gets worse. But the first alert fires at 21:14, because the group's own Prometheus monitoring is checking rules late. Active time series grew from 20 million to 140 million in a year, as teams added user ID, pod and URL labels, and the monitoring cluster is full. Finding the problem late, not the fault itself, made the incident three times longer. What do you do now to get alerts on time? How do you control metric cardinality (the number of different series) across 200 teams afterwards?

> **The idea:** Each new label value creates another series to store and check. Too many make monitoring late.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:**

- The system that watches the feed and raises alarms is so overloaded that alarms arrive twelve minutes late.
- Teams have added very detailed labels to their measurements, such as a separate counter for every user.
- Now it tracks seven times more counters than a year ago.
- The feed problem itself was short. The late alarm made the customers suffer three times as long.

**The everyday analogy:** a city's fire control room used to watch one sensor per building. Over a year, departments added a sensor for each room, each visitor and each corridor light. Now the staff spend all their time reading sensor lists. When a real fire starts, they notice it twelve minutes late.

Where the analogy stops: the extra sensors are not useless. But most of that detail belongs in a separate archive that you search after an incident, not on the live screen.

#### Architectural answer

**1. Root cause / core challenge**

In Prometheus (a monitoring tool), every different combination of label values is a separate time series (a stream of measurements). This number of series is called cardinality. Labels such as user ID and raw URL can have endless values.

So the number of series grows with users and URLs, not with services. Growth from 20 to 140 million series is **seven times** in a year.

**Why alerts arrive late:**

- The newest data is kept in memory (the head block). Its memory and CPU use grow with active series, so the servers fill up.
- Checking a rule costs more the more series it reads. Rules in one group run one after another.
- When a group takes longer than its interval (how often it should run), Prometheus skips runs. It counts them in `prometheus_rule_group_iterations_missed_total`.
- An alert with `for: 5m` needs several on-time checks in a row. Late and skipped checks stretch a 5-minute condition into 12 minutes.

**Worked example** (interval and times are illustrative):

- A burn-rate rule group (rules on how fast the error allowance is used) should run every 1 minute.
- Each run now takes 2.5 minutes.
- So it runs about every 3 minutes.
- The 5-minute `for` needs at least three late checks. The first may already be minutes behind the data.
- 21:02 + 12 = 21:14.

**How to prove it:**

- `prometheus_tsdb_head_series` compared with a year ago
- `prometheus_rule_group_last_duration_seconds` above `prometheus_rule_group_interval_seconds` for the SLO (target) rule groups
- the count of missed runs rising
- the top series by metric name and label, which usually shows a few metrics holding most of the series

**2. Production architectural fix**

**First 15 minutes: get alerts on time for the most important user paths.**

1. **Separate the critical alerts.** Move the burn-rate rules for feed, login and posting into small groups of their own. Run them on a separate, lightly loaded Prometheus that collects only the few metrics they need. Alerts for the top paths are on time within minutes.
2. **Add a separate detector.** An automatic test of the feed from outside, which alerts by a different route. Then a full monitoring system cannot silence the next incident.
3. **Remove the worst labels at collection (scrape) time.** Use `metric_relabel_configs` with `labeldrop` for `user_id` and raw `url` on the worst jobs. New series stop at once. Old ones leave memory over the next hours.

**Lasting fix: manage cardinality like a budget.**

1. **Label rules.** Allowed labels have a limited set of values: service, route pattern, status group, region, and pod only where needed. Banned: user IDs, raw URLs, request IDs and email addresses. Fine detail goes into traces and logs, linked from metrics by exemplars (sample links to a trace).
2. **Limits per team, applied at collection.** Each team's collection jobs get `sample_limit` and `label_limit`. Going over either one fails the **whole** collection. So warn teams at 80% of their budget, before data stops.
3. **A store built for many teams.** Move from one installation to a store that grows by adding machines, with limits per team. Run it yourself, or use Azure Monitor managed service for Prometheus. Critical SLO rules keep their own separate checking path.
4. **Watch the watcher.** Alert on late rule checks: call someone if any SLO rule group's last run took more than 50% of its interval.

```yaml
# scrape config per team - shape only, check the current docs
- job_name: feed-ranking
  sample_limit: 200000
  label_limit: 12
  metric_relabel_configs:
    - action: labeldrop
      regex: user_id|url|request_id
```

**Guardrail: rules across 200 teams.**

- **Who decides:** the observability (monitoring) platform team proposes budgets. The engineering leadership group approves them, and any exception, each with an end date.
- **Show the cost:** each team sees its active series and cost per series every month. A bigger budget comes from the team's own money.
- **Check at the source:** a check in the build pipeline flags new metric labels not on the allowed list, before they reach production.
- **How you measure success:** alert checks are late by less than one interval at p99. Also track time to detect the most serious (SEV1) incidents. Total series should grow no faster than traffic.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Separate SLO checker | Critical alerts on time | Two systems. Rules must stay the same |
| Hard collection limits | Protects the whole system | A team over budget loses all metrics for that job |
| Detail moved to traces | Cheap metrics, rich detail elsewhere | Questions about one user need trace or log searches |
| Managed store | Grows without you running it | Cost per series and data received. Moving rules and dashboards |

**Where this stops working:** some teams truly need metrics per customer. For example, targets per merchant for a few thousand business customers. Then labels are the right tool and the budget must grow. Put those metrics in a separate area with its own capacity and cost, instead of banning them.

**Edge cases and exceptions:**

- **`labeldrop` can merge series.** Removing a label can make two series look the same. That causes duplicate-data errors or wrong counters. In that case, add up with a recording rule (a saved calculation), or drop the whole metric.
- **Pod labels with many changes.** The number of pods at one moment is limited, but each deployment creates new names. Heavy autoscaling or frequent releases cause many new series. Keep the label only on metrics that need it.
- **Late alerts after the fix.** When checks catch up, alerts for problems that have ended may still fire. Warn the on-call engineers before you turn rule groups back on.

#### Follow-up question and quick answer

> **Follow-up:** A team says it needs user ID on its error metric to find affected customers during incidents. What do you offer?
>
> **Quick answer:** Keep the error rate as a metric without user ID. Add exemplars that link a sample to a trace that contains the user. In an incident, they jump from the spike to example traces, then search logs by user. They get the answer without 50 million series.

> 🔗 **Go deeper:** [Q49. A deploy adds a high-cardinality label and takes down your Prometheus pipeline. Walk me through the live response and the permanent fix.](#sre-interview-tier3/h-q49-a-deploy-adds-a-high-cardinality-label-and-takes-down-your-prometheus-pipeline-walk-me-through-the-live-response-and-the-permanent-fix) · [Template 2: the cardinality review (before adding any metric label)](#sre-pillars/h-template-2-the-cardinality-review-before-adding-any-metric-label) · [Multi-window burn-rate alerting](#sre-burn-rate)

### Q477. Sanctions list growth slows screening past the deadline

> **Scenario.** At 09:00 a banking group loads a sanctions list update with 20,000 new names. By 09:05 instant-payment screening p99 has risen from 300 ms to 1.4 s, so payments from nine channels start to miss the scheme deadline. The list has grown five times in two years, and the matcher compares every payment with every entry. Compliance will not allow screening to be skipped. What do you do now, and how do you redesign matching and plan capacity for future list growth?

> **The idea:** If every payment is compared with every name, a longer list means more work each time. Narrow the candidates first.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:**

- Every instant payment is checked against a list of people the bank must not pay (the sanctions list).
- The checking program compares each payment with every name on the list, one by one.
- The list is five times bigger than two years ago, and this morning another 20,000 names were added.
- Checks now take so long that payments miss the payment network's deadline, and customers' transfers fail.

**The everyday analogy:** a passport officer checks each traveller against a printed watch list, reading every name from top to bottom. With one page, that was fine. With five pages, the queue goes out of the hall. A good officer uses an index grouped by how surnames sound. They read a dozen likely names, not every name.

Where the analogy stops: missing a name breaks the law. So you must prove the index never skips a name that reading the whole list would have found.

#### Architectural answer

**1. Root cause / core challenge**

The matcher (name-checking program) is **O(N)** per payment: the work for each payment grows in line with list size. A list five times bigger means five times the computing per payment, and each update adds more.

**Why a small update causes a big jump** (sizes are illustrative):

- Say the list had 100,000 entries before 09:00.
- Then 20,000 new names mean **20% more work per payment**.
- If the matcher servers ran at 85% full, they are now at 85% × 1.2 = **102%**.
- Above 100%, the queue grows without limit.
- So waiting time does not rise 20%. It rises until payments time out.

That is why p99 (99% finish within it) jumped from 300 ms to 1.4 s within five minutes.

The fivefold growth over two years used up the spare room quietly. Today's update simply crossed the line.

**How to prove it:**

- matcher CPU and queue length from 09:00
- comparisons per payment (list size × fuzzy-match variants, which are close spellings)
- screening time split into waiting in the queue and computing

If most of the time is queue waiting, the servers are full.

**2. Production architectural fix**

**First 15 minutes: meet the deadline again without skipping checks.**

1. **Add more matcher instances.** They can if they keep no data except the list loaded in memory. Twice as many brings use down to about 51%, and p99 falls again. Check how long a new instance takes to load the list.
2. **Separate instant payments from other work.** Move batch checks, payments with later deadlines and the overnight re-check of customers to their own group of servers. Then the instant group only does work with a deadline.
3. **Fail safely, never "open".** Payments that cannot be checked in time are rejected or held, with a clear message. They are never sent unchecked. The head of financial crime compliance confirms this on the incident call.
4. **Do not go back to the old list.** New names apply as soon as they are published, so undoing the update is not allowed.

**Lasting fix: redesign how matching works.**

1. **Match in two stages.**
   - First, find candidates. Make names uniform (spelling in Latin letters, upper and lower case, titles). Look them up in an inverted index (look-up table) of words, short letter groups (n-grams) and sound-based keys. This returns a few dozen candidates.
   - Second, run the costly fuzzy scorer only on those candidates.
   - The cost per payment then follows the number of candidates, not the list size.
2. **Prove it misses nothing before you switch.** Run the new matcher alongside the old one (shadow mode), on past payments and a test set of name variations. If the old matcher finds any hit the new one misses, you cannot go live. The model risk and compliance teams approve the limits.
3. **Check customers, not only payments.** In the EU, the Instant Payments Regulation requires payment providers (PSPs) to check their own customers against EU financial sanctions. They must do this at least daily, and at once after new names are added. It replaces checking each instant transfer against those lists. The other party's name, and lists from other countries, still need payment checks. Compliance confirms which lists move to customer checks.
4. **Release list updates safely.** Build the new index separately, warm it up, then swap it in in one step. An update must never rebuild an index while it serves live payments.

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

**Planning capacity as the list grows.**

- **Work out the cost per payment from list size.** Load-test each quarter with a list twice the current size.
- **Spare room rule:** the instant group stays below 60% busy at peak (illustrative), using the list size expected in the next 12 months.
- **Ownership:** the head of financial crime compliance owns the limits and lists. The architecture board owns the capacity standard. The payments platform pays.
- **Success means:** screening p99 stays within its time budget at peak, the test set finds the same matches as before, and spare room is reported monthly.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Add servers | Quick relief | Cost grows with list size. Does not fix O(N) |
| Two-stage matching | Cost per payment nearly flat as the list grows | Must prove nothing is missed. Harder to explain to auditors |
| Customer checks (EU lists) | Less work per payment | Only for EU sanctions. Other lists still checked per payment |
| Reject when unchecked | No legal breach | Some payments rejected during overload |

**Where this stops working:** if the candidate search is too loose, common names return thousands of candidates. Then the second stage becomes the new O(N) problem. Add more detail (date of birth, country) to the keys that group candidates. Compliance must approve the effect on what is found.

**Edge cases and exceptions:**

- **Different spellings from other alphabets.** One name can be written in many ways in Latin letters. If the index handles only one alphabet, other spellings never become candidates. Include conversion between alphabets and sound-based keys, and test with known sets of variations.
- **Very short names.** One-word or two-letter names match almost everything in a letter-group index. Give them special rules, so they do not flood the candidate list.
- **A list update at peak.** Even when built separately, the swap changes results in the middle of the traffic. For audit, record which list version checked each payment.

#### Follow-up question and quick answer

> **Follow-up:** The auditors ask how you know the new matcher finds everything the old one found. What proof do you show?
>
> **Quick answer:** Show the shadow run: months of real payments checked by both, with no hits found only by the old matcher. Show a chosen set of name variations that is tested on every release. Then show the record of list versions and the monthly report signed by compliance.

> 🔗 **Go deeper:** [Q38. How do you run sanctions screening at scale without missing a match or drowning in false positives?](#fin-interview-tier2/h-q38-how-do-you-run-sanctions-screening-at-scale-without-missing-a-match-or-drowning-in-false-positives) · [Sanctions screening: the banned list](#fin-compliance/h-sanctions-screening-the-banned-list)

> **Mini-challenge:** It is Wednesday, 06:30, and an early incident call is open. Thirty product-search pods were released together on Monday at 08:00. Each starts at 1.0 GB and leaks a steady 50 MB an hour. The memory limit is 3.4 GB. At the morning peak the pods run at 70% CPU. An engineer suggests doubling the limit to 6.8 GB "to buy time". What happens around 08:00 if you do nothing, and what is wrong with the suggestion?

<details><summary>Answer</summary>

If you do nothing:

- The spare memory is 3.4 − 1.0 = 2.4 GB.
- At 50 MB an hour that lasts 2,400 ÷ 50 = 48 hours.
- So every pod hits the limit at about 08:00 on Wednesday, right at the peak.

Say 12 die in the first group.

- The other 18 carry 30 ÷ 18 ≈ 1.67 times their load.
- 70% × 1.67 ≈ 117% CPU.
- Above 100% the queue grows without limit.
- So waiting time rises until requests time out, and restarted pods come back cold.

What is wrong with the suggestion: it changes the size, not the timing. Changing the limit replaces all pods within minutes, which puts every pod back in step. So (6.8 − 1.0) ÷ 0.05 = 116 hours later, they all die at once again, at about 04:00 on Saturday.

The fix:

1. Take a memory snapshot from one pod now.
2. Before 08:00, restart the pods closest to the limit, a few at a time.
3. Then find the leak, and alert on how fast memory grows.

See [Q470](#perf-m10/h-q470-leaking-payment-pods-all-die-within-five-minutes) and [Q477](#perf-m10/h-q477-sanctions-list-growth-slows-screening-past-the-deadline).

</details>

## Third-party and dependency slowdowns (Q478–Q485)

### Q478. Tax-calculation vendor slows every checkout to 30 seconds

> **Scenario.** At 12:10 a shop's outside tax calculation API slows from 80 ms to 4 s. Some calls hang until the client's default timeout of 30 seconds. By 12:15 checkout threads are waiting on it, checkout p99 reaches 30 s and sales conversion drops 40%, though the shop's own services are healthy. The supplier's status page says nothing. What do you do in the next ten minutes, and which timeouts, fallbacks and dependency budgets do you put in place afterwards?

> **The idea:** A slow outside call holds your own threads while you wait. Give it a short time limit and a backup.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:**

- At checkout, the shop asks an outside company how much tax to charge.
- That company has become very slow.
- Every shopper's checkout now waits for the answer, so four in ten shoppers give up.
- Everything the shop runs itself is fine.

**The everyday analogy:** a supermarket till needs a price check on one item. The cashier phones the storeroom and waits, and the queue grows. The storeroom has stopped answering quickly, and now every till is holding a phone. A sensible cashier charges the shelf price, notes the item and fixes it later.

Where the analogy stops: a wrong tax amount cannot always be "fixed later" without a problem. The finance team must agree in advance who pays the difference.

#### Architectural answer

**1. Root cause / core challenge**

The shop is healthy, but it has given its capacity to the vendor (outside supplier). Little's law says: work in progress = arrival rate × time in the system. At 300 checkouts a second (illustrative):

- **Before:** 300 × 0.08 s = **24** checkouts waiting for tax at any moment.
- **At 4 s:** 300 × 4 = **1,200** waiting.
- **Calls that hang to 30 s:** each one holds a slot 375 times longer than normal.

So the checkout service's workers or connection pool fill with tax calls. Checkouts that would succeed wait behind them. That is why p99 (99% finish within it) equals the timeout. **30 s is not the vendor's delay. It is your timeout's delay.**

Check where "30 seconds" comes from. In .NET, `HttpClient.Timeout` is 100 s by default. But the standard resilience handler (`AddStandardResilienceHandler`) sets:

- a **30 s total timeout**
- a **10 s timeout per try**
- **3 retries**

So a hanging call can be tried three times and still fail at 30 s. Its circuit breaker (it stops calls after many failures) only counts failures and timeouts. A steady 4 s *success* never opens it. Defaults made for availability are the wrong tool for a time budget.

**How to prove it:**

- Trace spans (timed steps) for calls to the tax host get longer at 12:10, while the shop's own spans stay flat.
- Count tax calls in progress per pod and compare with the pool size.
- Count tries per checkout to find hidden retries.
- Run an automatic test call from two regions. It shows whether the vendor is slow for everyone.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect checkout.**

1. **Cut the time allowed for the tax call now.** Use settings that change while running. Set the timeout per try to about 800 ms (about ten times the normal p50, the middle value). Allow no retries, and set the total to the same 800 ms. This alone frees most of the 1,200 slots.
2. **Switch on the backup.** On timeout, work out tax from a cached rate table, by delivery region and product tax type. Mark the order `tax_estimated`. Recalculate it later in the background when the vendor recovers. If there is no backup yet, open a circuit breaker. It fails quickly to a "tax unavailable, try again shortly" page for a few minutes. Losing some checkouts honestly is better than holding them for 30 s.
3. **Report to the vendor with proof,** not with a look at their status page: times, request IDs and your test results.

**Lasting fix: a time budget for each dependency, not a default.**

4. **Give every synchronous (waited-for) dependency a written share of checkout p99.** For example, take a checkout p99 target of 1.5 s. Tax then gets 300 ms including any retry (illustrative). The timeout comes from this budget, not from a library default.
5. **Separate the tax client (bulkhead).** Use a limiter with a small number of permits and a queue of zero. Then a slow vendor can only take a limited share of threads.
6. **Make the breaker watch slowness.** Count calls slower than the budget as failures, so a 4 s "success" counts.
7. **Calculate early where you can.** Calculate tax when the basket changes, not only at the final click. Cache results by basket hash for minutes, so the payment step rarely calls the vendor.

```csharp
// shape only - check the current docs
services.AddHttpClient<TaxClient>()
  .AddResilienceHandler("tax", b => {
    b.AddTimeout(TimeSpan.FromMilliseconds(300));
    b.AddConcurrencyLimiter(permitLimit: 64, queueLimit: 0);
  });
```

**Guardrail.** Alert on any dependency whose p99 is over its budget for five minutes. Once a month, practise: add 4 s of delay to a fake tax service. The test fails if checkout p99 goes above target.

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
| Short timeout, no retry | Frees threads within seconds | A brief problem sends more checkouts to the backup |
| Estimate from rate table | Checkout keeps selling | Small tax differences. Finance and tax owners must agree to pay them |
| Calculate when the basket changes | Vendor is off the payment path | More vendor calls in total. Check the price per call in the contract |

**Where this stops working:** some countries or marketplace rules need an exact, vendor-approved amount on the invoice. Then you cannot estimate. The honest backup is to mark the order "payment authorised, invoice pending". Or stop selling into that region during the outage.

**Edge cases and exceptions:**

- **Retrying a call that is not safe to repeat.** Some tax APIs also *save* a record of the sale, not only quote. A retry after a timeout can then record tax twice. Keep "quote" and "commit" (save) separate, and send an idempotency key (processed only once) on commit.
- **Cached rates get old at midnight.** A rate change that starts at 00:00 makes the backup wrong from that minute. Load future rates with their start date. Do not use the backup for a region whose table is older than its refresh time.

#### Follow-up question and quick answer

> **Follow-up:** The vendor's contract promises 99.9% availability. Why did that not protect you?
>
> **Quick answer:** Availability counts errors, and a 4 s answer is not an error. Ask for a speed term, for example p99 under a stated time, measured at their side, with money back if broken. But do not depend on it. Your own time budget and backup are the only controls that act within seconds.

> 🔗 **Go deeper:** [Pattern: Timeout](#dp-resilience/h-pattern-timeout) · [Q76. Hidden SDK retries turn throttling into 28-second checkouts](#perf-m02/h-q76-hidden-sdk-retries-turn-throttling-into-28-second-checkouts) · [Q71. Downstream work outlives a 2-second payment deadline](#perf-m02/h-q71-downstream-work-outlives-a-2-second-payment-deadline)

### Q479. Payee-name check slowdown spreads to balance views

> **Scenario.** At 12:30 an industry service that checks a payee's name slows from 150 ms to 3 s. A bank calls it and waits before each payment to a new payee, from the same mobile back end that serves balances. By 12:40 payment submission p99 is 7 s, the back end's worker pool is used up, and balance views, which never call that service, are slow too. What do you do now to protect balances and payments, and what separation and fallback design do you adopt afterwards?

> **The idea:** A rare slow call can use up the workers that a busy, fast feature needs. Keep them apart.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:**

- Before money goes to a new person, the bank checks that the name matches the account.
- It uses a service that the banking industry shares.
- That service is slow.
- The same servers also show customers their balances.
- So people who only want to see their balance are stuck in the same queue.

**The everyday analogy:** a pharmacy has one counter. A customer with a new prescription waits while the pharmacist phones the doctor to check it, and the line keeps ringing. Behind them, people who only want to pay for toothpaste cannot reach the till. Open a second till for toothpaste, and the queue of quick customers disappears.

Where the analogy stops: in a pharmacy everyone can see the problem. In software, balance requests time out without a sound, and dashboards blame the balance service.

#### Architectural answer

**1. Root cause / core challenge**

There is no **bulkhead** (separation between parts). One shared group of workers serves two things: a fast, very busy one (balances) and a slow, rare one (payments to new payees). By Little's law, the threads held by the check = its call rate × its delay. At 60 new-payee checks a second (illustrative):

- **Before:** 60 × 0.15 s = **9** threads busy on the check.
- **Now:** 60 × 3 s = **180** threads, plus retries and the payment's own work.

That is why submitting a payment takes p99 7 s, not 3.

If the pool has 200 workers (illustrative), the check alone uses almost all of them. Balance requests need only a few milliseconds of real work, but they wait for a free worker. Their delay is now **waiting time**, not work time.

A second effect makes it worse. Slow users try again, and mobile apps often reload balances when a screen appears again. So more requests arrive just as capacity falls.

**How to prove it:**

- For a slow balance request, the trace shows a long gap *before* the handler starts.
- Pool measures show busy workers at the limit and a growing queue.
- Group requests in progress by route. Most are payee checks.

**2. Production architectural fix**

**First 15 minutes: make it stable. Protect balances, then payments.**

1. **Limit the check's share of workers now.** Add a limit on parallel calls in the payee-check client, through live settings. An example is 40 at once with no queue (illustrative). Extra requests fail quickly into the backup in step 2. Balances recover within a minute, because most workers are freed.
2. **Use the scheme's backup for "check unavailable".** Many name-check rulebooks expect the payer to see a warning and choose whether to continue. An example is "we couldn't check this name". Confirm your scheme's exact rule and your fraud team's policy before you rely on this. Show the message after a 1 s timeout, instead of making the customer wait 3 s or more.
3. **Add backend instances** only as extra help. More pods add more workers, but the limit is what stops the check from taking them all.

**Lasting fix: separate by user journey.**

4. **Separate deployments, or at least separate pools.** Run balances and payment sending as separate workloads behind the gateway, each with its own automatic scaling and pool. Inside the payment service, give the payee check its own client with a parallel limit and a circuit breaker that watches slowness.
5. **Check earlier and in the background where possible.** Start the name check when the customer *adds* a payee, while they type the amount. Save the result for that payee and session. When they press Pay, the answer is usually ready.
6. **Use non-blocking I/O the whole way,** so waiting does not hold a thread. Still keep the parallel limit. Async code saves threads, but it does not stop calls in progress from piling up.

**Guardrail.** Each route gets its own speed target (SLO) and an alert on how fast the error allowance is used. A load test before release adds 3 s of delay to a fake name-check service. It fails if balance p99 changes at all.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Parallel limit with fast backup | Balances safe within minutes | Some customers see "couldn't check" and may give up |
| Separate workloads per journey | Faults stay in their own journey | More deployments, pools and dashboards to run |
| Check when adding the payee | Hides the vendor's delay from the Pay step | The result may be old if the account changes in between. Allow reuse only for a short time |

**Where this stops working:** the regulator or scheme may say a payment must not go without a successful check. Then the backup is a delay, not a warning. Separation still protects balances. But payments to new payees will wait or fail until the service recovers, and you need a clear customer message.

**Edge cases and exceptions:**

- **An old "match" for a payee used again.** A successful match may be saved too long. Then an account taken over by a criminal still shows a green tick. Reuse the match only for a short time, and check again when payee details change.
- **The limit is per pod, not for all pods.** With 50 pods and a limit of 40, up to 2,000 calls can be in progress to the shared service. That may slow it more. Work out the per-pod limit from a total budget and the number of pods.
- **Gateway timeout shorter than the backup.** Say the API gateway times out at 2 s but the backup starts at 3 s. Then customers see a general error instead of the warning. Set the backup timeout below every outer timeout.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the payee check asynchronous everywhere, and let the payment go first?
>
> **Quick answer:** The check stops wrong and fraudulent payments before the money leaves. With instant payments, checking after sending is too late to get the money back. Instead, move the check earlier, so it runs while the customer is still typing.

> 🔗 **Go deeper:** [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [Q54. Eleven synchronous calls inside one checkout](#perf-m02/h-q54-eleven-synchronous-calls-inside-one-checkout)

### Q480. Slow news site stalls link previews and posting

> **Scenario.** At 18:00 a breaking story means 30% of new posts on a social network contain a link to one news site. The posting service fetches each link to build a preview before saving the post. The news site, itself overloaded, now takes 20 seconds to reply. By 18:05 post creation p99 is 20 s and all posting workers are waiting, so posts without links fail too. What do you do now, and how do you redesign link previews afterwards?

> **The idea:** An extra feature on the save path can stop the main action. Save first, and add the extra later.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:**

- When someone posts a link, the app visits the linked page to make a small preview card.
- It does not save the post until the card is ready.
- One busy news site now takes 20 seconds to answer.
- So every posting worker is stuck waiting, and even posts with only text fail.

**The everyday analogy:** a newspaper editor refuses to send any page to the printer until its photo arrives. The photographer for tonight's big story is stuck in traffic. Soon pages with no photos are piled up behind the one waiting for a picture. A sensible editor prints the text now and adds the photo to a later edition.

Where the analogy stops: a printer has one press. A posting service can give link fetching its own workers, so you never need one shared queue.

#### Architectural answer

**1. Root cause / core challenge**

An extra feature (adding the preview, called enrichment) is on the **critical path** (the steps the user must wait for) of saving a post. And it calls a site you do not control. Little's law shows the size. At 2,000 posts a second (illustrative):

- 30% contain the link: 600 fetches a second.
- Each takes 20 s: 600 × 20 = **12,000** fetches in progress.
- With, say, 500 posting workers (illustrative), every worker is waiting on the news site within a second or two.

Posts without links need only a few milliseconds of work, but they cannot get a worker. So they time out too. The fault spreads from *one website* to *every post*.

Two more effects add to it.

- Your service is now one reason the news site is slow. Thousands of preview fetches for the same URL hit a server that is already overloaded.
- Your apps retry and send posts again, so even more arrive.

**How to prove it:** group posting trace spans by the website of the link. One website owns almost all the time. Workers fill up exactly when that site slows down, not when post numbers rise.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect posting.**

1. **Turn off preview fetching while saving.** Flip the feature flag that skips it, or set its timeout to 300 ms. Posts save with a plain link. Posting recovers in seconds.
2. **Block the busy website from live fetch** if the flag affects everything: a per-website block list for live fetches only.
3. **Show a preview from cache where you have one.** Thousands of posts share a few URLs. The first successful fetch, or the site's details from an earlier article, can serve them all.

**Lasting fix: add the preview after saving.**

4. **Save first, add the preview later.** The post is saved and visible at once, with the raw link. An event (`PostCreated` with links) goes to a queue. Preview workers fetch the page, build the card and update the post. Apps show the card when it arrives.
5. **Combine repeated fetches.** Make URLs uniform (remove tracking parameters). Cache previews by this uniform URL with a TTL (expiry time). Use single-flight, so only one fetch per URL runs at a time and others wait for its result.
6. **Limit per website (bulkhead).** Limit parallel fetches to each website (for example 20, illustrative) and fail quickly beyond that. A circuit breaker per website stops you hitting a struggling site again and again. That is also polite to them.
7. **Limit every fetch:** about 1 s to connect, about 3 s in total, a maximum page size, and read only the `<head>` part.

**Guardrail.** Posting's speed target does not include the preview at all. A test confirms that saving a post never calls the network for previews. A failure test makes a fake site answer in 30 s and checks that posting p99 does not change.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Add preview after saving | Posting never waits for the internet | Cards appear a moment later. Apps must handle an update |
| Shared preview cache | One fetch serves thousands of posts | A preview may lag behind an article edit. Use a short TTL for news |
| Limit per website | One bad site cannot take every worker | Popular sites may hit the limit at busy times, so previews are late |

**Where this stops working:** the business may insist that a post must never appear without its card, for example for advertising notices. Then you cannot add it later. Hold *that* type of post in a "pending" state, visible only to its writer, not on the shared workers.

**Edge cases and exceptions:**

- **Fetching a URL for users is a security risk (request forgery).** A link may point to an internal address, or redirect there. It can make your fetcher read internal services. Look up the DNS address first. Refuse private and link-local address ranges after every redirect. Run fetchers in a separate network area.
- **One URL in many shapes.** Tracking parameters, mobile addresses and short links all avoid the cache. Make URLs uniform before caching. Follow redirects once, and store the final URL.
- **A site that blocks robots.** Some sites return a check page instead of page details, and you would cache "Access denied" as the card. Treat a non-200 answer or missing details as "no preview", and remember that only for a short time.

#### Follow-up question and quick answer

> **Follow-up:** The product team says a card that appears two seconds late makes the post look broken. What now?
>
> **Quick answer:** If the URL is already known, draw the card on the phone from cache, which covers most viral links. For new URLs, show a neat placeholder with the website name and the title the user's phone shared. Then swap in the full card. A short placeholder is better than a failed post.

> 🔗 **Go deeper:** [Q55. Nine-second photo post made asynchronous](#perf-m02/h-q55-nine-second-photo-post-made-asynchronous) · [Pattern: Fallback](#dp-resilience/h-pattern-fallback)

### Q481. Twelve business lines handle a slow fraud vendor differently

> **Scenario.** At 10:20 an outside fraud scoring service used by 12 business lines of a banking group slows from 60 ms to 900 ms at p99. Each line built its own fallback: three fail open (allow), five fail closed and refuse good customers, and four just wait. By 10:35 card refusals are up 18%, two online channels are timing out, and the fraud risk on the fail-open lines is unknown. What does the war room decide now, and what group rule for degraded dependencies and risk appetite do you set afterwards?

> **The idea:** What to do when a service is slow is a risk decision. Agree it once, before the incident.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:**

- A fraud-checking service that the whole bank depends on has become slow.
- Each part of the bank reacts differently:
  - some let every payment through without a check
  - some block good customers
  - some make customers wait until their app gives up
- Nobody can say how much fraud risk the bank has right now.

**The everyday analogy:** a jewellery chain sends every expensive item to an outside lab to be checked before sale. When the lab slows down, each of twelve shops decides for itself. Some sell without the check, some refuse all sales, and some keep customers waiting. Head office does not know how many unchecked items left the shops.

Where the analogy stops: jewellery can be called back later. A fraudulent card payment that was approved usually cannot. So the cost of "let it through" arrives within minutes.

#### Architectural answer

**1. Root cause / core challenge**

The technical fault is a slow vendor. The incident is a **management gap**. What to do when the service is slow is a *risk decision*. Engineers made it twelve times, and nobody owns the group's risk appetite (how much risk it accepts). The effect of each choice:

- **Wait:** the vendor's p99 is 900 ms (99% finish within it). A card authorisation may allow only, say, 100 ms for this step (illustrative). So the call runs over, and the whole payment may hit the card scheme's timeout. That explains the two online channels timing out.
- **Fail closed (block):** good customers are declined. An 18% rise in declines is lost income now, and customers who switch cards.
- **Fail open (let through):** no cost from declines, but the risk grows with every payment not scored. It is unknown because nobody recorded which payments skipped scoring.

None of the three is wrong in every case. Each is right for some **mix of amount, channel and customer risk**. That mix is a policy, not code.

**How to prove it:** for each business line, count authorisations by scoring result, per minute:

- scored
- timed out, then approved
- timed out, then declined

That one table turns "unknown risk" into a number.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect the most valuable paths.**

1. **The incident commander asks the group fraud lead (the risk owner on the call) for one temporary policy,** applied to all 12 lines through settings:
   - Small payment, known device, good history: approve using the bank's own rules, and **record every payment not scored** for later review.
   - Larger payment, or new device or new payee: ask for extra proof of identity (step-up authentication) if the channel supports it. If not, decline with a "try again" message.
   - Everyone waits no longer than a fixed scoring timeout, for example 150 ms (illustrative). Nobody waits "until it answers".
2. **Start counting the risk.** The record of unscored payments is sent to the vendor when it recovers. Alerts go to the fraud operations team.
3. **Contact the vendor with proof,** and check whether your contract gives you a second region or address.

**Lasting fix: one standard, many implementations.**

4. **Publish a group standard for when dependencies fail.** Each critical dependency gets a **degradation profile** (what to do when it is slow). It sets the timeout, backup per risk level, recording and re-check. The risk owner signs it, and engineering builds it. Fraud scoring is the first.
5. **Set risk appetite in numbers.** For example, set the maximum unscored money per hour per line. Also set the maximum rise in decline rate before you change level. The risk committee sets these figures (illustrative). When a limit is reached, the backup becomes stricter automatically.
6. **Offer it as a platform feature.** Use a shared scoring library, or a sidecar (a helper next to each app). It enforces the timeout, the backup by level and the record. Then no line can quietly "just wait".
7. **Depend less on the vendor.** Keep your own rules engine or a smaller model ready as the first backup, and test it monthly.

**Management.** The operational risk committee owns the standard. The architecture review board checks every new critical dependency for a signed profile. Measure success with:

- practice exercises each quarter, where all 12 lines behave the same within a minute
- during real incidents, the time until the risk is known

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One group policy | Same risk everywhere, easy to explain | Some lines lose settings tuned to their product |
| Let some through by level, with re-check | Good customers keep paying | Real fraud losses within the accepted limit. Money must be set aside |
| Own backup model kept ready | Better than approving blindly | You must build, run and test a second model |

**Where this stops working:** one line's product may have a very different risk, such as large business payments. Then one limit is wrong. The standard needs limits per product, still signed by the same risk owner, not one number for all.

**Edge cases and exceptions:**

- **Criminals notice "let through" quickly.** They probe for times when checks are skipped. Limit it by amount *and* by number of payments per card. Flag any card whose unscored count jumps.
- **Re-checking cannot undo approved payments.** Re-checking finds fraud after the money moved. It helps to detect, reclaim the money (chargeback) and block the card, not to prevent. Set the risk limit with that in mind.
- **Partly slow.** The vendor may be slow only for some request types, such as large ones. One "healthy or not" flag will change too often or too rarely. So judge health by delay for each request type.

#### Follow-up question and quick answer

> **Follow-up:** The CRO asks why engineers were ever allowed to choose "fail open". What is your answer?
>
> **Quick answer:** Nobody made the choice openly, so the code made it by default. The fix is the signed degradation profile. The CRO's (chief risk officer's) committee chooses the behaviour and its limits. Engineering builds and tests it.

> 🔗 **Go deeper:** [Pattern: Fallback](#dp-resilience/h-pattern-fallback) · [Q58. Fraud model overruns a 40 ms authorisation slice](#perf-m02/h-q58-fraud-model-overruns-a-40-ms-authorisation-slice)

### Q482. Hosted search vendor degrades for twenty brands at once

> **Scenario.** It is 13:00 on a Saturday. A retail group's 20 brands use a hosted shop search service. It gets worse in one region, and search p99 rises from 120 ms to 5 s. About 35% of sales start with a search. No brand has a fallback, because the supplier contract promised high availability. By 13:20 sales are down 25% against the same hour last week. What do you do in the next hour? How do you decide afterwards which fallback, exit option or second supplier is worth paying for?

> **The idea:** A supplier's uptime promise is not a backup plan. Decide what customers see when search is slow.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:**

- Twenty shops in the group all use the same outside search service.
- On a busy Saturday, it has become very slow.
- A third of sales start with a search, so sales have dropped by a quarter.
- No shop has a backup plan, because everyone believed the supplier would never fail.

**The everyday analogy:** a shopping mall has a digital map screen at every entrance, all run by one contractor. On a busy Saturday the screens freeze. Shoppers who came for one thing walk around, give up and leave. No shop kept a printed floor plan, because the contract said the screens never go down.

Where the analogy stops: a printed plan costs very little. A software backup costs engineering time across twenty brands. So you must decide which brands deserve one.

#### Architectural answer

**1. Root cause / core challenge**

First, do the money maths.

- 35% of revenue starts with search.
- Total revenue is down 25%.
- So revenue from search has lost about 25 ÷ 35 = **71%** of its value.

So most search visits are failing, not only slowing. A p99 of 5 s also means many users never see results, because timeouts in the web page and gateway happen first.

The deeper cause is **concentration risk** (too much depends on one thing). Twenty brands share one supplier, one region and no backup. This design decision was made through purchasing.

"High availability" in a contract is a promise about the supplier's service. It usually measures uptime, not speed. It pays back credits that are tiny compared with lost sales.

**How to prove it:** for each brand, compare with last Saturday:

- number of search requests
- searches with no results or timed out
- share of searches that lead to add-to-basket

A test search from another region shows whether the vendor's other regions are healthy.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect the path that earns most.**

1. **Cut the search timeout to about 800 ms** (illustrative) in the web page and gateway. Then pages show without results instead of hanging. Show "browse by category" clearly when search times out.
2. **Ask the vendor to move the group's traffic to a healthy region,** if the contract and product allow it. If you control the address, switch DNS or the app's base URL yourself. First check that the search index in that region is up to date.

**Next 45 minutes: a weaker but useful search.**

3. **Answer the most common searches from cache.** A small set of popular searches covers a large share of traffic (measure your own). Serve the last good results for those from a CDN or cache, with a TTL (expiry) of hours.
4. **Send promotions to category pages.** Homepage banners and search box suggestions point to category lists, which come from your own product database.
5. **Communicate** through the incident commander: one status line per brand, one owner per action, and a review every 15 minutes.

**Afterwards: decide using expected loss, not fear.**

6. **Put a price on the risk per brand.** Expected yearly loss ≈ (search revenue per hour) × (share lost during an incident) × (expected bad hours per year). Take bad hours from the vendor's history and industry data. Label them as estimates.
7. **Compare four options, cheapest first:**

| Option | What it covers | Relative cost |
|---|---|---|
| Timeouts plus cached common searches | Partial results for most traffic | Low: about two weeks of work per brand on shared code |
| Several regions with the same vendor | Faults in one region | Higher licence fee. Tested switch-over |
| Simple own backup search | Vendor-wide faults. Results less relevant | Medium: one platform team for all brands |
| Second supplier, in use | Vendor failure and leaving the contract | High: two indexes, tuning done twice |

8. **Pay for it as a group platform feature,** not 20 brand projects. Build the backup and switch-over guide once and offer it to every brand. Brands with more than a set amount of revenue at risk must use it.
9. **Negotiate the contract with the proof:** speed terms per percentile, moving regions on request, and getting your data out in a usable format so you can leave.

**Management.** The group CTO (head of technology) and CFO (head of finance) decide at the investment meeting, using the expected-loss table. Success means a yearly practice of losing the vendor, where search revenue stays above an agreed share of normal (for example 70%, illustrative).

**3. Key trade-offs**

- **Cached common searches** are cheap. But old stock and prices in saved results can mislead. So show stock on the product card from your own service.
- **A second supplier** removes concentration risk. But result tuning, word lists and promotion rules must be kept the same in both. That is often the real cost.
- **Group rules** stop duplicated work. But small brands may pay more than their risk justifies. Apply the rule by revenue at risk.

**Where this stops working:** the vendor may also run promotions, personal results and recommendations. Then a search backup alone leaves most of the experience broken. The real question is whether those features matter enough to own them. That is a buy-or-build strategy, not an incident fix.

**Edge cases and exceptions:**

- **Switching to an old index.** The healthy region may be minutes or hours behind on product updates. Then you show sold-out items or old prices. The guide should check index freshness per region before switching.
- **Saved results leak personal data.** If the vendor personalises results, a shared cache can show one customer's personal list to everyone. Cache only the non-personal version.
- **Expected-loss maths ignores lost customers.** One bad Saturday can push loyal customers to competitors. Add an estimate for this, labelled as an estimate, so cheaper brands are not left unprotected.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why you cannot just claim the service credits. What do you say?
>
> **Quick answer:** Credits are usually a share of the monthly fee. The loss is a share of Saturday revenue across 20 brands. Show the two numbers side by side. The contract has little power. Your own backup and a way to leave are the real controls.

> 🔗 **Go deeper:** [Q191. Core ledger SaaS with no latency terms](#perf-m04/h-q191-core-ledger-saas-with-no-latency-terms) · [Pattern: Fallback](#dp-resilience/h-pattern-fallback)

### Q483. Scale-out pods trip Key Vault throttling at kick-off

> **Scenario.** At 20:00, as a cup final starts, a social app's live chat service grows from 80 to 500 pods. Each new pod reads 30 secrets from Azure Key Vault at start-up, and Key Vault starts throttling. By 20:04 new pods are crash-looping on secret timeouts, the old 80 pods are overloaded, and chat send p99 is 5 s. What do you do in the next ten minutes? How do you change secret loading so that scaling never needs a Key Vault call per pod?

> **The idea:** Many new pods reading secrets at once can pass the service's limit. Read once and share the copy.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:**

- At the biggest match of the year, the chat service tries to add hundreds of extra servers.
- Each one asks the secrets vault (Azure Key Vault) for 30 passwords as it starts.
- The vault limits how many requests it answers.
- So the new servers fail and restart, and the old ones carry the whole crowd.

**The everyday analogy:** a stadium brings in 420 extra staff at kick-off. Each must collect 30 keys from one key cupboard with one clerk. The clerk can only give out so many keys a minute. Staff who wait too long give up, go to the back of the queue and ask again. The fix is to give each person a ready-made ring of keys before the gates open.

Where the analogy stops: copying keys in software is free. That is exactly why you must still decide who is allowed to have a copy.

#### Architectural answer

**1. Root cause / core challenge**

Do the maths.

- 420 new pods × 30 secrets = **12,600** secret reads at once.
- Microsoft Learn's Key Vault limit for secret reads is **4,000 transactions per 10 seconds per vault per region**.
- There is also a limit for the whole subscription, five times the per-vault limit.
- So even perfectly spread out, this needs about 12,600 ÷ 400 per second ≈ **32 seconds** of the vault's whole capacity.

It is not spread out. Every pod starts at once. It gets 429 errors (too many requests), retries, times out, crashes and restarts.

**Each restart reads all 30 secrets again**. The crash loops multiply the demand while healthy pods wait. Meanwhile the 80 old pods carry six times their planned load, so chat send p99 (99% finish within it) rises to 5 s.

Reading a secret is a Key Vault **data-plane** call (working with data, not managing the vault), and Key Vault limits those per vault. When each pod needs a remote service at start-up, **how fast you can add pods depends on someone else's request limit**.

**How to prove it:**

- Vault measures (`ServiceApiResult` by status code) show 429s starting at 20:00.
- Pod events show restarts with secret-fetch timeouts.
- `SecretGet` count in the vault's audit log follows pod starts × 30, not traffic.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect message sending.**

1. **Slow the adding of pods, so start-ups fit the limit.** Change the autoscaler (HPA) setting `behavior.scaleUp` to add, say, 60 pods per minute (illustrative). That is 60 × 30 = 1,800 reads a minute, far below the vault's 24,000 a minute. It leaves room for retries.
2. **Stop crash loops from reading again.** Raise the start-up probe's failure limit, so pods wait and retry with back-off (longer waits) and jitter (random part) instead of restarting.
3. **Turn off less important chat work** on the 80 old pods: typing signals, read receipts and reaction counts, by feature flag. Message sending then keeps its capacity.

**Lasting fix: load secrets once per cluster, not per pod.**

4. **Copy once, use many times.** One component reads Key Vault and writes a Kubernetes Secret (an object inside the cluster), which pods attach (mount). The Azure App Configuration Kubernetes provider turns Key Vault references into a generated Secret. It has a separate Key Vault refresh time of at least 1 minute. Vault reads then depend on the **refresh time**, not the number of pods: 30 secrets per refresh, whether you run 80 pods or 5,000.
5. **Need fewer secrets.** Replace connection strings (which hold passwords) with Microsoft Entra sign-in using workload identity (an identity for the app), where the target supports it. Thirty secrets often become five.
6. **Protect the copied Secret.** Limit who can read it with namespace RBAC (access rules). Turn on KMS encryption for etcd (the cluster's database). Attach it as files, so a changed secret reaches running pods.
7. **Add pods early for known kick-offs.** Grow to the expected size 20 minutes before a planned event, for example with a time trigger in KEDA (an autoscaling tool). Then the burst happens before the crowd arrives.

```mermaid
flowchart LR
  KV["Key Vault"] -->|"30 reads per refresh"| PROV["Config provider<br/>one per cluster"]
  PROV --> KS["Kubernetes Secret"]
  KS --> P1["Chat pod 1"]
  KS --> P2["Chat pod 2"]
  KS --> PN["Chat pod 500"]
```

**Guardrail.** A scale test starts 500 pods in one minute against a test vault. It fails if any pod reads Key Vault directly. Alert on any 429 from the vault.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Slow, limited adding of pods | Stops crash loops at once | Slower to reach capacity. Combine with adding early |
| One copy per cluster into a Kubernetes Secret | Vault load does not depend on pod count | Secret values are stored in etcd. Needs encryption and strict access |
| Entra sign-in instead of secrets | Fewer secrets, nothing to change regularly | Each target service must support it |

**Where this stops working:** a security policy may forbid secrets in etcd. Then you cannot copy once for the cluster. Instead, cache secrets per node, keep a small read per pod with random start times, and set the speed of adding pods from the vault's limit. Pod count again drives vault load.

**Edge cases and exceptions:**

- **Splitting across several vaults.** This gives more room per vault, but the subscription-wide limit still applies. Count every vault in the subscription before you split.
- **A secret changes during a match.** If it changes while pods are starting, half the pods may have the old value. Use overlapping passwords, so both work for a while.
- **Passing as environment variables.** A Secret used as environment variables never updates in a running pod. Attach it as a file and reload when it changes. Or plan a rolling restart after a change.

#### Follow-up question and quick answer

> **Follow-up:** Why not just ask Microsoft for a higher Key Vault limit?
>
> **Quick answer:** Even with a higher limit, start-up time still depends on pod count and on another service's health. Microsoft Learn itself advises caching secrets, not reading them for each request or instance. Removing the per-pod dependency fixes the real problem, so you can grow without asking anyone.

> 🔗 **Go deeper:** [Q901. Key Vault 429s during a checkout on-sale](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale) · [Azure App Configuration and the Kubernetes provider](#k8s-secrets-config/h-azure-app-configuration-and-the-kubernetes-provider) · [Q465. Six hundred pods fetch one snapshot and crash-loop](#perf-m10/h-q465-six-hundred-pods-fetch-one-snapshot-and-crash-loop)

### Q484. Lagging FX feed turns quotes into rejections

> **Scenario.** At 08:01 a bank's main exchange rate supplier feed falls four seconds behind the market. The pricing engine keeps quoting from it, because the feed is still connected and sending. By 08:06 rejected trades have risen from 0.5% to 22%, as clients trade on prices that have already moved. A second supplier feed is available but needs a manual switch. What do you do right now, and how do you detect old feed data and switch automatically afterwards?

> **The idea:** A connected feed can still be sending old prices. Check how old the data is, not only the connection.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:**

- The bank's currency prices (FX, foreign exchange) come from an outside data feed.
- That feed is now four seconds old.
- The bank keeps showing those prices, and clients try to trade on them.
- More than a fifth of trades are rejected, because the real price has already moved.
- A backup feed exists, but a person has to switch to it.

**The everyday analogy:** a money-exchange counter at an airport gets its rates by phone from head office. The line works and the clerk keeps changing the numbers. But each update is a few seconds old by the time it goes up. On a quiet day nobody notices. When rates jump, travellers keep choosing a rate the till then refuses.

Where the analogy stops: the clerk can glance at a news screen to spot a delay. A pricing system notices only if you build that second check into it.

#### Architectural answer

**1. Root cause / core challenge**

The health check measures the **connection and the rate of price updates (ticks)**, not how **fresh** they are. A feed that is connected and sending, but four seconds behind, looks perfectly healthy. This is the classic "alive but wrong" failure.

The rejections follow from simple maths.

- A trade is accepted only if the live price is close enough to the quoted price (within a tolerance).
- At a busy 08:00 opening, say prices move 0.5 pips (tiny price units) a second (illustrative).
- With a 4 s delay, quotes are then about 2 pips wrong.
- With a tolerance of 1 pip (illustrative), most trades in moving currency pairs fail.
- Trades in quiet pairs still pass.

That is why it is 22% and not 100%.

Each rejection also costs more than one trade. Clients retry, which adds load, and some go to another bank.

**How to prove it:**

- For each tick, compare the time the vendor stamped on it with the time you received it. The gap jumps from milliseconds to about 4 s at 08:01.
- Compare each pair's mid-price (middle of buy and sell) on the main feed with the backup feed. They move apart in the direction the market is moving.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect trade quality.**

1. **Switch to the backup feed now.** It is the cheapest safe action, and the rejection rate shows the cost of waiting. The head of the trading desk (the decision owner on the incident call) approves. The switch takes seconds.
2. **If you cannot switch at once,** widen spreads (the gap between buy and sell price) and keep quotes valid for less time on the most jumpy pairs. Or stop streaming their prices and quote only when asked.
3. **Tell clients briefly** through the sales desk: the rejections were caused by an old price feed, and pricing is fixed.

**Lasting fix: choose between feeds based on freshness.**

4. **Measure how old the data is, for each pair, all the time.** Combine three signals:
   - **Age:** time received minus time stamped by the source. Clocks must be in step for this to mean anything.
   - **Difference:** main mid-price and backup mid-price differ by more than a limit for longer than a short time.
   - **Movement:** a pair sends ticks but its price stays the same while the other feed's price moves.
5. **Switch automatically, per pair.** The feed program uses the fresher source for each pair. If both are old, it marks the pair **unpriceable** and stops quoting it, rather than quoting old prices.
6. **Add a delay before switching (hysteresis).** Switch after the data has been old for, say, 500 ms. Switch back only after the main feed has been healthy for some minutes (both illustrative). This stops jumping back and forth.
7. **Let each quote carry its age.** The trade system checks the source age of the quote. It rejects or re-prices on the bank's side before the client's trade fails.

**Guardrail.** Alert on the age of each pair's data at p99 (99% are below it), not on connection status. A weekly test replays a recorded feed with added delay. It checks that the switch happens within the target time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Automatic switch per pair | Seconds instead of minutes | May switch on a false alarm. Needs a delay before switching |
| Stop quoting old pairs | No wrong prices shown | Lost trades in those pairs while stopped |
| Two vendors always running | A live source to compare with | A second licence and feed equipment |

**Where this stops working:** both vendors may get prices from the same original source. Then they fall behind together, and the difference signal never fires. You need a separate reference to measure against, such as prices you can actually trade at from your own liquidity providers (firms that supply prices).

**Edge cases and exceptions:**

- **Wrong clocks make a feed look old.** If your servers' clocks are one second off, every age is one second off. Monitor the clock difference. When it is too big, stop using age and use the difference signal.
- **Quiet markets look old.** In quiet hours a pair may really not move for seconds. Use the age signal for "is it late". Use the movement signal only when the other feed *is* moving.
- **Switching changes open quotes.** Clients holding a quote from the old feed may see a jump. End open quotes at the switch and send new ones.

#### Follow-up question and quick answer

> **Follow-up:** Why not average the two feeds all the time, instead of choosing one?
>
> **Quick answer:** Averaging hides old data instead of removing it. A price 4 s old still pulls the average into the past. Choose the fresher source for each pair, and use the other one only to check it.

> 🔗 **Go deeper:** [4. The market data staleness guard](#fin-trading-anatomy/h-4-the-market-data-staleness-guard) · [Q82. Stale FX rates outlive a 30-second quote window](#perf-m02/h-q82-stale-fx-rates-outlive-a-30-second-quote-window)

### Q485. Provider status page stays green while writes slow sixfold

> **Scenario.** At 09:40 the managed database service in a retail group's main cloud region shows write p99 six times higher than normal for 30 teams. The provider's status page stays green until 10:25. Each team opens its own support ticket, and nobody has the authority or the proof to move to the second region. By 10:15 order intake runs at half speed. What do you do in the war room now? What health signals and rules for leaving a region do you agree for the group afterwards?

> **The idea:** A provider's public status page can stay green during a partial fault. Use your own signals and agreed rules to act.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:**

- The cloud database that 30 teams use now saves data much more slowly.
- The provider's public page still says everything is fine.
- Each team talks to support on its own.
- Nobody is allowed to move to the backup region.
- Orders are coming in at half speed.

**The everyday analogy:** a highway sign says "no delays" while traffic crawls. Every driver phones the road authority separately. Nobody is allowed to open the other route, because the sign still says the road is fine.

Where the analogy stops: drivers can see the jam themselves. Teams in a war room see it only if someone puts thirty dashboards into one view.

#### Architectural answer

**1. Root cause / core challenge**

Three gaps turned a provider fault into a 45-minute business outage.

- **The wrong health signal.** Microsoft Learn says the Azure status page is a global view, useful for **widespread** incidents. It recommends **Service Health** (made for your subscriptions) and **Resource Health** (for each resource) instead. A partial slowdown that affects only some customers may not reach the public page quickly.
- **No combined proof.** Thirty support tickets look like thirty small problems to the provider. None of them shows a region-wide pattern.
- **No right to decide.** Nobody had agreed when to move to the other region or who decides, so nobody could act.

Why half speed? Order capture uses a fixed group (pool) of database connections.

- Orders per second ≈ connections ÷ time per write.
- With 200 connections (illustrative) and an average write of 10 ms, the maximum is 20,000 writes a second.
- If the *average* write time doubles while p99 (99% finish within it) rises sixfold, the maximum halves to 10,000.

**How to prove it:** one chart for the whole group showing write p99 for all 30 teams' databases, by region. Thirty lines rising together at 09:40 is proof of a regional problem, not 30 local bugs.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect order taking.**

1. **Declare one group incident with one commander (leader).** Join the 30 tickets into one, attach the combined chart, and raise it at the highest support level.
2. **Protect the money path.** Stop less important writes on the shared database. Analytics events, wish lists and recommendation updates go to a queue. Then order capture gets more of the reduced write capacity.
3. **Decide about moving order capture first.** The commander, with authority given by the group CTO (head of technology), checks draft rules:
   - Is the whole region affected?
   - Is the damage above the limit?
   - Is the backup region ready?

   Azure SQL Database failover groups (a set of databases that switch together) offer two ways. A planned **failover** copies all data first and loses nothing, but the main database must be reachable. A **forced failover** can lose recent writes. Here the main database is slow but reachable, so a planned failover is safer.

**Lasting fix: agreed signals and rules.**

4. **Health signals.** Set Service Health and Resource Health alerts on every important subscription. Add your own signal across teams: write p99 per region for all teams' databases. Your own signal usually fires first.
5. **Rules for moving, approved in advance.** For example (illustrative numbers):
   - order capture is below 70% of forecast for 10 minutes, *and*
   - three or more teams show it in one region, *and*
   - the backup region is healthy.

   When all are true, the incident commander may move without more approval.
6. **You control the failover.** Microsoft Learn recommends customer-managed failover groups. A failover managed by Microsoft covers only widespread outages and waits at least one hour. That is too slow for order capture.
7. **Pay for the backup region to carry real load.** Practise each quarter, and include the app servers, not only the database.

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

**Management.** The resilience group (planning for failures) owns the rules. Each business service names its moving order and owner. Measure success by time to decide in practice runs, and by "minutes from first signal to group incident".

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Rules agreed in advance | Decide in minutes, not hours | Sometimes you move for a fault that would have cleared |
| Planned failover | No data loss | Needs the main database to be reachable. Slower than forced |
| Paid backup region, ready | Real capacity on the day | Ongoing cost of the second region |

**Where this stops working:** the backup region may share the cause. For example, a global management fault, or a bad provider release sent to both regions. Then moving only moves the problem. The backup plan is to work at reduced level in the same region. Queue orders locally and save them when writes recover.

**Edge cases and exceptions:**

- **Moving only part splits the data.** Moving order capture but not stock or payments adds trips between regions and can slow things more. Put databases that change together into the same failover group and move them together.
- **DNS caching delays the switch.** Failover group addresses change in DNS. But apps that keep DNS records longer than their lifetime still talk to the old region. Check connection pools and DNS settings in practice runs.
- **Moving back has its own risk.** Going back needs the same rules and a quiet time, not "as soon as the status page turns green".

#### Follow-up question and quick answer

> **Follow-up:** The provider fixes it at 10:40. Was it a mistake to move away at 10:00?
>
> **Quick answer:** Judge the decision by what was known then, not by what you know now. If the rules were met and order capture recovered, it was right, even if the fault cleared soon after. Change the rules if moves are frequent and short, not after one case.

> 🔗 **Go deeper:** [A region-evacuation runbook (outline)](#sd-multi-region/h-a-region-evacuation-runbook-outline) · [Q181. Region evacuation capacity that was never funded](#perf-m04/h-q181-region-evacuation-capacity-that-was-never-funded)

> **Mini-challenge:** It is Saturday, 10:15. A banking group's five brands use one identity-check vendor to open accounts. It has slowed from 200 ms to 8 s. Two brands share one API worker pool of 250 (illustrative) between account opening and login, with 40 identity checks a second. Their logins are timing out. Of the other brands, one rejects every application, two wait, and one opens accounts without checks. Each brand lead wants their choice to become the group's. What do you order now, and what do you set up?

<details><summary>Answer</summary>

Little's law explains the logins.

- Workers held = rate × time.
- Before: 40 × 0.2 = 8.
- Now: 40 × 8 = 320.
- That is more than the whole pool of 250.
- So login requests wait for a worker that never becomes free.

First order: give identity checks their own small separate pool (bulkhead), say 20 workers, with a 1-second timeout. Login then gets its pool back.

Then the applications. What to do when the check fails is a risk decision. So the incident commander asks the risk owner on duty.

- Opening accounts without checks has the highest financial-crime risk.
- A safer temporary choice is to accept applications as "pending check" and check them when the vendor recovers.
- Count applications by result every minute, so the risk becomes a number.

Afterwards, set up:

- a group standard for failing dependencies, signed by the risk owner for each product level
- a required separate pool for every vendor call
- a second vendor, or a "queue and check later" path, for new accounts

See [Q478](#perf-m10/h-q478-tax-calculation-vendor-slows-every-checkout-to-30-seconds), [Q479](#perf-m10/h-q479-payee-name-check-slowdown-spreads-to-balance-views) and [Q481](#perf-m10/h-q481-twelve-business-lines-handle-a-slow-fraud-vendor-differently).

</details>

## Release-day and migration regressions (Q486–Q493)

### Q486. Offline index build blocks order inserts at release

> **Scenario.** At 10:00 a shop's release runs a database change that adds an index to its orders table of 400 million rows in Azure SQL Database. The index is built offline (the table is locked). By 10:02 order inserts queue behind the change's lock, and by 10:06 30% of checkouts fail. The change is 40% done, and cancelling it means a rollback of unknown length. What do you do in the next five minutes, and what rules for changing busy tables do you set afterwards?

> **The idea:** Some database changes lock the table while they run. Stop the change safely, then use a method that stays online.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:**

- A normal software release tried to add a new index (look-up list) to the biggest table in the shop's database.
- It did this in a way that blocks new orders until it finishes.
- A third of checkouts are failing.
- The job is less than half done, and the team fears that stopping it will take even longer.

**The everyday analogy:** the city repaints lines on a busy road by closing all lanes at rush hour, instead of one lane at a time at night. The painters are less than halfway, and drivers are stuck. The crew worries that before they remove the cones, they must scrape off the wet paint.

Where the analogy stops: on this road, modern "scraping" is almost instant. The fear of a long undo comes from how older databases behaved.

#### Architectural answer

**1. Root cause / core challenge**

The lock is documented behaviour. Microsoft Learn's `CREATE INDEX` page says this. An **offline** build of a **nonclustered** index (a separate look-up list) takes a **shared (S) lock** on the table for the whole operation.

Reads continue, but inserts, updates and deletes wait. (An offline build of a clustered index, which orders the table itself, blocks reads too. It takes a schema lock.) So every order insert waits behind the migration (database change), and checkouts fail when they time out.

Now the decision. It is 40% done after about 6 minutes. A straight-line guess says 9 more minutes. But index builds do not move in a straight line, and the sorting and final steps can take longer. Waiting means 30% of checkouts failing for 9 minutes or more.

The fear of a long rollback (undo) is out of date for this platform. Microsoft Learn says **accelerated database recovery (ADR) is always on in Azure SQL Database**. With ADR, rollback is **instantaneous**, however long the transaction ran. So cancelling is the fast and predictable choice.

**How to prove it:**

- `sys.dm_exec_requests` shows inserts whose `blocking_session_id` is the migration's session, with a lock wait type.
- `sys.dm_tran_locks` shows the S lock on the orders table.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect checkout.**

1. **Stop the migration's session now** (`KILL <spid>`). With ADR the rollback is almost instant and the S lock is freed. Waiting inserts clear within seconds.
2. **Watch it clear.** Queued inserts and client retries arrive together. Check that order-insert time returns to normal and connection pools recover.
3. **Hold the release.** App code that expects the new index works without it, only slower for the new query. If it depends on the index, roll the app back.

**Lasting fix: database changes that never block writes.**

4. **Build the index online (while the table stays in use) and resumable (can be paused):**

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

   Online builds hold only short locks at the start and end. With `WAIT_AT_LOW_PRIORITY` and `ABORT_AFTER_WAIT = SELF`, the build gives up instead of blocking orders while it waits for those locks. A resumable build can be paused at busy times and continued later.

5. **Make online the default for the database.** The database setting `ELEVATE_ONLINE = FAIL_UNSUPPORTED` makes index operations run online when possible. If not possible, they fail instead of silently running offline.
6. **Keep database changes separate from releases.** Use "expand and contract" (add the new thing first, remove the old later). Add the index days before the code that needs it, at a quiet time, through its own pipeline.
7. **Practise on data as big as production.** Time every change on a recent copy of the 400-million-row table. Record how long it takes, how much log it writes, and growth of the version store (where old row versions are kept).

**Guardrail.** A pipeline check rejects any table change on a table marked "hot" unless it has `ONLINE = ON` and a lock-wait setting. The change session uses a short `LOCK_TIMEOUT`, so it fails quickly instead of making writers wait.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Stop and retry online | Checkout back in seconds | The index arrives later |
| Online and resumable builds | No long blocking of writes | Slower build. Extra space and higher cost for inserts and updates during it |
| Database changes separate from releases | Database risk is not on release day | Changes take two steps and more coordination |

**Where this stops working:** some operations cannot run online. For example, indexes on some large-object columns (very big values), or operations that Microsoft Learn lists as excluded. For those, be honest: use a planned maintenance window, or build a new table beside the old one and switch to it. Do not pretend the change is online.

**Edge cases and exceptions:**

- **Online builds still need space.** Microsoft Learn warns that they need extra space for the new index. With ADR, the version store can also grow a lot during the build. Check free space first, or the build fails halfway at a worse time.
- **A paused resumable index costs writes.** While paused, every insert updates both the old structures and the half-built index. Do not leave it paused during a sale.
- **The killed session holds locks until it ends.** The migration tool may run everything inside one larger transaction. Then stopping one statement may not free everything. Kill the session, not the statement, and check that the lock is gone.

#### Follow-up question and quick answer

> **Follow-up:** The job is 40% done. Why not just let it finish?
>
> **Quick answer:** You cannot know how much time is left, and every minute costs 30% of checkouts. With ADR, the cost of cancelling is known and very small. Take the limited loss, not the unlimited one. Then build the index online at a quiet time.

> 🔗 **Go deeper:** [Online index operations in SQL Server and Azure SQL](#db-schema-migrations/h-online-index-operations-in-sql-server-and-azure-sql) · [Q210. Twenty-three indexes cap flash-sale order inserts](#perf-m05/h-q210-twenty-three-indexes-cap-flash-sale-order-inserts)

### Q487. Five percent fraud model rollout goes to everyone

> **Scenario.** At 14:00 a card company pushes a setting change meant to send 5% of authorisations to a new fraud model. A percentage was read as a fraction, so 100% of traffic moves. The new model's p99 is 70 ms against the old model's 25 ms. By 14:03 end-to-end authorisation p99 is close to the scheme timeout, with 4% of authorisations refused. What do you do in the next two minutes? How do you make settings changes and gradual rollout safe afterwards?

> **The idea:** A wrong unit in a setting can send all traffic to a new version. Treat settings like releases, in small steps.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:**

- The team meant to try a new fraud check on one payment in twenty.
- A setting was read wrongly, so every card payment went to the new check.
- The new check is slower.
- Payments are now close to the card network's time limit, and some customers' cards are declined.

**The everyday analogy:** a recipe says "5" of chilli, meaning 5 grams. The new cook reads it as 5 tablespoons. The whole pot goes to every table, instead of one tasting bowl. The fix now is to stop serving the pot, not to rewrite the recipe.

Where the analogy stops: a kitchen can taste before serving. This change had no tasting step, which is the real lesson.

#### Architectural answer

**1. Root cause / core challenge**

Two things went wrong. Both are problems of system design, not one person's mistake.

- **A unit mix-up with no check.** One part wrote `5` meaning 5%. Another read it as a fraction, where any value of 1 or more means "everything". Nothing checked the range or the unit. For comparison, the `Microsoft.Percentage` feature filter in Azure App Configuration expects a `Value` from 0 to 100. So the same number means different things in different tools.
- **No step-by-step release for settings.** Code changes go through canaries (release to a small share first). This setting change went to all servers at once.

The delay maths:

- The new model's p99 (99% finish within it) is higher by 70 − 25 = **45 ms**.
- Worse, the model was sized for 5% of traffic but got 100%, **20 times** its planned load.
- So its queues grow, and its real delay is probably above 70 ms.

Say the payment path had 60 ms of spare time below the card scheme's timeout (illustrative). Then the new model used almost all of it. Requests that pass the timeout are declined or approved by stand-in.

**How to prove it:**

- the settings change log shows the change at 14:00
- traffic-split measures show 100% on the new model from that minute
- trace spans (timed steps) for the fraud call match the rise in total p99

**2. Production architectural fix**

**First 15 minutes, starting with the first two: make it stable and protect authorisations.**

1. **Switch routing back to the old model.** Use the kill switch (an instant off switch) or set the setting back to 0. Do not redeploy code: a setting spreads in seconds, a deployment takes minutes. If your settings store keeps the previous version, restoring it is the fastest way.
2. **Confirm recovery** with two signals: 100% of traffic on the old model, and authorisation p99 back under target.

**Lasting fix: safe settings and release in stages.**

3. **Settings with a type and a unit.** Name it `newModelTrafficPercent` and allow only whole numbers 0 to 100, or `newModelFraction` from 0 to 1. Never a bare number. A check in the pipeline rejects values outside the range.
4. **Treat a setting change like a release.** It goes through the same pipeline as code: review, checks, then release to one region or group before the rest.
5. **Increase in steps with automatic stop.** Use a targeting or percentage feature filter to move 1%, then 5%, 25%, 50%, 100%, waiting at each step. A controller watches authorisation p99 and decline rate. It goes back automatically if either passes its limit.
6. **Shadow first.** Run the new model on a copy of traffic before it decides anything. This measures its delay at full load and sizes it for 100% before any step.
7. **Capacity for each step.** Grow the new model for the *next* step's traffic before you move to it.

**Guardrail.** A test before production repeats the settings change on a test system. It checks that the real traffic share matches the planned percentage, within a small margin.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Kill switch in settings | Back in seconds | One more path to test and protect |
| Steps with automatic stop | Bad changes reach few customers | Slower releases. Needs reliable signals |
| Shadow traffic | Real delay data before customers see it | Every payment scored twice during the test |

**Where this stops working:** the change may be a new data format, not a routing percentage. Then switching back may not be enough, because the old model may not accept data written in the new format. You need "expand and contract": both versions accept both formats until the release is complete.

**Edge cases and exceptions:**

- **Random routing breaks consistency for a customer.** If each payment is routed at random, one customer is scored by both models in the same minute. That confuses fraud rules that look at sequences. Route by a stable hash of the card or customer.
- **Saved settings delay the fix.** If services keep settings for five minutes, the kill switch takes five minutes. Keep the refresh time for safety switches short, or push changes.
- **Going back can also be wrong.** If the old model was retired or made smaller during the change, going back sends 100% to servers sized for 0%. Keep the old model at full size until the release is complete.

#### Follow-up question and quick answer

> **Follow-up:** Who approves a settings change to a fraud model: engineering or the risk team?
>
> **Quick answer:** Both, in different ways. The risk owner approves the release plan: the steps, limits and stop rules. The engineering pipeline enforces it automatically. Then no one person's reading of a number can move all traffic at once.

> 🔗 **Go deeper:** [Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves) · [Q104. Black Friday kill switches nobody has tested](#perf-m02/h-q104-black-friday-kill-switches-nobody-has-tested) · [Q306. Canary judge passes an 18 percent CPU regression](#perf-m06/h-q306-canary-judge-passes-an-18-percent-cpu-regression)

### Q488. CDN cutover drops the image hit ratio to 40 percent

> **Scenario.** At 06:00 a social media group moves the third of eight sites from an old CDN to Azure Front Door, as part of a merging programme. The caching rules were copied by hand, and the new rules include every query string in the cache key. By 08:00 the image hit ratio has fallen from 92% to 40%, origin CPU is 90% and image p99 has tripled for that site. What do you do this morning, and what checks must every later wave pass before switching?

> **The idea:** A new cache key rule can turn one file into thousands of copies. Test it with real addresses first.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:**

- One of the group's websites moved its picture delivery to a new content network (CDN) this morning.
- A setting that was copied by hand makes the network treat the same picture as a different one when the web address has extra tracking text.
- So it keeps fetching pictures from the group's own servers (the origin).
- Those servers are now overloaded, and pictures load slowly.

**The everyday analogy:** a copy shop keeps one master copy of each popular leaflet. A new assistant files masters under the customer's name as well as the leaflet title. So every customer gets a new copy from the printer upstairs, and the printer overheats.

Where the analogy stops: a shop notices within minutes. A CDN's hit ratio falls silently unless the move must pass a check on it.

#### Architectural answer

**1. Root cause / core challenge**

Front Door's **Use Query String** behaviour treats every different URL, including its query string (the text after `?`), as a separate cached file. Picture URLs on social sites carry tracking details, share IDs and cache-busters (text added to avoid caching). So one picture has thousands of cache keys. Most requests miss.

The load maths:

- At a 92% hit ratio (share answered by the CDN), 8% of requests reach the origin.
- At 40%, 60% reach it.
- That is 60 ÷ 8 = **7.5 times** more origin requests, which explains 90% CPU.

Picture p99 (99% finish within it) triples because misses take the origin's time, and the origin is queueing.

The old CDN probably ignored query strings for pictures, or used only a few named ones such as width and format. The hand copy missed that meaning.

**How to prove it:**

- The Front Door access log shows the cache status for each request.
- Group misses by path without the query string. The same few thousand picture paths appear with many different query strings.
- Front Door's **Byte Hit Ratio** and **Origin Request Count** measures show a sudden change at 06:00.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect picture delivery.**

1. **Fix the cache key on the picture route now.** Set query string caching to **Include Specified Query Strings**. List only the parameters that change the picture (for example `w` and `fmt`). If none change it, use **Ignore Query String**. Microsoft Learn says Rules Engine cache settings always override the route, so check rule sets too.
2. **Protect the origin while the cache fills again.** Add origin servers for a while. If needed, limit how fast small pictures (thumbnails) are recreated, so original pictures stay fast.
3. **Do not purge (empty the cache).** The new cache key starts filling at once. A purge only adds misses.

**Lasting fix: tests that waves 4 to 8 must pass.**

4. **Create the rules by script, not by hand.** Export the old CDN's rules and convert them with a reviewed script into Bicep (Azure setup code). Compare the result with a file that states what you want: for each route, the cache key parameters, lifetimes and compression.
5. **Replay real URLs before moving.** Take a day of the old CDN's access logs and run them through the new key logic. Count different cache keys per file. To pass, the number of keys must be within, say, 5% of the old CDN's (illustrative).
6. **Move traffic slowly.** First move a small share of users using weighted DNS. Compare hit ratio and origin requests between the two CDNs for 24 hours, then finish the move.
7. **Pass on results.** Each wave must keep Byte Hit Ratio within 2 points of the old level. Origin requests must stay within 20% (illustrative). Both must hold for a full busy day before the next wave.

**Management.** The programme board for the CDN merge owns this check. A wave cannot start until the one before passes. A failed check pauses the whole programme, not only that site.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Include only named parameters | Few keys per picture. High hit ratio | A new picture parameter needs a rule change |
| Rules created from the old export | Fewer copying errors | A conversion script to build and review |
| Slow DNS move | Problems found on a small share | Pay for two CDNs while they overlap |

**Where this stops working:** pictures may really be personal through the query string, such as a watermark per user. Then a high hit ratio is impossible. Move the personal part to a separate route or to the app, and keep the shared picture path cacheable.

**Edge cases and exceptions:**

- **Ignoring a parameter that matters.** If `w` changes the picture width and you ignore it, users get the wrong size from the cache. List which parameters change the file before you choose Ignore.
- **Each edge site has its own cache.** Microsoft Learn says each Front Door edge site manages its own cache. So the hit ratio recovers at different speeds by region. Expect a few hours before world totals settle.
- **Origin cache headers.** Answers marked `private` or `no-store` are never cached, even with rules that override caching. Check origin headers as part of the replay.

#### Follow-up question and quick answer

> **Follow-up:** Wave 3 cost a whole morning. Should the programme stop all the remaining waves?
>
> **Quick answer:** Pause until the tests exist and wave 3 passes them, then continue. The cause was a missing process step, not Front Door. So fixing the process costs less than delaying the savings from merging.

> 🔗 **Go deeper:** [Q86. Personalisation drops the edge hit ratio to 31 percent](#perf-m02/h-q86-personalisation-drops-the-edge-hit-ratio-to-31-percent) · [Q107. Three CDNs and fourteen sites with uneven hits](#perf-m03/h-q107-three-cdns-and-fourteen-sites-with-uneven-hits) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

### Q489. Downstream polling swamps the new core on day one

> **Scenario.** A bank moves 2 million accounts from its mainframe to a new cloud core-banking platform. At 08:30 on the first Monday after, API load on the new core is five times the forecast. About 140 systems used to read a nightly mainframe file. They now call the API every minute instead. By 09:10, payment posting is 25 minutes behind. What do you do this morning? How should the migration programme have listed and controlled these users of data before switching?

> **The idea:** A system that changes may still have many readers with old habits. Know who reads it, and how often.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:**

- Over the weekend, the bank moved its accounts to a new system.
- More than a hundred other internal systems used to get one file every night.
- Now each of them asks the new system for updates every minute.
- The new system is so busy answering that customers' payments take 25 minutes to appear.

**The everyday analogy:** a bakery used to make one delivery each night to 140 cafés. After moving to a new kitchen, it stops the deliveries. So every café phones every minute to ask "anything new?" The bakers spend the morning on the phone instead of baking.

Where the analogy stops: the bakery can see who is calling. In a system move, nobody may know who those 140 callers are until they arrive.

#### Architectural answer

**1. Root cause / core challenge**

The move brought the **data** but not the **agreement on how others use it**. A nightly extract (data file) is one big read. Asking every minute (polling) turns it into non-stop load, and the cost depends on what each request does.

As an illustration, say a typical user of the data pages through changed accounts or transactions, 1,000 per page, about 20 pages each time:

- 140 users × 20 calls = 2,800 calls a minute at the low end.
- A few that page through **all 2 million accounts** each time make 2,000 calls per request each. They cause most of the load.

The second problem is **shared capacity**. Payment posting (recording) and read APIs share the core's computing power or database. Reads push posting aside, so posting is 25 minutes behind, although posting traffic did not change.

**How to prove it:**

- API gateway logs grouped by caller identity and operation show a few callers making most calls.
- The core's measures show the age of the posting queue rising as read numbers rise.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect payment posting.**

1. **Limit the pollers at the gateway.** With Azure API Management in front, apply `rate-limit-by-key` for each caller identity. Give generous limits to callers that serve customers and tight limits to back-office checking (illustrative levels). Posting traffic is not limited.
2. **Keep capacity for posting.** If the core supports priorities or separate pools, put posting first. If not, add more read servers.
3. **Bring back the old method for a while.** Some systems only ever needed the nightly file. Create a daily or hourly file for them from the new core, and ask their owners to stop polling. The programme's incident lead calls the ten biggest callers directly.

**Lasting fix: manage how data is used.**

4. **Send changes as events.** Publish account and transaction changes as events to a streaming platform. They come from change data capture (reading database changes) or the core's own event feed. Systems subscribe instead of asking.
5. **A separate store for reading.** Serve heavy readers from a copy of the database fed by those events. Then reads never touch the posting path.
6. **Agreements with users of the data.** Each one registers its identity, purpose, data needed, how fresh it must be and expected call rate. API Management "products" enforce a limit for each agreement.

```mermaid
flowchart LR
  CORE["New core<br/>posting first"] --> CDC["Change events"]
  CDC --> EH["Event Hubs"]
  EH --> ODS["Read store<br/>for queries"]
  EH --> SUB["Subscribers<br/>near real time"]
  ODS --> APIM["API Management<br/>quota per consumer"]
  APIM --> DS["140 downstream systems"]
```

**What the programme should have done before the move.**

- List every system that used the mainframe file: which files, which fields, how often, and who owns it.
- Group each by how fresh its data must be.
- Agree its new method, and include its expected load in the speed test.

The condition for going live: every known user has moved to events or files, or accepted a limit.

**Management.** The migration design authority (approval group) owns the list of users. The CIO's change board blocks the move until the list is complete. Measure success with day-one load within 20% of forecast (illustrative) and no unknown callers in gateway logs.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Limits per caller | Posting protected today | Some other systems get older data |
| Events instead of polling | Load grows with changes, not with callers | Callers must be rebuilt to subscribe |
| Separate read store | Reads kept away from posting | Another copy of data. The copy lags and must be managed |

**Where this stops working:** some users need exactly current data, such as a live balance check before a payment. A copy that catches up later (eventually consistent) is wrong for them. They call the core directly, within a small, protected limit.

**Edge cases and exceptions:**

- **Unknown callers with shared logins.** If several systems use one identity, per-caller limits cannot separate them. Give each its own identity before you set limits.
- **Polling at the start of the minute.** Many schedulers start at `:00`, so load arrives in spikes. Add jitter (random delay) to schedules, or set limits per second.
- **Replay floods.** A system that falls behind and replays a day of events can flood the read store. Give replays a separate, lower-priority route.

#### Follow-up question and quick answer

> **Follow-up:** A business area says its system needs data every minute. How do you decide?
>
> **Quick answer:** Ask what decision changes if the data is fresher. If it is a live customer journey, give it events or a protected direct limit. If it is reporting, an hourly file is enough. The agreement records the answer and who signed it.

> 🔗 **Go deeper:** [Q297. Aggregator polling is 70 percent of open-banking traffic](#perf-m06/h-q297-aggregator-polling-is-70-percent-of-open-banking-traffic) · [Q154. Offloading balance enquiries from the mainframe](#perf-m03/h-q154-offloading-balance-enquiries-from-the-mainframe) · [Step 6: the cutover runbook](#db-cloud-migrations/h-step-6-the-cutover-runbook)

### Q490. Debug logging left on triples checkout latency

> **Scenario.** At 11:00 a shop releases a checkout change that by mistake sets one module's log level to debug. By 11:20 log volume is 30 times normal, the logging agent uses two cores on every node, log storage cost rises by the hour. Checkout p99 has gone from 300 ms to 900 ms. All functional tests passed. What do you do now, and what logging rules and release checks do you add so a log level change cannot hurt speed or the bill again?

> **The idea:** Writing log lines costs time and CPU in the request. Very detailed logging should be limited and switch itself off.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:**

- One setting in the new release made the checkout code record almost every step it takes (debug logging).
- Writing all these records slows each purchase.
- The program that collects them uses up the servers' processing power.
- The bill for storing them grows every hour.
- Nothing is "broken", so the tests that check whether checkout works all passed.

**The everyday analogy:** at a busy pharmacy, a new rule says the pharmacist must write down every customer's whole conversation before serving the next one. The medicines are still correct, but the queue is three times longer. The clerk who files the books in the back room now needs two extra desks.

Where the analogy stops: the pharmacist can see the books piling up. Software cannot tell that its own logging is slowing it, so nothing reduces the writing by itself.

#### Architectural answer

**1. Root cause / core challenge**

A log line (one recorded message) is not free. Debug logging costs checkout in three places at once:

1. **In the request's thread.** Each debug call builds a message, collects extra context and creates text objects. At 30 times the volume, this adds CPU and memory clean-up work to every checkout request.
2. **In the logger's queue.** The .NET console logger writes through a queue in memory. Microsoft Learn documents that `QueueFullMode` is `Wait` by default. So when the output (stdout) cannot drain fast enough, the request thread **waits** until there is room. A logging setting becomes a lock on the busiest code.
3. **On the node (server).** The container system writes stdout to files. The `ama-logs` agent (the log collector) reads, processes and sends them. Two cores per node for the agent mean two fewer cores for checkout pods on the same node. This causes CPU throttling (holding back) and longer CPU queues.

p99 (99% finish within it) tripled because waiting and throttling happen in bursts. The unlucky requests hit a full queue or a throttled period.

**How to prove it:**

- In checkout traces after 11:00, look for time not inside any outgoing call (local work and waiting).
- Compare p99 with `container_cpu_cfs_throttled_periods_total` on checkout pods and with `ama-logs` CPU.
- `ContainerLogV2` has a `LogLevel` column, so count lines by container and level.

```kusto
// shape only - check the current docs
ContainerLogV2
| where TimeGenerated > ago(3h)
| summarize lines = count() by bin(TimeGenerated, 5m), ContainerName, LogLevel
| order by lines desc
```

**Worked example:**

- Say checkout normally sends 40 GB of logs a day (illustrative).
- 30 times that is 1.2 TB a day, about 50 GB an hour.
- So every hour you wait costs more than a normal day.
- For delay, 600 ms of each slow request (900 − 300) is waiting and throttling caused by logging.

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

**First 15 minutes: make it stable and protect checkout.**

1. **Put the log level back, by the fastest safe way.** Levels may load from a source that reloads while running (App Configuration, a reloaded ConfigMap). If so, set the module back to `Information`. If not, **roll back the release**.
2. **Watch checkout p99 and agent CPU recover.** If p99 does not fall after log volume falls, there is a second cause, so keep the incident open.
3. **Stop the cost without losing sight.** Do not use a daily data limit on the whole workspace: it would also stop logs and alerts you need. If the rollback is slow, filter the noisy pods using annotations (tags on pods). Or use an ingestion-time transformation (a filter before storing) that removes `DEBUG` rows (check the current docs for your table).

**Lasting fix.**

4. **Remove the waiting.** This applies to logs that are not for audit. Set the console logger to drop messages when the queue is full (`QueueFullMode = DropWrite`), and count the dropped lines. Use source-generated `LoggerMessage` methods, so turned-off levels cost almost nothing.
5. **Make debug a limited, temporary switch.** Turn on debug only through a feature flag (an on/off switch) for one pod, customer group or trace sample. It switches off automatically, for example after 30 minutes (illustrative).
6. **Move large logs to cheaper storage.** `ContainerLogV2` supports the cheaper Basic Logs plan. Keep only what alerts need on the Analytics plan.

**Guardrail: a logging standard and release checks.**

7. **A rule in the pipeline:** fail the build if production settings put any category below `Information`, except through the switch.
8. **A log budget in the speed test:** bytes logged per checkout request, compared with the last release. For example, fail above 1.5 times (illustrative).
9. **Canary checks:** the canary (small first release) checks log bytes per request and agent CPU on the node, not only errors and delay.
10. **Cost alert:** an alert per namespace on data received, from the `Usage` table. It calls someone within an hour of a sudden change.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Roll back | Fastest sure fix | Loses the new feature until released again |
| `DropWrite` | Request threads never wait for logs | Lost lines in bursts. Needs a drop counter |
| Debug through a switch | Debug is still possible in production | Needs a flag system and discipline to expire it |

**Where this stops working:** audit and payment-proof logs must never be dropped. For them, `DropWrite` is wrong. Write them through a separate, safe route (an outbox, a table saved with the data and sent later, or a separate event stream). Then they never share the console queue with debug messages.

**Edge cases and exceptions:**

- **The noisy line is in a library, not your module.** Debug on a broad category such as `Microsoft` or `System.Net.Http` turns on framework logs too. Set levels per category, and test the final settings, not only your own key.
- **Structured extra data makes lines much bigger.** A debug line with a large object written out can be 20 times the size of an info line. Set budgets in bytes, not lines.

#### Follow-up question and quick answer

> **Follow-up:** Why not give the log agent its own reserved cores, so it can never take CPU from checkout?
>
> **Quick answer:** You would pay for unused cores on every node to protect against a mistake you can prevent at the source. The queue inside the app would still make requests wait. Fix the source with log level rules and non-waiting writes. Use agent CPU as a warning signal in canaries, not as something to buy capacity for.

> 🔗 **Go deeper:** [Q312. Shared logging library upgrade raises fleet CPU 15 percent](#perf-m06/h-q312-shared-logging-library-upgrade-raises-fleet-cpu-15-percent) · [Transformations: the cheapest byte is the one you never store](#sre-azure-monitor/h-transformations-the-cheapest-byte-is-the-one-you-never-store) · [Q469. Telemetry agents flush two hours of logs at once](#perf-m10/h-q469-telemetry-agents-flush-two-hours-of-logs-at-once)

### Q491. Replatformed brand loses seven percent of conversion

> **Scenario.** A retail group has 25 brands. Over the weekend, the sixth brand moved to the shared headless commerce platform (front end separate from back end). On Monday at 09:00, mobile product page LCP rises from 1.9 s to 3.4 s. Sales conversion is 7% below the same week last year. The programme's acceptance tests checked only server response time, which improved. By 11:00 the brand's director wants to roll back. What do you decide today? What speed rules must every remaining brand meet before it moves?

> **The idea:** A fast server can still give a slow page. Test what shoppers see, not only server time.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:**

- A fashion brand moved its website to the group's new shared platform at the weekend.
- The servers now answer faster.
- But on phones, the main product picture takes much longer to appear, and fewer visitors buy.
- The brand's boss wants to go back to the old site, which is costly and risky.
- 19 more brands are waiting to move.

**The everyday analogy:** a restaurant moves to a new kitchen where orders reach the chef faster than ever. But the plates now wait at the kitchen window, because new waiters carry three menus, a candle and a jug before each dish. Diners judge the meal by when food reaches the table, not when the chef started.

Where the analogy stops: diners can see the waiter coming. Shoppers on a slow phone see only an empty space. Many leave before they know whether the page is slow or broken.

#### Architectural answer

**1. Root cause / core challenge**

The programme measured the wrong thing. **Largest Contentful Paint** (LCP) is the time until the biggest item visible on screen, usually the main product picture, is drawn. web.dev rates 2.5 s or less as good and more than 4.0 s as poor, measured at the **75th percentile per device type** (75% of visits are faster).

The brand went from good (1.9 s) to "needs improvement" (3.4 s).

LCP has four parts:

- time to first byte (the server's first answer)
- delay before the picture starts loading
- time to load the picture
- delay before it is drawn

Server response time is only the first part, and it improved. So the extra 1.5 s, plus any time the faster server saved, is in the other three. Usual causes in a headless platform (the front end is separate from the back end):

- the main picture is found late, because the browser draws the page only after a large JavaScript file runs
- the picture has no priority, or phones get files that are too big
- third-party tags (outside scripts) added again compete for the browser's main thread (its main worker)

**Did LCP cause the 7%?** "The same week last year" is a weak comparison, because campaigns and dates differ. Compare with brands not moved this week and with this brand's last four weeks. Then group its visits by LCP time using real-user monitoring (RUM, measurements from real visitors).

If visits under 2.5 s still buy at the old rate, and the slow group grew, LCP explains most of the gap.

**Worked example:**

- 3.4 − 1.9 = 1.5 s slower, a 79% rise.
- Say server time improved by 200 ms (illustrative).
- Then the browser side is about 1.7 s worse.

Note that CrUX data (Google's real-user data) is a 28-day average, so public dashboards will lag by weeks. Use your own RUM for today's decision.

**2. Production architectural fix**

**First 15 minutes (from 11:00): make it stable and protect the product page.**

1. **Open one decision meeting:** the brand director, the platform owner, the design authority and the speed lead. Define "fixed": mobile p75 LCP at or below 2.5 s, and conversion (share who buy) close to the brands used for comparison.
2. **Ask the rollback question honestly.** Orders, customers and stock moved at the weekend. Unless going back was practised from start to end, it is the riskier choice today.
3. **Release the cheap fixes today:** load the main picture early (preload) with `fetchpriority="high"`, send phone-sized pictures, delay non-essential tags, and build the top product area on the server.

**Decision today:** fix forward, with a **72-hour time limit** (illustrative) and rollback rules agreed in advance. If p75 LCP is not under 2.5 s and conversion is still behind the comparison brands by Thursday, the design authority approves rollback. Write the rules down now. Then Thursday's decision is automatic, not political.

**Lasting fix.** Change the platform's product-page template so the main block is built on the server or streamed (sent in pieces) for all brands. That fixes 25 brands once, not one at a time.

**Guardrail: entry rules for the other 19 brands.**

| Criterion | Gate |
|---|---|
| Mobile p75 LCP for main page types (home, list, product, basket) | At or below 2.5 s and no worse than the old site |
| INP (response to taps) and CLS (page jumping) | Within "good" and no worse than the old site |
| Size of JavaScript and pictures per page type | Within the platform's budget |
| Third-party tags | List approved. Each tag has an owner and a loading method |
| Canary | 5-10% of real traffic (illustrative) for a week, compared on LCP and conversion |
| Rollback | Practised, with a named decision maker and rules |

The design authority owns the standard. The platform team owns template speed. Each brand owns its content and the weight of its tags. Pay for the speed team from the programme budget. Report one number to the steering board per wave: brands that pass the LCP check before and after moving.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Roll back today | Returns to the known level | Risk in matching data, two platforms, a lost weekend of work |
| Fix forward with a time limit | Fixes the platform for every brand | Some days of lower sales while you prove it |
| Canary per brand | Real sales proof before the full move | Longer programme. Cost of running both |

**Where this stops working:** the slowness may come from the platform's basic design. For example, a framework that draws everything in the browser and cannot build the main block on the server without a rewrite.

Then a 72-hour fix will not work. Pause the other waves, move this brand back if practised, and pay for the template rewrite first.

**Edge cases and exceptions:**

- **Bots and new tracking tags distort sales figures.** A move often changes analytics tags, so "conversion" may be counted differently. Check orders in the order system before you trust the 7%.
- **Desktop looks fine.** Mid-range phones carry the JavaScript cost. Judge on mobile. A desktop pass proves little.

#### Follow-up question and quick answer

> **Follow-up:** The brand director says the group's platform is "slower by design" and asks to stay off it. How do you answer?
>
> **Quick answer:** Show the LCP breakdown. Server time improved, so the problem is in the page template and tags, which you can fix once for every brand. Offer the exception only if the fixed template still fails the check in the canary.

> 🔗 **Go deeper:** [LCP: four parts and what moves each](#ng-ssr/h-lcp-four-parts-and-what-moves-each) · [Q292. Nine of twenty-five brand sites fail Core Web Vitals](#perf-m06/h-q292-nine-of-twenty-five-brand-sites-fail-core-web-vitals) · [Q288. Client-rendered listing pages miss LCP at 4.1 seconds](#perf-m06/h-q288-client-rendered-listing-pages-miss-lcp-at-4-1-seconds)

### Q492. Broker migration sized on averages throttles the evening peak

> **Scenario.** Over a weekend, a social media group moves 120 services from its own Kafka cluster to Azure Event Hubs through its Kafka endpoint. It copies client settings unchanged. At 19:00 on Monday the evening peak arrives. Incoming data is throttled, because capacity was sized from average daily traffic. By 19:30 notification consumer lag reaches 12 minutes. Thirty teams each report the problem separately. What do you do tonight? How should the move have been sized and tested before switching?

> **The idea:** An average day hides the busiest minute. Size a new platform from the peak.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:**

- A social media group moved its internal message system to a managed Azure service at the weekend.
- It bought enough capacity for an average day.
- The evening rush needs far more, so the service slows every sender down.
- Notifications now arrive 12 minutes late.
- Thirty teams are each fighting the same problem on their own.

**The everyday analogy:** a town builds its bus station for the average number of passengers per hour over the whole day. At 18:00 the workers arrive, the queue goes round the block, and every shop owner phones the council separately about late staff.

Where the analogy stops: a bus station cannot get more buses in minutes. An Event Hubs namespace (a container for event hubs) can add capacity quickly, up to the limit of its tier (plan).

#### Architectural answer

**1. Root cause / core challenge**

Two mistakes add up.

**Sized on averages.** On the Standard tier, one throughput unit (TU) allows up to 1 MB/s or 1,000 events/s of ingress (data in). It allows 2 MB/s or 4,096 events/s of egress (data out), says Microsoft Learn.

A namespace can have up to 40 TUs. Social traffic has sharp peaks. Say the daily average is 30 MB/s and the evening peak is three times that (illustrative).

| Basis | Ingress | TUs needed |
|---|---|---|
| Daily average | 30 MB/s | 30 |
| Evening peak | 90 MB/s | 90, over the 40-TU limit |

So no TU setting fixes it inside one Standard namespace. You need several namespaces, or Premium processing units, or a Dedicated cluster.

**Settings copied unchanged.** Kafka throttling (slowing) on Event Hubs is silent. Microsoft Learn says produce (send) and fetch (read) answers are **delayed**, and the delay is returned as `throttle_time_ms`. These delays usually do not show as `ThrottledRequests` in the measures. If the delay is longer than the client's `request.timeout.ms`, sending fails with a policy-violation error.

The librdkafka (a Kafka client library) default of 5,000 ms is below the 20-second minimum Event Hubs uses. Learn says changing it to 60,000 ms is critical. Senders time out, retry and add load. Readers get data late, so notification lag (backlog) grows.

**How to prove it:**

- bytes coming into each namespace per minute, compared with TU capacity
- counts of `throttle_time_ms` and request timeouts on the client side
- lag for each consumer group (set of readers) and partition (slice of a stream)

One query across the namespace shows that all 30 teams' problems come from one limit.

**2. Production architectural fix**

**First 15 minutes: one incident, protect notifications.**

1. **Join the 30 reports into one incident** with one commander, one call and one status channel. All teams see the same fault.
2. **Raise capacity to the limit now.** Set TUs (or the auto-inflate maximum, automatic growth) to 40 on the busy namespace. Auto-inflate only grows, so plan a reduction later.
3. **Slow non-urgent senders.** Pause or slow analytics, monitoring and batch senders through their feature flags, so notifications get the capacity.
4. **Raise `request.timeout.ms` to 60,000** on librdkafka senders by settings, to stop the timeout and retry loop.
5. **Add notification readers up to the number of partitions.** Extra readers would sit idle.

**Tonight, after the peak.** Move the busiest event hubs to a second namespace, or to a Premium namespace, before 19:00 tomorrow.

**Lasting fix.**

6. **Size from the busiest minute plus spare room,** for each event hub. Use the old cluster's server (broker) measures: bytes and messages in per minute, on the busiest day of the last 90 days. Then add growth and a margin, for example 30% (illustrative).
7. **Split namespaces by area and importance,** so analytics cannot starve notifications. Use Premium where separation and speed matter.
8. **Choose partition numbers in advance.** On Standard you cannot change the partition count after creation, and it limits how many readers can work at once.
9. **Batch and compress on the sender side:** raise `linger.ms` (wait a little to group messages) and `batch.size` where delay allows. Use `gzip`, the only compression method Event Hubs supports.

**Guardrail: how the move should have been tested.**

10. **A settings checker** in every pipeline that checks the values Learn recommends (`request.timeout.ms`, `metadata.max.age.ms`, `connections.max.idle.ms`, `max.request.size`, compression method).
11. **A peak replay before the move:** copy production traffic, or replay the busiest hour at 1.2 times its rate (illustrative), into the new namespaces with real client settings. Pass only on lag and `throttle_time_ms`.
12. **Move in waves,** and run each wave through one evening peak before the next. Move by area, not all 120 services in one weekend.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| More Standard namespaces | Cheapest way past 40 TUs | More connection strings, more work to run |
| Premium | Separation, partitions can be added | Higher base cost per unit |
| Dedicated | Biggest size, no noisy neighbours | A large commitment. You plan capacity yourself |
| Move in waves | Each wave meets a real peak | Old cluster must run longer |

**Where this stops working:** one event hub's peak may be more than a stream split by key can spread, such as one celebrity key on one partition. Then more capacity does not help that partition. Choose a different key or split the busy sender.

**Edge cases and exceptions:**

- **Outgoing data is limited silently.** Learn says egress gives no throttling errors, but it still cannot go past the capacity you bought. Five reader groups on one hub mean five times the egress. Size for that too.
- **Idle connections close after 240 seconds.** Quiet services with Kafka's default idle settings get expired batches every morning. The settings checker must cover them, not only busy ones.
- **Limits on saving positions.** Event Hubs limits offset commits (saving how far you have read) to 2 calls per second per partition. Readers that commit after every message will fall behind at peak.

#### Follow-up question and quick answer

> **Follow-up:** The finance partner asks why you need peak capacity all evening when auto-inflate exists. What do you say?
>
> **Quick answer:** Auto-inflate only goes up, works only on Standard and stops at 40 TUs per namespace. So it cannot cover a peak above that limit. Set capacity for the evening period on a schedule and reduce it after. That costs far less than a 12-minute notification delay.

> 🔗 **Go deeper:** [Q13. What is a partition in Kafka and Event Hubs?](#messaging-interview-foundational/h-q13-what-is-a-partition-in-kafka-and-event-hubs) · [Candidate B: Azure-native Event Hubs and Service Bus](#messaging-choosing/h-candidate-b-azure-native-event-hubs-service-bus)

### Q493. New app version triples balance calls overnight

> **Scenario.** At 07:00 a new mobile banking app version reaches 40% of users through store auto-updates. It calls the accounts endpoint on every tab change instead of reusing the result it already has. By 08:30 the accounts API gets three and a half times yesterday's requests. The adapter to core banking is queuing, and balance p99 has risen from 250 ms to 2 s. You cannot take back installed apps. What do you do now, and which checks would have caught this before release?

> **The idea:** You can't pull back an installed app. Protect the service on the server side while a fix is released.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:**

- The new phone app asks the bank for the balance every time the customer taps a different tab, even though it already knows the answer.
- Four in ten customers have the new version.
- The bank's systems now get far more requests than usual.
- Balances take eight times longer to show.
- You cannot take the app back off people's phones.

**The everyday analogy:** a hotel guest phones the front desk to ask the room number every time they walk from the pool to the restaurant. The desk can only take so many calls. So guests who really need a taxi wait on hold.

Where the analogy stops: the desk cannot give the guest a card with the number. But you can give the app a saved answer from the server side, without any change in the app.

#### Architectural answer

**1. Root cause / core challenge**

**The maths.** Say the new version makes *k* times as many calls per user as the old one. With 40% on the new version:

0.6 × 1 + 0.4 × *k* = 3.5, so *k* = 7.25.

Each upgraded user now makes about seven times the calls. When the other 60% update automatically, load moves towards 7.25 times yesterday's, not 3.5.

**Why p99 (99% finish within it) rose eight times.** The adapter (the link program) to the core banking system has a fixed number of connections or sessions to the core. Little's law says: requests in progress = arrival rate × time in the system.

- Say the adapter has 200 sessions and the core answers in 150 ms (illustrative).
- Its maximum is 200 / 0.15, about 1,330 calls a second.
- Above that, requests wait in the adapter.
- Waiting time, not core time, becomes most of the 2 s.

**How to prove it:**

- Split accounts API requests by app version (from the user-agent or a version header) and count calls per session.
- The new version will show many calls per session, a few seconds apart.
- The adapter's queue length and waiting time follow the new version's share.

**2. Production architectural fix**

**First 15 minutes: make it stable and protect payments.**

1. **Stop the spread.** Stop the step-by-step rollout in Google Play. Users who already have it keep it. On iOS, pause the phased release (step-by-step release) if one is running. Apple allows pauses of up to 30 days in total. Reaching 40% by 07:00 suggests no phased release was set. Note that for the review.
2. **Protect the core.** Add a bulkhead (separate section) in the adapter: keep sessions for payments and transfers, and limit balance reads to the rest. Balance reads wait. Payments do not.
3. **Answer repeat calls from a cache.** Do this at the API gateway or the backend-for-frontend (a server built for the app). Save each customer's accounts answer for a short time (TTL), for example 15 seconds (illustrative). Use the customer as the key. A tab change within 15 seconds never reaches the core. Clear the saved answer after that customer's own payments, so they see the new balance.

```xml
<!-- shape only - check the current docs (APIM inbound/outbound) -->
<cache-lookup vary-by-developer="false" vary-by-developer-groups="false">
  <vary-by-header>X-Customer-Id</vary-by-header>
</cache-lookup>
<!-- outbound: --> <cache-store duration="15" />
```

   Use an identity the gateway has checked as the key, never only a header the client sends.

4. **Do not send 429 (too many requests) errors to the app.** An error message makes customers try again. A saved answer is better than a refusal.

**Lasting fix.**

5. **Release a fixed version** that reuses the result, with a fast store review. In future apps, add a remote setting so the server sets the shortest time between refreshes.
6. **Serve balances from a read model** (a copy built for reading). Keep a balance view per account, updated from core events. Then reads never touch the core. The core only handles postings (recording money movements).
7. **Return `ETag` (a version tag) and obey `If-None-Match`,** so even repeats without a cache cost only a 304 (not changed).

**Guardrail: checks that would have caught it.**

8. **A call limit for each user path** in the mobile contract tests: "home plus three tab changes makes at most 2 accounts calls" (illustrative). The screen test tool counts network calls and fails the build.
9. **Beta data by version:** calls per session for each endpoint, compared with the current version, before public release.
10. **Always release in steps:** 1% to 5% for a day, with a server alert on calls per session by app version. Stop automatically at a set ratio.

**3. Key trade-offs**

| Action | Gain | Cost |
|---|---|---|
| 15 s gateway cache | Removes most repeat calls today | Balance may be up to 15 s old after money arrives from outside |
| Adapter bulkhead | Payments stay fast | Balance reads may wait longer under load |
| Read model | Core protected for good | An event pipeline to build. Lag (delay) must be watched |
| Release in steps | Catches the problem at 1% | New features arrive more slowly |

**Where this stops working:** if the repeated call writes data or has side effects, a cache cannot absorb it. Then you need idempotency keys (the same key runs only once) on the server, and a forced upgrade to a minimum supported version.

**Edge cases and exceptions:**

- **Pull-to-refresh must skip the cache.** A customer checking that pay arrived expects a fresh answer. Mark a manual refresh with a header that skips the cache, and limit it per customer.
- **Shared devices and family accounts.** If the cache key is the device, not the signed-in customer, one person can see another's balance. Use only the checked identity.
- **The old version's traffic is your comparison.** Do not apply the cache only to the new version at first, or you lose the before-and-after comparison. Record the ratio before you change anything.

#### Follow-up question and quick answer

> **Follow-up:** The product team says a balance that is 15 seconds old is not acceptable for a bank. How do you answer?
>
> **Quick answer:** Clear the cache on the customer's own transactions, so anything they did shows at once. Only money from outside may be seconds late. That is fresher than the nightly-batch balances many core systems still show. If that is still too much, a read model updated from core events gives almost live balances, without the core paying for every tap.

> 🔗 **Go deeper:** [Q79. Mobile send timeouts below server p99 double write load](#perf-m02/h-q79-mobile-send-timeouts-below-server-p99-double-write-load) · [Q51. Every mobile screen crosses ExpressRoute twelve times](#perf-m01/h-q51-every-mobile-screen-crosses-expressroute-twelve-times)

> **Mini-challenge:** It is Tuesday, 09:30. A social app's new version adds a different `session` parameter to every avatar (profile picture) URL. At 25% rollout, Front Door's hit ratio for avatars has fallen from 95% to 80%. Origin CPU is up but "fine". The release manager wants to go to 100% tonight and fix the URLs next sprint. Predict the hit ratio and the origin load at 100%, and say what you would do.

<details><summary>Answer</summary>

Old-version apps still hit 95%. Let h be the new version's hit ratio:

0.75 × 0.95 + 0.25 × h = 0.80, so 0.7125 + 0.25h = 0.80 and h = 0.35.

At 100% rollout:

- The hit ratio heads for 35%.
- So the share of requests reaching the origin goes from 5% to 65%.
- That is 13 times its normal load.
- Today it is 20% ÷ 5% = 4 times.

"Fine at 25%" is misleading. The mixed figure hides how bad the new version is, just as an average across app versions does.

The fix:

1. Pause the rollout.
2. On the avatar route, set query-string caching to Include Specified Query Strings, with only the parameters that change the picture (or Ignore Query String if none do).
3. Do not purge (empty the cache).
4. Continue only when the new version's own hit ratio is back near 95%.
5. Then make origin requests per app version a condition for release.

See [Q487](#perf-m10/h-q487-five-percent-fraud-model-rollout-goes-to-everyone), [Q488](#perf-m10/h-q488-cdn-cutover-drops-the-image-hit-ratio-to-40-percent) and [Q493](#perf-m10/h-q493-new-app-version-triples-balance-calls-overnight).

</details>

## After the incident: proving the fix and preventing recurrence (Q494–Q500)

### Q494. Pool-size fix coincides with falling evening traffic

> **Scenario.** At 15:20 yesterday a marketplace's checkout p99 rose from 400 ms to 3 s. At 15:40 the team raised the database connection pool from 50 to 200, and by 15:55 p99 was normal. So they want to close the incident. You notice that traffic also fell 30% from 15:45, and this morning the database shows three times more lock waits than usual. How do you prove whether the change fixed the cause, only happened at the same time as lower traffic or made things worse? What proof must close this incident?

> **The idea:** Two changes at the same time don't show which one helped. Test again under the same load.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:**

- Checkout became slow, the team changed a setting, and checkout became fast again.
- But shoppers also began leaving at about the same time, and that alone can make things fast.
- Now the database shows more internal waiting than usual.
- Before you call it fixed, you need to know which of the three stories is true.

**The everyday analogy:** a supermarket opens four more tills just as the school-time rush ends, and the queues disappear. The manager thanks the tills. Next morning the storeroom is jammed, because the extra tills send four times as many runners down the one narrow corridor at the back.

Where the analogy stops: in a shop you can see the corridor. In a database, lock waits cannot be seen unless you measure them.

#### Architectural answer

**1. Root cause / core challenge**

Three ideas (hypotheses) fit yesterday's timeline:

1. **The pool fixed it.** The blockage was waiting for a database connection in the app. More connections removed that wait.
2. **Lower traffic fixed it.** Near full capacity, queues grow much faster than traffic. If the database was 95% busy at 15:20, a 30% fall takes it to about 67%. In a simple queue model, the waiting factor ρ / (1 − ρ) falls from 19 to about 2. That is nine times less waiting, with no change at all.
3. **The pool made it worse, and low traffic hid that.** A pool limits how many run at once. Raising it from 50 to 200 per pod lets four times as many transactions into the database at once. If they touch the same rows (stock, seller balances, order numbers), they wait on **locks** inside the database instead of on the pool in the app. Three times more lock waits this morning fit this story.

**Worked example:**

- Little's law says: connections in use = request rate × time each request holds a connection.
- A pod handling 250 checkouts a second, holding a connection for 200 ms, needs 250 × 0.2 = 50. That is exactly the old pool.
- With 40 pods (illustrative), a pool of 200 each allows 8,000 database sessions. Before, it was 2,000.
- If the database can only do so much useful work at once, the extra sessions add competition, not speed.

**2. Production architectural fix**

**First 15 minutes (this morning): make it stable and protect checkout.**

1. **Do not close the incident. Lower it to "monitoring".** Today's peak is coming, and three times more lock waits is a real risk.
2. **Check today's spare capacity now,** on one dashboard before the afternoon peak. Show waits for a pool connection, active database sessions, lock waits and checkout p99 (99% finish within it).
3. **Prepare a safe middle setting,** not a blind return to 50: for example 100 per pod (illustrative), ready to use if lock waits rise with traffic.

**Prove which idea is true.**

4. **Separate pool waiting from database time.** Use traces or client measures from 15:00 to 16:30 yesterday. Chart the time to get a connection against the time in the database query. If 15:20 shows long waits for a connection and short query times, the pool was the queue. If query time rose first, the database was the blockage, and the pool was only a sign.
5. **Compare at equal load.** Chart p99 against requests per second for yesterday and the same day last week. If yesterday's points after 15:55 sit on last week's line at the same lower load, lower traffic explains the recovery.
6. **Find what started at 15:20.** Something changed: a traffic jump, a deployment, a batch job, a slow query plan. Query Store wait statistics by type (lock, buffer IO, CPU) and the slowest queries from 15:15 to 15:25 will show it.
7. **Run a controlled test.** In a test system like production, replay yesterday's 15:20 load at full rate with pool 50, then 200. Measure p99, work done per second and lock waits. If 200 gives the same work with more lock waits, the change made things worse. If you must test in production, split pods into two groups with different pool sizes at today's peak and compare.

**What closes the incident.**

- The cause at 15:20 is found, with proof.
- The fix holds at **at least yesterday's 15:20 load**, not only at a lower evening load.
- Lock waits are back to normal, or the new competition has an owner and a plan.
- The pool size comes from a load test, not from the incident. The total sessions across pods are checked against the database's limits.
- Follow-up actions have owners and dates.

**Guardrail.** Alert on connection waiting time and database lock waits, not only on p99. Every incident closing form must have a line: "recovered at what load?"

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Keep pool at 200 | No waiting in the app | Competition moves into the database, where it is harder to see |
| Return to 50 | Database protected | Waiting in the app returns at peak if the cause comes back |
| Size from a load test | Matches real capacity | Takes days. Needs a realistic test system |
| Controlled split in production | Real proof | Some customers get the worse setting for a while |

**Where this stops working:** the real blockage may be one busy row, such as a shared stock counter for a sale item. Then no pool size helps. You must change how you write: split the counter, or reserve stock in the background.

**Edge cases and exceptions:**

- **Retries hide the pool's effect.** If clients retried from 15:20 to 15:40, part of the load was self-made. Count retries separately, or the equal-load chart will mislead.
- **Autoscaling changed the pod count.** If the cluster added pods during the incident, total connections changed twice. Use pod count × pool size, not pool size alone.

#### Follow-up question and quick answer

> **Follow-up:** The team says "p99 recovered within 15 minutes of the change, so that is proof". What do you say?
>
> **Quick answer:** Happening at the same time is not proof. Traffic also fell 30% in that window, which alone can cut queueing several times. Proof is the change holding at the original load, ideally in a controlled test, with nothing else getting worse. The lock waits say that is not true yet.

> 🔗 **Go deeper:** [Q158. Lock waits exhaust authorisation connection pools](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools) · [Contributing factors, not a root cause](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause)

### Q495. Proving to a supervisor the payment slowdown cannot recur

> **Scenario.** Last Tuesday from 12:05 to 12:52, a bank's instant payments slowed from a 2-second p99 to 40 seconds without failing. A blameless review (no blaming people) across six teams found three causes: a release with heavy locking, a missing timeout and a capacity limit nobody owned. The supervisor now asks the bank to show that the root causes are fixed and that the same load would be handled today. What proof do you gather, how do you recreate the conditions safely, and what changes to keep the proof up to date?

> **The idea:** Saying a fault is fixed isn't proof. Run the same load again with the old fault added.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:**

- For 47 minutes last week, instant payments took up to 40 seconds instead of 2.
- Nothing failed, so many alarms stayed quiet. But customers waited, and some probably paid twice or gave up.
- The regulator now wants proof, not promises.
- The bank must show it fixed the causes and could handle the same lunchtime load today.

**The everyday analogy:** after a lift got stuck between floors, the building inspector does not accept "we fixed it". They want the repair records, a load test with sandbags at the rated weight, and a service plan that keeps the certificate valid.

Where the analogy stops: a lift test can use sandbags. A payment test cannot use real money, so you need a realistic copy of the payment scheme (the payment network).

#### Architectural answer

**1. Root cause / core challenge**

The three factors joined into one chain.

- The release made a busy transaction hold locks longer.
- Payments waited behind those locks.
- With no timeout, each waiting payment kept its thread and connection.
- So the queue grew until it hit a capacity limit that nobody watched. For example, the connection pool to the ledger (account records) or the number of sessions to the payment scheme's gateway.

Nothing failed, so error-rate alerts stayed green, while delay rose twenty times.

The supervisor asks three separate questions:

1. **Are the causes fixed?** Show proof for each factor, not one "resolved" status.
2. **Would the same load be handled today?** Show a repeat test, at the same load with the same data.
3. **Will it stay fixed?** Show controls that keep the proof up to date as the system changes.

**Worked example:**

- 12:05 to 12:52 is 47 minutes.
- Say the bank handles 300 instant payments a second at lunchtime (illustrative).
- Then about 846,000 payments were slowed.
- A 40-second p99 means at least 1% of them, around 8,500, waited 40 seconds or more.

The evidence must speak to this size.

**2. Production architectural fix**

**First 15 minutes of the work: make it stable and protect instant payments.** Before you collect proof, check that today's protection is on:

- the new timeout is deployed
- the capacity limit has an alert and an owner
- an alert on how fast instant-payment p99 is using up its error allowance (burn rate) calls the on-call engineer

If any of these is missing, fix it before the repeat test, not after.

**The evidence pack.**

| Factor | Fix | Evidence |
|---|---|---|
| Lock-heavy release | Transaction made shorter. Rows used in a better order | Lock wait per transaction before and after at the same load. The release check that now tests lock time |
| Missing timeout | Time limits on every step, shorter than the caller's | A fault test showing a slow dependency fails fast and the queue stays limited |
| Capacity limit with no owner | Named owner, written limit, alert at 70% (illustrative) | Entry in the capacity list, record of an alert test, forecast of spare room |
| Late detection | Speed target (SLO) with a burn-rate alert | A replay showing the alert would have fired within minutes on last Tuesday's data |

Add the blameless review (one that does not blame people), the change records and the approvals. Then the supervisor sees how decisions were made, not only what was fixed.

**Repeat the conditions safely.**

1. **Use a test system like production:** use the same ledger tables, indexes, pool and timeout settings. Use full-size production data with private details hidden. Add a fake payment scheme (simulator) that answers with realistic delays.
2. **Replay last Tuesday's traffic,** from 11:45 to 13:00, from production request logs: the same mix of payment types, the same busy accounts and the same bursts.
3. **Run three tests:**
   - the old release, to show your test really repeats the problem (p99 should climb towards 40 s)
   - the current release at 1.0 times load
   - the current release at 1.5 times load (illustrative spare room)
4. **Add the old fault on purpose** with a fault tool: hold locks longer on the busy table and slow the payment gateway. Show that timeouts fire, the queue stays limited, and p99 stays within target, or requests are rejected quickly and safely.
5. **In production, check only what you cannot copy:** for example, test payments between the bank's own test accounts, marked and left out of reports.

**Keep the proof up to date.**

6. **Run the test automatically** in the release pipeline for any change to the payment path, with checks on lock time and p99.
7. **Run the full test every quarter** and after large changes. The evidence pack is built from the run.
8. **Keep a list of every capacity limit** with an owner, an alert and a review date. A limit with no owner fails the quarterly review.
9. **Report to the operational-resilience group** (planning for failures) with a review by the second-line risk team, so the board-level owner approves the result.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Full test system like production | A repeat test people believe | Large ongoing cost |
| Fake payment scheme | Safe and repeatable | Must be checked against real scheme behaviour |
| Run again every quarter | Proof stays current | Engineering time every quarter |
| Quick rejection over slow success | Delay stays limited | Some payments rejected, and customers try again |

**Where this stops working:** the test system may not match production's data size and busy accounts. Then the repeat test proves little. You need careful, controlled tests in production at quiet times, and you tell the supervisor the method and its limits.

**Edge cases and exceptions:**

- **"Without failing" hid double payments.** Customers who waited 40 seconds may have tried again and sent a second payment. Include the check for double payments and the idempotency control (the same request only counts once) in the pack.
- **The fake scheme is too kind.** A fake with a constant 50 ms answer hides slow cases. Give it the scheme's recorded delays, including the slowest ones.
- **The fix moved the blockage.** Shorter locks may move the competition to the next shared resource. The 1.5-times test must report the new limit, not just "passed".

#### Follow-up question and quick answer

> **Follow-up:** The supervisor asks why a timeout that rejects payments is better than a slow payment that succeeds.
>
> **Quick answer:** A quick, limited rejection tells the customer and the app at once, so they can safely try again with an idempotency key. A silent 40-second wait holds resources, slows everyone else and invites double payments. The bank's impact tolerance (the most disruption it accepts) is about harm to customers, and endless waiting spreads that harm.

> 🔗 **Go deeper:** [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances) · [Q178. Resilience testing evidence for 400 bank services](#perf-m04/h-q178-resilience-testing-evidence-for-400-bank-services) · [Action items that actually close](#sre-postmortems-chaos/h-action-items-that-actually-close)

### Q496. Fourth hot-key incident closed with a restart

> **Scenario.** At 20:31 tonight a social network's feed p99 reached 3 s when one Redis shard hit 100% CPU. At 20:44 the on-call engineer restarted the shard and the feed recovered, just as in three earlier incidents this half-year, each closed as "fixed by restart". Nobody has found which keys were busy, and the shard holds different trending posts each time. What do you record now, while the evidence is fresh, and what do you change so the next trending post does not get this far?

> **The idea:** A restart removes the evidence along with the problem. Record the busy keys first.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:**

- When a post goes viral, millions of feeds ask the cache for that one post.
- The cache server that holds it is overwhelmed.
- Restarting it seems to help, so each time the incident is closed.
- But nobody has looked at which posts caused it. So it will happen again with the next viral post.

**The everyday analogy:** at a cricket ground every fan wants the same souvenir, and only one stall out of twenty sells it. That stall's queue blocks the walkway while the others are empty. Closing and reopening the stall clears the crowd for a few minutes, until they come back.

Where the analogy stops: fans can see the queue and walk away. Servers keep sending requests at full speed, and retries make the queue worse.

#### Architectural answer

**1. Root cause / core challenge**

Redis runs commands on one main thread in each shard (slice of the cache). Each key goes to a shard by a hash of its name. So every read of one popular post goes to the **same shard**, however many shards you have. Adding shards does not help one key.

**Worked example (illustrative):**

- The feed is drawn 150,000 times a second.
- A popular post appears in 40% of those.
- That is 60,000 reads a second of one key.
- If the post's saved object is 20 KB, that is 60,000 × 20 KB = 1.2 GB/s from one shard.

That shard runs out of CPU and network long before the rest of the cluster notices.

**Why restart "works".** A restart or failover (switching to a standby) drops all client connections, empties retry queues and clears output buffers. That buys some minutes. Meanwhile the post's popularity falls naturally. The recovery is real, but it happens by luck. Four identical incidents mean this is one **problem**, not four incidents.

**2. Production architectural fix**

**First 15 minutes: collect the evidence before it disappears.**

1. **Before any other restart, take a snapshot of the shard:**
   - `INFO commandstats` (which commands use the most CPU)
   - `SLOWLOG GET` (slow commands)
   - `CLIENT LIST` (output buffer sizes show who reads large values)
   - network bytes sent per shard, from platform metrics
2. **Find the key names from the app side.** The app knows which keys it reads. Turn on sampled key logging in the feed service: for example, 1 in 1,000 reads records key, shard and value size (illustrative). Ten minutes of samples ranks the busiest keys.
3. **Use server tools with care.** `redis-cli --hotkeys` works only when the eviction policy is an LFU (least frequently used) policy. On open-source Redis 8.2 and later, `CLUSTER SLOT-STATS` ranks slots by CPU and network bytes if `cluster-slot-stats-enabled` is on. Check whether your managed service supports it. Do not use `MONITOR` on a full shard: it adds load.
4. **Record how uneven CPU is across shards** (busiest shard ÷ average) for tonight and the three earlier incidents, if the metrics are kept.

**Lasting fix: make a popular key cheap.**

5. **A small cache inside each app (near cache) for popular keys.** Each feed pod keeps the few hundred most popular posts in memory. It keeps them for a short time (TTL), such as 2 seconds (illustrative). With 300 pods, one key then costs the shard at most 300 reads every 2 seconds. That is 150 a second, instead of 60,000.
6. **Find popular keys automatically.** Each pod counts key reads with a small structure that keeps the top ones (top-K sketch). Keys above a limit move into the near cache.
7. **Make the value smaller.** Cache a short summary of the post for the feed, not the full object. Half the size means half the network traffic.
8. **Copy the busiest keys** across slots: write `post:123:r0` to `post:123:r7`, and readers pick one at random. Use this for the rare key that stays busy even after the near cache.
9. **Group misses (coalescing).** When the key expires, one request reloads it and the others wait for that result. So expiry does not cause a rush.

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

10. **Alert when one shard is much busier than others,** for example three times the average for 5 minutes (illustrative), not only on total CPU.
11. **Change the runbook (step-by-step guide):** a restart reduces harm; it never solves the problem. Closing a repeat incident needs a problem record that names the busy keys.
12. **In every feed release, load test with a realistic key mix** where a few keys get most reads (Zipf shape). Include one fake "viral" key at 40% of reads.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Near cache | Removes most busy reads | Like counts can be old by up to the TTL |
| Key copies | Spreads one key over shards | More writes. Deleting must reach every copy |
| Smaller values | Less network per read | A second fetch when a user opens the post |
| Uneven-shard alert | Catches it at 30%, not 100% | Needs tuning to avoid false alarms |

**Where this stops working:** the popular key may be written as often as it is read, such as a live like counter. Then near caches and copies go out of date or multiply writes. Add up writes inside the service instead: count locally, save every second, and show rounded counts.

**Edge cases and exceptions:**

- **Restart switches to an empty copy.** If the restart made a replica the main one and it lacked recent keys, the database took the misses. Check database load from 20:44 to 20:50. The restart may have moved the problem, not solved it.
- **Near cache and deleted posts.** A post removed for policy reasons must disappear within seconds. Send deletions on a channel that removes them from every pod's near cache, not only by TTL.

#### Follow-up question and quick answer

> **Follow-up:** Why not just move to a larger Redis SKU, so one shard has more spare capacity?
>
> **Quick answer:** A bigger shard raises the limit once. Viral reads can grow by many times, and one key still lives on one shard's main thread. In the example, near caching cuts the load by over 99%. The price is data that is a second or two old.

> 🔗 **Go deeper:** [Hot key fixes](#sd-replication-sharding/h-hot-key-fixes) · [Q456. Broadcaster share turns one comment thread hot](#perf-m10/h-q456-broadcaster-share-turns-one-comment-thread-hot) · [Failure mode 4: hot keys](#sd-caching/h-9-failure-mode-4-hot-keys)

### Q497. Averages stayed green while one acquirer route timed out

> **Scenario.** A payment processor has six acquirer routes (paths to card banks). At 09:12 last Thursday, card authorisations on one route started timing out for 8% of its merchants. Fleet-wide averages stayed green, and the first alert came at 09:38 from a merchant's phone call. The team has since added delay and error measures per route with burn-rate alerts (how fast the error budget is used). How do you prove the new alerts would have fired within minutes on Thursday's data? What else must change so customers are never again the first to notice?

> **The idea:** A small group's failures can disappear in an overall average. Measure each route on its own.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:**

- Card payments through one of six banking routes (acquirer routes) started failing for some shops.
- The other five routes were fine, so the total numbers looked healthy.
- The team heard about it 26 minutes later, from an angry phone call.
- New alarms now watch each route separately.
- You need to prove they would have caught Thursday's problem quickly.

**The everyday analogy:** a hospital ward's average temperature looks normal, although the patient in bed 14 has a fever, because 29 others are fine. The fix is a monitor on each bed, and a drill to show that the nurse's pager really rings.

Where the analogy stops: each patient is watched for their own sake. A route's merchants may be a small, quiet share. So even a monitor per route can miss them, unless it looks at merchants too.

#### Architectural answer

**1. Root cause / core challenge**

Averages hide problems. Say the six routes carry equal traffic, and the affected merchants are 8% of that route's payments (illustrative):

- Route error rate: about 8%.
- Error rate for the whole fleet (all routes): 8% ÷ 6, about 1.3%. That is below a fleet limit of, say, 2%, so nothing fires.
- The fleet's average delay hardly moves, because 98.7% of requests are normal.

**Will burn-rate alerts catch it?** (A burn rate is how fast you use the allowed failures.)

- Take a success target (SLO) of 99.9% per route. Then the error budget (allowed failures) is 0.1%.
- An alert with two time windows calls someone at a burn rate of 14.4.
- It fires when the 1-hour error rate is over 14.4 × 0.1% = 1.44%, and a 5-minute window confirms it.
- An 8% error rate is a burn rate of 80.
- The 5-minute window passes 1.44% within a minute or two of 09:12.
- The 1-hour window passes once enough bad minutes add up: about 1.44 ÷ 8 × 60, roughly 11 minutes.
- So the alert fires near 09:23, plus the time to check and load data.

That is better than 09:38, but it is not "minutes". And say the 8% of merchants make only 2% of the route's traffic.

- The route error rate is then 2%, a burn rate of 20.
- The 1-hour window needs 1.44 ÷ 2 × 60, about 43 minutes.

So the rule must be tested, not assumed.

**2. Production architectural fix**

**First 15 minutes (on any repeat): make it stable and protect authorisations.** The route's measure (SLI) starts burning. Then move the affected merchants to another acquirer route, where contracts allow. Tell them on the merchant status page before they phone.

**Prove the alerting on Thursday's data.**

1. **Rebuild Thursday's measure from raw records.** Use authorisation logs with route, merchant, result and delay, from 08:00 to 10:00.
2. **Replay the alert rule minute by minute.** Run the exact query the alert uses, with the same windows, for each minute from 09:00 to 09:40. Record the first minute each condition is true.
3. **Add real delays.** Add the measured time for data to arrive, and how often the rule runs, to get a realistic alert time. Then send a test alert and measure how long until a person confirms it.
4. **Test the weak case.** Run it again with the failing merchants' traffic halved and quartered. If detection takes over 10 minutes, the design of the measure is not finished.

```kusto
// shape only - check the current docs
Auths
| where TimeGenerated between (datetime(2026-12-10 09:00) .. datetime(2026-12-10 09:40))
| summarize total = count(), bad = countif(Outcome in ("timeout","error"))
    by Route, bin(TimeGenerated, 1m)
| extend errRate = todouble(bad) / total
```

**What else must change.**

5. **Add a measure per merchant:** the share of active merchants whose error rate is over a limit, per route. 8% of merchants failing is a clear signal, even if their traffic is small.
6. **Test payments on each route:** every 30 seconds (illustrative), send a test authorisation on each acquirer route with the scheme's test cards. Alert on two failures in a row. This finds a dead route before real traffic does.
7. **Detect silence:** alert when a route's traffic drops below the expected range. Timeouts sometimes look like missing completions, not errors.
8. **Track time to detect.** Every incident records who noticed it. An incident found by a customer must get an action to improve detection, reviewed monthly.

**3. Key trade-offs**

| Signal | Detects | Cost |
|---|---|---|
| Burn rate per route | Large failures across a route | Slow for small groups of merchants |
| Share of failing merchants | Small groups on a healthy route | Needs totals per merchant. More false alarms |
| Test payments | Dead routes in seconds | Test cards needed for each acquirer. Tests can pass while real cards fail |
| Silence alerts | Missing traffic | Needs a good idea of normal traffic by time of day and season |

**Where this stops working:** if the failing merchants are tiny and fail only now and then, any statistical alert is slow or noisy. Then a direct signal is better: send error notices to each merchant through the merchant API, so their own systems tell you within seconds.

**Edge cases and exceptions:**

- **Timeouts counted late.** A request that times out at 30 seconds falls in the next minute's group. Group by the time the request started, or the replay looks later than reality.
- **The replay uses corrected data.** If Thursday's logs were filled in after the incident, the replay sees data the live alert never had. Use the time the data arrived to rebuild what the rule could see each minute.

#### Follow-up question and quick answer

> **Follow-up:** Why not just lower the limit for the whole fleet to 1%?
>
> **Quick answer:** It would have fired on Thursday. But it would also call people for normal noise across six routes, and it still cannot see a 2% group on one route. Alert on what customers feel, per route and per merchant, not on the whole fleet.

> 🔗 **Go deeper:** [Multiple burn rates: page fast, page slow, ticket the leak](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak) · [The maths worked through: why 14.4 means 2% in an hour](#sre-burn-rate/h-the-maths-worked-through-why-14-4-means-2-in-an-hour) · [Q430. Five percent telemetry sampling erases the celebrity tail](#perf-m09/h-q430-five-percent-telemetry-sampling-erases-the-celebrity-tail)

### Q498. Near-miss reports collapse after a blaming review

> **Scenario.** At 10:05 last month a retail group's checkout slowed to 8 seconds for 50 minutes after a database migration. The review named the engineer who ran it. Since then, near-miss reports across the group's 40 teams have fallen from 30 a month to four, and two slowness incidents were found only through customer complaints. How do you redo the review without blame, so it explains why the change seemed safe? What process and rewards bring back early reporting of speed risks?

> **The idea:** People stop reporting when reports lead to blame. Ask why the action seemed safe at the time.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:**

- After a slow checkout last month, the official review named one engineer.
- Everyone noticed.
- Since then, people have stopped reporting small scares and "that was close" moments, which used to warn the group early.
- Now customers find problems first.
- The group avoided one awkward meeting and became unable to see its risks.

**The everyday analogy:** at a railway signal box, one signaller was punished in public after a near-crash. After that, signallers stop writing small reports such as "the points stuck for a second". So faulty points are only found when a train is delayed.

Where the analogy stops: railways have a legal duty to report near-misses. Most software teams do not, so reporting depends completely on trust.

#### Architectural answer

**1. Root cause / core challenge**

Near-miss reports are the group's early warning of speed risks. They fell from 30 to 4 a month, an 87% drop, just after the review named a person. The risk did not fall by 87%. The **willingness to report** did. The two incidents found by customers are the price of that silence.

The first review answered "who ran it?" The useful question is "**why did running it seem safe?**" The engineer who ran the migration (database change) acted on what they knew. They worked inside a process that approved it.

If the process allowed a change that slows checkout for 50 minutes to run at 10:05 on a shopping day, the process failed first. Naming a person also ends the search too early. It stops at the last action, not at the conditions that made that action seem reasonable.

**How to prove the link:**

- chart near-miss reports per month against the date the review was published
- ask teams, without names, whether they would report a near miss today
- compare how many incidents your monitoring found with how many customers found, before and after

**Worked example:**

- 30 reports a month across 40 teams was 0.75 per team.
- Four a month is 0.1: one report per team every ten months.
- If even a third of the old reports were real early warnings (illustrative), about 9 warnings a month are now not spoken.

**2. Production architectural fix**

**First 15 minutes (of your response): rebuild trust before the process.** A sponsor from group technology leadership publicly withdraws the first review. They remove the engineer's name from every copy, and say clearly that naming anyone was wrong. Without this step, nobody will believe any new process.

**Run the review again.**

1. **Use a trained facilitator (neutral leader) from outside the team's management line.** The engineer and the approvers join by choice. The report names roles, never people.
2. **Rebuild what people knew when they decided:** what the runbook said, and what the test before the change showed. Also record the test data size, who approved the timing, what alerts existed and the pressure on the team.
3. **Ask "why did this make sense at the time?"** at each step. Typical findings for this kind of case:
   - the change was tested on a small copy, so the lock or table-rebuild time looked like seconds, not minutes
   - no check asked for an estimate of lock time at production size
   - the change window allowed shopping hours
   - there was no canary (small first try) or stop limit for checkout delay during the change
4. **Record the contributing factors, each with a system fix and an owner:**
   - test changes on data as big as production
   - a standard for changes while the system stays online
   - change windows outside busy hours for database changes
   - an automatic stop if checkout p99 (99% finish within it) passes a set value during a change
5. **Publish the new review** to all 40 teams, with the withdrawal of the first one at the top.

**Bring back early reporting.**

6. **Make reporting easy:** a two-minute form or chat command, without a name if the reporter chooses.
7. **Show that reporting helps:** a monthly summary of near misses and what changed because of them, with credit to teams that want their name shown.
8. **Keep learning separate from performance reviews, in writing.** Incident and near-miss data never go into a person's appraisal. HR and engineering leaders sign this rule.
9. **Fix the rewards.** Stop ranking teams by number of incidents, which rewards hiding. Track instead: near misses reported, time to detect, and share of incidents found by your own monitoring.

**Guardrail.** The engineering-practices group checks three early signs each month. One is near-miss reports (aim back above 25 a month, illustrative). Another is the share of incidents found by your own monitoring. The third is a short quarterly survey: do people feel safe to speak (psychological safety)?

The facilitators send back to its author any review that names a person.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Public withdrawal | Makes everything after believable | Uncomfortable for leaders who signed it |
| Outside facilitator | A neutral, trusted process | Cost of training or hiring |
| Reports without names | More early reports | Harder to follow up. Some weak reports |
| Stop incident-count targets | No reason to hide | Leaders lose a simple but misleading number |

**Where this stops working:** "blameless" does not mean no consequences for deliberate, reckless acts, such as knowingly skipping a required approval. Keep a separate, rare and clearly defined process for those. Then the learning review stays safe for honest mistakes.

**Edge cases and exceptions:**

- **The engineer does not want to join.** Respect that. Rebuild the story from logs, chat and runbooks, and let them check the draft in private.
- **Reports jump, then flood the team.** If reporting returns to 60 a month, the platform team needs time to sort them. If not, reporters learn that nothing happens. Plan the capacity before you restart.

#### Follow-up question and quick answer

> **Follow-up:** A senior leader says "accountability matters. If we name nobody, nobody changes". How do you answer?
>
> **Quick answer:** Accountability moves to the people who own the system fixes, with names and dates on the actions. That is where change happens. Naming the operator made 40 teams quieter, and the group paid with two incidents found by customers.

> 🔗 **Go deeper:** [Why blame makes systems less safe](#sre-postmortems-chaos/h-why-blame-makes-systems-less-safe) · [Psychological safety: the input to every postmortem](#sre-postmortems-chaos/h-psychological-safety-the-input-to-every-postmortem) · [Human error is where the investigation starts](#sre-postmortems-chaos/h-human-error-is-where-the-investigation-starts)

### Q499. Mining 180 postmortems for one shared cause

> **Scenario.** At 19:05 on Sunday a social media group's feed slowed for 40 minutes, its fourth incident this quarter where a slow downstream service spread trouble upstream. Each review led to local fixes in one team. Looking at the last 180 speed reviews, you suspect a third trace back to default timeout and retry settings in one shared client library. How do you confirm the pattern from incident data, fix it at platform level, and show that this type of incident has really gone down?

> **The idea:** When many incidents share a cause, local fixes aren't enough. Change the shared default.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:**

- Many of the group's slowdowns follow the same story: one service gets slow, and the slowness spreads to everything that calls it.
- Each team fixed its own part.
- You suspect the real cause is one shared piece of code that every team uses, with settings that allow too much waiting and retrying.
- You need to prove it, fix it once for everyone, and show the problem has really become smaller.

**The everyday analogy:** in a city, one company supplied the fire doors of every building. All of them are held open by the same hook fitted at the factory. Each fire report blames the people in that building. Then someone reads all 180 reports together and sees the same hook.

Where the analogy stops: a hook can be seen and replaced. A change to a library default cannot be seen, and services stuck on old versions keep the hook for years.

#### Architectural answer

**1. Root cause / core challenge**

Generous default settings turn a slow dependency into an outage upstream (in the services that call it), in two ways.

**Long timeouts hold resources.** Say a call may wait 10 or 30 seconds, while the caller's own time budget is 300 ms. Then every slow call holds a thread, a connection and memory long after the user gave up.

Calls in progress = rate × time held. When the time held rises from 50 ms to 10 s, calls in progress rise 200 times, and pools empty.

**Retries at every layer multiply load.** Take three layers that each make up to 4 tries (1 + 3 retries). One user request can then cause 4 × 4 × 4 = 64 tries on the lowest dependency. This happens exactly when it is slowest.

For scale: say the library uses .NET's standard resilience handler without changes. Microsoft Learn lists:

- 3 retries with waits that grow each time (exponential back-off)
- a 10-second timeout per try
- a 30-second total timeout

Plain `HttpClient` has a 100-second timeout by default. These are fine for general use, but far too long for a feed path measured in hundreds of milliseconds. Check what your library really sets.

Local fixes do not last. Each team changes its own calls, while new services get the same defaults.

**How to confirm the pattern from the data:**

1. **Label all 180 postmortems (incident reviews) with one set of categories:** trigger, how it spread (retry storm, pool exhaustion, thread starvation) and the settings involved. Two reviewers label separately, then agree. Then "a third" is not just what you expected to see.
2. **Link them to the service list and dependency files:** which library version each service ran, and whether it changed the defaults.
3. **Compare two groups:** incidents per service per quarter, for services on defaults and services that changed them, adjusted for traffic. A real effect shows a clearly higher rate for the default group.
4. **Find the signs in traces:** retry counts above 1, try times grouped at the default timeout, and pools filling upstream within minutes of the downstream slowdown.

**2. Production architectural fix**

**First 15 minutes (on Sunday's repeat or the next one): make it stable and protect the feed.** At the edge, open the circuit (stop calls) to the slow dependency. Serve a reduced feed (saved timeline, no extra ranking). Turn off retries to the slow service through the library's live settings, if it has them.

**Platform-level fix.**

1. **Change the defaults in a new library version:**
   - **pass the deadline along:** each call's timeout is the caller's remaining time minus a margin, never a fixed 10 s
   - **retry budget:** retries limited to a share of requests, for example 10% per client (illustrative). Add jitter (random delay). Retry only calls that are safe to repeat (idempotent)
   - **retry at one layer only,** normally the edge. Inner layers fail fast
   - **a circuit breaker per dependency** (stops calls after many failures), with a limit on parallel calls per dependency (bulkhead)
2. **Make these the default,** with clear, reviewed exceptions. Send the real settings as monitoring data, so you can see who uses what.
3. **Release by risk:** feed and messaging paths first. Automatic update tools open the pull requests (code change requests), and a platform dashboard shows how many have updated.
4. **Prove the behaviour with a practice exercise (game day):** add 2 seconds of delay to a middle-layer dependency. Show that upstream p99 (99% finish within it) and pools stay within limits.

**Show that this type of incident has fallen.**

5. **Define the type exactly:** "a downstream slowdown that raised an upstream service's p99 above its SLO (target)". Label every postmortem with it.
6. **Report the rate each quarter,** adjusted for number of services and traffic, split by library version group. Four such incidents a quarter is a small number. So also use early signs: the retry share across all services, tries per user request and game-day results.
7. **Keep the gain:** a rule in the build pipeline rejects services that set timeouts above the platform maximum, or turn off the retry budget, without an approved exception.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Pass the deadline along | Work stops when the user gives up | Every step must pass it on. Old services need adapters |
| Retry budget | No retry storms | Users see some short failures |
| Retries only at the edge | No multiplying | Inner teams lose a safety net they know |
| Central defaults | One fix for all services | A bad default now breaks everyone. Needs release in stages |

**Where this stops working:** the third of incidents may be linked to the library but caused by something else. For example, the same teams may also share an overloaded database. Then changing defaults will not change the rate. The group comparison must rule this out before you spend a quarter on moving services.

**Edge cases and exceptions:**

- **Calls not safe to repeat are retried today.** Some services may rely on retries for writes without idempotency keys (keys that stop a repeat from running twice). Turning retries off is safer, but errors now show. Add idempotency first where needed.
- **Stuck on old versions.** Services that never upgrade keep the old defaults. Fail their builds after a deadline, or add a maximum timeout at the gateway as a backup.

#### Follow-up question and quick answer

> **Follow-up:** Why not let each team keep choosing its own settings, since they know their dependencies best?
>
> **Quick answer:** They can still change them, with a reviewed reason. But 180 postmortems show that local tuning does not stop new services getting the same defaults. Retries also multiply across teams, where no one team is in charge. Defaults are the platform's job.

> 🔗 **Go deeper:** [Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit) · [Pattern: timeout](#dp-resilience/h-pattern-timeout) · [Q182. Game-day findings that never get fixed](#perf-m04/h-q182-game-day-findings-that-never-get-fixed)

### Q500. Proving chat holds before the next cup final

> **Scenario.** At 20:47 during last month's cup final, a social app's live chat delivery fell nine minutes behind, and by 20:55 a third of messages were failing. Twelve teams released fixes over six weeks, and each says its part is done. The next final is in three weeks, with an expected peak of 1.5 times last month's traffic. What proof do you require before the final, how do you test the whole path at that load? How does the group approve event readiness from now on?

> **The idea:** Separate fixes don't prove that the whole path holds. Test it from start to end at the expected load.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:**

- During the last big football final, chat messages arrived nine minutes late, and many never arrived.
- Twelve teams have each fixed their own part.
- The next final is three weeks away and will be busier.
- Nobody has shown yet that all the fixed parts work together at that load.

**The everyday analogy:** at a wedding, the food company, the band, the florist and the hall each say they are ready. But nobody has walked through the whole evening. On the night, the band's speakers trip the hall's fuse just as the food company's ovens are on.

Where the analogy stops: you can only practise a wedding without the real guests. With chat you can practise with fake users at full size, which no wedding can do.

#### Architectural answer

**1. Root cause / core challenge**

Twelve "done" messages prove twelve parts, not one path. Last month's failure was probably an interaction between parts. For example:

- a goal causes a burst of messages
- sending to huge rooms multiplies them (fan-out, one message copied to many users)
- the broker (message system) falls behind
- the delivery service's retries add load
- connection gateways start dropping connections
- this causes a storm of reconnects

Each fix may have moved the blockage to the next team's part.

**The shape of the load matters more than the peak.** Chat at a final is not a smooth line. The start of the match brings a rush of connections. Each goal brings a message spike lasting seconds.

- Say last month's peak was 200,000 messages a second for one minute after a goal (illustrative).
- The target is 1.5 × 200,000 = 300,000.
- Testing at an average of 300,000 a second over an hour is an easier, different test.
- The real test is hitting 300,000 for 60 seconds, within a second of a goal.

**Lag (backlog delay) shows how far behind you were.** Nine minutes of lag at 20:47 means delivery was slower than arrivals for a while. If arrivals were 20% over capacity for 45 minutes, the backlog is 0.2 × 45 = 9 minutes of work.

So the fix must add more than 20% spare above last month's peak, before you even count the 1.5 times growth.

**2. Production architectural fix**

**First 15 minutes (of readiness planning): protect the most important user path.** Define it: messages in rooms for the live match arrive within a few seconds. Then agree the ways to reduce service on the night to protect it, each one tested:

- turn off typing signals and read receipts
- slow mode in large rooms
- a limit on message size and rate per user
- delayed delivery for rooms not about the match

**Proof needed before the final.**

| Evidence | Gate |
|---|---|
| Full-path test at 1.5 times last month's peak, with goal-shaped bursts | Delivery p99 (99% arrive within it) within target. Failure rate under target |
| Spare-capacity test at 2 times (illustrative) | Finds the next blockage and where it starts to break |
| Each fix checked in the combined test | All twelve teams' measures on one dashboard |
| Failure test during load | Lose one zone (data centre) or one broker partition (slice). Delivery stays within target |
| Ways to reduce service | Each switched on and off under load, with the effect measured |
| Capacity plan | Grown in advance, limits raised, growth tested |

**Test the whole path at that load.**

1. **Use fake users from end to end:** test clients that connect with the real protocol, join match rooms of realistic sizes, and send and receive. Azure Load Testing can run up to 400 engine instances per test run at its maximum limit. Default limits are lower, so ask for increases weeks before. Use your own WebSocket test plug-in if the built-in tools do not speak your protocol.
2. **Measure delivery time, not request time.** Pairs of fake senders and receivers stamp each message. The receiver reports the time from send to arrival. That is what fans feel.
3. **Run in production at quiet times, in separate rooms,** with marked fake accounts left out of analytics. Only production has the real gateways, brokers and room sizes. Practise stopping: one command stops all load senders.
4. **Copy the real shape:** the start-of-match connection rush, then goal bursts at the same times as last month, at 1.5 times.
5. **Run it twice:** once now to find the next blockage, and once ten days before the final to confirm.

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

**Approval from now on.** Create an **event readiness review** for every top-level event (finals, elections, award shows). One named event owner is responsible, not twelve teams approving themselves. The review needs:

- the proof table above
- an on-call list with an incident commander (leader)
- a period with no changes
- a go or no-go decision two days before

The owner signs, and the engineering leadership group gets the proof.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Test in production at quiet times | Real parts, real size | Risk to real users. Needs a stop switch and separation |
| Test before production | No risk to users | Gateways, broker sizes and room sizes rarely match |
| Test at 2 times | Shows the next breaking point | Test cost. May need higher limits |
| One central readiness owner | One person answers for the decision | Teams lose some freedom around events |

**Where this stops working:** the match may be much bigger than forecast, for example a home team in extra time. Then 1.5 times may be passed. The tested ways to reduce service, not capacity, save the night. So practise them as seriously as the load test.

**Edge cases and exceptions:**

- **Fake traffic misses real fan behaviour.** Real fans reconnect each time the app opens again, and send floods of emoji. Take reconnect rates and message sizes from last month's logs, not from a guess.
- **Outside services have limits.** Push-notification providers and identity services have their own limits. Include them in the test, or confirm their limits in writing.

#### Follow-up question and quick answer

> **Follow-up:** One team says testing in production is too risky three weeks before a final. What do you say?
>
> **Quick answer:** Agree safety rules: quiet times, separate rooms, fake accounts and a one-command stop. The bigger risk is finding the twelve-team problem on the night, with the whole country watching.

> 🔗 **Go deeper:** [Gamedays](#sre-postmortems-chaos/h-gamedays) · [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio) · [Q454. Salary-arrived pushes trigger a self-made login surge](#perf-m10/h-q454-salary-arrived-pushes-trigger-a-self-made-login-surge)

> **Mini-challenge:** It is Monday, 09:00, on the call to close an incident. At the last month-end, a bank's payment-posting lag grew to 12 minutes over a 60-minute peak. The closing pack has two proofs. A load test at last month-end's hourly average showed no lag. And this month-end passed with no lag at all, with 20% less volume. The programme director wants the incident closed today. Does the evidence prove the fix, and what would you require before you sign?

<details><summary>Answer</summary>

Neither proof is good enough.

- 12 minutes of lag built up over 60 minutes.
- So arrivals were about 12 ÷ 60 = 20% above posting capacity for that hour.
- This month-end's arrivals were 0.8 × 1.2 = 0.96 of the old capacity, just under the line.
- So it would have passed with no fix at all. That is luck with traffic, not proof.
- The load test used an hourly average, so it never copied the surge that peaks inside the hour.

What to require:

1. Replay last month's real second-by-second traffic, at last month's peak plus expected growth (say 1.1 times, illustrative), on data like production.
2. Run it with and without the change, so you know the fix is the reason.
3. Make it a regular control. Before each month-end, the platform owner approves readiness after running that test again. The team that released the fix does not simply declare itself done.

See [Q494](#perf-m10/h-q494-pool-size-fix-coincides-with-falling-evening-traffic), [Q495](#perf-m10/h-q495-proving-to-a-supervisor-the-payment-slowdown-cannot-recur) and [Q500](#perf-m10/h-q500-proving-chat-holds-before-the-next-cup-final).

</details>

## Check your understanding

1. **Which part fills up first when 420 new chat pods start at kick-off and each reads 30 secrets from Key Vault?**

<details><summary>Answer</summary>

The vault's data-plane (data access) limit fills first, not the pods.

- 420 × 30 = 12,600 secret reads.
- Microsoft Learn's limit for secret reads is 4,000 transactions per 10 seconds per vault per region.
- So even perfectly spread out, this needs about 32 seconds of the vault's whole capacity.

Not spread out, pods get 429 (too many requests) errors, crash and read all 30 secrets again after restarting. Copy the secrets once per cluster, and add pods more slowly ([Q483](#perf-m10/h-q483-scale-out-pods-trip-key-vault-throttling-at-kick-off)).

</details>

2. **Which part fills up first when a social network's timeline values grow from 40 KB to 600 KB, while reads stay at 20,000 a second?**

<details><summary>Answer</summary>

The network of the cache nodes (servers) fills first, not their operations per second.

- Bytes moved = rate × size.
- Before: 20,000 × 40 KB = 0.8 GB/s.
- Now: 20,000 × 600 KB = 12 GB/s, about 96 Gbit/s.

Large answers also delay small commands on the same connection. In .NET, every value over 85,000 bytes goes to the large object heap, which adds memory clean-up (GC) pauses in the feed service. Plan cache capacity in bytes per second ([Q475](#perf-m10/h-q475-timeline-keys-grow-fifteenfold-and-saturate-cache-network)).

</details>

3. **Abandoned carts with no TTL have filled the memory. What happens if you then change Azure Managed Redis from `volatile-lru` to `allkeys-lru`?**

<details><summary>Answer</summary>

Removing keys starts working, but it removes the wrong ones. Live carts can now be removed too. If carts exist only in Redis, shoppers lose their baskets.

Under the default `volatile-lru`, only keys with a TTL (expiry time) can be removed. That is why busy session and price keys went while dead carts stayed. Instead:

- scan `cart:*` slowly
- set expiries with a random part on carts not used for over 30 days
- give every key a TTL

See [Q474](#perf-m10/h-q474-abandoned-carts-without-ttl-fill-the-cache).

</details>

4. **An offline nonclustered index build on Azure SQL Database is blocking order inserts. What happens if you cancel it at 40%?**

<details><summary>Answer</summary>

Microsoft Learn says accelerated database recovery is always on in Azure SQL Database. So rollback (undo) is instantaneous, however long the transaction ran. The shared lock goes, inserts start again and checkouts recover.

Waiting is the real risk. Index builds do not move at a steady speed. So "9 more minutes" may be much more, with 30% of checkouts failing all that time. Build the index later, online or at a quiet time ([Q486](#perf-m10/h-q486-offline-index-build-blocks-order-inserts-at-release)).

</details>

5. **Payday pushes cause a sudden rush of logins, and the token service throttles. Do you add more pods, or serve refresh requests first and reject new full logins? Why?**

<details><summary>Answer</summary>

Find the limit first. If the credential store is full, more pods only add more competition for it.

Refresh requests are cheap: a customer with a valid refresh token needs no full password and device check. Serving them first lets most customers in at little cost. New full logins get a friendly "try again in a minute" screen with a retry delay set by the server.

Grow the tier that keeps no data only if the store has spare capacity ([Q454](#perf-m10/h-q454-salary-arrived-pushes-trigger-a-self-made-login-surge)).

</details>

6. **A bad deploy put broken thumbnails on 2% of paths. Would you purge the whole CDN or only those paths?**

<details><summary>Answer</summary>

Only those paths. Even better, publish new URLs that contain a hash of the content.

Each Front Door edge site keeps its own cache. So a full purge (delete all) makes every site miss every file at once.

- With a 97% hit ratio (illustrative), the origin normally sees 3% of requests.
- In the full purge it saw 30 times that, about 90%.
- Video start time rose from 0.8 s to 8 s.

Make "purge all" need a second person to approve ([Q467](#perf-m10/h-q467-full-cdn-purge-sends-thirty-times-traffic-to-origin)).

</details>

7. **Quick calculation: a shared payments gateway has 40,000 queued messages, and finishing takes about 25 minutes. How fast is it really clearing the queue? How much can it finish between 16:50 and midnight?**

<details><summary>Answer</summary>

- Little's law gives speed = queue ÷ wait = 40,000 ÷ 1,500 s, about 27 messages a second.
- From 16:50 to midnight is 7 hours 10 minutes, or 25,800 s.
- So 27 × 25,800 is about 700,000 messages.

So the war-room question is not which brand goes first. It is which work must finish tonight. Process the deadline deposits first, and delay statements and internal transfers ([Q457](#perf-m10/h-q457-tax-year-deadline-floods-a-shared-mainframe-gateway)).

</details>

8. **Quick calculation: a database is 95% busy, and then traffic falls by 30%. About how much does queueing fall? Why does that matter when you close an incident?**

<details><summary>Answer</summary>

- How busy it is falls to 0.95 × 0.7, about 67%.
- The waiting factor ρ ÷ (1 − ρ) falls from 0.95 ÷ 0.05 = 19 to 0.67 ÷ 0.33, about 2.
- That is about nine times less waiting, with no change at all.

So a fix made just before traffic fell proves nothing by itself. Replay the original load with and without the change. Also check side effects, such as three times more lock waits ([Q494](#perf-m10/h-q494-pool-size-fix-coincides-with-falling-evening-traffic)).

</details>

> **Module 10 is complete.** All 500 answers in the bank are published. Each question number in the [master index](#perf-index) links straight to its answer.

## Summary

- First stop the harm and protect the most important journey.
- Retries, expired keys and backlogs can keep a system down after the cause is gone.
- Watch slow growth in memory, data and cache sizes before it becomes an incident.
- Give outside services time limits, backups and an owner.
- Prove the fix under the same load, and share the lesson without blame.

## Next steps

- [Master index · Performance engineering](#perf-index)
- [Module 9 · Tricky and counter-intuitive questions](#perf-m09)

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
- [Prometheus: recording rules and missed iterations](https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/)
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
