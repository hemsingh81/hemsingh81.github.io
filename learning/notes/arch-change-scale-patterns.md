---
title: Chapter 9 · Strangler fig, queue-based load levelling and deployment stamps
track: Architecture Patterns on Azure
date: 2026-12-06
summary: Year two at MelaPass. The strangler fig retires the last of the monolith path by path behind API Management, a virtual waiting room levels the Diwali on the Common drop with a Service Bus queue and KEDA-scaled competing consumers, and a second deployment stamp opens in West Europe behind Front Door.
---

## In short

The patterns in this chapter are about **change** and **scale** over time, not inside one request. The **strangler fig** lets you replace an old system piece by piece while it keeps running, so you never bet the company on a big rewrite. **Queue-based load levelling** puts a queue between a crowd and a fragile system, so the crowd waits in an orderly line instead of knocking the door down. Several **competing consumers** then work through that line at a pace the system can handle. **Deployment stamps** copy the whole platform into a second, independent unit, so you can grow to new places and limit how much one failure can break. All three are about the same idea: grow without a cliff edge.

**You will learn:**

- How to retire a monolith safely, one route at a time, using Azure API Management as the switch, and how to know when it is really safe to turn the old system off.
- How a virtual waiting room works with a Service Bus queue, competing consumers and KEDA scaling on Container Apps, and why the **maximum** number of consumers is the real protection.
- How to be honest with fans about fairness and waiting times.
- What a deployment stamp is, how it differs from simply adding more servers, and what data residency means in plain words.
- When each of these patterns is worth its cost, and when it isn't.

## The MelaPass moment

It's 09:00 on the first Monday of year two, rain on the windows of the big room. Before anyone else arrives, Ujwala Sabnis has written three words on the whiteboard, one under the other: **OFF. WALL. EUROPE.** Then she calls the whole team in. The last twelve months went well: the booking saga, the outbox and the caches from [Chapter 8](#arch-data-workflow-patterns) held up through every drop. Now she has three things on her list, and they all land in the same year.

**One: switch off the old monolith.** `app-melapass-web-prod-uks`, Ganesh Mirajkar's first version, still runs on App Service. It serves the venue admin pages, gift vouchers, the old "my account" pages and the payout reports. About 22% of all requests still reach it. It runs on an out-of-support .NET version, it has its own App Service plan that MelaPass pays for every hour, and only Ganesh remembers how parts of it work. "Ganesh built the thing that got us here," Ujwala says. "Now I want to give him his evenings back."

**Two: the biggest drop MelaPass has ever sold.** **Diwali on the Common** returns, about a year after the month-9 crash. Milind Dabholkar, the product manager, says the promoter expects 40,000 fans in the first minute after 10:00. Rajendra Vaidya, who runs operations, has done the sums from the last load test: `booking-api`, `sqldb-booking` and the card payment partner can comfortably take about **600 new booking sessions a minute** (illustrative). "Forty thousand in a minute into something built for six hundred," he says. "That's not a spike. That's a wall."

**Three: Europe.** A European promoter group wants MelaPass to sell its events, starting with the **Monsoon Beats** European leg. Their contract asks that booking and personal data for their fans stays in EU datacentres. They also don't want their drops slowed down because a UK cricket final is selling at the same moment.

Pournima Lele, the junior developer, sums up what everyone is thinking. "Can't we just make everything bigger? Bigger App Service, more replicas, bigger database?"

Sudhir Karnik, the principal architect, smiles. "It depends, and here's on what. 'Bigger' fixes problems of size. These are problems of **change**, **shape** and **place**. A bigger monolith is still a monolith. A bigger front door still lets 40,000 people in at once. And a bigger UK South is still in the UK." He writes three patterns on the board:

Ganesh looks at the three words and laughs. "So: switch off my code, survive a crowd the size of a small town, and do it all again in another country. Before Christmas?"

"Not all at once," Sudhir says. "In that order, because each one teaches us something the next one needs."

| Problem | Pattern | One-line idea |
|---|---|---|
| Retire the monolith without a risky rewrite | **Strangler fig** | Route paths away from the old system one by one, until nothing reaches it |
| 40,000 fans hitting a system built for 600 a minute | **Queue-based load levelling** with **competing consumers** | Let fans join a queue; let workers admit them at a safe, steady pace |
| EU fans, EU data, EU drops that don't fight UK drops | **Deployment stamps** | Run a second, complete, independent copy of MelaPass in West Europe |

Here is how the year plays out:

```mermaid
timeline
  title MelaPass year two
  Quarter 1 : API Management starts routing monolith paths to new services
  Quarter 2 : The last monolith route moves and the old App Service goes quiet
  Quarter 3 : The virtual waiting room carries the Diwali on the Common drop
  Quarter 4 : A second deployment stamp opens in West Europe
```

> **In plain English:** scaling *up* means a bigger machine. Scaling *out* means more copies of one part. The three patterns in this chapter are about scaling **safely**: replacing parts while running, smoothing peaks, and copying the whole system when one copy is no longer enough.

## Strangler fig

### Strangler fig: The Simple Concept

**In plain English:** instead of replacing an old system in one risky jump, you put a switch in front of it and move its jobs to new code one small piece at a time, while customers keep using it. When the old system has nothing left to do, you turn it off.

In tropical forests there is a plant called the strangler fig. Its seed lands high up in an old tree. It sends roots down around the trunk, a few at a time. Year by year, the fig's roots thicken and join. One day the old tree inside has rotted away, and the fig stands on its own, in exactly the same shape. At no point was the forest without a tree there.

Now a more everyday picture: you are renovating a house while you live in it. You don't knock the whole house down and live in a tent for a year. You redo the kitchen, then the bathroom, then the bedrooms. Each room is closed for a short time, then used again. Eventually every room is new, and the house was never empty.

The **strangler fig pattern** works the same way for software:

1. Put a **façade** (a front door that can route requests) in front of the old system. All traffic goes through it.
2. Pick one small slice of behaviour, such as "gift vouchers". Build it new.
3. Change the façade so requests for that slice go to the new code. Everything else still goes to the old system.
4. Repeat, slice by slice. The old system gets smaller every time.
5. When nothing reaches the old system any more, switch it off.

| In the house renovation | In MelaPass |
|---|---|
| The house | Everything MelaPass serves on the web |
| The old rooms | Routes still served by `app-melapass-web-prod-uks` |
| The front hall that leads to every room | Azure API Management `apim-melapass-prod-uks`, the façade |
| Redoing one room | Moving one route group (for example `/vouchers/*`) to a new service |
| The new rooms | `payments-api`, `web-bff`, `catalogue-api` and Azure Functions |
| Closing the room briefly, then reopening | A canary: send a small share of traffic to the new code first |
| Knocking down the last old wall | Stopping and deleting the old App Service |

> **Aha!** The strangler fig is not mainly a technical pattern. It is a **risk** pattern. Every step is small, reversible, and delivers value on its own. If the project stops halfway, you still have a working system, which is never true of a half-finished big rewrite.

**Where the analogy breaks:** a real strangler fig keeps growing whether anyone tends it or not. A software migration stops the moment nobody owns the next slice, and a half-strangled system, with two codebases and two sets of bills, can sit there for years. The pattern only works with a named owner, a list of remaining routes and a date for each.

### Strangler fig: How It Works (The Flow)

MelaPass already has the façade. Since [Chapter 6](#arch-gateway-bff), every request comes through Front Door and API Management. That makes the strangler fig much easier.

1. A fan or venue sends a request over HTTPS to **Azure Front Door** `afd-melapass`.
2. Front Door passes it to **API Management** `apim-melapass-prod-uks`.
3. API Management matches the path. Route groups that have already moved go to their new homes: `/vouchers/*` to `payments-api`, `/account/*` to `web-bff`, `/payouts/*` to the payout reports in Azure Functions, and `/venues/*` to `catalogue-api`.
4. Anything that doesn't match a moved route falls through to a catch-all API (`/*`) whose backend is the old App Service.
5. Week by week, more routes move, and the monolith's share of traffic shrinks until it reaches zero.

```text
Fan or venue
    | (1) HTTPS
    v
+-------------------+
| Azure Front Door  |
+-------------------+
    | (2)
    v
+-------------------+   (3) route by path
| API Management    |   /vouchers/*  ------> payments-api
| the facade        |   /account/*   ------> web-bff
|                   |   /payouts/*   ------> Functions
|                   |   /venues/*    ------> catalogue-api
+-------------------+
    | (4) everything else: /*
    v
+----------------------------+
| App Service (the monolith) |
| app-melapass-web-prod-uks  |
+----------------------------+
    (5) its traffic shrinks route by route until it is zero
```

Read the diagram top to bottom: every request passes the same two doors. The only thing that changes over time is the routing table on the right of API Management. The monolith never knows it is being replaced; it just gets fewer calls.

This is what "fewer calls" looked like at MelaPass, measured in Application Insights:

```text
Share of all requests still served by the monolith
(one # = 1 percent of requests)

start    [######################] 22
week 3   [#################     ] 17  payouts moved
week 6   [##########            ] 10  vouchers moved
week 9   [####                  ]  4  account moved
week 11  [                      ]  0  venues moved
week 15  switched off after 30 quiet days
```

Each row is a short, safe step. The last row is the important one: the team didn't switch off the monolith the day its traffic hit zero. They waited 30 days to catch rare callers, such as month-end jobs.

**A worked slice: the vouchers canary, day by day.** Here is the second slice as Rajendra's notes recorded it (numbers illustrative).

| Day | Share to `payments-api` | Error rate, old vs new | p95 time, old vs new | Decision |
|---|---|---|---|---|
| 1 | 10% | 0.20% vs 0.21% | 420 ms vs 180 ms | Hold, watch for a full day |
| 2 | 10% | 0.19% vs 1.9% | 410 ms vs 190 ms | **Roll back**: new endpoint rejected vouchers with lower-case codes |
| 3 | 0% | Fix shipped, test added | | |
| 4 | 10% | 0.20% vs 0.18% | 415 ms vs 175 ms | Hold |
| 5 | 50% | 0.21% vs 0.17% | | Hold |
| 6 | 100% | | | Old code stays for two weeks, untouched |

The day-2 rollback took 40 seconds: one policy change, no deployment. That's the whole point of the pattern. The bug reached 10% of voucher users for a few hours instead of all of them for a day.

**Moving one slice, step by step.** For each route group, the team follows the same small recipe:

1. Build the new endpoint and its data. If the new service needs data the monolith owns, copy it across and keep it in sync until the switch (or let the new service call the old one through a thin translation layer, an **anti-corruption layer**, for a while).
2. Add a backend in API Management for the new service.
3. **Canary**: send 10% of the traffic for that route to the new service. Compare errors and response times in Application Insights.
4. Go to 100%. Keep the old code in place for two weeks, untouched.
5. Delete the old code from the monolith.

**When something goes wrong:**

- **The new route is broken.** Flip the backend in API Management back to the monolith. It takes seconds, needs no deployment, and is the reason the old code stays in place for two weeks after each move.
- **A hidden caller bypasses the façade.** Something calls `app-melapass-web-prod-uks.azurewebsites.net` directly, not through API Management. You switch off the monolith and that thing breaks. Before switching off, watch the App Service's own request logs for 30 days, and lock the App Service with **access restrictions** so it only accepts traffic from API Management. Anything that breaks then breaks early, while it's easy to undo.
- **Data drifts between old and new.** During the move, a voucher can be redeemed in the old pages and the new API at the same time. Pick one owner for each piece of data at each moment, and move the write side in one clear step.

**Edge cases and exceptions:**

- **Zero requests is not zero work.** A monolith can do things nobody asks it to: scheduled WebJobs, timers in the app, emails sent at midnight. MelaPass's monolith, for example, still sent the reminder emails for vouchers about to expire, and request graphs say nothing about that. Before switch-off, list every scheduled job and outbound call, and move each one, like a route.
- **Sign-in shared across old and new.** Fans move between old pages and new ones in one visit. If the monolith set its own sign-in cookie, the new pages must accept the same identity, or fans are asked to log in again halfway through. Move sign-in to the shared identity provider early, before the busy routes.
- **Links the monolith writes.** Old pages may contain absolute links to `app-melapass-web-prod-uks.azurewebsites.net`. Every click on one bypasses the façade. Search the old code and templates for its own host name and replace it with the public one.
- **Sticky canaries need a stable key.** "Hash the fan's id" sounds simple, but .NET's `string.GetHashCode()` is randomised per process, so two gateway instances would put the same fan in different groups. Use a stable hash of the id, or set a cookie on the first visit and route on that. Check the current API Management docs for what policy expressions allow.

### Strangler fig: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Global entry | **Azure Front Door** `afd-melapass` | TLS, WAF and caching at the edge; unchanged during the migration | — |
| The façade | **Azure API Management** `apim-melapass-prod-uks` | Path-based routing, backends, policies for canaries and header rewrites; already in place since Chapter 6 | Front Door rules engine (route by path at the edge); Application Gateway path rules; a YARP reverse proxy on Container Apps |
| The old system | **Azure App Service** `app-melapass-web-prod-uks` | Keeps running unchanged until switch-off | — |
| The new homes | **Azure Container Apps** (`payments-api`, `web-bff`, `catalogue-api`) and **Azure Functions** `func-melapass-tickets-prod-uks` | Services built in Chapters 2 and 4 | — |
| Shared data during the move | **Azure SQL Database** on `sql-melapass-prod-uks` | The monolith's tables are moved to their new owners one slice at a time | — |
| Knowing when it's safe | **Application Insights** `appi-melapass-prod-uks` and App Service logs in `log-melapass-prod-uks` | Request counts per route, per backend, over time | — |
| Locking the old door | App Service **access restrictions** | Only API Management may call the monolith | Private endpoint for the App Service |

```mermaid
flowchart TB
  user["Fans, venues and admins"] --> afd["Azure Front Door"]
  afd --> apim["Azure API Management<br/>the facade"]
  apim --> pay["payments-api<br/>vouchers"]
  apim --> bff["web-bff<br/>account pages"]
  apim --> cat["catalogue-api<br/>venue admin"]
  apim --> func["Azure Functions<br/>payout reports"]
  apim --> mono["Azure App Service<br/>the old monolith"]
  mono --> sql["Azure SQL Database"]
  pay --> sql2["Azure SQL Database<br/>payments data"]
  apim --> appi["Application Insights<br/>requests per route"]
```

**Build it: a canary for one route.** This is an API Management policy on the Vouchers API. It sends about 10% of calls to the new `payments-api` backend and the rest to the monolith. The backends (`payments-api` and `monolith-web`) are defined once in API Management. Shape only — check the current policy reference.

```xml
<policies>
  <inbound>
    <base />
    <choose>
      <!-- Canary: about 1 call in 10 goes to the new service. -->
      <when condition="@(new Random().Next(100) >= 90)">
        <set-backend-service backend-id="payments-api" />
      </when>
      <!-- Everyone else stays on the old monolith for now. -->
      <otherwise>
        <set-backend-service backend-id="monolith-web" />
      </otherwise>
    </choose>
  </inbound>
  <backend><base /></backend>
  <outbound><base /></outbound>
  <on-error><base /></on-error>
</policies>
```

When the canary looks healthy, the `choose` block is replaced by a single `set-backend-service` pointing at `payments-api`. Rolling back is the same change in reverse. In real use, make the canary "sticky" (for example, choose by a hash of the fan's id) so one fan doesn't bounce between old and new pages.

> **Interview tip:** if asked "how would you migrate a monolith?", start with "I wouldn't rewrite it. I'd put a façade in front and strangle it route by route." Then say how you would know you're done: traffic per route, a quiet period, and locking the old door before switching it off.

### Strangler fig: Real-World Use Case

**The problem.** Ganesh had tried to plan a full rewrite of the remaining monolith pages back in month 14. The estimate came back at five months with no releases in between, and Milind couldn't wait five months for new voucher features. The plan was dropped. A year later, the monolith was still there, and still fragile.

**The choice.** Sudhir asked Rajendra for one report: every route group the monolith served, with requests per day and how risky it would be to break. They sorted it by "least risky first":

| Order | Route group | New home | Why this order |
|---|---|---|---|
| 1 | `/payouts/*` (reports for venues) | Azure Functions | Read-only, used by 30 venue staff; safe to learn on |
| 2 | `/vouchers/*` | `payments-api` | Small, clear, and Milind wanted new voucher features |
| 3 | `/account/*` | `web-bff` | Busy, but mostly reads |
| 4 | `/venues/*` (venue admin) | `catalogue-api` | Highest risk: venues rely on it on show days |

Pournima took the first slice with Ganesh pairing. It took eight days, including the canary. By the fourth slice, a route group took about two weeks.

**The surprise.** Traffic to the monolith hit zero in week 11. During the 30-day quiet period, Rajendra's alert fired: a trickle of calls was still reaching the App Service directly. It was an older model of gate scanner, still configured with the monolith's own address for ticket look-ups. Nobody had remembered it. The team moved those scanners to the proper venue-scanner route in API Management, then switched on access restrictions. Had they switched off the monolith on day one, a gate would have stopped scanning on a show night.

**The outcome.** In week 15, the App Service and its plan were stopped, then deleted a month later. MelaPass no longer pays for that plan, the out-of-support runtime is gone, and Ganesh no longer gets called about it. Ujwala had her result, and Ganesh got his evenings back.

**In other industries:** most banks and insurers replace their old core systems this way, putting a gateway in front of the mainframe and moving one product or one screen at a time, sometimes over several years.

#### Picking the next slice

Sudhir's "least risky first" order wasn't a guess. For each route group the team scored two things: how much harm a bad move could do (who uses it, on which days, and whether it writes money or tickets), and how much the move was worth (features waiting on it, cost, the out-of-support runtime). Plotted together, the order almost picks itself.

```mermaid
quadrantChart
  title Monolith route groups at MelaPass
  x-axis Low risk of a bad move --> High risk
  y-axis Low value of moving --> High value
  quadrant-1 Do carefully, later
  quadrant-2 Do first
  quadrant-3 Do early to learn
  quadrant-4 Question whether to move
  Payout reports: [0.2, 0.35]
  Vouchers: [0.3, 0.8]
  Account pages: [0.55, 0.55]
  Venue admin: [0.85, 0.7]
```

Payouts sit low on both axes, which made them the perfect first slice: a safe place to learn the recipe. Vouchers were low risk and high value, so they came straight after. Venue admin was valuable but risky, so it went last, when the team had done the recipe three times. A route group that is high risk and low value, such as a rarely used admin screen, is a candidate to **retire** rather than move: ask whether anyone still needs it.

**When is a slice really done?** MelaPass used four exit checks per route group: the façade sends 100% to the new home; the old code for it has been deleted, not just bypassed; the data it writes has exactly one owner; and its dashboards and alerts point at the new service. A slice that passes three of the four isn't done; it's the start of the 80% stall the trade-offs table warns about.

### Strangler fig: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Low risk: every step is small and can be rolled back in seconds | Slow overall: the old and new systems run side by side for months |
| Delivers value continuously; no "frozen" months | You pay for both systems during the migration |
| The business keeps shipping features during the migration | The façade becomes a critical single point; it must be highly available |
| Teaches the team the new platform gradually | Shared data is the hard part; it needs clear ownership at every step |
| Easy to stop halfway and still have a working system | Without discipline, migrations stall at 80%, leaving two systems for ever |

> **Boundary check:** the strangler fig only works where you can **intercept** calls. It does nothing for clients that call the old system directly and can't be changed, and nothing for a database that every system shares; that needs its own data migration plan. You also pay for two systems until the last slice moves, so a migration with no end date is a cost, not a safety net.

> **Mini-challenge:** during the vouchers canary, a venue manager reports: "I redeemed voucher V-221, and the next page said it was still unused. I pressed refresh and it said redeemed." Nothing is broken in either system's logs. What's going on, and what two changes fix it?

<details><summary>Answer</summary>

The canary in the policy above picks old or new **per request**, at random. The manager's redemption went to one system and the next page view went to the other, which hadn't caught up yet because the two were still syncing the voucher table. Fix one: make the canary **sticky**, so one user stays on one side for the whole canary (a stable hash of their id, or a cookie). Fix two: give vouchers **one owner** for writes and reads during the move, so both sides read the same truth, as the "data drifts" point says. Sticky routing hides the symptom; one owner removes the cause.

</details>

**Use it when:**

- An old system still works and earns money, but is hard to change or expensive to run.
- You can put a façade in front of it (an API gateway, reverse proxy or routing layer).
- The business can't accept a long freeze or a risky "big bang" switch-over.
- The team has the skills to run both systems for a while, and the operations discipline to finish.

**Avoid it when:**

- The old system is small enough to rewrite and switch over in a few weeks with low risk.
- You can't intercept the calls to the old system (for example, clients you don't control talk to it directly and can't be moved).
- The old system is being shut down anyway, with no replacement needed.
- Most of the work is in shared data that can't be split route by route; then plan the data migration first.

**Rule of thumb:** never rewrite what you can strangle, and never switch off what you haven't watched sit quiet for a month.

> 🔗 **Deep dive:** [Design Patterns: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) covers the mechanics and boundaries, and [Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer) covers translating between old and new models. [Services: canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) goes deeper on safe rollouts.

## Queue-based load levelling

### Queue-based load levelling: The Simple Concept

**In plain English:** when far more work arrives at once than a part of your system can handle, you don't make that part bigger; you put a waiting line in front of it. Everyone gets a place, and the part works through the line at a pace it can sustain.

Think of a popular bakery on a Saturday morning. At 8:00 the doors open and 200 people want bread. If everyone pushed to the counter at once, nobody would be served, the staff would panic, and someone would get hurt. So the bakery uses a ticket machine. You take a number and wait. Three staff behind the counter call "next!" whenever they are free. The crowd arrives in one big rush, but the counter works at a **steady pace**. When it gets busy, the bakery can open a fourth till, but only as many tills as the ovens can keep up with.

That is **queue-based load levelling**. A **queue** sits between a sudden flood of work and the part of the system that can only handle so much per minute. The flood fills the queue. The workers empty it at a safe pace. The queue is a **shock absorber**.

The workers behind the counter are the **competing consumers** pattern. Several copies of the same worker read from one queue. Each message goes to exactly one of them. They "compete" for the next message, which spreads the work and keeps going if one worker stops.

| In the bakery | In MelaPass |
|---|---|
| The Saturday morning crowd | 40,000 fans arriving at 10:00 for Diwali on the Common |
| Taking a numbered ticket | Joining the virtual waiting room: one message per fan in the Service Bus queue `waiting-room` |
| The ticket display ("now serving 1,201") | The waiting page, showing each fan's place and estimated wait |
| Staff calling "next!" | `waiting-room-worker` replicas taking the next message |
| Opening another till | KEDA adding a replica when the queue is long |
| Only as many tills as the ovens allow | A **maximum** of 6 replicas, so booking never sees more than 600 fans a minute |
| Being served | Getting an admission pass and booking seats through the saga |

> **Aha!** The queue doesn't make the system faster. It makes the system **survive**. The work still takes as long as it takes. What changes is that fans wait in an orderly line with a clear place, instead of hammering refresh while the site falls over.

**Where the analogy breaks:** in a bakery, you can see the line and count the heads in front of you, and you'd notice if 500 people walked in with the same face. Online, fans can't see anyone else, so they only trust the line if the page tells them the truth, and bots can join under many accounts. The infrastructure is the easy part; trust and fairness are the design work.

### Queue-based load levelling: How It Works (The Flow)

1. At 09:45 the event page switches to waiting-room mode. The page itself is static and cached by Front Door, so it costs almost nothing to serve 40,000 times. At 10:00:00, the **Join** button goes live, and fans press it.
2. `web-bff` or `mobile-bff` checks that the fan is signed in and hasn't already joined this drop (one place per account). Then it sends one small message to the Service Bus queue `waiting-room`: the fan id, the event id and the time they joined. Service Bus gives each message a **sequence number**, which becomes the fan's place in line.
3. Several replicas of `waiting-room-worker` (the competing consumers) read the queue. Each one takes the next message, admits that fan, and completes the message. Each replica admits at most 100 fans a minute.
4. "Admitting" means writing a short-lived **admission pass** to Azure Managed Redis (valid for 10 minutes) and updating the "now serving" sequence number. **KEDA** (Kubernetes Event-driven Autoscaling, built into Container Apps) watches the queue length and adds replicas, up to a hard **maximum of 6**. Six replicas times 100 a minute is 600 a minute: the safe rate Rajendra measured.
5. The fan's page checks its status every 20 seconds. When "now serving" passes their number, the page shows "It's your turn", and the fan books seats through the normal saga from [Chapter 8](#arch-data-workflow-patterns). API Management rejects any booking without a valid pass.

```text
40000 fans at 10:00
  | | | | |  (1) join
  v v v v v
+--------------+
| web-bff and  |
| mobile-bff   |
+--------------+
       | (2) one small message per fan
       v
+-----------------------------------------+
| Service Bus queue: waiting-room         |
| [40000] ... [1203] [1202] [1201]  -->   |
+-----------------------------------------+
       |              |              |
       | (3) competing consumers take the next fan
       v              v              v
  +----------+   +----------+   +----------+
  | worker 1 |   | worker 2 |   | worker 6 |
  +----------+   +----------+   +----------+
       |              |              |
       +--------------+--------------+
                      | (4) admission pass in Redis
                      v at most 600 fans a minute
            +--------------------+
            | booking-api and    |
            | the booking saga   |  (5) the fan books
            +--------------------+
```

Follow the numbers from top to bottom. Everything above the queue is cheap and fast: it only records "this fan wants in". Everything below the queue happens at a controlled pace. The six workers are the only gate, and their maximum count is the speed limit.

Here is the same story as numbers, which is how Sudhir explained it to Ujwala:

```text
Arrivals per minute (one * = 2000 fans)
10:00  ********************  40000
10:01  ***                    6000
10:02  *                      2000

Admitted to booking per minute (the same scale)
10:00  .                       600
10:01  .                       600
10:02  .                       600
...    the queue absorbs the difference
```

The top chart is the wall of fans. The bottom chart is what `booking-api` actually feels: a flat, comfortable line. The queue holds the difference.

**Working out the numbers on the waiting page.** Every number on the page comes from simple arithmetic, so it can be honest. Take a fan at place 30,000, at 10:05, when "now serving" is 3,000 (illustrative).

| Question | Sum | Answer |
|---|---|---|
| How many fans are ahead? | 30,000 − 3,000 | 27,000 |
| How long is the wait? | 27,000 ÷ 600 a minute | about 45 minutes |
| How many orders can 12,000 tickets make? | 12,000 ÷ 2.5 tickets an order | about 4,800 |
| How many admitted fans until sold out, if about 80% buy? | 4,800 ÷ 0.8 | about 6,000 |
| How long until sold out? | 6,000 ÷ 600 a minute | about 10 minutes |

So the fan at place 30,000 is told, kindly, at 10:00: "You're about 45 minutes away, and tickets are likely to sell out before then." The real drop sold out in 11 minutes, close to the sum. This is **Little's Law** at work: the wait is the queue length divided by the rate you serve it, and the rate is the one number you control. [System Design: Little's Law](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) shows the same formula sizing thread pools and connection pools.

**Fairness, honestly.** A waiting room raises hard questions, and fans notice when the answers are bad. MelaPass made these choices on purpose:

- **Early arrivals are shuffled once.** Fans who load the page between 09:45 and 10:00 are put in a random order at 10:00, by a small job that sends their messages in shuffled order. Otherwise, the fastest internet connection and the busiest bots win. After 10:00, it is first come, first served.
- **"Roughly in order", not "exactly in order".** With several competing consumers, fan 1,201 might be admitted a second before fan 1,200. Exact order would need a single consumer or Service Bus sessions, which would remove the parallelism. At a pace of 600 a minute, a one-second difference is fair enough, and the team says so in the FAQ.
- **One place per account.** Opening ten tabs does not give you ten places. Refreshing does not lose your place, because the place belongs to the account, not the browser tab.
- **Tell people the truth early.** There are 12,000 tickets (illustrative). At about 2.5 tickets per order and most admitted fans buying, that is roughly 5,000 orders. A fan at place 30,000 is very unlikely to get tickets. The page says so, kindly, with the estimated wait, instead of letting them wait an hour for "sold out".
- **Sold out means sold out, at once.** When the last seat is sold, a flag in Redis flips. Every waiting page shows "sold out" within 20 seconds, and the workers drain the remaining messages quickly.

**When something goes wrong:**

- **A worker crashes halfway through admitting a fan.** Its message lock expires and Service Bus gives the message to another worker. Admission must therefore be idempotent: writing the same pass twice for fan 1,201 is harmless.
- **Admitted fans don't use their pass.** Some walk away. The pass expires after 10 minutes, and the workers can admit a few extra fans to keep booking busy. Without this, a share of the 600-a-minute budget goes to empty chairs.
- **Someone sets the maximum replicas too high.** KEDA happily scales to 30 workers, the queue empties fast, and 3,000 fans a minute hit `booking-api`, which falls over. The waiting room has quietly become a very expensive way to do nothing. The maximum is a business limit, written down and reviewed, not a tuning knob.
- **The queue itself is throttled.** Service Bus has throughput limits per namespace and tier. Load-test the join step at the expected peak, and check the current quotas for your tier.

**Edge cases and exceptions:**

- **Fans who leave the line.** Many fans close the tab at place 20,000. Their messages still sit in the queue. Give each message a **time-to-live** that matches the drop, and have the worker skip fans whose page hasn't checked in for a few minutes, so a slot isn't wasted on someone who's gone.
- **A message that can never succeed.** A fan account deleted during the drop makes admission fail every time. After the maximum delivery count, Service Bus moves it to the **dead-letter queue**, so it can't block the line. Alert on the dead-letter count, not on each failure.
- **Scale-in at the end.** When the queue empties, KEDA removes replicas. A replica stopped mid-admission must finish or release its message. The worker listens for the shutdown signal, stops taking new messages and completes the one in hand.
- **One fan, many accounts.** "One place per account" doesn't stop a ticket tout with 300 accounts. The WAF rate limit, sign-up checks such as account age and a verified phone number, and a per-card order limit at payment share that job.

> **Boundary check:** a queue only levels **bursts**. If work arrives faster than you serve it for hours, not minutes, the line grows without end and the wait becomes absurd; then you need more real capacity, not a longer queue. And a queue can't help a caller who needs the answer **now**, such as a scanner at the gate.

#### What "competing" really means on Service Bus

The competing consumers in the diagram aren't racing in any dramatic sense. Service Bus hands out messages with **peek-lock**: when a worker receives the fan's message, it's locked to that worker for a lock duration (MelaPass uses 30 seconds), and invisible to the other workers. Three things can then happen:

| What the worker does | What Service Bus does | What it means for the fan |
|---|---|---|
| Admits the fan and **completes** the message | Deletes the message | Admitted exactly as planned |
| Crashes, or takes longer than the lock | The lock expires and the message becomes visible again; another worker takes it | Admitted a little later, possibly twice, which is why admission is idempotent |
| Finds a permanent problem and **dead-letters** it | Moves it to the dead-letter queue | Not admitted; the team looks at it |

This is **at-least-once** delivery ([Messaging: at-least-once, ack after](#messaging-delivery/h-at-least-once-ack-after)): every message is handled at least once, and occasionally twice. Two settings matter for a waiting room. **Prefetch** lets a worker grab a batch of messages in advance; keep it small, or one worker hoards fans while others sit idle and the "roughly in order" promise gets rougher. And the **lock duration** must comfortably exceed the time to admit one fan, or messages bounce between workers. Check the current Service Bus docs for the limits on both.

### Queue-based load levelling: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Static waiting page | **Azure Front Door** `afd-melapass` with caching and a WAF rate-limit rule | Serves the page from the edge; slows down bots before they reach Azure | Static Web Apps behind Front Door |
| Join endpoint | `web-bff` and `mobile-bff` on **Azure Container Apps**, behind **Azure API Management** | Checks sign-in and one-place-per-account | — |
| The line | **Service Bus** queue `waiting-room` on `sb-melapass-prod-uks` | Durable, ordered by sequence number, locks each message for one consumer, message time-to-live and dead-lettering | Azure Queue Storage (simpler and cheaper, fewer features); Event Hubs (built for streams, not one-fan-one-message) |
| Competing consumers | `waiting-room-worker` on **Azure Container Apps** in `cae-melapass-prod-uks` | Several replicas share one queue; scale to zero between drops | Azure Functions with a Service Bus trigger, with a cap on scale-out |
| Scaling | **KEDA** Service Bus scale rule in Container Apps, min 0, max 6 | Adds workers when the queue is long, removes them when it's empty, never above the cap | — |
| Admission passes and "now serving" | **Azure Managed Redis** `redis-melapass-prod-uks` | Fast reads for 40,000 status checks every 20 seconds | Azure Cosmos DB |
| Enforcing the pass | **Azure API Management** `apim-melapass-prod-uks` policy | No pass, no booking | Check inside `booking-api` |
| "It's your turn" messages | `notify-worker` (email and push) | Fans can leave the page and still be told | — |
| Watching it | **Application Insights** and **Azure Monitor**: queue length, admissions per minute, booking error rate | Shows the queue absorbing the peak | — |

```mermaid
flowchart LR
  fans["40,000 fans"] --> afd["Azure Front Door<br/>static waiting page"]
  afd --> apim["Azure API Management"]
  apim --> bff["web-bff and mobile-bff<br/>Azure Container Apps"]
  bff --> q["Service Bus<br/>queue waiting-room"]
  q --> w["waiting-room-worker<br/>Azure Container Apps, max 6"]
  keda["KEDA scale rule<br/>queue length"] --> w
  w --> redis["Azure Managed Redis<br/>admission passes"]
  w --> notify["notify-worker<br/>your turn"]
  bff --> redis
  apim --> book["booking-api<br/>with a valid pass only"]
  book --> sql["Azure SQL Database<br/>sqldb-booking"]
```

**Build it: competing consumers with a hard ceiling.** An `az` CLI command that creates the worker app with a KEDA Service Bus scale rule. Shape only — check the current Container Apps docs for the exact flag names, especially for using a managed identity in scale rules.

```bash
# The worker that admits fans from the waiting-room queue.
# min 0: costs nothing between drops.
# max 6: the speed limit. 6 replicas x 100 fans a minute = 600 a minute.
# messageCount 500: add a replica for roughly every 500 waiting messages.
az containerapp create \
  --name waiting-room-worker \
  --resource-group rg-melapass-prod-uks \
  --environment cae-melapass-prod-uks \
  --image <your-registry>/waiting-room-worker:1.0.0 \
  --user-assigned <worker-identity-resource-id> \
  --min-replicas 0 \
  --max-replicas 6 \
  --scale-rule-name waiting-room-length \
  --scale-rule-type azure-servicebus \
  --scale-rule-metadata "queueName=waiting-room" \
                        "namespace=sb-melapass-prod-uks" \
                        "messageCount=500" \
  --scale-rule-identity <worker-identity-resource-id>
```

Inside the worker, each replica uses a `ServiceBusProcessor` with a small number of concurrent calls and a simple rate limiter, so one replica never admits more than its share. The queue length tells KEDA how many replicas to run; the maximum stops it there.

> **Watch out!** KEDA scaling and load levelling pull in opposite directions. KEDA wants to empty the queue fast; load levelling wants to empty it slowly enough. The `--max-replicas` value is where you decide who wins. Write the reason next to it.

### Queue-based load levelling: Real-World Use Case

**The problem.** Six weeks before Diwali on the Common, Rajendra ran a load test against a copy of the platform: 40,000 simulated fans in one minute, straight at `booking-api`. At about 2,500 fans a minute, response times climbed. At 4,000, the card payment partner's sandbox started refusing calls, the circuit breaker from [Chapter 7](#arch-resilience) opened, and every fan saw an error. "The breaker did its job," Rajendra said. "It protected the partner. It just protected them from all of our customers."

Pournima asked, "Can't we just scale `booking-api` to 100 replicas?" Sudhir drew the bakery. "More staff at the counter doesn't help if there are only two ovens. Our ovens are the database and the card payment partner. We can't scale those to 40,000 a minute, and we don't need to. We need the crowd to wait in a line."

**The choice.** Milind and Rupali designed the waiting experience first, before any code: what the page says, how often it updates, what happens if you close the app. Rupali made sure the mobile app could keep its place in the background and get a push notification when it's the fan's turn. Ganesh built `waiting-room-worker`. Sudhir insisted on the hard cap of 6 replicas, written into the runbook with Rajendra's measurement next to it.

**The outcome.** On the day:

| Measure | Load test without a waiting room | Diwali on the Common, with a waiting room |
|---|---|---|
| Fans arriving in the first minute | 40,000 | 41,300 |
| Booking requests reaching `booking-api` per minute | 40,000 (and failing) | 600, flat |
| Booking error rate | Over 90% | 0.3% |
| Time to sell out 12,000 tickets | Never (site down) | 11 minutes |
| Fans told "sold out" within 20 seconds of the last ticket | — | All of them |
| Worker replicas | — | 0 before 10:00, 6 from 10:00:30, 0 again by 10:25 |

The complaints that did arrive were about fairness, not failure: "I was in the queue at 10:00:02 and still didn't get tickets." Milind answered each one with the same honest explanation the page gave: 41,300 people wanted 12,000 tickets, and the early-arrival shuffle gave everyone who was ready at 10:00 the same chance.

**In other industries:** most big ticketing, sneaker-release and government booking sites use a virtual waiting room like this. Order-processing systems in online retail use the same queue-plus-workers shape on Black Friday, so the warehouse system sees a steady stream instead of a wall.

> **Mini-challenge:** Milind wants the waiting room switched on for every drop "to be safe", including the **Holi Colour Run**: 3,000 tickets, and about 2,000 fans spread over the first hour. Rajendra's safe rate is still 600 new booking sessions a minute. Yes or no, and what would you build instead of "always on"?

<details><summary>Answer</summary>

No for always on. About 2,000 fans over an hour is roughly 35 a minute, far below 600, so the queue would only add a wait and a status page for no protection. Build it as a **switch with a trigger** instead: the join step routes fans straight to booking while arrivals are under a threshold (say half the safe rate, 300 a minute), and turns the waiting room on automatically when arrivals pass it. Then a surprise crowd is still caught, and a quiet drop feels instant.

</details>

### Queue-based load levelling: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Protects fragile parts (databases, partners) from sudden peaks | Adds waiting time; users must accept "not now, soon" |
| Smooth, predictable load makes the system cheaper to size: you size for the average, not the peak | Doesn't work for requests that need an instant answer |
| Competing consumers give parallelism and keep going if one worker dies | Order is only approximate with several consumers |
| Scale to zero between peaks with KEDA | Another moving part to build, test and watch (queue, workers, status page) |
| Failures become delays, not errors | Fairness and user experience need real design work, not just infrastructure |

**Use it when:**

- Work arrives in bursts that are far bigger than what a downstream part can handle.
- The user (or the calling system) can accept a delay, especially if you tell them how long.
- A downstream part can't scale, or is expensive to scale: a database, a payment partner, a legacy system.
- You have a clear, measured safe rate to set as the ceiling.

**Avoid it when:**

- Every request needs an immediate answer and a delay is as bad as an error.
- The load is steady. A queue then adds latency and cost for no benefit.
- You can't explain the waiting experience to users honestly. A badly designed waiting room feels worse than a slow site.
- The real bottleneck is the queue's own throughput, and you haven't load-tested it.

**Rule of thumb:** when the crowd is bigger than the door, give everyone a numbered ticket, and let the maximum number of workers be the size of the door.

> 🔗 **Deep dive:** [System Design: the virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery) goes deep on fairness and bots. [Messaging: KEDA, a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) and [KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps) cover the scaling side. [Services: queue-based load levelling, the restaurant ticket rail](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail) shows another worked example.

## Deployment stamps

### Deployment stamps: The Simple Concept

**In plain English:** a stamp is a whole second copy of your platform, built from the same recipe, serving a different group of customers. Each copy has its own everything, so a problem in one can't spread to the other, and each copy's data stays where that copy lives.

Think about a coffee chain that is doing well in one town. The first shop is packed every morning. The owner has two choices. She can make the shop bigger: more baristas, a second coffee machine, a longer counter. That helps for a while, but there is still one building, one storeroom, one back door, and one flood can close everything. Or she can open a **second branch** in another town: the same menu, the same layout, the same recipe book, but its own staff, its own storeroom and its own till. If the first branch floods, the second keeps serving. Customers go to the branch that serves their town.

A **deployment stamp** is the second branch. It is a complete, independent copy of your whole platform: compute, databases, queues, caches and storage. Each stamp serves its own share of customers. You build every stamp from the **same template**, so they stay identical in shape. A small **global layer** in front sends each request to the right stamp.

Two terms to pin down:

- **Scaling out** means adding more copies of **one part**: more replicas of `booking-api`. The database, the queue and the region are still shared. That's the bigger shop.
- **Stamping** means adding another copy of **everything**. Nothing is shared between stamps except the global front door and sign-in. That's the second branch.

| In the coffee chain | In MelaPass |
|---|---|
| A branch | A stamp: a whole MelaPass in one resource group, such as `rg-melapass-prod-weu` |
| The first shop | The UK South stamp, `rg-melapass-prod-uks` |
| The new branch in another town | The West Europe stamp |
| The recipe book and shop layout | One Bicep template, with a parameter file per stamp |
| Head office signage that tells you which branch to visit | **Azure Front Door** `afd-melapass`, routing by path |
| Each branch's own storeroom | Each stamp's own Azure SQL, Cosmos DB, Redis, Service Bus and storage |
| A flood in one town | An outage or a bad deployment in one stamp |

**Data residency, in plain words.** Data residency means **where your data physically lives**: in which country or region the disks that hold it sit. Some customers, contracts and laws ask that certain data stays inside a certain area. For MelaPass, the European promoter's contract says: booking and personal data for fans of their events stays in EU datacentres. A stamp in West Europe makes that simple to keep, because the EU events' databases, queues, logs and backups all live inside that stamp. This is a business and legal requirement first; ask your legal team what yours actually says, rather than guessing.

> **Aha!** A stamp is not a backup. Two stamps serve **different** customers. If the West Europe stamp goes down, EU events stop selling, even though the UK stamp is fine. Stamps limit the **blast radius** (how much one failure breaks). Recovering a stamp is a separate plan.

**Where the analogy breaks:** you can walk into any branch of a coffee chain and buy a flat white. You can't buy an EU event's tickets from the UK stamp, because that stamp doesn't hold the event, and for residency it mustn't. Customers are **assigned** to a stamp; they don't choose by walking in.

### Deployment stamps: How It Works (The Flow)

1. A fan opens an event link. EU events have links under `/eu/`, for example `/eu/events/monsoon-beats-tour`. The request goes over HTTPS to **Azure Front Door** `afd-melapass`, which is global.
2. Front Door matches the path. `/eu/*` goes to the West Europe stamp's origin group. Everything else (`/*`) goes to the UK South stamp. Each origin is that stamp's own API Management gateway.
3. Inside the stamp, the request flows exactly as it does today: API Management, the BFFs, `booking-api`, the saga, the outbox, Redis, Service Bus. Every resource it touches lives in that stamp. The booking and the fan's personal data for an EU event are stored only in West Europe.
4. Both stamps are built from **one Bicep template**. The only differences are in a small parameter file: the stamp id (`uks` or `weu`), the region and the sizes.

```text
            Fans in the UK and Europe
                        | (1) HTTPS
                        v
            +-------------------------+
            | Azure Front Door        |
            | afd-melapass  global    |
            +-------------------------+
               |                   |
  (2) path /*  |                   | (2) path /eu/*
               v                   v
+---------------------+   +---------------------+
| Stamp UK South      |   | Stamp West Europe   |
| rg-melapass-        |   | rg-melapass-        |
|   prod-uks          |   |   prod-weu          |
|                     |   |                     |
| APIM   Container    |   | APIM   Container    |
| Apps   SQL  Cosmos  |   | Apps   SQL  Cosmos  |
| Redis  Service Bus  |   | Redis  Service Bus  |
| Storage  Functions  |   | Storage  Functions  |
+---------------------+   +---------------------+
 (3) UK events and         (3) EU events and
 their fan data            their fan data
          ^                          ^
          |                          |
          +------- same Bicep -------+
     (4) one template and one parameter file
         per stamp
```

Read the diagram top to bottom. Front Door is the only shared piece in the request path. Below it, the two boxes don't talk to each other at all. At the bottom, the same template builds both, which is what keeps them twins.

And here is the difference between scaling out and stamping in one picture, the question Pournima asked first:

```text
Scale out: more copies of ONE part
  +-----+ +-----+ +-----+ +-----+
  | api | | api | | api | | api |  more replicas
  +-----+ +-----+ +-----+ +-----+
       \      |       |      /
        +---------------------+
        | one database        |    still one of
        | one queue  one cache|    everything else
        +---------------------+

Stamps: more copies of EVERYTHING
  +--------------------+  +--------------------+
  | api  db  queue     |  | api  db  queue     |
  | cache  storage     |  | cache  storage     |
  +--------------------+  +--------------------+
      stamp UKS               stamp WEU
  nothing shared except Front Door and sign-in
```

Scaling out multiplies one part and leaves everything else shared. Stamping multiplies the whole set.

**A worked example: "My tickets" across two stamps.** Ujwala herself has a ticket for the Riverside T20 final (UK stamp) and one for the Monsoon Beats European leg (West Europe stamp). Here is what happens when she opens "My tickets".

1. `web-bff` in the UK stamp receives the request with her sign-in token.
2. It asks the **event directory** which stamps hold orders for her fan id; the directory says `uks` and `weu`. It holds no order details, only that fact.
3. It calls its own stamp's `booking-api` for UK orders, and the West Europe stamp's public "my orders" API, through Front Door, with her token.
4. It merges the two lists by date and returns them. The EU order's details were read from West Europe and shown to her; they were never stored in the UK.
5. If West Europe is slow or down, she sees her UK tickets and a line: "Some tickets are temporarily unavailable." A partial page beats an error page.

This is the "keep the cross-stamp parts few and read-only" rule in practice: one fan-out read, no cross-stamp writes, and no copies.

**What stays global?** As little as possible:

| Global piece | Why it is global | Residency note |
|---|---|---|
| Azure Front Door `afd-melapass` | One address for fans, one WAF, one place to route | Do not cache pages that contain personal data at the edge |
| Fan sign-in (Microsoft Entra External ID) | Fans have one account, wherever the event is | The sign-in tenant's data location is chosen when it is created; check it matches your promises |
| A small event directory (which event lives in which stamp) | So the home page can list UK and EU events together | Holds event names and links only, no fan data |

**When something goes wrong:**

- **The West Europe stamp has an outage.** UK sales carry on untouched; that's the point. But EU sales stop. Each stamp is therefore built zone-redundant inside its region, with its own backup and recovery plan. A failover to another region must stay inside the EU, or it breaks the residency promise. Failing over to UK South would be quick and wrong.
- **A bad deployment.** With stamps you can deploy in **rings**: first the smaller stamp, wait and watch, then the next. A bad change hurts one stamp, not all customers.
- **Drift between stamps.** Someone fixes something in the portal in one stamp, at 2 a.m., and never puts it in the template. Three months later the stamps behave differently and nobody knows why. Deploy only from the template, and use **deployment stacks** with deny settings (for example `denyWriteAndDelete`) so manual changes to stamp resources are blocked.
- **A fan buys tickets in both stamps.** A UK fan going to an EU concert has orders in both places. "My tickets" pages must ask both stamps. Keep the cross-stamp parts few and read-only.

**Edge cases and exceptions:**

- **Ids that don't say where they live.** A support agent with order number `104233` doesn't know which stamp to search. Put the stamp in the id (`weu-104233`), and the agent's tools can route the question without a lookup.
- **Regional quotas and features.** A template that deploys fine in UK South can fail in another region, because of a vCPU quota, a SKU that isn't offered there, or a service that isn't available yet. Check quotas and availability before promising a date for a new stamp.
- **Reports that span stamps.** Finance wants total sales across both. Copying raw orders into one central database would break residency. Each stamp publishes **aggregated, non-personal** figures (sales by event and day), and only those are combined.

#### How many stamps, and how big?

A stamp has a **capacity**, and you should know it as a number, not a feeling. MelaPass's is set by the slowest part inside it: about 600 new booking sessions a minute, from Rajendra's load test, plus the sizes of its database and Service Bus namespace. That number tells you when a new stamp is due.

| Trigger for a new stamp | MelaPass's rule | Why |
|---|---|---|
| **Residency** | A contract or law needs data in a region we don't have | The only trigger that's a yes or no |
| **Capacity** | A stamp's normal peak passes about 70% of its measured capacity (illustrative) | Leaves room for a surprise drop |
| **Blast radius** | One stamp holds more customers than the business will risk in one outage | A business decision, written down |
| **Noisy neighbour** | One promoter's drops regularly hurt others in the same stamp | Give the big tenant its own stamp |

There's also a floor. Every stamp pays a fixed baseline for its gateway, database and monitoring, so a stamp for ten small events is mostly waste. Ujwala's monthly cost line per stamp is what keeps that honest: if a stamp's baseline dwarfs its sales, it's too early for that stamp.

### Deployment stamps: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Global routing | **Azure Front Door** `afd-melapass` with one origin group per stamp | Global edge entry (DNS-steered PoPs), path-based routing, health probes, WAF | Traffic Manager (DNS-based, no path routing) |
| Stamp container | Resource group `rg-melapass-prod-weu` (and `rg-melapass-prod-uks`) | One unit to deploy, watch, cost and delete | A subscription per stamp, for stronger isolation |
| Stamp gateway | **Azure API Management**, one instance per stamp (`apim-melapass-prod-weu`) | The stamp is complete on its own | One APIM with regional gateways (check tier support and cost) |
| Stamp compute | **Azure Container Apps** environment `cae-melapass-prod-weu`, **Azure Functions** | Same apps, same images, different region | — |
| Stamp data | **Azure SQL Database** `sql-melapass-prod-weu`, **Azure Cosmos DB**, **Azure Managed Redis**, **Service Bus**, **Storage Account** | Everything holding fan data lives inside the stamp | — |
| Stamp logs | **Log Analytics** `log-melapass-prod-weu` | Logs often contain personal data, so they follow the residency rule too | One central workspace (only if your residency rules allow it) |
| Template | **Bicep**, one `main.bicep` and a `.bicepparam` file per stamp | Stamps stay identical in shape | Terraform |
| Drift guard | **Deployment stacks** with deny settings | Blocks manual changes to managed resources | Azure Policy |

Storage redundancy also matters for residency. Geo-redundant storage (GRS) copies data to the region's **paired region**. West Europe's pair is North Europe, which is also in the EU; always check the pair before you choose GRS for a stamp.

```mermaid
flowchart TB
  fans["Fans"] --> afd["Azure Front Door<br/>afd-melapass"]
  idp["Microsoft Entra External ID<br/>fan sign-in"]
  afd --> uks["Azure API Management<br/>stamp UK South"]
  afd --> weu["Azure API Management<br/>stamp West Europe"]
  subgraph stampuk["rg-melapass-prod-uks"]
    uks --> appsuk["Azure Container Apps"]
    appsuk --> sqluk["Azure SQL Database"]
    appsuk --> sbuk["Service Bus"]
  end
  subgraph stampeu["rg-melapass-prod-weu"]
    weu --> appseu["Azure Container Apps"]
    appseu --> sqleu["Azure SQL Database"]
    appseu --> sbeu["Service Bus"]
  end
  appsuk --> idp
  appseu --> idp
```

**Build it: one template, many stamps.** A Bicep sketch and the two commands to create the West Europe stamp. Shape only — check the current API versions and your own module paths.

```bicep
// main.bicep: ONE template for every stamp.
targetScope = 'resourceGroup'

@allowed([
  'uks'
  'weu'
])
param stampId string                       // the only real difference
param location string = resourceGroup().location

var suffix = 'melapass-prod-${stampId}'    // e.g. melapass-prod-weu

module apps 'modules/container-apps-env.bicep' = {
  name: 'apps'
  params: {
    name: 'cae-${suffix}'
    location: location
  }
}

module sql 'modules/sql.bicep' = {
  name: 'sql'
  params: {
    serverName: 'sql-${suffix}'
    databaseName: 'sqldb-booking'
    location: location
  }
}
// Redis, Service Bus, Cosmos DB, storage, Key Vault and APIM follow the
// same naming: redis-${suffix}, sb-${suffix}, kv-${suffix} and so on.
```

```bash
# Create the West Europe stamp from the same template.
az group create --name rg-melapass-prod-weu --location westeurope
az deployment group create --resource-group rg-melapass-prod-weu \
  --template-file main.bicep --parameters stampId=weu
```

Adding a third stamp later is the same two commands with a new id. That is the whole promise of the pattern: a new stamp is a deployment, not a project.

> **Try this yourself:** take any small app you have in Bicep. Make the region and a short id into parameters, deploy it twice into two resource groups, and put Front Door in front with two path routes. You'll learn more about what is "hard-coded to one place" in an afternoon than in a week of reading.

### Deployment stamps: Real-World Use Case

**The problem.** The European promoter group brings 40 events for its first season, starting with the **Monsoon Beats** European leg. Three requirements come with the contract: fan and booking data for their events stays in the EU; their on-sale drops must not slow down because of UK drops; and MelaPass must be able to show where the data lives.

Pournima tried the simple answer first. "We could add replicas in UK South and tag EU bookings." Sudhir walked through the table with her:

| Requirement | More replicas in UK South | A West Europe stamp |
|---|---|---|
| EU data stays in the EU | No: the database is in the UK | Yes: every data store is in West Europe |
| EU drops don't fight UK drops | No: they share one database, one Service Bus namespace, one Redis | Yes: separate everything |
| A bad deploy can't hit everyone | No | Yes, with ring deployments |
| Cost | Lower | Higher: a second fixed baseline |
| Effort | Low | Medium, if the platform is already in a template |

**The choice.** Ujwala's worry was cost. "So we pay for two of everything?" Sudhir was straight with her: yes, for the fixed parts. The West Europe stamp starts with smaller sizes, scale-to-zero for workers and functions, and grows with EU sales. The promoter's contract covers the extra baseline. Ujwala agreed, on one condition: a monthly cost line per stamp, which a resource group per stamp makes easy.

Because MelaPass had been deploying from Bicep since the split in [Chapter 2](#arch-microservices), the work was mostly finding the places where "UK South" was hard-coded. Ganesh found eleven: two connection strings, a storage URL in the claim-check code, a region name in a scale rule, and some dashboards. Rajendra built per-stamp dashboards and alerts. Rupali's app needed one change: the event directory now returns the stamp path with each event, so the app calls `/eu/...` for EU events.

**The outcome.**

| Measure | Result (illustrative) |
|---|---|
| Time to build the West Europe stamp | 3 weeks, mostly removing hard-coded UK names |
| First EU drop | 8,000 tickets sold in 9 minutes |
| A UK cricket drop on the same evening | Unaffected: no shared database, queue or cache |
| A bad configuration change caught in ring 1 (West Europe first) | 1, fixed before it reached UK South |
| Proof of residency for the promoter's audit | A resource list of `rg-melapass-prod-weu`, all in West Europe, plus the backup pair |

**In other industries:** most large software-as-a-service companies run "cells" or "pods" this way: each group of customers lives on one complete copy of the platform, so one customer's spike or one bad release can't take down everyone. Payment and HR platforms that sell into several countries often run one stamp per legal region for the same residency reasons.

### Deployment stamps: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Limits the blast radius: an outage or bad release hits one stamp only | Higher cost: every stamp pays for its own fixed baseline, idle or not |
| Data residency becomes simple: each stamp's data stays in its region | Cross-stamp features (one fan's orders in two stamps) are harder |
| Scales past the limits of one database, namespace or region | Needs a strong template and deployment pipeline, or stamps drift |
| Ring deployments: test a change on one stamp first | More to operate: more dashboards, alerts, backups and on-call scope |
| A new region becomes a repeatable deployment, not a project | Routing rules (which customer goes where) need careful design |

> **Boundary check:** stamps divide customers; they don't divide **one** customer's load. A single huge drop still lands on one stamp, so the waiting room is still what protects it. Stamps also don't help if the bottleneck is global (Front Door configuration, the shared sign-in tenant), and they aren't disaster recovery, as the Aha box says.

> **Mini-challenge:** a UK promoter announces a stadium show expected to draw three times the crowd of Diwali on the Common. Ganesh suggests: "Put half the seats in the UK South stamp and half in West Europe, and split the fans between them." What goes wrong, and what would you do instead?

<details><summary>Answer</summary>

One event's seat inventory would live in two databases. Every "is this seat free?" and every best-available search would need both stamps to agree, which brings back the cross-stamp writes stamps are designed to avoid, and UK fans' data would be stored in the EU stamp for no contractual reason. Keep the event in one stamp. Protect it with the waiting room, whose ceiling decides the load, and, if the stamp's own safe rate is too low, raise that rate with a load test and more capacity inside the stamp. Stamps are for splitting **customers**, not for splitting **one event**.

</details>

**Use it when:**

- Customers or contracts need data kept in specific regions.
- One copy of the platform is reaching a hard limit (database size, namespace throughput, region capacity).
- You want to limit how many customers one failure or one bad release can hurt.
- Your platform is already deployed from templates, and your team can run more than one copy.

**Avoid it when:**

- You are small and one region, scaled out, still has plenty of room. Scale out first; it is cheaper and simpler.
- What you really need is disaster recovery for the same customers. That is a multi-region failover or active-active design, not a stamp.
- Your data is deeply shared between all customers and can't be split by region or tenant.
- Your infrastructure is still created by hand in the portal. Fix that first.

**Rule of thumb:** scale out until a limit, a law or a blast radius says "no more"; then stamp, and build every stamp from the same template.

> 🔗 **Deep dive:** [Design Patterns: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps) covers the mechanics and how stamps differ from geodes and active-active. [System Design: data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) goes deeper on the rules. [System Design: Front Door origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes) shows the routing configuration.

## Common mistakes

| # | The mistake | Why it hurts | The fix |
|---|---|---|---|
| 1 | Planning a big-bang rewrite instead of a strangler fig | Months with no releases, a risky switch-over day, and a half-finished rewrite if plans change | Put a façade in front and move one route group at a time, smallest risk first |
| 2 | Switching off the old system the day its traffic reaches zero | Rare callers (month-end jobs, old devices, partners) break later, with no easy way back | Lock the old system to the façade only, watch it for 30 quiet days, then stop it, then delete it a month later |
| 3 | Moving routes but leaving data ownership vague | Two systems write the same data and disagree | For each slice, name one owner of each piece of data at each step, and move the write side in one clear step |
| 4 | Letting KEDA scale the queue consumers without a ceiling | The queue empties fast and the protected system gets the full peak anyway | Set the maximum replicas from a measured safe rate, and write the reason next to it |
| 5 | Building the waiting room's plumbing and forgetting the people in it | Fans refresh, open ten tabs, wait an hour for "sold out" and feel cheated | Design the waiting experience first: one place per account, honest estimates, early "unlikely" warnings, instant sold-out |
| 6 | Promising strict first-come, first-served with competing consumers | Order is only approximate, so the promise is broken in small ways that fans notice | Promise "roughly in order", or use sessions and accept less parallelism |
| 7 | Treating a second stamp as disaster recovery | When the EU stamp fails, EU sales stop, and failing over to the UK breaks residency | Make each stamp zone-redundant and give it its own recovery plan inside the right area |
| 8 | Changing one stamp by hand | Stamps drift apart and behave differently under load | Deploy only from the template; use deployment stacks with deny settings to block manual changes |
| 9 | Treating "zero requests" as "nothing left to move" | Scheduled jobs and outbound emails inside the old system stop silently on switch-off | List every timer, WebJob and outbound call in the old system, and move each one like a route |
| 10 | Splitting one big event across two stamps for capacity | One seat inventory in two databases means cross-stamp writes, oversell risk and data in the wrong region | Keep each event in one stamp; protect a huge drop with the waiting room and capacity inside the stamp |

## Key takeaways

- The **strangler fig** retires an old system route by route behind a façade. Each step is small, reversible and useful on its own.
- At MelaPass, **API Management** is the façade. Moving a route is a backend change; rolling back is the same change in reverse.
- Before switching off an old system, **lock its door** to the façade only and watch it for a quiet period. The gate scanners taught MelaPass why.
- **Queue-based load levelling** turns a wall of requests into a steady stream. The queue absorbs the difference.
- **Competing consumers** share one queue. With KEDA on Container Apps, they scale with the queue length, and the **maximum replica count is the protection**.
- A waiting room is a **product**, not just plumbing. Fairness, honesty and clear status matter as much as the queue.
- A **deployment stamp** is a complete, independent copy of the platform. Scaling out copies one part; stamping copies everything.
- Stamps give **data residency** and a smaller **blast radius**, at the cost of a second fixed baseline and more to operate.
- A stamp is **not** disaster recovery. Each stamp needs its own recovery plan inside its residency area.
- All three patterns need the same foundation: a façade or global router in front, and infrastructure built from templates.

## Check yourself

**1. Pournima asks: "Why not just rewrite all the monolith pages in one go? It's only four route groups." What do you tell her?**

<details><summary>Answer</summary>

A one-go rewrite means months with no releases for those features, and a single risky switch-over day where everything changes at once. If the rewrite stalls, you have two half-systems. With the strangler fig, each route group moves on its own, behind API Management, with a canary and a seconds-long rollback. Every move delivers value, and you can stop at any point with a working system. Four route groups took MelaPass 11 weeks, with releases throughout.
</details>

**2. The monolith's traffic has been zero for three days. Ujwala wants to delete it today. What do you check first?**

<details><summary>Answer</summary>

Check whether anything reaches it **directly**, not through the façade: look at the App Service's own request logs, not just API Management's. Then switch on access restrictions so only API Management can call it, and watch for a quiet period long enough to catch rare jobs (MelaPass used 30 days, to cover month-end). Stop it first, delete it later. At MelaPass, this is how the old gate scanners were found before they broke on a show night.
</details>

**3. Rajendra measured that booking can safely take 600 fans a minute. Each `waiting-room-worker` replica admits up to 100 fans a minute. What should the KEDA settings be, and why does the maximum matter more than the scale trigger?**

<details><summary>Answer</summary>

Minimum 0 replicas (no cost between drops), maximum 6 replicas (6 × 100 = 600 a minute). The trigger (for example, one replica per 500 waiting messages) only decides how fast you reach the maximum. The maximum decides how much load reaches `booking-api`. If the maximum were 30, the queue would empty five times faster and booking would get 3,000 fans a minute, which is the failure the waiting room exists to prevent.
</details>

**4. A fan complains: "I joined at 10:00:01 and someone who joined at 10:00:03 got in before me." Is that a bug?**

<details><summary>Answer</summary>

Probably not. With several competing consumers, messages are processed roughly in order, not exactly in order: one worker may be a moment faster than another, and a message can be retried after a crash. Also, everyone who arrived before 10:00 was shuffled once at 10:00 for fairness. The waiting page and FAQ should say "roughly in order" honestly. Exact order would need a single consumer or Service Bus sessions, which would slow the whole line.
</details>

**5. The West Europe stamp has a regional outage. A developer suggests pointing the `/eu/*` route at the UK South stamp until it is fixed. What is wrong with that?**

<details><summary>Answer</summary>

Two things. First, the UK South stamp doesn't have the EU events' data: the stamps are independent, so it can't sell those tickets anyway. Second, even if it could, EU fans' booking and personal data would then be stored in the UK, breaking the residency promise in the promoter's contract. Recovery for the EU stamp must happen inside the EU: zone redundancy within West Europe, and a recovery plan that stays in an EU region.
</details>

**6. Rajendra raises the safe booking rate from 600 to 900 fans a minute after a database upgrade. Each `waiting-room-worker` still admits 100 a minute. What changes, and how long does a fan at place 18,000 now wait when "now serving" is 0?**

<details><summary>Answer</summary>

Only the ceiling changes: the maximum replicas go from 6 to 9 (9 × 100 = 900 a minute), with the new measurement written next to it in the runbook. The fan's wait is the queue ahead divided by the rate: 18,000 ÷ 900 = about 20 minutes, down from 30 minutes at 600 a minute. Nothing else in the waiting room needs to change, which is the point: the rate is one number, set from one measurement.

</details>

**7. Your company is three years old, runs in one region, uses about 30% of its database's capacity at peak, and has no residency requirements. The board asks for "a second stamp, for resilience". What do you recommend?**

<details><summary>Answer</summary>

Not a stamp. None of the triggers fire: no residency need, plenty of capacity, and a stamp serves **different** customers, so it adds no resilience for the existing ones. If the worry is a regional outage, that's disaster recovery: zone redundancy first, then a tested multi-region failover plan with an RPO and RTO the business has agreed. Revisit stamps when a contract, a capacity limit or a blast-radius rule says so.

</details>

## Where to go deeper

- [Design Patterns: Strangler fig, branch by abstraction and ACL](#dp-strangler-acl): the strict version of the pattern, with the anti-corruption layer and branch by abstraction.
- [Services: Deployments and releases](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting): canaries, traffic splitting and feature flags for the moves.
- [System Design: Flash-sale checkout](#sd-case-flash-sale): a full design of a drop, with the waiting room, the inventory gate, bots and the thundering herd.
- [Messaging: Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda): KEDA scaling in depth, its real ceilings, and graceful scale-in.
- [Messaging: load levelling, the queue as a shock absorber](#messaging-why/h-load-levelling-the-queue-as-a-shock-absorber): why queues exist in the first place.
- [Design Patterns: Geode, deployment stamps and active-active](#dp-geode-stamps): how stamps compare with geodes and multi-region active-active.
- [System Design: Multi-region and disaster recovery](#sd-multi-region): RPO, RTO, failover and data residency in depth.
- [Azure Services Field Guide: Azure Front Door, with WAF](#azs-networking/h-azure-front-door-with-waf): production configuration for the global router.
- In this track: [Chapter 6](#arch-gateway-bff) for API Management as the front door, [Chapter 7](#arch-resilience) for circuit breakers, [Chapter 8](#arch-data-workflow-patterns) for the booking saga the waiting room feeds, and [the decision matrix](#arch-decision-matrix) to compare every pattern side by side.

## Sources

- Azure Architecture Center, Strangler Fig pattern: https://learn.microsoft.com/azure/architecture/patterns/strangler-fig
- Azure Architecture Center, Queue-Based Load Leveling pattern: https://learn.microsoft.com/azure/architecture/patterns/queue-based-load-leveling
- Azure Architecture Center, Competing Consumers pattern: https://learn.microsoft.com/azure/architecture/patterns/competing-consumers
- Azure Architecture Center, Deployment Stamps pattern: https://learn.microsoft.com/azure/architecture/patterns/deployment-stamp
- Azure API Management, set backend service policy: https://learn.microsoft.com/azure/api-management/set-backend-service-policy
- Azure API Management v2 tiers: https://learn.microsoft.com/azure/api-management/v2-service-tiers-overview
- Azure App Service access restrictions: https://learn.microsoft.com/azure/app-service/app-service-ip-restrictions
- Set scaling rules in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/scale-app
- Service Bus quotas and limits: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-quotas
- Azure Front Door overview: https://learn.microsoft.com/azure/frontdoor/front-door-overview
- Azure Front Door route matching: https://learn.microsoft.com/azure/frontdoor/front-door-route-matching
- Azure Managed Redis overview: https://learn.microsoft.com/azure/redis/overview
- Bicep deployment stacks: https://learn.microsoft.com/azure/azure-resource-manager/bicep/deployment-stacks
- Azure Storage redundancy: https://learn.microsoft.com/azure/storage/common/storage-redundancy
