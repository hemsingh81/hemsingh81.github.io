---
title: Chapter 4 · SLIs, SLOs, SLAs and error budgets
track: Observability and SRE
date: 2026-12-02
summary: How to turn "is it reliable?" into numbers both Product and Operations trust, by designing SLIs as good events over valid events, measuring latency with thresholds and histograms rather than averages, choosing request-based or window-based SLIs, pricing each extra nine, separating SLOs from SLAs, budgeting across dependencies, and running an error budget policy with freeze rules and release gates, computed in KQL and PromQL and kept as code, told through PulsePay's month-2 war between shipping and stability.
---

## In short

Reliability arguments go round in circles because nobody has agreed what "reliable" means. Product says the platform is fine ("average latency is 120 ms!"). Operations says it's on fire ("we had a blackout and lost a payout!"). Both are quoting true numbers. Neither number describes what a merchant's customer experiences at the checkout.

The fix is four definitions, in order:

1. **SLI (service level indicator):** a measurement of what users experience, written as **good events ÷ valid events**. "The proportion of valid checkout requests that succeed." "The proportion of successful checkout requests served in under 800 ms."
2. **SLO (service level objective):** a target for an SLI over a window. "99.9% of valid checkout requests succeed, over a rolling 30 days."
3. **Error budget:** what the SLO allows to go wrong: **1 − SLO**. At 99.9% over 30 days, that's **43.2 minutes** of full downtime, or **30,000** failed checkouts out of 30 million. It's a spending allowance, not a failure.
4. **SLA (service level agreement):** a contract with customers, with money attached. It must be **looser** than the SLO, so you breach your own objective, and fix things, long before you owe anyone credits.

And one agreement that makes the numbers matter: an **error budget policy** that says what happens when the budget runs low. While there's budget, ship. When it's gone, the release train stops for that service until reliability work brings it back. That turns the Product versus Ops argument into arithmetic.

PulsePay's two flagship SLOs, which every chapter in this track uses:

| Service | SLI | SLO | Budget per 30 days |
|---|---|---|---|
| Checkout | Valid checkout requests that succeed | **99.9%** | 43.2 minutes, or 0.1% of requests |
| Checkout | Successful checkout requests served in under 800 ms | **99%** (the same as "p99 under 800 ms") | 1% of requests may be slower |
| Payouts | Payouts that reach a final state within 15 minutes of creation | **99.5%** | 0.5% of payouts may be late or lost |

> 🔗 **Deep dive:** this chapter defines SLOs and budgets. Alerting on how fast the budget burns (the 14.4× and 6× burn-rate windows) is [Chapter 5](#sre-burn-rate). Composite availability maths, which you need when one service depends on several, is taught in [Composite SLAs: the maths every architect must do by hand](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand); this chapter applies it without repeating it. Messaging-specific SLOs (lag, time to drain) are in [SLOs for a messaging system](#messaging-operations/h-slos-for-a-messaging-system).

## The 3:00 AM outage

### Month 2, Tuesday 03:00: the page that proved nothing

At 03:00 on a Tuesday in month 2, Anjali Wagh's phone goes off: `checkout-api CPU > 85% for 10 minutes`. It's the fourth CPU page this week. She opens the dashboard. Average latency: 118 ms. Error rate: 0.04%. Pods: healthy. She acknowledges it, writes "auto-resolved, no impact" in the channel, and goes back to sleep.

She's wrong, and the system gave her no way to know. In those ten minutes, a cache node in Azure Managed Redis was failing over. Requests that missed the cache fell through to Azure SQL, and about **one checkout in fifty** took between 3 and 5 seconds. A Manchester homeware merchant running a flash sale lost dozens of shoppers at the payment page. None of that moved the average. None of it raised the error rate, because slow isn't an error. The only signal that fired was CPU, which isn't something users feel.

By 09:00 the merchant's operations manager has emailed support: "Your checkout hung for four or five seconds all morning. Our basket abandonment doubled." Ashwini forwards it to the operations channel with one line: "Our dashboards say 118 ms. Which of us is wrong?" Nobody is. That's the problem.

### Tuesday 10:00: two true numbers, one war

At 10:00 there's the weekly operations review. It has become a ritual of mutual frustration.

**Vidya Panse**, Head of Product, opens with her slide. Uptime last month: **99.97%**, from the synthetic ping. Average checkout latency: **120 ms**. Six competitor features are waiting. She wants to move from weekly releases to **daily**. "We're reliable. We're just slow to ship."

**Chandrakant Mahale**, Head of Operations, has his own slide. Month 1: the 45-minute blackout in week 1 and the lost £18,420 payout. This morning's 03:00 page. A complaint from a large merchant's CTO about "four-second checkouts during peak". He wants a **six-week deploy freeze**. "Every release is a risk. We're not reliable. We're lucky."

Then the sales director, sitting in for the first time, mentions that the three enterprise contracts signed last quarter promise merchants **99.99% availability**, with service credits. Nobody in the room had seen those contracts. Sayali Jog writes "4 min 19 s/month" on a sticky note and slides it to you.

```mermaid
timeline
  title Month 2, the Product vs Ops war
  section Monday
    Flash sale : 2 percent of checkouts take 3 to 5 seconds, unseen
  section Tuesday
    03.00 : CPU page, acknowledged as no impact
    10.00 : Ops review, 99.97 percent uptime vs a 6-week freeze request
    10.40 : The 99.99 percent contracts surface
    11.15 : Sharad asks for one number both sides trust
  section Wednesday to Friday
    SLI workshop : You and Sayali define good and valid events
    Backfill : Last 30 days measured against the new SLIs
  section Week 2 of month 2
    Policy signed : Error budget policy agreed by Vidya and Chandrakant
    Gate live : Release pipeline checks the budget before production
```

*Two leaders quoting true numbers that measured different things. The week ended with one set of numbers and a policy both signed.*

### 11:15: "Give me one number we both trust"

**Sharad Gharpure**, the CTO, ends the meeting with a question to you. "Vidya's numbers say we're fine. Chandrakant's say we're not. Both can't be right about what our merchants feel. Give me one number we both trust, and a rule for what we do when it's bad."

Over the next three days you and Sayali take the existing numbers apart:

- **The 99.97% uptime** came from a synthetic probe calling `GET /health` on `checkout-api` once a minute. During the week-1 blackout, `/health` kept returning `200`, because the failure was in `payments-svc`'s configuration, not in `checkout-api`'s process. The probe measured "is the pod alive?", not "can a shopper pay?".
- **The 120 ms average** was real. It was also mostly fast cache hits, which drown the slow tail. When you compute percentiles from the same data, the **p99 is about 4 seconds**. One shopper in a hundred waits longer than four seconds to pay.
- **The error rate** counted only `5xx` responses logged by `checkout-api`. Requests that timed out at Azure Front Door never reached the API's logs, and the browser's failures (Chapter 3's CORS story) never reached any server at all.
- **The 99.99% promise** would allow 4 minutes and 19 seconds of downtime a month. The week-1 blackout alone was 45 minutes. So was PulsePay in breach of contract? Nobody could say, because the contracts didn't define how availability is measured.

When the new SLIs are backfilled over the previous 30 days, the picture is clear and uncomfortable for both leaders:

| Measure | Old number | New SLI, last 30 days | Target | Verdict |
|---|---|---|---|---|
| Checkout availability | 99.97% (ping) | **99.82%** of valid requests succeeded | 99.9% | Budget overspent: 180% used |
| Checkout latency | 120 ms average | **98.5%** of successful requests under 800 ms | 99% | Failing |
| Payout completion | Not measured | **99.1%** final within 15 minutes | 99.5% | Failing |

Vidya isn't happy, because the numbers say PulsePay isn't as reliable as she thought. Chandrakant isn't happy either, because the numbers also say that **most weeks are fine**: nearly all the overspend came from two bad days: the Redis failover behind this morning's page, and a bad deploy that briefly broke card payments for one acquirer. (The week-1 blackout falls outside this rolling 30-day window; it is counted in its own postmortem.) A six-week freeze would have punished 28 good days for 2 bad ones. Both of them can work with that.

> **Aha!** The SLO doesn't settle the argument by picking a winner. It settles it by giving the argument a **currency**. Vidya can spend budget on speed. Chandrakant can demand reliability work when the budget is gone. Neither has to win a debate in a meeting room any more.

## How it works under the hood

### A punctuality target, not a promise of perfection

Think of a railway. No railway promises that every train arrives on time. It publishes a **punctuality measure**: "the share of trains arriving within five minutes of the timetable". That's an SLI. It sets a **target**: "92% over the year". That's an SLO. The 8% it can miss is its **budget**: room for leaf fall, signal failures and engineering works. And separately, it may have a **passenger charter** that refunds part of your ticket if your train is more than an hour late. That's an SLA: a contractual promise, much looser than the internal target, with money attached.

Three things make the railway's measure work, and they're the same three that make an SLI work:

1. It measures **what passengers feel** (arrival time at their station), not what engineers can see (whether the engine's running).
2. It **defines the denominator**: cancelled trains count; trains cancelled a week in advance don't.
3. It has a **threshold** (five minutes), not an average. An average delay of two minutes can hide a train that was three hours late.

```mermaid
flowchart LR
  Users["What users feel<br/>pay, get paid, quickly"] --> SLI["SLI<br/>good events over valid events"]
  SLI --> SLO["SLO<br/>target over a rolling window"]
  SLO --> Budget["Error budget<br/>1 minus SLO"]
  Budget --> Policy["Error budget policy<br/>ship, slow down or freeze"]
  Policy --> Work["Engineering priorities<br/>features vs reliability"]
  SLO --> SLA["SLA<br/>contract, looser target, credits"]
  Budget --> Alerts["Burn-rate alerts<br/>Chapter 5"]
```

*Everything hangs off the SLI. Get that wrong and every number downstream is precisely wrong.*

**In plain English:** an SLO is a promise to yourselves about how often users get a good experience, measured in a way everyone agrees on, with an explicit allowance for things going wrong. The allowance is what makes it usable: it tells you how much risk you can still afford this month.

Where the analogy breaks: a railway counts *trains*, so a late rush-hour train carrying 1,000 people counts the same as a late empty one at midnight. PulsePay's checkout SLI counts *requests*, which is closer to counting passengers. Which of the two you count is a real design choice, and it comes back below as request-based versus window-based SLIs.

> **Boundary check:** an SLO doesn't make anything more reliable. It measures, and it decides priorities. A team that sets a beautiful SLO and changes nothing about how it releases, alerts or fixes will simply have a precise record of its unreliability.

### SLI design: good events over valid events

An SLI is always a **ratio between 0 and 1**: the number of good events divided by the number of valid events. Writing it that way forces three decisions that vague metrics hide.

**What's an event?** For checkout, one request to `POST /v1/checkouts`. For payouts, one payout. For a data pipeline, one record or one batch (the data SLOs in [Quality and governance](#de-quality-governance) use this shape for freshness and completeness).

**What's valid?** Events that the service is accountable for. For checkout, PulsePay excludes:

- Client errors the shopper or merchant caused: `400`, `401`, `403`, `404`, `409` and `422`. Their own bad input isn't the service failing.
- Synthetic traffic: probes, load tests and the end-to-end trace test from Chapter 3, marked with the `pulsepay.synthetic` baggage key.
- Health checks and other non-user routes.

It deliberately **keeps** `429 Too Many Requests` (PulsePay throttled a real shopper; that's PulsePay's failure) and `408` and gateway timeouts (the shopper waited and got nothing).

**What's good?** For availability: a response that isn't a `5xx` and isn't a `429`. For latency: a successful response served faster than the threshold.

```mermaid
flowchart TB
  All["All requests to the checkout route<br/>31.2 million"] --> NotSynth{"Synthetic or<br/>health check?"}
  NotSynth -->|"yes, 0.4 million"| Out1["Excluded"]
  NotSynth -->|"no"| ClientErr{"Client error<br/>400, 401, 403, 404, 409, 422?"}
  ClientErr -->|"yes, 0.8 million"| Out2["Excluded"]
  ClientErr -->|"no"| Valid["Valid events<br/>30.0 million"]
  Valid --> Good{"5xx, 429 or timeout?"}
  Good -->|"no"| GoodE["Good events<br/>29.946 million"]
  Good -->|"yes"| Bad["Bad events<br/>54,000"]
```

*Month 2's backfill: 29,946,000 good out of 30,000,000 valid is 99.82%. The 54,000 bad events were 180% of a 30,000-event budget.*

> **Watch out!** Every exclusion is a place to hide failure. "Exclude `404`s" is reasonable until a bad deploy breaks routing and every checkout returns `404`. PulsePay caps it: if `404`s on the checkout route exceed ten times their normal rate, they're counted as bad. Review your exclusions whenever an incident didn't show up in the SLI.

**In plain English:** an SLI is a fraction: of the attempts that should have worked, how many did? The hard part isn't the division. It's agreeing which attempts count at all, and what "worked" means.

**The everyday analogy:** a school's exam pass rate. Pupils who were ill and sat the paper later aren't in the denominator. A pupil who turned up and handed in a blank paper is, because the school was accountable for teaching them. Argue about the denominator in advance, calmly, and the pass rate means something. Argue about it on results day, and it means whatever the loudest person wants.

**Edge cases and exceptions:**

- **Retries inflate both sides.** A shopper who gets a `503`, then presses Pay again and succeeds, produces one bad event and one good one. That's usually right (they did hit a failure), but an aggressive client that retries five times turns one bad moment into five bad events. Know your clients' retry behaviour before you read the number.
- **Client disconnects.** A shopper who closes the tab mid-request leaves a request with no response (some proxies log it as `499`). Count it as bad only if the server was already slow when they gave up, for example over the latency threshold; otherwise exclude it, or impatient shoppers become your outages.
- **Partial success.** A checkout that takes the payment but fails to send the receipt email returned `201`. If the receipt matters to the journey, it needs its own SLI on the notification path, not a quiet asterisk on checkout's.
- **Errors that hide as success.** A `200` with `{"status": "error"}` in the body is a failure the status-code rule can't see. Either fix the API to use proper codes, or count from a business event instead.

> **Mini-challenge:** classify each checkout request as excluded, good or bad under PulsePay's rules: (a) a `422` for an expired card, (b) a `503` during a deploy, (c) a synthetic probe that got a `500`, (d) a `429` because one merchant's traffic was throttled, (e) a `404` in a minute when `404`s ran at 30 times their normal rate.
>
> <details><summary>Answer</summary>
>
> (a) Excluded: the shopper's input. (b) Bad: a deploy is PulsePay's change. (c) Excluded from the SLI, though the probe's own alert should still fire. (d) Bad: PulsePay throttled a real shopper. (e) Bad: the cap kicks in above ten times the normal rate, because a sudden `404` storm usually means broken routing, not shoppers typing bad URLs.
>
> </details>

### Where you measure decides what you can see

The same checkout can be measured at four places, and each sees a different subset of failures.

**In plain English:** a failure is only counted if the place doing the counting can see it. Measure too far inside the system and the failures in front of it vanish from your numbers.

```mermaid
sequenceDiagram
  participant B as Shopper's browser
  participant FD as Azure Front Door
  participant API as checkout-api
  participant PAY as payments-svc
  B->>FD: POST /v1/checkouts
  alt CORS or network failure
    B->>B: blocked before it leaves, only the browser SDK sees it
  else Front Door times out waiting for the origin
    FD->>API: forwarded
    API->>PAY: authorise payment
    PAY--xAPI: no answer in time
    FD-->>B: 504 at the edge, API logs may show nothing or a later 500
  else normal path
    FD->>API: forwarded
    API->>PAY: authorise payment
    PAY-->>API: approved
    API-->>FD: 201 in 140 ms
    FD-->>B: 201
  end
```

*The browser sees everything but is noisy. The edge sees what the shopper got from you. The service sees only what reached it.*

| Measurement point | Sees | Misses | PulsePay use |
|---|---|---|---|
| Browser (RUM) | Everything the shopper experiences | Nothing, but includes their bad Wi-Fi | Diagnostic SLI, trend only |
| Edge (Front Door logs) | Every request that reached PulsePay, including edge timeouts | Requests the browser never sent | **Primary availability and latency SLIs** |
| Service (`checkout-api` telemetry) | Requests that reached the service | Edge timeouts, routing failures | Per-service SLOs, diagnosis |
| Synthetic probe | One scripted path, on a schedule | Most real-world variety | Low-traffic coverage, early warning |

Measuring at the edge is the right default for a customer-facing SLO. Service-level SLIs are still useful as **internal** SLOs for the teams that own each service, which is where dependency SLOs come from.

**The everyday analogy:** judging a restaurant's service. At the kitchen pass, every plate looks on time. At the table, you see the plates that went cold while a waiter was busy. Standing on the pavement, you also see the people who gave up queueing at the door. Each vantage point is honest; each sees a different restaurant.

> **Boundary check:** the edge sees only what reached the edge. DNS failures, a shopper's broken mobile connection and a browser blocking a request never arrive, so an edge SLI can be green while shoppers on one mobile network can't pay. That's why the browser view stays as a diagnostic trend, even though it's too noisy to be the official number.

**Edge cases and exceptions:**

- **Cached responses flatter the edge.** If the edge serves some responses from cache, they're fast and successful by definition. Keep cacheable routes out of an SLI meant to measure the origin, or give them their own.
- **Platform health probes.** Load balancers and the edge send their own probes to origins. They aren't shoppers: exclude them by user agent or route, or a dead origin's probe failures count against the SLO twice.
- **Two places, two numbers.** The edge says 99.82% and `checkout-api` says 99.95%. That gap isn't a bug: it's the failures in front of the service. Track the gap as a number of its own; a sudden widening means the edge, routing or network has changed.

### The latency SLI is a threshold, not an average

A latency SLI counts **fast enough** events: "successful checkout requests served in under 800 ms". The SLO then says what share must be fast: 99%.

**In plain English:** instead of asking "how fast are we on average?", ask "how many people waited too long?" The second question has an answer you can count and budget.

That's mathematically the same statement as "p99 latency under 800 ms" over the same set of requests: if 99% of requests are under 800 ms, the 99th percentile is under 800 ms. But writing it as a ratio has three advantages:

- It's an SLI like any other: good over valid, with the same budget arithmetic and the same burn-rate alerts.
- It can be computed **exactly** from a counter of requests faster than 800 ms, without estimating a percentile.
- It composes over time and across instances. You **can't average percentiles** (the mean of ten pods' p99s isn't the fleet's p99), but you can add up counts of fast requests from ten pods and divide by the total.

For services where a single threshold is too blunt, use two: PulsePay's internal SLO for `fraud-svc` is "90% under 100 ms and 99% under 400 ms".

**The everyday analogy:** a pizza shop that promises "delivered within 30 minutes". It doesn't track its average delivery time; it counts late pizzas. A night where most pizzas take 12 minutes and a few take 90 has a lovely average and a pile of refunds.

> **Boundary check:** a threshold counts *whether* a request was slow, not *how* slow. A checkout at 900 ms and one at 30 seconds are both just "not fast". That's usually fine for budgeting, but it means a second, looser threshold (or a p99.9 watched on a dashboard) is worth having when the extreme tail matters.

**Edge cases and exceptions:**

- **Fast failures look fast.** If failed requests count in the latency SLI, an outage that returns instant `500`s *improves* latency. That's why PulsePay's latency SLI covers successful requests only, and failures are the availability SLI's job.
- **Timeouts fall between the two.** A request that times out at the edge isn't successful, so it's out of the latency SLI; make sure the availability SLI counts it as bad, or it vanishes from both.

### Why averages lie: a worked example

Here's the month-2 checkout latency, reduced to a sample of 10,000 successful requests that preserves the shape:

| Path | Requests | Latency each | Total time |
|---|---|---|---|
| Fast path, cache hit | 8,850 | 50 ms | 442,500 ms |
| Normal path, SQL read | 1,000 | 150 ms | 150,000 ms |
| Slow path, cache miss during Redis failover plus a lock wait | 150 | 4,050 ms on average (3.9 to 4.2 s) | 607,500 ms |
| **Total** | **10,000** | | **1,200,000 ms** |

```mermaid
pie title Month 2 checkout sample, 10,000 requests by path
  "Fast path, 50 ms, 8,850" : 8850
  "Normal path, 150 ms, 1,000" : 1000
  "Slow path, about 4 s, 150" : 150
```

*The slow slice is too thin to see on a pie, and that's the point. It's 1.5% of requests and half of all the waiting.*

Now compute the statistics everyone quotes:

- **Mean** = 1,200,000 ÷ 10,000 = **120 ms**. Vidya's number. True.
- **Median (p50)**: sort the requests; the 5,000th is on the fast path. **50 ms.**
- **p90**: the 9,000th request. The first 8,850 are fast; positions 8,851 to 9,850 are the normal path. **150 ms.**
- **p95**: the 9,500th. Still the normal path. **150 ms.**
- **p99**: the 9,900th. Positions 9,851 to 10,000 are the slow path. **About 4 s.**
- **Share under 800 ms**: 9,850 ÷ 10,000 = **98.5%**, below the 99% SLO.

So "average 120 ms" and "p99 of 4 seconds" are the same data. The average is dominated by the 88.5% of requests that were fast, while the slow 1.5% spent **half** of all the waiting time (607,500 of 1,200,000 ms). At 30 million checkouts a month, 1.5% is **450,000 shoppers** waiting four seconds at the moment they're deciding whether to pay.

Two more reasons averages mislead:

- **Heavy-tailed distributions.** Latency is bounded below (nothing is faster than the network) and unbounded above. The mean is pulled around by a few outliers and hides the shape.
- **Per-user experience compounds.** A shopper's checkout makes several calls. If each has a 1% chance of being slow, a page that makes five of them is slow for about 5% of shoppers (1 − 0.99⁵ ≈ 4.9%). Your p99 per call is closer to your p95 per shopper.

> **Mini-challenge:** if the 150 slow requests were fixed to take 150 ms like the normal path, what would the mean, the p99 and the share under 800 ms become?
>
> <details><summary>Answer</summary>
>
> Total time becomes 442,500 + 150,000 + (150 × 150) = 615,000 ms, so the mean is **61.5 ms**. The 9,900th request is now on the 150 ms path, so the **p99 is 150 ms**. Every request is under 800 ms, so the share is **100%**. Fixing 1.5% of requests halves the mean and cuts the p99 by more than 25 times, which is why tail latency work pays off far more than its share of traffic suggests.
>
> </details>

> **Boundary check:** a percentile needs enough data to mean anything. The p99 of 50 requests is the single slowest request, and the p99.9 of 500 is too. For quiet services or short windows, report the share under the threshold, which stays meaningful at any volume, instead of a high percentile.

### Computing percentiles honestly: histograms and bucket boundaries

Production systems don't keep every request's latency. They keep a **histogram**: counts of requests in latency buckets. OpenTelemetry's `http.server.request.duration` is a histogram in seconds, and the semantic conventions recommend default bucket boundaries of 5, 10, 25, 50, 75, 100, 250, 500, 750 ms, then 1, 2.5, 5, 7.5 and 10 s.

Spot the problem: **800 ms isn't a boundary**. A query asking "how many requests were under 800 ms?" has to guess what share of the 750 ms to 1 s bucket was under 800, by linear interpolation. With a long tail, that guess can be wrong by more than the whole error budget.

The rule: **every SLO threshold must be an exact bucket boundary.** PulsePay configures a view on the checkout services with boundaries at 50, 100, 200, 300, 500, **800** ms, 1, 2, 4 and 8 s. The code is in the implementation section. Then "requests under 800 ms" is an exact count (the cumulative bucket `le="0.8"` in Prometheus), not an estimate.

Two more traps:

- **Percentiles from sampled traces are estimates.** Application Insights stores sampled requests with an `ItemCount` weight. Use `percentilesw(DurationMs, ItemCount, 99)` in KQL, and prefer unsampled metrics for SLIs. Traces diagnose; metrics count. (Chapter 3 made the same point from the other side.)
- **Don't compute an SLI from a percentile of percentiles.** Prometheus's `histogram_quantile` over summed buckets is fine; averaging per-pod p99 values isn't.

**A worked example: how big the interpolation error can get.** Suppose, in a month with a long Redis failover, 500,000 successful checkouts land in the default 750 ms to 1 s bucket (illustrative). Linear interpolation assumes they're spread evenly, so it counts 20% of them (100,000) as under 800 ms and 400,000 as slow. If the cache-miss path actually clusters at about 780 ms, all 500,000 were fast. The estimate is out by 400,000 events, more than the latency SLO's whole budget of about 300,000 (1% of 30 million). Put a boundary at 800 ms and the error disappears.

> **Boundary check:** an exact boundary makes the *count* exact; it does nothing for percentiles between boundaries, which stay estimates. And boundaries are fixed per instrument: if Product later moves the threshold to 600 ms, you need a new boundary and a full window of new data before the SLI is exact again.

**Edge cases and exceptions:**

- **Changing buckets mid-window.** Older data has no `le="0.8"` series, so a 30-day query silently counts only the days since the change. Add new boundaries alongside the old ones, note the date in the SLO document, and don't report the new SLI until a full window has passed.
- **Units.** OpenTelemetry's HTTP duration is in seconds, so the boundary is `0.8`, not `800`. A boundary of `800` puts every request in the first bucket and reports a perfect latency SLI.

### Request-based vs window-based SLIs

There are two ways to turn events into an SLI over 30 days.

**In plain English:** you can count failed requests, or you can count broken minutes. The first measures how many people you let down; the second measures how long you were down.

**Request-based (occurrences):** count all good and valid events in the window and divide. 29,946,000 ÷ 30,000,000 = 99.82%. Every request counts equally.

**Window-based (time slices):** split the window into slices (one minute is typical) and classify each slice as good or bad by a rule ("good if at least 99% of requests in that minute succeeded and the minute's p99 was under 800 ms"). The SLI is good minutes ÷ total minutes. 30 days is 43,200 minutes; at 99.9%, 43 bad minutes are allowed.

They give different answers when traffic isn't flat, which it never is. Take two ten-minute total outages, one at 03:00 when PulsePay handles about 200 checkouts a minute, and one at 12:30 during lunchtime peak at about 6,000 a minute:

| | 03:00 outage | 12:30 outage |
|---|---|---|
| Failed checkouts | 2,000 | 60,000 |
| Request-based budget used (30,000 failures allowed) | **6.7%** | **200%**: the budget is gone twice over |
| Window-based budget used (43.2 bad minutes allowed) | **23%** | **23%** |

Which is right? It depends on what you want the SLO to mean.

- **Request-based** matches business impact: the lunchtime outage hurt 30 times more shoppers, and the budget says so. It's PulsePay's choice for checkout. Its weakness: a low-traffic service's SLI swings wildly on a handful of requests, and a total outage at night barely registers.
- **Window-based** matches "how long were we broken?", which is how contracts and status pages usually talk. It treats every minute the same, so it's stable for low-traffic services. Its weakness: it ignores how many people were hurt, and a slice rule ("99% of requests in the minute") is another threshold to argue about.

PulsePay uses request-based SLOs for checkout and payouts, a window-based measure for the SLA (because the contract talks about minutes), and window-based SLOs for low-traffic internal services such as the merchant onboarding API, where 40 requests an hour make a request-based SLI noisy.

> **Interview tip:** when asked "request-based or time-based?", give the 03:00 versus 12:30 example. It shows you understand that the choice decides whether your budget measures **people affected** or **time broken**, and that you'd pick deliberately per service.

**The everyday analogy:** a train company can report delays as "passengers delayed" or as "minutes of delay on the line". A 20-minute signal failure at 08:15 and the same failure at 23:15 cost the same minutes and wildly different numbers of passengers. Neither report is dishonest; they answer different questions.

> **Boundary check:** a window-based SLI is only as good as its slice rule, and every slice rule is a threshold you'll be asked to defend. A minute at 99.85% success is "bad" under a 99.9% rule and "good" under 99.8%, so the budget can jump with a one-character config change. Write the rule into the SLO document and change it only at a quarterly review.

**Edge cases and exceptions:**

- **Empty minutes.** KQL 4 below treats a minute with no requests as good. Measured at the service, a total outage in which no request arrives looks like a run of perfect, empty minutes. Measure window-based SLIs at the edge, or treat a minute as bad when traffic falls far below its normal level for that time of day.
- **Low traffic makes request-based noisy and window-based coarse.** At 40 requests an hour, most minutes hold zero or one request, so one failure turns a whole minute bad. For such services, longer slices (five minutes) or a longer window (90 days) give a steadier number.

### Choosing SLO targets

A target is a product decision dressed as an engineering number. Four inputs, in this order:

1. **What do users need?** Shoppers abandon a checkout that hangs for seconds; merchants tolerate a payout that takes ten minutes but not one that vanishes. Start from the user's tolerance, not from the system's current performance.
2. **What does the system do today?** Backfill the SLI over the last 30 to 90 days. A target far above current performance is a wish; a target equal to it is a ratchet that never lets you spend anything.
3. **What do dependencies allow?** You can't be more available than your hard dependencies combined (more on that below).
4. **What does each extra nine cost?** The next section.

Then apply three rules of thumb:

- **Start lower than you'd like, and tighten.** It's far easier to raise a target after three good months than to lower one after promising it.
- **Not every service needs the same target.** The merchant dashboard's reports page doesn't need checkout's 99.9%.
- **Fewer SLOs, taken seriously.** Two or three per user journey. An SLO nobody acts on is a dashboard, not an objective.

**In plain English:** pick the lowest target at which users stay happy, check that today's system can roughly meet it, and only then ask whether a higher one is worth paying for.

**A worked example: how checkout got 99.9%.** You and Sayali take the four inputs in order:

| Input | What you found | Effect on the target |
|---|---|---|
| User need | Shoppers retry a failed payment once at most, then many abandon | Failures matter a lot: at least 99.9% |
| Today's system | Backfill: 99.82%, 99.94%, 99.95% over three months | 99.9% is met two months in three: achievable with work |
| Dependencies | Five hard components multiply to about 99.75% at face value | Needs fallbacks and two acquirers to reach 99.9% |
| Cost of the next nine | 99.95% needs active-active for `payments-svc`, not funded | Stop at 99.9% this year |

The answer isn't the highest number anyone could defend. It's the number where all four rows agree.

> **Boundary check:** a target derived from history inherits history's blind spots. If the SLI was mismeasured last quarter (measured inside the service, say), backfilled performance looks better than it was, and the target you set from it is too tight. Fix the measurement first, then choose.

**Edge cases and exceptions:**

- **A new service with no history.** Set a provisional SLO from the user need, label it provisional, and review after one full window. Don't attach a budget policy until the number has settled.
- **Seasonal peaks.** A rolling 30-day window that includes the peak sale weekend behaves differently from one that doesn't. Agree in advance whether the target is the same in peak season, rather than discovering in December that the budget has gone.

```mermaid
quadrantChart
  title PulsePay services, user impact of failure vs cost of the next nine
  x-axis Low cost of next nine --> High cost of next nine
  y-axis Low user impact --> High user impact
  quadrant-1 Hold the line, fund it carefully
  quadrant-2 Tighten the SLO
  quadrant-3 Keep it modest
  quadrant-4 Loosen or leave
  checkout-api: [0.7, 0.92]
  payments-svc: [0.75, 0.88]
  payout-worker: [0.4, 0.8]
  fraud-svc: [0.55, 0.7]
  merchant-api: [0.35, 0.55]
  notification-worker: [0.25, 0.3]
  Reports page: [0.3, 0.15]
```

*Payouts sit top-left: high impact, and the next nine is cheap (per-message settlement and a dead-letter alert, from Chapter 3). That's where the target tightened first.*

### The cost of each extra nine

Each nine divides the budget by ten. Here's what that means in time and in failed checkouts, for PulsePay's volume of 30 million checkout requests per 30 days:

**In plain English:** every extra nine in the target leaves you a tenth of the room for failure, and buying that tenth usually costs more than everything before it.

| SLO | Bad allowed | Per 30 days | Per week | Per year (365 days) | Failed checkouts allowed per 30 days |
|---|---|---|---|---|---|
| 99% | 1% | 7 h 12 min | 1 h 40 min 48 s | 87 h 36 min (3.65 days) | 300,000 |
| 99.5% | 0.5% | 3 h 36 min | 50 min 24 s | 43 h 48 min | 150,000 |
| **99.9%** | 0.1% | **43 min 12 s** | 10 min 5 s | 8 h 45 min 36 s | **30,000** |
| 99.95% | 0.05% | 21 min 36 s | 5 min 2 s | 4 h 22 min 48 s | 15,000 |
| 99.99% | 0.01% | 4 min 19 s | about 60 s | 52 min 34 s | 3,000 |

The arithmetic is one line: budget = (1 − SLO) × window. For 99.9% over 30 days: 0.001 × 43,200 minutes = 43.2 minutes.

What the table doesn't show is what each row demands of the organisation. Think of the budget as **time to detect plus time to fix, for every incident in the window**:

| SLO | What it implies operationally (illustrative) |
|---|---|
| 99% | A human can notice in an hour and fix by hand. Manual deploys survive. One region is plenty. |
| 99.5% | On-call with a response target of about 30 minutes. Rollbacks must be quick. |
| 99.9% | Paging in minutes, automated rollback, canary releases, zone-redundant data stores. Two 20-minute incidents use the whole month. |
| 99.95% | Most incidents must be stopped by automation before a human joins the call. Failover rehearsed, not theorised. |
| 99.99% | Four minutes a month. No human response can fit. Needs active-active across regions, automated failover for every dependency, and dependencies that are themselves better than 99.99%. |

The cost grows **multiplicatively**, not additively: each nine typically means new architecture (a second region), new process (automated release safety), and more people on call, and it also slows feature delivery, because every change needs more safety around it. That's why the right answer for most services isn't "as many nines as possible". It's "the nines users notice, and not one more".

> **Watch out!** 99.999% ("five nines") is 26 seconds a month. Unless your users are pacemakers or air-traffic control, a five-nines SLO for an internet service is a sign that nobody did the maths. Your users' own Wi-Fi and mobile networks fail far more often than that, so the extra investment buys a difference they can't perceive.

**The everyday analogy:** getting to an important meeting on time. 99% is leaving with a sensible margin. 99.9% is leaving early and checking the trains. 99.99% is staying in a hotel next door the night before, with a second alarm and a backup outfit. Each step costs far more than the last and removes a smaller slice of risk.

> **Boundary check:** the minutes in the table assume full outages at average traffic. A partial outage (2% of requests failing) uses budget fifty times more slowly than a full one, so "43 minutes" can be two days of a slow leak. That's why the budget is counted in events for request-based SLOs, and the minutes are only an intuition aid.

> **Mini-challenge:** Vidya proposes tightening checkout to 99.95%. PulsePay's incidents over the last quarter took an average of 25 minutes from first bad request to full recovery, and there were about two a month. Can the new target work without changing how incidents are handled?
>
> <details><summary>Answer</summary>
>
> No. 99.95% over 30 days is 21 minutes 36 seconds, which is less than *one* average incident, before counting the second. To make 99.95% real, either incidents must be stopped much faster (automated rollback and canaries that halt within minutes), or they must hurt only a fraction of traffic (canaries at 5% use budget twenty times more slowly than a full outage), or both. Tighten the target after those exist, not before.
>
> </details>

### SLA vs SLO, and the 99.99% promise

An **SLO** is an internal objective: you miss it, you change priorities. An **SLA** is a contract: you miss it, you pay. So the two must be different numbers, with the SLA looser, to leave a **safety margin**:

```mermaid
flowchart LR
  Ideal["100 percent<br/>impossible and pointless"] --> SLO["Internal SLO<br/>99.9 percent"]
  SLO --> Margin["Safety margin<br/>time to react before money moves"]
  Margin --> SLA["External SLA<br/>99.5 percent, service credits"]
  SLA --> Breach["Breach<br/>credits, trust, legal"]
```

*You should breach your SLO several times a year, and your SLA almost never.*

The three enterprise contracts promised **99.99%** with credits. Your review with Sharad finds four problems with them:

1. **Undefined measurement.** The contracts didn't say what "available" means: which endpoint, measured where, over what window, and whether maintenance counts. An SLA without a measurement definition is a lawsuit waiting for an incident.
2. **Tighter than the SLO.** PulsePay's own target is 99.9%. Promising 99.99% externally means the contract is breached every time the internal target is merely met.
3. **Tighter than the dependencies.** Several of the Azure services and the card networks PulsePay depends on publish SLAs, or have practical availability, below 99.99% for the configurations PulsePay runs. Check the current SLA documents for exact figures; the point is that you can't sell more nines than the platform under you provides without redundancy you don't yet have.
4. **Already breached.** The week-1 blackout alone was 45 minutes.

The outcome Sharad negotiates: the three merchants receive the credits they're owed for month 1 (illustrative: a few thousand pounds in total), and the contracts are amended at renewal to a standard SLA of **99.5% monthly availability**, measured at PulsePay's API edge, excluding announced maintenance, with a defined credit table. Sales gets a rule: **no SLA tighter than one nine below the internal SLO without the SRE lead's sign-off.** The sales director, to their credit, asks for a one-page explainer they can hand to prospects; Ashwini Kher writes it.

**In plain English:** the SLO is the standard you hold yourselves to; the SLA is the much lower line below which you pay customers. The gap between them is your time to notice and fix things before money changes hands.

**The everyday analogy:** a restaurant's kitchen aims to send mains out within 20 minutes. The menu promises a free dessert if a main takes more than 45. The kitchen misses 20 minutes most busy nights and fixes its process; it almost never gives away a dessert. If the menu promised 15 minutes, the kitchen would give away desserts every night while meeting its own goal.

> **Boundary check:** a looser number isn't enough on its own. The SLA must also be *measured* the way you measure your SLO, or the two can disagree about the same month: an SLA counted per merchant can be breached for one large merchant whose integration routes through one failing acquirer, while the platform-wide SLO is green.

**Edge cases and exceptions:**

- **Maintenance exclusions.** Most SLAs exclude announced maintenance; most SLOs shouldn't, because shoppers still couldn't pay. Keep the exclusion in the contract and the honesty in the SLO.
- **Claim-based credits.** Many SLAs pay credits only if the customer claims them. That isn't a reason to ignore breaches: report them proactively, which is what PulsePay did for the three merchants in month 2.

### Composite and dependency SLOs

**In plain English:** if checkout needs five things to work at once, it can only be as reliable as all five together, which is less reliable than any one of them.

Checkout doesn't run alone. A checkout request needs `checkout-api`, `payments-svc`, `fraud-svc`, Azure SQL and the card network, in series. Some dependencies are **hard** (if they fail, checkout fails) and some are **soft** (checkout degrades but succeeds).

```mermaid
flowchart TB
  Shopper["Shopper"] --> FD["Azure Front Door"]
  FD --> CO["checkout-api<br/>own budget 0.03 percent"]
  CO --> PAY["payments-svc<br/>own budget 0.03 percent"]
  PAY --> SQL["Azure SQL Database<br/>hard dependency"]
  PAY --> CN["Card networks via two acquirers<br/>hard, with failover"]
  CO --> FR["fraud-svc<br/>soft: fail-open under 50 pounds"]
  CO --> RED["Azure Managed Redis<br/>soft: fall back to SQL"]
  PAY --> SB["Service Bus<br/>soft: outbox absorbs outages"]
```

*Hard dependencies multiply into checkout's availability. Soft ones cost latency, not availability, as long as the fallback actually works.*

The composite rule, in brief: for hard dependencies in series, availability multiplies. Five hard components each at 99.95% give 0.9995⁵ ≈ **99.75%**, below checkout's 99.9% target before checkout's own bugs are counted. The full derivation, including parallel redundancy, is in [Composite SLAs: the maths every architect must do by hand](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand).

What PulsePay does with that maths:

- **Split the budget.** Checkout's 0.1% budget is divided among the hard path: `checkout-api` 0.03%, `payments-svc` 0.03%, data and network dependencies 0.04%. Each internal team gets an **internal SLO** that fits its share: `payments-svc` runs to 99.97%.
- **Turn hard dependencies into soft ones.** `fraud-svc` fails open for low-value transactions and closed for high-value ones (a risk decision Vidya and the fraud team signed). Redis falls back to SQL. Service Bus outages are absorbed by the outbox. Each fallback moves a dependency out of the multiplication.
- **Add redundancy where you can't soften.** Two card acquirers with automatic failover make the card network a parallel pair rather than a single point. Multi-region design for the rest is [Multi-region and disaster recovery](#sd-multi-region)'s subject.
- **Don't double-count.** Dependency failures already show up in checkout's edge SLI. Dependency SLOs are for **allocating** the budget and **owning** fixes, not for adding up a second total.

> **Watch out!** A soft dependency whose fallback has never run is a hard dependency with optimism. PulsePay's Redis "fallback to SQL" existed in code for two years and had never been exercised at peak load; the month-2 failover showed it turned a cache outage into a 4-second checkout. Test fallbacks on purpose, with fault injection ([Chapter 9](#sre-postmortems-chaos)).

**The everyday analogy:** old-fashioned Christmas lights wired in series. One dead bulb and the whole string goes dark, so a string of 50 good bulbs is less reliable than any one of them. Wire two strings side by side and the tree stays lit unless both fail at once. Hard dependencies are the series string; two acquirers with failover are the second string.

> **Boundary check:** the multiplication assumes failures are independent. Two acquirers reached through the same network path, or two databases in the same zone, fail together, and the parallel maths ("both must fail") becomes wildly optimistic. Before you trust a redundancy figure, ask what single event could take out both halves.

**Edge cases and exceptions:**

- **Soft still costs latency.** A fallback that waits 2 seconds for Redis to time out before going to SQL keeps checkout *available* but spends the *latency* budget. Give soft dependencies short timeouts, or a breaker that skips them while they're down.
- **Not every request uses every dependency.** Pay-by-link checkouts never touch the card networks. The composite maths applies per path; a blended figure across paths hides which path is weak.

> **Mini-challenge:** each acquirer, measured from PulsePay's side, is 99.5% available, and failover between them is automatic. Assuming independent failures, how available is "the card network" for checkout? What happens to that number if both acquirers sit behind the same network provider, which is itself 99.9% available?
>
> <details><summary>Answer</summary>
>
> Both must fail together: 0.005 × 0.005 = 0.000025, so the pair is 99.9975% available. With a shared provider in series in front of them, multiply: 0.999975 × 0.999 ≈ 99.897%. The shared provider dominates, and the pair's impressive figure is mostly irrelevant. Redundancy only counts up to the first thing both halves share.
>
> </details>

### Error budgets: a spending allowance

**In plain English:** the budget is the amount of failure the target allows, so anything that might cause failure, from a release to an experiment, is a purchase from it.

The budget turns the SLO into something you can **spend**. Every bad event spends a little. Releases spend budget (most incidents start with a change). Experiments spend budget. Planned maintenance spends budget unless the SLI excludes it. When there's budget left at the end of the window, you were more careful than you needed to be, and could have shipped faster.

Three numbers drive every decision:

- **Budget remaining** = 1 − (bad events ÷ allowed bad events). In month 2 checkout's was 1 − (54,000 ÷ 30,000) = **−80%**: overspent.
- **Burn rate** = how fast you're spending, relative to the rate that would use exactly the whole budget in the window. A burn rate of 1 uses the budget in 30 days; **14.4** uses 2% of it in an hour. Alerting on burn rate is [Chapter 5](#sre-burn-rate).
- **Time to exhaustion** = budget remaining ÷ current burn rate, in window terms. "At today's rate, the budget runs out on the 19th."

The window is **rolling 30 days** for PulsePay, not the calendar month. A calendar window resets on the 1st, which encourages risky releases on the 2nd and timid ones on the 28th. A rolling window has no reset day; a bad day stays on the books for exactly 30 days.

**The everyday analogy:** a monthly mobile data allowance. 30 GB a month is the budget. Burn rate is how fast you're using it: streaming on a train on the 3rd is fine if you've barely touched it, and reckless if you're already at 28 GB. Nobody gets a prize for ending the month with 29 GB unused; you paid for data you didn't use.

**A worked example: time to exhaustion, mid-window.** On day 10 of a fresh window, checkout has used 18,000 of its 30,000-event budget (60%, so 40% remains). Over the last 24 hours it spent 1,500 bad events, against the 1,000 a day that would exactly use the budget in 30 days: a burn rate of 1.5. Time to exhaustion = 0.4 × 30 days ÷ 1.5 = **8 days**. Check it directly: 12,000 events left ÷ 1,500 a day = 8 days. So without a change, checkout enters Frozen on about day 18, and the pipeline will say so, not a meeting.

> **Boundary check:** in a rolling window the budget doesn't refill on a date; it refills as bad days age out. A big incident on day 1 hangs over every release decision for exactly 30 days, and then vanishes overnight. If your budget suddenly "recovers", check whether something got better or something old just left the window.

**Edge cases and exceptions:**

- **Negative budget.** Month 2 ended at −80%. Recovery then depends on history: the two bad days must roll out before the budget turns positive, whatever you fix today. The policy's Recovering state exists so teams aren't frozen for weeks after the cause is gone.
- **Quiet hours exaggerate burn.** Ten failures out of 2,000 requests at 03:00 is a 0.5% error rate and a burn rate of 5, from a blip. Burn rates over short windows at low traffic need care, which is exactly what Chapter 5's multi-window rules handle.

### The error budget policy: freeze rules, release gating and exceptions

The policy is the part that ends the war. It's a one-page document, signed by Vidya, Chandrakant and Sharad, that says in advance what happens at each level of budget, so nobody has to argue during an incident.

```mermaid
stateDiagram-v2
  [*] --> Healthy
  Healthy: Healthy, over 50 percent left
  Caution: Caution, 25 to 50 percent left
  Restricted: Restricted, 0 to 25 percent left
  Frozen: Frozen, budget exhausted
  Recovering: Recovering, budget positive, fixes landed
  Healthy --> Caution: budget falls below 50 percent
  Caution --> Healthy: budget back above 50 percent
  Caution --> Restricted: budget falls below 25 percent
  Restricted --> Caution: budget back above 25 percent
  Restricted --> Frozen: budget exhausted
  Frozen --> Recovering: rolling budget positive and postmortem actions done
  Recovering --> Healthy: 7 days with burn rate under 1
  Recovering --> Frozen: budget exhausted again
```

*The state is computed, not debated. The pipeline reads it before every production release.*

PulsePay's policy for checkout and payouts:

| State | Releases to the checkout or payout path | Other obligations |
|---|---|---|
| **Healthy** (over 50% left) | Daily releases allowed, through canary with automatic rollback | None. This is Vidya's daily-release world. |
| **Caution** (25 to 50%) | Releases continue; changes to payment logic need a second reviewer and a longer canary | One reliability item in every team's sprint |
| **Restricted** (0 to 25%) | Only low-risk changes and reliability fixes, plus features with Sayali's sign-off | Reliability work takes priority over new features |
| **Frozen** (exhausted) | Feature releases stop; only reliability fixes, security patches and legally required changes | Postmortem for every incident that spent over 20% of the budget, with dated actions |
| **Recovering** | As Restricted | Back to Healthy after 7 days of burn rate under 1 |

**Exceptions**, written into the policy so they're not invented under pressure:

- **Security fixes and regulatory deadlines** always ship.
- **Silver bullets:** Vidya may override a freeze twice per quarter for a business-critical release, in writing, with Sharad's agreement. Unused ones don't roll over.
- **External outages** (a cloud region failure, a card network outage with no PulsePay change involved) **count** against the budget, because shoppers felt them, but they don't by themselves trigger a freeze. They trigger an architecture review instead: a dependency that can take the whole budget needs redundancy or a fallback.
- **Disputes** about whether an event should count go to Sayali, then Sharad. Never resolved by editing the SLI during an incident.

What each leader got:

- **Vidya** got daily releases whenever the budget is healthy, which the backfill says is most weeks, and a rule that freezes are bounded and automatic, not political.
- **Chandrakant** got a hard stop when reliability is genuinely bad, guaranteed reliability investment, and postmortems with teeth.
- **Sharad** got one number and one rule.

```mermaid
sequenceDiagram
  participant Eng as Engineer merges to main
  participant CI as Release pipeline
  participant LA as Log Analytics law-pulsepay-prod
  participant Pol as Policy file in the repo
  participant AR as Argo Rollouts canary
  Eng->>CI: release checkout-api 2.31.0
  CI->>LA: query budget remaining and 1 h burn rate for checkout
  LA-->>CI: 38 percent remaining, burn rate 0.7
  CI->>Pol: look up state for 38 percent
  Pol-->>CI: Caution, second reviewer required
  CI->>CI: check the second approval exists
  CI->>AR: start canary at 5 percent of traffic
  AR->>AR: analysis compares SLI of canary vs stable for 20 minutes
  alt canary SLI worse
    AR-->>CI: abort and roll back
  else canary SLI within tolerance
    AR-->>CI: promote to 100 percent
  end
```

*The budget gates whether a release may start; the canary's own SLI decides whether it may finish.*

The canary half of that is covered in [Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves). The gate half, with the query and the script, is in the implementation section.

**In plain English:** the policy is the rulebook you write while everyone is calm, so nobody has to invent rules during a crisis. It says, for each level of remaining budget, what may ship and what work comes first.

**The everyday analogy:** the laws of a sport are agreed before the season, not argued about after each goal. A referee who made up the offside rule during the match would lose both teams' trust, however fair the decision.

> **Boundary check:** a gate only governs what goes through it. In week 1, Mandar's config change was pushed by a script outside the pipeline, so no budget gate would have seen it. The policy must cover every path to production (code, config, feature flags, infrastructure), or the riskiest changes route round it.

**Edge cases and exceptions:**

- **Who freezes when a shared journey's budget runs out?** Checkout's budget is spent by several services. PulsePay freezes the services on the checkout path, and the postmortem decides which team's backlog carries the fix, so one team's incident doesn't silently stop another's unrelated work for long.
- **Relabelling to dodge the freeze.** Once "reliability" changes are exempt, every change becomes a reliability change. Sayali reviews the change class of anything shipped during Frozen, and repeated mislabelling goes to Sharad.
- **The gate's own failure.** If the budget query fails, the gate must still decide. PulsePay's script fails closed for features and open for fixes, because blocking a rollback fix during an outage is worse than the risk it guards.

> **Mini-challenge:** checkout's budget stands at 22%. Mandar wants to ship a new saved-cards feature, and Ninad wants to ship a Collector configuration change that reduces trace sampling. What does the policy say for each?
>
> <details><summary>Answer</summary>
>
> 22% is Restricted. Mandar's feature needs Sayali's sign-off, and goes through the canary as usual. Ninad's change isn't on the checkout path, so checkout's state doesn't gate it, but it changes what the SLO's diagnosis depends on, so it should still be low-risk and reversible. Both go through the pipeline: a change that bypasses it is the week-1 mistake again.
>
> </details>

### The payouts SLO: counting what never arrives

**In plain English:** to catch something that never happens, count from the moment it should have started, and treat silence as failure once its time is up.

Checkout's SLI counts responses. Payouts are harder, because the failure that matters most is a payout that **never produces an event at all**. Month 1's lost payout would have been invisible to an SLI built from "payout completed" events: it never completed, so it was never counted.

So the payouts SLI is defined over **creations**, not completions:

- **Valid event:** a payout created at least 15 minutes ago (so it's had its chance), excluding payouts the merchant cancelled.
- **Good event:** a payout that reached a **final state the merchant can see**, either `Sent` or `Rejected` with a notification (an invalid IBAN, correctly rejected and reported, is good handling), within 15 minutes of creation.
- **Bad event:** anything else: still `Queued`, stuck `Processing`, or finalised after 15 minutes.

| Month 2, 30 days | Count |
|---|---|
| Payouts created (valid) | 400,000 |
| Final within 15 minutes (good) | 396,400 |
| Late or never finalised (bad) | 3,600 |
| SLI | **99.1%** |
| Budget at 99.5% (0.5% of 400,000) | 2,000 bad allowed: **180% used** |

Under this definition, the lost £18,420 payout becomes a bad event **15 minutes** after it was created, not 3 days later when reconciliation ran. And a burn-rate alert on this SLI would have fired as soon as a batch of payouts stopped finalising. The cost is one extra source of truth: a regular count of payouts that are overdue and not final, read from the payouts table, because no telemetry event will ever announce a payout that was silently dropped.

> **Aha!** The most important SLIs often measure **the absence of an event**. "Every payout created reaches a final state" is only measurable if you count from the creation side and treat silence as failure. Build SLIs from the denominator first.

**The everyday analogy:** recorded post. The post office counts from the moment you hand the letter over and you get a receipt. A lost ordinary letter never announces itself; a lost recorded one shows up as "posted, never delivered", because the count started at the counter.

> **Boundary check:** counting from creation needs a complete record of creations. If `payments-svc` can fail *before* the payout row is written, those payouts are invisible to this SLI too. Write the creation record in the same transaction as the payout itself (the outbox from Chapter 3 does this), so the denominator can't lose events.

**Edge cases and exceptions:**

- **Scheduled payouts.** A payout a merchant schedules for Friday shouldn't be "late" on Tuesday. Start the 15-minute clock at the scheduled release time, not at creation.
- **Window edges.** A payout created at 23:58 on the last day finishes in the next window. KQL 5 handles this by only counting payouts that have had their full 15 minutes; any SLI defined over a deadline needs the same grace period.
- **Retries that create new IDs.** If a failed payout is retried as a new payout, the original stays "never final" forever. Link retries to the original ID, and mark the original final when its retry succeeds.

```mermaid
mindmap
  root((An SLO document))
    Service and owner
      User journey covered
      Owning team and SRE contact
    SLIs
      Good and valid events
      Measurement point
      Exclusions and caps
    Objectives
      Target and window
      Request or window based
      Rationale and history
    Error budget
      Size in events and minutes
      Policy states and thresholds
      Exceptions and silver bullets
    Operations
      Burn-rate alerts
      Dashboards
      Review every quarter
```

*Everything on this map goes into one versioned file per SLO. The template follows.*

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Every user-facing journey that someone argues about.** Checkout, payouts, payment links, merchant sign-in. If Product and Operations disagree about whether it's reliable enough, it needs an SLO.
- **Internal services on the critical path**, with internal SLOs sized to their share of the parent's budget.
- **Platform services other teams build on**: the OTel Collector, the AKS platform, the message bus. Ninad's Collector has an SLO ("99.9% of spans received are exported within 60 seconds"), because every other SLI depends on it.
- **Data pipelines**, using freshness and completeness SLIs; the patterns are in [Quality and governance](#de-quality-governance).
- **Before signing any SLA.** No SLA without an SLO measured for at least a quarter.

### When NOT to use it

- **Don't set 99.99% or 99.999% because it sounds professional.** Every nine divides the budget by ten and multiplies the cost. If users can't tell the difference, the extra nine is waste.
- **Don't build an SLI from a vanity dashboard.** CPU, memory, pod restarts and "uptime from a ping" are useful for diagnosis and capacity, not as SLIs. Users don't feel CPU.
- **Don't use averages as SLIs.** Use thresholds over histograms, with the threshold as an exact bucket boundary.
- **Don't compute SLIs from 100%-sampled traces to make them "accurate".** Use unsampled metrics or business events for counting, and keep traces sampled for diagnosis. Keeping every span to calculate a ratio is an expensive way to get a number a counter gives you for free.
- **Don't put high-cardinality labels on SLI metrics.** `merchant_id` on the request histogram is how week 1's series count exploded. Per-merchant views belong in logs and traces, or in a separate, sampled analysis.
- **Don't create an SLO per endpoint.** Forty services with ten SLOs each is 400 numbers nobody reads. Two or three per user journey.
- **Don't let the SLO become the goal.** If teams start excluding failures to protect the number, the SLI has stopped measuring users. Review exclusions after every incident.

### Hard boundaries and costs

- **Small numbers are noisy.** An SLI over 400 requests a day moves 0.25% per failure. Use window-based SLIs or longer windows for low-traffic services, and don't page on them.
- **Measurement has a delay.** Log Analytics ingestion takes minutes; Prometheus scrapes on an interval. Budget calculations lag reality, which matters for gates (a release can start while the last incident's events are still in flight). Re-check after the canary.
- **Rolling windows need 30 days of history.** Retention for SLI data must cover at least the window plus a margin. Managed Prometheus keeps data for 18 months, which covers it; Log Analytics retention is a per-table setting and a cost conversation with Aparna Deo in [Chapter 6](#sre-azure-monitor).
- **Moving an SLI's source table to a cheaper plan can kill its alerts.** Moving a Log Analytics table to the Auxiliary plan stops alerts on it. Keep SLI source tables on the Analytics plan, or compute SLIs from Prometheus.
- **SLAs are legal documents.** Get the measurement definition, exclusions and credit maths reviewed by legal, and keep them in step with what you can actually measure.
- **Error budget policies need executive backing.** Without Sharad's signature, the first freeze turns into a debate and the policy dies.

## Templates, formulas and queries

### Formula sheet

| Quantity | Formula | Checkout, month 2 |
|---|---|---|
| SLI | good ÷ valid | 29,946,000 ÷ 30,000,000 = 99.82% |
| Error budget (events) | (1 − SLO) × valid | 0.001 × 30,000,000 = 30,000 |
| Error budget (time) | (1 − SLO) × window | 0.001 × 43,200 min = 43.2 min |
| Budget consumed | bad ÷ budget | 54,000 ÷ 30,000 = 180% |
| Budget remaining | 1 − consumed | −80% |
| Burn rate over a period | (bad ÷ valid in the period) ÷ (1 − SLO) | 1 h with 1.44% errors: 0.0144 ÷ 0.001 = 14.4 |
| Budget used by a burn | burn rate × period ÷ window | 14.4 × 1 h ÷ 720 h = 2% |
| Time to exhaustion | remaining fraction × window ÷ burn rate | 40% left, burn rate 2: 0.4 × 30 d ÷ 2 = 6 days |
| Serial composite | product of availabilities | 0.9995⁵ ≈ 99.75% |
| Budget split | Σ component budgets ≤ parent budget | 0.03% + 0.03% + 0.04% = 0.1% |

### Template 1: the SLO document

One file per SLO, in the service's repository, reviewed like code. PulsePay's checkout availability SLO:

```markdown
# SLO: Checkout availability

| Field | Value |
|---|---|
| Service | Checkout (checkout-api, payments-svc and their hard dependencies) |
| User journey | A shopper submits payment on a PulsePay checkout page |
| Owner | Payments team; SRE contact: Sayali Jog |
| Approved by | Vidya Panse (Product), Chandrakant Mahale (Operations), Sharad Gharpure (CTO) |
| Status | Active since month 2, week 2 |

## SLI
- Event: one HTTP request to POST /v1/checkouts, measured at Azure Front Door.
- Valid: all such requests EXCEPT synthetic traffic (pulsepay.synthetic=true), and client errors
  400, 401, 403, 404, 409, 422. Cap: if 404s exceed 10x their 7-day baseline, they count as bad.
- Good: a valid request whose response is not 5xx, not 429, and not an edge timeout.
- Source of truth: Front Door access logs; cross-checked against the checkout-api request histogram.

## Objective
- 99.9% of valid requests are good, over a rolling 30-day window. Request-based (occurrences).
- Budget: 0.1% of valid requests, about 30,000 failures or 43.2 minutes of full outage at average traffic.

## Rationale
- Backfilled SLI for months -2 to 0: 99.82%, 99.94%, 99.95%. Two of three months met 99.9%;
  the miss was the latest window, dominated by two bad days (a Redis failover and a bad deploy).
- Shoppers retry a failed payment once at most; abandonment rises sharply after a single failure.
- 99.95% would need active-active multi-region for payments-svc, not funded this year.

## Error budget policy
- See docs/slo/error-budget-policy.md (states: Healthy, Caution, Restricted, Frozen, Recovering).

## Alerting
- Burn-rate alerts per Chapter 5 (page at 14.4x over 1 h and 5 m, and 6x over 6 h and 30 m;
  ticket at 1x over 3 d and 6 h).

## Review
- Quarterly, and after any incident that consumed more than 20% of the budget.
- Revision history at the bottom of this file.
```

### Template 2: the error budget policy (one page)

```markdown
# Error budget policy: checkout and payouts

1. Scope: SLOs in docs/slo/checkout-*.md and docs/slo/payouts-*.md.
2. Budget state is computed by the release pipeline from law-pulsepay-prod and amw-pulsepay.
3. States and rules:
   - Healthy (> 50% remaining): normal releases via canary.
   - Caution (25-50%): second reviewer for payment-logic changes; one reliability item per sprint.
   - Restricted (0-25%): reliability fixes and low-risk changes only; features need SRE lead sign-off.
   - Frozen (exhausted): feature releases stop. Exempt: reliability fixes, security patches,
     legally required changes. Postmortem for any incident that consumed > 20% of the budget.
   - Recovering: as Restricted until 7 days with burn rate < 1.
4. External outages count toward the budget but do not by themselves trigger Frozen;
   they trigger an architecture review of the dependency.
5. Silver bullets: Head of Product may override Frozen twice per quarter, in writing,
   with CTO agreement. No roll-over.
6. Disputes: SRE lead, then CTO. SLI definitions are never changed during an incident.
7. Signed: Product, Operations, CTO. Reviewed every quarter.
```

### KQL 1: checkout availability, budget remaining

Server-side version from `checkout-api` requests in `law-pulsepay-prod`. With sampling on, `sum(ItemCount)` estimates true counts; prefer the PromQL version for the official number, and use this for drill-down.

```kusto
let window = 30d;
let target = 0.999;
let client_errors = dynamic(["400","401","403","404","409","422"]);
AppRequests
| where TimeGenerated > ago(window)
| where AppRoleName == "checkout-api" and Name == "POST /v1/checkouts"
| where isempty(SyntheticSource) and tostring(Properties["pulsepay.synthetic"]) != "true"
| where ResultCode !in (client_errors)                       // valid events only
| summarize Valid = sum(ItemCount),
            Good  = sumif(ItemCount, toint(ResultCode) < 500 and ResultCode != "429")
| extend Bad = Valid - Good
| extend SLI = round(100.0 * Good / Valid, 3),
         BudgetEvents = (1 - target) * Valid
| extend BudgetConsumedPct = round(100.0 * Bad / BudgetEvents, 1),
         BudgetRemainingPct = round(100.0 - 100.0 * Bad / BudgetEvents, 1)
```

### KQL 2: the latency SLI and the percentiles that hide in the average

```kusto
let window = 30d;
AppRequests
| where TimeGenerated > ago(window)
| where AppRoleName == "checkout-api" and Name == "POST /v1/checkouts"
| where Success == true and isempty(SyntheticSource)
| summarize Valid  = sum(ItemCount),
            Fast   = sumif(ItemCount, DurationMs < 800),
            AvgMs  = sum(DurationMs * ItemCount) / sum(ItemCount),
            Pcts   = percentilesw_array(DurationMs, ItemCount, 50, 90, 99, 99.9)
| extend LatencySLI = round(100.0 * Fast / Valid, 2)
| project LatencySLI, AvgMs = round(AvgMs, 0),
          p50 = Pcts[0], p90 = Pcts[1], p99 = Pcts[2], p999 = Pcts[3]
```

Run it for month 2 and you get the worked example in real data: an average near 120 ms, a p99 near 4,000 ms, and a latency SLI of 98.5%.

### KQL 3: daily budget burn, to see where it went

```kusto
let target = 0.999;
let client_errors = dynamic(["400","401","403","404","409","422"]);
AppRequests
| where TimeGenerated > ago(30d)
| where AppRoleName == "checkout-api" and Name == "POST /v1/checkouts"
| where isempty(SyntheticSource) and ResultCode !in (client_errors)
| summarize Valid = sum(ItemCount),
            Bad = sumif(ItemCount, toint(ResultCode) >= 500 or ResultCode == "429")
          by Day = bin(TimeGenerated, 1d)
| extend DailyBurnRate = round((todouble(Bad) / Valid) / (1 - target), 2)
| extend BudgetSpentPct = round(100.0 * Bad / (30000.0), 1)  // fixed budget for 30M valid per 30 days
| order by Day asc
| render columnchart with (ycolumns = BudgetSpentPct)
```

In month 2 this chart has two towers (the bad-deploy day and the Redis failover day) and 28 short bars. That's the picture that ended the six-week-freeze proposal.

### KQL 4: a window-based SLI, for comparison

```kusto
// Good minute: at least 99.9% of valid requests succeeded. Empty minutes count as good.
let start = ago(30d);
let finish = now();
let client_errors = dynamic(["400","401","403","404","409","422"]);
AppRequests
| where TimeGenerated between (start .. finish)
| where AppRoleName == "checkout-api" and Name == "POST /v1/checkouts" and isempty(SyntheticSource)
| where ResultCode !in (client_errors)                                // valid events only
| summarize Valid = sum(ItemCount), Good = sumif(ItemCount, toint(ResultCode) < 500 and ResultCode != "429")
          by Minute = bin(TimeGenerated, 1m)
| summarize BadMinutes = countif(todouble(Good) / Valid < 0.999)
| extend TotalMinutes = datetime_diff("minute", finish, start)
| extend WindowSLI = round(100.0 * (TotalMinutes - BadMinutes) / TotalMinutes, 3)
```

### KQL 5: the payouts SLI from the lifecycle table

Payout state changes are written to a custom table, `PayoutLifecycle_CL`, through the Logs Ingestion API and a data collection rule, one row per state change. That avoids trace sampling entirely. Table and column names are PulsePay's own; the ingestion set-up is shape only — check the current Logs Ingestion API docs.

```kusto
let window = 30d;
let grace = 15m;
let created = PayoutLifecycle_CL
  | where TimeGenerated between (ago(window + grace) .. ago(grace))   // had their full 15 minutes
  | where State == "Created"
  | project PayoutId, CreatedAt = TimeGenerated;
let finals = PayoutLifecycle_CL
  | where TimeGenerated > ago(window + grace)
  | where State in ("Sent", "RejectedNotified", "CancelledByMerchant")
  | summarize FinalAt = min(TimeGenerated), FinalState = take_any(State) by PayoutId;
created
| join kind=leftouter finals on PayoutId
| where FinalState != "CancelledByMerchant"                          // not valid
| extend Good = isnotnull(FinalAt) and FinalAt - CreatedAt <= grace
| summarize Valid = count(), GoodCount = countif(Good), NeverFinal = countif(isnull(FinalAt))
| extend PayoutSLI = round(100.0 * GoodCount / Valid, 2),
         BudgetConsumedPct = round(100.0 * (Valid - GoodCount) / (0.005 * Valid), 1)
```

`NeverFinal` is the number that would have caught month 1's payout: a row created, and nothing after it.

### PromQL: the official SLIs from managed Prometheus

The OpenTelemetry metric `http.server.request.duration` (seconds) arrives in `amw-pulsepay` as `http_server_request_duration_seconds_*`. Label names depend on your exporter's settings (for example whether resource attributes become labels); shape only — check your series names first.

```promql
# Availability SLI, 30 days: good / valid at checkout-api
1 - (
  sum(increase(http_server_request_duration_seconds_count{
        service_name="checkout-api", http_route="/v1/checkouts", http_request_method="POST",
        http_response_status_code=~"5..|429"}[30d]))
  /
  sum(increase(http_server_request_duration_seconds_count{
        service_name="checkout-api", http_route="/v1/checkouts", http_request_method="POST",
        http_response_status_code!~"400|401|403|404|409|422"}[30d]))
)
```

```promql
# Latency SLI, 30 days: share of successful requests under 800 ms (needs a 0.8 bucket boundary)
sum(increase(http_server_request_duration_seconds_bucket{
      service_name="checkout-api", http_route="/v1/checkouts", http_response_status_code=~"2..", le="0.8"}[30d]))
/
sum(increase(http_server_request_duration_seconds_count{
      service_name="checkout-api", http_route="/v1/checkouts", http_response_status_code=~"2.."}[30d]))
```

```promql
# Payouts SLI: finalised within 15 minutes / created at least 15 minutes ago (cohorts approximately aligned)
sum(increase(pulsepay_payout_completion_duration_seconds_bucket{le="900"}[30d]))
/
sum(increase(pulsepay_payouts_created_total[30d] offset 15m))
```

Thirty-day `increase()` over raw series is expensive at query time. Pre-compute short-window ratios with **recording rules** (next section) and derive the 30-day figure from those.

## Azure and code implementation

The SLI pipeline at PulsePay: services emit OpenTelemetry metrics (unsampled) and traces (sampled) to the Collector; metrics go to **managed Prometheus** in `amw-pulsepay`, traces and logs to `appi-pulsepay` and `law-pulsepay-prod`; payout lifecycle rows go to a custom Log Analytics table; **Azure Managed Grafana** (`amg-pulsepay`, Standard tier, Grafana 12) shows the SLO dashboards. The SDK distributions are the same as in [Chapter 3](#sre-async-tracing): the Microsoft OpenTelemetry Distro for new apps (GA status unconfirmed; check the current docs) or the Azure Monitor OpenTelemetry Distro for existing ones, with identical metric views.

### 1. .NET: put the SLO threshold on a bucket boundary

```csharp
// checkout-api Program.cs: metrics side
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;

builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService("checkout-api", serviceNamespace: "pulsepay"))
    .WithMetrics(m => m
        .AddAspNetCoreInstrumentation()            // emits http.server.request.duration (seconds)
        .AddHttpClientInstrumentation()
        .AddMeter("PulsePay.Checkout")
        // Every SLO threshold must be an exact boundary: 0.8 s for checkout.
        .AddView("http.server.request.duration", new ExplicitBucketHistogramConfiguration
        {
            Boundaries = new[] { 0.05, 0.1, 0.2, 0.3, 0.5, 0.8, 1.0, 2.0, 4.0, 8.0 }
        })
        .AddOtlpExporter());
```

Keep `http.route` (a template such as `/v1/checkouts`), method and status code as dimensions. Never add `merchant_id`. If you need per-merchant latency for a sales conversation, query sampled traces for that merchant instead.

### 2. Python: payout lifecycle metrics with a 15-minute boundary

`payout-worker` records completion time per payout, and `payments-svc` counts creations. The worker's side:

```python
# payout_worker/slo_metrics.py
from opentelemetry import metrics
from opentelemetry.exporter.otlp.proto.grpc.metric_exporter import OTLPMetricExporter
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
from opentelemetry.sdk.metrics.view import ExplicitBucketHistogramAggregation, View
from opentelemetry.sdk.resources import Resource

provider = MeterProvider(
    resource=Resource.create({"service.name": "payout-worker", "service.namespace": "pulsepay"}),
    metric_readers=[PeriodicExportingMetricReader(OTLPMetricExporter(), export_interval_millis=30_000)],
    views=[
        View(
            instrument_name="pulsepay.payout.completion.duration",
            # 900 s is the SLO threshold, so it must be a boundary.
            aggregation=ExplicitBucketHistogramAggregation(boundaries=[60, 300, 600, 900, 1800, 3600, 21600]),
        )
    ],
)
metrics.set_meter_provider(provider)
meter = metrics.get_meter("pulsepay.payouts")

completion = meter.create_histogram(
    "pulsepay.payout.completion.duration", unit="s",
    description="Time from payout creation to a final state the merchant can see",
)


def record_final(created_at, finalised_at, final_state: str) -> None:
    # Low-cardinality attributes only: no payout or merchant IDs.
    completion.record((finalised_at - created_at).total_seconds(), {"pulsepay.final_state": final_state})
```

The histogram only sees payouts that finish. The lost-payout case is covered by the lifecycle table (KQL 5) and by an **overdue gauge**: a small job queries the payouts table every minute for payouts older than 15 minutes and not final, and exports the count as `pulsepay.payouts.overdue`. A non-zero value for more than five minutes opens a ticket; a fast-growing one is caught by the burn-rate page in Chapter 5.

### 3. Managed Prometheus recording rules, in Bicep

Recording rules pre-compute 5-minute ratios so dashboards, alerts and the 30-day SLI are cheap. Shape only — check the current API version and properties of `Microsoft.AlertsManagement/prometheusRuleGroups`.

```bicep
param location string = resourceGroup().location
param amwId string        // resource ID of amw-pulsepay
param clusterName string = 'aks-pulsepay-prod'

resource checkoutSli 'Microsoft.AlertsManagement/prometheusRuleGroups@2023-03-01' = {
  name: 'slo-checkout-recording'
  location: location
  properties: {
    description: 'Checkout SLIs: 5-minute good and valid rates'
    scopes: [ amwId ]
    clusterName: clusterName
    interval: 'PT1M'
    enabled: true
    rules: [
      {
        record: 'pp:checkout_valid:rate5m'
        expression: 'sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api",http_route="/v1/checkouts",http_response_status_code!~"400|401|403|404|409|422"}[5m]))'
      }
      {
        record: 'pp:checkout_bad:rate5m'
        expression: 'sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api",http_route="/v1/checkouts",http_response_status_code=~"5..|429"}[5m]))'
      }
      {
        record: 'pp:checkout_error_ratio:rate5m'
        expression: 'pp:checkout_bad:rate5m / pp:checkout_valid:rate5m'
      }
      {
        record: 'pp:checkout_fast_ratio:rate5m'
        expression: 'sum(rate(http_server_request_duration_seconds_bucket{service_name="checkout-api",http_route="/v1/checkouts",http_response_status_code=~"2..",le="0.8"}[5m])) / sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api",http_route="/v1/checkouts",http_response_status_code=~"2.."}[5m]))'
      }
    ]
  }
}
```

The 30-day availability then becomes `1 - avg_over_time(pp:checkout_error_ratio:rate5m[30d])`. That's an average of ratios, which weights quiet and busy periods equally; for an exact request-based figure, divide `sum_over_time` of the bad rate by `sum_over_time` of the valid rate. The burn-rate alert rules built on these recordings are in [Chapter 5](#sre-burn-rate).

### 4. The SLO as code: OpenSLO

The Markdown document explains the SLO to people. A machine-readable spec lets tools generate rules, dashboards and gates from one source. PulsePay uses the **OpenSLO** format; the generator is a small in-house script. Shape only — check the current OpenSLO specification.

```yaml
# slo/checkout-availability.yaml
apiVersion: openslo/v1
kind: SLO
metadata:
  name: checkout-availability
  displayName: Checkout availability
  labels:
    owner: payments
    journey: checkout
spec:
  description: 99.9% of valid checkout requests succeed over a rolling 30 days.
  service: checkout
  indicator:
    metadata:
      name: checkout-good-over-valid
    spec:
      ratioMetric:
        counter: true
        good:
          metricSource:
            type: Prometheus
            spec:
              query: sum(pp:checkout_valid:rate5m) - sum(pp:checkout_bad:rate5m)
        total:
          metricSource:
            type: Prometheus
            spec:
              query: sum(pp:checkout_valid:rate5m)
  timeWindow:
    - duration: 30d
      isRolling: true
  budgetingMethod: Occurrences
  objectives:
    - displayName: Checkout succeeds
      target: 0.999
```

A Python check runs in CI on every change to the `slo/` folder. It refuses SLOs with no owner, targets above 99.95% without a recorded approval, or thresholds that aren't bucket boundaries, and prints the budget so reviewers see what they're agreeing to:

```python
# tools/slo_lint.py
import sys
from pathlib import Path

import yaml

WINDOW_MINUTES = {"7d": 7 * 1440, "28d": 28 * 1440, "30d": 30 * 1440}
MAX_WITHOUT_APPROVAL = 0.9995


def check(path: Path) -> list[str]:
    doc = yaml.safe_load(path.read_text())
    spec, meta = doc["spec"], doc["metadata"]
    errors = []
    if "owner" not in meta.get("labels", {}):
        errors.append("missing metadata.labels.owner")
    window = spec["timeWindow"][0]["duration"]
    for obj in spec["objectives"]:
        target = float(obj["target"])
        if target > MAX_WITHOUT_APPROVAL and "approved-by" not in meta.get("annotations", {}):
            errors.append(f"target {target} needs an approved-by annotation")
        budget_min = (1 - target) * WINDOW_MINUTES[window]
        print(f"{path.name}: {obj['displayName']} target {target:.4%} "
              f"budget {budget_min:.1f} min per {window}")
    return errors


if __name__ == "__main__":
    failures = {p: check(p) for p in Path("slo").glob("*.yaml")}
    bad = {p: e for p, e in failures.items() if e}
    for p, errs in bad.items():
        print(f"FAIL {p}: {'; '.join(errs)}")
    sys.exit(1 if bad else 0)
```

### 5. The release gate: a JavaScript step in the pipeline

The gate runs before any production deployment of a checkout-path service. It queries `law-pulsepay-prod` with the pipeline's federated identity, maps budget remaining to a policy state, and fails the job when the state forbids the release. It's JavaScript because PulsePay's pipeline tooling is Node.js; the logic is ten lines in any language.

```javascript
// pipeline/budget-gate.mjs
import { DefaultAzureCredential } from "@azure/identity";
import { LogsQueryClient } from "@azure/monitor-query";

const WORKSPACE_ID = process.env.LAW_PULSEPAY_PROD_ID;
const CHANGE_CLASS = process.env.PP_CHANGE_CLASS ?? "feature";   // feature | reliability | security | legal
const SILVER_BULLET = process.env.PP_SILVER_BULLET_ID;           // set only with a signed override

const kql = `
let target = 0.999;
let client_errors = dynamic(["400","401","403","404","409","422"]);
AppRequests
| where TimeGenerated > ago(30d)
| where AppRoleName == "checkout-api" and Name == "POST /v1/checkouts" and isempty(SyntheticSource)
| where ResultCode !in (client_errors)
| summarize Valid = sum(ItemCount), Bad = sumif(ItemCount, toint(ResultCode) >= 500 or ResultCode == "429")
| project RemainingPct = 100.0 - 100.0 * Bad / ((1 - target) * Valid)`;

function stateFor(remaining) {
  if (remaining > 50) return "Healthy";
  if (remaining > 25) return "Caution";
  if (remaining > 0) return "Restricted";
  return "Frozen";
}

const client = new LogsQueryClient(new DefaultAzureCredential());
const result = await client.queryWorkspace(WORKSPACE_ID, kql, { duration: "P30D" });
if (result.status !== "Success") {
  console.error("Budget query failed; failing closed for feature releases.");
  process.exit(CHANGE_CLASS === "feature" ? 1 : 0);
}

const remaining = Number(result.tables[0].rows[0][0]);
const state = stateFor(remaining);
console.log(`Checkout error budget remaining: ${remaining.toFixed(1)}% -> ${state}`);

const exempt = ["reliability", "security", "legal"].includes(CHANGE_CLASS);
if (state === "Frozen" && !exempt && !SILVER_BULLET) {
  console.error("Frozen: only reliability, security and legally required changes may ship.");
  process.exit(1);
}
if (state === "Restricted" && CHANGE_CLASS === "feature" && !process.env.PP_SRE_SIGNOFF) {
  console.error("Restricted: feature releases need SRE lead sign-off (PP_SRE_SIGNOFF).");
  process.exit(1);
}
console.log(`##vso[task.setvariable variable=ppBudgetState]${state}`);
```

The Azure Pipelines stage that calls it (the `ppBudgetState` variable then decides the canary length and approvals):

```yaml
- stage: BudgetGate
  jobs:
    - job: gate
      steps:
        - task: AzureCLI@2
          inputs:
            azureSubscription: sc-pulsepay-prod-wif     # workload identity federation, no secret
            scriptType: bash
            scriptLocation: inlineScript
            inlineScript: |
              npm ci --prefix pipeline
              node pipeline/budget-gate.mjs
          env:
            LAW_PULSEPAY_PROD_ID: $(lawWorkspaceId)
            PP_CHANGE_CLASS: $(changeClass)
```

For a quick check from a terminal, the same query runs through the Azure CLI:

```bash
az monitor log-analytics query \
  --workspace "$LAW_PULSEPAY_PROD_ID" \
  --analytics-query "AppRequests | where TimeGenerated > ago(30d) | where AppRoleName == 'checkout-api' and Name == 'POST /v1/checkouts' | where ResultCode !in ('400','401','403','404','409','422') | summarize Valid = sum(ItemCount), Bad = sumif(ItemCount, toint(ResultCode) >= 500 or ResultCode == '429') | extend RemainingPct = 100.0 - 100.0 * Bad / (0.001 * Valid)" \
  --output table
```

### 6. Dashboards in Azure Managed Grafana

One SLO dashboard per journey in `amg-pulsepay`, built from the recording rules, with four panels in this order:

1. **SLI and target**, 30-day rolling, as a single stat with the target line.
2. **Budget remaining**, as a gauge coloured by policy state.
3. **Burn rate**, 1-hour and 6-hour, against the 14.4 and 6 lines from Chapter 5.
4. **Daily budget spend**, as bars (KQL 3's chart, from Prometheus or from Log Analytics through Grafana's Azure Monitor data source).

The executive version that Sharad reads has only panels 1 and 2 for checkout and payouts, plus the policy state in words. Vanity panels (CPU, pod count, request totals) live on the team's diagnostic dashboard, not the SLO one. Dashboards as code, and the exec dashboard built in month 5, are covered in [Chapter 7](#sre-kql).

### Production checklist

- [ ] Every user journey that Product and Operations argue about has an SLO document with an owner and three signatures.
- [ ] Each SLI is written as good ÷ valid, with exclusions listed, capped and reviewed after incidents.
- [ ] Customer-facing SLIs are measured at the edge; service SLIs are internal and sized to a share of the parent budget.
- [ ] Latency SLIs are thresholds, and every threshold is an exact histogram bucket boundary.
- [ ] SLIs come from unsampled metrics or business events, not sampled traces; KQL drill-downs use `sum(ItemCount)` and `percentilesw`.
- [ ] No high-cardinality labels (`merchant_id`, `payout_id`) on SLI metrics.
- [ ] Rolling 30-day windows; SLI data retained for at least the window plus margin, on a plan that supports alerts.
- [ ] Payout-style SLIs count from creation and treat silence as failure, with an overdue gauge.
- [ ] Composite maths done for each journey's hard dependencies; fallbacks for soft ones tested under load.
- [ ] SLAs at least one nine looser than the SLO, with a written measurement definition and legal review.
- [ ] The error budget policy is signed by Product, Operations and the CTO, with exceptions written in advance.
- [ ] The release pipeline computes the budget state and enforces it; canaries judge themselves on the same SLI.
- [ ] SLO specs live in the repository, are linted in CI, and are reviewed every quarter.

## War stories

> **War story:** *The SLO that was always green.* PulsePay's first draft SLI for checkout came from `checkout-api`'s own request telemetry. In month 3, a misconfigured Front Door rule sent 6% of EU checkout traffic to a retired origin for 25 minutes. Shoppers saw errors; `checkout-api` saw nothing, because the requests never reached it, and its SLI stayed at 99.99%. Ashwini's support queue was the only alarm. **Lesson:** an SLI measured inside the service can't see failures in front of it. Measure customer-facing SLOs at the edge, and keep a browser-side view to catch what even the edge can't.

> **War story:** *The average that hid a migration.* A company migrated its search service to a new cluster and compared mean latency before and after: 95 ms versus 92 ms, a success. A month later, the 1% of queries with complex filters, used mostly by the largest customers, had gone from 600 ms to 7 seconds. The mean hadn't moved because the fast 99% had got slightly faster. The biggest customer noticed first. **Lesson:** compare **distributions**, not means: p50, p90, p99 and the share under your threshold, before and after every migration, ideally per customer tier.

> **War story:** *The freeze nobody enforced.* Before PulsePay's policy was signed, a previous attempt at error budgets had existed for a quarter. The budget ran out in week 2; a release was "too important to hold"; then the next one was too. By week 6 nobody looked at the budget any more. What changed the second time was mechanical: the gate is in the pipeline, the exceptions are written in advance, and silver bullets are counted. **Lesson:** an error budget policy is only as strong as the step that enforces it automatically and the executive who signed it.

## Interview corner

**Q1. What's the difference between an SLI, an SLO and an SLA?**

An SLI is a measurement of user experience, best written as good events over valid events: say, the proportion of valid checkout requests that succeed. An SLO is a target for that SLI over a window: 99.9% over a rolling 30 days. The error budget is 1 minus the SLO, here 0.1% of requests or 43.2 minutes of full outage. An SLA is a contract with customers that has consequences, usually service credits; it should be looser than the SLO so you breach your internal target, and fix things, long before you owe anyone money. I'd also mention the error budget policy, because without agreed consequences an SLO is just a dashboard.

**Q2. Your average latency is 120 ms. Why might users still be unhappy?**

Because latency is heavy-tailed and the mean hides the tail. In a sample I've worked through, 88.5% of requests at 50 ms, 10% at 150 ms and 1.5% at about 4 seconds gives a mean of exactly 120 ms, a median of 50 ms and a p99 of about 4 seconds. That 1.5% accounts for half of all waiting time, and at 30 million checkouts a month it's 450,000 shoppers. Pages that make several calls compound it: five calls at 1% slow each means about 5% of page loads are slow. So I'd define latency as a threshold SLI ("99% of successful requests under 800 ms"), measure it from histograms with 800 ms as an exact bucket boundary, and never average percentiles across instances.

**Q3. Sales has promised a customer 99.99%. What do you do?**

First, find out what the contract actually measures, because an undefined SLA is the biggest risk. Then compare it with reality: 99.99% is 4 minutes 19 seconds a month, and I'd check our measured SLI, our internal SLO and the availability of our hard dependencies, since composite availability multiplies and you can't promise more nines than the platform underneath supports without redundancy. If it's unsupportable, the honest path is to pay what's owed, renegotiate to an SLA at least one nine looser than the internal SLO with a defined measurement and credit table, and put a rule in place that sales can't sign tighter terms without SRE sign-off. Building active-active multi-region to honour a number nobody costed is the wrong default.

**Q4. Request-based or window-based SLIs: how do you choose?**

Request-based counts every request equally, so the budget reflects how many people were hurt: a 10-minute outage at lunchtime peak can burn 200% of a monthly budget while the same outage at 3 AM burns under 7%. Window-based classifies each minute as good or bad, so it reflects how long you were broken: both outages cost the same 23%. I use request-based for high-traffic user journeys, where business impact matters, and window-based for low-traffic services, where a handful of requests would make a ratio noisy, and for contracts, which tend to talk in minutes.

**Q5. How does an error budget policy end the "ship faster" versus "freeze everything" argument?**

It converts a debate into a rule agreed in advance. While budget remains, teams ship, through canaries with automatic rollback, so Product gets speed. As it runs low, the policy adds friction in steps (second reviewers, sign-offs), and when it's exhausted, feature releases stop until reliability work brings the budget back, so Operations gets a guaranteed brake. Exceptions (security fixes, legal deadlines, a small number of signed overrides) are written in before anyone needs them. The key is enforcement: the release pipeline computes the budget state and fails the job, and the CTO signs the policy, so the first freeze doesn't turn into the old argument.

## Check your understanding

1. Why does PulsePay's latency SLI include only *successful* requests?

<details><summary>Answer</summary>

Because failed requests are often fast. If they counted, an outage returning instant `500`s would improve latency. Failures belong to the availability SLI.

</details>

2. Checkout's histogram uses the OpenTelemetry default buckets, and the SLO threshold is 800 ms. What's wrong with the latency SLI?

<details><summary>Answer</summary>

800 ms isn't a boundary, so "under 800 ms" is interpolated from the 750 ms to 1 s bucket and can be wrong by more than the whole budget. Add 0.8 s as a boundary with a view.

</details>

3. A ten-minute total outage happens at 12:30, at about 6,000 checkouts a minute. How much of checkout's request-based budget does it use, and how much of a window-based one?

<details><summary>Answer</summary>

60,000 failures against 30,000 allowed is 200% request-based. Ten bad minutes out of 43.2 allowed is about 23% window-based.

</details>

4. Sales wants to offer a 99.9% SLA, the same as the internal SLO. What do you say?

<details><summary>Answer</summary>

No: the SLA must be looser, so you breach your own target and fix things before you owe credits. PulsePay's rule is at least one nine looser without the SRE lead's sign-off, with a written measurement definition.

</details>

5. On day 12, checkout has 30% of its budget left and is burning at 3. When does it run out, and what state is it in now?

<details><summary>Answer</summary>

0.3 × 30 days ÷ 3 = 3 days. At 30% it's in Caution: releases continue with a second reviewer for payment logic, and in about 3 days it'll pass through Restricted to Frozen unless something changes.

</details>

6. Why does the payouts SLI count from creation rather than completion?

<details><summary>Answer</summary>

A lost payout never completes, so it never produces a completion event to count. Counting from creation makes silence a failure after 15 minutes.

</details>

## Key takeaways

1. **SLIs are good events over valid events**, measured where users feel them, usually the edge, with every exclusion written down and reviewed.
2. **Averages lie.** A 120 ms mean and a 4 s p99 can be the same data. Use threshold SLIs on histograms, with the threshold as an exact bucket boundary.
3. **Request-based budgets count people; window-based budgets count minutes.** Choose per service, on purpose.
4. **Every nine divides the budget by ten and multiplies the cost.** 99.9% is 43.2 minutes a month; 99.99% is 4 minutes 19 seconds, with no time for a human to respond.
5. **The SLA must be looser than the SLO.** Never sell more nines than you measure, or than your hard dependencies allow.
6. **Composite availability multiplies.** Split the budget across the hard path, and turn hard dependencies into soft ones with fallbacks you've actually tested.
7. **The error budget policy is the point.** Signed by Product, Operations and the CTO, enforced by the pipeline, with exceptions agreed in advance.
8. **Count from the denominator.** For payouts, a missing completion is a failure after 15 minutes, not a mystery after 3 days.

## Sources

- Google: *Site Reliability Engineering* (sre.google/sre-book), chapters on service level objectives and embracing risk, in general terms
- Google: *The Site Reliability Workbook* (sre.google/workbook), chapters on implementing SLOs, alerting on SLOs and an example error budget policy
- OpenTelemetry: [Semantic conventions for HTTP metrics](https://opentelemetry.io/docs/specs/semconv/http/http-metrics/) and [Metrics SDK: views and explicit bucket histograms](https://opentelemetry.io/docs/specs/otel/metrics/sdk/)
- OpenSLO: [OpenSLO specification](https://github.com/OpenSLO/OpenSLO)
- Microsoft Learn: [Azure Monitor managed service for Prometheus](https://learn.microsoft.com/azure/azure-monitor/metrics/prometheus-metrics-overview) and [Prometheus rule groups](https://learn.microsoft.com/azure/azure-monitor/metrics/prometheus-rule-groups)
- Microsoft Learn: [Azure Managed Grafana overview](https://learn.microsoft.com/azure/managed-grafana/overview)
- Microsoft Learn: [Log Analytics table plans](https://learn.microsoft.com/azure/azure-monitor/logs/logs-table-plans) and [Logs Ingestion API](https://learn.microsoft.com/azure/azure-monitor/logs/logs-ingestion-api-overview)
- Microsoft Learn: [Sampling in Application Insights](https://learn.microsoft.com/azure/azure-monitor/app/sampling-classic-api) and the [AppRequests table reference](https://learn.microsoft.com/azure/azure-monitor/reference/tables/apprequests)
- Microsoft Learn: [Enable Azure Monitor OpenTelemetry](https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable)
- Microsoft Learn: Well-Architected Framework, [Reliability: metrics and targets](https://learn.microsoft.com/azure/well-architected/reliability/metrics)
- Kusto documentation: [percentiles and percentilesw](https://learn.microsoft.com/kusto/query/percentiles-aggregation-function) and [make-series](https://learn.microsoft.com/kusto/query/make-series-operator)
- Prometheus documentation: [Histograms and summaries](https://prometheus.io/docs/practices/histograms/) and [Recording rules](https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/)
