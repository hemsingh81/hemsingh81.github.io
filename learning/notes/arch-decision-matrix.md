---
title: The decision matrix, every pattern side by side
track: Architecture Patterns on Azure
date: 2026-12-06
summary: All 22 architecture patterns from the MelaPass story compared side by side on scalability, complexity, cost, latency and team size, with the best Azure tools, a problem-to-pattern lookup, the combinations that work and the ones that clash.
---

Two patterns both sound right for your problem. Which one do you take, and what will you pay for it later? Here all 22 stand side by side, with their price. Afterwards, you can start from the thing that hurts, choose two or three patterns, and defend your choice in a design review.

## Learning objectives

After reading this page, you'll be able to:

- Compare the patterns on load, complexity, cost, delay and team size.
- Find the pattern that fits a problem you have.
- Choose patterns that work well together.
- Find the combinations and bad practices to avoid.

## In short

It is 16:40 on a Thursday. Arjun's design review starts in twenty minutes. Neha has ten chapter tabs open and a sticky note that says "queue? cache? both?". "I want every trade-off (what you gain and lose) on one sheet," she says. This page is that sheet.

You have followed MelaPass from one App Service and one database to a platform in two regions that sells all festival tickets in eleven minutes. On the way, you met 22 patterns. This page puts them all in one table. You can compare them quickly, as you would before a design review or an interview.

The ratings here are **opinions based on experience**, not measurements. They compare the patterns with each other. They come from the "Trade-offs (Pros & Cons)" section of each chapter.

Your own numbers will depend on your size, your team and your traffic. Use the matrix (comparison table) to choose two or three patterns. Then read those chapters.

> **In plain English:** a decision matrix does not make the decision for you. It stops you comparing two very different things, and it reminds you what each choice will cost.

## Words you need

| Word | Simple meaning |
|---|---|
| Pattern | A known way to solve a common problem |
| Trade-off | What you gain and what you give up |
| Scalability | How well the system can take more load |
| Latency | How long a user waits for an answer |
| Network hop | One more trip over the network |
| Read model | A copy of data made only for fast reading |
| Cache | A fast, temporary copy of data |
| Queue | A line of messages or people waiting their turn |
| Idempotent | Safe to repeat: twice gives the same result as once |
| Compensation | An undo step for work already done |
| Blast radius | How much else fails when one thing fails |
| Stamp | A full copy of the platform for one region |
| Anti-pattern | A common design that causes trouble |

## The master comparison table

The matrix is split into two tables, so you can still read it on a phone. The first table gives the ratings. The second gives the best Azure tools, and "use it when" and "avoid it when" in one line each. Each pattern name links to the exact section of the chapter that teaches it.

**The everyday analogy:** a car comparison chart in a car showroom. It shows fuel use, luggage space and insurance side by side, so you can pick three cars to try. But a car's luggage space never changes. A pattern's ratings change with your size and team.

**The key.**

| Column | Low | Medium | High |
|---|---|---|---|
| **Scalability**: how much it helps the system carry more load | Little direct effect on load | Helps in an indirect way, or protects the system under load | It is one of the main ways the system grows |
| **Complexity**: how hard it is to build, test and run | Settings or a few lines of code | A new idea to learn and something new to watch | New skills, new ways to fail and ongoing care |
| **Cost**: extra running cost compared with not using it | Close to nothing | One more paid service or some extra capacity | A lot of capacity that is always on, or a second copy of the system |

**Latency impact** uses words instead:

- **Faster**: users get answers sooner.
- **Neutral**: no real change.
- **Small hit**: a short local trip or a few milliseconds more.
- **Bigger hit**: several network trips, or a wait on purpose.
- **Mixed**: the user's answer is faster, but some results happen seconds later.

Words in brackets add a condition to a rating.

### Part 1: the ratings

Neha turns the screen, so that Mohan and Sunita can read too.

> **Mohan:** "That's easy. I take everything with High in the first column."
>
> **Arjun:** "Then read on to the right. Microservices: High, High, High. They carry the most load, and they also cost the most work and money."
>
> **Sunita:** "I'd like High in the first column and Low in the cost column."
>
> **Neha:** "Here: queue-based load levelling! Oh. Latency: bigger hit, on purpose."
>
> **Arjun:** "The fans wait in line. That's the price, and you won't see it on any bill."

So read a row to its end before you like it. For example, a timeout doesn't make a normal call faster. It only helps in the worst case.

| Pattern | Scalability | Complexity | Cost | Latency impact | Team size it suits | Chapter |
|---|---|---|---|---|---|---|
| [Monolith and layered (N-tier)](#arch-monolith-layered/h-the-simple-concept) | Medium (scales as one unit) | Low | Low | Faster (calls inside one process) | One small team, roughly 1–8 developers | [Ch 1](#arch-monolith-layered) |
| [Microservices](#arch-microservices/h-the-simple-concept) | High | High | High | Bigger hit (every call is a network trip) | Several teams, roughly 8–10 developers or more | [Ch 2](#arch-microservices) |
| [Event-driven architecture](#arch-event-driven/h-event-driven-architecture) | High | Medium | Medium | Mixed | Two or more teams | [Ch 3](#arch-event-driven) |
| [Publish/subscribe](#arch-event-driven/h-publish-subscribe) | High | Medium | Low (at low use) | Mixed (reactions happen seconds later) | Any team with several receivers of one event | [Ch 3](#arch-event-driven) |
| [Event sourcing](#arch-event-driven/h-event-sourcing) | Medium | High | Medium | Neutral (reads need a read model) | An experienced team with time to learn it | [Ch 3](#arch-event-driven) |
| [Serverless](#arch-serverless/h-the-simple-concept) | High | Low (Medium with Durable Functions) | Low (spiky work); High (steady load) | Small hit (cold starts) | Any; small teams gain most | [Ch 4](#arch-serverless) |
| [CQRS](#arch-cqrs/h-the-simple-concept) | High (for reads) | Medium | Medium | Faster reads, a second or two behind | A team that can run and rebuild a read model | [Ch 5](#arch-cqrs) |
| [API gateway](#arch-gateway-bff/h-api-gateway) | Medium | Medium | Medium (you pay for units even when idle) | Small hit (a few milliseconds) | Any team with more than one client or outside callers | [Ch 6](#arch-gateway-bff) |
| [Backend for frontend (BFF)](#arch-gateway-bff/h-backend-for-frontend) | Medium | Medium | Low | Faster on phones (one trip instead of many) | One team for each kind of client app | [Ch 6](#arch-gateway-bff) |
| [Retry](#arch-resilience/h-retry) | Low | Low | Low | Small hit (waits between tries) | Any | [Ch 7](#arch-resilience) |
| [Timeout](#arch-resilience/h-timeout) | Medium (frees stuck threads) | Low (Medium to plan across several calls) | Low | Faster in the worst case | Any | [Ch 7](#arch-resilience) |
| [Circuit breaker](#arch-resilience/h-circuit-breaker) | Medium | Medium | Low | Faster during failures | Any | [Ch 7](#arch-resilience) |
| [Bulkhead](#arch-resilience/h-bulkhead) | Medium | Medium | Low (in code); Medium (separate servers) | Neutral (protects everything else) | Any team that depends on several other systems | [Ch 7](#arch-resilience) |
| [Sidecar](#arch-resilience/h-sidecar) | Low | Medium | Low | Small hit (a short local trip) | Several services, often in several programming languages | [Ch 7](#arch-resilience) |
| [Ambassador](#arch-resilience/h-ambassador) | Low | Low | Low | Small hit (a short local trip) | Any team calling one difficult outside system | [Ch 7](#arch-resilience) |
| [Saga](#arch-data-workflow-patterns/h-saga) | Medium | High | Low (at low use) | Mixed (eventually consistent) | A team that can learn one workflow tool well | [Ch 8](#arch-data-workflow-patterns) |
| [Transactional outbox](#arch-data-workflow-patterns/h-transactional-outbox) | Low | Low | Low | Small hit (milliseconds to seconds before publishing) | Any | [Ch 8](#arch-data-workflow-patterns) |
| [Cache-aside](#arch-data-workflow-patterns/h-cache-aside) | High (for reads) | Low | Medium | Faster (a miss is slower) | Any team that will watch its hit ratio (how often the cache has the data) | [Ch 8](#arch-data-workflow-patterns) |
| [Claim check](#arch-data-workflow-patterns/h-claim-check) | Medium | Low | Low | Small hit (a second fetch) | Any | [Ch 8](#arch-data-workflow-patterns) |
| [Strangler fig](#arch-change-scale-patterns/h-strangler-fig) | Low | Medium | Medium (both systems run for months) | Small hit (the extra trip through the front layer) | Any team replacing a system that still earns money | [Ch 9](#arch-change-scale-patterns) |
| [Queue-based load levelling](#arch-change-scale-patterns/h-queue-based-load-levelling) | High | Medium | Low | Bigger hit, on purpose (people wait their turn) | Any | [Ch 9](#arch-change-scale-patterns) |
| [Deployment stamps](#arch-change-scale-patterns/h-deployment-stamps) | High | High | High | Faster for users far from the first region | A team with infrastructure as code and on-call people for each stamp | [Ch 9](#arch-change-scale-patterns) |

### Part 2: tools, and when to use or avoid each one

Most people skip the last column. Neha reads it aloud.

> **Neha:** "Cache-aside. Avoid it when the data is money, permissions or live seat counts."
>
> **Sunita:** "What does that mean for a fan?"
>
> **Arjun:** "The text on the event page may be a little old. Nobody minds. But when somebody presses Buy, we ask the real seat list."
>
> **Mohan:** "And if I want a pattern, but my case stands in that column?"
>
> **Arjun:** "Then tell me why the warning isn't about you. Sometimes you'll be right."

One company can stand in both columns. For example, MelaPass makes ticket PDFs on Azure Functions, but checkout stays on Container Apps.

| Pattern | Best Azure tools | Use it when | Avoid it when |
|---|---|---|---|
| **Monolith and layered** | Azure App Service, Azure SQL Database | You are just starting and do not know your boundaries yet | Several teams keep blocking each other, or one feature keeps crashing an important one |
| **Microservices** | Azure Container Apps (AKS later), Azure Container Registry, one database for each service | The team or scaling problem is real and you can name the boundaries | The team is small, or most changes touch several services at once |
| **Event-driven** | Service Bus, Event Grid, Event Hubs | One action has follow-up jobs that nobody needs to wait for | The user needs the answer right now to continue |
| **Pub/sub** | Service Bus topics and subscriptions, with filters | One fact needs several separate reactions | Only one receiver will ever care: use a simple queue |
| **Event sourcing** | Azure Cosmos DB for NoSQL with its change feed | The history is the business: money, seats, anything people argue about | The data is simple and nobody asks how it changed |
| **Serverless** | Azure Functions on Flex Consumption, Durable Functions | Work comes in bursts, is short or runs on a timetable | The path must be very fast and is busy all day, like checkout |
| **CQRS** | Azure Cosmos DB read model, Azure Managed Redis, a change-feed projector (builds the read copy) | There are far more reads than writes, and the reads slow the writes | It is mostly simple create, read, update and delete (CRUD) screens with modest traffic |
| **API gateway** | Azure API Management (v2 tiers), Azure Front Door at the edge | You have several services, several clients or outside callers | You have one app and one API |
| **BFF** | Azure Container Apps (`web-bff`, `mobile-bff`), Entra External ID | Different clients need data in different shapes | There is one client, or the BFF would only pass calls on |
| **Retry** | `Microsoft.Extensions.Http.Resilience` (Polly v8), built-in Azure SDK retries | The fault is transient (short-lived) and the call is idempotent | The error is permanent, or the other system is clearly down |
| **Timeout** | Standard resilience handler, `CancellationToken`, API Management and Front Door timeouts | Always, on every network call | You would set one very large timeout "to be safe" |
| **Circuit breaker** | Standard resilience handler, Dapr resiliency policies | A remote system can be slow or down for minutes | The call is inside one process, or traffic is too low for failure percentages to mean anything |
| **Bulkhead** | Concurrency limiters, one `HttpClient` for each dependency, separate container apps | Other systems differ in how reliable they are, or some work matters more | You are very small, or each part would be too small to take a normal jump in traffic |
| **Sidecar** | Dapr on Azure Container Apps, extra containers in a container app | Several services need the same common code | You have one or two services in one language: a library is simpler |
| **Ambassador** | A second container in the same container app (YARP or Envoy), Key Vault | You call an old or difficult system that you cannot change | The remote system has a good modern SDK |
| **Saga** | Durable Functions as the orchestrator (controller), Service Bus for choreography (services react to each other) | One business action changes data in two or more services | All the data is in one database: use a transaction |
| **Transactional outbox** | Azure SQL Database outbox table, Service Bus duplicate detection | You save data and must tell others, and a lost message costs money | The message is only nice to have, or a change feed already does the job |
| **Cache-aside** | Azure Managed Redis | Data is read far more often than it is written, and slightly old data is fine | The data is money, permissions or live seat counts at the moment of a decision |
| **Claim check** | Blob Storage, Event Grid `BlobCreated` events, user delegation SAS | A message would carry a file bigger than a few hundred KB | The message data is only a few KB |
| **Strangler fig** | Azure API Management or Front Door as the façade (front layer) | An old system still earns money but is hard to change | It is small enough to rewrite and switch over safely in weeks |
| **Queue-based load levelling** | Service Bus queue, KEDA scale rules on Container Apps, Azure Managed Redis for passes | Sudden bursts are much bigger than a later part can take, and people can wait | Every request needs an instant answer, or the load is steady |
| **Deployment stamps** | Azure Front Door, one resource group for each stamp, Bicep with deployment stacks | Laws about where data is kept, a hard limit or blast radius force a second copy | One region, scaled out, still has plenty of room |

> **Why Container Apps for MelaPass, and not AKS?** MelaPass has 12 developers and a handful of services. Container Apps scales them by requests or by queue length and splits traffic between versions. AKS can do more, but it brings a new Kubernetes version about every four months, and somebody must plan it. **I'd change when** a tool needs the Kubernetes API, or a platform team is there anyway. [Duel in detail](#why-container-apps/h-container-apps-or-aks)

> **Watch out!** Read the two tables together. A pattern rated "Low" on cost can still be expensive in **people**. A saga costs little on Flex Consumption. But every step needs a compensation, and every receiver must be idempotent. Complexity is a cost too. You pay it in salaries and 3 a.m. alerts, not on the Azure bill.

### Part 3: each pattern up close

Nobody reads 22 cards in a row. Open the two or three from your list. Each card has an everyday picture, a limit and two exceptions.

#### Monolith and layered (N-tier)

**The everyday analogy:** a corner shop with one till, where the owner knows every shelf.

> **Boundary check:** it scales out behind a load balancer for a long time. It runs out of room because of **people and blast radius**, not traffic.

**Edge cases and exceptions:**

- A **modular monolith** gives most of the team benefit with no network calls. Try it before splitting.
- One **risky feature** can move to its own worker without splitting the rest.

#### Microservices

**The everyday analogy:** a food court. One burnt cooker does not close the sushi stall.

> **Boundary check:** if most changes touch several services at once, you pay for independence but do not get it.

**Edge cases and exceptions:**

- A **shared database** turns services into a distributed monolith. Give every table one owner.
- A screen that calls **five services one after another** is as slow as all five added together.

#### Event-driven architecture

**The everyday analogy:** the kitchen rail. The waiter pins the order and walks away.

> **Boundary check:** it removes waiting, not work. "Did my card work?" is still a direct call.

**Edge cases and exceptions:**

- **Order:** reactions can finish in any order. When order matters, chain them (`TicketIssued` starts the email).
- **The broker cannot be reached** after the save: without an outbox, the event is lost.

#### Publish/subscribe

**The everyday analogy:** a magazine, printed once, with a copy in every subscriber's letter box.

> **Boundary check:** it never tells the sender who succeeded. "All four reactions done" needs a saga.

**Edge cases and exceptions:**

- The **`$Default` rule** accepts everything. A filter added next to it changes nothing.
- A **forgotten subscription** collects copies for ever. Give each one a time-to-live (expiry time) and an owner.

#### Event sourcing

**The everyday analogy:** a bank passbook. Lines are only added, and the balance is their total. But a bank book never forgets, and the law can force you to forget.

> **Boundary check:** it is worth it only where the history is the business. In other places it triples the work to build.

**Edge cases and exceptions:**

- **Requests to delete personal data:** keep personal details outside events, or encrypt them for each fan and throw away the key.
- **Formats are for ever:** a renamed field needs a new event version. Never edit old events.

#### Serverless

**The everyday analogy:** hiring a van by the hour. It is cheap for a rare move, but expensive if you drive it every day.

> **Boundary check:** "Low cost" is true for work that comes in bursts, is short or runs on a timetable. It is not true for steady all-day load, or a checkout that a cold start would harm.

**Edge cases and exceptions:**

- **Too many copies:** functions can send more than the database behind them can take. Limit the instances or add a queue.
- **Long jobs:** Durable Functions saves its progress after each step. That is why the 9,000 refunds survived restarts.

#### CQRS

**The everyday analogy:** a specials board. Diners read the board, not the store-room lists.

> **Boundary check:** it protects writes from reads, nothing more. Competition between writes stays, and reads are a second or two behind.

**Edge cases and exceptions:**

- **"My tickets"** straight after paying must come from the write side.
- **Never decide from the copy:** the command checks price and seat again.

#### API gateway

**The everyday analogy:** a festival's main gate. It checks wristbands once and shows the way to every area.

> **Boundary check:** it checks who you are and sends you to the right place. It does not decide what you may do, and it must never hold business rules.

**Edge cases and exceptions:**

- **Limits by IP address behind Front Door** group many fans together. Limit by the user in the token, or by key.
- **Services left public** let callers go round the gate.

#### Backend for frontend (BFF)

**The everyday analogy:** a personal assistant who brings their director exactly one page.

> **Boundary check:** the extra trip is worth it only if it combines data, trims data or keeps tokens out of the browser.

**Edge cases and exceptions:**

- **A slow optional call:** return part of the answer (`ticketsPending`) instead of waiting.
- **Rules drift apart:** a rule copied into two BFFs soon becomes different. Move it into a service.

#### Retry

**The everyday analogy:** calling a busy number again, with longer pauses, and stopping after three tries.

> **Boundary check:** it is for faults that fix themselves. When a system is overloaded, the retries **are** the overload.

**Edge cases and exceptions:**

- **`429` with `Retry-After`:** wait at least as long as the server asks.
- **A payment retried without an idempotency key** can charge twice.

#### Timeout

**The everyday analogy:** "if the bus is not here in ten minutes, I will take a taxi."

> **Boundary check:** it stops **your** waiting, not the work on the other side. So you do not know the result.

**Edge cases and exceptions:**

- **Time limits the wrong way round:** an outer timeout shorter than the inner one leaves work running that nobody waits for.
- **Ignored `CancellationToken`:** the timeout fires, but the thread stays busy.

#### Circuit breaker

**The everyday analogy:** a fuse box that switches off before the wires burn.

> **Boundary check:** it needs enough traffic for a failure percentage to mean something.

**Edge cases and exceptions:**

- **Many copies of the app** each see only some calls, so their breakers open at different times.
- **One breaker for a whole partner** also blocks the healthy endpoints along with the broken one.

#### Bulkhead

**The everyday analogy:** watertight rooms in a ship. One room floods, but the ship stays on the water.

> **Boundary check:** each part must still be able to take a normal jump in traffic. If not, you reject good requests.

**Edge cases and exceptions:**

- **A hidden shared pool** (one database, one connection pool) makes separate limits useless.
- **Unused spare capacity:** set the size of each part from real peak traffic.

#### Sidecar

**The everyday analogy:** a motorbike sidecar that carries the luggage wherever the bike goes.

> **Boundary check:** for one or two .NET services, a library is simpler and has no extra trip.

**Edge cases and exceptions:**

- **Start-up order:** the app can call before its sidecar is ready. Wait until it is ready.
- **Upgrades reach every service at once.** Release them step by step, like any release.

#### Ambassador

**The everyday analogy:** a translator who knows the strange habits of one difficult client.

> **Boundary check:** it is for one difficult system that you cannot change. With a good modern SDK, it is only an extra trip.

**Edge cases and exceptions:**

- It now **holds the old system's secrets**: keep them in Key Vault.
- **If the app and the ambassador both retry**, you get a small retry storm (many repeated calls).

#### Saga

**The everyday analogy:** booking a holiday. If the car booking fails, you cancel the hotel and flight. But you cannot take back a sent email. An undo step does not turn back time.

> **Boundary check:** data becomes correct over time, but steps are not hidden from others. Others may see, for a short time, a seat hold that will fail.

**Edge cases and exceptions:**

- **A compensation fails:** a refund needs retries, an idempotency key and an alert.
- **All data in one database:** use a transaction instead.

#### Transactional outbox

**The everyday analogy:** a tray for outgoing letters on your desk. You fill it while you update the file, and someone collects it later.

> **Boundary check:** it sends **at least once**, not exactly once.

**Edge cases and exceptions:**

- **The relay (sender) crashes before it marks a row as sent**, and then sends it again. Receivers must handle this safely.
- **Sent rows pile up** if there is no clean-up job.

#### Cache-aside

**The everyday analogy:** the Wi-Fi password on a sticky note. Check the note first. Ask only when it is not there.

> **Boundary check:** only for data that may be a little old. Never use it for money or seats at the moment of sale.

**Edge cases and exceptions:**

- **Stampede:** a popular item expires and everyone hits the database. Let one caller rebuild it.
- **Cache "not found" for a short time.** If not, requests for a deleted event skip the cache every time.

#### Claim check

**The everyday analogy:** a cloakroom ticket instead of carrying the coat.

> **Boundary check:** you get a second fetch and a second store to protect. It is pointless for a few KB.

**Edge cases and exceptions:**

- **The coat goes missing:** a lifecycle rule (automatic delete rule) removes the file before a slow receiver reads it.
- **A short-life SAS (temporary access link) expires** while the message waits. Let the receiver use its own identity.

#### Strangler fig

**The everyday analogy:** repairing a house room by room while you still live in it.

> **Boundary check:** you pay to run the old and new systems side by side for months.

**Edge cases and exceptions:**

- **Shared tables** stop both sides from changing. Move each route's data with the route.
- **The last 10%** of routes are the strangest. Plan time and money for them.

#### Queue-based load levelling

**The everyday analogy:** a queue at a theme park. The ride runs at its safe speed, however long the line is.

> **Boundary check:** you accept waiting so the system survives. With steady load, it only adds delay.

**Edge cases and exceptions:**

- **Fans who leave:** make their passes expire, or the line serves people who are not there.
- **Quiet growth:** set an alert on the age of the oldest item, not only the count.

#### Deployment stamps

**The everyday analogy:** a second restaurant branch built from the same plan.

> **Boundary check:** you run everything twice. If one scaled-out region still has room, wait.

**Edge cases and exceptions:**

- **Global data**, such as fan accounts, may be needed in several stamps. Decide what is shared first.
- **Stamps built by hand become different** from each other. The 11 hard-coded names in [Anti-patterns to avoid](#arch-decision-matrix/h-anti-patterns-to-avoid) showed this.

## How to read the ratings

> [!IMPORTANT]
> "Low" or "High" only compares the patterns with each other. Your own numbers may be different.

Read these four honest notes before you trust any cell in that table.

**1. Ratings are relative, not absolute.** "High complexity" for deployment stamps means "harder than a cache". It does not mean "too hard for you". Every rating compares the 22 patterns with each other, at roughly MelaPass's size.

**2. Cost depends on scale.** Serverless is the clearest example.

- At MelaPass, ticket PDF work is very busy for ten minutes and then does nothing. Scaling to zero saves real money.
- A job that runs at full speed all day pays for each use of something that is always in use. A container that is always on is often cheaper.

The opposite is also true. API Management units and Premium Service Bus namespaces cost the same on a quiet Tuesday as on drop day. This is because **you pay for idle capacity** (space you are not using). That is why this track shows no prices. Check the Azure pricing calculator with your own numbers.

> **Sunita:** "So I pay for the gateway on a Tuesday when nobody comes?"
>
> **Arjun:** "You do. You pay so that it's already there on drop day at ten."

**3. "Scalability" means "helps you carry load", not "is good".** Retry is rated Low because it does not help you carry more load. It can even add load during an incident. For example, 1,000 taps can become 27,000 calls, as you'll see below. That does not make it a bad pattern. It makes it a reliability pattern, not a scaling one.

**4. Latency works both ways.** Queue-based load levelling has a **Bigger hit** on purpose: fans wait in line. But the [year-two Diwali on the Common drop in Chapter 9](#arch-change-scale-patterns/h-queue-based-load-levelling) sold all tickets with almost no errors.

No fan would prefer a faster error page. CQRS makes reads faster but lets the screen be a second or two behind. For example, a fan sees the page at once, but the seat map on it may already be old. Always ask "faster for whom, and slower for whom?"

**The everyday analogy:** hotel stars. A three-star hotel in a village and one in central London are very different. Each cell is a fair label among these 22 patterns, never a measurement.

#### One pattern, rated at two scales

| Serverless for... | Ticket PDFs | An all-day price sync (imagined example) |
|---|---|---|
| Load shape | Ten-minute bursts, then nothing | Busy all day |
| Pay-per-use billing | Pays only for the burst | Pays for each use of something that is always in use |
| Honest cost rating | Low | Probably higher than one container that is always on |

Same row, opposite answers. That is why the cell says "Low (spiky work); High (steady load)".

> **Boundary check:** the ratings assume MelaPass's size: a few teams, and UK traffic with sudden jumps. At ten times the size, or with one team of three, work them out again.

**Edge cases and exceptions:**

- **Cost in people:** a Low-cost saga still needs a compensation for each step.
- **Ratings affect each other:** cache-aside reduces database load but adds a Redis with Medium cost. Judge the two together.

> **Mini-challenge:** Mohan reads "Serverless: Cost Low" and asks to move checkout to Azure Functions to save money. Using only the two tables, what do you say?

<details><summary>Answer</summary>

"Low" is for work that comes in **bursts**. Checkout is busy for the whole drop. Part 2 says to avoid serverless on a path that must be very fast and is always busy. The clash table also warns about cold starts at checkout. Keep checkout on Container Apps with a minimum number of replicas (copies).

</details>

> **Interview tip:** when you present a matrix like this, say "these are opinions based on experience" before anyone else does. Then explain one rating in detail, with its trade-off. This shows you know the matrix is a summary of reasons, not a replacement for thinking.

## Pick a pattern from your problem

Most people do not come to a pattern by its name. They come with a problem. Find the row that sounds like your problem, then read the chapter.

**The everyday analogy:** a chemist's counter. You describe what is wrong, and you get a medicine or advice on where to go.

| The problem you have | Reach for | What happened at MelaPass | Chapter |
|---|---|---|---|
| A new product, a small team and no idea where the boundaries are | Layered monolith, kept modular | Amit launched in six weeks | [Ch 1](#arch-monolith-layered) |
| One leaking feature crashes the most important path | Microservices, or at least a separate worker | The ticket-PDF leak restarted checkout | [Ch 2](#arch-microservices) |
| Many developers wait in line to deploy one app | Microservices, after a modular monolith | A one-line email fix waited five days | [Ch 2](#arch-microservices) |
| Checkout waits for jobs the fan does not care about | Event-driven architecture | Loyalty and analytics calls slowed checkout | [Ch 3](#arch-event-driven) |
| One fact needs several separate reactions | Pub/sub | `OrderPlaced` goes to tickets, email, loyalty and analytics | [Ch 3](#arch-event-driven) |
| Nobody can answer "Who held this seat, and when?" | Event sourcing | The seat ledger in `seat-events` | [Ch 3](#arch-event-driven) |
| A very large stream of clicks floods the database | Event-driven, with a streaming service | Clickstream moved to Event Hubs | [Ch 3](#arch-event-driven) |
| Jobs that come in bursts, are short or run on a timer | Serverless | Ticket PDFs and nightly payments to venues | [Ch 4](#arch-serverless) |
| A long series of steps must survive crashes and restarts | Serverless, with Durable Functions | 9,000 refunds after a cancelled show | [Ch 4](#arch-serverless) |
| Reads are far more than writes during jumps in traffic | CQRS plus cache-aside | 50,000 event-page views a minute | [Ch 5](#arch-cqrs) |
| Every client calls every service, and each has its own security | API gateway | Scanners stuck repeating calls nearly stopped a sale | [Ch 6](#arch-gateway-bff) |
| Phones download big responses and make many calls for each screen | BFF | The mobile event home screen went from six calls to one | [Ch 6](#arch-gateway-bff) |
| Calls fail sometimes, and work a moment later | Retry, with backoff (longer waits), jitter (random delay) and an idempotency key | Short problems at the card payment partner | [Ch 7](#arch-resilience) |
| Calls to a slow partner hang and keep threads busy | Timeout | The default 100-second `HttpClient` wait | [Ch 7](#arch-resilience) |
| Another system is down, and calling it makes things worse | Circuit breaker | The Riverside T20 final drop | [Ch 7](#arch-resilience) |
| One slow system takes all the resources from everything else | Bulkhead | Payment calls used up shared connections, so the event page stopped loading too | [Ch 7](#arch-resilience) |
| Every service copies the same common code | Sidecar (Dapr) | Messaging and secrets code, a little different everywhere | [Ch 7](#arch-resilience) |
| An old outside system needs special code that breaks easily | Ambassador | The venue box-office system | [Ch 7](#arch-resilience) |
| One business action goes across several services | Saga | Hold seat, take payment, issue ticket | [Ch 8](#arch-data-workflow-patterns) |
| Data is saved but the message about it gets lost | Transactional outbox | A fan paid and got no ticket | [Ch 8](#arch-data-workflow-patterns) |
| The same data, which rarely changes, is read thousands of times | Cache-aside | Event, venue and artist details | [Ch 8](#arch-data-workflow-patterns) |
| A message is too big for the broker | Claim check | 14 MB seat-map files | [Ch 8](#arch-data-workflow-patterns) |
| An old system must go, but rewriting it all at once is too risky | Strangler fig | The last monolith routes, moved one by one | [Ch 9](#arch-change-scale-patterns) |
| For a few minutes, the crowd is too big for the door | Queue-based load levelling | The virtual waiting room | [Ch 9](#arch-change-scale-patterns) |
| Customers in another region, a hard limit, or one failure hurts too much | Deployment stamps | The West Europe stamp | [Ch 9](#arch-change-scale-patterns) |

If you prefer to follow questions instead of reading a table, this flowchart covers the most common starting points. It asks one question: what hurts most right now?

```mermaid
flowchart TB
  start{"What hurts most<br/>right now?"}
  ms["Microservices<br/>after a modular monolith"]
  eda["Event-driven<br/>with pub/sub"]
  sls["Serverless"]
  cqrs["CQRS plus cache-aside"]
  gw["API gateway plus BFFs"]
  dep{"Brief blips<br/>or a long outage?"}
  retry["Retry with a timeout"]
  cb["Circuit breaker<br/>plus bulkhead"]
  saga["Saga plus outbox"]
  qbl["Queue-based load levelling"]
  sf["Strangler fig"]
  stamps["Deployment stamps"]
  start -->|"teams block each other"| ms
  start -->|"the user waits for side jobs"| eda
  start -->|"spiky or scheduled jobs"| sls
  start -->|"reads swamp writes"| cqrs
  start -->|"many clients, many services"| gw
  start -->|"a dependency misbehaves"| dep
  dep -->|"brief blips"| retry
  dep -->|"slow or down for minutes"| cb
  start -->|"one action spans services"| saga
  start -->|"a crowd bigger than the door"| qbl
  start -->|"an old system to retire"| sf
  start -->|"a region or blast-radius limit"| stamps
```

> **Aha!** Notice that "a dependency misbehaves" (another system you rely on has trouble) splits in two. Retry is for a short problem that fixes itself in a second. A circuit breaker is for an outage that will not fix itself quickly. Using a retry on a dead partner is how one problem becomes 27 calls.

#### One pain, walked through the table

Organisers want a live sales dashboard, refreshed every five seconds, for about 40 staff (illustrative).

> **Mohan:** "The page is slow. So do we need microservices, or a second database?"
>
> **Arjun:** "You've started with the names. Start with what hurts, and then count."

1. **Name the problem:** a slow query on the booking database. It sounds like "reads are far more than writes".
2. **Measure it:** 40 viewers every 5 seconds is 8 queries a second. Each one is slow because it adds up every sold seat each time.
3. **Pick the smallest fix:** a summary table, updated in the same transaction as each sale (simple CQRS). No new store, no delay.
4. **Note when to do more:** thousands of viewers would be a good reason for a separate read model.

The table chose the type of pattern. The numbers chose how big to make it.

> **Boundary check:** the table links a symptom (sign of trouble) to its usual cure, not to its cause. A memory leak looks like "we need to scale". A missing index looks like "we need CQRS". Profile (measure where time goes) first.

**Edge cases and exceptions:**

- **Two problems at once:** first fix the one that is losing money, then the one that only annoys people.
- **Some problems are a missing safety check**, not a missing pattern.

> **Mini-challenge:** during a drop, some fans get two confirmation emails for one order. Mohan asks, "Which row fixes this?"

<details><summary>Answer</summary>

None. Service Bus delivers at least once. So if `notify-worker` restarts before it finishes a message, it gets the message again. The fix is an **idempotent consumer** (save the order ID with each email and skip repeats). This is the fix for anti-pattern 6, not a new pattern.

</details>

## Patterns that work together and patterns that clash

Patterns are rarely used alone. Some pairs are so common that they are almost one pattern. Others look sensible alone and do serious harm together.

**The everyday analogy:** salt in the soup is good, and salt in the sauce is good, but both together can spoil the meal. Two good patterns can double one thing: retries, copies or rules in the wrong place. You taste salt at once. But a clash stays hidden until drop day.

> **Neha:** "Retry is good. So retry in three layers is three times as good?"
>
> **Suresh:** "Ask the payment partner. They were already down, and we didn't stop calling."

### Combinations that work

| Combination | Why they belong together | At MelaPass |
|---|---|---|
| **Saga + transactional outbox + idempotent consumers** | The saga needs the message of every step to arrive. The outbox makes sure it is sent. Idempotent consumers make "sent twice" harmless | The booking saga publishes `OrderPlaced` through the `Outbox` table in `sqldb-booking`. There is duplicate detection on the `orders` topic and an inbox (list of handled messages) in each consumer |
| **API gateway + BFF** | For everyone, the gateway controls who, how often and which version. Each BFF shapes data for one kind of screen | API Management is in front of `web-bff` and `mobile-bff`. Scanners use the "Venue Partners" API directly |
| **CQRS + event sourcing** | Events are a very good source for read models. An event store needs read models, because adding up all events on every page view is slow | `seat-events` in Cosmos DB feeds the `event-page-view` read model through the change feed |
| **CQRS + cache-aside** | The read model makes reads cheap. A cache in front makes the most popular reads almost free | Redis sits in front of `event-page-view` during drops |
| **Retry inside a circuit breaker, inside a timeout** | Retry handles short problems. The breaker stops retrying when the failure is clearly not short. The timeout limits the total time | `payments-api`: 2 s for each attempt, 2 retries, 6 s in total, and a breaker that opens when failures build up |
| **Pub/sub + competing consumers** | Each subscription gets its own copy. Several replicas share the work of each subscription | `tickets-worker` replicas increase when their subscription has many waiting messages |
| **Queue-based load levelling + cache-aside** | The queue protects booking. The cache protects the database from everyone refreshing while they wait | The waiting room keeps entry passes and "now serving" in Redis |
| **Strangler fig + API gateway** | The gateway is a natural front layer that can move routes one at a time | API Management sent `/payouts/*`, `/vouchers/*`, `/account/*` and `/venues/*` to their new homes |
| **Serverless + claim check** | A new file starts a function. Only the file's address travels as a message | Seat-map uploads raise Event Grid events, and a function makes small images for phones |
| **Sidecar + bulkhead and breaker policies** | The sidecar applies the same safety rules to every app, and you write them once | Dapr resiliency policies on Container Apps |

### Combinations that clash

| Clash | Why it hurts | The fix |
|---|---|---|
| **Retries at every layer** | Three layers that each try three times turn one failing call into 27. All of them hit a partner that is already in trouble | Pick one retry owner for each call, inside a total time limit. The other layers only use timeouts |
| **Event sourcing for simple CRUD** | You pay for projections (read copies), replays, snapshots and versions on data that nobody argues about | Use event sourcing only for the few things people argue about. Store profiles and settings in simple tables |
| **Microservices with a shared database** | Services cannot change their own tables without breaking others. This is a distributed monolith | Each service owns its data. Others use its API or its events |
| **Cache-aside on decision data** | An old cached price or seat count can sell a seat twice or charge the wrong amount | Cache only what is safe to be a little old. Read money and seats from the main, correct source |
| **Serverless with cold starts on the hot path** (the busiest, most important path) | The first fan after a quiet time waits for a cold start, right at checkout | Keep checkout on Container Apps that are always on, with a minimum number of replicas. Give functions the background work |
| **Saga without idempotent steps** | A repeated step charges twice or issues two tickets | Give every step an idempotency key and record what it has already done |
| **Unlimited serverless scale-out in front of a weak system** | Functions scale so well that they flood the database or partner | Set a maximum number of instances, or put a queue in between |
| **Gateway with business rules** | The gateway becomes a new monolith that every team must change | Keep the gateway for common jobs. Mohan's early-bird discount went into `booking-api` |
| **Retry without a breaker on a dead partner** | Every caller keeps calling, threads fill up and the whole app slows | Put a breaker in front of each remote system, behind a timeout |

#### The 27 calls, worked through

The card payment partner is down. Three layers each make up to three attempts. Every outer attempt starts a full set of attempts below it: 3 × 3 × 3 = **27** partner calls for each tap.

| Design | One tap | 1,000 taps (illustrative) |
|---|---|---|
| Three layers that retry | up to 27 calls | up to 27,000 |
| One retry owner (`payments-api`, 2 retries); outer layers only use timeouts | up to 3 | up to 3,000 |
| The same, after the breaker opens | 0 | close to 0, plus test calls |

> **Boundary check:** pairs only work when connected correctly: retry goes **inside** the breaker, and the total timeout is longer than one attempt.

**Edge cases and exceptions:**

- **Retry layers that you did not write:** Azure SDK clients and sidecar policies can retry by default. Count them.
- **Clashes that need a crowd:** unlimited serverless in front of a weak partner passes every test, and then floods it on drop day.

> **Mini-challenge:** Amit suggests Redis in front of the seat-hold check "so holds are faster during drops". Combination or clash?

<details><summary>Answer</summary>

A clash: **cache-aside on decision data**. A "F12 is free" that is one second old could tell two fans that each of them holds it. The seat ledger's optimistic concurrency (reject a save if the data changed) decides holds. Cache what fans look at, never what they buy.

</details>

> 🔗 **Deep dive:** for the strict differences between patterns that look alike, see [Boundary pairs people confuse](#dp-cheatsheet/h-boundary-pairs-people-confuse) in the Design Patterns cheat sheet. See especially [Retry vs circuit breaker vs bulkhead](#dp-cheatsheet/h-retry-vs-circuit-breaker-vs-bulkhead) and [CQRS vs event sourcing](#dp-cheatsheet/h-cqrs-vs-event-sourcing).

## MelaPass from month 0 to year three

Here is the whole journey again, this time as a list of decisions. Each row is one moment when a problem became bad enough to pay for a pattern. For example, the gateway came only when web, mobile and scanners all needed different data.

**The everyday analogy:** a home that grows with the family. Nobody builds six bedrooms on the wedding day.

| When | Patterns added | The pain that forced them | Main Azure tools | Chapter |
|---|---|---|---|---|
| Month 0–2 | Layered monolith | A product to launch in six weeks with a very small team | Azure App Service, one Azure SQL Database | [Ch 1](#arch-monolith-layered) |
| Month 9 | (the warning) | 12 developers in one codebase. The ticket-PDF leak took checkout down during the Diwali on the Common drop. One-line changes needed a full redeploy | — | [Ch 1](#arch-monolith-layered) |
| Month 10–14 | Microservices | One feature could crash everything, and teams blocked each other | Azure Container Apps, one database for each service (AKS noted for later, not used) | [Ch 2](#arch-microservices) |
| Month 12 | Event-driven, pub/sub, event sourcing | Checkout waited for side jobs. Nobody could explain who held a seat | Service Bus topic `orders`, Event Hubs, Cosmos DB `seat-events` | [Ch 3](#arch-event-driven) |
| Month 13 | Serverless | Ticket PDFs, refund batches and nightly payments ran on servers that were always on, and refunds stopped halfway | Azure Functions on Flex Consumption, Durable Functions | [Ch 4](#arch-serverless) |
| Month 15 | CQRS | 50,000 event-page views a minute slowed the database that bookings needed | Cosmos DB `event-page-view`, Azure Managed Redis | [Ch 5](#arch-cqrs) |
| Month 16 | API gateway, BFF | Web, mobile and scanners needed different data, and every service had to protect itself | Azure API Management, `web-bff` and `mobile-bff` on Container Apps | [Ch 6](#arch-gateway-bff) |
| Month 18 | Retry, timeout, circuit breaker, bulkhead, sidecar, ambassador | The card payment partner slowed during the Riverside T20 final drop, and waiting threads built up | `Microsoft.Extensions.Http.Resilience`, Dapr on Container Apps | [Ch 7](#arch-resilience) |
| Month 19–20 | Saga, transactional outbox, cache-aside, claim check | Bookings went across three services with no simple undo. Messages got lost. Some data was read very often. Seat maps were too big for the broker | Durable Functions, an outbox table in Azure SQL, Azure Managed Redis, Blob Storage with Event Grid | [Ch 8](#arch-data-workflow-patterns) |
| Year two | Strangler fig, queue-based load levelling with competing consumers, deployment stamps | The last monolith routes. 40,000 fans in one minute. EU fans, and one failure that could hit everyone | API Management as the façade, a Service Bus queue with KEDA, a second stamp in West Europe | [Ch 9](#arch-change-scale-patterns) |
| Year three | AI integration reference architecture: AI gateway, orchestration layer, grounding, safety layers, async generation (creating text in the background) | A model key inside the app, a made-up refund answer, 429s on a drop day and 40-second drafts | API Management AI gateway, Microsoft Foundry, Azure AI Search, Azure AI Content Safety, a Service Bus queue | [Ch 10](#arch-ai-integration) |

And here is where it ended: the year-two platform from the [story page](#arch-story/h-the-final-architecture-at-a-glance).

```text
  Fans: web + app                 Venue scanners
        |                               |
        v (1)                           v (1)
+--------------------------------------------------+
| Front Door: one global entry  UK South + EU      |
+--------------------------------------------------+
                         | (2)
                         v
+--------------------------------------------------+
| API Management: keys  limits  routing            |
+--------------------------------------------------+
     | (3)                | (3)                | (3)
     v                    v                    |
+---------+         +------------+             |
| web-bff |         | mobile-bff |             |
+---------+         +------------+             |
     |                    |                    |
     v                    v                    v
+--------------------------------------------------+
| Container Apps    (every app has a Dapr sidecar) |
|  catalogue-api    booking-api    payments-api    |
+--------------------------------------------------+
     | (4)                | (5)                | (6)
     v                    v                    v
+----------+     +---------------+    +------------+
| Redis +  |     | Azure SQL     |    | card       |
| Cosmos   |     | bookings +    |    | payment    |
| DB views |     | outbox        |    | partner    |
+----------+     +---------------+    +------------+
                         | (7)
                         v
          +----------------------------------+
          | Service Bus: orders topic        |
          |   + waiting-room queue           |
          +----------------------------------+
              |            |             |
              v            v             v
       tickets-worker  notify-worker  Azure Functions
```

Read it as a list of the patterns in use. The numbers match the drawing.

1. Front Door sends fans to a **deployment stamp**.
2. API Management is the **API gateway** and the **strangler fig** façade.
3. The two **BFFs** shape data for each screen.
4. Reads come from the **CQRS** read model, with **cache-aside** in Redis.
5. Writes go through the **saga** and the **outbox**, after the **waiting room** has smoothed the crowd.
6. The partner call is wrapped in **timeout, retry, circuit breaker and bulkhead** in the code of `payments-api`. Each app's Dapr **sidecar** handles messaging and secrets.
7. **Pub/sub** sends `OrderPlaced` to **event-driven** workers and **serverless** functions.

> **Aha!** Count the patterns on that one diagram: almost all 22. But in month 2, the right number was one. Architecture is not about using the most patterns. It is about adding the next one at the right time.

> **Boundary check:** MelaPass's own problems set this order. A payments start-up might need event sourcing in month 1. Copy the habit, not the order.

**Edge cases and exceptions:**

- **Early for a reason:** if venues had needed their own keys in month 3, the gateway would have come in month 3.
- **Patterns leave too:** when the strangler fig moves its last route, remove the old routing rules.

> **Mini-challenge:** Sunita asks, "We were splitting in month 10 anyway. Wouldn't building the West Europe stamp then have been cheaper?"

<details><summary>Answer</summary>

No. There were no EU fans yet, so a second copy would double running costs for nothing. With hard-coded names and no template, it would also become different from the first copy from day one. Stamps come after infrastructure as code and a real reason.

</details>

## Anti-patterns to avoid

An **anti-pattern** is a common design that looks fine but causes trouble. Check your own system against this list.

These are the mistakes this track saw most often, at MelaPass or on the way there. Each one has a fix.

1. **Microservices on day one.** If you split before you know the boundaries, you get all the costs of a distributed system and none of the benefits. **Fix:** start with a layered monolith, make it modular, and split only when you can name the problem the split will fix.
2. **The distributed monolith.** Services that share a database, or must all deploy together, are a monolith with network calls added. **Fix:** one owner for each piece of data. Other services use its API or its events.
3. **Too many calls in a chain, each waiting for the next.** A request calls five services one after another. It is as slow as all five added together, and it breaks when any one of them breaks. **Fix:** make sure every waiting call is really needed. Publish events for anything the user does not wait for.
4. **No timeouts, or one very large timeout.** The default `HttpClient` timeout is 100 seconds. During the Riverside T20 drop, that is how waiting threads built up. **Fix:** give every call a timeout shorter than its caller's, based on real p99 data (the time within which 99 of 100 calls finish).
5. **Retry storms.** Retries at every layer multiply into 27 calls to a partner that is already struggling. **Fix:** one retry owner for each call, with backoff and jitter, a total time limit, and a circuit breaker in front.
6. **Money without idempotency.** A repeated payment or a duplicate message charges a fan twice. **Fix:** an idempotency key on every money call, and idempotent consumers on every subscription.
7. **The dual write** (writing to two places separately). If you save to the database and then publish to the broker, the message is lost when the second step fails. **Fix:** the transactional outbox, or a change feed that publishes for you.
8. **Event sourcing everything.** Profiles and venue addresses do not need a history, and their read copies cost real effort. **Fix:** use event sourcing only for the few things people argue about, such as seats and money.
9. **A gateway that holds too much logic.** Business rules in gateway policies turn the gateway into a monolith that every team has to change. **Fix:** keep the gateway to "who, how often, where and which version". Put rules in services.
10. **Stamps built by hand.** A second region copied click by click becomes different from the first within weeks. **Fix:** build every stamp from the same Bicep template, with deployment stacks to stop unplanned changes. First remove hard-coded names.

> **Neha:** "Did we make any of these ourselves?"
>
> **Amit:** "Number 4. In month 18, our waiting threads built up. And number 7, until a fan paid and got no ticket."
>
> **Arjun:** "So read the list again, and think of your own system this time."

> **War story:** before the West Europe stamp could be built, the team had to remove 11 hard-coded resource names from the code and pipelines. Any one of them would have pointed the EU stamp at UK resources. The stamp took three weeks to build. The next one, from a clean template, should take far less.

> **Mini-challenge:** find the anti-patterns in this plan for a merchandise (fan goods) shop. It has five microservices for a team of three, all sharing one Azure SQL database. It also has a "bundle discount" in an API Management policy.

<details><summary>Answer</summary>

**Microservices on day one** (1), **the distributed monolith** (2) and **the gateway with too much logic** (9). Start with one service and put the discount in tested code.

</details>

## Your learning path from here

It's 17:00, and the review begins. Neha closes nine of the ten tabs.

> **Arjun:** "Which one did you keep?"
>
> **Neha:** "The one with our problem in it."

This track is the easy first step. These pages take the same ideas further. For example, if your team likes new patterns a little too much, start with the 10 questions.

| Next step | Where | What you'll find |
|---|---|---|
| A stricter pattern matrix | [The pattern selection matrix](#dp-selection-matrix/h-the-selection-matrix) | The same decision, with stricter boundaries and more of Microsoft's pattern list |
| Look-alike patterns, side by side | [Boundary pairs people confuse](#dp-cheatsheet/h-boundary-pairs-people-confuse) and the [decision trees](#dp-cheatsheet/h-decision-trees) | Exactly where one pattern ends and the next begins |
| Before you add any pattern | [The 10 questions before adding any pattern](#dp-cheatsheet/h-the-10-questions-before-adding-any-pattern) | A checklist to stop you adding patterns without need |
| The journey from monolith to microservices | [The SwiftBite story](#services-story) | Eleven chapters on splitting, data, gateways, deployments and scale |
| Choosing a message broker | [The five questions, in order](#messaging-choosing/h-the-five-questions-in-order) | Service Bus vs Event Hubs vs Kafka vs RabbitMQ, chosen by type of work |
| Choosing an Azure service | [The master scenario table](#azs-chooser/h-the-master-scenario-table) and [Container Apps or AKS?](#azs-chooser/h-containers-container-apps-or-aks) | Which Azure product fits each situation, and how to set it up |
| Knowing when it's broken | [The PulsePay story and cross-link map](#sre-story) | Tracing, SLOs (service targets), alerts and handling incidents for the systems these patterns build |

> 🔗 **Deep dive:** if interviews are your goal, use this page with [the Design Patterns principal interview bank](#dp-interview-principal). Practise explaining one rating from the matrix out loud, with its trade-off.

## Check your understanding

1. Retry is rated **Low** for scalability. Is it a weak pattern?

<details><summary>Answer</summary>

No. It is a **reliability** pattern, not a scaling one. It is useful for short, temporary problems.

</details>

2. What happens if cache-aside gives live seat counts at the moment of sale?

<details><summary>Answer</summary>

A slightly old count can say that a seat that has just been sold is free. So you risk selling it twice. Decide holds and prices from the main, correct source.

</details>

3. A team of four launches a new product with one web app. Where do they start, and what would make them change?

<details><summary>Answer</summary>

A modular layered monolith, until a real problem appears (teams blocking each other, one feature crashing another).

</details>

4. Queue-based load levelling is a **Bigger hit** on latency. Why accept it?

<details><summary>Answer</summary>

Without it, fans would have got errors, not a fast answer. Fans waited their turn, and the drop sold all tickets with almost no errors.

</details>

5. EU fans' data must stay in the EU, but UK South has plenty of capacity. Do you need a stamp?

<details><summary>Answer</summary>

Yes. More capacity solves a size problem, not a rule about where data is kept. Such a rule is one of the reasons for a stamp in Part 2.

</details>

## Key takeaways

- Every pattern fixes one exact problem and adds a cost somewhere else. Name both before you choose.
- Start with a layered monolith. MelaPass used one pattern in month 2 and nearly all 22 by year two. A real problem earned each one.
- Scaling patterns (microservices, CQRS, cache-aside, load levelling, stamps) and reliability patterns (retry, timeout, breaker, bulkhead) answer different questions. Do not mix them up.
- Cost depends on scale. Serverless is cheap for work that comes in bursts and can be expensive for steady load. Gateways and Premium brokers cost money even when they do nothing.
- Complexity is a cost that people pay. Sagas, event sourcing, microservices and stamps need the most skill and operations work.
- The strongest designs combine patterns: saga with outbox and idempotent consumers, gateway with BFFs, CQRS with a cache, retry inside a breaker inside a timeout.
- The worst designs combine them badly: retries at every layer, a shared database under microservices, event sourcing for simple CRUD.
- Use the matrix to choose two or three patterns, then read those chapters. The trade-offs are in the detail.
- "It depends, and here's on what" is the answer. This page is the "here's on what".

## Sources

- Microsoft Learn, Azure Architecture Center, "Architecture styles": https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/
- Microsoft Learn, "Cloud design patterns": https://learn.microsoft.com/en-us/azure/architecture/patterns/
- Microsoft Learn, "Choose an Azure compute service": https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/compute-decision-tree
- Microsoft Learn, "Asynchronous messaging options": https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/messaging
- Microsoft Learn, "Saga distributed transactions pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/saga
- Microsoft Learn, "Cache-Aside pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside
- Microsoft Learn, "Claim-Check pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/claim-check
- Microsoft Learn, "Backends for Frontends pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends
- Microsoft Learn, "Bulkhead pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead
- Microsoft Learn, "Retry pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/retry
- Microsoft Learn, "Azure Well-Architected Framework": https://learn.microsoft.com/en-us/azure/well-architected/
- Microsoft Learn, "Azure pricing calculator": https://azure.microsoft.com/pricing/calculator/
