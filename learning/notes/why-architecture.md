---
title: Ch 19 · Design questions
track: Why This Service?
date: 2026-12-25
summary: The open questions of an architect interview, with Mango Basket as the example. Millions of users, sudden peaks, stateless servers, services and their borders, a slow neighbour, ten times the events, and an old .NET application on its way to Azure.
---

"Design a system for millions of users." There's no single right answer to this, and that makes people nervous. But there is a right **way** to answer. This page gives you the way, and then you walk it with the questions that come most often.

## Learning objectives

After reading this page, you'll be able to:

- Answer any design question in six steps, with numbers
- Design a shop, an order flow, a document flow and a notification system
- Say what "stateless" really means, and where the state goes
- Decide between one application and many services, and find the borders
- Keep a system alive when one part is slow, down or flooded
- Move an old .NET Framework application to Azure, step by step

## In short

Start with questions and numbers, not with services. Draw the simplest design that works. Then find the first part that will break, and repair only that.

Three ideas solve most design questions. **Servers forget everything**, so you can add and remove them. **Slow work waits in a queue**, so the user doesn't. **Each part has a limit and a plan B**, so one failure stays small.

## Six steps for any design question

Rohan gets a marker and the sentence "design a grocery shop". He starts to draw Kubernetes.

"Stop," says Kavita. "How many customers? What must never fail? You're answering a question that I haven't asked."

Use these six steps. In 45 minutes, spend the first ten only on steps 1 and 2.

| Step | What you say or do | At Mango Basket |
|---|---|---|
| 1. Ask | Who uses it? What must work? What may be late? How much downtime? | Ordering must work. An invoice may come minutes later |
| 2. Calculate | Requests a second, data a day, normal and peak | 300 a second normally, 6,000 for 20 minutes at the sale |
| 3. Draw simply | Browser, API, database. Nothing more | One application, one database |
| 4. Find the first limit | What breaks first when the traffic doubles? | Reads from the database |
| 5. Improve | One change for one problem, and its price | A cache. Price: a value can be 30 seconds old |
| 6. Break it | What if this box is slow, down, or gets a request twice? | Payment is slow: timeout, "payment pending", check later |

Two sentences help you in each step: "I assume ..., is that right?" and "I choose this because ..., and I pay with ...".

## A shop for two million customers

**The questions:** "How do you design a scalable web application? For millions of users? Highly available? And with sudden peaks?" It's one design with four views.

First the numbers. "Two million customers" says little. What counts is how many ask at the same second. At the sale, that's 6,000 requests a second. Suppose all of them reach the API, and Redis answers 80%. Then 1,200 go on to the database.

Suppose a load test shows 400 requests a second for each server. Then you need 6,000 ÷ 400 = 15 servers. They run in three zones, and one zone can fail. So start 24, and 16 are left.

```mermaid
flowchart TB
  U["Customers"] --> F["Front Door<br/>nearest entry, cache, WAF"]
  F --> G["API Management<br/>limits, keys, versions"]
  G --> A["Stateless API<br/>in 3 zones, 6 to 40 servers"]
  A --> R["Redis<br/>prices, sessions"]
  A --> D["Azure SQL<br/>zone redundant"]
  D --> RR["Read replica<br/>lists and reports"]
  A --> Q["Service Bus"]
  Q --> W["Workers<br/>invoice, message, stock"]
  F --> B["Blob Storage<br/>photos, scripts"]
```

Now the four views.

**Scalable** means: more machines give more capacity. This works for the API at once, because it keeps no state. It doesn't work for the database so easily. So keep work away from the database: cache, replica, queue. [How a database grows](#why-sql/h-grow-in-the-right-order) has the full order.

**Millions of users** means mostly reads. For each order, a customer looks at some 50 pages. So pictures and scripts come from the edge, and product data from Redis with a short expiry.

**Highly available** means: no single part whose failure stops the sale.

- At least three servers in three zones (separate data centres in one region).
- Health checks take a sick server out of the traffic. They ask "can you work?", not only "are you running?".
- The database has a copy in another zone and switches by itself.
- A second region only if the business pays for it. [Recovery](#why-recovery) has the steps and the maths.

**Sudden peaks** need a plan before the peak:

1. Known peak: scale up before. The sale starts at 19:00, so the servers are ready at 18:30.
2. Unknown peak: autoscale on requests or queue length. It needs some minutes, so keep a reserve of about 30%.
3. The first minutes: the queue takes the writes, and the cache takes the reads.
4. More than you can handle: refuse the unimportant part first (load shedding). Ordering stays, recommendations go.
5. Test it with a load test at 1.5 times the expected peak.

"And ten times the traffic, without a warning?" Protect first: rate limits, and simple pages from the cache. Then add servers, while you watch the database. A tenfold peak is often a bot or a retry storm, so look who is calling.

<details><summary>Kavita asks back: autoscale is on. Why was the shop still down for four minutes?</summary>

Autoscale first measures, then decides, then starts new servers, and then they warm up. That takes minutes. During this time, the old servers are full. So I need a reserve, a faster start, and a schedule for known peaks. And the new servers may have opened hundreds of new database connections. So I check if the API was the limit at all.

</details>

## Stateless: what the server may forget

**Stateless** means: no server keeps something that the next request needs. Then any server can answer any request, and you can stop one without asking anybody.

It doesn't mean that there's no state. The state only lives somewhere else. Ask two questions for each piece: *Can it be created again?* and *Who needs it?*

| State | Put it here | If it's lost |
|---|---|---|
| Orders, payments | Database | Never acceptable. Backup and replica |
| Basket, session | Redis, or the database if it must survive | Annoying. The customer fills it again |
| Who is signed in | Protected cookie or token | Sign in again |
| Photos, invoices | Blob Storage. Azure Files if an old program needs a folder | Not acceptable for invoices |
| Settings | App Configuration, secrets in Key Vault | Deploy again |
| Prices in memory | The server itself, as a cache | Nothing. It loads them again |

So memory is allowed, if the content can be created again.

**"With one server the login works. With three servers, the session sometimes disappears. Why?"** The session is in the memory of server 1, and the next request goes to server 2. There are two repairs:

- **Sticky sessions:** the load balancer always sends a user to the same server. That's quick, but if the server goes, the session goes too. And after scaling out, old users stay on the full server.
- **Shared session:** put it in Redis. This is the real repair.

In ASP.NET Core, there's a second trap. Cookies are encrypted with keys, and each server can have its own keys. Then server 2 can't read the cookie of server 1. So all servers must share the **Data Protection** keys, for example in Blob Storage, protected by Key Vault.

## Orders, documents and messages

### An order system

Ask first what the customer must wait for. At Mango Basket: "Is it in stock?" and "Do we have your order?" All else is a chain of events.

1. The browser sends the order with a key that it created. Two taps have the same key, so there's one order.
2. The API saves the order as "Pending" and an outbox row, in one transaction.
3. Stock is reserved for 10 minutes. Then the payment runs. Then the order is "Confirmed".
4. Each step is a message, so each step can be repeated.
5. If a step fails for good, the earlier steps are corrected: release the stock, give the money back.

The details have their own pages: [the queue design](#why-messaging) and [the SQL that survives duplicates](#why-scenarios).

### Files and documents, millions a day

**The question:** "Sellers upload invoices and delivery papers. We need the text and the amounts. Five million a day." The numbers: 5 million ÷ 86,400 seconds ≈ 58 a second. If the peak is five times higher, that's 290 a second. If one paper needs 2 seconds, 290 × 2 = 580 papers are in work at the same time.

```mermaid
sequenceDiagram
  participant S as Seller
  participant A as API
  participant B as Blob Storage
  participant Q as Queue
  participant W as Worker
  S->>A: I want to upload
  A-->>S: link for one file, valid 10 minutes
  S->>B: upload directly
  B->>Q: event, new file
  Q->>W: one job
  W->>B: check, read text, save the result
  W->>A: status is Ready
  S->>A: what is the status?
```

These are the decisions, each with its reason:

- **The file doesn't go through the API.** A large file would hold memory and a connection. The seller gets a short-lived link (a SAS) for one file and uploads directly.
- **The answer to the seller is "received", not "done".** The status is in a table: Received, Working, Ready, Failed.
- **Check before use:** type, size and a malware scan. Until then, the file stays in a separate container.
- **The work is safe to repeat.** The result has a name made from the file ID and the version of the program.
- **Bad files go aside** after some tries, with a reason that the seller can read.
- **Workers have a maximum**, because the text recognition service has its own limit.

"Why Blob Storage and not a folder on the server?" The server is stateless, and a folder disappears with it.

### Notifications

**The question:** "Send order updates by app, SMS and email." The hard part isn't sending. It's sending *once*, to the *right* channel, and not at 3 at night.

- One service gets events such as "rider is near". Other teams never call the SMS company themselves.
- It looks up the wishes of the customer: which channel, which language, quiet hours.
- Each channel has its own queue. If the email company is down, the app messages still go.
- Two priorities: "your code" goes before "20% off bananas". They have separate queues and workers.
- A unique key stops doubles: order 4711 + "rider is near" + channel.
- Each message has an end. "Rider is near" is useless after 10 minutes.
- If the SMS company fails, the order still goes on. Save the result that the company reports back.

## One application or many services?

"Mango Basket has 14 developers," says Rohan. "So let's build 14 services."

"Who gets the phone call at night for service 9?" asks Kavita.

**A modular monolith** (one application with clear parts inside) is the better start for most teams. One deployment, one database, one place to search for errors. A call between two parts can't time out.

**Microservices** are worth it when at least one of these is true:

- Two teams block each other, because they must release together.
- One part needs a very different size: the search needs 40 servers, the invoice 2.
- One part must not pull down the rest, or has stricter rules, such as payment.

You pay with network calls, more monitoring, data in many places and no common transaction. Kavita would split off payment and photo processing first, and leave the rest together.

### How to find the borders

Cut along the **business**, not along the technology. "Database service" is a bad cut. "Payment" is a good one. Microsoft's guide starts with a **bounded context**: an area where a word has one meaning. "Order" means a basket with prices for the shop, and a list of shelves for picking.

Then test your border with five questions:

1. Can one team change it and release it alone?
2. Does it own its data? No other service reads its tables.
3. Do two services talk all the time for one click? Then they belong together.
4. Must two things change in one transaction? Then keep them together.
5. Can you say its job in one sentence without "and"?

If you aren't sure, make it bigger. Splitting later is easier than joining.

### How services talk

| Way | Use it when | Price |
|---|---|---|
| REST with JSON over HTTP | Browsers, partners, public APIs | Larger messages, no strict contract by itself |
| gRPC | Many internal calls, streams | Small binary messages, but browsers can't call it directly and people can't read it |
| GraphQL | An app needs different pieces for each screen | Harder caching and limits. One query can be very expensive |
| Message or event | The answer may come later | Data is a bit old, duplicates are possible |

**Synchronous or asynchronous?** Synchronous means that the caller waits. Use it if the next step is impossible without the answer: a price, a login. In all other cases ask: "What does the user lose if this comes 5 seconds later?" If the answer is "nothing", send a message. And keep chains short. Service A waits for B, B waits for C, and then C decides the speed of all.

**Orchestration or choreography?** With **choreography**, each service listens and reacts, like dancers who know their steps. With **orchestration**, one service gives the commands and knows the state.

- Choreography fits two or three simple steps. New listeners are easy. But nobody can say where order 4711 is.
- Orchestration fits money, many steps, waiting times and corrections. But the conductor needs care, because it must not become the place for all business rules.

Mango Basket uses orchestration for order and payment. "Send a thank-you message" is choreography.

**Versions of an API.** Adding a field is safe, if readers ignore unknown fields. Removing or renaming one breaks somebody. Then put a new version next to the old one, for example `/v2/orders`. Tell the users an end date, measure who still calls v1, and only then switch it off. Events need the same care, and they live longer, because old ones wait in queues.

**Event sourcing** means that you store each change, and not only the last state. A bank account is the best example. It gives a full history, but it makes queries, changes of the format and corrections harder. Use it for one part with a real need, not for the whole shop.

## Data across services

**"How do you handle a transaction over several services?"** Try to avoid it: draw the border so that things that change together live together. If that's impossible, use a **saga**. Each service commits its own step, and a later step can correct it.

Around it you need three small tools. They come up in nearly every interview, so know the problem of each:

| Tool | The problem | The idea |
|---|---|---|
| Outbox | Order saved, event lost | Save the event in the same transaction, send it after |
| Idempotent receiver | Event comes twice | Unique ID, saved with the result |
| Reconciliation | Something was lost anyway | Compare both sides each day, and repair |

**"The payment works, but the order service fails. What now?"** The money is taken and no order exists. Nobody may guess here. The design looks like this:

1. The order exists **before** the payment, as "Pending". So there's always something that the payment belongs to.
2. The payment service saves "Paid" and an event in one transaction. The event waits until the order service is back.
3. The order service sets "Confirmed". If the event comes twice, nothing changes.
4. A job looks for orders that are "Pending" for more than 15 minutes, and asks the payment service.
5. If the order can't be delivered any more, a refund starts, with its own key.

The customer sees "We have your payment and are confirming your order". That's honest, and it stops the second tap.

<details><summary>Kavita asks back: why not one transaction over both databases?</summary>

A distributed transaction locks rows in both databases until both agree. If one side is slow, the other side waits with locks. Many cloud services and all payment partners don't take part in it. And both services must be up at the same time, which is what I wanted to avoid. A saga accepts a short time in between, and I show this state to the user.

</details>

## When one part is slow, down or flooded

### A slow service must not stop the others

Slow is worse than down. A service that's down answers with an error at once. A slow one holds your threads and connections, until nothing is left for the others. This is called a **cascading failure**. Use these tools in this order:

1. **Timeout.** Without one, a call can wait for minutes. Set it a little above the normal slowest answer.
2. **Bulkhead.** Each neighbour gets its own limit, for example 60 calls at the same time. The name comes from ships: a hole fills one room, not the ship.
3. **Retry**, only for short errors and only for work that's safe to repeat. Two or three times, with growing pauses and some randomness.
4. **Circuit breaker.** After many errors, stop calling for some seconds. The neighbour can recover, and your users get a fast answer.
5. **Plan B.** The last known price, an empty list of recommendations, or "we'll send it later".

In .NET, `Microsoft.Extensions.Http.Resilience` gives you these with some lines of code. [Situation 26](#why-scenarios) has an example, and [the resilience chapter](#sd-resilience) has the depth.

### A service is unavailable for 30 minutes

Thirty minutes is too long for retries inside a request. So first ask what kind of work it is:

- **The work can wait** (invoice, message): it stays in the queue. Check that the messages live longer than the failure. Stop the workers with the circuit breaker, so that the tries aren't used up and good messages don't land in the dead letters.
- **The user needs the answer** (delivery slots): show the last known slots with a note, or switch off the button. The rest of the page works.
- **It's money:** never guess. Save "pending", tell the customer, check later.

After 30 minutes, the backlog comes. If 40 orders a second waited, that's 40 × 1,800 = 72,000 messages. Start slowly, or you push the service down again. Then compare both sides.

### What if the database, Redis or the network fails?

- **The database is down.** Reads of products can come from the cache for a while. New orders can't be accepted safely without a store. So say it clearly, or accept them into a queue as "received, not confirmed", if the business agrees. The database switches to its copy in another zone, and the app must connect again by itself.
- **Redis is down.** The shop must still work, only slower. The danger is that all reads hit the database at once. So limit these reads, keep a small cache in memory, and let only one request load each key. If sessions live there, people must sign in again. [Redis](#why-redis) has more.
- **The network has short errors.** Retries with a pause. If the line to your own data centre is cut, the queue holds the work on both sides.

### A Kafka topic gets ten times the events

First look at three numbers: events coming in, events finished, and the lag (how far the readers are behind). Then go step by step:

1. **Is it real?** A program in a loop or a repeated import is stopped at the source.
2. **Can the brokers take it?** Disk, network, and how long until the events are deleted? If the lag comes near the retention, make the retention longer now. This saves the data.
3. **Are the readers slow?** Read in batches and write in batches. Often that's enough.
4. **More readers**, up to the number of partitions. The next one would have nothing to do.
5. **One partition much fuller than the others?** That's a hot key. More partitions don't help, a better key does.
6. **More partitions**, if all are full. Then a key can move to another partition. So let the readers finish the old events first, or make them safe against wrong order.
7. **The database behind it** sets the last limit. Don't add readers when it's at 90%.

And drop what may be dropped. Every second position of a rider is enough. An order event is never dropped. With Event Hubs, raise the units too. The number of partitions is fixed on the Standard tier, so plan it for the peak. More in [the event chapter](#why-events).

### One region gets much more traffic

"Bengaluru has ten times the orders of all other cities. How do you scale?" First ask where the limit is. Cities in one country can be served from one Azure region. Then "region" is only a hot key in the data.

- **Static content:** the edge near the user. Front Door does this.
- **API:** scale the hot region alone. Each region has its own minimum and maximum of servers.
- **Data:** give each city its home. If Bengaluru is too big for one shard (one part of the data on its own server), split it by store, not by city.
- **Neighbour helps?** Sending users to another region adds distance. And the other region needs spare room, and the data must be there.

Don't copy the big setup to all regions. The quiet ones would cost money for nothing.

## Finding the bottleneck

**"The application is fine all day and very slow at the peak. What do you look at?"** If it's only slow under load, something is **shared and full**. Don't guess. Follow one slow request through all parts (a trace), and see where the time goes.

| What you see | Probably | First action |
|---|---|---|
| Web server CPU above 85% | Too much work for each request, or too few servers | Add servers now, then use a profiler |
| CPU low, answers slow | Waiting: locks, connections, threads, a partner | Look at the waits and the pools |
| Database CPU high | One or two expensive queries, called very often | Top queries in Query Store, cache |
| Errors "connection pool timeout" | Slow queries, or connections that aren't closed | Repair the slow query, use `using` |
| Memory grows until a restart | A cache without a limit, lists that live for ever | Memory dump, compare two moments |
| Garbage collection takes much time | Many large objects for each request | Smaller pages, streams |
| Only some requests slow | One customer, one key, one server | Group the slow ones, compare |

**High CPU or memory on a .NET server:** save the evidence first, with a dump or a trace (`dotnet-counters`, `dotnet-trace`, `dotnet-dump`). Then restart one server to help the users. If you restart first, the reason is gone.

**How to make an API faster,** from cheap to expensive: return fewer fields and pages, not all rows. Remove queries inside loops. Do independent calls at the same time. Cache what's read often. Compress the answer. Move slow work to a queue. Then buy more. Watch the slowest 5 of 100 requests, not the average.

**The database is the limit. What are the options?** Go in this order, and stop when it's enough:

1. Repair the top queries: plan, index, fewer columns.
2. Read less often: cache.
3. Move reads away: read replica. A replica is often some seconds behind, so don't use it right after a write.
4. Write smarter: batches, a queue for peaks.
5. A bigger server.
6. Old data out: partitions, archive.
7. Split the data over servers: **sharding**. Last, because joins, transactions and reports across shards become hard.

"Why is writing harder to scale than reading?" You can copy data and read from ten copies. But each write must reach all copies, and there's one place that decides the order. More in [SQL or NoSQL](#why-sql). For crores of rows (one crore is ten million), the same list works. An index finds one row in 90 million with a few reads. The problem is a query that must touch all of them.

<details><summary>Kavita asks back: when do you cache, and when do you ask the database?</summary>

I cache when many people read the same thing, when it changes rarely, and when a value that's a bit old does no harm: product names, prices on a list. I ask the database when the value decides about money or stock: the price at checkout, the last bag of rice. And I don't cache to hide a bad query, because the first request after the expiry is still slow.

</details>

## Security in one minute

An interviewer asks "And how do you secure it?" at the end. Go from outside to inside, with one sentence for each step:

1. **Edge:** Front Door with a web application firewall (WAF), against known attacks and floods. Nobody can reach the servers around it.
2. **API:** a valid token on each call, a rate limit for each client, checks of each input.
3. **People:** Microsoft Entra ID, multi-factor sign-in, roles. "Who are you?" is authentication, "may you?" is authorisation. The API also checks that order 4711 belongs to this customer.
4. **Service to service:** managed identity and a token, also inside the network. Each service gets only the rights that it needs.
5. **Secrets:** the best secret is none. The rest is in Key Vault.
6. **Data:** encrypted on disk and on the way, reached through private endpoints.
7. **Watching:** log who did what, and send an alert for strange things.

The reasons, tokens and flows are in [Identity](#why-identity), the closed network is in [Network](#why-network).

## Which box on Azure, and its twin on AWS

Say the need first and the product second. This table is the short version, and each row has its own chapter.

| Need | Azure, and the reason | AWS |
|---|---|---|
| A web app without server work | [App Service](#why-app-service): deploy code, slots, autoscale | Elastic Beanstalk |
| Small pieces of work on events | [Functions](#why-functions): scale to zero, you pay for runs | Lambda |
| Containers, but no Kubernetes work | [Container Apps](#why-container-apps): scales on queues, down to zero | ECS with Fargate |
| Full control of the platform | [AKS](#why-kubernetes): only with a team that wants to run it | EKS |
| Door for the world | Front Door: near the user, WAF, switch between regions | CloudFront |
| Door for APIs | [API Management](#why-apim): behind the edge, in front of the services | API Gateway |
| Jobs, news, streams | [Service Bus](#why-messaging), [Event Grid, Event Hubs](#why-events) | SQS, SNS, EventBridge, Kinesis |
| Files, shared folder, disk | [Blob, Files, managed disk](#why-storage) | S3, EFS, EBS |
| Identity for a program | [Managed identity](#why-identity) | IAM role |

For Mango Basket, Kavita chooses Container Apps. The team has containers and queues, but only two platform engineers.

For AWS questions in detail, see [compute](#why-aws/h-ec2-or-ecs-or-lambda), [storage](#why-aws/h-s3-or-ebs-or-efs), [messages](#why-aws/h-sqs-or-sns-or-eventbridge-or-kinesis) and [any system on AWS in 8 steps](#why-aws/h-design-any-system-on-aws-in-8-steps).

**A landing zone** is the prepared ground for all of this: subscriptions, network, identity, rules and logs, before the first application arrives. **To your own data centre** there are three ways. Hybrid Connections reach one TCP address from App Service. A VPN goes encrypted over the internet. ExpressRoute is a private line through a partner, with steady speed and a longer setup.

## An old .NET application moves to Azure

**The question:** "We have an old .NET Framework application on IIS. How do you bring it to Azure?" A weak answer starts with "I'd rewrite it in new .NET with microservices."

Mango Basket has one: the supplier portal. It's 11 years old, runs on .NET Framework 4.6 on two servers, and has its SQL Server in the same room.

### Step 1: ask, and write down

| Question | Why you ask | Answer for the supplier portal |
|---|---|---|
| Which .NET version? | Framework needs Windows. New .NET can use Linux | Framework 4.6, move to 4.8 first |
| What does it need from IIS and Windows? | COM, registry, installed programs, fonts | One old PDF library with COM |
| How do people sign in? | Windows sign-in needs a domain. App Service doesn't join one | Windows authentication for staff |
| Which service accounts? | They become identities | One account for database and folder |
| Where is SQL Server, which version and features? | Jobs, links to other servers, size | 2016, 300 GB, 14 jobs, one linked server |
| Shared folders and local files? | A local disk isn't safe in the cloud | `\\files\invoices` |
| Scheduled jobs? | Windows tasks don't move by themselves | Three, one of them at 02:00 |
| Calls to other systems in the building? | Need a network path | The stock system |
| Traffic, hours, allowed downtime? | Decides the size and the way of switching | 40 requests a second, 30 minutes at night |

Azure Catalyst (earlier called Azure Migrate) finds servers, web apps and databases and checks what is ready. It doesn't know the habits of people. So also talk to them.

### Step 2: choose the way

- **Rehost** (lift and shift): the same servers as virtual machines. Fast, and little changes. But you still patch Windows.
- **Replatform:** the same code with small changes on a managed service. Often the best first step.
- **Refactor or rewrite:** new .NET, new structure. The biggest gain, and the biggest risk.

"Do you always modernise during the move?" No. If something breaks, you don't know if the move or the new code did it. So move first, with the smallest change. Modernise after, one part after the other.

For the supplier portal, the choice is App Service on Windows. The COM library is the problem. There are two ways: replace the library, or use **Managed Instance on Azure App Service**. It's made for apps that need COM, the registry or installers. It exists only in some regions and larger plans, and it signs people in with Entra ID, not with a domain. A virtual machine is the last choice.

### Step 3: find a new home for each part

| Old | New | Why |
|---|---|---|
| IIS site | App Service on Windows | No server care, slots for a safe release |
| SQL Server with jobs and linked server | Azure SQL Managed Instance | It has SQL Agent jobs and a limited kind of linked servers. Azure SQL Database hasn't |
| Folder `\\files\invoices` | Azure Files now, Blob Storage later | Files keeps the path and the code. Blob is cheaper and better for new code |
| Windows sign-in | Entra ID | The same staff accounts, plus multi-factor |
| Service account with a password | Managed identity | No password to change or lose |
| Windows tasks | Functions with a timer, or a Container Apps job | A long job fits better into a job container |
| Secrets in `web.config` | Key Vault | Not in the code any more |
| Session in memory | Redis | Two servers, no lost sessions |
| Call to the stock system | VPN, or Hybrid Connections for one address | The stock system moves later |

### Step 4: move in phases, with little downtime

```mermaid
flowchart TB
  A["Prepare<br/>landing zone, network, pipeline"] --> B["Test copy in Azure<br/>with test data"]
  B --> C["Tests: function, load,<br/>sign-in, failure"]
  C --> D["Copy the database<br/>and keep it in sync"]
  D --> E["Night of the switch<br/>old app read-only, last changes, compare"]
  E --> F{"All checks good?"}
  F -->|"yes"| G["Traffic to Azure"]
  F -->|"no"| H["Traffic stays on the old side"]
  G --> I["Watch for weeks<br/>then switch off the old"]
```

**The data** decides about the downtime. A backup and restore of 300 GB takes hours. For little downtime, copy first and send the changes all the time. The **Managed Instance link** does this for SQL Server 2016 and later. From 2016 to 2019, it copies in one direction only, so it can't bring you back. On the night of the switch, only the last changes are missing.

**The order in that night:**

1. Tell the users. Lower the lifetime of the DNS entry some days before.
2. Set the old portal to read-only.
3. Wait until the last change has arrived. Compare row counts and sums of the important tables.
4. Switch the database, start the new app, and run ten prepared tests.
5. Change DNS or the route. Watch errors and speed.

**The way back** needs a time limit. Before the first write in Azure, going back is easy. After it, the old database is missing new data. So decide before: until 03:00 we go back, after that we repair forward.

**What to test before:**

- Does it work, also the old reports and the print function?
- Can it take twice the normal traffic?
- Sign-in, roles, and somebody who has no rights.
- Database away for a minute, one server away, line to the stock system cut. Does it recover alone?

### Step 5: modernise after the move

Now the portal is stable, and you can take out one part after the other. Put a router in front. New pages go to the new .NET application, all others to the old one. When nothing goes to the old one, switch it off. This is the **strangler fig** pattern. More in [the pattern chapter](#dp-strangler-acl).

<details><summary>Kavita asks back: when would you rewrite at once?</summary>

When the old one can't run anywhere safely, when nobody has the source code, or when the business process itself changes so much that the old screens are wrong. Even then I'd start with one small part that has real users. A rewrite that shows nothing for a year is the biggest risk of all.

</details>

<details><summary>Kavita asks back: why not simply virtual machines? It's faster.</summary>

It can be right, for example when the contract for the data centre ends in eight weeks. But then I say it as a first step with a date for the second one. On virtual machines we still patch Windows, watch disks and plan the spare server ourselves. The portal needs small changes only, so App Service costs a few weeks more and saves this work for years.

</details>

## Quick questions, short answers

**How do you find the bottleneck in a system with 20 services?**

<details><summary>Answer</summary>

With a trace. Each request gets an ID, and each service reports its time. Then I see one slow request as a line of bars, and the longest bar is my start. For the system view I use four numbers for each service: traffic, errors, time, and how full it is. Then I change one thing and measure again.

</details>

**How do you monitor microservices?**

<details><summary>Answer</summary>

OpenTelemetry in each service, one correlation ID through all calls and messages, and one place for logs, metrics and traces. Alerts are for users' pain: orders a minute, errors, time. Not for each CPU. And one test order every few minutes tells me that the whole way works. See [monitoring](#why-monitor).

</details>

**What is a reverse proxy, and do you need one?**

<details><summary>Answer</summary>

It's a server in front of your servers. Clients only see the proxy. It ends the encryption, spreads the traffic, caches, and hides what is behind. Front Door, Application Gateway and API Management all do this, with different extras. I need at least one, but I don't put three in a row without a reason for each.

</details>

**How do you limit requests, and where?**

<details><summary>Answer</summary>

At the edge against floods for each address, and in API Management for each customer or app. Inside the service I limit the number of parallel requests, to protect the service itself. The answer is 429 with a time to wait. The counter must be shared between servers, or ten servers allow ten times the limit.

</details>

**The API must become public for partners. What do you change?**

<details><summary>Answer</summary>

I don't open the internal API. A new, smaller contract goes in front, in API Management, with only the fields that partners need. Each partner gets an own identity, own limits and a contract with versions. I check that partner A can't read orders of partner B. Then logs, an alert for strange use, and a test place for partners.

</details>

**How do you control the cost of a design?**

<details><summary>Answer</summary>

I calculate the cost for one order, not only for a month. The big levers are: switch off test systems at night, scale down after the peak, take smaller sizes where the load is low, and buy a reservation for the part that always runs. Logs and data transfer are often a surprise. See [cost levers](#why-recovery).

</details>

**What do you do when you don't know the answer?**

<details><summary>Answer</summary>

I say it, and then I show how I'd find out. "I haven't used this service. The need is a queue with order for each customer. I'd check the size limit, the order promise and the price, and test it with our peak." That's what an architect does each week.

</details>

## Say it in an interview

**1. "Design a shop for millions of users."**

> "Can I ask two things first? How many requests a second at the peak, and what must never fail? Let's say 6,000 a second, and ordering must work. Most of that is reading, so pictures come from the edge and product data from a cache. The API keeps no state, so I run it in three zones and add servers before the sale. The order itself is a small transaction, and everything slow goes into a queue. The database is my first limit, so I protect it with the cache, a read replica and a maximum of workers. If payment is slow, we accept the order as pending. I'd test this with 1.5 times the peak."

**2. "Monolith or microservices?"**

> "For 14 developers I start with one application that has clear parts inside. It's one deployment, and a call inside can't time out. I split off a part when I have a reason: another team, another scale or another risk. Here I'd take payment out, because of its rules, and the photo work, because its load is very different. I pay for each split with network errors, more monitoring and no common transaction. So I want to see the gain first. If two services always change together, my border was wrong."

**3. "Move our old .NET Framework application to Azure."**

> "I start with questions: Windows sign-in, shared folders, jobs, COM parts, SQL features, and how much downtime we have. Then I move with the smallest change: App Service for the site, SQL Managed Instance if there are Agent jobs, Azure Files for the folder, managed identity for the service account. I don't rewrite at the same time, because then I don't know what broke. The database is copied before and kept in sync, so the switch takes minutes. We have tests and a time limit for going back. After that, I replace part after part with new .NET."

## Check your understanding

**1. The API scales from 6 to 24 servers, but the pages don't get faster. The database is at 40% CPU. What do you look at?**

<details><summary>Answer</summary>

Something shared that isn't CPU. Perhaps locks: many requests change the same row. Perhaps a partner with a limit. Perhaps a pool of connections that's full. A trace of a slow request shows where it waits. More servers only made the line in front of this place longer.

</details>

**2. A team wants a service "Customer data" that all other services call for each request. Is this a good border?**

<details><summary>Answer</summary>

It's risky. If it's down, everything is down, and each request gets longer. Ask what the others need. Picking only needs a name and an address. So the order can carry a copy from the moment of ordering, or the services keep a small copy that events update. Then they can work alone.

</details>

**3. During the move of the portal, somebody says: "We also change the invoice numbers tonight." What do you say?**

<details><summary>Answer</summary>

Not tonight. If sums differ after the switch, we can't tell which change did it, and going back gets harder. The move changes the place. The next release changes the rules. Two small nights are safer than one big one.

</details>

## Key takeaways

- **Ask, calculate, draw simply, find the first limit, improve, break it.**
- **Servers may forget.** State lives in a database, Redis, storage or a token.
- **What the user doesn't wait for goes into a queue.**
- **Start with one application,** and split when you can name the reason.
- **Slow is worse than down:** timeout, own limit, few retries, circuit breaker, plan B.
- **Move first, modernise after,** and copy the data before the night of the switch.

## What next?

- Practise with real numbers: [The money dashboard, 27 situations](#why-scenarios)
- Failures step by step: [Staying up](#why-recovery)
- All pairs in one place: [The cheat sheet](#why-cheatsheet)
- Whole designs in depth: [a flash sale](#sd-case-flash-sale) and [breaking a monolith](#services-breaking-monolith)

## Sources

Names and limits as of December 2026. They change, so check them before you decide.

- Microsoft Learn, [Microservice boundaries](https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries): bounded context, tests for a border, start with larger services
- Microsoft Learn, [Microservices architecture style](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices): benefits and problems
- Microsoft Learn, [Compare gRPC with HTTP APIs](https://learn.microsoft.com/en-us/aspnet/core/grpc/comparison): size, streams, browsers
- Microsoft Learn, [Saga pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga): choreography and orchestration
- Microsoft Learn, [Event Sourcing pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing): history and price
- Microsoft Learn, [Bulkhead pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead) and [Circuit Breaker pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker): keep a failure small
- Microsoft Learn, [Build resilient HTTP apps](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience): the .NET package
- Microsoft Learn, [ASP.NET Core in a web farm](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/web-farm): shared keys and sessions
- Microsoft Learn, [Shared access signatures](https://learn.microsoft.com/en-us/azure/storage/common/storage-sas-overview): short links for uploads
- Microsoft Learn, [Malware scanning](https://learn.microsoft.com/en-us/azure/defender-for-cloud/introduction-malware-scanning): scan at upload
- Microsoft Learn, [Read queries on replicas](https://learn.microsoft.com/en-us/azure/azure-sql/database/read-scale-out): delay up to some seconds, no fixed limit
- Microsoft Learn, [Sharding pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding): keys, joins, balance
- Microsoft Learn, [Web API design](https://learn.microsoft.com/en-us/azure/architecture/best-practices/api-design): versions
- Microsoft Learn, [What is a landing zone?](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/): platform and workload part
- Microsoft Learn, [Hybrid Connections](https://learn.microsoft.com/en-us/azure/app-service/app-service-hybrid-connections) and [ExpressRoute](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-introduction): ways to your own data centre
- Microsoft Learn, [About Azure Catalyst](https://learn.microsoft.com/en-us/azure/migrate/migrate-services-overview): new name, what it finds
- Microsoft Learn, [Managed Instance on App Service](https://learn.microsoft.com/en-us/azure/app-service/overview-managed-instance): COM, registry, regions, sign-in only with Entra ID
- Microsoft Learn, [T-SQL differences of SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/transact-sql-tsql-differences-sql-server): SQL Agent, linked servers
- Microsoft Learn, [Managed Instance link](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/managed-instance-link-feature-overview): copy with little downtime, versions
- Microsoft Learn, [Strangler Fig pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig): replace part after part
