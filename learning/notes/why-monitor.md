---
title: Ch 15 · Monitoring and releases
track: Why This Service?
date: 2026-12-25
summary: See what your system does, find the cause of a slow or broken API, and release without a break. Application Insights, Log Analytics or metrics, what to alert on, slots or canary, GitHub Actions or Azure DevOps, Bicep or Terraform.
---

Two questions follow every design: "How do you know that it works?" and "How do you change it without breaking it?" They belong together, because many failures begin with a release. This page answers both, with the choice behind each tool.

## Learning objectives

After reading this page, you'll be able to:

- Explain logs, metrics and traces, and when each one helps
- Choose between Application Insights, Log Analytics, metrics and Prometheus
- Decide which alarm may wake a person at night
- Find the cause of a slow API in a fixed order
- Test how many users a system can carry
- Choose a way to release, a pipeline tool and an infrastructure tool

## In short

**The choice in one sentence:** use Application Insights for your code, metrics for fast alarms, one Log Analytics workspace for all logs, and release in small steps with a fast way back.

**Not when:** don't add Prometheus and Grafana for three web apps on App Service. They're good tools, but there they're a second place to look.

Collect three kinds of signals. Metrics tell you that something is wrong. Traces show where. Logs tell you why. Alarms should follow what customers feel, not every busy server. A release should reach a few users first, while the old version is still running. Then a mistake costs minutes and not an evening.

## The story

It's Wednesday, 16:20. Suresh has a problem and very few words for it.

"The shop is slow," says the message from support. Nothing else.

Suresh opens the server page. "CPU is at 35%," says Suresh. "Memory is fine. The servers are bored."

"Maybe the database?" asks Rohan.

Rahul checks. "The database is fine. I tuned the queries last month."

"Then we need more servers," says Rohan.

"More bored servers?" asks Kavita. "Slow for whom? Since when? On which page?"

Rohan doesn't know. Nobody knows.

Kavita opens Application Insights. The average time of a request is 400 milliseconds. That looks fine. Then Kavita changes the view from the average to the slowest five in a hundred.

"Six seconds," says Rohan quietly.

"Only on checkout," says Kavita. "Only since 14:05. What happened at 14:05?"

Suresh scrolls through the release list. "Release 212," says Suresh. "A small change. A discount text."

"A small change," repeats Kavita. "Did somebody look at the numbers after it?"

Nobody answers. All 14 developers had it on their screens as "green".

"We test every release," says Rohan. "And we have two hundred alarms. Why did a customer tell us, and not one of them?"

## What it is

**Monitoring** means that you watch known things and get a message when they leave the normal range. **Observability** means that your system sends out enough signals to answer a new question, one that nobody thought of before.

Think of a car. The lights in front of you are metrics: fuel, temperature. The route recorder is the trace: where you drove and where you waited. The workshop book is the log: what exactly happened. The comparison stops here: a car has one engine. An order goes through six services, so one common number must connect all their records.

This diagram shows where the signals go at Mango Basket.

```mermaid
flowchart LR
  APP["Apps and functions<br/>OpenTelemetry"] --> AI["Application Insights<br/>requests, errors, traces"]
  AZ["Azure services<br/>SQL, Service Bus"] --> M["Metrics<br/>numbers each minute"]
  AZ --> LA["Log Analytics workspace<br/>all logs, searched with KQL"]
  AI --> LA
  APP --> M
  M --> AL["Alert rules"]
  LA --> AL
  AL --> S["On-call person"]
  LA --> D["Dashboards"]
  M --> D
```

- **Azure Monitor** is the name of the whole family. Application Insights, metrics, Log Analytics and alerts are its parts.
- Application Insights stores its data in a Log Analytics workspace. So they aren't rivals. One is the view for apps, the other is the store.

## Words you need

| Word | Simple meaning |
|---|---|
| Metric | A number over time, for example requests per second |
| Log | A record of one event, with text and details |
| Trace | The way of one request through all services |
| Span | One step in a trace, for example one database call |
| Dependency | Anything that your app calls: database, cache, other API |
| OpenTelemetry | An open standard for sending these signals. You can change the tool behind it |
| Sampling | Keep only a part of the traces, to save money |
| KQL | Kusto Query Language, the search language for logs |
| p95 | 95 of 100 requests are faster than this value |
| SLO, error budget | Your target, for example 99.9%, and the failures that it still allows |
| CI | Continuous integration. Each change is built and tested |
| CD | Continuous delivery or deployment. Each good build can go, or goes, to production |
| Canary | A new version gets a small part of the users first |
| Artifact | The finished package that a build creates |

## The parts and settings

These settings decide what you'll see on a bad day, and what the bill will be. Values are as of December 2026, and limits change.

| Setting | What it does | What I'd choose for Mango Basket, and why |
|---|---|---|
| Azure Monitor OpenTelemetry package | Sends requests, dependencies and errors | On in all services. The old .NET SDK 2.x retires on 31 March 2027 |
| Sampling | The default of the .NET package is about 5 traces a second, in each running copy of the app | Raise it for checkout. Else you may not find the one bad order |
| Sampling of logs with traces | On by default in .NET: logs of dropped traces are dropped too | Know it. Test if errors are still complete |
| Log retention | Workspace tables: 30 days by default. Application Insights: 90 | 90 days. Longer only for audit tables |
| Table plan | Analytics, Basic or Auxiliary | Analytics for app logs, Basic for long gateway logs |
| Diagnostic settings | Send logs of Azure services to the workspace | On by policy, only useful categories |
| Role name of each service | The name in the map of the app | Always set. Else all services look like one |
| Action group | Who gets the alarm, and how | Phone for customers' pain, chat for the rest |
| Health check of App Service | Takes sick instances out | A path that tests the app itself |
| Environment with reviewers | A person must agree before production | One reviewer who isn't the author |

## The screens you should know

These pictures show failures, slow requests, a log search and an alert rule.

<!-- shots:start -->

**Application Insights.** Application map showing calls between parts of a system.

<img src="shots/appinsights-application-map.webp" width="633" height="436" loading="lazy" alt="Application Insights: Application map showing calls between parts of a system.">

- **Application map**: shows every dependency and where calls fail.
- **Transaction search**: find one request and its details.
- **Live metrics**: watch traffic and errors as they happen.
- **Failures**: grouped errors and failed requests.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2926e3953a77bddc2f7e78d52ea9c7450350255f/articles/azure-monitor/app/media/app-map/load-initial.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Application Insights.** End-to-end transaction view of a failed request.

<img src="shots/appinsights-transaction.webp" width="1400" height="457" loading="lazy" alt="Application Insights: End-to-end transaction view of a failed request.">

- **End-to-end transaction**: one request followed across all parts.
- **EXCEPTION**: the error behind the failed call.
- **DURATION**: shows which step is slow.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2926e3953a77bddc2f7e78d52ea9c7450350255f/articles/azure-monitor/app/media/availability/end-to-end-transaction-details.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Azure Monitor.** Condition tab of a log alert rule.

<img src="shots/monitor-alert-rule.webp" width="949" height="486" loading="lazy" alt="Azure Monitor: Condition tab of a log alert rule.">

- **Search query**: KQL query whose result is checked.
- **Actions**: who is told or what runs.
- **Scope**: which resource the alert watches.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2926e3953a77bddc2f7e78d52ea9c7450350255f/articles/azure-monitor/alerts/media/alerts-create-new-alert-rule/alerts-logs-conditions-tab.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Azure dashboard.** Shared dashboard with application and server charts.

<img src="shots/monitor-dashboard.webp" width="1400" height="601" loading="lazy" alt="Azure dashboard: Shared dashboard with application and server charts.">

- **Server response time**: how fast the application answers.
- **Failed requests**: count of errors to alert on.
- **AVAILABILITY**: share of successful availability tests.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2926e3953a77bddc2f7e78d52ea9c7450350255f/articles/azure-monitor/media/visualizations/dashboard.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Log Analytics.** Log query with a result chart.

<img src="shots/loganalytics-query.webp" width="1400" height="986" loading="lazy" alt="Log Analytics: Log query with a result chart.">

- **Time range**: limits the data read, so faster and cheaper.
- **summarize**: groups rows and counts them.
- **Chart**: turns the result into a picture.
- **New alert rule**: make an alert from this query.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2926e3953a77bddc2f7e78d52ea9c7450350255f/articles/azure-monitor/logs/media/log-analytics-tutorial/example-query-output-chart.png">source</a>, 2024, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## What to wake people for

A server with 90% CPU isn't always a problem. A customer who can't pay always is. So alarm on **symptoms**, not on causes.

Four numbers cover most services: how much traffic, how many errors, how slow, how full. For events, add the age of the oldest message in the queue.

| Alarm | Who hears it | Why |
|---|---|---|
| Orders per minute far below normal | Phone, at once | Customers can't buy. It finds failures that no other alarm knows |
| Error budget burns too fast | Phone, at once | Many failed requests, measured against the target |
| Oldest payment message is over 5 minutes old | Phone, at once | The queue grows, although nothing shows an error |
| CPU over 80% for 30 minutes | Chat, next morning | Maybe a cause, maybe only good use |
| Certificate ends in 30 days | Ticket | Time to act without stress |

**Burning the error budget** needs one small calculation. The target is 99.9% in 30 days. So 0.1% may fail. If 1.44% fails now, you burn 14.4 times too fast. In one hour, you've used 2% of the month's budget. Google's book on reliability suggests waking a person at this point. To avoid false alarms, check the last hour and the last five minutes together. More in [burn rate](#sre-burn-rate).

**Averages hide pain.** Take 100 requests. 95 need 0.1 seconds, and 5 need 6 seconds. The average is about 0.4 seconds, which looks fine. But p99 is 6 seconds. With 1,200 requests a second, that's 60 unhappy requests each second.

## The slow API: find the cause

Go from the outside to the inside. Don't guess, and don't add servers first.

```mermaid
flowchart TD
  Q1{"All pages or one?"} -->|"one"| Q2{"Did it start with<br/>a release?"}
  Q1 -->|"all"| Q3{"CPU or memory full?"}
  Q2 -->|"yes"| RB["Go back first,<br/>search later"]
  Q2 -->|"no"| Q4{"Where is the time<br/>in the trace?"}
  Q3 -->|"yes"| P["Profiler, then scale"]
  Q3 -->|"no"| Q4
  Q4 -->|"one slow call"| DEP["Database, cache<br/>or other API"]
  Q4 -->|"many small calls"| N1["Too many calls,<br/>load them together"]
  Q4 -->|"empty gaps"| W["Waiting: threads,<br/>locks, connections"]
```

This KQL query shows the slowest requests of the last hour. The table names are those in the workspace.

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| summarize calls = sum(ItemCount),
            p50 = percentile(DurationMs, 50),
            p95 = percentile(DurationMs, 95),
            failed = sumif(ItemCount, Success == false)
  by Name
| order by p95 desc
```

- `ItemCount` matters with sampling. One stored row can stand for many requests.
- A big distance between p50 and p95 means that only some users suffer. Look for what they share: city, customer size, one instance.

At Mango Basket, the trace of a slow checkout had 40 calls to the discount API, one after the other. Each needed 150 milliseconds. 40 × 150 = 6,000. The servers were bored because they were only waiting.

**If the database is already fast,** these are the usual places in the app, in the order in which I look:

1. **Too many calls.** One query for each line of the order. Load all lines in one call.
2. **Calls in a row.** Three independent calls of 200 ms take 600. Started together, they take about 200.
3. **Blocked threads.** `.Result` or `.Wait()` in .NET holds a thread while it waits. Use `await` all the way.
4. **New connections.** Reuse `HttpClient` through its factory. Keep the database connection open only for a short time.
5. **Big answers.** Send pages of 50 rows and only the fields that the screen shows.
6. **The same work again.** Cache what is read often and changes rarely.
7. **Work that nobody waits for.** Put the PDF and the message into a queue.

Then measure again with the same load. A change without a second measurement is only a feeling.

> **Mini-challenge:** p50 is 90 ms and p99 is 4 s. CPU is 30%. The slow requests are spread over all pages, but come from one of six instances. What do you do?

<details><summary>Answer</summary>

It's the instance, not the code of one page. Take it out of the traffic or restart it. Before that, save a memory dump or a profile if you can. Then compare: number of threads, connections, memory. The health check should have found it, so repair the check too.

</details>

## A gap in the latency picture is a clue

Look at the spread of response times, not only the average. Draw how many requests took each time. A busy, overloaded system usually gives many different slow times, because each request waits a different amount.

Sometimes you see another shape: a fast group, then nothing, then a tight group at one value. A tight group far away often means that something waits for a fixed time. A person chose that number. It is a time limit, a delay or a timer.

A retry explains it well. For illustration, the limit for one call is 4 seconds, with a pause of half a second. Two calls fail and the third works. The user waits 4 + 0.5 + 4 + 0.5 plus a fast call: a little over 9 seconds.

To find the number:

1. Open the trace of one slow request. Look for repeated calls to the same place, or an empty gap.
2. Search the settings for time limits and retry counts. Look in your code, the libraries, the proxies and the gateway.
3. Ask why the first try fails. A dead connection, a wrong address among several or a sleeping instance are common causes.

Don't only make the time limit shorter. That hides the failure and can cut off healthy slow calls. Fix why the first try fails, and then choose limits that fit the real speed of the service. Also check that retries don't stack: three tries in each of two layers can mean nine calls.

## Look at the busy hour, not the whole month

A target such as "95% of requests under 2 seconds, each month" can be met while users suffer. The month contains many quiet hours. A short, busy peak is a small share of all requests, so it disappears inside the 95%.

For illustration, take 1,000,000 requests in a month. A payroll or sales peak sends 40,000 of them. Even if every one of these is slow, they are 4% of the total. The monthly p95 still looks green.

So measure the time that matters.

- Report the peak hours as their own group.
- Use shorter windows, such as one hour, and count how many windows missed the target.
- Split by the action that users care about, such as paying, not only all requests together.
- Count the users or requests that were slow, not only the percentile.

In KQL, `bin(TimeGenerated, 1h)` puts requests into hourly groups.

```kusto
AppRequests
| summarize p95 = percentilew(DurationMs, ItemCount, 95), calls = sum(ItemCount)
  by bin(TimeGenerated, 1h)
| order by p95 desc
```

The same rule works for capacity. An average use of 30% says little. Ask for the busiest hour, and what happens to it when a zone or some servers are lost. Size for that hour, and save money by removing instances in the quiet ones.

Before you agree to a target, ask when the users need the system most. Write the target for that time.

## How many users can it carry?

"How many users does your system support?" can't be answered from the size of a server. You measure it.

1. **Describe the load.** Requests per second at the peak, and which kinds. Mango Basket: 1,200 on Sunday evening, 6,000 in the festival sale. Most are reads, and few are orders.
2. **Translate users into requests.** If an active user sends one request every 10 seconds, 1,200 requests a second are 12,000 active users. "2 million customers" says nothing about load.
3. **Test one instance alone.** Say it stays fast until 150 requests a second. Then 1,200 need 8 instances. Add half for the loss of a zone: 12.
4. **Test everything together.** Now a shared part becomes the limit: the database, the connection count, a payment partner with a rate limit.
5. **Go on until it breaks.** You want to know what breaks first, and if it recovers by itself.

Use Azure Load Testing for this. It runs JMeter or Locust scripts at large scale. Also possible: k6 or JMeter on your own machines. Run a normal load test, a stress test above the limit, a sudden jump, and one long test of several hours for memory leaks.

The answer for the interview is then: "12,000 active users at p95 under 500 ms, with one zone missing. The next limit is the database."

## From commit to customer

**CI** answers "Is this change good?" It builds, runs tests, checks packages and creates one artifact. **CD** answers "How does it get to customers?" It takes the same artifact through each environment. Never build again for production, or you test one thing and release another.

```mermaid
sequenceDiagram
  participant D as Developer
  participant P as Pipeline
  participant T as Test environment
  participant S as Staging slot
  participant U as Customers
  D->>P: Merge a small change
  P->>P: Build, test, scan, one artifact
  P->>T: Deploy with short-lived identity
  P->>S: Deploy the same artifact
  P->>S: Smoke test: place one test order
  P->>U: 10 percent of the traffic
  P->>P: Compare errors and p95 for 15 minutes
  alt numbers are good
    P->>U: 100 percent
  else numbers are bad
    P->>U: Back to the old version
  end
```

The **database** needs its own rule, because two versions of the app run at the same time. First add the new column, and let both versions work. Then move the data. Remove the old column one or more releases later. The steps are in [changing a schema](#db-schema-migrations).

## Who changed it, and who read it

Azure keeps two different diaries, and people often look in the wrong one. The **Activity log** records actions on a resource itself: who created it, changed its settings or deleted it. **Resource logs** record what happens inside: who read a file, opened a secret or ran a query.

Think of an archive room. One book says who changed the lock. Another says who took out which folder. If nobody opens the second book, it stays empty.

So two things go wrong. The Activity log keeps entries for 90 days only, so an older change is gone unless you sent it elsewhere. And resource logs are off until you add a **diagnostic setting**, which says what to collect and where to send it. Nothing can rebuild the past.

For each important resource:

- Send the Activity log and the chosen resource logs to a Log Analytics workspace.
- Set the retention to what the law or your auditor asks.
- Let people sign in with their own Entra ID identity. A shared key doesn't say which person used it.
- Log reads where data is sensitive. Every entry costs money, so don't log reads on public pictures.

Set this by policy, so that new resources get it too. Then prove it: change a test setting, read a test file, and find both with a query.

## Why this one, and not that one

First the tools for seeing. Each one answers a different question.

| Tool | Its question | How fast | Kept for | Not good for |
|---|---|---|---|---|
| Application Insights | Which request is slow or broken, and why? | Seconds to minutes | 90 days by default | Servers without your code |
| Log Analytics | What happened in all systems? | Seconds for app logs, 3 to 10 minutes for most logs of Azure services | 30 days by default, up to 12 years | Exact values each second |
| Azure Monitor metrics | How much, how full? | About a minute | 93 days | Details of one customer |
| Live metrics | What happens right now? | One second | Not stored | Looking back |
| Managed Prometheus | How are my pods and nodes? | Seconds to a minute | 18 months | Reading single errors |
| Grafana | Can I see all sources on one screen? | As fast as its source | Stores nothing | Collecting data |
| Activity log | Who changed what in Azure? | Minutes | 90 days | Errors of your app |
| Service Health | Is it Azure's problem? | Minutes | – | Your own mistakes |

### Application Insights or Log Analytics?

**Both, for different moments.** Application Insights has ready screens: failures, slow requests, a map of the app. Start there when an app is broken. Log Analytics is the place where all tables lie together. Go there when the question crosses borders: "Did the errors begin when the firewall rule changed?"

What you pay: mainly for each gigabyte that you send. Take 300 requests a second with five log lines of 500 bytes. That's about 65 gigabytes a day. So the money is in the amount of logs, not in the number of tools.

**I'd change my mind when** a rule demands separate storage, for example security logs that developers may not read. Then I'd use a second workspace. Without such a reason, one workspace is easier to search.

### Alarm on a metric or on a log?

**Metric first.** Metrics arrive each minute, are cheap, and aren't changed by sampling. A log search alarm runs a query on a schedule. It can answer harder questions, such as "more than 20 failed payments of one bank". But each run costs, and the logs must first arrive.

**I'd change my mind when** the number exists only in the logs. If I need it often, I make my own metric from the code, such as `orders_placed`.

### Application Insights or Prometheus with Grafana?

**For Mango Basket: Application Insights for the apps, managed Prometheus only for the AKS cluster.** **Prometheus** is an open tool that collects metrics by asking each program for its numbers. **Grafana** draws them. They're the standard in the Kubernetes world, and most tools there already speak this language. But Prometheus has no traces and no log texts.

Running your own Prometheus costs no licence. It costs disks, updates and somebody who repairs it. With two platform engineers, take the managed one.

**I'd change my mind when** we work in several clouds and want one view for all. OpenTelemetry in the code keeps this door open.

### Slots, rolling, blue-green or canary?

These four ways differ in who sees a mistake, and how fast you're back.

| Way | How it works | Who sees a mistake | Way back | Extra cost |
|---|---|---|---|---|
| Rolling | Replace instances one after the other | More and more users | Roll out the old version, minutes | Very small |
| Slot swap | Warm up beside production, then swap | All users, at once | Swap again, about a minute | Shares the same plan |
| Blue-green | Two full environments, switch the traffic | All users, at once | Switch back, seconds | Twice the size for a while |
| Canary | 5 to 10% of users first, then more | A few users | Set to 0%, seconds | Small, but needs good numbers |

**For the shop on App Service: a staging slot, then 10% of the traffic, then the swap.** A **slot** is a second copy of your app with its own address in the same plan. Azure warms up each instance before the swap, so nobody waits for a cold start. The old version stays in the other slot.

In Container Apps, revisions with traffic weights do this job. In AKS, a Deployment does rolling updates by itself. For canary, you need a gateway or a tool such as Argo Rollouts. See [Kubernetes](#why-kubernetes).

**I'd change my mind when** traffic is small. With 20 requests an hour, 10% is two requests, and no number can judge them. Then blue-green with a good test is better.

### Feature flag or canary?

**Both, one after the other.** A canary checks if the new version is healthy. A **feature flag** is a switch in the code that shows a function only to some users. With a flag, Divya can open the new checkout for one city on Monday, without a release. The price: each flag is a second way through the code. Delete it when the decision is made.

### GitHub Actions or Azure DevOps?

**For Mango Basket: GitHub Actions, because the code is on GitHub.** Both can build .NET, deploy to Azure without a stored password, and wait for a person before production. So the tool rarely decides if a release is safe.

Azure DevOps is strong when a company already plans its work in Boards, keeps test plans there, or wants central checks over many pipelines. GitHub is strong with pull requests, code scanning and thousands of ready actions. These ready actions are also a risk, because foreign code runs in your pipeline. Pin them to a fixed commit.

**I'd change my mind when** 200 working pipelines already run in Azure DevOps. Moving them brings no value to a customer. More in [Azure DevOps](#net-azure-devops).

### Bicep or Terraform?

**Infrastructure as code** means that files describe your cloud, and a tool builds it. **For Mango Basket: Bicep, because everything is on Azure.** It supports each new Azure function on the first day. And it has no state file. A **state file** is Terraform's memory of what it built. You must store, lock and protect it.

Terraform plays its strength with several providers: Azure, AWS, DNS and monitoring in one language. Its plan also shows clearly what it will delete.

**I'd change my mind when** the platform team already knows Terraform, or AWS arrives as a second cloud. Two tools for the same resources are the worst choice. The long comparison is in [Bicep and Terraform](#az-iac).

## The same job on AWS

On AWS, more services have separate names. Three of them are often mixed up.

| Azure | AWS | Same or different |
|---|---|---|
| Azure Monitor metrics | CloudWatch metrics | Same idea. CloudWatch keeps hourly values for 15 months |
| Log Analytics | CloudWatch Logs with Logs Insights | Different default: CloudWatch keeps logs forever until you set a limit |
| Application Insights | CloudWatch Application Signals, X-Ray | X-Ray's own SDKs are in maintenance. Use OpenTelemetry there too |
| Activity log | CloudTrail | Who did what. 90 days of management events are free to see |
| Defender for Cloud | GuardDuty | Finds suspicious behaviour in several logs |
| Service Health | AWS Health Dashboard | Same |
| Managed Prometheus, Grafana | Amazon Managed Service for Prometheus, Amazon Managed Grafana | Same tools |
| Slots, revisions | ECS blue/green, Lambda aliases with weights | No slots, but the same effect |
| Azure Pipelines | CodeBuild, CodePipeline | Many teams use GitHub Actions on both |
| Bicep | CloudFormation, CDK | CloudFormation keeps the state for you |

Remember the three with one sentence each. **CloudWatch: how is my system? CloudTrail: who changed it? GuardDuty: is somebody attacking it?**

The surprise for people from Azure: logs that never expire. A forgotten log group grows for years. Set a retention time in the same code that creates the function.

## When it breaks

| What if... | Look first | Do first | Lasting repair |
|---|---|---|---|
| The app doesn't start after a deployment to App Service? | Log stream, then "Diagnose and solve problems" | Swap back | Smoke test in the slot, settings checked at the start |
| It works on your laptop, but not in Azure? | Missing setting, identity rights, DNS, firewall, .NET version | Compare the settings | Settings from code, same container everywhere |
| Thousands of functions fail at the same time? | Group errors by text, then dependencies and last release | Stop the trigger or go back | Limits, retries with breaks, dead-letter queue |
| One function fails and nobody knows why? | Exceptions with the operation ID, input message, retries | Run the same message in test | Structured logs with order number, no secrets |
| Errors are missing in Application Insights? | Sampling, connection string, daily cap | Raise sampling for errors | An alarm on "no data" |
| The log bill doubled? | Largest tables of the last days | Lower the log level, filter at the entry | Budget alarm, right table plan |
| Two hundred alarms in one night? | Which ones led to an action? | Mute doubles | Delete alarms without an action |
| The new version works, but the old one can't read the data? | Schema change | Stop the rollout | Add first, remove releases later |

## Questions they really ask

### Logs, metrics and errors

**What are the three pillars of observability?**

<details><summary>Answer</summary>

Metrics, logs and traces. A metric is a number over time and tells me that something is wrong. A trace shows the way of one request and tells me where. A log is the record of an event and tells me why. They only work together if they share one operation ID. OpenTelemetry creates and passes this ID through all services.

</details>

**Where do you log errors and exceptions of a .NET Web API in Azure?**

<details><summary>Answer</summary>

In Application Insights, through `ILogger` and the Azure Monitor OpenTelemetry package. In `Program.cs`, I add the package and set the connection string. Requests, dependencies and unhandled exceptions then arrive without more code. I log handled errors with `LogError(ex, "Payment failed for {OrderId}", id)`. The data lies in Log Analytics, so I can search it with KQL. I never log passwords, tokens or card numbers.

</details>

**The exceptions are in Application Insights. How do you find and read them?**

<details><summary>Answer</summary>

Open the resource, then Investigate and Failures. Choose the time. On the Exceptions tab, they're grouped by type, with a count. Click one and open a sample. The end-to-end view shows the request, all calls and the stack trace, which is the list of methods up to the error. For special questions, I use KQL on `AppExceptions` and filter by operation ID.

</details>

**How do you use Application Insights for an API or a function in production?**

<details><summary>Answer</summary>

For three things. Each day: request rate, errors and p95 on a dashboard. For alarms: failed requests and slow checkout. In a failure: first Failures, then one slow or broken trace, then the dependency that took the time. The application map shows which service is red. For functions, I also look at the trigger, the retries and the dead-letter queue.

</details>

**How do you debug an Azure Function in production?**

<details><summary>Answer</summary>

Not with a debugger on live traffic. First the scope: one message or all, since which release? Then the exception and trace by operation ID. If it's one message, I take a copy without personal data and run it locally or in test. If it's all, I check settings, identity, limits and the called service. Live metrics help to see if the repair works. Then I send the dead-letter messages again.

</details>

**Which logs would you not collect?**

<details><summary>Answer</summary>

Those that nobody has ever read. Success lines for each health check, full request bodies, debug level in production. They cost money and hide the important lines. Also nothing personal, because logs are copied to many places. My rule: a log line needs a reader and a question. For everything countable, I use a metric.

</details>

### Find the cause

**There's a production issue and very little information. How do you start?**

<details><summary>Answer</summary>

With four questions: who is hit, since when, what exactly fails, what changed? If a release or setting fits the time, I go back first. Then I follow one broken request through its trace. I write down one assumption, test it, and then the next. If there are no signals at all, I add logs at the borders of the system: incoming, outgoing, queue. Afterwards this missing signal becomes a task.

</details>

**The database is optimised, but the app is still slow. What do you do?**

<details><summary>Answer</summary>

I open a slow trace and look at where the time goes. Often it's many small calls, calls in a row, blocked threads or too big answers. I repair the largest part first: load together, run in parallel, use `await`, send pages, cache. Slow work goes into a queue. Then I repeat the same load test. More servers come last, because they don't make waiting shorter.

</details>

**A system has an old app, a new Web API and React, with a heavy database. How do you make all three faster?**

<details><summary>Answer</summary>

Measure each layer first. In the old app, change little: cache, and remove double queries. In the API: read only needed columns, pages, no query per row, async calls. In React: load only what is visible, keep answers in a client cache, and use debouncing. That means the search waits until the user stops typing for about 300 milliseconds. So "mango" is one call and not five.

*Also asked as: "An application is heavy on the database. How do you optimise performance across the legacy app, the Web API and the front end?"*

</details>

**How do you troubleshoot high CPU or memory?**

<details><summary>Answer</summary>

First ask if customers feel it. For CPU, I take a profile of a minute and see which method uses the time. Typical causes: endless retries, big JSON, a bad regular expression. For memory, I compare two dumps with some time between them and see which objects grow. Typical: a cache without a limit, or event handlers that are never removed. A restart or more instances buys time, but it isn't the repair.

</details>

**The app is only slow at peak time. Where do you look?**

<details><summary>Answer</summary>

At everything with a limit. Does the queue for threads or connections grow? Does the database reach its maximum? Does a partner answer "429, too many requests"? Is autoscale too late, because new instances need two minutes? I compare a quiet hour and the peak side by side. Repairs: scale earlier or by schedule, cache, and take slow work out of the request.

</details>

**How do you find a bottleneck in a system of many services?**

<details><summary>Answer</summary>

With distributed tracing. Each request carries one ID through all services. I sort the traces by duration and look for the longest span. Then I check that service: is it working or waiting? For queues, I compare the incoming and the finished messages per second. The place where work piles up is the bottleneck. After the repair, the next one appears, so I stop when the target is reached.

</details>

**How do you manage load in a large application, and how many users can it support?**

<details><summary>Answer</summary>

I measure it, because a server size gives no answer. First, I turn users into requests per second at the peak. Then I load test one instance, and after that the whole system, until something breaks. The result is a sentence such as "12,000 active users with p95 under 500 ms". To carry more, I cache, scale out, put slow work into queues and relieve the database. Rate limits protect everybody from one loud client.

</details>

**How do you monitor microservices?**

<details><summary>Answer</summary>

The same way for all: one OpenTelemetry package, one log format, one workspace, the same four numbers for each service. An application map shows who calls whom. Each service has an owner and a target. Then a few alarms on the customer's way, such as "order placed", across all services. Without the common ID, you have thirty log files and no story.

</details>

**You take over an old system without tests or documents. What is your 90-day plan?**

<details><summary>Answer</summary>

Days 1 to 30: understand and see. Which flows earn money, what breaks, who knows what? I add monitoring at once. Days 31 to 60: make it safe. Tests around the important flows, an automatic build, a tested backup. Days 61 to 90: improve one valuable part in small steps. No complete rewrite. The full takeover plan is in [handover](#win-handover).

</details>

**A large part of the system fails in the cloud. How do you find the root cause, and what do you do first?**
<details><summary>Answer</summary>

First I make it work again, then I look for the cause. I ask three questions. What changed in the last hour? Who is affected: all users, one region or one function? Is it us, or is it Azure? For the last one, I look at Service Health.

If there was a release, I go back to the old version before I understand everything. If one service is broken, I switch off the function that needs it. One person leads, and one person writes down the times. When users can work again, I follow one failed request through all services and find the cause. Then we write a review without blame, and each action gets an owner and a date.

*Also asked as: "Which steps help you to find the root cause of a big cloud failure, and to repair it fast?"*

</details>

### Releases

**CI or CD: what is the difference?**

<details><summary>Answer</summary>

CI means that each change is built and tested, many times a day. It finds mistakes early. CD has two meanings. With continuous delivery, each good build could go to production, but a person decides. With continuous deployment, it goes by itself. I'd start with delivery, and move to deployment when tests, numbers and the way back are good enough.

</details>

**What is a CI/CD pipeline?**
<details><summary>Answer</summary>

A CI/CD pipeline is a list of automatic steps that every code change goes through, always in the same way. It builds the code, tests it, and deploys it to a test environment and then to production.

The first part answers: is this change good? It builds, runs the tests, checks the packages and makes one artifact. The second part takes this artifact through each environment. So nobody copies files by hand, and each release leaves a record.

I write the pipeline as a YAML file in GitHub Actions or Azure DevOps. The file lives beside the code. The limit: a pipeline is only as good as its tests. With weak tests, it brings mistakes to the customers faster.

*Also asked as: "How does a CI/CD pipeline work?"*

</details>

**Should you build separately for every environment?**
<details><summary>Answer</summary>

No. I build once and deploy the same artifact to test, staging and production, and only the configuration changes.

If I build again for production, I ship something that nobody has tested. A package can have a newer version than yesterday, or the build machine can be different. So the pipeline stores one artifact with a version number, for example a zip file or a container image.

What differs stays outside the artifact: addresses, sizes, feature flags and secrets. They come from app settings and Key Vault. One case needs care: a front end often gets its settings while it's built. Then I load them from a small file when the app starts.

*Also asked as: "Do you build once, or again for each environment?"*

</details>

**How do you deploy without downtime on App Service or AKS?**

<details><summary>Answer</summary>

App Service: deploy to a staging slot, warm up, test, send 10% of the traffic, then swap. AKS: a rolling update with a readiness probe, so a pod gets traffic only when it's ready. For canary, use a gateway with weights. In both cases: at least two instances, database changes that fit both versions, sessions outside the app, and an automatic way back if errors rise.

*Also asked as: "How would you deploy a new version without downtime?"*

</details>

**What must you watch with deployment slots?**

<details><summary>Answer</summary>

Four things. Settings that belong to one place, such as the test database, must be marked as slot settings. Otherwise they travel with the swap. The slot shares CPU with production, so a load test there hurts customers. Functions with a queue trigger also run in the slot and take real messages. And a swap back doesn't undo a database change. Slots need the Standard tier or higher.

</details>

**How does rollback work when a release is bad?**
<details><summary>Answer</summary>

I swap the deployment slots back, or I deploy the last good artifact again. I don't build the old version a second time, because the stored artifact is the one that was tested.

For Azure Functions, the plan decides. Premium and Dedicated have slots, so a swap brings the old version back. Flex Consumption has no slots, so the pipeline deploys the previous package again. In AKS, the Deployment goes back to its previous revision.

The limit is the database. A rollback of the code doesn't undo a change of a table. So I first add the new column and let both versions work. I delete the old column some releases later.

*Also asked as: "What about rollback?" · "How do you roll back an Azure Functions deployment?" · "What is your rollback plan?" · "What about rollback?"*

</details>

**What is a composite action, and when do you use a reusable workflow?**

<details><summary>Answer</summary>

Both belong to GitHub Actions and avoid copies. A composite action bundles several steps into one step, for example: install .NET, restore, build, test. It runs inside your job. A reusable workflow bundles whole jobs, with their own machines, environments and approvals. So: the same steps in ten services, composite action. The same way to production for ten services, reusable workflow. In Azure DevOps, templates do this job.

</details>

**What is GitHub Actions for Azure?**

<details><summary>Answer</summary>

Ready actions that sign in and deploy to Azure from a GitHub workflow, for example to App Service, Functions or AKS. The important part is the sign-in. With OpenID Connect, GitHub gives the job a short-lived token, and Entra ID trusts exactly this repository and environment. So there's no password in GitHub that could be stolen or could expire.

</details>

**How do you build CI/CD for Azure Functions, and which ways to deploy exist?**

<details><summary>Answer</summary>

Build, test, publish one zip file, sign in with OpenID Connect, deploy, then call a health path and watch the errors. Ways to deploy: a zip package is the normal one. A container image, if you need special libraries. Direct from Visual Studio only for learning. On Premium and Dedicated, I use slots. Flex Consumption has no slots, but rolling updates, which are still in preview.

*Also asked as: "Which Azure Functions deployment methods are there, and why?" · "Azure function deployment methods"*

</details>

**What are release gates?**

<details><summary>Answer</summary>

Automatic checks before the next stage. For example: no open critical alarm, security scan passed, not in the freeze time before the festival. An approval is different: a person says yes. In Azure Pipelines, both are "approvals and checks" on an environment. Use few of them. If a gate has never stopped anything in a year, it only costs time.

</details>

**How do you deploy the Azure services themselves?**

<details><summary>Answer</summary>

From files, never by hand in production. Bicep or Terraform files live beside the code. A pull request shows the planned changes, with `what-if` or `plan`. After the review, a pipeline applies them, first to test, then to production. People have only read access there. So we can build the second region from the same files, and each change has an author.

</details>

**How do you set environment variables for an app in Azure App Service?**
<details><summary>Answer</summary>

I add them as app settings, in the portal under "Environment variables", or better with Bicep or the Azure CLI. App Service gives them to the app as environment variables when it starts.

In .NET, an app setting wins over the same value in `appsettings.json`. For a nested name I write two underscores, such as `Bus__Queue`, because that works on Linux too. A value that belongs to one slot is marked as a slot setting.

A secret isn't there as plain text. It's in Key Vault, and the app setting holds only a reference. The app reads it with its managed identity. The limit: each change restarts the app, so I don't do it at a busy time.

*Also asked as: "How can I configure App Service environment variables?" · "Where do app settings go in App Service?"*

</details>

**After the deployment, the .NET app on App Service doesn't work. What do you check?**

<details><summary>Answer</summary>

First swap back, so customers can work. Then, in this order: did the deployment finish, and does the app start? Log stream shows errors at the start. Is the .NET version right? Is a setting or Key Vault reference missing? May the managed identity read the database? Do DNS and private endpoints work from the app? Most cases are a missing setting or missing rights.

</details>

### AWS

**CloudWatch, CloudTrail or GuardDuty: what is the difference?**

<details><summary>Answer</summary>

CloudWatch holds metrics, logs and alarms: is the system healthy? CloudTrail records calls to the AWS API: who deleted this bucket, when, from where? GuardDuty reads CloudTrail, network flow logs and DNS logs, and reports strange behaviour, for example a key used from an unknown place. For a slow app, I open the first one. For a deleted resource, the second. For a possible attack, the third.

</details>

**Does CloudTrail show who read a file in S3?**

<details><summary>Answer</summary>

Not by default. The free event history has management events of the last 90 days, such as creating or deleting a bucket. Reading an object is a data event. You must switch it on in a trail, and it costs per event. For a bucket with invoices, I'd switch it on. For product photos, I wouldn't.

</details>


## Say it in an interview

**1. "How do you monitor your system?"**

> "I start with the customer. For a shop, that's orders per minute, errors and the p95 of the checkout. These three may wake somebody. Everything else is for the morning. All services send logs, metrics and traces with OpenTelemetry to Application Insights, and all data is in one Log Analytics workspace. So one ID shows the whole way of an order. I avoid alarms on CPU alone, because a busy server isn't a problem in itself. And I look at the amount of logs, because it can become expensive. If we ran many clusters, I'd add managed Prometheus for them."

Put your own example here: an alarm that found a problem before customers did, or one that you deleted.

**2. "The API is slow. What do you do?"**

> "I ask three things first: which call, since when, and for whom. If it began with a release, I go back and search in peace. Then I open one slow trace. It shows if the time is in the database, in another API or in our own code. Often the servers aren't busy at all, they wait. A typical case is one call for each order line. 40 calls of 150 milliseconds are 6 seconds. More servers don't help there. We load everything in one call. Then I run the same load test again, and add an alarm on p95, not on the average."

Put your own example here: a slow call that you repaired, with the time before and after.

**3. "How do you release without risk?"**

> "Without risk doesn't exist, but I can make a mistake small and short. The pipeline builds one artifact and tests it. It goes to a staging slot, warms up, and places a test order. Then 10% of the customers get it for 15 minutes. If errors and p95 are fine, we swap. If not, we set the traffic back to zero. Database changes always fit both versions, because the way back must stay open. For a small internal tool, I'd leave out the canary. With a few requests an hour, it can't tell you anything."

Put your own example here: a release that you took back, and what you changed afterwards.

## Check your understanding

**1. The average is 200 ms and stable. Support gets complaints about slow pages. How does this fit together?**

<details><summary>Answer</summary>

The average hides a small slow group. Look at p95 and p99, and split by page, city and instance. Maybe customers with 500 old orders wait for 5 seconds, and there are only a few of them.

</details>

**2. An app on six instances gets 300 requests a second. Sampling is at the default. You search for order 4711 and find nothing. Why?**

<details><summary>Answer</summary>

The default keeps about 5 traces a second, and the limit works in each app instance. Each instance gets 50 requests a second, so about one in ten is kept. In .NET, logs of dropped traces are dropped too. For orders, raise the rate, or write one business record per order into the database.

</details>

**3. The security team asks who opened a port in the network last Tuesday. Where do you look?**

<details><summary>Answer</summary>

In the activity log on Azure, or in CloudTrail on AWS. Both record changes and the identity behind them, for 90 days by default. Application Insights knows nothing about this. If they often ask about older changes, send the activity log to the workspace.

</details>

**4. You swap the slots, and production now writes to the test database. What went wrong?**

<details><summary>Answer</summary>

The connection setting wasn't marked as a slot setting, so it travelled with the app. Swap back at once and move the wrong orders by hand. Then mark the setting, and let the app check at its start if environment and database fit together.

</details>

**5. The canary with 10% looks good after two minutes. May you go to 100%?**

<details><summary>Answer</summary>

Look at the number of orders first. At 2 orders a second, 10% is 12 orders a minute, so 24 orders. One failure among them says little. Wait 15 minutes or more. Also check slow effects, such as memory. Some mistakes show up only after hours.

</details>

> **Mini-challenge:** you have two hundred alarms and one free day. How do you bring order into them?

<details><summary>Answer</summary>

Take the list of the last 90 days. For each alarm, ask: did somebody do something because of it? If no, delete it or move it to a dashboard. Put doubles together. Keep phone alarms only for what customers feel. Write one line beside each: "If this rings, do this first." Ten good alarms are better than two hundred.

</details>

## Key takeaways

- **Metrics say that, traces say where, logs say why.** One ID connects them.
- Application Insights is the view for apps, Log Analytics is the store for everything.
- **Wake people for customers' pain,** not for a busy CPU. Use p95, not the average.
- For a slow API: which call, since when, where in the trace. More servers come last.
- Know the default of sampling, before you search for one lost order.
- Release small, to a few users first, **with a way back in minutes**.

## What next?

- [Staying up](#why-recovery): what to do when a zone or a region fails
- [Azure Monitor in depth](#sre-azure-monitor) and [KQL](#sre-kql): settings and queries
- [Targets and error budgets](#sre-slos): the numbers behind good alarms
- [Observability and DevOps services](#azs-observability-devops): production checklists

## Sources

- Microsoft Learn, [Application Insights with OpenTelemetry](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-overview), [sampling](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-sampling): 5 traces a second, logs of dropped traces. [Code of the sampler](https://github.com/Azure/azure-sdk-for-net/blob/main/sdk/monitor/Azure.Monitor.OpenTelemetry.Exporter/src/Internals/RateLimitedSampler.cs): it counts inside one app process
- Microsoft Learn, [Classic API 2.x](https://learn.microsoft.com/en-us/azure/azure-monitor/app/api-filtering-sampling): end on 31 March 2027
- Microsoft Learn, [Failures and performance views](https://learn.microsoft.com/en-us/azure/azure-monitor/app/failures-performance-transactions), [live metrics](https://learn.microsoft.com/en-us/azure/azure-monitor/app/live-stream), [metrics in Application Insights](https://learn.microsoft.com/en-us/azure/azure-monitor/app/metrics-overview): effect of sampling
- Microsoft Learn, [Metrics](https://learn.microsoft.com/en-us/azure/azure-monitor/metrics/data-platform-metrics): each minute, 93 days
- Microsoft Learn, [Log retention](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-retention-configure), [table plans](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-platform-logs), [time until logs arrive](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-ingestion-time)
- Microsoft Learn, [Activity log](https://learn.microsoft.com/en-us/azure/azure-monitor/platform/activity-log): 90 days. [Alerts](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-overview): kinds of alarms
- Microsoft Learn, [Managed Prometheus](https://learn.microsoft.com/en-us/azure/azure-monitor/metrics/prometheus-metrics-overview): kept for 18 months
- Microsoft Learn, [Deployment slots](https://learn.microsoft.com/en-us/azure/app-service/deploy-staging-slots), [Container Apps blue-green](https://learn.microsoft.com/en-us/azure/container-apps/blue-green-deployment), [updates in Flex Consumption](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-site-updates), [ways to deploy functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-deployment-technologies)
- Microsoft Learn, [Azure Load Testing](https://learn.microsoft.com/en-us/azure/app-testing/load-testing/overview-what-is-azure-load-testing): JMeter and Locust
- Microsoft Learn, [Bicep](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/overview) and [Terraform or Bicep](https://learn.microsoft.com/en-us/azure/developer/terraform/comparing-terraform-and-bicep): first-day support, state file
- Microsoft Learn, [Approvals and checks](https://learn.microsoft.com/en-us/azure/devops/pipelines/process/approvals): release gates
- GitHub Docs, [Reusable workflows and composite actions](https://docs.github.com/en/actions/concepts/workflows-and-actions/reusing-workflow-configurations), [OpenID Connect](https://docs.github.com/en/actions/concepts/security/openid-connect)
- Google, [Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/): burn rate 14.4, two time windows
- Microsoft Learn, [percentilew()](https://learn.microsoft.com/en-us/azure/data-explorer/kusto/query/percentilesw-aggfunction): percentiles that count sampled rows with their weight
- AWS, [CloudWatch concepts](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/cloudwatch_concepts.html), [CloudWatch Logs](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/WhatIsCloudWatchLogs.html), [X-Ray and OpenTelemetry](https://docs.aws.amazon.com/xray/latest/devguide/xray-sdk-migration.html), [CloudTrail](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html), [GuardDuty](https://docs.aws.amazon.com/guardduty/latest/ug/what-is-guardduty.html), [ECS blue/green](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-blue-green.html)
- The numbers of Mango Basket are numbers of the story.
