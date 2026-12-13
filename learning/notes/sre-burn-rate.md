---
title: Chapter 5 · Multi-window, multi-burn-rate alerting
track: Observability and SRE
date: 2026-12-02
summary: How PulsePay went from 400 ignored alerts a night and a 2% error leak nobody noticed for three days to a handful of actionable pages a week, by alerting on symptoms rather than causes, measuring how fast the error budget burns, pairing a long window with a short one, handling low-traffic services, enforcing owners and runbooks on every page, and implementing it all with Azure Monitor log search alerts, managed Prometheus rules, Grafana alerting and Bicep.
---

## In short

An alert has one job: to get the right human to do the right thing at the right time. Most alerting systems fail at all three, four hundred times a night. Then, on the one night it matters, the real page is number 287 in a muted channel.

The fix in this chapter is a change of question. Instead of asking "is something unusual happening inside the system?", you ask **"are users being hurt fast enough that we'll break our promise to them?"** That promise is the SLO from [Chapter 4](#sre-slos), and the speed of the hurt is the **burn rate**.

- **Alert on symptoms, not causes.** Users feel failed checkouts, not CPU at 85%. Symptoms page; causes go on dashboards.
- **Burn rate** is how fast you're spending the error budget compared with the steady pace that would use exactly all of it by the end of the SLO window. Burn rate 1 spends the budget in exactly 30 days. Burn rate **14.4** spends **2% of a 30-day budget in 1 hour**, and the whole budget in about 50 hours.
- **Multi-window.** Each alert checks a **long window** (is this significant?) and a **short window** (is it still happening?), so blips don't page and alerts resolve soon after the fix.
- **Multi-burn-rate.** Fast burns page now, slower burns page with less urgency, and slow leaks open a ticket. Google's SRE workbook gives a standard table for a 99.9% SLO: 14.4 over 1 hour and 5 minutes, 6 over 6 hours and 30 minutes, and 1 over 3 days and 6 hours.
- **Low-traffic services** need special care, because one failed request out of twenty looks like a disaster in percentage terms.
- **Hygiene is the other half.** Every page is actionable, has a runbook and has an owner, enforced by a weekly alert review.

You'll build the alerts four ways at PulsePay: **Azure Monitor log search alerts** in KQL, **Prometheus recording and alert rules** on Azure Monitor managed service for Prometheus, **Grafana alerting** in Azure Managed Grafana, and **Bicep** to keep the rules in source control.

> 🔗 **Deep dive:** the basics of RED, USE and "page on symptoms" are in the Services track's [Step 8: metrics and alerts that wake the right person](#services-observability/h-step-8-metrics-and-alerts-that-wake-the-right-person), and the messaging view of paging is in [Page or ticket?](#messaging-operations/h-page-or-ticket). This chapter goes deeper: the maths, the window design, the implementations and the operating ritual.

## The 3:00 AM outage

### Month 3, Tuesday 01:40: the mute button

**Anjali Wagh** has been on call since Monday morning. By 01:40 on Tuesday the `#alerts-prod` Slack channel has posted 151 messages since midnight. She has read the first forty. They say what they always say: CPU above 80% on a `checkout-api` pod, memory above 75% on a node, a `payout-worker` replica restarted, the `payouts` queue has more than 500 messages, a disk is 81% full. Each one is real in the narrow sense: the number really did cross the line. None of them needs a human.

The screen is a wall of identical red circles and identical wording. She scrolls with her thumb, the way you'd scroll past adverts. "If anything's really on fire," she tells herself, "someone will phone."

Anjali's phone is set to buzz on every message in the channel, because that's what the on-call guide says. At 01:40 she does what every engineer in her position eventually does. She mutes the channel "for an hour", puts the phone face down, and tells herself she'll check it at 02:40.

She falls asleep.

### 03:12: alert number 287

At 03:12 an alert fires that matters. `payments-svc` starts failing to open connections to its Azure SQL database after a planned maintenance event leaves the connection pool full of dead connections. Card authorisations start failing for about one in five checkouts. The alert that fires is called `payments-svc-sql-errors`. It has the same severity, the same channel, the same emoji and the same formatting as the 286 CPU and memory alerts before it.

It is message 287 of the night. Nobody sees it.

At 03:50 a large merchant's operations team phones PulsePay's support line. At 03:58 the support agent pages the on-call phone directly, which is the only route that bypasses Slack. Anjali wakes, joins, finds the SQL errors in two minutes, and restarts the `payments-svc` pods to flush the pool. Checkouts recover at 04:09. Fifty-seven minutes of degraded payments, of which forty-six were spent waiting for a human to notice.

### Thursday 10:30: the merchant email

On Thursday morning **Ashwini Kher**, who runs customer communications and the status page, forwards an email to the SRE channel. A mid-sized fashion merchant writes, politely, that "about one in fifty" of their checkouts has been failing with a generic error "since sometime on Monday". Their shoppers mostly retry and succeed, so revenue has only dipped a little, but their support inbox is filling up.

**Sayali Jog**, the new SRE lead, runs a query against `AppRequests` for `checkout-api`. The merchant is right, and it isn't just them. Since 09:20 on Monday, about **2% of all checkout requests** have failed with a 502. A library upgrade in `fraud-svc` changed a default HTTP client timeout, and calls that took longer than the new timeout were being cut off and surfaced to the shopper as a gateway error.

The leak had run for **three days**. The existing alert for checkout errors said "error rate above 5% for 10 minutes". A 2% leak never crosses 5%. So the alert stayed green, the dashboard stayed mostly green, and 400 other alerts a night kept everyone's attention somewhere else.

```mermaid
timeline
  title Month 3, the two failures that started the alerting rebuild
  section Monday
    09.20 : fraud-svc library upgrade ships
          : checkout-api errors rise to about 2 percent
    09.21 : Static alert error rate over 5 percent stays green
  section Tuesday
    01.40 : Anjali mutes the alerts channel after 151 messages
    03.12 : payments-svc SQL errors alert fires as message 287
    03.58 : Support pages the on-call phone directly
    04.09 : Pods restarted and checkouts recover
  section Thursday
    10.30 : Ashwini forwards a merchant email about 1 in 50 failures
    11.05 : Sayali confirms a 2 percent leak since Monday
    11.40 : fraud-svc timeout reverted and errors return to baseline
```

*Two failures, one cause: the alerting system was measuring the wrong things and shouting about all of them equally.*

### How much budget was gone

You ask Sayali one question before the review: how much of the checkout error budget did those three days cost?

The checkout SLO, agreed in month 2, is **99.9% availability over 30 days**. That gives an error budget of 0.1% of requests, which is the same as **43.2 minutes of total outage** spread across the month. A 2% error rate is twenty times the 0.1% the budget allows, so the leak was burning budget at **twenty times** the sustainable pace. Over 74 hours (Monday 09:20 to Thursday 11:40) that's 20 × 74 / 720, or roughly **two months' worth of error budget in three days**, before even counting Tuesday's payments incident.

Nobody had to guess whether this mattered. The SLO said it did. The alerts just weren't asking the SLO.

### The alert audit

Before the review, **Ninad Sapre**, the platform engineer who owns AKS, the OpenTelemetry Collector and Grafana, exports one week of alert history from Azure Monitor and the old Prometheus Alertmanager. He groups the alerts by rule. The average night (22:00 to 07:00) looks like this:

```mermaid
pie title The 400 alerts of an average night in month 3
  "CPU over 80 percent per pod" : 118
  "Pod restarted" : 64
  "Memory over 75 percent per node or pod" : 52
  "Same alert repeated per replica" : 55
  "Queue length over a fixed number" : 41
  "Health probe flapping" : 27
  "Disk over 80 percent" : 19
  "Certificate and informational notices" : 14
  "Symptom alerts on user-facing errors" : 10
```

*Only 10 of 400 alerts a night described something a user could feel. Every one of those 10 was a static threshold.*

Ninad's notes on the audit:

- **Nothing had an owner.** Rules were created during debugging and never deleted. The oldest referred to a service retired in year one.
- **Nothing had a runbook.** Two rules linked to a wiki page that no longer existed.
- **Everything had the same severity.** "Sev 3" went to the same channel as "Sev 1", because the action group for both was the same Slack webhook.
- **Most alerts were causes.** CPU, memory, restarts and queue depth are useful when you're diagnosing a problem. On their own, they don't tell you whether anyone is hurt. Autoscaling ([covered in the Kubernetes track](#k8s-autoscaling)) was already handling most CPU peaks; the alerts fired anyway.
- **Per-replica duplication.** A rule scoped "per pod" on a 12-replica deployment produced 12 alerts for one condition.

### What the review found

Sayali runs the review blameless, and she opens it by saying what everyone needs to hear: "Anjali did what any of us would have done after 151 useless messages. Muting the channel was the system's failure, not hers." Anjali, who had been dreading the meeting, relaxes for the first time that week.

The review lands on three findings:

1. **The alerts measured the wrong things.** Causes paged; the few symptom alerts used thresholds unrelated to any promise made to merchants.
2. **The alerts had no notion of "how bad, how fast".** A 2% leak for three days and a one-minute total outage need very different responses. A fixed threshold can't tell them apart.
3. **There was no ownership loop.** Nobody reviewed alerts, so noise only ever grew.

**Vidya Panse**, Head of Product, asks: "Will fixing this slow releases down?" The reverse: good SLO alerts tell you quickly when a release hurts users, which is the safety net that lets you release more often. **Chandrakant Mahale**, Head of Operations, asks: "Will we miss things if you delete 390 alerts?" You already miss things: a three-day leak and a 46-minute page. The new system will page less and miss less.

**Sharad Gharpure**, the CTO, gives you six weeks and one target: "Every page means a human must act now. Prove it."

### The design goal for month 3

You write the goal on the whiteboard in one sentence, and it becomes the test for every rule:

> **Page a human only when the checkout or payouts error budget is being spent fast enough that waiting until morning would break the SLO. Ticket the slow leaks. Put everything else on a dashboard.**

The rest of this chapter is how that sentence turns into maths, rules and a ritual.

```mermaid
flowchart LR
  Sig["400 rules a night<br/>causes and symptoms mixed"] --> Q1{"Does a user<br/>feel it directly?"}
  Q1 -->|"no"| Dash["Dashboard or<br/>diagnostic panel"]
  Q1 -->|"yes"| Q2{"Is it measured<br/>against an SLO?"}
  Q2 -->|"no"| Slo["Define the SLI and SLO<br/>first, Chapter 4"]
  Q2 -->|"yes"| Q3{"How fast is the<br/>budget burning?"}
  Q3 -->|"fast"| Page["Page the owner<br/>with a runbook link"]
  Q3 -->|"slow"| Ticket["Ticket for the<br/>owning team"]
  Q3 -->|"normal"| Quiet["No alert"]
  Slo --> Q3
```

*The triage every old rule went through in week 1 of the rebuild. Most ended up on a dashboard, a few became tickets, and the pages were rebuilt from scratch.*

## How it works under the hood

### Symptoms vs causes

Think of a smoke alarm. It doesn't know about wiring, toasters or candles. It knows one thing that matters to the people in the house: there is smoke. It is a **symptom** detector. You don't install a separate alarm for every socket that might overheat, because most overheating sockets never cause a fire, and a house with forty alarms that go off whenever the kettle boils is a house where people take the batteries out.

PulsePay's old alerts were forty socket alarms, each watching a possible cause: CPU, memory, restarts, queue depth, disk. Most causes never hurt users, because the system absorbs them. When one does, it shows up as a **symptom** where users meet the system: failed requests, slow requests, payouts that don't complete.

So the rule is:

- **Symptoms page.** Measured where the user is (the API gateway, the `checkout-api` server span, the payout completion event), expressed as an SLI against an SLO.
- **Causes explain.** They live on dashboards and in diagnostic queries you reach for after the symptom page fires. Some causes with a long lead time (a certificate expiring in 14 days, a disk filling in 5 days) become **tickets**, because they need action this week, not tonight.

```mermaid
flowchart TB
  subgraph sym["Symptoms: what users feel"]
    S1["Checkout requests failing"]
    S2["Checkout requests slower than 800 ms"]
    S3["Payouts not completed in 15 minutes"]
  end
  subgraph cau["Causes: why it might happen"]
    C1["CPU saturation"]
    C2["SQL connection pool exhausted"]
    C3["fraud-svc timeout"]
    C4["payouts queue backlog"]
  end
  C1 -.-> S2
  C2 --> S1
  C3 --> S1
  C4 --> S3
  S1 --> Pg["Page: burn-rate alert"]
  S2 --> Pg
  S3 --> Pg
  C1 --> Db["Dashboard and runbook<br/>diagnostic panels"]
  C4 --> Db
```

*Many causes, few symptoms. Page on the narrow top of the funnel; use the wide bottom to diagnose.*

There is a second benefit. Nobody had written an alert for "fraud-svc HTTP client default timeout changed in a library upgrade", and nobody ever would. A symptom alert on checkout errors catches that cause and every other, because they all end in a failed checkout.

> **Aha!** A cause-based alert can only catch the failures you imagined when you wrote it. A symptom-based alert catches the ones you didn't. The 2% leak was a failure nobody imagined.

**In plain English:** page people about what customers experience (failed or slow checkouts, late payouts). Use the internal readings (CPU, memory, queue depth) to work out why, after the page.

Where the analogy breaks: a smoke alarm only knows "smoke" or "no smoke". A good symptom alert also knows **how much** and **how fast**, which is the rest of this chapter.

**A worked example: what happened to the 400.** The week-1 triage of an average night's alerts:

| Old alert (per night) | Symptom or cause? | New home |
|---|---|---|
| CPU over 80% per pod (118) | Cause | Dashboard; autoscaling already handles it |
| Pod restarted (64) and probe flapping (27) | Cause | Dashboard; a ticket if one pod restarts all night |
| Same alert per replica (55) | Duplication | Aggregated by service, then re-triaged |
| Queue length over a fixed number (41) | Cause | Replaced by the payouts completion SLO |
| Disk over 80% (19) and certificates (14) | Long-lead causes | Tickets with a days-until-full or days-until-expiry rule |
| User-facing error thresholds (10) | Symptom | Rebuilt as burn-rate pages |

> **Boundary check:** "symptoms only" applies to pages, not to everything you collect. Some causes deserve a page because the symptom would arrive too late to act: a certificate that expires in two hours, or the alerting pipeline itself going silent. Keep that list short and justify every entry in the weekly review.

**Edge cases and exceptions:**

- **Symptoms you can't see.** A payout the bank never acknowledges looks "completed" to PulsePay's own SLI. A few cause alerts that watch outcomes outside your system (like the bank-acknowledgement alert in [Chapter 6](#sre-azure-monitor)) earn their place.
- **Symptoms that move.** If a client retries and succeeds, the user may not notice a failed first attempt. Decide in the SLI definition whether you measure attempts or outcomes, and write it down.

### The error budget, in minutes and in requests

[Chapter 4](#sre-slos) built the SLOs, so here is a short recap. PulsePay's checkout SLO is **99.9% of checkout requests succeed over a rolling 30 days**. The **error budget** is what's left over: 0.1% of requests may fail.

You can express that budget two ways, and both are useful:

| View | Calculation | Checkout at 99.9% |
|---|---|---|
| Time | 30 days × 24 h × 60 min × 0.001 | **43.2 minutes** of total outage |
| Events | requests in 30 days × 0.001 | 1 in every 1,000 requests; at an illustrative 30 million checkouts a month, **30,000 failed requests** |

The time view is for executives. Burn-rate alerting works on the event view, because a partial failure spends budget without any "minutes of outage".

**In plain English:** the error budget is the number of failures the SLO lets you have this month. Spend it on releases and experiments, or lose it to incidents, but don't spend more than you have.

**The everyday analogy:** a monthly mobile data allowance. You can stream on the train or download a game; the allowance doesn't care how you use it, only whether you run out before the month ends. Where the analogy breaks: a data allowance resets on a fixed date, whereas a rolling 30-day budget recovers gradually as old failures age out of the window.

**A worked example: Tuesday's SQL incident, two ways** (illustrative traffic). One in five checkouts failed for 57 minutes.

- **Time view:** 57 minutes × 20% failing = 11.4 "full-outage minutes", or 11.4 ÷ 43.2 = **26% of the budget**.
- **Event view:** at 03:00 checkout traffic is far below the monthly average. If night traffic runs at a third of the average, the failed requests are about **9% of the budget**.

Same incident, very different numbers. The event view is the one that matches what merchants felt, and it's the one the alerts use.

> **Boundary check:** an error budget is only meaningful if the SLO is. If the target was picked to look good rather than to match what merchants notice, the budget will either never run out (and the alerts never fire) or always be empty (and the alerts never stop). Chapter 4 is where that's settled.

**Edge cases and exceptions:**

- **Quiet months.** In a month with half the usual traffic, the same 0.1% is half as many requests. A fixed number of failures (one bad batch) spends a bigger share of the budget.
- **Failures you excluded.** Requests rejected for a good reason (a declined card, a validation error) aren't budget spend. If they're counted as failures, every busy sales day looks like an incident.

### Burn rate: the speedometer for your budget

A car has a fuel gauge and, on many dashboards, an instant fuel consumption display. The gauge tells you how much fuel is left. The consumption display tells you how fast it's going. You don't panic when the tank is half empty on a long trip. You do panic if the consumption display says you'll run dry 50 miles before the next station.

The error budget is the fuel tank. **Burn rate** is the consumption display.

> **Burn rate** = observed error rate ÷ error rate the SLO allows
>
> = observed error rate ÷ (1 − SLO)

For checkout, the SLO allows 0.1% errors:

| Observed error rate | Burn rate | Budget lasts | Plain English |
|---|---|---|---|
| 0.05% | 0.5 | 60 days | Healthy; you'll finish the month with half the budget |
| 0.1% | **1** | **30 days** | Exactly on pace to use all the budget by the end of the window |
| 0.6% | 6 | 5 days | Serious; budget gone by Saturday |
| 1.44% | **14.4** | **50 hours** | Very serious; budget gone in about two days |
| 2% | 20 | 36 hours | The month-3 leak |
| 10% | 100 | 7.2 hours | A bad deployment |
| 100% | 1,000 | 43.2 minutes | Total outage |

"Budget lasts" is simply the SLO window divided by the burn rate: 30 days ÷ 14.4 = 2.08 days, or 50 hours.

**In plain English:** burn rate tells you how much faster than "normal" you're failing. 1 means on pace to use the budget exactly by the end of the window; 10 means ten times faster.

Where the analogy breaks: a car's consumption display reacts instantly. A burn rate is always measured over a window, so it lags behind the truth by however long that window is. That lag is the whole reason the next sections pair windows.

**A worked example: Tuesday at 03:12.** 20% of checkouts failing against an allowed 0.1% is a burn rate of **200**. At that pace the whole 30-day budget would last 720 hours ÷ 200 = **3.6 hours**. Even allowing for night traffic, that's not something to find at the morning stand-up.

> **Boundary check:** a burn rate says nothing about **how many** users are hurt, only how fast the budget is going relative to the SLO. A burn rate of 20 on a service with 50 requests an hour is one failure; on checkout at noon it's thousands. Read it alongside the request count.

**Edge cases and exceptions:**

- **Burn rate above the maximum.** At 100% errors the burn rate is 1 ÷ (1 − SLO): 1,000 for 99.9%. It can't go higher, so charts that cap at 1,000 aren't broken.
- **Zero traffic.** With no requests, the error rate is undefined, not zero. Queries must handle division by zero, and a separate "no traffic" rule must catch the silence.

### The maths, worked through: why 14.4 means 2% in an hour

Here is the core identity. Over any window of length *w*, the fraction of the **whole 30-day budget** you spend is:

> **budget consumed** = burn rate × (*w* ÷ SLO period)

Plug in burn rate 14.4 and a 1-hour window against a 30-day (720-hour) period:

> 14.4 × (1 ÷ 720) = 0.02 = **2% of the monthly budget in one hour**

Turn it round and you get the threshold for any budget fraction you choose:

> **burn-rate threshold** = budget fraction × (SLO period ÷ window)

| You want to page when… | Calculation | Threshold |
|---|---|---|
| 2% of budget is gone in 1 hour | 0.02 × 720 ÷ 1 | **14.4** |
| 5% of budget is gone in 6 hours | 0.05 × 720 ÷ 6 | **6** |
| 10% of budget is gone in 3 days | 0.10 × 720 ÷ 72 | **1** |

And to turn a burn-rate threshold into the error rate your query actually compares against, multiply by the allowed error rate:

> **error-rate threshold** = burn-rate threshold × (1 − SLO)

For checkout at 99.9%: 14.4 × 0.001 = **1.44%** errors over the last hour. For payouts at 99.5%: 14.4 × 0.005 = **7.2%** failures over the last hour. Same burn rate, same 2% of budget, different raw thresholds, because the payouts SLO allows more failures.

Why 2% in an hour? Because at that pace the budget is gone in about two days, so waiting for Monday could break the SLO. It's a judgement; you could pick 1% or 3%. What matters is that the number comes from the budget, not from a feeling about "too many errors".

> **Interview tip:** if you're asked "where does 14.4 come from?", don't recite it. Derive it in one line: 2% of a 30-day budget in one hour is 0.02 × 720 hours ÷ 1 hour = 14.4. Interviewers want to see that you know the number is a choice derived from a budget fraction, not a magic constant.

**In plain English:** pick how much of the month's budget you're willing to lose before someone is woken, and over what window. The threshold falls out of one multiplication.

> **Boundary check:** the 14.4, 6 and 1 values assume a 30-day window. Change the period and the thresholds change: with a 28-day window, 2% in an hour is 0.02 × 672 = **13.44**. Copying Google's numbers onto a different period quietly changes what your alerts mean.

**Edge cases and exceptions:**

- **Very tight SLOs.** At 99.99%, the fast page fires at 14.4 × 0.0001 = 0.144% errors. Ordinary noise (a few client disconnects) can reach that on a quiet hour; the SLI must exclude anything that isn't a real failure.
- **Loose SLOs.** At 95%, 14.4 × 5% = 72% errors. The fast page would fire only when nearly everything is failing; for a loose SLO, a lower burn rate on the fast page is reasonable.

> **Mini-challenge:** `merchant-api`'s grouped SLO is 99.5% over 28 days. The team wants to page when 3% of the budget is gone in 1 hour. What burn-rate threshold and error-rate threshold go in the rule?
>
> <details><summary>Answer</summary>
>
> Burn-rate threshold = 0.03 × 672 ÷ 1 = **20.16**. Error-rate threshold = 20.16 × 0.005 = **10.08%** of requests failing over the hour. At that pace the budget lasts 672 ÷ 20.16, about 33 hours.
>
> </details>

### Four naive alerts, and why each one fails

The SRE workbook walks through several designs before arriving at multi-window, multi-burn-rate. Every team reinvents at least one of the broken ones. Judge each against four properties:

- **Precision:** when it fires, is it a real, significant problem?
- **Recall:** does it fire for every significant problem?
- **Detection time:** how long from the start of the problem to the page?
- **Reset time:** how long does it keep firing after the problem is fixed?

| Design | Example | Precision | Recall | Detection | Reset | Verdict |
|---|---|---|---|---|---|---|
| Static error threshold | Error rate over 5% for 10 min | Fair | **Poor**: missed the 2% leak entirely | Fast for big failures | Fast | PulsePay's old rule |
| Error rate over the SLO rate, short window | Error rate over 0.1% for 10 min | **Poor**: a 10-minute blip spends only 0.02% of the budget but still pages | Good | Fast | Fast | Floods on-call |
| Burn rate, long window only | Burn rate over 14.4 over 1 h | Good | Good for fast burns | Fair | **Poor**: keeps firing for up to an hour after the fix | Confusing "is it still broken?" |
| Budget exhausted | Alert when the 30-day budget hits zero | Good | Good | **Terrible**: you find out after the promise is broken | Days | A report, not an alert |
| **Multi-window, multi-burn-rate** | 14.4 over 1 h **and** 5 m; 6 over 6 h **and** 30 m; 1 over 3 d **and** 6 h | Good | Good | Good | **Fast** | The target |

The final design keeps the long window's precision and adds more than one burn rate (to catch slow leaks without paging) and a short window per rule (to fix the reset problem).

**In plain English:** every simple alert design gets at least one of four things wrong: it misses real problems, it fires for trivial ones, it's slow to notice, or it keeps ringing after the fix.

**The everyday analogy:** four burglar alarms. One only rings if the door is kicked in (misses the open window). One rings every time the cat walks past. One rings an hour after the burglar leaves. One sends you a letter at the end of the month listing what was stolen. You want the alarm that rings soon for a real break-in and stops when the house is safe.

> **Boundary check:** multi-window, multi-burn-rate is the best general design, not a perfect one. It still misses a problem that never spends 2%, 5% or 10% of the budget (by design), and it still pages on a short, sharp outage that ended five minutes ago (see the Watch out! below). Those are trade-offs you choose, not bugs.

> **Mini-challenge:** someone proposes keeping the old "error rate over 5% for 10 minutes" rule alongside the new burn-rate rules, "just in case". Is there a case where it fires and the fast-burn page doesn't?
>
> <details><summary>Answer</summary>
>
> Yes, for a short burst between 5% and about 8%. Take 6% errors for 11 minutes: the old rule fires, but the 1-hour window averages 6% × 11 ÷ 60 = 1.1%, below 1.44%, so the fast page stays quiet. That burst spent 60 × 11 ÷ 43,200, about **1.5%** of the month's budget, which the new design deliberately doesn't wake anyone for. For any sustained problem of 5% or more, the fast page fires too, within about 17 minutes at worst (60 × 14.4 ÷ 50), and for a big failure it fires first (under 2 minutes at 50% errors). So the old rule adds only pages the new design chose not to send, plus duplicates. Delete it.
>
> </details>

### Why you need both a long and a short window

The long window answers **"is this significant?"** The short window answers **"is it still happening?"** An alert fires only when **both** are above the threshold.

Let's replay three scenarios against the fast-burn page (burn rate 14.4, long window 1 hour, short window 5 minutes, which means an error-rate threshold of 1.44%).

**Scenario A: the month-3 leak, replayed.** At 09:20 on Monday the error rate jumps from near zero to 2% and stays there.

- The **5-minute window** reaches 2% by 09:25. Short window: above 1.44%.
- The **1-hour window** rises gradually. After *t* minutes its average is 2% × *t* ÷ 60. It crosses 1.44% when *t* = 43.2 minutes, at about **10:03**. Now both windows are above the threshold, so the page fires.
- At 10:03, 2% of the monthly budget has been spent. That's not a coincidence; it's the definition of the rule.
- The on-call engineer reverts the `fraud-svc` change at 10:40. The **5-minute window** falls below 1.44% by 10:45. The alert **resolves at 10:45**, even though the 1-hour window is still elevated until about 10:57.

**Scenario B: a 30-second blip.** At 14:00 a pod is killed mid-deploy and 100% of requests to it fail for 30 seconds.

- The **5-minute window** spikes well above 1.44%.
- The **1-hour window** averages 100% × 0.5 ÷ 60 = 0.83%, which is **below** 1.44%.
- **No page.** The blip spent about 1.2% of the monthly budget (0.5 of 43.2 minutes). It shows up on the SLO dashboard and in the weekly review, but nobody is woken.

**Scenario C: the long window alone.** In scenario A, a 1-hour-only rule would keep firing until 10:57, seventeen minutes after the fix, and the engineer starts doubting a fix that worked. That's the reset problem.

```mermaid
gantt
  title Scenario A, the 2 percent leak against the fast-burn page
  dateFormat HH:mm
  axisFormat %H:%M
  section Errors
  Error rate at 2 percent        :crit, e1, 09:20, 80m
  section Short window 5m
  Above 1.44 percent             :s1, 09:25, 80m
  section Long window 1h
  Climbing toward threshold      :l0, 09:20, 43m
  Above 1.44 percent             :l1, 10:03, 54m
  section Alert
  Page fires                     :milestone, p1, 10:03, 0m
  Firing                         :active, a1, 10:03, 42m
  Fix deployed                   :milestone, f1, 10:40, 0m
  Alert resolves                 :milestone, r1, 10:45, 0m
```

*The page fires when the slower long window agrees with the short one. It resolves as soon as the fast short window drops, which is about five minutes after the fix.*

Google's rule of thumb is to make the short window **one twelfth** of the long one: 1 hour pairs with 5 minutes, 6 hours with 30 minutes, 3 days with 6 hours. That keeps the short window long enough to smooth out single-request noise but short enough to reset quickly.

**In plain English:** one window asks "has enough gone wrong to matter?", the other asks "is it still going wrong right now?". Page only when both say yes.

**The everyday analogy:** a GP deciding whether to send you to hospital. "You've had a high temperature for most of the last three days" (long window) and "your temperature is still high this minute" (short window). Three days of fever that broke an hour ago: go home and rest. A high reading this minute after three normal days: probably a hot bath.

> **Boundary check:** the twelve-to-one ratio is a rule of thumb. A short window that is too short for the traffic (5 minutes on a service with 20 requests in 5 minutes) flips on single failures and makes the alert flap; lengthen it, or use the low-traffic options below.

**Edge cases and exceptions:**

- **Intermittent failures.** Errors that come and go every few minutes can leave the short window dipping below the threshold just as the long one crosses it. A `for` duration of one or two evaluations, plus auto-resolve after a few clean minutes, stops the page flapping on and off.
- **Rolling deployments.** A rollout that fails pod by pod produces a rising staircase rather than a step. The long window still crosses when 2% of the budget has gone, which is the point; the detection-time table assumes a step, so expect the page a little later than it predicts.

> **Watch out!** The short window also means an outage that has already ended can still page, briefly. A two-minute total outage spends 4.6% of the budget, pushes the 1-hour window above 1.44%, and the 5-minute window still contains it for up to five minutes afterwards. The page fires and resolves within minutes. That's acceptable: spending nearly 5% of the month in two minutes deserves a human look the next morning, and the runbook says so. If it bothers you, add a short `for` duration of one or two evaluations.

### Multiple burn rates: page fast, page slow, ticket the leak

One burn rate isn't enough, because problems come at different speeds.

- A **fast burn** (a bad deploy, a dependency outage) needs a page within minutes.
- A **medium burn** (a partial failure on one card network, a slow memory leak causing timeouts) will exhaust the budget in days. It still deserves a page, but the long window can be longer, which means fewer false alarms.
- A **slow leak** (burn rate 1 to 3) won't break the SLO tonight, but it will by the end of the month. Nobody should be woken for it. Somebody should own it by lunchtime.

This is the Google table for a 99.9% SLO, which PulsePay adopts as its default:

| Response | Long window | Short window | Burn rate | Budget consumed |
|---|---|---|---|---|
| Page | 1 h | 5 m | 14.4 | 2% |
| Page | 6 h | 30 m | 6 | 5% |
| Ticket | 3 d | 6 h | 1 | 10% |

Source: The Site Reliability Workbook, "Alerting on SLOs", Table 5-8.

For the payouts SLO (99.5% within 15 minutes), the same burn rates translate to failure-rate thresholds of 7.2%, 3% and 0.5%.

**The payouts slow leak.** In week 2 of the rebuild, a change in `payout-worker` makes 2% of payouts to one EU bank take longer than 15 minutes because of a retry back-off bug. Against a 0.5% allowed rate that's a burn rate of **4**. The fast page (14.4) and the slow page (6) both stay quiet, as they should. The 3-day ticket rule fires when the 3-day window crosses burn rate 1, which from a standing start takes 72 h ÷ 4 = **18 hours**, at which point 10% of the month's payouts budget is gone. The ticket lands in the payments team's queue on Wednesday morning, **Mandar Bhagwat** picks it up, and the fix ships that afternoon. Nobody was woken, and the leak cost a tenth of the budget instead of most of it.

**In plain English:** match the urgency of the response to the speed of the damage. Fast damage wakes someone now, slower damage wakes someone with less hurry, and a slow leak becomes a job for the team's working day.

**The everyday analogy:** hospital triage. A cardiac arrest goes straight to resus; a broken wrist waits in the minor-injuries queue; a persistent cough gets a GP appointment next week. All three are real problems. Treating them all as cardiac arrests would exhaust the resus team by lunchtime.

> **Boundary check:** three tiers is a default, not a requirement. A service with no night-time users might drop the 6-hour page and rely on the ticket, while a payments service with an expensive regulatory consequence might add a fourth, faster tier. Every tier you add is a rule to maintain and a page someone must answer.

**Edge cases and exceptions:**

- **Two rules firing at once.** A big incident trips both the fast and the slow page. Route them to the same incident, grouped by the `slo` label, so the on-call engineer gets one notification, not two.
- **Tickets during an outage.** The 3-day ticket rule also fires after a big incident, because the incident spent more than 10% of the budget. Close it with a link to the incident, rather than leaving a duplicate in the backlog.

### Detection time, from first principles

For a problem that starts suddenly at burn rate *B* from a quiet baseline, each rule's long window crosses its threshold after:

> **detection time** = long window × (threshold ÷ *B*)

(as long as *B* is above the threshold; below it, the rule never fires.)

| Burn rate *B* | Error rate at 99.9% | Fast page, 1 h at 14.4 | Slow page, 6 h at 6 | Ticket, 3 d at 1 |
|---|---|---|---|---|
| 1,000 (total outage) | 100% | about 1 min | about 2 min | about 4 min |
| 100 | 10% | 8.6 min | 22 min | 43 min |
| 20 (the leak) | 2% | **43 min** | 108 min | 3.6 h |
| 8 | 0.8% | never | 4.5 h | 9 h |
| 4 | 0.4% | never | never | **18 h** |
| 1.5 | 0.15% | never | never | 48 h |

Every rule fires when its window has spent its share of the budget (2%, 5% or 10%), whatever the burn rate, and the worse the problem, the faster the page. In practice, add the evaluation interval and the ingestion delay to these numbers.

**In plain English:** the worse the problem, the sooner the alert fires, and you can calculate exactly how soon.

**A worked example: the real-world detection time for the leak.** The table says 43 minutes for burn rate 20 on the fast page. In production, add the pipeline:

| Step | Prometheus rule | Log search alert |
|---|---|---|
| Long window crosses the threshold | 43.2 min | 43.2 min |
| Data arrives in the store | under a minute (scrape interval) | a few minutes of ingestion delay (measure yours) |
| Rule evaluates | up to 1 min (`interval: 1m`) | up to 5 min (`PT5M`) |
| `for` duration | 2 min | none |
| Total, roughly | **46 to 47 min** | **50 min or more** |

That's why the fast page for request SLIs runs in Prometheus.

> **Boundary check:** the formula assumes a sudden start from a clean baseline. If the service already had a background error rate, the long window crosses sooner; if traffic drops at night, the same error rate spends less budget in events, and the rule takes the same time but means less.

### Latency SLOs burn too

The checkout latency SLO is "p99 under 800 ms". You can't burn-rate alert on a percentile directly, because percentiles don't add up across windows. The standard trick is to restate it as a ratio: **99% of checkout requests complete in under 800 ms over 30 days**. Now every request is either **good** (fast) or **bad** (slow), the budget is 1% slow requests, and the same table applies:

- Fast page: more than 14.4% of requests slower than 800 ms over 1 hour and 5 minutes.
- Slow page: more than 6% over 6 hours and 30 minutes.
- Ticket: more than 1% over 3 days and 6 hours.

You measure "slower than 800 ms" with a histogram bucket boundary at 0.8 seconds (Prometheus) or a simple `DurationMs > 800` filter (KQL). Put a bucket boundary exactly on your SLO threshold, or your SLI will be an interpolated guess.

**In plain English:** turn "p99 under 800 ms" into "99% of requests are fast", so every request is good or bad and the same budget maths works.

**The everyday analogy:** a train operator's punctuality figure. "95% of trains arrive within five minutes of schedule" can be counted train by train and added up across days. "The 95th percentile delay was four minutes" can't be added up across days at all.

**A worked example: the missing bucket.** Before the rebuild, `checkout-api` had default buckets with boundaries at 0.75 s and 1 s, and none at 0.8 s. A request that took 0.9 s sat in the "0.75 to 1 s" bucket, and any "slower than 800 ms" estimate had to assume where inside that bucket it fell. With 3% of requests in that bucket, the estimate could be off by up to 3 percentage points, more than the whole 1% budget. Adding a 0.8 s boundary made the count exact.

> **Boundary check:** a latency SLI measured at the server misses time the user spends elsewhere: DNS, TLS, Front Door, the browser. It's still the right thing to alert on, because it's what your team controls, but don't promise merchants a figure their own measurements will never match.

**Edge cases and exceptions:**

- **Timeouts are slow and failed.** A request that times out at 10 seconds is both an error and slow. Decide which SLI counts it (usually both) so the dashboards agree.
- **Fast failures.** A request that fails in 5 ms improves the latency SLI. Always read latency and availability together.

### Low-traffic services

Burn-rate alerts assume there's enough traffic for percentages to mean something. At night, `merchant-api` (where merchants manage refunds, settings and payout schedules) handles about 60 requests an hour. One failed request in that hour is 1.7% errors, which is a burn rate of 17 against a 99.9% SLO. Both windows are above threshold. **One failed request pages someone.**

The SRE workbook lists several ways out, and PulsePay uses three of them:

1. **Synthetic traffic.** Application Insights standard availability tests (or a small probe job) call `merchant-api` every minute from several locations. That guarantees a floor of traffic. The trade-off is that you're now partly measuring the probe, not real merchants.
2. **Group services.** `merchant-api`, the merchant dashboard backend and the reporting API share a **merchant experience** SLO. Combined, they have enough traffic for percentages to work, and from a merchant's point of view a failure in any of them is the same symptom.
3. **Require a minimum number of bad events.** The rule fires only if the burn-rate condition holds **and** at least 10 requests failed in the long window.

Lowering the SLO or lengthening the windows is legitimate when the service genuinely isn't critical.

**In plain English:** when traffic is tiny, one failure is a big percentage. You need more traffic, a bigger group, or a rule that also asks "how many failures, in absolute terms?".

**The everyday analogy:** a village shop's customer survey. If three people answered and one was unhappy, "33% dissatisfied" sounds terrible and means almost nothing. Ask more people, group the village with the next town, or wait until at least ten people have complained.

> **Boundary check:** synthetic traffic proves that the probe's path works, not that real merchants are happy. A probe that only calls `GET /v1/settings` won't notice that refunds are failing. Probe the journeys that matter, and keep the probes out of the real users' SLI so they don't dilute it.

**Edge cases and exceptions:**

- **Grouping hides a dead service.** In a grouped SLO, a small member can fail completely and barely move the combined rate. Add a per-member "zero successful requests in 30 minutes" ticket rule.
- **Daytime and night-time traffic.** A service can be high-traffic at noon and low-traffic at 03:00. The minimum-count clause handles both without two sets of rules.

```mermaid
flowchart TB
  Q1{"Over 100 requests<br/>in the short window?"}
  Q1 -->|"yes"| Std["Standard multi-window<br/>multi-burn-rate rules"]
  Q1 -->|"no"| Q2{"Can it share an SLO<br/>with sibling services?"}
  Q2 -->|"yes"| Grp["Grouped SLO<br/>merchant experience"]
  Q2 -->|"no"| Q3{"Can a probe stand<br/>in for a real user?"}
  Q3 -->|"yes"| Syn["Add synthetic traffic<br/>every minute"]
  Q3 -->|"no"| Min["Burn rate plus a minimum<br/>count of bad events"]
  Grp --> Std
  Syn --> Std
```

*Pick the first option that fits. The minimum-count gate is the universal fallback, and it costs one extra line in the query.*

> **Mini-challenge:** `notification-worker` sends about 200 webhook notifications an hour at night and has a 99.5% SLO. With a minimum of 10 bad events, what's the smallest error rate that can fire the fast page overnight?
>
> <details><summary>Answer</summary>
>
> The fast page needs a 1-hour error rate above 14.4 × 0.5% = 7.2%, which is about 15 failures out of 200. The minimum of 10 bad events is lower than that, so the burn-rate threshold is the binding condition: roughly 15 failures in an hour, or 7.2%. The minimum-count gate only bites when traffic falls below about 140 an hour (10 ÷ 0.072).
>
> </details>

### Alert hygiene: actionable, runbook, owner

Maths gives you good conditions. Hygiene makes sure the page that fires actually helps. PulsePay's three non-negotiable rules for any alert that pages a human:

1. **Actionable.** A human must do something, now, that a machine can't. If the right response is "wait and see", it isn't a page. If the right response is always the same command, automate the command.
2. **Runbook.** Every page carries a link to a runbook that says what the alert means, how to confirm it, what to try first and when to escalate. No runbook, no page. A page without a runbook is a riddle delivered at 3 AM.
3. **Owner.** Every rule has an owning team label, and the owning team gets the page. "Platform" is not a default owner for application symptoms.

A few supporting rules follow from those three:

- **One alert per symptom, not per replica.** Aggregate by service, not by pod.
- **Severity decides routing.** Pages go to the on-call phone; tickets go to the team's backlog; nothing goes to a shared Slack channel as its only destination.
- **Every alert links to its dashboard**, pre-filtered to the service and time range.
- **Alerts are code.** Rules live in a repository, change through pull requests, and are deployed by pipeline. A rule created in the portal at 2 AM during an incident gets a pull request the next morning or gets deleted.

**In plain English:** a page should tell the right person what's wrong, why it matters and what to do first. If it can't, it isn't ready to wake anyone.

**The everyday analogy:** a fire-brigade call card. It says where the fire is, what kind of building, where the hydrants are and who to call next. Nobody at the station has to work that out from scratch at 3 AM.

**A worked example: alert 287, rewritten.**

| | Month 3 | Month 4 |
|---|---|---|
| Name | `payments-svc-sql-errors` | `checkout-availability-fast-burn` |
| Condition | Any SQL error count over a threshold | Checkout errors above 1.44% over 1 h and 5 m |
| Owner | None | team-checkout, with payments as the first suspect in the runbook |
| Destination | `#alerts-prod`, muted | The checkout on-call phone |
| Runbook | None | Confirm, roll back recent deploys, check the dependency panel |
| What Anjali would have seen | Message 287 of 400 | The only page of the night |

> **Boundary check:** a runbook makes the first ten minutes predictable; it doesn't replace judgement. Runbooks go stale as services change, so every page in the weekly review asks "did the runbook help?", and the answer "no" creates a task with an owner.

**Edge cases and exceptions:**

- **Shared dependencies.** If Azure SQL fails, checkout and payouts both page. Route both to the same incident, and make sure the runbooks point at the shared dependency panel rather than each team debugging alone.
- **Owners who leave.** A team label is better than a person's name, but teams are reorganised too. The pipeline should reject any rule whose `team` label doesn't match a team in the on-call tool.

```mermaid
quadrantChart
  title Where each old alert belongs
  x-axis Can wait until morning --> Needs action now
  y-axis No human action needed --> Human action needed
  quadrant-1 Page
  quadrant-2 Ticket
  quadrant-3 Delete or dashboard
  quadrant-4 Automate
  Checkout fast burn: [0.9, 0.92]
  Payouts slow burn: [0.72, 0.8]
  Payouts 3 day leak: [0.3, 0.78]
  Certificate expires in 14 days: [0.18, 0.85]
  Disk fills in 5 days: [0.25, 0.6]
  CPU over 80 percent: [0.55, 0.12]
  Pod restarted once: [0.4, 0.08]
  Probe flapping: [0.62, 0.2]
  Node not ready: [0.82, 0.32]
```

*Only the top-right quadrant wakes a human. Top-left becomes a ticket. Bottom-right becomes automation. Bottom-left gets deleted or moved to a dashboard.*

### The life of an alert

Most alerting systems share a lifecycle, whatever the product. Knowing it helps you reason about `for` durations, auto-resolve and silences.

```mermaid
stateDiagram-v2
  [*] --> Inactive
  Inactive --> Pending: condition true
  Pending --> Inactive: condition false before the for period
  Pending --> Firing: condition true for the whole for period
  Firing --> Acknowledged: on-call accepts the page
  Acknowledged --> Resolved: condition false
  Firing --> Resolved: condition false
  Resolved --> Inactive: auto-resolve notification sent
  Firing --> Suppressed: maintenance window
  Suppressed --> Firing: window ends and still true
```

*Burn-rate rules usually need only a short `for` period, because the long window already does the smoothing.*

In Prometheus the states are literally `inactive`, `pending` and `firing`. In Azure Monitor, alerts have a **monitor condition** (fired or resolved) and a separate **alert state** that humans set (new, acknowledged, closed). Alert processing rules handle suppression during planned maintenance.

**In plain English:** an alert moves through a few states (waiting, firing, acknowledged, resolved), and the settings that control those moves decide whether it flaps, lingers or goes quiet at the wrong time.

> **Boundary check:** a suppression window hides notifications; it doesn't stop the budget burning. If a planned maintenance hurts users, the budget still pays, and the weekly review should see it. Suppress only what you planned, for only as long as you planned it.

**Edge cases and exceptions:**

- **Acknowledged but forgotten.** An acknowledged alert that never resolves can sit for days. Have the paging tool re-notify acknowledged pages after a set time.
- **Auto-resolve too quick.** If `timeToResolve` is shorter than the short window, the alert can resolve and re-fire repeatedly during an intermittent problem. Keep the resolve delay at least as long as the short window.

### The alert review ritual

Alerts rot. Services change, traffic grows, owners move teams. Without a ritual, the 400 alerts come back within a year. PulsePay's ritual is the **weekly alert review**: 30 minutes, every Monday at 11:00, chaired by Sayali.

The outgoing and incoming on-call engineers attend, with an owner for every rule that fired. The agenda:

1. **Read the numbers.** Pages, after-hours pages, percentage actionable, time to acknowledge, slow-burn tickets.
2. **Walk every page.** Was it real, did you need to act, did the runbook help?
3. **Decide each rule's fate.** Keep, tune, demote to ticket or dashboard, or delete, with an owner and a date.
4. **Check the budget.** Budget spent without pages means the rules are too loose; frequent pages with a healthy budget mean they're too tight.

```mermaid
flowchart LR
  In["Last week's pages<br/>and tickets"] --> Walk["Walk each page<br/>real, acted, runbook"]
  Walk --> Q1{"Was action<br/>needed now?"}
  Q1 -->|"yes"| Q2{"Did the runbook<br/>help?"}
  Q1 -->|"no"| Dem["Demote to ticket<br/>or dashboard"]
  Q2 -->|"yes"| Keep["Keep"]
  Q2 -->|"no"| Fix["Fix the runbook<br/>owner and date"]
  Dem --> Q3{"Fired twice with<br/>no action?"}
  Q3 -->|"yes"| Del["Delete"]
  Q3 -->|"no"| Track["Track next week"]
```

*The one hard rule: an alert that fires twice with no action needed is fixed or deleted that week. No exceptions for "it might be useful one day".*

The metric Sayali puts on the wall is **pages per on-call week**, with a target of fewer than ten and an ambition of fewer than five (PulsePay's own numbers). The Google SRE book makes the same argument in general terms: on-call is sustainable only when the number of incidents per shift is small enough that each one gets a proper investigation and follow-up. The second metric is **percentage of pages that were actionable**, with a target of over 90%.

**In plain English:** once a week, look at every page and ticket, decide which rules earned their place, and fix or delete the rest.

**The everyday analogy:** clearing out the fridge every Sunday. Skip it for a month and you no longer know what's in there, and nobody wants to open the door.

**A worked example: week 5's review, in five minutes.** Four pages that week. Two were the slow-burn page for a card network's partial outage: real, acted on, runbook helped; keep. One was the payouts fast page during a planned bank maintenance window that nobody had suppressed; add the bank's calendar to the maintenance process. One was `MerchantExperienceFastBurn` on a night with 40 requests; the minimum-count clause wasn't deployed yet; fix by Wednesday, owner team-merchant.

> **Boundary check:** the review only sees alerts that fired. A rule that should have fired and didn't (the month-3 leak) is invisible to it. That's why the review also checks budget spent without pages, and why every new rule is proven in staging.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Every user-facing service with an SLO and steady traffic.** At PulsePay that means `checkout-api` (availability and latency), `payments-svc` through the checkout SLO, and `payout-worker` through the payouts completion SLO.
- **Event-based SLIs, not just HTTP.** "Payout completed within 15 minutes" is a good event or a bad event, so it burns budget like any request. The same works for data freshness SLOs (the Data Engineering track's [data contracts and quality](#de-quality-governance) chapter covers freshness SLIs) and for quality SLOs on LLM features ([telemetry and drift](#llmops-telemetry) in the LLMOps track).
- **Whenever Product and Operations argue about release risk.** A burn-rate page tied to the budget gives both sides the same signal within the hour.

### When NOT to use it

- **Per-merchant burn-rate rules.** PulsePay has tens of thousands of merchants. A rule per merchant is a high-cardinality explosion: thousands of time series, thousands of evaluations, and alerts for a merchant whose only checkout of the night failed. Put merchant-level error rates on a top-N dashboard panel and catch large merchants with a grouped "top 50 merchants by volume" SLO if contracts demand it.
- **Five nines on a service that can't respond in seconds.** At 99.999% over 30 days, the whole budget is about **26 seconds**. Even the fast page would need to fire, wake a human and get a fix out inside half a minute. That isn't alerting, it's automation. If you truly need that reliability, you need automatic failover and the alert becomes "failover happened". For everyone else, 99.999% is overkill that produces either constant pages or a permanently empty budget.
- **Internal components with no users of their own.** A queue consumer, a cache, a sidecar. Their failures appear as symptoms on the user-facing SLO. Give them dashboards and capacity tickets, not their own pages.
- **Vanity SLO dashboards.** A green "99.97% this month" tile on the office TV is a lagging report. The burn rate is the instrument.
- **SLIs computed from heavily sampled traces.** If traces are sampled at 10%, an SLI counted from raw trace rows is a noisy estimate, and a 100% sampling rate just to make alerts accurate is expensive overkill. Compute SLIs from **metrics**, which are recorded before sampling, or, in Application Insights, from sampling-aware counts (`sum(ItemCount)`). Sampling itself is covered in [Chapter 2](#sre-otel) and its cost side in [Chapter 6](#sre-azure-monitor).
- **Services with no SLO yet.** Don't run burn-rate maths on a made-up target. Use a simple symptom alert as a placeholder and set a date to agree the SLO.

### Hard boundaries and costs

- **Ingestion delay adds to detection time.** Log data typically takes minutes to arrive in Log Analytics (check the current docs); scraped Prometheus metrics arrive faster. Prefer metrics for the fast-burn page.
- **Log search alert frequency, lookback and price.** Log search alerts run a query on a schedule with a lookback window. The minimum frequency, the maximum lookback and the price per rule all have limits that change; check the current docs. A 3-day lookback over raw `AppRequests` every 5 minutes is expensive to run and may exceed the allowed lookback. Use pre-aggregated data (Prometheus recording rules, or a summarised table) for long windows.
- **Moving a table to the Auxiliary plan stops its alerts.** If your SLI query reads a table, that table must stay on the Analytics plan. This is exactly the trap in [Chapter 6](#sre-azure-monitor).
- **Label cardinality on the SLI metric.** Keep the labels on `http.server.request.duration` to service, route template, method and status class. A `merchant_id` label on the SLI metric repeats the month-1 cardinality explosion.
- **The alerting pipeline can fail silently.** If the rule engine, the action group or the paging integration breaks, every alert goes quiet and the dashboards look calm. Run a **dead man's switch**: an alert that always fires, sent to a monitor that pages if it *stops* arriving.
- **Burn-rate alerts don't replace an error budget policy.** If nothing changes when the budget runs out, the pages become noise of a different kind. The policy lives in [Chapter 4](#sre-slos).

> **Mini-challenge:** the sales director asks for a burn-rate page per enterprise merchant, "so we know before they do". There are 50 enterprise merchants. What do you build instead?
>
> <details><summary>Answer</summary>
>
> Not 50 sets of rules: most enterprise merchants have too little traffic at night for percentages to mean anything, and 150 rules would bring back the noise. Build one grouped "enterprise merchants" SLO with the standard three rules and a minimum bad-event count, plus a top-N dashboard panel of error rate by merchant. If a contract names a specific merchant, give that one merchant a ticket-tier rule and review it weekly.
>
> </details>

## Templates, formulas and queries

### The formula card

| Quantity | Formula | Checkout, 99.9% over 30 days |
|---|---|---|
| Allowed error rate | 1 − SLO | 0.1% |
| Error budget, time view | period × (1 − SLO) | 43.2 minutes |
| Burn rate | observed error rate ÷ (1 − SLO) | 2% errors → 20 |
| Time to exhaust budget | period ÷ burn rate | burn 20 → 36 hours |
| Budget consumed in a window | burn rate × window ÷ period | burn 14.4 for 1 h → 2% |
| Burn-rate threshold | budget fraction × period ÷ window | 2% in 1 h → 14.4 |
| Error-rate threshold | burn-rate threshold × (1 − SLO) | 14.4 → 1.44% |
| Detection time from a standing start | long window × threshold ÷ burn rate | burn 20 at 14.4 → 43.2 min |
| Short window | long window ÷ 12 | 1 h → 5 min |

> **Boundary check:** the card assumes a 30-day window, a ratio SLI and a sudden start. For a 28-day window, rework the thresholds (0.02 × 672 = 13.44 for the fast page); for a gradual ramp, treat detection times as a lower bound.

### PulsePay's threshold sheet

Every SLO gets one row per rule. The raw thresholds are what you paste into the queries.

| SLO | Allowed bad | Rule | Long / short | Burn | Bad-event threshold | Routes to |
|---|---|---|---|---|---|---|
| Checkout availability 99.9% | 0.1% | Fast page | 1 h / 5 m | 14.4 | 1.44% | Checkout on-call |
| | | Slow page | 6 h / 30 m | 6 | 0.6% | Checkout on-call |
| | | Ticket | 3 d / 6 h | 1 | 0.1% | Checkout backlog |
| Checkout latency, 99% under 800 ms | 1% slow | Fast page | 1 h / 5 m | 14.4 | 14.4% slow | Checkout on-call |
| | | Slow page | 6 h / 30 m | 6 | 6% slow | Checkout on-call |
| | | Ticket | 3 d / 6 h | 1 | 1% slow | Checkout backlog |
| Payouts 99.5% within 15 min | 0.5% | Fast page | 1 h / 5 m | 14.4 | 7.2% | Payments on-call |
| | | Slow page | 6 h / 30 m | 6 | 3% | Payments on-call |
| | | Ticket | 3 d / 6 h | 1 | 0.5% | Payments backlog |
| Merchant experience 99.5% (grouped) | 0.5% | Fast page plus at least 10 bad | 1 h / 5 m | 14.4 | 7.2% | Merchant on-call |
| | | Ticket | 3 d / 6 h | 1 | 0.5% | Merchant backlog |

> **Try this yourself:** fill in the three rows for one of your own services. If a threshold looks absurd for its traffic, you've found a low-traffic service or an SLO that's too tight.

> **Mini-challenge:** `fraud-svc` gets its own SLO in month 5: 99.95% of scoring calls succeed over 30 days. Fill in its three rows: the bad-event threshold for each rule.
>
> <details><summary>Answer</summary>
>
> Allowed bad = 0.05%. Fast page: 14.4 × 0.05% = **0.72%** over 1 h and 5 m. Slow page: 6 × 0.05% = **0.3%** over 6 h and 30 m. Ticket: 1 × 0.05% = **0.05%** over 3 d and 6 h. The whole budget is about 21.6 minutes of total failure a month, so check the night-time traffic before trusting the fast page: at 0.72%, a few failures in a quiet hour could trip it.
>
> </details>

### The alert definition template

PulsePay keeps one YAML file per SLO in the `observability` repository. A small generator turns it into Prometheus rules, log search alert Bicep and Grafana rules, so the three implementations below never drift apart. The file is the contract; everything else is generated.

```yaml
# slos/checkout-availability.yaml
slo:
  name: checkout-availability
  service: checkout-api
  owner: team-checkout              # owning team, gets the page
  objective: 0.999                  # 99.9 percent
  period: 30d
  sli:
    kind: ratio
    good: 'http status < 500 at checkout-api server span'
    total: 'all checkout-api server requests, excluding health probes'
  low_traffic:
    min_bad_events_long_window: 0   # set to 10 for grouped low-traffic SLOs
alerts:
  - name: checkout-availability-fast-burn
    severity: page
    long_window: 1h
    short_window: 5m
    burn_rate: 14.4
  - name: checkout-availability-slow-burn
    severity: page
    long_window: 6h
    short_window: 30m
    burn_rate: 6
  - name: checkout-availability-leak
    severity: ticket
    long_window: 3d
    short_window: 6h
    burn_rate: 1
links:
  runbook: https://runbooks.pulsepay.example/checkout-availability
  dashboard: https://amg-pulsepay.example/d/checkout-slo
```

### The runbook template

Every paging alert links to a runbook with these sections, in this order. Anjali wrote the first one for checkout, and it became the template because it was the first one anybody could follow while half asleep.

```markdown
# Runbook: checkout-availability burn-rate alerts

## What this alert means
Checkout requests are failing fast enough to spend the 30-day error budget early.
Fast burn = 2% of the month's budget gone in 1 hour. Slow burn = 5% in 6 hours.
Users are affected right now: shoppers see an error page at payment.

## Owner and escalation
- Owner: team-checkout (primary on-call via the paging tool)
- Escalate after 15 minutes without a mitigation: checkout secondary on-call
- Escalate to incident commander if a second service is involved or the budget
  burn exceeds 10% in the incident (see Chapter 8 severity matrix)

## Confirm it (2 minutes)
1. Open the SLO dashboard (link). Is the 5-minute error rate still above 1.44%?
2. Which route and status code? Run query Q1 below.
3. Is it one region, one card network, one merchant tier? Run query Q2.

## First moves (in order)
1. Was there a deployment in the last 2 hours? Roll it back. Don't debug first.
2. Is a dependency failing? Check the dependency panel: payments-svc, fraud-svc,
   Azure SQL, Azure Managed Redis.
3. Is it capacity? Check pod count against the HPA maximum.

## Communicate
- Declare an incident if the fast-burn alert is still firing after 15 minutes.
- Tell the status page lead (Ashwini Kher's team) within 10 minutes of declaring.

## Queries
Q1, Q2, Q3: KQL with links that open in Log Analytics, pre-filtered.

## After
- Note the budget consumed in the incident ticket.
- If the page was not actionable, say so in the weekly alert review.

Last reviewed: <date>   Reviewed by: <name>
```

The incident roles, severity matrix and status-page rules this runbook points to are in [Chapter 8](#sre-incident-command).

### The weekly alert review scorecard

| Measure | Target | Week 1 of rebuild | Week 6 |
|---|---|---|---|
| Pages per on-call week | under 10 | 2,800 messages, 41 "pages" | 4 |
| Pages outside working hours | under 3 | almost all | 1 |
| Pages that were actionable | over 90% | under 5% | 100% |
| Pages with a working runbook link | 100% | 0% | 100% |
| Median time to acknowledge | under 5 min | 46 min (the SQL incident) | 3 min |
| Slow-burn tickets opened | tracked | 0 | 3 |
| Rules deleted this week | tracked | 0 | 12 |

(Illustrative numbers from the PulsePay story.)

### KQL: the burn-rate report

This query powers the SLO table on the exec and team dashboards. It shows, for each window, the error rate and burn rate of `checkout-api`. It reads `AppRequests` in `law-pulsepay-prod`, the workspace-based Application Insights table, and uses `sum(ItemCount)` so that it stays correct if sampling is ever switched on.

```kusto
// Burn rate of checkout-api across the standard windows (99.9% SLO)
let slo = 0.999;
let allowed = 1.0 - slo;
let windows = datatable(Window:string, Span:timespan)
[
    "5m", 5m,
    "30m", 30m,
    "1h", 1h,
    "6h", 6h,
    "3d", 3d
];
let reqs = AppRequests
    | where TimeGenerated > ago(3d)
    | where AppRoleName == "checkout-api"
    | where Name !startswith "GET /health"
    | project TimeGenerated, Bad = toint(toint(ResultCode) >= 500), ItemCount;
windows
| extend dummy = 1
| join kind=inner (reqs | extend dummy = 1) on dummy
| where TimeGenerated > now() - Span
| summarize Total = sum(ItemCount), BadCount = sum(Bad * ItemCount) by Window, Span
| extend ErrorRate = todouble(BadCount) / Total
| extend BurnRate = round(ErrorRate / allowed, 2)
| order by Span asc
| project Window, Total, BadCount, ErrorRatePct = round(100 * ErrorRate, 3), BurnRate
```

Two notes. First, the cross join is fine at PulsePay's volume over three days but gets expensive at very high volume; for long windows on busy services, read pre-aggregated data instead. Second, `ResultCode` is a string in `AppRequests`, hence the `toint()`. Treat a 4xx that's caused by your own bug (for example a 429 from your own rate limiter misfiring) as a policy decision, written into the SLI definition, not something each query decides.

> **Boundary check:** this query is a report, not an alert. It reads the last 3 days of raw rows on every refresh, and the newest minutes are incomplete because of ingestion delay, so its 5-minute figure always looks a little healthier than the truth. Use it for dashboards and reviews; page from the recording rules.

> **Watch out!** If an SLI query silently returns zero rows (a renamed role, a table moved to a plan that can't be queried by alerts, a broken ingestion pipeline), most alert conditions evaluate to "fine". Add a companion rule: "checkout-api request count in the last 15 minutes is zero" pages too, because silence on the busiest service is never good news.

## Azure and code implementation

### The alerting architecture at a glance

PulsePay evaluates SLO alerts in two engines and draws them in a third. **Managed Prometheus rule groups** are the primary engine for request SLIs, because metrics arrive quickly and aren't sampled. **Log search alerts** cover SLIs that only exist in logs, such as payout completion events. **Grafana** draws everything and handles a few cross-source rules. Every rule, whichever engine runs it, routes through an **action group** per team and severity.

```mermaid
flowchart LR
  subgraph apps["Workloads"]
    Aks["Azure Kubernetes Service<br/>checkout-api, payments-svc"]
    Aca["Azure Container Apps<br/>payout-worker"]
  end
  Col["OTel Collector"]
  Amw["Azure Monitor workspace<br/>amw-pulsepay"]
  Rules["Prometheus rule group<br/>recording and alert rules"]
  Appi["Application Insights<br/>appi-pulsepay"]
  Law["Log Analytics<br/>law-pulsepay-prod"]
  Lsa["Log search alert<br/>KQL burn rate"]
  Amg["Azure Managed Grafana<br/>amg-pulsepay"]
  Ag["Action group<br/>per team and severity"]
  Pager["Paging tool and<br/>team ticket queue"]
  Aks --> Col
  Aca --> Col
  Col --> Amw
  Col --> Appi
  Appi --> Law
  Amw --> Rules
  Law --> Lsa
  Rules --> Ag
  Lsa --> Ag
  Amw --> Amg
  Law --> Amg
  Ag --> Pager
```

*Two evaluation engines, one routing layer. Grafana reads both stores but isn't the primary pager, so a Grafana outage doesn't silence the pages.*

### 1. The SLI metric: one histogram, the right labels

The request SLI comes from the stable OpenTelemetry HTTP server metric, `http.server.request.duration`, a histogram that the ASP.NET Core, Node.js and Python HTTP instrumentations emit. [Chapter 2](#sre-otel) sets up the SDKs and the Collector, so this section shows only what the alerting layer needs.

Two details matter for alerting. First, put a histogram **bucket boundary at 0.8 seconds**, the latency SLO threshold, so the "fast enough" count is exact. Second, keep the labels small: service, route template, method and status code.

```csharp
// Program.cs in checkout-api: explicit buckets so 0.8 s is an exact boundary.
// Works with the Azure Monitor OpenTelemetry Distro or the newer Microsoft
// OpenTelemetry Distro; the View API is plain OpenTelemetry .NET.
builder.Services.AddOpenTelemetry()
    .WithMetrics(m => m
        .AddAspNetCoreInstrumentation()
        .AddView("http.server.request.duration",
            new ExplicitBucketHistogramConfiguration
            {
                Boundaries = new double[] { 0.05, 0.1, 0.2, 0.4, 0.8, 1.6, 3.2, 6.4 }
            })
        .AddOtlpExporter());
```

On the Collector, the metrics pipeline exposes a Prometheus endpoint that the AKS managed Prometheus add-on scrapes into `amw-pulsepay`. `resource_to_telemetry_conversion` turns the `service.name` resource attribute into a `service_name` label, which the rules below filter on. (Shape only — check the current docs for the scrape configuration of the managed Prometheus add-on.)

```yaml
# otel-collector: metrics pipeline excerpt
exporters:
  prometheus:
    endpoint: 0.0.0.0:8889
    resource_to_telemetry_conversion:
      enabled: true
service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [prometheus]
```

### 2. Prometheus recording rules and alert rules

Recording rules pre-compute the error ratios once a minute, so alert rules compare two small series instead of scanning raw histograms. The naming follows the common `level:metric:operation` convention.

```yaml
# prometheus/slo-checkout-availability.rules.yaml
groups:
  - name: slo-checkout-availability-recording
    interval: 1m
    rules:
      - record: slo:checkout_errors:ratio_rate5m
        expr: |
          sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api", http_response_status_code=~"5.."}[5m]))
          /
          sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api"}[5m]))
      - record: slo:checkout_errors:ratio_rate30m
        expr: |
          sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api", http_response_status_code=~"5.."}[30m]))
          /
          sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api"}[30m]))
      - record: slo:checkout_errors:ratio_rate1h
        expr: |
          sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api", http_response_status_code=~"5.."}[1h]))
          /
          sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api"}[1h]))
      - record: slo:checkout_errors:ratio_rate6h
        expr: |
          sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api", http_response_status_code=~"5.."}[6h]))
          /
          sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api"}[6h]))
      # 3 days: averaging the 1h ratio is far cheaper than a raw [3d] rate.
      # It weights every hour equally, which is close enough when traffic is steady.
      - record: slo:checkout_errors:ratio_rate3d
        expr: avg_over_time(slo:checkout_errors:ratio_rate1h[3d])
      # Latency SLI: share of requests slower than 0.8 s
      - record: slo:checkout_slow:ratio_rate5m
        expr: |
          1 - (
            sum(rate(http_server_request_duration_seconds_bucket{service_name="checkout-api", le="0.8"}[5m]))
            /
            sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api"}[5m]))
          )
      - record: slo:checkout_slow:ratio_rate1h
        expr: |
          1 - (
            sum(rate(http_server_request_duration_seconds_bucket{service_name="checkout-api", le="0.8"}[1h]))
            /
            sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api"}[1h]))
          )

  - name: slo-checkout-availability-alerts
    interval: 1m
    rules:
      - alert: CheckoutAvailabilityFastBurn
        expr: |
          slo:checkout_errors:ratio_rate1h > (14.4 * 0.001)
          and
          slo:checkout_errors:ratio_rate5m > (14.4 * 0.001)
        for: 2m
        labels:
          severity: page
          team: checkout
          slo: checkout-availability
        annotations:
          summary: "Checkout is spending error budget at over 14.4x (2% of the month in 1h)"
          runbook_url: "https://runbooks.pulsepay.example/checkout-availability"
          dashboard: "https://amg-pulsepay.example/d/checkout-slo"
      - alert: CheckoutAvailabilitySlowBurn
        expr: |
          slo:checkout_errors:ratio_rate6h > (6 * 0.001)
          and
          slo:checkout_errors:ratio_rate30m > (6 * 0.001)
        for: 5m
        labels:
          severity: page
          team: checkout
          slo: checkout-availability
        annotations:
          summary: "Checkout is spending error budget at over 6x (5% of the month in 6h)"
          runbook_url: "https://runbooks.pulsepay.example/checkout-availability"
      - alert: CheckoutAvailabilityLeak
        expr: |
          slo:checkout_errors:ratio_rate3d > (1 * 0.001)
          and
          slo:checkout_errors:ratio_rate6h > (1 * 0.001)
        for: 30m
        labels:
          severity: ticket
          team: checkout
          slo: checkout-availability
        annotations:
          summary: "Checkout has spent 10% of the month's budget over 3 days"
          runbook_url: "https://runbooks.pulsepay.example/checkout-availability"
      # The dead man's switch: always firing; the paging tool alerts if it stops arriving.
      - alert: Watchdog
        expr: vector(1)
        labels:
          severity: heartbeat
```

The `slo:checkout_errors:ratio_rate6h` series used by the ticket rule is the same one the slow page uses as its long window, so the six-hour recording rule does double duty.

For the grouped, low-traffic **merchant experience** SLO, the fast-burn rule gets one extra clause, the minimum count of bad events:

```yaml
      - alert: MerchantExperienceFastBurn
        expr: |
          slo:merchant_errors:ratio_rate1h > (14.4 * 0.005)
          and
          slo:merchant_errors:ratio_rate5m > (14.4 * 0.005)
          and
          sum(increase(http_server_request_duration_seconds_count{service_name=~"merchant-api|merchant-portal-bff|reporting-api", http_response_status_code=~"5.."}[1h])) >= 10
        for: 2m
        labels:
          severity: page
          team: merchant
```

### 3. Bicep: the rule group on Azure Monitor managed service for Prometheus

On Azure, the same rules live in a `prometheusRuleGroups` resource scoped to the Azure Monitor workspace and, optionally, the AKS cluster. Azure evaluates them; no in-cluster Prometheus server is needed. Shape only — check the current docs for the API version and the exact property names.

```bicep
// prometheus-slo-rules.bicep (shape only - check the current docs)
param location string = resourceGroup().location
param amwName string = 'amw-pulsepay'
param aksClusterName string = 'aks-pulsepay-prod'
param pageActionGroupId string
param ticketActionGroupId string

resource amw 'Microsoft.Monitor/accounts@2023-04-03' existing = {
  name: amwName
}

resource aks 'Microsoft.ContainerService/managedClusters@2024-05-01' existing = {
  name: aksClusterName
}

var allowed = '0.001'

resource checkoutSlo 'Microsoft.AlertsManagement/prometheusRuleGroups@2023-03-01' = {
  name: 'slo-checkout-availability'
  location: location
  properties: {
    description: 'Checkout availability SLO 99.9% over 30 days: recording and burn-rate alerts'
    scopes: [ amw.id, aks.id ]
    clusterName: aks.name
    enabled: true
    interval: 'PT1M'
    rules: [
      {
        record: 'slo:checkout_errors:ratio_rate5m'
        expression: 'sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api",http_response_status_code=~"5.."}[5m])) / sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api"}[5m]))'
      }
      {
        record: 'slo:checkout_errors:ratio_rate1h'
        expression: 'sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api",http_response_status_code=~"5.."}[1h])) / sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api"}[1h]))'
      }
      // ... 30m, 6h and 3d as in the YAML above
      {
        alert: 'CheckoutAvailabilityFastBurn'
        expression: 'slo:checkout_errors:ratio_rate1h > (14.4 * ${allowed}) and slo:checkout_errors:ratio_rate5m > (14.4 * ${allowed})'
        for: 'PT2M'
        severity: 1
        labels: { team: 'checkout', slo: 'checkout-availability' }
        annotations: {
          summary: 'Checkout burning budget over 14.4x'
          runbook_url: 'https://runbooks.pulsepay.example/checkout-availability'
        }
        actions: [ { actionGroupId: pageActionGroupId } ]
        resolveConfiguration: { autoResolved: true, timeToResolve: 'PT10M' }
      }
      {
        alert: 'CheckoutAvailabilityLeak'
        expression: 'slo:checkout_errors:ratio_rate3d > ${allowed} and slo:checkout_errors:ratio_rate6h > ${allowed}'
        for: 'PT30M'
        severity: 3
        labels: { team: 'checkout', slo: 'checkout-availability' }
        actions: [ { actionGroupId: ticketActionGroupId } ]
      }
    ]
  }
}
```

> **Watch out!** Recording rules in a managed rule group write their output back into the Azure Monitor workspace, where it's billed as ingested samples like any other series. Five windows × a handful of SLOs is trivial. Five windows × every route × every pod is not. Record per SLO, never per pod.

### 4. Azure Monitor log search alerts in KQL

Some SLIs only exist in logs. The payouts SLO ("completed within 15 minutes") is measured from `payout-worker`'s completion events, which carry the time the payout was requested. Log search alerts run a KQL query on a schedule against `law-pulsepay-prod` and fire when the result meets a condition.

The trick for multi-window rules in a single log alert: compute **both** windows in one query and return a row **only** when both exceed the threshold. The alert condition is then simply "number of rows greater than 0".

```kusto
// payouts fast burn: 1h long window, 5m short window, burn 14.4, SLO 99.5%
let allowed = 0.005;
let threshold = 14.4 * allowed;          // 7.2% of payouts late or failed
let delay = 5m;                          // shift windows back by typical ingestion delay
let events = AppEvents
    | where TimeGenerated between (ago(1h + delay) .. ago(delay))
    | where AppRoleName == "payout-worker" and Name == "PayoutFinished"
    | extend LatencyMin = todouble(Measurements["endToEndSeconds"]) / 60.0,
             Outcome = tostring(Properties["outcome"])
    | extend Bad = toint(Outcome != "completed" or LatencyMin > 15);
let longW = events
    | summarize LongTotal = sum(ItemCount), LongBad = sum(Bad * ItemCount);
let shortW = events
    | where TimeGenerated > ago(5m + delay)
    | summarize ShortTotal = sum(ItemCount), ShortBad = sum(Bad * ItemCount);
longW
| extend k = 1
| join kind=inner (shortW | extend k = 1) on k
| extend LongRate = todouble(LongBad) / LongTotal,
         ShortRate = todouble(ShortBad) / ShortTotal
| where LongTotal > 0 and ShortTotal > 0
| where LongRate > threshold and ShortRate > threshold
| project LongRate, ShortRate,
          LongBurn = round(LongRate / allowed, 1),
          ShortBurn = round(ShortRate / allowed, 1),
          LongBad
```

The `delay` shift matters because the newest minutes of log data are often incomplete, which makes the short window look artificially healthy. Measure your own ingestion delay (the difference between `TimeGenerated` and `_TimeReceived`) before choosing the number.

> **Mini-challenge:** spot the bug. A teammate copies the payouts query for a new SLO but writes the last filter as `| where LongRate > threshold or ShortRate > threshold`. What changes?
>
> <details><summary>Answer</summary>
>
> It becomes two single-window alerts glued together. With `or`, a 5-minute blip pages on its own (the short window alone), and after a fix the alert keeps firing until the 1-hour window drops (the long window alone). That's both of the naive designs' problems at once. Both windows must agree: `and`.
>
> </details>

The same pattern gives the 6-hour/30-minute rule. For the 3-day ticket rule, check the maximum lookback a log search alert currently allows; if it's shorter than 3 days, either evaluate the ticket tier in Prometheus (PulsePay emits a `payouts_finished_total` counter with an `outcome` label for exactly this reason) or read from a pre-summarised table.

### 5. Bicep: action groups and the log search alert

Action groups define who hears about an alert. PulsePay has one per team per severity: `ag-checkout-page`, `ag-checkout-ticket`, and so on. The page group calls the paging tool's webhook with the common alert schema; the ticket group calls a small Function that opens a work item in the owning team's backlog.

```bicep
// slo-log-alerts.bicep (shape only - check the current docs for API versions)
param location string = resourceGroup().location
param lawId string
param team string = 'payments'
@secure()
param pagerWebhookUrl string

resource agPage 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: 'ag-${team}-page'
  location: 'global'
  properties: {
    groupShortName: '${take(team, 6)}page'
    enabled: true
    webhookReceivers: [
      {
        name: 'pager'
        serviceUri: pagerWebhookUrl
        useCommonAlertSchema: true
      }
    ]
  }
}

resource payoutsFastBurn 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = {
  name: 'payouts-fast-burn'
  location: location
  kind: 'LogAlert'
  properties: {
    displayName: 'Payouts SLO fast burn (14.4x, 1h and 5m)'
    description: 'Runbook: https://runbooks.pulsepay.example/payouts-slo  Owner: team-payments'
    severity: 1
    enabled: true
    scopes: [ lawId ]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT1H'
    overrideQueryTimeRange: 'PT2H'   // the query sets its own 1 h + 5 m windows; let it look back that far
    autoMitigate: true
    criteria: {
      allOf: [
        {
          query: loadTextContent('queries/payouts-fast-burn.kql')
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: {
            numberOfEvaluationPeriods: 1
            minFailingPeriodsToAlert: 1
          }
        }
      ]
    }
    actions: {
      actionGroups: [ agPage.id ]
      customProperties: {
        runbook: 'https://runbooks.pulsepay.example/payouts-slo'
        owner: 'team-payments'
        slo: 'payouts-completion'
      }
    }
  }
}
```

Keeping the KQL in its own `.kql` file and loading it with `loadTextContent` means the query can be linted, tested against real data and reviewed in a pull request like any other code. One detail is easy to miss: a log search alert limits its query to the rule's time range, which defaults to the window size. The query reaches back 1 hour plus the 5-minute delay, so without `overrideQueryTimeRange` the long window would silently shrink to 55 minutes. The rules themselves are deployed by the same pipeline as the services, and the Kubernetes-side rules can equally be reconciled by GitOps ([covered in the Kubernetes track](#k8s-gitops)). The general alerts-as-code pattern for messaging metrics is in [5. Alerts as code (Bicep)](#messaging-operations/h-5-alerts-as-code-bicep).

The module above shows one rule for readability. In the real repository the module takes the team's list of rules as a parameter, and PulsePay generates that list from the SLO YAML, so the Bicep entry point is a loop over teams:

```bicep
// main.bicep: one module call per team, rules generated from slos/*.yaml
param teams array   // [{ name: 'payments', rules: [ ... ] }, ...]
param lawId string
@secure()
param pagerWebhookUrl string

module rules 'slo-log-alerts.bicep' = [for t in teams: {
  name: 'slo-alerts-${t.name}'
  params: {
    lawId: lawId
    team: t.name
    pagerWebhookUrl: pagerWebhookUrl
    // rules: t.rules   (the full module loops over these)
  }
}]
```

### 6. Grafana alerting in Azure Managed Grafana

Grafana alerting evaluates rules inside Grafana itself. Each rule has one or more **queries** (A, B…), optional **expressions** that combine them (math, reduce, threshold), a **condition**, labels, and an evaluation group with an interval. **Contact points** say where notifications go, and **notification policies** route alerts to contact points by label.

PulsePay's rule of thumb is **one engine per rule**. Paging SLO rules live in the managed Prometheus rule groups and log search alerts, because they're evaluated by Azure whether or not Grafana is up. Grafana alerting is used for:

- **Cross-source rules** that need data from both `amw-pulsepay` and `law-pulsepay-prod`, such as "payouts queue age is high **and** payout completions have dropped".
- **Team notifications that never page**, such as "a canary's error rate is higher than the stable version's", sent to the team's chat channel.

The canary rule in Grafana's provisioning format, applied to the managed instance through the Grafana HTTP API or a Terraform provider. Shape only — check the current docs for your Grafana version.

```yaml
apiVersion: 1
groups:
  - orgId: 1
    name: checkout-canary
    folder: SLO
    interval: 1m
    rules:
      - uid: checkout-canary-worse
        title: Checkout canary error ratio above stable
        condition: C
        for: 5m
        data:
          - refId: A
            datasourceUid: amw-pulsepay
            relativeTimeRange: { from: 900, to: 0 }
            model:
              expr: sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api",track="canary",http_response_status_code=~"5.."}[10m])) / sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api",track="canary"}[10m]))
          - refId: B
            datasourceUid: amw-pulsepay
            relativeTimeRange: { from: 900, to: 0 }
            model:
              expr: sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api",track="stable",http_response_status_code=~"5.."}[10m])) / sum(rate(http_server_request_duration_seconds_count{service_name="checkout-api",track="stable"}[10m]))
          - refId: C
            datasourceUid: __expr__
            model:
              type: math
              expression: "$A > 2 * $B && $A > 0.002"
        labels:
          team: checkout
          severity: notify
        annotations:
          summary: Canary errors are more than twice the stable version's
```

Grafana 12 is available on Azure Managed Grafana, and the **Standard** tier is the recommended one. The Essential tier is deprecated, with no new Essential workspaces, and it's fully retired by 31 March 2027. Tiers are covered properly in [Chapter 6](#sre-azure-monitor).

### 7. The `az` CLI: deploy, inspect and suppress

```bash
# Deploy all SLO rules for production
az deployment group create \
  --resource-group rg-pulsepay-observability \
  --template-file main.bicep \
  --parameters @slo-alerts.prod.parameters.json

# List log search alert rules and their state
az monitor scheduled-query list \
  --resource-group rg-pulsepay-observability \
  --query "[].{name:name, enabled:enabled, severity:severity}" -o table

# Suppress notifications during a planned SQL maintenance window
# (alert processing rule; shape only - check the current docs)
az monitor alert-processing-rule create \
  --name apr-sql-maintenance \
  --resource-group rg-pulsepay-observability \
  --scopes "/subscriptions/<sub-id>/resourceGroups/rg-pulsepay-prod" \
  --rule-type RemoveAllActionGroups \
  --schedule-start-datetime "2026-12-10 02:00:00" \
  --schedule-end-datetime "2026-12-10 03:00:00" \
  --description "Planned Azure SQL maintenance, payments-svc"
```

Alert processing rules suppress **notifications**, not the alerts themselves, so the history still shows what fired. Suppress narrowly (one resource group, one hour) and never as a standing rule.

**Prove the alert fires.** An alert you have never seen fire is a hypothesis. In staging, PulsePay uses Azure Chaos Studio to inject latency and HTTP faults into `fraud-svc` and checks that the slow-burn and fast-burn pages arrive, with the right runbook link, at the right phone. The GameDay practice is in [Chapter 9](#sre-postmortems-chaos).

### 8. AI-assisted triage, carefully

The **Azure SRE Agent** reached general availability in March 2026 and can be attached to alerts to gather diagnostics, query logs and suggest mitigations. (The Learn FAQ may still say "preview"; check the current docs for its status and its Azure Agent Unit billing.) PulsePay trials it on the slow-burn page only, where it posts a first-pass summary (recent deployments, top failing routes, dependency health) into the incident channel. A human still owns the page and the decision.

### 9. The results: before and after

Six weeks after Sharad's challenge, Sayali presents the numbers at the monthly operations review. All numbers are illustrative.

| Measure | Month 3, before | Month 4, after |
|---|---|---|
| Alert rules in production | 212 | 31 (9 paging, 14 ticket, 8 notify) |
| Alert messages per night | about 400 | 0 to 2 |
| Pages per on-call week | not measurable, everything "paged" | **4** on average |
| Pages that needed action | under 5% | 100% |
| Pages with a runbook and owner | 0% | 100% |
| Time to detect a 2% checkout leak | 3 days, via a merchant | **43 minutes**, via the fast-burn page |
| Time to detect a 2% payouts leak (burn rate 4) | never | 18 hours, via a ticket |
| On-call "would you do this again?" survey | 1 of 6 yes | 6 of 6 yes |

The same nights, from Anjali's point of view:

```mermaid
journey
  title An on-call night, month 3 versus month 4
  section Month 3
    Phone buzzes for CPU alerts: 1: Anjali
    Mutes the channel at 01.40: 1: Anjali
    Misses the real SQL page: 1: Anjali
    Woken by support at 03.58: 2: Anjali
  section Month 4
    Quiet night, heartbeat green: 5: Anjali
    One fast-burn page with a runbook: 4: Anjali
    Rollback by the runbook in 9 minutes: 5: Anjali
    Alert resolves 5 minutes after the fix: 5: Anjali
```

*The number of pages fell by two orders of magnitude. The number of real problems caught went up.*

The deeper change is cultural. Vidya now asks "how much budget did that release spend?" in release reviews, and Chandrakant stopped asking for a deploy freeze, because bad releases are caught within the hour.

### Production checklist

- [ ] Every user-facing service has an agreed SLO, an SLI definition and an error budget policy ([Chapter 4](#sre-slos)).
- [ ] Each SLO has the three standard rules (14.4 over 1 h and 5 m, 6 over 6 h and 30 m, 1 over 3 d and 6 h), or a written reason for different ones.
- [ ] Both windows are required for every rule; the short window is about one twelfth of the long one.
- [ ] SLIs come from unsampled metrics, or from sampling-aware counts (`sum(ItemCount)`) in Application Insights.
- [ ] The latency SLI uses a histogram bucket boundary exactly at the SLO threshold (0.8 s for checkout).
- [ ] Low-traffic services use grouping, synthetic traffic or a minimum bad-event count.
- [ ] Every page is actionable, links to a runbook and a dashboard, and carries an owning team label.
- [ ] Pages go to the owner's on-call phone; tickets go to the owner's backlog; no shared channel is the only destination.
- [ ] Alerts are aggregated by service, never per pod or per replica.
- [ ] All rules live in source control and deploy by pipeline; portal-made rules are codified or deleted within a day.
- [ ] Tables read by alert queries stay on the Analytics plan; a guardrail warns on plan changes ([Chapter 6](#sre-azure-monitor)).
- [ ] A dead man's switch and a "zero traffic on the busiest service" rule exist.
- [ ] Every new paging rule has been seen to fire in staging, using fault injection.
- [ ] The weekly alert review runs, records a decision for every rule that fired, and tracks pages per week and percentage actionable.

## War stories

> **War story:** *The alert that couldn't fire.* A retail platform renamed its checkout service's cloud role name during a migration. The SLO alert's KQL still filtered on the old name, so for two weeks it returned zero rows, which the rule read as "no errors". The SLO dashboard showed a perfect 100% while a minor incident went unnoticed. **Lesson:** an SLI query that returns nothing must be treated as a failure. Pair every SLO rule with a "no traffic" rule on the same filter, and make the SLO dashboard show request volume next to the success rate.

> **War story:** *The rollback of the good release.* A team ran burn-rate alerts with only a long window. A bad deployment paged; the on-call engineer rolled it back in ten minutes and errors stopped, but the one-hour window kept the alert firing for forty more. Convinced the rollback had failed, the engineer rolled back the *previous* release too, reintroducing an old bug and starting a second incident. **Lesson:** the short window isn't optional. It's what makes "the alert has resolved" mean "the problem has stopped".

> **War story:** *The ticket nobody owned.* An organisation implemented the full Google table, but sent every ticket-tier alert to a shared "SRE backlog" board. Slow-burn tickets piled up, each assumed to be someone else's. On day 22 of the month, one service's budget hit zero, its error budget policy froze releases, and the product team discovered eleven unread slow-burn tickets about the same leak. **Lesson:** tickets need owners as much as pages do. Route each one to the owning team's backlog with a response target, and review open slow-burn tickets in the weekly alert review.

## Interview corner

**Q1. What is a burn rate, and why is 14.4 the usual threshold for the fast page?**

Burn rate is the observed error rate divided by the error rate the SLO allows: how fast you're spending the budget compared with a pace that uses exactly all of it by the end of the window. The fast page fires when one hour of burning uses 2% of a 30-day budget: 0.02 × 720 hours ÷ 1 hour = 14.4. At that rate the whole budget lasts about 50 hours, too fast to wait until morning. For a 99.9% SLO that's a 1.44% error rate over the hour.

**Q2. Why pair a long window with a short window?**

The long window gives precision: it fires only when enough budget has gone to matter, so a 30-second blip doesn't page. On its own, though, it keeps firing long after the fix, which misleads the responder. The short window, about one twelfth as long, checks the problem is still happening. For a 2% leak at 99.9%, the 1-hour window pages after 43 minutes; after the fix the 5-minute window drops within 5 minutes, while the 1-hour window alone would fire for another 17.

**Q3. How do you alert on a service with very little traffic?**

At low volume, one failure in 60 requests is a burn rate of 17. I'd group the service with siblings on the same user journey into one SLO, consider synthetic traffic for a floor of requests, and add a minimum count of bad events to the page condition, such as 10 failures in the long window. A lower SLO or longer window is fine for a non-critical service. Nightly false pages are not.

**Q4. You've inherited 400 alerts a night. What do you do in the first two weeks?**

Export a week of history and group it by rule. Triage each rule: does a user feel it, is it tied to an SLO, does it need a human now? Cause-based rules move to dashboards, long-lead causes become tickets, per-replica rules are aggregated. In parallel, build multi-window, multi-burn-rate rules with runbooks and owners for the two or three key journeys. Then delete aggressively, add a dead man's switch, and start a weekly review where anything that fires twice without needing action is fixed or deleted.

**Q5. Where would you evaluate SLO alerts on Azure?**

Request SLIs in managed Prometheus rule groups: fast, unsampled, cheap long windows through recording rules, and independent of any dashboard. Log search alerts where the SLI only exists in logs, computing both windows in one KQL query with `sum(ItemCount)`, shifted back by the ingestion delay, on tables that stay on the Analytics plan. Grafana alerting for cross-source and non-paging rules. Each rule lives in exactly one engine, all of it in code.

## Check your understanding

1. What's the burn rate when 0.5% of checkouts fail against a 99.9% SLO, and how long would the budget last?

<details><summary>Answer</summary>

0.5% ÷ 0.1% = **5**. The budget lasts 30 days ÷ 5 = **6 days**.

</details>

2. Derive the fast-page threshold for a 99.9% SLO over 30 days.

<details><summary>Answer</summary>

2% of the budget in 1 hour: 0.02 × 720 ÷ 1 = 14.4. As an error rate: 14.4 × 0.001 = 1.44%.

</details>

3. What goes wrong if a burn-rate rule has only a long window? Only a short one?

<details><summary>Answer</summary>

Long only: it keeps firing for up to the length of the window after the fix, so responders doubt a fix that worked. Short only: brief blips that spend almost no budget wake people up.

</details>

4. 2% of payouts start arriving late against a 99.5% SLO. Which rule fires, and after how long?

<details><summary>Answer</summary>

Burn rate 2% ÷ 0.5% = 4. That's below both page thresholds (14.4 and 6), so only the 3-day ticket rule fires, after 72 h ÷ 4 = **18 hours**, when 10% of the month's payouts budget has gone.

</details>

5. `merchant-api` handles 60 requests an hour at night. Why does one failure page, and what are the fixes?

<details><summary>Answer</summary>

One in 60 is 1.7% errors, a burn rate of 17 against 99.9%, above 14.4 in both windows. Group it with sibling services, add synthetic traffic, or require a minimum count of bad events.

</details>

6. Which engine should run the checkout fast-burn page on Azure, and why?

<details><summary>Answer</summary>

Managed Prometheus rule groups: metrics are unsampled and arrive quickly, evaluation runs every minute, recording rules make long windows cheap, and the pages don't depend on Grafana being up.

</details>

## Key takeaways

1. **Page on symptoms measured against an SLO**; put causes on dashboards and long-lead causes in tickets.
2. **Burn rate = error rate ÷ (1 − SLO).** Burn 14.4 spends 2% of a 30-day budget in one hour; derive thresholds from budget fractions, don't memorise them.
3. **Every rule needs two windows**: the long one for precision, the short one (about one twelfth as long) for a fast reset.
4. **Use several burn rates**: fast and slow burns page, slow leaks open a ticket for the owning team.
5. **Low-traffic services need grouping, synthetic traffic or a minimum bad-event count**, or one failed request will wake someone.
6. **Every page is actionable, has a runbook and has an owner**, and a weekly alert review keeps it that way.
7. **Alerts are code.** Generate managed Prometheus rules, log search alerts and Grafana rules from one SLO definition, deploy them with Bicep, and prove they fire before you trust them.

## Sources

- Google: *The Site Reliability Workbook*, chapter 5, [Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/) (including Table 5-8 and the low-traffic discussion), and *Site Reliability Engineering*, chapters on [monitoring distributed systems](https://sre.google/sre-book/monitoring-distributed-systems/) and [being on-call](https://sre.google/sre-book/being-on-call/)
- Microsoft Learn: [Log search alerts overview](https://learn.microsoft.com/azure/azure-monitor/alerts/alerts-types#log-alerts) and [Create or edit a log search alert rule](https://learn.microsoft.com/azure/azure-monitor/alerts/alerts-create-log-alert-rule)
- Microsoft Learn: [Action groups](https://learn.microsoft.com/azure/azure-monitor/alerts/action-groups) and [Alert processing rules](https://learn.microsoft.com/azure/azure-monitor/alerts/alerts-processing-rules)
- Microsoft Learn: [Azure Monitor managed service for Prometheus](https://learn.microsoft.com/azure/azure-monitor/metrics/prometheus-metrics-overview), including its rule groups
- Microsoft Learn: [Azure Managed Grafana overview](https://learn.microsoft.com/azure/managed-grafana/overview) and the [Azure Managed Grafana 12 announcement](https://techcommunity.microsoft.com/blog/azureobservabilityblog/introducing-azure-managed-grafana-12/4500673)
- Microsoft Learn: [Log Analytics table plans](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/logs-table-plans) (Auxiliary tables don't support alerts)
- Microsoft Learn: [Application Insights availability tests](https://learn.microsoft.com/azure/azure-monitor/app/availability)
- Microsoft Tech Community: [General availability of the Azure SRE Agent](https://techcommunity.microsoft.com/blog/appsonazureblog/announcing-general-availability-for-the-azure-sre-agent/4500682)
- Grafana Labs: [Grafana alerting documentation](https://grafana.com/docs/grafana/latest/alerting/)
- Prometheus: [Recording rules](https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/), [Alerting rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/) and [rule naming best practices](https://prometheus.io/docs/practices/rules/)
- OpenTelemetry: [HTTP metrics semantic conventions](https://opentelemetry.io/docs/specs/semconv/http/http-metrics/)
- Kusto: [KQL reference on Microsoft Learn](https://learn.microsoft.com/en-us/kusto/query/)
