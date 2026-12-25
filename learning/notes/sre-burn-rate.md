---
title: Chapter 5 · Multi-window, multi-burn-rate alerting
track: Observability and SRE
date: 2026-12-02
summary: How PulsePay went from 400 ignored alerts a night and a 2% error leak nobody noticed for three days to a handful of actionable pages a week, by alerting on symptoms rather than causes, measuring how fast the error budget burns, pairing a long window with a short one, handling low-traffic services, enforcing owners and runbooks on every page, and implementing it all with Azure Monitor log search alerts, managed Prometheus rules, Grafana alerting and Bicep.
---

A phone lies face down next to a bed. Only for one hour. It has buzzed 151 times since midnight, and nobody needed help. After this chapter, you can build alerts that deserve to wake a person. They use **burn rate**, which is how fast you are using up your allowed failures.

## Learning objectives

After reading this page, you'll be able to:

- Explain why you should alert on symptoms rather than causes
- Calculate a burn rate and its threshold from the error budget
- Choose long and short windows for fast and slow problems
- Handle services that have very little traffic
- Give every page an owner and a runbook

## In short

An alert has one job: to get the right person to do the right thing at the right time. Most alert systems fail at all three, four hundred times a night. Then, on the one night that matters, the real page (an alert that calls a person) is number 287 in a muted channel.

The fix in this chapter is to ask a different question. Do not ask "is something unusual happening inside the system?". Ask **"are users being hurt fast enough that we will break our promise to them?"** That promise is the SLO (service level objective, the target) from [Chapter 4](#sre-slos). The speed of the harm is the **burn rate**.

- **Alert on symptoms, not causes.** Users feel failed checkouts, not CPU at 85%. Symptoms page a person. Causes go on dashboards.
- **Burn rate** is how fast you use the error budget (the failures the SLO allows). It is compared with the steady speed that uses exactly all of it by the end of the SLO window. Burn rate 1 uses the budget in exactly 30 days. Burn rate **14.4** uses **2% of a 30-day budget in 1 hour**, and all of it in about 50 hours.
- **Multi-window.** Each alert checks a **long window** (does this matter?) and a **short window** (is it still happening?). So short spikes do not page, and alerts stop soon after the fix.
- **Multi-burn-rate.** Fast burns page now. Slower burns page with less urgency. Slow leaks open a ticket. Google's SRE workbook gives a standard table for a 99.9% SLO:
  - 14.4 over 1 hour and 5 minutes;
  - 6 over 6 hours and 30 minutes;
  - 1 over 3 days and 6 hours.
- **Low-traffic services** need special care. One failed request out of twenty looks like a disaster as a percentage.
- **Keeping alerts clean is the other half.** Every page has an action, a runbook (written steps) and an owner. A weekly alert review makes sure of this.

You will build the alerts in four ways at PulsePay:

- **Azure Monitor log search alerts** in KQL;
- **Prometheus recording and alert rules** on Azure Monitor managed service for Prometheus;
- **Grafana alerting** in Azure Managed Grafana;
- **Bicep**, to keep the rules in source control.

> 🔗 **Deep dive:** the Services track has the basics of RED, USE (two lists of what to measure) and "page on symptoms". See [Step 8: metrics and alerts that wake the right person](#services-observability/h-step-8-metrics-and-alerts-that-wake-the-right-person).
> The messaging view of paging is in [Page or ticket?](#messaging-operations/h-page-or-ticket). This chapter goes deeper: the maths, the window design, the code and the weekly routine.

## Words you need

| Word | Simple meaning |
|---|---|
| Alert | A message that says something may be wrong |
| Page | An urgent alert that calls a person, even at night |
| Ticket | A task to do in working hours |
| SLO | The target for how well the service must work |
| Error budget | How much failure the SLO allows |
| Burn rate | How fast you are using the error budget |
| Window | The period of time the alert looks at |
| Symptom | What users feel, such as failed checkouts |
| Cause | Something inside the system, such as high CPU |
| Threshold | A fixed limit that starts an alert |
| Runbook | Written steps to follow for an alert |
| On call | The person who must answer pages today |
| Action group | The Azure list of who to notify |
| Noise | Alerts that need no action |

## The 3:00 AM outage

Nobody trusts the alerts any more. The alerts don't know that, so they keep coming.

### Month 3, Tuesday 01:40: the mute button

**Anjali** has been on call since Monday morning. By 01:40 on Tuesday, the `#alerts-prod` Slack channel has posted 151 messages since midnight. She has read the first forty. They say what they always say:

- CPU above 80% on a `checkout-api` pod;
- memory above 75% on a node;
- a `payout-worker` copy restarted;
- the `payouts` queue has more than 500 messages;
- a disk is 81% full.

Each one is true in a narrow way: the number really did cross the line. None of them needs a person.

The screen is a wall of the same red circles and the same words. She scrolls with her thumb, the way you scroll past adverts. "If anything's really on fire," she tells herself, "someone will phone."

Anjali's phone is set to buzz on every message in the channel, because the on-call guide says so. At 01:40 she does what every engineer in her place does in the end. She mutes the channel "for an hour", puts the phone face down, and tells herself she will check it at 02:40.

She falls asleep.

### 03:12: alert number 287

At 03:12 an alert fires that matters. After a planned maintenance event, the connection pool (saved open connections) of `payments-svc` is full of dead connections. So `payments-svc` cannot open connections to its Azure SQL database.

Card authorisations (approvals) start to fail for about one in five checkouts. The alert is called `payments-svc-sql-errors`. It has the same severity, channel, emoji and layout as the 286 CPU and memory alerts before it.

It is message 287 of the night. Nobody sees it.

- At 03:50 a large merchant's operations team phones PulsePay's support line.
- At 03:58 the support agent pages the on-call phone directly. This is the only way that does not go through Slack.
- Anjali wakes, joins, finds the SQL errors in two minutes, and restarts the `payments-svc` pods to clear the pool.
- Checkouts recover at 04:09.

Payments were damaged for 57 minutes. For 46 of those minutes, nobody had noticed yet.

### Thursday 10:30: the merchant email

On Thursday morning **Kavya** forwards an email to the SRE channel. She runs customer messages and the status page. A medium-sized fashion shop writes, politely, that "about one in fifty" of their checkouts has been failing with a general error "since sometime on Monday".

Most shoppers try again and succeed, so sales are only a little lower. But the shop's support inbox is filling up.

**Kiran**, the new SRE lead, runs a query on `AppRequests` for `checkout-api`. The merchant is right, and it is not only them. Since 09:20 on Monday, about **2% of all checkout requests** have failed with a 502.

The cause: a library upgrade in `fraud-svc` changed a default HTTP timeout (waiting limit). Calls that took longer than the new limit were cut off. The shopper saw a gateway error.

The leak ran for **three days**. The old alert for checkout errors said "error rate above 5% for 10 minutes". A 2% leak never crosses 5%. So the alert stayed green, the dashboard stayed mostly green, and 400 other alerts a night kept everyone looking somewhere else.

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
    10.30 : Kavya forwards a merchant email about 1 in 50 failures
    11.05 : Kiran confirms a 2 percent leak since Monday
    11.40 : fraud-svc timeout reverted and errors return to baseline
```

*Two failures with one cause: the alert system measured the wrong things and shouted about all of them equally.*

### How much budget was gone

Before the review, you ask Kiran one question: how much of the checkout error budget did those three days use?

The checkout SLO, agreed in month 2, is **99.9% availability over 30 days**. That gives an error budget of 0.1% of requests. It is the same as **43.2 minutes of total outage** over the month.

- A 2% error rate is twenty times the allowed 0.1%.
- So the leak used budget at **twenty times** the safe speed.
- It lasted 74 hours (Monday 09:20 to Thursday 11:40).
- 20 × 74 / 720 gives roughly **two months of error budget in three days**.
- This does not even count Tuesday's payments incident.

Kiran looks at her own result and calculates it again.

"Two months of budget," she says. "In three days. With a green dashboard."

Nobody had to guess if this mattered. The SLO said it did. The alerts were just not asking the SLO.

### The alert audit

Before the review, **Manoj** exports one week of alert history from Azure Monitor and the old Prometheus Alertmanager. He is the platform engineer who owns AKS, the OpenTelemetry Collector and Grafana. He groups the alerts by rule. An average night (22:00 to 07:00) looks like this:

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

*Only 10 of 400 alerts a night described something a user could feel. Every one of those 10 used a fixed threshold.*

Manoj's notes on the check:

- **Nothing had an owner.** People created rules while debugging and never deleted them. The oldest one pointed to a service that was closed in year one.
- **Nothing had a runbook.** Two rules linked to a wiki page that no longer existed.
- **Everything had the same severity.** "Sev 3" went to the same channel as "Sev 1". This was because both action groups used the same Slack webhook (the address that posts messages).
- **Most alerts were causes.** CPU, memory, restarts and queue depth help you when you look for a problem. Alone, they do not say if anyone is hurt. Autoscaling ([covered in the Kubernetes track](#k8s-autoscaling)) already handled most CPU peaks, but the alerts fired anyway.
- **One alert per copy.** A rule set "per pod" on a deployment with 12 copies made 12 alerts for one problem.

### What the review found

Kiran runs a blameless review (no person is blamed). She starts with what everyone needs to hear: "Anjali did what any of us would have done after 151 useless messages. Muting the channel was the system's failure, not hers." Anjali was afraid of this meeting. She relaxes for the first time that week.

The review finds three things:

1. **The alerts measured the wrong things.** Causes paged people. The few symptom alerts used limits that had no link to any promise to merchants.
2. **The alerts did not know "how bad, how fast".** A 2% leak for three days and a one-minute total outage need very different responses. A fixed threshold cannot tell them apart.
3. **Nobody owned the alerts.** Nobody reviewed them, so noise only grew.

**Divya**, Head of Product, asks: "Will fixing this slow releases down?" No, the opposite. Good SLO alerts tell you quickly when a release hurts users. This safety net lets you release more often.

**Pankaj**, Head of Operations, asks: "Will we miss things if you delete 390 alerts?" You already miss things. There was a three-day leak and a 46-minute wait for a page. The new system will page less and miss less.

**Vikram**, the CTO, gives you six weeks and one target: "Every page means a human must act now. Prove it."

### The design goal for month 3

You write the goal on the whiteboard in one sentence. It becomes the test for every rule:

> **Page a human only when the checkout or payouts error budget is being spent fast enough that waiting until morning would break the SLO. Ticket the slow leaks. Put everything else on a dashboard.**

The rest of this chapter shows how that sentence becomes maths, rules and a routine.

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

*Every old rule went through this check in week 1 of the rebuild. Most ended up on a dashboard, a few became tickets, and the pages were built again from nothing.*

For example, "CPU over 80 percent" fails at the first question. No shopper has ever felt a busy CPU on a pod that still answers in time.

## How it works under the hood

Start with a smoke alarm. From there, the way goes over the error budget, its speed and two windows to the habits that keep the phone quiet.

> [!IMPORTANT]
> Page a person only for symptoms that hurt users, measured against an SLO. Put causes on dashboards or in tickets.

### Symptoms vs causes

Think of a smoke alarm. It does not know about wiring, toasters or candles. It knows one thing that matters to people in the house: there is smoke.

It detects a **symptom**. You do not put a separate alarm on every socket that might get too hot, because most hot sockets never cause a fire. A house with forty alarms that ring every time the kettle boils is a house where people remove the batteries.

PulsePay's old alerts were forty socket alarms. Each watched a possible cause: CPU, memory, restarts, queue depth, disk. Most causes never hurt users, because the system handles them. When one does, it shows as a **symptom** where users meet the system: failed requests, slow requests, payouts that do not finish.

So the rule is:

- **Symptoms page.** Measure them where the user is (the API gateway, the `checkout-api` server span, the payout completion event). Express them as an SLI (a measure of user experience) against an SLO.
- **Causes explain.** They live on dashboards and in queries that you use after a symptom page fires. Some causes give a long warning (a certificate that expires in 14 days, a disk that fills in 5 days). They become **tickets**, because they need action this week, not tonight.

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

*Many causes, few symptoms. Page on the narrow top. Use the wide bottom to find the problem.*

There is a second benefit. Nobody had written an alert for "a library upgrade changed the HTTP timeout in fraud-svc", and nobody ever would. A symptom alert on checkout errors catches that cause and every other cause, because they all end in a failed checkout.

> **Aha!** A cause-based alert only catches the failures you imagined when you wrote it. A symptom-based alert also catches the ones you did not imagine. Nobody imagined the 2% leak.

**In plain English:** page people about what customers experience (failed or slow checkouts, late payouts). After the page, use the inside numbers (CPU, memory, queue depth) to find out why.

But a smoke alarm only knows "smoke" or "no smoke". A good symptom alert also knows **how much** and **how fast**. The rest of this chapter is about that.

**A worked example: what happened to the 400.** This is the week-1 sorting of an average night's alerts:

| Old alert (per night) | Symptom or cause? | New home |
|---|---|---|
| CPU over 80% per pod (118) and memory over 75% (52) | Cause | Dashboard; autoscaling already handles it |
| Pod restarted (64) and probe flapping (27) | Cause | Dashboard; a ticket if one pod restarts all night |
| Same alert per replica (55) | Duplication | Aggregated by service, then re-triaged |
| Queue length over a fixed number (41) | Cause | Replaced by the payouts completion SLO |
| Disk over 80% (19) and certificates (14) | Long-lead causes | Tickets with a days-until-full or days-until-expiry rule |
| User-facing error thresholds (10) | Symptom | Rebuilt as burn-rate pages |

> **Boundary check:** "symptoms only" is a rule for pages, not for everything you collect. Some causes should page, because the symptom would come too late to act. Examples: a certificate that expires in two hours, or the alert system itself going silent. Keep that list short, and explain every entry in the weekly review.

**Edge cases and exceptions:**

- **Symptoms you cannot see.** A payout that the bank never confirms looks "completed" to PulsePay's own SLI. A few cause alerts that watch results outside your system (like the bank-acknowledgement alert in [Chapter 6](#sre-azure-monitor)) are worth keeping.
- **Symptoms that move.** If a client retries and succeeds, the user may not notice the first failure. Decide in the SLI definition if you measure attempts or final results, and write it down.

### The error budget, in minutes and in requests

[Chapter 4](#sre-slos) built the SLOs, so here is a short reminder. PulsePay's checkout SLO is **99.9% of checkout requests succeed over a rolling 30 days** (always the last 30 days). The **error budget** is the rest: 0.1% of requests may fail.

You can describe this budget in two ways, and both help:

| View | Calculation | Checkout at 99.9% |
|---|---|---|
| Time | 30 days × 24 h × 60 min × 0.001 | **43.2 minutes** of total outage |
| Events | requests in 30 days × 0.001 | 1 in every 1,000 requests; at an illustrative 30 million checkouts a month, **30,000 failed requests** |

The time view is for leaders. Burn-rate alerts use the event view, because a partial failure uses budget without any "minutes of outage".

**In plain English:** the error budget is the number of failures the SLO allows this month. Spend it on releases and experiments, or lose it to incidents, but do not spend more than you have.

**The everyday analogy:** a monthly mobile data plan. You can watch videos on the train or download a game. The plan does not care how you use it, only if you run out before the month ends. But a data plan resets on a fixed date. A rolling 30-day budget comes back slowly, as old failures leave the window.

**A worked example: Tuesday's SQL incident, seen two ways** (illustrative traffic). One in five checkouts failed for 57 minutes.

- **Time view:**
  - 57 minutes × 20% failing = 11.4 "full-outage minutes".
  - 11.4 ÷ 43.2 = **26% of the budget**.
- **Event view:** at 03:00, checkout traffic is far below the monthly average. If night traffic is a third of the average, the failed requests are about **9% of the budget**.

It is the same incident, with very different numbers. The event view matches what merchants felt, and the alerts use it.

> **Boundary check:** an error budget only means something if the SLO does. A target may be chosen to look good and not to match what merchants notice. Then the budget never runs out (and alerts never fire), or it is always empty (and alerts never stop). Chapter 4 settles this.

**Edge cases and exceptions:**

- **Quiet months.** In a month with half the usual traffic, 0.1% is half as many requests. A fixed number of failures (one bad batch) uses a bigger part of the budget.
- **Failures you excluded.** Requests rejected for a good reason (a declined card, a validation error) do not use budget. If you count them as failures, every busy sales day looks like an incident.

### Burn rate: the speedometer for your budget

A car has a fuel gauge, and many also show how fast fuel is being used right now. The gauge tells you how much fuel is left. The other display tells you how fast it is going down.

On a long trip, a half-empty tank does not worry you. You worry if the display says you will run out 50 miles before the next fuel station.

The error budget is the fuel tank. **Burn rate** is the speed-of-use display.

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

"Budget lasts" is just the SLO window divided by the burn rate:

- 30 days ÷ 14.4 = 2.08 days, or 50 hours.

**In plain English:** burn rate shows how many times faster than "normal" you are failing. 1 means you will use the budget exactly by the end of the window. 10 means ten times faster.

But a car's display reacts at once. A burn rate is always measured over a window, so it is behind reality by the length of that window. That delay is why the next sections use two windows.

**A worked example: Tuesday at 03:12.**

- 20% of checkouts fail, and 0.1% is allowed. That is a burn rate of **200**.
- At that speed, the whole 30-day budget lasts 720 hours ÷ 200 = **3.6 hours**.

Even with low night traffic, you should not find this at the morning meeting.

> **Boundary check:** a burn rate does not say **how many** users are hurt. It only says how fast the budget goes compared with the SLO. A burn rate of 20 on a service with 50 requests an hour is one failure. On checkout at noon it is thousands. Read it together with the request count.

**Edge cases and exceptions:**

- **The highest burn rate.** At 100% errors, the burn rate is 1 ÷ (1 − SLO): 1,000 for 99.9%. It cannot go higher, so a chart that stops at 1,000 is not broken.
- **Zero traffic.** With no requests, the error rate is unknown, not zero. Queries must handle division by zero. A separate "no traffic" rule must catch the silence.

### The maths, worked through: why 14.4 means 2% in an hour

This is the basic formula. Over any window of length *w*, the part of the **whole 30-day budget** that you use is:

> **budget consumed** = burn rate × (*w* ÷ SLO period)

Put in a burn rate of 14.4 and a 1-hour window, with a 30-day (720-hour) period:

> 14.4 × (1 ÷ 720) = 0.02 = **2% of the monthly budget in one hour**

Turn the formula round, and you get the threshold for any part of the budget you choose:

> **burn-rate threshold** = budget fraction × (SLO period ÷ window)

| You want to page when… | Calculation | Threshold |
|---|---|---|
| 2% of budget is gone in 1 hour | 0.02 × 720 ÷ 1 | **14.4** |
| 5% of budget is gone in 6 hours | 0.05 × 720 ÷ 6 | **6** |
| 10% of budget is gone in 3 days | 0.10 × 720 ÷ 72 | **1** |

The query compares error rates, so turn the burn-rate threshold into an error rate. Multiply by the allowed error rate:

> **error-rate threshold** = burn-rate threshold × (1 − SLO)

For checkout at 99.9%:

- 14.4 × 0.001 = **1.44%** errors over the last hour.

For payouts at 99.5%:

- 14.4 × 0.005 = **7.2%** failures over the last hour.

The burn rate and the 2% of budget are the same. The raw thresholds differ, because the payouts SLO allows more failures.

Why 2% in an hour? At that speed the budget is gone in about two days. So waiting until Monday could break the SLO. This is a choice; you could pick 1% or 3%. What matters is that the number comes from the budget, not from a feeling of "too many errors".

> **Interview tip:** if someone asks "where does 14.4 come from?", do not just repeat it. Work it out in one line: 2% of a 30-day budget in one hour is 0.02 × 720 hours ÷ 1 hour = 14.4. Interviewers want to see that you know the number is a choice taken from a part of the budget, not a magic number.

**In plain English:** choose how much of the month's budget you accept to lose before someone is woken, and over what window. One multiplication then gives the threshold.

> **Boundary check:** the values 14.4, 6 and 1 assume a 30-day window. If you change the period, the thresholds change. With a 28-day window, 2% in an hour is 0.02 × 672 = **13.44**. Copying Google's numbers to a different period quietly changes what your alerts mean.

**Edge cases and exceptions:**

- **Very strict SLOs.** At 99.99%, the fast page fires at 14.4 × 0.0001 = 0.144% errors. Normal noise (a few clients that disconnect) can reach that in a quiet hour. The SLI must leave out anything that is not a real failure.
- **Loose SLOs.** At 95%, 14.4 × 5% = 72% errors. The fast page would fire only when nearly everything fails. For a loose SLO, a lower burn rate on the fast page is sensible.

> **Mini-challenge:** the SLO for the `merchant-api` group is 99.5% over 28 days. The team wants a page when 3% of the budget is gone in 1 hour. What burn-rate threshold and error-rate threshold go in the rule?
>
> <details><summary>Answer</summary>
>
> Burn-rate threshold:
>
> - 0.03 × 672 ÷ 1 = **20.16**.
>
> Error-rate threshold:
>
> - 20.16 × 0.005 = **10.08%** of requests failing over the hour.
>
> At that speed the budget lasts 672 ÷ 20.16, about 33 hours.
>
> </details>

### Four naive alerts, and why each one fails

The SRE workbook looks at several designs before it arrives at multi-window, multi-burn-rate. Every team builds at least one of the broken ones again. Judge each design on four points:

- **Precision:** when it fires, is it a real and important problem?
- **Recall:** does it fire for every important problem?
- **Detection time:** how long is it from the start of the problem to the page?
- **Reset time:** how long does it keep firing after the problem is fixed?

| Design | Example | Precision | Recall | Detection | Reset | Verdict |
|---|---|---|---|---|---|---|
| Static error threshold | Error rate over 5% for 10 min | Fair | **Poor**: missed the 2% leak entirely | Fast for big failures | Fast | PulsePay's old rule |
| Error rate over the SLO rate, short window | Error rate over 0.1% for 10 min | **Poor**: a 10-minute blip spends only 0.02% of the budget but still pages | Good | Fast | Fast | Floods on-call |
| Burn rate, long window only | Burn rate over 14.4 over 1 h | Good | Good for fast burns | Fair | **Poor**: keeps firing for up to an hour after the fix | Confusing "is it still broken?" |
| Budget exhausted | Alert when the 30-day budget hits zero | Good | Good | **Terrible**: you find out after the promise is broken | Days | A report, not an alert |
| **Multi-window, multi-burn-rate** | 14.4 over 1 h **and** 5 m; 6 over 6 h **and** 30 m; 1 over 3 d **and** 6 h | Good | Good | Good | **Fast** | The target |

The final design keeps the good precision of the long window. It adds more than one burn rate (to catch slow leaks without paging). It also adds a short window to each rule (to fix the reset problem).

**In plain English:** every simple alert design fails on at least one of four things. It misses real problems, it fires for tiny ones, it is slow to notice, or it keeps ringing after the fix.

**The everyday analogy:** four burglar alarms.

- One rings only if the door is kicked in (it misses the open window).
- One rings every time the cat walks past.
- One rings an hour after the burglar has left.
- One sends a letter at the end of the month that lists what was stolen.

You want the alarm that rings soon for a real break-in, and stops when the house is safe.

> **Boundary check:** multi-window, multi-burn-rate is the best general design, but it has gaps. By design, it misses a problem that never uses 2%, 5% or 10% of the budget. It also still pages for a short, sharp outage that ended five minutes ago (see the Watch out! below). These are trade-offs that you choose, not bugs.

> **Mini-challenge:** someone wants to keep the old "error rate over 5% for 10 minutes" rule next to the new burn-rate rules, "just in case". Is there a case where it fires and the fast-burn page does not?
>
> <details><summary>Answer</summary>
>
> Yes, for a short burst between 5% and about 8%. Take 6% errors for 11 minutes:
>
> - The old rule fires.
> - The 1-hour window averages 6% × 11 ÷ 60 = 1.1%. This is below 1.44%, so the fast page stays quiet.
> - The burst used 60 × 11 ÷ 43,200, about **1.5%** of the month's budget. The new design chooses not to wake anyone for that.
>
> For any lasting problem of 5% or more, the fast page fires too, within about 17 minutes at worst (60 × 14.4 ÷ 50). For a big failure it fires first (under 2 minutes at 50% errors). So the old rule only adds pages that the new design chose not to send, plus copies. Delete it.
>
> </details>

### Why you need both a long and a short window

The long window answers **"does this matter?"** The short window answers **"is it still happening?"** An alert fires only when **both** are above the threshold.

Now replay three cases against the fast-burn page. It has burn rate 14.4, a long window of 1 hour and a short window of 5 minutes. So the error-rate threshold is 1.44%.

**Case A: the month-3 leak again.** At 09:20 on Monday the error rate jumps from near zero to 2% and stays there.

- The **5-minute window** reaches 2% by 09:25. The short window is above 1.44%.
- The **1-hour window** rises slowly. After *t* minutes its average is 2% × *t* ÷ 60. It passes 1.44% when *t* = 43.2 minutes, at about **10:03**. Now both windows are above the threshold, so the page fires.
- At 10:03, 2% of the monthly budget has been used. This is not luck; it is what the rule means.
- The on-call engineer undoes the `fraud-svc` change at 10:40. The **5-minute window** drops below 1.44% by 10:45. The alert **resolves (stops) at 10:45**, although the 1-hour window stays high until about 10:57.

**Case B: a 30-second spike.** At 14:00 a pod is killed during a deploy, and 100% of requests to it fail for 30 seconds.

- The **5-minute window** jumps well above 1.44%.
- The **1-hour window** averages 100% × 0.5 ÷ 60 = 0.83%, which is **below** 1.44%.
- **No page.** The spike used about 1.2% of the monthly budget (0.5 of 43.2 minutes). It shows on the SLO dashboard and in the weekly review, but nobody is woken.

**Case C: the long window alone.** In case A, a rule with only the 1-hour window would keep firing until 10:57. That is seventeen minutes after the fix. The engineer starts to doubt a fix that worked. This is the reset problem.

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

*The page fires when the slower long window agrees with the short one. It stops as soon as the fast short window drops, about five minutes after the fix.*

Google's simple rule is to make the short window **one twelfth** of the long one. So 1 hour goes with 5 minutes, 6 hours with 30 minutes, 3 days with 6 hours. That is long enough to smooth out single requests, and short enough to reset quickly.

**In plain English:** one window asks "has enough gone wrong to matter?". The other asks "is it still going wrong right now?". Page only when both say yes.

**The everyday analogy:** a family doctor deciding whether to send you to hospital. "You've had a high temperature for most of the last three days" (long window) and "your temperature is still high this minute" (short window). Three days of fever that ended an hour ago: go home and rest. A high reading this minute after three normal days: probably a hot bath.

> **Boundary check:** the twelve-to-one ratio is a simple rule. A short window may be too short for the traffic (5 minutes on a service with 20 requests in 5 minutes). Then single failures flip it, and the alert keeps switching on and off (flaps). Make the window longer, or use the low-traffic options below.

**Edge cases and exceptions:**

- **Failures that come and go.** Errors may appear and disappear every few minutes. The short window can dip below the threshold just when the long one crosses it. A `for` duration (the condition must hold this long) of one or two checks stops the page from flapping. Auto-resolve after a few clean minutes also helps. Together, this stops the page from flapping.
- **Rolling deployments.** A rollout that fails pod by pod gives a rising staircase, not one step. The long window still crosses when 2% of the budget is gone, which is the point. The detection-time table assumes a single step, so expect the page a little later than it says.

> **Watch out!** Because of the short window, an outage that has already ended can still page for a short time.
>
> - A two-minute total outage uses 4.6% of the budget.
> - It pushes the 1-hour window above 1.44%.
> - The 5-minute window still contains it for up to five minutes afterwards.
> - The page fires and resolves within minutes.
>
> That is acceptable. Using nearly 5% of the month in two minutes deserves a person looking at it the next morning, and the runbook says so. If it bothers you, add a short `for` duration of one or two checks.

### Multiple burn rates: page fast, page slow, ticket the leak

One burn rate is not enough, because problems arrive at different speeds.

- A **fast burn** (a bad deploy, a dependency outage) needs a page within minutes.
- A **medium burn** will empty the budget in days. Examples: a partial failure on one card network, or a slow memory leak that causes timeouts. It still deserves a page, but the long window can be longer, so there are fewer false alarms.
- A **slow leak** (burn rate 1 to 3) will not break the SLO tonight, but it will by the end of the month. Nobody should be woken for it. Somebody should own it by lunchtime.

This is Google's table for a 99.9% SLO. PulsePay uses it as its default:

| Response | Long window | Short window | Burn rate | Budget consumed |
|---|---|---|---|---|
| Page | 1 h | 5 m | 14.4 | 2% |
| Page | 6 h | 30 m | 6 | 5% |
| Ticket | 3 d | 6 h | 1 | 10% |

Source: The Site Reliability Workbook, "Alerting on SLOs", Table 5-8.

For the payouts SLO (99.5% within 15 minutes), the same burn rates give failure-rate thresholds of 7.2%, 3% and 0.5%.

**The payouts slow leak.** In week 2 of the rebuild, a change in `payout-worker` has a bug in its retry wait. Now 2% of payouts to one EU bank take longer than 15 minutes.

- The allowed rate is 0.5%, so this is a burn rate of **4**.
- The fast page (14.4) and the slow page (6) stay quiet, as they should.
- The 3-day ticket rule fires when the 3-day window passes burn rate 1. Starting from zero, that takes 72 h ÷ 4 = **18 hours**.
- By then, 10% of the month's payouts budget is gone.

The ticket arrives in the payments team's queue on Wednesday morning. **Amit** takes it, and the fix is released that afternoon. Nobody was woken. The leak cost a tenth of the budget, not most of it.

**In plain English:** match how urgent the response is to how fast the damage grows. Fast damage wakes someone now. Slower damage wakes someone with less hurry. A slow leak becomes a job for the team's working day.

**The everyday analogy:** sorting patients at a hospital (triage). A heart that has stopped goes straight to emergency care. A broken wrist waits in the small-injuries line. A cough that will not go away gets a doctor's visit next week. All three are real problems. If you treated them all like a stopped heart, the emergency team would be exhausted by lunchtime.

> **Boundary check:** three levels is a default, not a rule you must follow. A service with no night users might drop the 6-hour page and rely on the ticket. A payments service with expensive legal results might add a fourth, faster level. Each level you add is a rule to maintain and a page someone must answer.

**Edge cases and exceptions:**

- **Two rules fire at once.** A big incident sets off both the fast and the slow page. Send them to the same incident, grouped by the `slo` label. Then the on-call engineer gets one notification, not two.
- **Tickets during an outage.** The 3-day ticket rule also fires after a big incident, because the incident used more than 10% of the budget. Close it with a link to the incident. Do not leave a copy in the task list.

### Detection time, from first principles

Take a problem that starts suddenly at burn rate *B* when everything was quiet before. Each rule's long window passes its threshold after:

> **detection time** = long window × (threshold ÷ *B*)

(This is true only if *B* is above the threshold. Below it, the rule never fires.)

| Burn rate *B* | Error rate at 99.9% | Fast page, 1 h at 14.4 | Slow page, 6 h at 6 | Ticket, 3 d at 1 |
|---|---|---|---|---|
| 1,000 (total outage) | 100% | about 1 min | about 2 min | about 4 min |
| 100 | 10% | 8.6 min | 22 min | 43 min |
| 20 (the leak) | 2% | **43 min** | 108 min | 3.6 h |
| 8 | 0.8% | never | 4.5 h | 9 h |
| 4 | 0.4% | never | never | **18 h** |
| 1.5 | 0.15% | never | never | 48 h |

Every rule fires when its window has used its share of the budget (2%, 5% or 10%), at any burn rate. The worse the problem, the faster the page. In real life, add the check interval and the data delay to these numbers.

"43 minutes for the leak?" asks Pankaj. "That's slow."

"Last time, we needed three days," says Kiran. "And for a total outage, it's about one minute. The bigger the fire, the faster the bell."

**In plain English:** the worse the problem, the sooner the alert fires, and you can calculate exactly how soon.

**A worked example: how long it really takes to detect the leak.** The table says 43 minutes for burn rate 20 on the fast page. In production, add the pipeline:

| Step | Prometheus rule | Log search alert |
|---|---|---|
| Long window crosses the threshold | 43.2 min | 43.2 min |
| Data arrives in the store | under a minute (scrape interval) | a few minutes of ingestion delay (measure yours) |
| Rule evaluates | up to 1 min (`interval: 1m`) | up to 5 min (`PT5M`) |
| `for` duration | 2 min | none |
| Total, roughly | **46 to 47 min** | **50 min or more** |

That is why the fast page for request SLIs runs in Prometheus.

> **Boundary check:** the formula assumes a sudden start from a clean state. If the service already had some errors, the long window passes sooner. If traffic drops at night, the same error rate uses less budget in events. The rule takes the same time, but it matters less.

### Latency SLOs burn too

The checkout latency SLO is "p99 under 800 ms". You cannot set a burn-rate alert on a percentile directly, because you cannot add percentiles across windows. The usual method is to write it as a ratio: **99% of checkout requests finish in under 800 ms over 30 days**.

Now every request is either **good** (fast) or **bad** (slow). The budget is 1% slow requests, and the same table works:

- Fast page: more than 14.4% of requests slower than 800 ms over 1 hour and 5 minutes.
- Slow page: more than 6% over 6 hours and 30 minutes.
- Ticket: more than 1% over 3 days and 6 hours.

You measure "slower than 800 ms" with a histogram bucket edge at 0.8 seconds (Prometheus) or a simple `DurationMs > 800` filter (KQL). Put a bucket edge exactly on your SLO threshold. Otherwise your SLI is a guess.

**In plain English:** change "p99 under 800 ms" into "99% of requests are fast". Then every request is good or bad, and the same budget maths works.

**The everyday analogy:** a train company's on-time figure. "95% of trains arrive within five minutes of the timetable" can be counted train by train and added up over days. "The 95th percentile delay was four minutes" cannot be added up over days at all.

**A worked example: the missing bucket.**

- Before the rebuild, `checkout-api` had default buckets with edges at 0.75 s and 1 s, and none at 0.8 s.
- A request that took 0.9 s was in the "0.75 to 1 s" bucket.
- So any "slower than 800 ms" estimate had to guess where in the bucket it fell.
- With 3% of requests in that bucket, the estimate could be wrong by up to 3 percentage points. That is more than the whole 1% budget.

Adding a 0.8 s edge made the count exact.

> **Boundary check:** a latency SLI measured at the server misses time spent in other places: DNS, TLS, Front Door, the browser. It is still the right thing to alert on, because your team controls it. But do not promise merchants a number that their own measurements will never match.

**Edge cases and exceptions:**

- **Timeouts are both slow and failed.** A request that times out at 10 seconds is an error and also slow. Decide which SLI counts it (usually both), so the dashboards agree.
- **Fast failures.** A request that fails in 5 ms makes the latency SLI look better. Always read latency and availability together.

### Low-traffic services

Burn-rate alerts assume there is enough traffic for percentages to mean something.

- At night, `merchant-api` handles about 60 requests an hour. (Merchants use it to manage refunds, settings and payout schedules.)
- One failed request in that hour is 1.7% errors. That is a burn rate of 17 against a 99.9% SLO.
- Both windows are above the threshold. **One failed request pages a person.**

The SRE workbook lists several ways to fix this, and PulsePay uses three of them:

1. **Synthetic (test) traffic.** Application Insights standard availability tests (or a small probe job) call `merchant-api` every minute from several places. This gives a minimum amount of traffic. The cost: you are now partly measuring the probe, not real merchants.
2. **Group services.** `merchant-api`, the backend of the merchant dashboard and the reporting API share one **merchant experience** SLO. Together they have enough traffic for percentages to work. For a merchant, a failure in any of them is the same symptom.
3. **Require a minimum number of bad events.** The rule fires only if the burn-rate condition is true **and** at least 10 requests failed in the long window.

You may also lower the SLO or make the windows longer, when the service really is not critical.

**In plain English:** when traffic is very small, one failure is a big percentage. You need more traffic, a bigger group, or a rule that also asks "how many failures, as a plain count?".

**The everyday analogy:** a survey at a village shop. If three people answered and one was unhappy, "33% not satisfied" sounds terrible and means almost nothing. Ask more people, join the village with the next town, or wait until at least ten people have complained.

> **Boundary check:** synthetic traffic only proves that the probe's path works, not that real merchants are happy. A probe that only calls `GET /v1/settings` will not see that refunds are failing. Probe the journeys that matter. Keep probe requests out of the SLI for real users, so they do not water it down.

**Edge cases and exceptions:**

- **A group can hide a dead service.** In a group SLO, a small member can fail completely and hardly change the total rate. Add a ticket rule for each member: "zero successful requests in 30 minutes".
- **Day and night traffic.** A service can be busy at noon and quiet at 03:00. The minimum-count rule handles both, so you do not need two sets of rules.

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

*Choose the first option that fits. The minimum-count rule is the backup that always works, and it costs one more line in the query.*

> **Mini-challenge:** `notification-worker` sends about 200 webhook notifications an hour at night and has a 99.5% SLO. With a minimum of 10 bad events, what is the smallest error rate that can fire the fast page at night?
>
> <details><summary>Answer</summary>
>
> The fast page needs a 1-hour error rate above 14.4 × 0.5% = 7.2%. That is about 15 failures out of 200.
>
> The minimum of 10 bad events is lower than that. So the burn-rate threshold is the one that decides: about 15 failures in an hour, or 7.2%. The minimum-count rule only matters when traffic drops below about 140 an hour (10 ÷ 0.072).
>
> </details>

### Alert hygiene: actionable, runbook, owner

Maths gives you good conditions. Hygiene (good habits) makes sure the page actually helps. PulsePay has three rules that must be met by any alert that pages a person:

1. **Actionable.** A person must do something now that a machine cannot. If the right answer is "wait and see", it is not a page. If the right answer is always the same command, run the command automatically. For example, nobody should get up at 03:00 to type a line that a script can type.
2. **Runbook.** Every page has a link to a runbook. It says what the alert means, how to check it, what to try first and when to ask for more help. No runbook, no page. A page without a runbook is a puzzle delivered at 3 AM.
3. **Owner.** Every rule has a label for the team that owns it, and that team gets the page. "Platform" is not a default owner for application symptoms.

A few more rules come from these three:

- **One alert per symptom, not per copy.** Add up by service, not by pod. For example, one problem on 12 copies is one alert, not 12.
- **Severity decides where it goes.** Pages go to the on-call phone. Tickets go to the team's task list. Nothing goes only to a shared Slack channel.
- **Every alert links to its dashboard**, already filtered to the service and time range.
- **Alerts are code.** Rules are stored in a repository, change through pull requests, and are released by the pipeline. A rule made in the portal at 2 AM during an incident gets a pull request the next morning, or it is deleted.

**In plain English:** a page should tell the right person what is wrong, why it matters and what to do first. If it cannot, it is not ready to wake anyone.

**The everyday analogy:** the call card used by firefighters. It says where the fire is, what kind of building it is, where the water points are and who to call next. Nobody at the station has to work that out from nothing at 3 AM.

**A worked example: alert 287, written again.**

| | Month 3 | Month 4 |
|---|---|---|
| Name | `payments-svc-sql-errors` | `checkout-availability-fast-burn` |
| Condition | Any SQL error count over a threshold | Checkout errors above 1.44% over 1 h and 5 m |
| Owner | None | team-checkout, with payments as the first suspect in the runbook |
| Destination | `#alerts-prod`, muted | The checkout on-call phone |
| Runbook | None | Confirm, roll back recent deploys, check the dependency panel |
| What Anjali would have seen | Message 287 of 400 | The only page of the night |

> **Boundary check:** a runbook makes the first ten minutes predictable. It does not replace thinking. Runbooks get old as services change. So the weekly review asks about every page: "did the runbook help?" If the answer is "no", it creates a task with an owner.

**Edge cases and exceptions:**

- **Shared dependencies.** If Azure SQL fails, checkout and payouts both page. Send both to the same incident. Make sure the runbooks point to the shared dependency panel, so each team does not investigate alone.
- **Owners who leave.** A team label is better than a person's name, but teams also change. The pipeline should reject any rule whose `team` label does not match a team in the on-call tool.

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

*Only the top-right box wakes a person. Top-left becomes a ticket. Bottom-right becomes automation. Bottom-left is deleted or moved to a dashboard.*

### The life of an alert

Most alert systems, whatever the product, have the same life cycle. Knowing it helps you understand `for` durations, auto-resolve and silences.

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

*Burn-rate rules usually need only a short `for` period, because the long window already smooths the data.*

In Prometheus the states are `inactive`, `pending` and `firing`. In Azure Monitor, alerts have a **monitor condition** (fired or resolved). They also have a separate **alert state** that people set (new, acknowledged, closed). Alert processing rules stop notifications during planned maintenance.

"I've pressed acknowledge," says Anjali. "So now it's resolved?"

"No," says Manoj. "Now the alert knows that you're awake. It's resolved when the errors stop."

**In plain English:** an alert moves through a few states (waiting, firing, acknowledged, resolved). The settings for these moves decide if it flaps, stays too long or goes quiet at the wrong time.

> **Boundary check:** a suppression window (a quiet period) hides notifications. It does not stop the budget from being used. If planned maintenance hurts users, the budget still pays, and the weekly review should see it. Suppress only what you planned, and only for as long as you planned.

**Edge cases and exceptions:**

- **Acknowledged but forgotten.** An alert that someone accepted but that never resolves can stay for days. Make the paging tool notify again after a set time.
- **Auto-resolve too fast.** If `timeToResolve` is shorter than the short window, the alert can resolve and fire again many times during an on-and-off problem. Keep the resolve delay at least as long as the short window.

### Surviving an alert storm: suppress and group

An alert storm is hundreds of alerts from one cause, arriving together. The danger is that a second, separate problem hides among them.

Suppose PulsePay's payments database slows, and every service that uses it starts paging. Don't mute everything. The incident commander should ask one person to handle the noise.

- Block only alerts that are known effects of the declared cause.
- Limit the block by service and symptom.
- Give it an end time, so it can't be forgotten.
- Keep user-facing SLO alerts and all unrelated alerts on.
- Write in the incident channel what was blocked.

Afterwards, fix why one fault made so many pages. **Grouping** puts related alerts into one notification, for example by incident or dependency. **Inhibition** holds back symptom alerts while the alert for their cause is firing. Prometheus Alertmanager offers it, while other tools have their own suppression rules. Page on what users feel, and send cause alerts to dashboards or tickets.

Replay the same failure in a test. You should get a few pages, and an unrelated fault that you add should still page. Review the rules each month, so old blocks don't hide new faults.

### The alert review ritual

Alerts go bad over time. Services change, traffic grows, owners move to other teams. Without a fixed routine, the 400 alerts come back within a year. PulsePay's routine is the **weekly alert review**: 30 minutes, every Monday at 11:00, led by Kiran.

The on-call engineer who is finishing and the one who is starting both attend, plus an owner for every rule that fired. The agenda:

1. **Read the numbers.** Pages, pages outside working hours, percentage that needed action, time to acknowledge, slow-burn tickets.
2. **Go through every page.** Was it real, did you need to act, did the runbook help?
3. **Decide what happens to each rule.** Keep, adjust, move down to a ticket or dashboard, or delete, with an owner and a date.
4. **Check the budget.** Budget used with no pages means the rules are too loose. Many pages while the budget is healthy means they are too strict.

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

*The one strict rule: an alert that fires twice with no action needed is fixed or deleted that week. No exceptions for "it might be useful one day".*

The number Kiran shows on the wall is **pages per on-call week**. The target is fewer than ten and the hope is fewer than five (PulsePay's own numbers).
The Google SRE book says the same in general terms. On-call can only last when there are few incidents per shift. Then each one gets a proper investigation and follow-up.

The second number is **percentage of pages that needed action**, with a target of over 90%.

**In plain English:** once a week, look at every page and ticket, decide which rules were worth it, and fix or delete the others.

**The everyday analogy:** cleaning out the fridge every Sunday. Skip it for a month and you no longer know what is inside, and nobody wants to open the door.

**A worked example: the week 5 review, in five minutes.** There were four pages that week.

- Two were the slow-burn page for a partial outage at a card network. They were real, someone acted and the runbook helped. Keep.
- One was the payouts fast page during a planned bank maintenance that nobody had suppressed. Add the bank's calendar to the maintenance process.
- One was `MerchantExperienceFastBurn` on a night with 40 requests. The minimum-count rule was not released yet. Fix by Wednesday, owner team-merchant.

> **Boundary check:** the review only sees alerts that fired. It cannot see a rule that should have fired and did not (the month-3 leak). That is why the review also checks budget used with no pages, and why every new rule is proven in staging (a test environment).

## Boundaries, trade-offs and anti-patterns

Burn-rate alerts need two things: an SLO and enough traffic. Where one of them is missing, the method makes noise again.

### When to use it

- **Every user-facing service with an SLO and steady traffic.** At PulsePay this means `checkout-api` (availability and latency). It also means `payments-svc` through the checkout SLO, and `payout-worker` through the payouts completion SLO.
- **SLIs based on events, not only HTTP.** "Payout completed within 15 minutes" is a good event or a bad event, so it uses budget like any request. The same works for data freshness SLOs (the Data Engineering track's [data contracts and quality](#de-quality-governance) chapter covers freshness SLIs). It also works for quality SLOs on AI model features ([telemetry and drift](#llmops-telemetry) in the LLMOps track).
- **Whenever Product and Operations argue about release risk.** A burn-rate page linked to the budget gives both sides the same signal within an hour.

### When NOT to use it

- **Burn-rate rules for each merchant.** PulsePay has tens of thousands of merchants. One rule per merchant creates a huge number of series (high cardinality): thousands of time series and checks. And it's noisy. For example, a small shop has one checkout all night, it fails, and a person wakes up. Put merchant error rates on a dashboard panel of the top N. If contracts require it, watch large merchants with one group SLO, "top 50 merchants by volume".
- **Five nines on a service that cannot respond in seconds.** At 99.999% over 30 days, the whole budget is about **26 seconds**. Even the fast page would need to fire, wake a person and release a fix within half a minute. That is not alerting; it is automation. If you truly need that reliability, you need automatic failover, and the alert becomes "failover happened". For everyone else, 99.999% is far too much. It gives either constant pages or a budget that is always empty.
- **Internal parts with no users of their own.** A queue consumer, a cache, a sidecar (helper container). Their failures show as symptoms on the user-facing SLO. Give them dashboards and capacity tickets, not their own pages.
- **SLO dashboards that only look good.** A green "99.97% this month" tile on the office screen is a report that comes too late. The burn rate is the tool to watch.
- **SLIs calculated from heavily sampled traces.** If 10% of traces are kept, an SLI counted from raw trace rows is a rough guess. Keeping 100% just to make alerts exact is far too expensive. Calculate SLIs from **metrics**, which are recorded before sampling. In Application Insights, you can also use counts that allow for sampling (`sum(ItemCount)`). [Chapter 2](#sre-otel) covers sampling and [Chapter 6](#sre-azure-monitor) covers its cost.
- **Services with no SLO yet.** Do not do burn-rate maths on an invented target. Use a simple symptom alert for now, and set a date to agree the SLO.

### Hard boundaries and costs

- **Data delay adds to detection time.** Log data usually takes minutes to arrive in Log Analytics (check the current docs). Prometheus metrics arrive faster. Use metrics for the fast-burn page if you can.
- **Log search alert frequency, lookback and price.** Log search alerts run a query on a schedule over a past period (lookback). The shortest frequency, the longest lookback and the price per rule all have limits that change. Check the current docs. A 3-day lookback over raw `AppRequests` every 5 minutes is expensive and may be longer than allowed. For long windows, use data summed in advance (Prometheus recording rules, or a summary table).
- **Moving a table to the Auxiliary plan stops its alerts.** If your SLI query reads a table, that table must stay on the Analytics plan. This is exactly the trap in [Chapter 6](#sre-azure-monitor).
- **Label cardinality on the SLI metric.** Keep only service, route template, method and status class as labels on `http.server.request.duration`. A `merchant_id` label on the SLI metric repeats the month-1 explosion of series.
- **The alert system can fail silently.** If the rule engine, the action group or the paging link breaks, every alert goes quiet and the dashboards look calm. Run a **dead man's switch**: an alert that always fires. A separate monitor pages if it *stops* arriving. For example, the signal came all day and doesn't come at 02:00. Then the silence itself wakes somebody.
- **Burn-rate alerts do not replace an error budget policy.** If nothing changes when the budget runs out, the pages become a different kind of noise. The policy is in [Chapter 4](#sre-slos).

> **Mini-challenge:** the sales director asks for a burn-rate page for each big company (enterprise) merchant, "so we know before they do". There are 50 such merchants. What do you build instead?
>
> <details><summary>Answer</summary>
>
> Do not build 50 sets of rules. Most of these merchants have too little traffic at night for percentages to mean anything, and 150 rules would bring the noise back.
>
> Build one group "enterprise merchants" SLO with the standard three rules and a minimum number of bad events. Add a top-N dashboard panel of error rate by merchant. If a contract names one merchant, give that merchant a ticket-level rule and review it weekly.
>
> </details>

## Templates, formulas and queries

Copy these, and every alert looks the same, no matter who wrote it. At 3 AM, that helps more than a clever idea.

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

> **Boundary check:** the card assumes a 30-day window, a ratio SLI and a sudden start. For a 28-day window, work out the thresholds again (0.02 × 672 = 13.44 for the fast page). If the problem grows slowly, detection takes at least as long as shown.

### PulsePay's threshold sheet

Every SLO gets one row per rule. You paste the raw thresholds into the queries.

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

"Checkout pages at 1.44%, and payouts only at 7.2%," says Amit. "Are payouts less important?"

"No, they have a bigger allowance," says Kiran. "0.5% instead of 0.1%. The speed that wakes you is the same: 14.4."

> **Try this yourself:** fill in the three rows for one of your own services. If a threshold looks silly for its traffic, you have found a low-traffic service or an SLO that is too strict.

> **Mini-challenge:** in month 5, `fraud-svc` gets its own SLO: 99.95% of scoring calls succeed over 30 days. Fill in its three rows: the bad-event threshold for each rule.
>
> <details><summary>Answer</summary>
>
> Allowed bad = 0.05%.
>
> - Fast page: 14.4 × 0.05% = **0.72%** over 1 h and 5 m.
> - Slow page: 6 × 0.05% = **0.3%** over 6 h and 30 m.
> - Ticket: 1 × 0.05% = **0.05%** over 3 d and 6 h.
>
> The whole budget is about 21.6 minutes of total failure a month. So check the night traffic before you trust the fast page. At 0.72%, a few failures in a quiet hour could set it off.
>
> </details>

### The alert definition template

PulsePay keeps one YAML file per SLO in the `observability` repository. A small generator turns it into Prometheus rules, log search alert Bicep and Grafana rules. So the three versions below never become different. The file is the contract, and everything else is generated.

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

Every page links to a runbook with these sections, in this order. Anjali wrote the first one, for checkout. It became the template because it was the first one that anyone could follow while half asleep.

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
- Tell the status page lead (Kavya's team) within 10 minutes of declaring.

## Queries
Q1, Q2, Q3: KQL with links that open in Log Analytics, pre-filtered.

## After
- Note the budget consumed in the incident ticket.
- If the page was not actionable, say so in the weekly alert review.

Last reviewed: <date>   Reviewed by: <name>
```

The incident roles, severity table and status-page rules that this runbook points to are in [Chapter 8](#sre-incident-command).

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

"You deleted 12 rules, and that's good news?" asks Vikram.

"Very good news," says Manoj. "The oldest one watched a service that we closed in year one."

### KQL: the burn-rate report

This query feeds the SLO table on the leadership and team dashboards. For each window, it shows the error rate and burn rate of `checkout-api`. It reads `AppRequests` in `law-pulsepay-prod`, the workspace-based Application Insights table. It uses `sum(ItemCount)`, so it stays correct if sampling is ever turned on.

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

Two notes.

- The cross join is fine for PulsePay's volume over three days, but it gets expensive at very high volume. For long windows on busy services, read data that was summed in advance.
- `ResultCode` is a string in `AppRequests`, so we use `toint()`. A 4xx may be caused by your own bug (for example, a 429 from your own rate limiter going wrong). Whether that counts is a policy decision. Write it in the SLI definition; do not let each query decide.

> **Boundary check:** this query is a report, not an alert. It reads the last 3 days of raw rows each time it refreshes. The newest minutes are not complete yet because data arrives late. So the 5-minute number always looks a little better than the truth. Use it for dashboards and reviews. Page from the recording rules.

> **Watch out!** An SLI query can silently return zero rows. Causes include a renamed role, a table moved to a plan that alerts cannot query, or a broken data pipeline. Then most alert conditions say "fine". Add a second rule: "checkout-api had zero requests in the last 15 minutes" also pages. Silence on the busiest service is never good news.

## Azure and code implementation

The same three rules appear here in Prometheus, in log search alerts, in Grafana and in Bicep. At the end, you see what changed for the people on call.

### The alerting architecture at a glance

PulsePay checks SLO alerts in two engines and draws them in a third.

- **Managed Prometheus rule groups** are the main engine for request SLIs, because metrics arrive fast and are not sampled.
- **Log search alerts** cover SLIs that only exist in logs, such as payout completion events.
- **Grafana** draws everything and runs a few rules that use more than one source.

Every rule, in any engine, goes through an **action group** (who to notify) for each team and severity.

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

*Two engines check the rules, and one layer sends them on. Grafana reads both stores but is not the main pager. So if Grafana is down, pages still work.*

### 1. The SLI metric: one histogram, the right labels

The request SLI comes from the stable OpenTelemetry HTTP server metric, `http.server.request.duration`. It is a histogram that the ASP.NET Core, Node.js and Python HTTP instrumentations send. [Chapter 2](#sre-otel) sets up the SDKs and the Collector, so this section shows only what alerts need.

Two details matter for alerts:

- Put a histogram **bucket edge at 0.8 seconds**, the latency SLO threshold, so the "fast enough" count is exact.
- Keep the labels small: service, route template, method and status code.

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

On the Collector, the metrics pipeline offers a Prometheus endpoint. The AKS managed Prometheus add-on reads (scrapes) it into `amw-pulsepay`. `resource_to_telemetry_conversion` turns the `service.name` resource attribute into a `service_name` label, and the rules below filter on it. (Shape only — check the current docs for the scrape settings of the managed Prometheus add-on.)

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

Recording rules calculate the error ratios once a minute, ahead of time. So alert rules compare two small series and do not scan raw histograms. The names follow the common `level:metric:operation` style.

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

The ticket rule uses the series `slo:checkout_errors:ratio_rate6h`. The slow page uses the same one as its long window, so the six-hour recording rule does two jobs.

The group **merchant experience** SLO has low traffic. Its fast-burn rule has one extra condition, a minimum number of bad events:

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

On Azure, the same rules live in a `prometheusRuleGroups` resource. Its scope is the Azure Monitor workspace and, if you want, the AKS cluster. Azure runs the rules, so you need no Prometheus server inside the cluster. Shape only — check the current docs for the API version and the exact property names.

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

> **Watch out!** Recording rules in a managed rule group write their results back into the Azure Monitor workspace. There they are billed as incoming samples, like any other series. Five windows × a few SLOs is very little. Five windows × every route × every pod is a lot. Record per SLO, never per pod.

### 4. Azure Monitor log search alerts in KQL

Some SLIs only exist in logs. The payouts SLO ("completed within 15 minutes") is measured from the completion events of `payout-worker`, which carry the time the payout was requested. Log search alerts run a KQL query on a schedule against `law-pulsepay-prod` and fire when the result meets a condition.

Here is the trick for two windows in one log alert. Calculate **both** windows in one query. Return a row **only** when both are above the threshold. Then the alert condition is just "number of rows greater than 0".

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

The `delay` shift matters, because the newest minutes of log data are often not complete. That makes the short window look better than it is. Measure your own data delay (the difference between `TimeGenerated` and `_TimeReceived`) before you choose the number.

> **Mini-challenge:** find the bug. A teammate copies the payouts query for a new SLO, but writes the last filter as `| where LongRate > threshold or ShortRate > threshold`. What changes?
>
> <details><summary>Answer</summary>
>
> It becomes two one-window alerts joined together. With `or`, a 5-minute spike pages on its own (the short window alone). After a fix, the alert keeps firing until the 1-hour window drops (the long window alone). That gives both problems of the simple designs at once. Both windows must agree: use `and`.
>
> </details>

The same pattern gives the 6-hour/30-minute rule. For the 3-day ticket rule, check the longest lookback that a log search alert allows now. If it is shorter than 3 days, do one of two things.

Run the ticket level in Prometheus (PulsePay sends a `payouts_finished_total` counter with an `outcome` label for exactly this reason). Or read from a table that was summed in advance.

### 5. Bicep: action groups and the log search alert

Action groups say who hears about an alert. PulsePay has one per team per severity: `ag-checkout-page`, `ag-checkout-ticket`, and so on. The page group calls the paging tool's webhook with the common alert schema. The ticket group calls a small Function that creates a task in the team's list.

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

The KQL is kept in its own `.kql` file and loaded with `loadTextContent`. So you can lint it, test it on real data and review it in a pull request like any other code.

One detail is easy to miss. A log search alert limits its query to the rule's time range, which by default is the window size. The query goes back 1 hour plus the 5-minute delay. So without `overrideQueryTimeRange`, the long window would silently become 55 minutes.

The same pipeline that releases the services also releases the rules. Rules on the Kubernetes side can also be kept in sync by GitOps ([covered in the Kubernetes track](#k8s-gitops)). For the general alerts-as-code pattern for messaging metrics, see [5. Alerts as code (Bicep)](#messaging-operations/h-5-alerts-as-code-bicep).

The module above shows one rule so it is easy to read. In the real repository, the module takes the team's list of rules as a parameter. PulsePay creates that list from the SLO YAML. So the main Bicep file loops over the teams:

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

Grafana alerting runs rules inside Grafana itself. Each rule has:

- one or more **queries** (A, B…);
- optional **expressions** that combine them (math, reduce, threshold);
- a **condition**, labels, and an evaluation group with an interval.

**Contact points** say where notifications go. **Notification policies** send alerts to contact points by label.

PulsePay's simple rule is **one engine for each rule**. Paging SLO rules live in the managed Prometheus rule groups and log search alerts, because Azure runs them even if Grafana is down. Grafana alerting is used for:

- **Rules with more than one source** that need data from both `amw-pulsepay` and `law-pulsepay-prod`. For example, "payouts queue age is high **and** payout completions have dropped".
- **Team messages that never page**, such as "a canary's error rate is higher than the stable version's", sent to the team's chat channel.

This is the canary rule in Grafana's provisioning (set-up file) format. You apply it to the managed instance through the Grafana HTTP API or a Terraform provider. Shape only — check the current docs for your Grafana version.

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

Grafana 12 is available on Azure Managed Grafana, and the **Standard** tier is the recommended one. The Essential tier is deprecated (being removed). No new Essential workspaces can be made, and it is fully retired by 31 March 2027. [Chapter 6](#sre-azure-monitor) covers the tiers properly.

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

Alert processing rules stop **notifications**, not the alerts themselves, so the history still shows what fired. Suppress only a small area (one resource group, one hour), and never as a permanent rule.

**Prove that the alert fires.** An alert that you have never seen fire is only an idea. In staging, PulsePay uses Azure Chaos Studio to add delay and HTTP errors into `fraud-svc`. It checks that the slow-burn and fast-burn pages arrive at the right phone, with the right runbook link.

The GameDay (planned practice outage) method is in [Chapter 9](#sre-postmortems-chaos).

### 8. AI-assisted triage, carefully

The **Azure SRE Agent** became generally available in March 2026. You can attach it to alerts to collect information, query logs and suggest fixes. (The Learn FAQ may still say "preview". Check the current docs for its status and its Azure Agent Unit billing.) PulsePay tries it on the slow-burn page only.

There it posts a first summary (recent deployments, most failing routes, dependency health) into the incident channel. A person still owns the page and the decision.

### 9. The results: before and after

Six weeks after Vikram's challenge, Kiran shows the numbers at the monthly operations review. All numbers are illustrative.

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

The same nights, as Anjali saw them:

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

*The number of pages fell by about one hundred times. The number of real problems caught went up.*

The bigger change is in how people work. In release reviews, Divya now asks "how much budget did that release use?". Pankaj stopped asking for a deploy freeze, because bad releases are caught within an hour.

### Production checklist

- [ ] Every user-facing service has an agreed SLO, a definition of its SLI and an error budget policy ([Chapter 4](#sre-slos)).
- [ ] Each SLO has the three standard rules (14.4 over 1 h and 5 m; 6 over 6 h and 30 m; 1 over 3 d and 6 h). If not, there is a written reason for different ones.
- [ ] Every rule needs both windows. The short window is about one twelfth of the long one.
- [ ] SLIs come from unsampled metrics, or from counts that allow for sampling (`sum(ItemCount)`) in Application Insights.
- [ ] The latency SLI uses a histogram bucket edge exactly at the SLO threshold (0.8 s for checkout).
- [ ] Low-traffic services use grouping, synthetic traffic or a minimum number of bad events.
- [ ] Every page has an action, links to a runbook and a dashboard, and has a label for the owning team.
- [ ] Pages go to the owner's on-call phone. Tickets go to the owner's task list. No shared channel is the only destination.
- [ ] Alerts are added up by service, never per pod or per copy.
- [ ] All rules are in source control and released by pipeline. Rules made in the portal are written as code or deleted within a day.
- [ ] Tables read by alert queries stay on the Analytics plan. A guardrail (safety check) warns about plan changes ([Chapter 6](#sre-azure-monitor)).
- [ ] A dead man's switch and a "zero traffic on the busiest service" rule exist.
- [ ] Every new paging rule has been seen to fire in staging, using fault injection (causing failures on purpose).
- [ ] The weekly alert review happens, and records a decision for every rule that fired. It also tracks pages per week and the percentage that needed action.

## War stories

The first alert stays silent, the second one rings too long, and the third one talks to nobody. In each story, look for the small thing that would have helped.

> [!CAUTION]
> A query that returns no rows can look like "no errors". Treat missing data as a problem to check.

> **War story:** *The alert that could not fire.* A shopping platform renamed its checkout service (its cloud role name) during a migration. The SLO alert's KQL still filtered on the old name. So for two weeks it returned zero rows, which the rule read as "no errors". The SLO dashboard showed a perfect 100% while a small incident went unnoticed. **Lesson:** treat an SLI query that returns nothing as a failure. Give every SLO rule a partner "no traffic" rule on the same filter. Show the request volume next to the success rate on the SLO dashboard.

> **War story:** *The rollback of the good release.* A team ran burn-rate alerts with only a long window. A bad release paged. The on-call engineer undid it in ten minutes and the errors stopped. But the one-hour window kept the alert firing for forty more minutes. The engineer thought the rollback had failed, so they undid the release *before* it too. That brought back an old bug and started a second incident. **Lesson:** you must have the short window. It is what makes "the alert has resolved" mean "the problem has stopped".

> **War story:** *The ticket that nobody owned.* A company used the full Google table, but sent every ticket alert to one shared "SRE task list" board. Slow-burn tickets piled up, and each person thought someone else had it. On day 22 of the month, one service's budget hit zero. Its error budget policy froze releases. Then the product team found eleven unread slow-burn tickets about the same leak. **Lesson:** tickets need owners as much as pages do. Send each one to the owning team's task list with a time target for reply. Review open slow-burn tickets in the weekly alert review.

## Interview corner

Practise explaining burn rate and thresholds in your own words. Read the model answer only after you try.

**Q1. What is a burn rate, and why is 14.4 the usual threshold for the fast page?**

Burn rate is the error rate you see divided by the error rate the SLO allows. It shows how fast you use the budget, compared with the speed that would use exactly all of it by the end of the window.

The fast page fires when one hour uses 2% of a 30-day budget: 0.02 × 720 hours ÷ 1 hour = 14.4. At that speed the whole budget lasts about 50 hours, too fast to wait until morning. For a 99.9% SLO, that is a 1.44% error rate over the hour.

**Q2. Why pair a long window with a short window?**

The long window gives precision: it fires only when enough budget has gone to matter, so a 30-second spike does not page. But alone, it keeps firing long after the fix, which misleads the person responding.

The short window, about one twelfth as long, checks that the problem is still happening. For a 2% leak at 99.9%, the 1-hour window pages after 43 minutes. After the fix, the 5-minute window drops within 5 minutes. The 1-hour window alone would fire for another 17 minutes.

**Q3. How do you alert on a service with very little traffic?**

With little traffic, one failure in 60 requests is a burn rate of 17. I would:

- put the service in one SLO with related services on the same user journey;
- think about synthetic traffic, to get a minimum number of requests;
- add a minimum number of bad events to the page condition, such as 10 failures in the long window.

For a service that is not critical, a lower SLO or a longer window is fine. False pages every night are not.

**Q4. You've inherited 400 alerts a night. What do you do in the first two weeks?**

First, export one week of history and group it by rule. Then ask about each rule: does a user feel it, is it linked to an SLO, does it need a person now?

- Rules about causes move to dashboards.
- Causes with a long warning become tickets.
- Per-copy rules are added up.

At the same time, build multi-window, multi-burn-rate rules with runbooks and owners for the two or three main journeys. Then delete boldly, add a dead man's switch, and start a weekly review. Anything that fires twice with no action needed is fixed or deleted.

**Q5. Where would you evaluate SLO alerts on Azure?**

- **Request SLIs:** managed Prometheus rule groups. They are fast and unsampled. Recording rules make long windows cheap. They do not depend on any dashboard.
- **SLIs that only exist in logs:** log search alerts. Calculate both windows in one KQL query with `sum(ItemCount)`, moved back by the data delay, on tables that stay on the Analytics plan.
- **Rules with more than one source, and rules that do not page:** Grafana alerting.

Each rule lives in exactly one engine, and all of it is code.

## Check your understanding

1. What is the burn rate when 0.5% of checkouts fail against a 99.9% SLO, and how long would the budget last?

<details><summary>Answer</summary>

0.5% ÷ 0.1% = **5**. The budget lasts 30 days ÷ 5 = **6 days**.

</details>

2. Work out the fast-page threshold for a 99.9% SLO over 30 days.

<details><summary>Answer</summary>

2% of the budget in 1 hour: 0.02 × 720 ÷ 1 = 14.4. As an error rate: 14.4 × 0.001 = 1.44%.

</details>

3. What goes wrong if a burn-rate rule has only a long window? Only a short one?

<details><summary>Answer</summary>

Long only: it keeps firing for up to the length of the window after the fix, so people doubt a fix that worked. Short only: short spikes that use almost no budget wake people up.

</details>

4. 2% of payouts start arriving late against a 99.5% SLO. Which rule fires, and after how long?

<details><summary>Answer</summary>

Burn rate 2% ÷ 0.5% = 4. This is below both page thresholds (14.4 and 6). So only the 3-day ticket rule fires, after 72 h ÷ 4 = **18 hours**, when 10% of the month's payouts budget is gone.

</details>

5. `merchant-api` handles 60 requests an hour at night. Why does one failure page someone, and how do you fix it?

<details><summary>Answer</summary>

One in 60 is 1.7% errors. That is a burn rate of 17 against 99.9%, above 14.4 in both windows. Group it with related services, add synthetic traffic, or require a minimum number of bad events.

</details>

6. Which engine should run the checkout fast-burn page on Azure, and why?

<details><summary>Answer</summary>

Managed Prometheus rule groups. The metrics are not sampled and arrive quickly. The rules run every minute. Recording rules make long windows cheap. And the pages do not depend on Grafana being up.

</details>

## Key takeaways

1. **Page on symptoms measured against an SLO.** Put causes on dashboards, and causes with a long warning in tickets.
2. **Burn rate = error rate ÷ (1 − SLO).** Burn 14.4 uses 2% of a 30-day budget in one hour. Work out thresholds from parts of the budget; do not just memorise them.
3. **Every rule needs two windows:** the long one for precision, the short one (about one twelfth as long) for a fast reset.
4. **Use several burn rates.** Fast and slow burns page. Slow leaks open a ticket for the owning team.
5. **Low-traffic services need grouping, synthetic traffic or a minimum number of bad events.** Otherwise one failed request will wake someone.
6. **Every page has an action, a runbook and an owner,** and a weekly alert review keeps it that way.
7. **Alerts are code.** Create managed Prometheus rules, log search alerts and Grafana rules from one SLO definition. Release them with Bicep, and prove that they fire before you trust them.

## Next steps

- [Chapter 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos)
- [Chapter 8 · Calm incident command and on-call](#sre-incident-command)

## Sources

- Google: *The Site Reliability Workbook*, chapter 5, [Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/) (including Table 5-8 and the low-traffic discussion).
  Also *Site Reliability Engineering*, chapters on [monitoring distributed systems](https://sre.google/sre-book/monitoring-distributed-systems/) and [being on-call](https://sre.google/sre-book/being-on-call/)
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
