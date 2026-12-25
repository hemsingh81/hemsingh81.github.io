---
title: Chapter 4 · SLIs, SLOs, SLAs and error budgets
track: Observability and SRE
date: 2026-12-02
summary: How to turn "is it reliable?" into numbers both Product and Operations trust, by designing SLIs as good events over valid events, measuring latency with thresholds and histograms rather than averages, choosing request-based or window-based SLIs, pricing each extra nine, separating SLOs from SLAs, budgeting across dependencies, and running an error budget policy with freeze rules and release gates, computed in KQL and PromQL and kept as code, told through PulsePay's month-2 war between shipping and stability.
---

On one slide, a checkout takes 120 milliseconds. In one email, it takes four seconds. Both numbers are true, and each side is sure that the other one is wrong. After this chapter, you can build one number that both sides trust, and agree in a calm hour what happens when it's bad.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between an SLI, an SLO, an SLA and an error budget
- Design an SLI as good events over valid events
- Choose between request-based and window-based measures
- Work out what each extra nine costs
- Write an error budget policy

## In short

Arguments about reliability never end, because nobody has agreed what "reliable" means.

- Product says the platform is fine ("average latency (delay) is 120 ms!").
- Operations says it is on fire ("we had a blackout and lost a payout!").

Both quote true numbers. Neither number shows what a merchant's customer feels at the checkout.

The fix is four definitions, in this order:

1. **SLI (service level indicator):** a measure of what users experience, written as **good events ÷ valid events**. For example: "The share of valid checkout requests that succeed." Or: "The share of successful checkout requests served in under 800 ms."
2. **SLO (service level objective):** a target for an SLI over a window (a period of time). For example: "99.9% of valid checkout requests succeed, over a rolling 30 days (always the last 30 days)."
3. **Error budget:** how much the SLO allows to go wrong: **1 − SLO**. At 99.9% over 30 days, that is **43.2 minutes** of full downtime, or **30,000** failed checkouts out of 30 million. It is an amount you are allowed to spend. It is not a failure.
4. **SLA (service level agreement):** a contract with customers, with money in it. It must be **looser** (easier) than the SLO. Then you miss your own target, and fix things, long before you owe anyone credits (money back).

You also need one agreement that makes the numbers matter. It is an **error budget policy**, and it says what happens when the budget is nearly used up.

- While there is budget, you release.
- When it is gone, releases stop for that service until reliability work gets it back.

This turns the Product against Operations argument into simple maths.

PulsePay's two most important SLOs are below. Every chapter in this track uses them:

| Service | SLI | SLO | Budget per 30 days |
|---|---|---|---|
| Checkout | Valid checkout requests that succeed | **99.9%** | 43.2 minutes, or 0.1% of requests |
| Checkout | Successful checkout requests served in under 800 ms | **99%** (the same as "p99 under 800 ms") | 1% of requests may be slower |
| Payouts | Payouts that reach a final state within 15 minutes of creation | **99.5%** | 0.5% of payouts may be late or lost |

> 🔗 **Deep dive:** this chapter defines SLOs and budgets. [Chapter 5](#sre-burn-rate) covers alerts on how fast the budget is used (the 14.4× and 6× burn-rate windows). You need composite availability maths when one service depends on several. It is taught in [Composite SLAs: the maths every architect must do by hand](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand), and this chapter uses it without repeating it. SLOs for messaging (lag, time to drain) are in [SLOs for a messaging system](#messaging-operations/h-slos-for-a-messaging-system).

## Words you need

| Word | Simple meaning |
|---|---|
| SLI | A number that shows how good the service is for users |
| SLO | The target you set for that number |
| SLA | A contract with customers, with money if you miss it |
| Error budget | How much failure the SLO still allows |
| Availability | The share of requests that work |
| Latency | How long a request takes |
| p99 | 99 out of 100 requests are faster than this time |
| Synthetic probe | A test request sent by a machine on a schedule |
| Threshold | A fixed limit, such as 800 ms |
| Histogram | Counts of requests grouped by how long they took |
| Burn rate | How fast you are using the error budget |
| Deploy freeze | No new releases for a time |
| Acquirer | The company that processes card payments |
| Toil | Boring manual work that repeats |

## The 3:00 AM outage

Two teams argue, and all their numbers are true. At each number, ask yourself: which shopper would feel this?

### Month 2, Tuesday 03:00: the page that proved nothing

At 03:00 on a Tuesday in month 2, Anjali's phone rings: `checkout-api CPU > 85% for 10 minutes`. It is the fourth CPU page (alert) this week. She opens the dashboard.

Average latency is 118 ms. Error rate is 0.04%. Pods are healthy.

She accepts the alert, writes "auto-resolved, no impact" in the channel, and goes back to sleep.

She is wrong, and the system gave her no way to know.

- In those ten minutes, a cache node in Azure Managed Redis was failing over (moving to a backup).
- Requests that missed the cache went to Azure SQL.
- About **one checkout in fifty** took 3 to 5 seconds.
- A homeware shop in Manchester was running a short night sale. It lost many shoppers at the payment page.

None of this moved the average. None of it raised the error rate, because slow is not an error. The only signal that fired was CPU, and users do not feel CPU.

By 09:00 the merchant's operations manager has emailed support: "Your checkout hung for four or five seconds last night. Our basket abandonment doubled." (Abandonment means shoppers leaving without paying.) Kavya sends it to the operations channel with one line: "Our dashboards say 118 ms. Which of us is wrong?" Neither is wrong. That is the problem.

### Tuesday 10:00: two true numbers, one war

At 10:00 there is the weekly operations review. Every week it ends with both sides annoyed.

**Divya**, Head of Product, shows her slide first.

- Uptime last month: **99.97%**, from the synthetic ping (a test call).
- Average checkout latency: **120 ms**.
- Six competitor features are waiting.

She wants to move from weekly releases to **daily** releases. "We're reliable. We're just slow to ship."

**Pankaj**, Head of Operations, has his own slide.

- Month 1: the 45-minute blackout in week 1, and the lost £18,420 payout.
- This morning's 03:00 page.
- A large merchant's CTO complained about "four-second checkouts during peak".

He wants a **six-week deploy freeze**. "Every release is a risk. We're not reliable. We're lucky."

Then the sales director, who is at the meeting for the first time, says something new. The three big company contracts signed last quarter promise merchants **99.99% availability**, with service credits. Nobody in the room had seen those contracts. Kiran writes "4 min 19 s/month" on a sticky note and passes it to you.

```mermaid
timeline
  title Month 2, the Product vs Ops war
  section Tuesday night
    02.50 : Redis failover, 2 percent of checkouts take 3 to 5 seconds, unseen
    03.00 : CPU page, acknowledged as no impact
  section Tuesday morning
    10.00 : Ops review, 99.97 percent uptime vs a 6-week freeze request
    10.40 : The 99.99 percent contracts surface
    11.15 : Vikram asks for one number both sides trust
  section Wednesday to Friday
    SLI workshop : You and Kiran define good and valid events
    Backfill : Last 30 days measured against the new SLIs
  section Week 2 of month 2
    Policy signed : Error budget policy agreed by Divya and Pankaj
    Gate live : Release pipeline checks the budget before production
```

*Two leaders quoted true numbers that measured different things. By the end of the week there was one set of numbers and a policy that both signed.*

### 11:15: "Give me one number we both trust"

**Vikram**, the CTO, ends the meeting with a question for you. "Divya's numbers say we're fine. Pankaj's say we're not. Both can't be right about what our merchants feel. Give me one number we both trust, and a rule for what we do when it's bad."

Over the next three days you and Kiran study the old numbers closely:

- **The 99.97% uptime** came from a synthetic probe that called `GET /health` on `checkout-api` once a minute. During the week-1 blackout, `/health` still returned `200`. The failure was in the configuration of `payments-svc`, not in the `checkout-api` process. The probe measured "is the pod alive?", not "can a shopper pay?".
- **The 120 ms average** was real. But it was mostly fast cache hits, which hide the slow requests. If you calculate percentiles from the same data, the **p99 is about 4 seconds**. One shopper in a hundred waits more than four seconds to pay.
- **The error rate** counted only `5xx` responses logged by `checkout-api`. Requests that timed out at Azure Front Door never reached the API's logs. The browser's failures (the CORS story in Chapter 3) never reached any server.
- **The 99.99% promise** allows only 4 minutes and 19 seconds of downtime a month. The week-1 blackout alone was 45 minutes. Had PulsePay broken the contract? Nobody could say, because the contracts did not say how availability is measured.

Then they calculate the new SLIs for the past 30 days (a backfill). The result is clear, and both leaders dislike it:

| Measure | Old number | New SLI, last 30 days | Target | Verdict |
|---|---|---|---|---|
| Checkout availability | 99.97% (ping) | **99.82%** of valid requests succeeded | 99.9% | Budget overspent: 180% used |
| Checkout latency | 120 ms average | **98.5%** of successful requests under 800 ms | 99% | Failing |
| Payout completion | Not measured | **99.1%** final within 15 minutes | 99.5% | Failing |

Divya is not happy, because PulsePay is less reliable than she thought. Pankaj is not happy either, because the numbers also say that **most weeks are fine**. Almost all the overspend came from two bad days:

- the Redis failover behind this morning's page;
- a bad deploy that broke card payments for one acquirer for a short time.

(The week-1 blackout is outside this rolling 30-day window. It is counted in its own postmortem, the written review of an incident.) A six-week freeze would punish 28 good days for 2 bad ones. Both of them can accept that.

> **Aha!** The SLO does not end the argument by choosing a winner. It ends it by giving both sides a shared **money** to count in. Divya can spend budget on speed. Pankaj can demand reliability work when the budget is gone. Neither needs to win a debate in a meeting any more.

## How it works under the hood

Four words carry this chapter: SLI, SLO, error budget and SLA. A late train is enough to explain all four.

> [!IMPORTANT]
> Don't judge latency by the average. Count how many requests finish within a set time.

### A punctuality target, not a promise of perfection

Think of a railway. No railway promises that every train arrives on time.

- It publishes a **punctuality measure** (how often trains are on time): "the share of trains arriving within five minutes of the timetable". That is an SLI.
- It sets a **target**: "92% over the year". That is an SLO.
- The 8% it may miss is its **budget**: room for leaves on the track, signal faults and repair work.
- It may also have a **passenger charter** that gives back part of your ticket price if your train is more than an hour late. That is an SLA: a promise in a contract, much looser than the inside target, with money in it.

Three things make the railway's measure work. The same three make an SLI work:

1. It measures **what passengers feel** (when they arrive at their station), not what engineers can see (whether the engine is running).
2. It **says what is counted** (the denominator, the bottom number): cancelled trains count. Trains cancelled a week earlier do not.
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

*Everything depends on the SLI. If it is wrong, every number after it is exactly wrong.*

**In plain English:** an SLO is a promise to yourselves about how often users get a good experience. Everyone agrees how to measure it. It also gives a clear amount that is allowed to go wrong. That allowance is what makes it useful: it tells you how much risk you can still take this month.

But a railway counts *trains*. So, for example, a late rush-hour train with 1,000 people counts the same as a late empty train at midnight.

PulsePay's checkout SLI counts *requests*, which is more like counting passengers. Which one you count is a real design choice. It comes back below as request-based against window-based SLIs.

> **Boundary check:** an SLO does not make anything more reliable. It measures, and it decides what is most important. A team may set a beautiful SLO and change nothing in how it releases, alerts or fixes. Then it only has an exact record of how unreliable it is.

### SLI design: good events over valid events

An SLI is always a **ratio from 0 to 1**: good events divided by valid events. Writing it this way forces you to make three decisions that unclear metrics hide.

**What is an event?** For checkout, it is one request to `POST /v1/checkouts`. For payouts, one payout. For a data pipeline, one record or one batch. (The data SLOs in [Quality and governance](#de-quality-governance) use this shape for freshness and completeness.)

**What is valid?** Events that the service is responsible for. For checkout, PulsePay leaves out:

- Client errors caused by the shopper or merchant: `400`, `401`, `403`, `404`, `409` and `422`. Their own wrong input is not a failure of the service.
- Synthetic traffic: probes, load tests and the end-to-end trace test from Chapter 3. These are marked with the `pulsepay.synthetic` baggage key.
- Health checks and other routes that users do not use.

It **keeps** `429 Too Many Requests` on purpose. PulsePay limited a real shopper, so that is PulsePay's failure. It also keeps `408` and gateway timeouts, because the shopper waited and got nothing.

**What is good?** For availability, a response that is not a `5xx` and not a `429`. For latency, a successful response that is faster than the threshold.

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

*Month 2's backfill: 29,946,000 good out of 30,000,000 valid is 99.82%. The 54,000 bad events used 180% of a budget of 30,000 events.*

> **Watch out!** Every exclusion (thing you leave out) is a place where failure can hide. "Leave out `404`s" seems sensible. But a bad deploy can break routing, and then every checkout returns `404`. PulsePay sets a limit: if `404`s on the checkout route are more than ten times their normal rate, they count as bad. Check your exclusions again each time an incident does not show in the SLI.

**In plain English:** an SLI is a fraction. Of the attempts that should have worked, how many did? The division is easy. The hard part is to agree which attempts count and what "worked" means.

**The everyday analogy:** a school's exam pass rate. Pupils who were ill and took the exam later are not counted. A pupil who came and gave in an empty paper is counted, because the school was responsible for teaching them. Discuss what to count early and calmly, and the pass rate means something. Discuss it on results day, and it means whatever the loudest person wants.

**Edge cases and exceptions:**

- **Retries make both numbers bigger.** A shopper gets a `503`, presses Pay again and succeeds. That makes one bad event and one good one. This is usually right, because they did see a failure. But a client that retries five times turns one bad moment into five bad events. Learn how your clients retry before you read the number.
- **Client disconnects.** A shopper closes the tab during a request, so the request gets no response (some proxies log this as `499`). Count it as bad only if the server was already slow when they gave up, for example over the latency threshold. If not, leave it out. Otherwise, impatient shoppers look like your outages.
- **Partial success.** A checkout takes the payment but fails to send the receipt email, and returns `201`. If the receipt matters to the user, it needs its own SLI on the notification path. Do not hide it as a small note on checkout's SLI.
- **Errors that look like success.** A `200` with `{"status": "error"}` in the body is a failure that the status-code rule cannot see. Fix the API to use correct codes, or count a business event instead.

> **Mini-challenge:** for each checkout request, say if it is excluded, good or bad under PulsePay's rules: 
>
> - (a) a `422` for an expired card;
> - (b) a `503` during a deploy;
> - (c) a synthetic probe that got a `500`;
> - (d) a `429` because one merchant's traffic was limited;
> - (e) a `404` in a minute when `404`s were 30 times their normal rate.
>
> <details><summary>Answer</summary>
>
> - (a) Excluded: it is the shopper's input.
> - (b) Bad: a deploy is a change made by PulsePay.
> - (c) Excluded from the SLI, but the probe's own alert should still fire.
> - (d) Bad: PulsePay limited a real shopper.
> - (e) Bad: the limit applies above ten times the normal rate. A sudden flood of `404`s usually means broken routing, not shoppers typing wrong addresses.
>
> </details>

### Where you measure decides what you can see

You can measure the same checkout in four places. Each place sees a different set of failures.

**In plain English:** a failure is counted only if the place that counts can see it. If you measure too deep inside the system, failures in front of it disappear from your numbers.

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

*The browser sees everything but its data is messy. The edge sees what the shopper got from you. The service sees only what reached it.*

| Measurement point | Sees | Misses | PulsePay use |
|---|---|---|---|
| Browser (RUM) | Everything the shopper experiences | Nothing, but includes their bad Wi-Fi | Diagnostic SLI, trend only |
| Edge (Front Door logs) | Every request that reached PulsePay, including edge timeouts | Requests the browser never sent | **Primary availability and latency SLIs** |
| Service (`checkout-api` telemetry) | Requests that reached the service | Edge timeouts, routing failures | Per-service SLOs, diagnosis |
| Synthetic probe | One scripted path, on a schedule | Most real-world variety | Low-traffic coverage, early warning |

"The numbers from `checkout-api` look better," says Amit. "Can't we take those?"

"They look better because they see less," says Kiran. "For example, a shopper waits, gets a `504` from the edge and leaves. Your service may never hear about it."

For a customer-facing SLO, measuring at the edge is the right default. SLIs on each service are still useful as **internal** SLOs for the team that owns the service. Dependency SLOs come from these.

**The everyday analogy:** judging the service in a restaurant. From the kitchen window, every plate looks on time. At the table, you see plates that got cold while the waiter was busy. From the street, you also see people who gave up waiting at the door. Each view is honest, but each sees a different restaurant.

> **Boundary check:** the edge sees only what reached the edge. DNS failures, a shopper's bad mobile connection and a browser that blocks a request never arrive. So an edge SLI can be green while shoppers on one mobile network cannot pay. That is why the browser view stays as a trend for finding problems, even though its data is too messy for the official number.

**Edge cases and exceptions:**

- **Cached answers make the edge look better.** If the edge answers some requests from cache, they are fast and successful by definition. Keep cacheable routes out of an SLI that should measure the origin (your own servers), or give them their own SLI.
- **Platform health probes.** Load balancers and the edge send their own test requests to origins. These are not shoppers. Leave them out by user agent or route. Otherwise a dead origin's probe failures count against the SLO twice.
- **Two places, two numbers.** The edge says 99.82% and `checkout-api` says 99.95%. The gap is not a bug. It is the failures in front of the service. Track the gap as its own number. If it grows suddenly, something changed in the edge, routing or network.

### Synthetic checks: testing the journey from outside

A **synthetic check** is a scripted request that a machine sends on a timer, pretending to be a user. Your server metrics can't see a broken DNS name, an expired certificate or a dead edge route, because those requests never arrive. A check from outside can.

**An everyday example:** some shop owners ring their own shop from the street each morning. If nobody answers, they know before the first customer does.

On Azure, you set one up with an Application Insights **standard test** like this:

1. Choose a URL that's reachable from the public internet, and the expected status code.
2. Add a content match, so an error page with status 200 doesn't pass.
3. Run it from at least five locations. Turn on retries, to remove one-off network failures.
4. Alert when most locations fail, for example three of five.
5. Turn on the certificate lifetime check, so you're warned before it expires.

This table shows what each kind of signal can tell you.

| Signal | Sees | Misses |
|---|---|---|
| Server request metrics | Every request that arrived | Requests that never arrived |
| Synthetic check | The path from outside, even at 03:00 | Journeys it doesn't try |
| Real user monitoring | What real browsers saw | Problems when nobody is using the site |

**Worked example:** PulsePay checks `merchant-api` from five locations, each every five minutes. That's about one request a minute (illustrative numbers). One night the certificate on the custom domain has a fault. Server error rates stay at zero, but all five locations fail.

**When to use it, and when not.** Use it for the few journeys that matter most, and for quiet services. Don't count synthetic requests in the user SLI, or easy probes hide real failures. A private endpoint can't be reached by these tests, so send a health signal from inside the network instead. Old **URL ping tests** retire on 30 September 2028, so build standard tests.

**The mistake people make:** checking only `/health`. The page says "OK" while checkout is broken. Check a real journey, with test data that can't move money.

### The latency SLI is a threshold, not an average

A latency SLI counts events that are **fast enough**: "successful checkout requests served in under 800 ms". The SLO then says what share must be fast: 99%.

**In plain English:** do not ask "how fast are we on average?". Ask "how many people waited too long?". The second question has an answer that you can count and budget.

In maths, this says the same thing as "p99 latency under 800 ms" for the same requests. If 99% of requests are under 800 ms, then the 99th percentile is under 800 ms. But writing it as a ratio has three benefits:

- It is an SLI like any other: good over valid, with the same budget maths and the same burn-rate alerts.
- You can calculate it **exactly** from a count of requests faster than 800 ms. You do not need to estimate a percentile.
- You can add it up over time and across copies of the service. You **cannot average percentiles** (the average of ten pods' p99s is not the p99 of all of them). But you can add the counts of fast requests from ten pods and divide by the total.

Some services need more than one threshold. PulsePay's internal SLO for `fraud-svc` is "90% under 100 ms and 99% under 400 ms".

**The everyday analogy:** a pizza shop that promises "delivered within 30 minutes". It does not watch its average delivery time. It counts late pizzas. On one night, most pizzas take 12 minutes and a few take 90. The average looks lovely, and many customers want their money back.

> **Boundary check:** a threshold counts *if* a request was slow, not *how* slow. A checkout of 900 ms and one of 30 seconds are both just "not fast". This is usually fine for a budget. But if the very slowest requests matter, add a second, looser threshold (or watch p99.9 on a dashboard).

**Edge cases and exceptions:**

- **Fast failures look fast.** If failed requests count in the latency SLI, an outage that returns instant `500`s *improves* latency. So PulsePay's latency SLI covers only successful requests. Failures belong to the availability SLI.
- **Timeouts fall between the two.** A request that times out at the edge is not successful, so it is not in the latency SLI. Make sure the availability SLI counts it as bad, or it disappears from both.

### Why averages lie: a worked example

Here is the month-2 checkout latency, made into a sample of 10,000 successful requests with the same shape:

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

*The slow part is too thin to see on a pie chart, and that is the point. It is 1.5% of requests but half of all the waiting time.*

Now calculate the numbers that people usually quote:

- **Mean** (average):
  - 1,200,000 ÷ 10,000 = **120 ms**.
  - This is Divya's number. It is true.
- **Median (p50)**: put the requests in order. The 5,000th is on the fast path. **50 ms.**
- **p90**: the 9,000th request. The first 8,850 are fast. Positions 8,851 to 9,850 are the normal path. **150 ms.**
- **p95**: the 9,500th. It is still the normal path. **150 ms.**
- **p99**: the 9,900th. Positions 9,851 to 10,000 are the slow path. **About 4 s.**
- **Share under 800 ms**:
  - 9,850 ÷ 10,000 = **98.5%**.
  - This is below the 99% SLO.

So "average 120 ms" and "p99 of 4 seconds" come from the same data.

- The fast requests (88.5%) control the average.
- The slow 1.5% used **half** of all the waiting time (607,500 of 1,200,000 ms).
- At 30 million checkouts a month, 1.5% is **450,000 shoppers**. Each waits four seconds while deciding whether to pay.

Averages mislead for two more reasons:

- **Long-tail data (a few very large values).** Latency has a lowest limit (nothing is faster than the network) but no highest limit. A few very slow requests pull the average around and hide the real shape.
- **One user makes several calls.** Say each call has a 1% chance of being slow, and a page makes five calls. Then the page is slow for about 5% of shoppers:
  - 1 − 0.99⁵ ≈ 4.9%.
  - So your p99 per call is closer to your p95 per shopper.

> **Mini-challenge:** you fix the 150 slow requests so they take 150 ms like the normal path. What happens to the mean, the p99 and the share under 800 ms?
>
> <details><summary>Answer</summary>
>
> - Total time becomes 442,500 + 150,000 + (150 × 150) = 615,000 ms.
> - So the mean is **61.5 ms**.
> - The 9,900th request is now on the 150 ms path, so the **p99 is 150 ms**.
> - Every request is under 800 ms, so the share is **100%**.
>
> Fixing 1.5% of requests halves the mean and makes the p99 more than 25 times smaller. That is why work on the slowest requests is worth much more than their share of traffic suggests.
>
> </details>

> **Boundary check:** a percentile needs enough data to mean anything. The p99 of 50 requests is just the slowest request, and so is the p99.9 of 500. For quiet services or short windows, report the share under the threshold instead of a high percentile. That share still means something at any traffic level.

### Computing percentiles honestly: histograms and bucket boundaries

Real systems do not keep the latency of every request. They keep a **histogram**: counts of requests in latency buckets (ranges). OpenTelemetry's `http.server.request.duration` is a histogram in seconds. The semantic conventions recommend these default bucket edges: 5, 10, 25, 50, 75, 100, 250, 500, 750 ms, then 1, 2.5, 5, 7.5 and 10 s.

Here is the problem: **800 ms is not an edge**. A query for "how many requests were under 800 ms?" must guess what share of the 750 ms to 1 s bucket was under 800.

It guesses by spreading them evenly (linear interpolation). With many slow requests, the guess can be wrong by more than the whole error budget.

The rule: **every SLO threshold must be exactly a bucket edge.** PulsePay sets a view (a histogram setting) on the checkout services. Its edges are at 50, 100, 200, 300, 500, **800** ms, 1, 2, 4 and 8 s.

The code is in the implementation section. Then "requests under 800 ms" is an exact count (the cumulative bucket `le="0.8"` in Prometheus), not a guess.

Two more traps:

- **Percentiles from sampled traces are estimates.** Application Insights stores sampled requests with a weight called `ItemCount`. Use `percentilesw(DurationMs, ItemCount, 99)` in KQL. For SLIs, prefer metrics that are not sampled. Traces find problems; metrics count. (Chapter 3 said the same from the other side.)
- **Do not calculate an SLI from a percentile of percentiles.** Prometheus's `histogram_quantile` over summed buckets is fine. Averaging the p99 of each pod is not.

**A worked example: how big the guessing error can be** (illustrative).

- In a month with a long Redis failover, 500,000 successful checkouts are in the default 750 ms to 1 s bucket.
- Linear interpolation assumes they are spread evenly. So it counts 20% of them (100,000) as under 800 ms and 400,000 as slow.
- But say the cache-miss requests are really all at about 780 ms. Then all 500,000 were fast.
- The estimate is wrong by 400,000 events. That is more than the whole latency SLO budget of about 300,000 (1% of 30 million).

Put a bucket edge at 800 ms and the error disappears.

> **Boundary check:** an exact edge makes the *count* exact. It does nothing for percentiles between edges, which are still estimates. Edges are also fixed for each instrument (metric). Say Product later moves the threshold to 600 ms. Then you need a new edge and a full window of new data before the SLI is exact again.

**Edge cases and exceptions:**

- **Changing buckets during a window.** Older data has no `le="0.8"` series. So a 30-day query silently counts only the days after the change. Add new edges next to the old ones and write the date in the SLO document. Do not report the new SLI until a full window has passed.
- **Units.** OpenTelemetry's HTTP duration is in seconds, so the edge is `0.8`, not `800`. An edge of `800` puts every request in the first bucket and reports a perfect latency SLI.

### Request-based vs window-based SLIs

There are two ways to turn events into a 30-day SLI.

**In plain English:** you can count failed requests, or you can count broken minutes. The first measures how many people you let down. The second measures how long you were down.

**Request-based (occurrences):** count all good and valid events in the window and divide. 29,946,000 ÷ 30,000,000 = 99.82%. Every request counts the same.

**Window-based (time slices):** cut the window into slices (one minute is common). Mark each slice good or bad with a rule. For example: "good if at least 99% of requests in that minute succeeded and the minute's p99 was under 800 ms".

The SLI is good minutes ÷ total minutes. 30 days is 43,200 minutes. At 99.9%, 43 bad minutes are allowed.

The two give different answers when traffic is not flat, and it never is. Take two total outages of ten minutes each:

- one at 03:00, when PulsePay gets about 200 checkouts a minute;
- one at 12:30, at the lunch peak of about 6,000 a minute.

| | 03:00 outage | 12:30 outage |
|---|---|---|
| Failed checkouts | 2,000 | 60,000 |
| Request-based budget used (30,000 failures allowed) | **6.7%** | **200%**: the budget is gone twice over |
| Window-based budget used (43.2 bad minutes allowed) | **23%** | **23%** |

Which is right? It depends on what you want the SLO to mean.

- **Request-based** matches the harm to the business. The lunch outage hurt 30 times more shoppers, and the budget shows it. PulsePay uses it for checkout. Its weakness: for a service with little traffic, a few requests swing the SLI a lot, and a total outage at night hardly shows.
- **Window-based** matches "how long were we broken?". This is how contracts and status pages usually talk. It treats every minute the same, so it is steady for quiet services. Its weakness: it ignores how many people were hurt. Also, the slice rule ("99% of requests in the minute") is one more threshold to argue about.

PulsePay uses:

- request-based SLOs for checkout and payouts;
- a window-based measure for the SLA, because the contract talks about minutes;
- window-based SLOs for quiet internal services. One example is the merchant onboarding (sign-up) API, where 40 requests an hour make a request-based SLI jumpy.

> **Interview tip:** when asked "request-based or time-based?", give the 03:00 and 12:30 example. It shows you understand the choice. It decides if your budget measures **people affected** or **time broken**. Say that you would choose on purpose for each service.

**The everyday analogy:** a train company can report delays as "passengers delayed" or as "minutes of delay on the line". A 20-minute signal fault at 08:15 and the same fault at 23:15 cost the same minutes but very different numbers of passengers. Both reports are honest. They answer different questions.

> **Boundary check:** a window-based SLI is only as good as its slice rule, and you will have to defend every slice rule. A minute with 99.85% success is "bad" under a 99.9% rule and "good" under 99.8%. So a one-character change in the settings can move the budget. Write the rule in the SLO document, and change it only at a review every three months.

**Edge cases and exceptions:**

- **Empty minutes.** KQL 4 below treats a minute with no requests as good. If you measure at the service and nothing arrives during a total outage, it looks like a row of perfect, empty minutes. Measure window-based SLIs at the edge. Or treat a minute as bad when traffic falls far below the normal level for that time of day.
- **Low traffic makes request-based jumpy and window-based rough.** At 40 requests an hour, most minutes have zero or one request. So one failure makes the whole minute bad. For such services, use longer slices (five minutes) or a longer window (90 days) to get a steadier number.

### Choosing SLO targets

A target is a product decision that looks like an engineering number. Use four inputs, in this order:

1. **What do users need?** Shoppers leave a checkout that hangs for seconds. Merchants accept a payout that takes ten minutes, but not one that disappears. Start from what users will accept, not from how the system behaves now.
2. **What does the system do today?** Calculate the SLI over the last 30 to 90 days. A target far above today's performance is only a wish. A target equal to it leaves you nothing to spend.
3. **What do dependencies allow?** You cannot be more available than your hard dependencies combined (more on this below).
4. **What does each extra nine cost?** See the next section.

Then use three simple rules:

- **Start lower than you want, and tighten later.** It is much easier to raise a target after three good months than to lower one you already promised.
- **Not every service needs the same target.** The reports page of the merchant dashboard does not need checkout's 99.9%. For example, a merchant who can't open a report tries again after lunch. A shopper who can't pay is gone.
- **Fewer SLOs, taken seriously.** Two or three for each user journey. An SLO that nobody acts on is just a dashboard, not a target.

"Why don't we just write 100%?" asks Divya. "I'd love that slide."

"Because then you can never release again," says Pankaj. "Every release is a small risk, and your budget is zero."

Divya takes a moment. It's the first time that Pankaj has argued *for* her releases.

**In plain English:** choose the lowest target that keeps users happy. Check that today's system can roughly meet it. Only then ask if a higher one is worth paying for.

**A worked example: how checkout got 99.9%.** You and Kiran go through the four inputs in order:

| Input | What you found | Effect on the target |
|---|---|---|
| User need | Shoppers retry a failed payment once at most, then many abandon | Failures matter a lot: at least 99.9% |
| Today's system | Backfill: 99.82%, 99.94%, 99.95% over three months | 99.9% is met two months in three: achievable with work |
| Dependencies | Five hard components multiply to about 99.75% at face value | Needs fallbacks and two acquirers to reach 99.9% |
| Cost of the next nine | 99.95% needs active-active for `payments-svc`, not funded | Stop at 99.9% this year |

The answer is not the highest number that someone could defend. It is the number where all four rows agree.

> **Boundary check:** a target taken from past data also takes the gaps in that data. Say the SLI was measured wrongly last quarter (inside the service, for example). Then the past results look better than they really were, and your new target is too tight. Fix the measurement first, then choose.

**Edge cases and exceptions:**

- **A new service with no history.** Set a temporary SLO from the user need, mark it as temporary, and review it after one full window. Do not attach a budget policy until the number is stable.
- **Busy seasons.** A rolling 30-day window with the big sale weekend in it behaves differently from one without it. Agree early if the target stays the same in the busy season. Do not find out in December that the budget is gone.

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

*Payouts are at the top left: high impact, and the next nine is cheap (per-message settlement and a dead-letter alert, from Chapter 3). So that target was tightened first.*

### The cost of each extra nine

Each extra nine makes the budget ten times smaller. Here is what that means in time and in failed checkouts, for PulsePay's 30 million checkout requests per 30 days:

**In plain English:** each extra nine in the target leaves you only a tenth of the room for failure. Buying that tenth usually costs more than everything before it.

| SLO | Bad allowed | Per 30 days | Per week | Per year (365 days) | Failed checkouts allowed per 30 days |
|---|---|---|---|---|---|
| 99% | 1% | 7 h 12 min | 1 h 40 min 48 s | 87 h 36 min (3.65 days) | 300,000 |
| 99.5% | 0.5% | 3 h 36 min | 50 min 24 s | 43 h 48 min | 150,000 |
| **99.9%** | 0.1% | **43 min 12 s** | 10 min 5 s | 8 h 45 min 36 s | **30,000** |
| 99.95% | 0.05% | 21 min 36 s | 5 min 2 s | 4 h 22 min 48 s | 15,000 |
| 99.99% | 0.01% | 4 min 19 s | about 60 s | 52 min 34 s | 3,000 |

The maths is one line:

- budget = (1 − SLO) × window.
- For 99.9% over 30 days: 0.001 × 43,200 minutes = 43.2 minutes.
- So full downtime of 43.2 minutes uses the whole budget.

The table does not show what each row asks of the organisation. Think of the budget as **time to notice plus time to fix, for every incident in the window**:

| SLO | What it implies operationally (illustrative) |
|---|---|
| 99% | A human can notice in an hour and fix by hand. Manual deploys survive. One region is plenty. |
| 99.5% | On-call with a response target of about 30 minutes. Rollbacks must be quick. |
| 99.9% | Paging in minutes, automated rollback, canary releases, zone-redundant data stores. Two 20-minute incidents use the whole month. |
| 99.95% | Most incidents must be stopped by automation before a human joins the call. Failover rehearsed, not theorised. |
| 99.99% | Four minutes a month. No human response can fit. Needs active-active across regions, automated failover for every dependency, and dependencies that are themselves better than 99.99%. |

The cost grows by **multiplying**, not by adding. Each nine usually means:

- new architecture (a second region);
- new process (automatic release safety);
- more people on call.

It also slows new features, because every change needs more safety around it. For example, a new saved-cards button waits for the same long checks as a new payment rule. So for most services the right answer is not "as many nines as possible". It is "the nines that users notice, and not one more".

> **Watch out!** 99.999% ("five nines") is 26 seconds a month. Unless your users are heart pacemakers or air traffic control, a five-nines SLO for an internet service shows that nobody did the maths. Your users' own Wi-Fi and mobile networks fail much more often than that. So the extra money buys a difference they cannot feel.

**The everyday analogy:** arriving on time for an important meeting.

- 99% means leaving with a sensible amount of extra time.
- 99.9% means leaving early and checking the trains.
- 99.99% means staying in a hotel next door the night before, with a second alarm and spare clothes.

Each step costs far more than the last and removes a smaller part of the risk.

> **Boundary check:** the minutes in the table assume full outages at average traffic. A partial outage (2% of requests failing) uses the budget fifty times more slowly than a full one. So "43 minutes" can be two days of a slow leak. That is why request-based SLOs count the budget in events. The minutes only help you picture it.

> **Mini-challenge:** Divya wants to tighten checkout to 99.95%. Last quarter, PulsePay's incidents took on average 25 minutes from the first bad request to full recovery. There were about two a month. Can the new target work without changing how incidents are handled?
>
> <details><summary>Answer</summary>
>
> No. 99.95% over 30 days is 21 minutes 36 seconds. This is less than *one* average incident, even before you count the second.
>
> To make 99.95% real, you need one or both of these:
>
> - stop incidents much faster (automatic rollback, and canaries that stop within minutes);
> - make incidents hurt only part of the traffic (a canary at 5% uses budget twenty times more slowly than a full outage).
>
> Tighten the target after these exist, not before.
>
> </details>

### SLA vs SLO, and the 99.99% promise

An **SLO** is an internal target. If you miss it, you change your priorities. An **SLA** is a contract. If you miss it, you pay. So the two must be different numbers. The SLA is looser, to leave a **safety margin**:

```mermaid
flowchart LR
  Ideal["100 percent<br/>impossible and pointless"] --> SLO["Internal SLO<br/>99.9 percent"]
  SLO --> Margin["Safety margin<br/>time to react before money moves"]
  Margin --> SLA["External SLA<br/>99.5 percent, service credits"]
  SLA --> Breach["Breach<br/>credits, trust, legal"]
```

*You should miss your SLO a few times a year, and your SLA almost never.*

The three big company contracts promised **99.99%** with credits. Your review with Vikram finds four problems with them:

1. **No agreed measurement.** The contracts did not say what "available" means: which endpoint (address), measured where, over what window, and if planned maintenance counts. An SLA with no measurement rule is a court case waiting for an incident.
2. **Tighter than the SLO.** PulsePay's own target is 99.9%. Promising 99.99% to customers means the contract is broken every time the internal target is only just met.
3. **Tighter than the dependencies.** Several Azure services and card networks that PulsePay uses publish SLAs, or really deliver availability, below 99.99% for PulsePay's set-up. Check the current SLA documents for exact figures. The point: you cannot sell more nines than the platform below you gives, unless you have extra copies (redundancy) that you do not have yet.
4. **Already broken.** The week-1 blackout alone was 45 minutes.

"I saw 99.97% on a slide," says the sales director. "So I rounded up a little."

"Nobody told you what that number measured," says Kiran. "And the little step is big. It goes from 13 minutes a month down to 4."

Vikram negotiates this result:

- The three merchants get the credits they are owed for month 1 (illustrative: a few thousand pounds in total).
- At renewal, the contracts change to a standard SLA of **99.5% monthly availability**. It is measured at PulsePay's API edge, leaves out announced maintenance, and has a clear credit table.
- Sales gets a rule: **no SLA tighter than one nine below the internal SLO without the SRE lead's sign-off.**

To the sales director's credit, they ask for a one-page explanation for new customers. Kavya writes it.

**In plain English:** the SLO is the standard you set for yourselves. The SLA is a much lower line, and below it you pay customers. The gap between them is your time to notice and fix things before money moves.

**The everyday analogy:** a restaurant kitchen aims to send main dishes out within 20 minutes. The menu promises a free dessert if a main takes more than 45. On most busy nights the kitchen misses 20 minutes and fixes its process. It almost never gives a free dessert. If the menu promised 15 minutes, the kitchen would give free desserts every night while still meeting its own goal.

> **Boundary check:** a looser number is not enough alone. The SLA must be *measured* the same way as the SLO. Otherwise the two can disagree about the same month. For example, an SLA counted per merchant can be broken for one large merchant whose requests all go through one failing acquirer. At the same time, the SLO for the whole platform is green.

**Edge cases and exceptions:**

- **Maintenance exclusions.** Most SLAs leave out announced maintenance. Most SLOs should not, because shoppers still could not pay. Keep the exclusion in the contract and the honest count in the SLO.
- **Credits only on request.** Many SLAs pay credits only if the customer asks. That is no reason to ignore breaches. Report them before the customer asks, which is what PulsePay did for the three merchants in month 2.

### Composite and dependency SLOs

**In plain English:** if checkout needs five things to work at the same time, it can only be as reliable as all five together. That is less reliable than any one of them.

Checkout does not run alone. One checkout request needs `checkout-api`, `payments-svc`, `fraud-svc`, Azure SQL and the card network, one after another (in series).

- A **hard** dependency is one where, if it fails, checkout fails.
- A **soft** dependency is one where checkout works worse but still succeeds.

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

*Hard dependencies multiply into checkout's availability. Soft ones add delay, not failures, as long as the fallback (backup path) really works.*

The rule in short: for hard dependencies in series, availability multiplies.

- Five hard parts, each at 99.95%:
- 0.9995⁵ ≈ **99.75%**.
- This is below checkout's 99.9% target, before you even count checkout's own bugs.

The full method, including parallel redundancy (two copies side by side), is in [Composite SLAs: the maths every architect must do by hand](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand).

This is what PulsePay does with that maths:

- **Divide the budget.** Checkout's budget of 0.1% is shared across the hard path: `checkout-api` 0.03%, `payments-svc` 0.03%, data and network dependencies 0.04%. Each internal team gets an **internal SLO** that fits its share: `payments-svc` runs to 99.97%.
- **Turn hard dependencies into soft ones.**
  - `fraud-svc` fails open (allows the payment) for low-value transactions and fails closed (blocks it) for high-value ones. This is a risk decision signed by Divya and the fraud team.
  - If Redis fails, the app uses SQL.
  - The outbox absorbs Service Bus outages.
  - Each fallback takes a dependency out of the multiplication.
- **Add a second copy where you cannot soften.** Use two card acquirers with automatic failover. This makes the card network a pair side by side, not a single weak point. For the rest, multi-region design is covered in [Multi-region and disaster recovery](#sd-multi-region).
- **Do not count twice.** Dependency failures already show in checkout's edge SLI. Use dependency SLOs to **share out** the budget and to **own** fixes, not to add a second total.

> **Watch out!** A soft dependency whose fallback has never run is really a hard dependency plus hope. PulsePay's Redis "fallback to SQL" was in the code for two years and had never run at peak load. The month-2 failover showed that it turned a cache outage into a 4-second checkout. Test fallbacks on purpose, with fault injection (causing failures deliberately) ([Chapter 9](#sre-postmortems-chaos)).

**The everyday analogy:** old festive lights wired in series. One dead bulb and the whole string is dark. So a string of 50 good bulbs is less reliable than any one of them. Put two strings side by side and the tree stays lit unless both fail at once. Hard dependencies are the single string. Two acquirers with failover are the second string.

> **Boundary check:** the multiplication assumes that failures are independent (one does not cause the other). Two acquirers reached through the same network path, or two databases in the same zone, fail together. Then the parallel maths ("both must fail") is far too hopeful. Before you trust a redundancy number, ask what single event could break both halves.

**Edge cases and exceptions:**

- **Soft still costs time.** A fallback that waits 2 seconds for Redis to time out before using SQL keeps checkout *available*, but it spends the *latency* budget. Give soft dependencies short timeouts, or a circuit breaker (a switch that skips them while they are down).
- **Not every request uses every dependency.** Pay-by-link checkouts never use the card networks. Do the composite maths for each path. One mixed number for all paths hides which path is weak.

> **Mini-challenge:** from PulsePay's side, each acquirer is 99.5% available, and failover between them is automatic. Assume their failures are independent. How available is "the card network" for checkout? What happens to that number if both acquirers use the same network provider, which is itself 99.9% available?
>
> <details><summary>Answer</summary>
>
> Both must fail at the same time:
>
> - 0.005 × 0.005 = 0.000025.
> - So the pair is 99.9975% available.
>
> Now put the shared provider in front, in series, and multiply:
>
> - 0.999975 × 0.999 ≈ 99.897%.
>
> The shared provider decides the result, and the pair's high number hardly matters. Redundancy only helps up to the first thing that both halves share.
>
> </details>

### Error budgets: a spending allowance

**In plain English:** the budget is the amount of failure that the target allows. So anything that might cause failure, from a release to an experiment, is paid for from it.

The budget turns the SLO into something you can **spend**.

- Every bad event spends a little.
- Releases spend budget (most incidents start with a change).
- Experiments spend budget.
- Planned maintenance spends budget, unless the SLI leaves it out.

If budget is left at the end of the window, you were more careful than you needed to be, and you could have released faster.

Three numbers drive every decision:

- **Budget remaining** = 1 − (bad events ÷ allowed bad events). In month 2, checkout's was:
  - 1 − (54,000 ÷ 30,000) = **−80%**.
  - A negative number means you spent more than allowed.
- **Burn rate** = how fast you spend, compared with the speed that would use exactly the whole budget in the window. A burn rate of 1 uses the budget in 30 days. A burn rate of **14.4** uses 2% of it in one hour. [Chapter 5](#sre-burn-rate) covers alerts on burn rate.
- **Time to exhaustion (until the budget is empty)** = budget remaining ÷ current burn rate, measured in windows. For example: "At today's rate, the budget runs out on the 19th."

PulsePay uses a **rolling 30 days** window, not the calendar month. A calendar window starts again on the 1st. That encourages risky releases on the 2nd and very careful ones on the 28th. A rolling window has no reset day: a bad day stays counted for exactly 30 days.

**The everyday analogy:** a monthly mobile data plan. 30 GB a month is the budget. Burn rate is how fast you use it. Watching videos on a train on the 3rd is fine if you have used very little. It is careless if you are already at 28 GB. Nobody wins a prize for finishing the month with 29 GB unused; you paid for data you did not use.

**A worked example: time to exhaustion, in the middle of a window.**

- On day 10 of a new window, checkout has used 18,000 of its 30,000-event budget. That is 60%, so 40% is left.
- In the last 24 hours it had 1,500 bad events. The rate that would use exactly the budget in 30 days is 1,000 a day.
- So the burn rate is 1.5.
- Time to exhaustion = 0.4 × 30 days ÷ 1.5 = **8 days**.
- Check it another way: 12,000 events left ÷ 1,500 a day = 8 days.

So without a change, checkout becomes Frozen on about day 18. The pipeline will say so; no meeting is needed.

> **Boundary check:** in a rolling window the budget does not fill up again on a date. It fills up as bad days leave the window. A big incident on day 1 affects every release decision for exactly 30 days, and then disappears overnight. If your budget suddenly "recovers", check if something got better or an old event just left the window.

**Edge cases and exceptions:**

- **Negative budget.** Month 2 ended at −80%. Recovery then depends on the past. The two bad days must leave the window before the budget is positive again, whatever you fix today. The policy's Recovering state exists so that teams are not frozen for weeks after the cause is gone.
- **Quiet hours make burn look big.** Take ten failures out of 2,000 requests at 03:00. That is a 0.5% error rate and a burn rate of 5, from one short problem. Be careful with burn rates over short windows when traffic is low. Chapter 5's multi-window rules deal with exactly this.

### The error budget policy: freeze rules, release gating and exceptions

The policy is the part that ends the war. It is a one-page document, signed by Divya, Pankaj and Vikram. It says before anything happens what to do at each budget level, so nobody has to argue during an incident.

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

*The state is calculated, not argued. The pipeline reads it before every production release.*

PulsePay's policy for checkout and payouts:

| State | Releases to the checkout or payout path | Other obligations |
|---|---|---|
| **Healthy** (over 50% left) | Daily releases allowed, through canary with automatic rollback | None. This is Divya's daily-release world. |
| **Caution** (25 to 50%) | Releases continue; changes to payment logic need a second reviewer and a longer canary | One reliability item in every team's sprint |
| **Restricted** (0 to 25%) | Only low-risk changes and reliability fixes, plus features with Kiran's sign-off | Reliability work takes priority over new features |
| **Frozen** (exhausted) | Feature releases stop; only reliability fixes, security patches and legally required changes | Postmortem for every incident that spent over 20% of the budget, with dated actions |
| **Recovering** | As Restricted | Back to Healthy after 7 days of burn rate under 1 |

**Exceptions.** They are written into the policy, so nobody invents them under pressure:

- **Security fixes and legal deadlines** are always released.
- **Silver bullets (special passes):** Divya may override a freeze twice per quarter for a release that the business really needs. It must be in writing, and Vikram must agree. Unused passes are not saved for later.
- **Outside outages** (a cloud region failure, or a card network outage with no PulsePay change involved) **count** against the budget, because shoppers felt them. They do not start a freeze by themselves. They start an architecture review: a dependency that can use the whole budget needs a second copy or a fallback.
- **Disagreements** about whether an event should count go to Kiran, then Vikram. Never solve them by editing the SLI during an incident.

What each leader got:

- **Divya** got daily releases whenever the budget is healthy, which is most weeks according to the backfill. She also got a rule that freezes have an end and are automatic, not political.
- **Pankaj** got a full stop when reliability is really bad, promised time for reliability work, and postmortems that lead to real action.
- **Vikram** got one number and one rule.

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

*The budget decides if a release may start. The canary's own SLI decides if it may finish.*

The canary part is covered in [Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves). The gate part, with the query and the script, is in the implementation section.

**In plain English:** the policy is the rule book you write while everyone is calm, so nobody has to invent rules during a crisis. For each level of remaining budget, it says what may be released and which work comes first.

**The everyday analogy:** the rules of a sport are agreed before the season, not argued about after each goal. A referee who made up a rule during the match would lose the trust of both teams, even if the decision was fair.

> **Boundary check:** a gate only controls what goes through it. In week 1, a script outside the pipeline pushed Amit's configuration change, so no budget gate would have seen it. The policy must cover every way into production (code, configuration, feature flags, infrastructure). Otherwise the riskiest changes go around it.

**Edge cases and exceptions:**

- **Who is frozen when a shared journey's budget runs out?** Several services spend checkout's budget. PulsePay freezes the services on the checkout path, and the postmortem decides which team does the fix. This way, one team's incident does not quietly stop another team's unrelated work for long.
- **Changing the label to avoid the freeze.** When "reliability" changes are allowed, every change becomes a "reliability" change. Kiran checks the type of everything released during Frozen. Repeated wrong labels go to Vikram.
- **The gate itself fails.** If the budget query fails, the gate must still decide. PulsePay's script fails closed (blocks) for features and open (allows) for fixes. Blocking a rollback fix during an outage is worse than the risk the gate protects against.

> **Mini-challenge:** checkout's budget is at 22%. Amit wants to release a new saved-cards feature. Manoj wants to release a Collector configuration change that reduces trace sampling. What does the policy say for each?
>
> <details><summary>Answer</summary>
>
> 22% means Restricted. Amit's feature needs Kiran's sign-off, and goes through the canary as usual.
>
> Manoj's change is not on the checkout path, so checkout's state does not block it. But it changes data that is used to investigate the SLO, so it should still be low-risk and easy to undo.
>
> Both go through the pipeline. A change that goes around it is the week-1 mistake again.
>
> </details>

### The payouts SLO: counting what never arrives

**In plain English:** to catch something that never happens, start counting when it should have started. When its time is over, treat silence as failure.

Checkout's SLI counts responses. Payouts are harder, because the worst failure is a payout that **never makes any event at all**. An SLI built from "payout completed" events would not have seen month 1's lost payout. It never completed, so it was never counted.

So the payouts SLI is defined on **creations**, not completions:

- **Valid event:** a payout created at least 15 minutes ago (so it has had its chance). Payouts cancelled by the merchant are left out.
- **Good event:** within 15 minutes of creation, the payout reached a **final state that the merchant can see**. This is either `Sent`, or `Rejected` with a notification. (A bad IBAN that is correctly rejected and reported is good handling.)
- **Bad event:** anything else: still `Queued`, stuck in `Processing`, or finished after 15 minutes.

| Month 2, 30 days | Count |
|---|---|
| Payouts created (valid) | 400,000 |
| Final within 15 minutes (good) | 396,400 |
| Late or never finalised (bad) | 3,600 |
| SLI | **99.1%** |
| Budget at 99.5% (0.5% of 400,000) | 2,000 bad allowed: **180% used** |

With this definition, the lost £18,420 payout becomes a bad event **15 minutes** after it was created, not 3 days later when reconciliation ran. A burn-rate alert on this SLI would have fired as soon as a group of payouts stopped finishing.

The cost is one more source of truth: a regular count of payouts that are late and not final. It is read from the payouts table, because no telemetry event will ever announce a payout that was silently dropped.

> **Aha!** The most important SLIs often measure **something that did not happen**. You can only measure "every payout created reaches a final state" if you count from creation and treat silence as failure. Build SLIs from the denominator (what you count in total) first.

**The everyday analogy:** a tracked letter. The post office starts counting when you give in the letter and get a receipt. A lost normal letter never shows up anywhere. A lost tracked letter shows as "posted, never delivered", because the count started at the counter.

> **Boundary check:** counting from creation needs a complete record of creations. If `payments-svc` can fail *before* the payout row is written, this SLI cannot see those payouts either. Write the creation record in the same transaction as the payout itself (the outbox from Chapter 3 does this). Then the denominator cannot lose events.

**Edge cases and exceptions:**

- **Scheduled payouts.** A payout that a merchant plans for Friday must not be "late" on Tuesday. Start the 15-minute clock at the planned release time, not at creation.
- **The edge of the window.** A payout created at 23:58 on the last day finishes in the next window. KQL 5 handles this by counting only payouts that have had their full 15 minutes. Any SLI with a deadline needs the same waiting time.
- **Retries with new IDs.** If a failed payout is retried as a new payout, the first one stays "never final" for ever. Link retries to the first ID, and mark the first one final when its retry succeeds.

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

*Everything in this picture goes into one version-controlled file per SLO. The template is below.*

### Baselines that allow for changes in demand

A baseline is what you expect a number to be, so you can spot a change. Comparing with the same hour last week sounds fair. But demand and the mix of work change.

PulsePay's latency may rise on a Saturday because payments are different, not because the code is worse. A quiet night can hide a real slowdown in noisy numbers. After some days, an automatic limit may also learn the slowdown as normal.

Ask a sharper question: did the same kind of work, at a similar load, get slower? Compare each request type separately. Group results by load level, or compare old and new versions running side by side. Require enough requests before judging. Mark every release on the charts, and keep a fixed reference so slow drift shows.

Keep the SLO alert as well. The SLO says whether users are hurt. The release comparison says whether a change made things worse.

Test the method on history. It should stay quiet on a busy normal Saturday, and flag a past release that really was slower.

### A resilience scorecard built on evidence

A scorecard is a short list of checks that shows how ready each service is for failure. If teams tick boxes themselves, it soon measures optimism.

For PulsePay, collect proof from real systems where you can:

| Area | Example check | Evidence |
|---|---|---|
| Observe | SLOs and alerts exist | Files and rules in the repository |
| Protect | Calls have timeouts | Automatic code or configuration check |
| Recover | Restore was tried recently | Date and result of the drill |
| Outcome | SLO met, incidents don't repeat | Metrics and review records |

The table mixes practices with results, because a team can have every practice and still fail users. Weight checks by how important the service is. Missing evidence counts as "unknown", not "pass".

Show each team its trend and its next best fix. Don't rank teams or use scores in personal reviews, because people will then hide problems.

Check the scorecard itself. After an incident, ask whether the score had shown the weakness. If not, change the checks.

### Starting an SRE team without becoming operations

SRE (site reliability engineering) uses engineering to make services reliable. A small new team is tempted to take everyone's pager. Then it spends all its time on tickets, and other teams stop caring how their code behaves.

Give the team a clear job: the SLO method, shared monitoring standards, the incident and review process, and production readiness checks. Service teams keep running their own services.

There are several ways to work with them: advising, joining one team for a fixed time, or building shared tools. Say when each engagement ends, and what the team will be able to do then. Take on a pager only for a service that meets agreed standards, and hand it back if it stops meeting them.

Limit operational work. Google's SRE books suggest at most half of the team's time. In the first year, two people at PulsePay might pick a few critical journeys, not all services.

Review the engagements every few months, and stop the ones that change nothing.

Measure whether it helps: fewer repeat incidents, less manual work, and more teams managing their own SLOs.

### Turn a percentile into people

A **p99** of 2 seconds means 1 request in 100 is slower than that. It sounds rare. Count requests and visits before you believe it.

**An everyday example:** a lift sticks on one trip in a hundred. You ride it eight times a day, so you meet the fault about once every two weeks.

**One visit makes many requests**, so the risk adds up. Say each request has a 1 in 100 chance of being slow, on its own. For n requests, the chance of at least one slow one is 1 - 0.99^n.

| Requests in a visit | Visits with at least one slow request |
|---|---|
| 1 | 1% |
| 10 | about 10% |
| 50 | about 40% |

Real slow requests often cluster, so measure per visit too.

**Volume turns small percentages into crowds.** For illustration, a system takes 9,000 payments a second. The slowest 0.1% is 9 payments every second. If they miss the card scheme's deadline, 9 people a second are declined.

So choose the percentile from two facts:

1. **The deadline.** What happens to a request that takes longer? A slow page is annoying. A missed payment deadline is a failure.
2. **The traffic.** How many requests sit beyond the percentile each day?

You can also set the objective as a share: "99.9% of payments answer within 800 ms". It states the deadline directly and is easy to count.

Very high percentiles need much data. On a quiet service, p99.9 may describe two requests.

**The mistake people make:** picking p95 because the dashboard offers it, without asking who the other 5% are.

### One average can hide two groups of users

A graph of all start times may show two hills and not one. Most videos start in half a second. A smaller group needs four seconds. The average says "about one second", and nobody has that experience.

**An everyday example:** half of a family wears size 36 and half wears size 44. If you buy size 40 for everybody, nobody can walk.

Two hills nearly always mean two different paths. Some requests find their data in a cache, and the rest travel to the origin. It can also be new and returning users, or two kinds of phone.

1. Draw the **distribution** (how many requests took how long), not only percentiles over time.
2. Split it by a likely cause: cache hit or miss, region, device, version.
3. When one split gives two single hills, you've found the groups.
4. Give each group its own number and its own fix.

This table uses numbers for illustration.

| Group | Share | Start time | What helps |
|---|---|---|---|
| Cache hit | 85% | 0.5 s | Little: it's fast enough |
| Cache miss | 15% | 4 s | Fill the cache earlier, shorten the way to the origin |

"Make everything 20% faster" sounds fair. But the slow group still waits 3.2 seconds, and the fast group doesn't notice. Moving ten of the fifteen slow points to a hit helps those people far more.

Watch the miss group with its own SLI. Otherwise a growing slow group stays hidden behind a good average.

### Many small slowdowns need one owner

A page rarely becomes slow in one day. Four hundred changes each add two or three milliseconds. No single one looks bad, no alarm rings, and after a year the page is a second slower.

**An everyday example:** you put one more small thing into your rucksack each morning. No single thing is heavy. One day you can't lift the bag.

A check that compares a change with last week can't see this, because last week was already slower. So keep two comparisons:

- **With the last release:** finds a sudden jump.
- **With a fixed line**, such as the value at the start of the year: finds the slow climb.

Then make the total somebody's job:

1. Give the page a **latency budget**, for example 1,200 ms for the slow 5% of loads, and split it between the parts.
2. Name one owner for the total. Each team owns its part.
3. Record what each change adds, even when it's tiny. Write it into the pull request.
4. A team that needs more must take it from its own part, or ask the owner.
5. Each quarter, pay back: remove old scripts, unused fields and calls that nobody reads.

For illustration, 400 changes with 2.5 ms each make 1,000 ms. A limit of "no change may add more than 50 ms" lets every one of them through.

**The mistake:** you look for the one guilty change. There isn't one, so the search ends with nothing, and the climb goes on.

### Forecast each step, not only the visitors

"Three times more visitors" doesn't mean three times more load everywhere. A campaign can change **who** comes and **what they do**.

**An everyday example:** a shop expects twice as many people. All of them come for the one item on offer, so one till queue grows tenfold.

For each step of the journey, forecast visitors, the share who go on, and the peak minute:

| Step | Normal per hour | Campaign per hour |
|---|---|---|
| Visitors | 10,000 | 20,000 |
| Add to basket | 1,000 | 6,000 |
| Checkout | 500 | 4,200 |

In this illustration, visitors double but checkout grows more than eight times. An offer brings people who mean to buy. A message sent at noon can also bring them within minutes, so ask for the time, the channel and the offer. Plan for the forecast being wrong: a queue page, or switching off extras.

The same table helps when sales fall. Suppose 50 of every 100 full baskets paid last year, and 41 pay now. That's 18% fewer. If visitors and order value are the same, the loss sits between basket and payment.

The numbers show **where**, not **why**. Split that step by device, payment method, delivery choice and day. Check error logs, and watch some real customers try it.

**The mistake people make:** explaining the drop from the total, such as "the market is weak", before looking at which step changed.

## Boundaries, trade-offs and anti-patterns

An SLO earns its place where people argue about reliability. Where nobody would act on it, it's only one more number to look after.

### When to use it

- **Every user journey that people argue about.** Checkout, payouts, payment links, merchant sign-in. If Product and Operations disagree about whether it is reliable enough, it needs an SLO.
- **Internal services on the critical path**, with internal SLOs that fit their share of the parent's budget.
- **Platform services that other teams build on:** the OTel Collector, the AKS platform, the message bus. Manoj's Collector has an SLO ("99.9% of spans received are exported within 60 seconds"), because every other SLI depends on it.
- **Data pipelines**, with SLIs for freshness (how new the data is) and completeness. The patterns are in [Quality and governance](#de-quality-governance).
- **Before you sign any SLA.** No SLA without an SLO that has been measured for at least a quarter (three months).

### When NOT to use it

- **Do not set 99.99% or 99.999% because it sounds professional.** Every nine makes the budget ten times smaller and multiplies the cost. If users cannot feel the difference, the extra nine is wasted money.
- **Do not build an SLI from a dashboard that only looks good.** CPU, memory, pod restarts and "uptime from a ping" help with finding problems and planning size. Do not use them as SLIs. Users do not feel CPU.
- **Do not use averages as SLIs.** Use thresholds on histograms, with the threshold exactly on a bucket edge.
- **Do not calculate SLIs from traces sampled at 100% to make them "accurate".** Use unsampled metrics or business events for counting. Keep traces sampled for finding problems. A counter gives you that ratio for free. Keeping every span to calculate it is expensive.
- **Do not put labels with very many values (high cardinality) on SLI metrics.** `merchant_id` on the request histogram is how week 1's number of series exploded. Put per-merchant views in logs and traces, or in a separate sampled analysis.
- **Do not create one SLO per endpoint.** Forty services with ten SLOs each is 400 numbers that nobody reads. Use two or three per user journey.
- **Do not let the SLO become the goal.** If teams start leaving out failures to protect the number, the SLI has stopped measuring users. Check the exclusions after every incident.

### Hard boundaries and costs

- **Small numbers jump around.** An SLI over 400 requests a day moves 0.25% for each failure. Use window-based SLIs or longer windows for quiet services, and do not page (call a person) on them.
- **Measuring has a delay.** Log Analytics takes minutes to receive data. Prometheus reads at set intervals. So budget numbers are behind reality. This matters for gates: a release can start while the last incident's events are still arriving. For example, the gate says yes at 10:00, and the failures from 09:58 aren't in the table yet. Check again after the canary.
- **Rolling windows need 30 days of history.** You must keep SLI data for at least the window plus some extra. Managed Prometheus keeps data for 18 months, which is enough. In Log Analytics, you set how long each table is kept, and it is a cost talk with Seema in [Chapter 6](#sre-azure-monitor).
- **Moving an SLI's source table to a cheaper plan can stop its alerts.** Moving a Log Analytics table to the Auxiliary plan stops the alerts on it. Keep SLI source tables on the Analytics plan, or calculate SLIs from Prometheus.
- **SLAs are legal documents.** Ask lawyers to review the measurement rules, the exclusions and the credit maths. Keep them matched to what you can really measure.
- **Error budget policies need support from leaders.** Without Vikram's signature, the first freeze becomes an argument and the policy dies.

"So I only have to sign?" asks Vikram.

"And not take it back," says Pankaj, "when Divya comes with a really good feature."

"It *is* a really good feature," says Divya.

## Templates, formulas and queries

Copy what you need and put in your own numbers. The checkout column tells you if you've understood the formula.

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

Keep one file per SLO, in the service's repository, and review it like code. This is PulsePay's checkout availability SLO:

```markdown
# SLO: Checkout availability

| Field | Value |
|---|---|
| Service | Checkout (checkout-api, payments-svc and their hard dependencies) |
| User journey | A shopper submits payment on a PulsePay checkout page |
| Owner | Payments team; SRE contact: Kiran |
| Approved by | Divya (Product), Pankaj (Operations), Vikram (CTO) |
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

This is the server-side version, from `checkout-api` requests in `law-pulsepay-prod`. With sampling on, `sum(ItemCount)` estimates the real counts. Use the PromQL version for the official number, and use this one to look into details.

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

Run it for month 2 and you get the worked example with real data. You see an average near 120 ms, a p99 near 4,000 ms, and a latency SLI of 98.5%.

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

In month 2, this chart has two tall bars (the bad-deploy day and the Redis failover day) and 28 short ones. This picture ended the idea of a six-week freeze.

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

Payout state changes are written to a custom table, `PayoutLifecycle_CL`, through the Logs Ingestion API and a data collection rule. There is one row for each state change. This avoids trace sampling completely.

PulsePay chose the table and column names. The set-up for sending data in is shape only — check the current Logs Ingestion API docs.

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

`NeverFinal` is the number that would have caught month 1's payout: a row was created, and nothing came after it.

### PromQL: the official SLIs from managed Prometheus

The OpenTelemetry metric `http.server.request.duration` (in seconds) arrives in `amw-pulsepay` as `http_server_request_duration_seconds_*`. Label names depend on your exporter's settings (for example, whether resource attributes become labels). Shape only — check your series names first.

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

A 30-day `increase()` over raw series is slow and expensive at query time. Calculate short-window ratios in advance with **recording rules** (next section), and build the 30-day figure from them.

## Azure and code implementation

KQL and PromQL do the counting. The SLO definitions are code too, so a change to a target gets a review like any other change.

This is the SLI pipeline at PulsePay:

- Services send OpenTelemetry metrics (not sampled) and traces (sampled) to the Collector.
- Metrics go to **managed Prometheus** in `amw-pulsepay`.
- Traces and logs go to `appi-pulsepay` and `law-pulsepay-prod`.
- Payout lifecycle rows go to a custom Log Analytics table.
- **Azure Managed Grafana** (`amg-pulsepay`, Standard tier, Grafana 12) shows the SLO dashboards.

The SDK distributions are the same as in [Chapter 3](#sre-async-tracing). Use the Microsoft OpenTelemetry Distro for new apps (GA status unconfirmed; check the current docs). Use the Azure Monitor OpenTelemetry Distro for existing ones. The metric views are the same in both.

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

Keep `http.route` (a pattern such as `/v1/checkouts`), method and status code as dimensions (labels). Never add `merchant_id`. If a sales talk needs the delay for one merchant, query the sampled traces for that merchant.

### 2. Python: payout lifecycle metrics with a 15-minute boundary

`payout-worker` records the completion time of each payout, and `payments-svc` counts creations. This is the worker's side:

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

The histogram only sees payouts that finish. Two things cover the lost-payout case:

- the lifecycle table (KQL 5);
- an **overdue gauge** (a current-value metric): a small job asks the payouts table every minute for payouts older than 15 minutes that are not final. It exports the count as `pulsepay.payouts.overdue`.

A value above zero for more than five minutes opens a ticket. A fast-growing value is caught by the burn-rate page in Chapter 5.

### 3. Managed Prometheus recording rules, in Bicep

Recording rules calculate 5-minute ratios in advance, so dashboards, alerts and the 30-day SLI are cheap. Shape only — check the current API version and properties of `Microsoft.AlertsManagement/prometheusRuleGroups`.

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

The 30-day availability is then `1 - avg_over_time(pp:checkout_error_ratio:rate5m[30d])`. This is an average of ratios, so it gives quiet and busy times the same weight. For an exact request-based figure, divide `sum_over_time` of the bad rate by `sum_over_time` of the valid rate. The burn-rate alert rules built on these recordings are in [Chapter 5](#sre-burn-rate).

### 4. The SLO as code: OpenSLO

The Markdown document explains the SLO to people. A spec that a machine can read lets tools build rules, dashboards and gates from one source. PulsePay uses the **OpenSLO** format, with a small generator script written in-house. Shape only — check the current OpenSLO specification.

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

A Python check runs in CI on every change to the `slo/` folder. It rejects SLOs that have:

- no owner;
- a target above 99.95% with no recorded approval;
- a threshold that is not a bucket edge.

It also prints the budget, so reviewers see what they are agreeing to:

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

The gate runs before any production release of a service on the checkout path. It queries `law-pulsepay-prod` with the pipeline's federated identity (no stored password). It turns the remaining budget into a policy state, and fails the job when that state does not allow the release.

It is JavaScript because PulsePay's pipeline tools use Node.js. The logic is ten lines in any language.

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

This is the Azure Pipelines stage that calls it. The `ppBudgetState` variable then decides how long the canary runs and who must approve:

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

For a quick check from a terminal, you can run the same query with the Azure CLI:

```bash
az monitor log-analytics query \
  --workspace "$LAW_PULSEPAY_PROD_ID" \
  --analytics-query "AppRequests | where TimeGenerated > ago(30d) | where AppRoleName == 'checkout-api' and Name == 'POST /v1/checkouts' | where ResultCode !in ('400','401','403','404','409','422') | summarize Valid = sum(ItemCount), Bad = sumif(ItemCount, toint(ResultCode) >= 500 or ResultCode == '429') | extend RemainingPct = 100.0 - 100.0 * Bad / (0.001 * Valid)" \
  --output table
```

### 6. Dashboards in Azure Managed Grafana

Each user journey has one SLO dashboard in `amg-pulsepay`, built from the recording rules, with four panels in this order:

1. **SLI and target**, over a rolling 30 days, as one big number with a target line.
2. **Budget remaining**, as a gauge coloured by the policy state.
3. **Burn rate**, 1-hour and 6-hour, against the 14.4 and 6 lines from Chapter 5.
4. **Daily budget spend**, as bars (KQL 3's chart, from Prometheus or from Log Analytics through Grafana's Azure Monitor data source).

Vikram reads a version for leaders. It has only panels 1 and 2 for checkout and payouts, plus the policy state in words. Panels that only look good (CPU, pod count, request totals) go on the team's dashboard for finding problems, not on the SLO one.

[Chapter 7](#sre-kql) covers dashboards as code and the leadership dashboard built in month 5.

### Production checklist

- [ ] Every user journey that Product and Operations argue about has an SLO document with an owner and three signatures.
- [ ] Each SLI is written as good ÷ valid, with exclusions listed, limited and reviewed after incidents.
- [ ] Customer-facing SLIs are measured at the edge. Service SLIs are internal and get a share of the parent budget.
- [ ] Latency SLIs are thresholds, and every threshold is exactly a histogram bucket edge.
- [ ] SLIs come from unsampled metrics or business events, not sampled traces. KQL detail queries use `sum(ItemCount)` and `percentilesw`.
- [ ] No high-cardinality labels (`merchant_id`, `payout_id`) on SLI metrics.
- [ ] Rolling 30-day windows. SLI data is kept for at least the window plus extra, on a plan that allows alerts.
- [ ] Payout-type SLIs count from creation and treat silence as failure, with an overdue gauge.
- [ ] Composite maths done for the hard dependencies of each journey. Fallbacks for soft ones are tested under load.
- [ ] SLAs are clearly looser than the SLO (here 99.5% against 99.9%), with a written measurement rule and legal review.
- [ ] Product, Operations and the CTO sign the error budget policy, with exceptions written in advance.
- [ ] The release pipeline calculates the budget state and enforces it. Canaries judge themselves on the same SLI.
- [ ] SLO specs are stored in the repository, checked in CI, and reviewed every quarter.

## War stories

In the first two stories, somebody looks at a good number and relaxes. In the third, nobody looks at the number any more.

> [!TIP]
> Write down every event you exclude from an SLI, and review the list.

> **War story:** *The SLO that was always green.* PulsePay's first draft SLI for checkout came from `checkout-api`'s own request telemetry. In month 3, a wrong Front Door rule sent 6% of EU checkout traffic to an old, retired server for 25 minutes. Shoppers saw errors. `checkout-api` saw nothing, because the requests never reached it, and its SLI stayed at 99.99%. The only alarm was Kavya's support queue. **Lesson:** an SLI measured inside the service cannot see failures in front of it. Measure customer-facing SLOs at the edge. Keep a browser view to catch what even the edge cannot.

> **War story:** *The average that hid a problem in a migration.* A company moved its search service to a new cluster. It compared average latency before and after: 95 ms against 92 ms, a success. A month later, they found a problem. The 1% of queries with complex filters, used mostly by the largest customers, had gone from 600 ms to 7 seconds. The average did not move, because the new cluster answered the other 99% much faster. The biggest customer noticed first. **Lesson:** compare **distributions** (the whole spread), not averages: p50, p90, p99 and the share under your threshold, before and after every migration, if possible for each customer tier.

> **War story:** *The freeze that nobody enforced.* Before PulsePay signed its policy, it had tried error budgets for one quarter. The budget ran out in week 2. One release was "too important to hold", then the next one was too. By week 6 nobody looked at the budget. The second time, the difference was in the mechanics. The gate is in the pipeline, the exceptions are written in advance, and the silver bullets are counted. **Lesson:** an error budget policy is only as strong as the step that enforces it automatically and the leader who signed it.

## Interview corner

Practise explaining these terms in plain words. Then compare your answer with the model one.

**Q1. What's the difference between an SLI, an SLO and an SLA?**

An SLI is a measure of user experience. It is best written as good events over valid events, for example the share of valid checkout requests that succeed.

An SLO is a target for that SLI over a window: 99.9% over a rolling 30 days. The error budget is 1 minus the SLO. Here it is 0.1% of requests, or 43.2 minutes of full outage.

An SLA is a contract with customers. Breaking it has a cost, usually service credits. It should be looser than the SLO, so you miss your internal target and fix things long before you owe money.

I would also mention the error budget policy. Without agreed results, an SLO is just a dashboard.

**Q2. Your average latency is 120 ms. Why might users still be unhappy?**

Because latency has a long tail, and the average hides the tail.

In a sample I have worked through:

- 88.5% of requests take 50 ms, 10% take 150 ms and 1.5% take about 4 seconds;
- the mean is exactly 120 ms, the median 50 ms and the p99 about 4 seconds;
- that 1.5% uses half of all the waiting time;
- at 30 million checkouts a month, it is 450,000 shoppers.

Pages that make several calls make it worse. With five calls, each slow 1% of the time, about 5% of page loads are slow. So I would define latency as a threshold SLI ("99% of successful requests under 800 ms").

I would measure it from histograms with 800 ms exactly on a bucket edge. I would never average percentiles across copies of the service.

**Q3. Sales has promised a customer 99.99%. What do you do?**

First, find out what the contract really measures, because an SLA with no definition is the biggest risk.

Then compare it with reality. 99.99% is 4 minutes 19 seconds a month. I would check our measured SLI, our internal SLO and the availability of our hard dependencies. Composite availability multiplies, so you cannot promise more nines than the platform below gives without extra copies.

If we cannot support it, the honest way is:

- pay what is owed;
- agree a new SLA that is clearly looser than the internal SLO, with a defined measurement and credit table;
- make a rule that sales cannot sign tighter terms without SRE approval.

Building active-active multi-region to keep a promise that nobody priced is the wrong default.

**Q4. Request-based or window-based SLIs: how do you choose?**

**Request-based** counts every request the same, so the budget shows how many people were hurt. A 10-minute outage at the lunch peak can use 200% of a monthly budget. The same outage at 3 AM uses under 7%.

**Window-based** marks each minute as good or bad, so it shows how long you were broken. Both outages cost the same 23%.

I use request-based for busy user journeys, where business impact matters. I use window-based for quiet services, where a few requests would make a ratio jumpy, and for contracts, which usually talk in minutes.

**Q5. How does an error budget policy end the "ship faster" versus "freeze everything" argument?**

It turns an argument into a rule agreed in advance.

- While budget remains, teams release, through canaries with automatic rollback. So Product gets speed.
- As the budget gets low, the policy adds steps (second reviewers, sign-offs).
- When it is empty, feature releases stop until reliability work gets the budget back. So Operations gets a guaranteed brake.

Exceptions (security fixes, legal deadlines, a few signed overrides) are written before anyone needs them. The key is enforcement: the release pipeline calculates the budget state and fails the job. The CTO signs the policy, so the first freeze does not become the old argument again.

## Check your understanding

1. Why does PulsePay's latency SLI include only *successful* requests?

<details><summary>Answer</summary>

Because failed requests are often fast. If they were counted, an outage that returns instant `500`s would improve latency. Failures belong to the availability SLI.

</details>

2. Checkout's histogram uses the OpenTelemetry default buckets, and the SLO threshold is 800 ms. What is wrong with the latency SLI?

<details><summary>Answer</summary>

800 ms is not a bucket edge. So "under 800 ms" is guessed from the 750 ms to 1 s bucket, and it can be wrong by more than the whole budget. Add 0.8 s as an edge with a view.

</details>

3. A ten-minute total outage happens at 12:30, at about 6,000 checkouts a minute. How much of checkout's request-based budget does it use? And how much of a window-based one?

<details><summary>Answer</summary>

60,000 failures against 30,000 allowed is 200% in request-based. Ten bad minutes out of 43.2 allowed is about 23% in window-based.

</details>

4. Sales wants to offer a 99.9% SLA, the same as the internal SLO. What do you say?

<details><summary>Answer</summary>

No. The SLA must be looser, so you miss your own target and fix things before you owe credits. PulsePay's rule: clearly looser (99.5% outside, 99.9% inside), unless the SRE lead approves, with a written measurement rule.

</details>

5. On day 12, checkout has 30% of its budget left and burns at 3. When does it run out, and what state is it in now?

<details><summary>Answer</summary>

0.3 × 30 days ÷ 3 = 3 days. At 30% it is in Caution: releases continue, with a second reviewer for payment logic. In about 3 days it goes through Restricted to Frozen, unless something changes.

</details>

6. Why does the payouts SLI count from creation rather than completion?

<details><summary>Answer</summary>

A lost payout never completes, so there is no completion event to count. Counting from creation makes silence a failure after 15 minutes.

</details>

## Key takeaways

1. **SLIs are good events over valid events.** Measure them where users feel them, usually the edge. Write down and review every exclusion.
2. **Averages mislead.** A 120 ms mean and a 4 s p99 can come from the same data. Use threshold SLIs on histograms, with the threshold exactly on a bucket edge.
3. **Request-based budgets count people. Window-based budgets count minutes.** Choose for each service on purpose.
4. **Every nine makes the budget ten times smaller and multiplies the cost.** 99.9% is 43.2 minutes a month. 99.99% is 4 minutes 19 seconds, with no time for a person to respond.
5. **The SLA must be looser than the SLO.** Never sell more nines than you measure, or than your hard dependencies allow.
6. **Composite availability multiplies.** Share the budget across the hard path. Turn hard dependencies into soft ones, with fallbacks that you have really tested.
7. **The error budget policy is the most important part.** Product, Operations and the CTO sign it, the pipeline enforces it, and exceptions are agreed in advance.
8. **Count from the denominator.** For payouts, a missing completion is a failure after 15 minutes, not a mystery after 3 days.

## Next steps

- [Chapter 5 · Multi-window, multi-burn-rate alerting](#sre-burn-rate)
- [Chapter 6 · Azure Monitor architecture and cost](#sre-azure-monitor)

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
- Microsoft Learn: [Application Insights availability tests](https://learn.microsoft.com/azure/azure-monitor/app/availability)
