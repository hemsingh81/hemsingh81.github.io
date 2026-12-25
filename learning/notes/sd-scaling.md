---
title: Chapter 3 · Scaling out and statelessness
track: System Design
date: 2026-12-01
summary: Why adding servers is not enough by itself, where hidden state is kept, why sticky sessions cause problems, and how to autoscale PulseStream from 10K to 100K users on Azure.
---

The dashboard is green, and the phone doesn't stop buzzing. Both tell the truth. After this page, you can explain how that happens. You'll also find the things that a server secretly remembers, add servers before the crowd comes, and take one away without anybody noticing.

## Learning objectives

After reading this page, you'll be able to:

- Compare scaling up with scaling out.
- Find hidden state and move it to shared stores.
- Configure autoscale for surprises and for known events.
- Shut down a server without users noticing.

## In short

Adding servers helps only if **any server can handle any request**. That is what **stateless** means.

Some things must not stay inside one server's memory. They must live in a **shared** place:

- logged-in sessions;
- uploaded files;
- background jobs;
- rate-limit counters (how many requests each user has made);
- WebSocket connections.

Once they are shared, scaling out (adding servers) is mostly about choosing a few numbers. Remember: **scale out fast, scale in slowly, and never let one server be special.**

> **Related tracks:** [Kubernetes and AKS: Ch 9 · Autoscaling pods, nodes and events](#k8s-autoscaling); [Azure Services Field Guide: Ch 1 · Choosing and configuring Azure compute](#azs-compute).

## Words you need

| Word | Simple meaning |
|---|---|
| Instance | One running copy of your app on one server |
| Scale up / scale out | Use a bigger machine / use more machines |
| Stateless | The server keeps nothing that users would miss if it stopped |
| State | Data kept between requests, such as a session or a cart |
| Session | The server's memory of a logged-in user |
| Load balancer | It shares incoming requests between servers |
| Sticky session (affinity) | A user is always sent to the same server |
| Autoscale | Servers are added or removed automatically |
| Cooldown | A waiting time after one scaling action |
| Redis | A fast shared store that keeps data in memory |
| Blob Storage | Azure storage for files |
| Backplane | A shared channel that passes messages between servers |
| Readiness check | A test that asks "can you take requests now?" |
| Liveness check | A test that asks "are you still running properly?" |
| Immutable | Never changed after it is built; only replaced |

## The scaling crisis

**Month 11. 41,000 users.** PulseStream runs on **four app servers** behind the Application Gateway (a load balancer) that you set up in [Chapter 2](#sd-load-balancing). Autoscale is switched on, with a maximum of 12. Everyone feels quietly proud.

Then comes **Priya**. She sells sneakers and has many followers on other apps. Until now, she only went live here. Tonight she posts her first short video. In it, she opens the box of a limited-edition pair.

**19:02.** Priya posts.

**19:09.** Requests per second go up from 300 to 900. Her followers share the link everywhere.

**19:14.** 2,400 requests per second. CPU use on all four servers is above 85%. Autoscale starts working, as designed.

**19:18.** Six new instances (copies of the app) join the pool. The dashboard turns green. Amit (backend engineer #1) puts both hands in the air.

**19:20.** Many messages arrive in the support inbox. Amit's phone buzzes again and again without stopping. Rajesh forwards a screenshot from Priya herself: her own cart is empty.

> "I keep getting logged out!"
> "My cart was empty after I refreshed."
> "Upload failed: file not found???"

**Raju**, a PulseStream user in Pune, adds the sneakers to his cart three times. Each time he refreshes, he's back on the login page.

**19:22.** Amit finds the first cause. "Sessions are stored **in server memory**. The load balancer sends Raju's next request to a new instance. That instance does not know him."

This is what happened to Raju, request by request:

```mermaid
sequenceDiagram
  participant K as Raju
  participant LB as Load balancer
  participant I2 as Instance 2
  participant I7 as New instance 7
  K->>LB: Log in and add sneakers to the cart
  LB->>I2: Request
  I2->>I2: Keep the session and cart in its own memory
  I2-->>K: Logged in, cart saved
  Note over LB,I7: Autoscale adds six new instances
  K->>LB: Refresh
  LB->>I7: Request, any instance will do
  I7-->>K: Unknown session, back to the login page
```

**19:24.** Amit turns on **cookie-based affinity** (sticky sessions) on the gateway. The logouts stop. Everyone is relieved.

**19:31.** Meera, the CTO, is looking at the instance dashboard. "Why are the four old servers at **96% CPU** while the six new ones are at **8%**?"

Every existing user is now **stuck** to the server that holds their session. Only brand-new users go to the new instances. PulseStream is paying for six servers that do nothing.

**19:38.** Instance 3 runs out of memory and restarts. All sessions on it are lost. Twelve thousand people are logged out at once. They all log in again at the same moment. Instances 1, 2 and 4 become even busier.

**19:44.** Two more bugs appear:
- **Uploads** were saved on the **local disk** of the instance that received them. The thumbnail job (which makes small preview images) runs on another instance and cannot find the file.
- The **daily digest email** (a summary email) is a timer inside the app. With 10 instances, it runs **10 times**. Some users get ten copies of "Here's what you missed today."

**19:51.** Amit notices one more. The spam limit is "5 comments per minute", but each server counts it **in its own memory**. With 10 servers, a bot can post **50** comments a minute.

**20:40.** Traffic goes down. Autoscale removes instances, and each one takes its users' sessions with it. There is another round of logouts.

The next morning, the team reviews what happened. Meera writes one sentence on the whiteboard:

> **"We scaled the servers. We forgot to scale the design."**

Rajesh, the CEO, has one question: "Priya says she will do a live Drop (a timed sale) next month, with three times the audience. Will we survive?"

This chapter answers that question.

## The core mechanism in plain English

There are two ways to grow, and we start with them. Then we look for the things that a server secretly remembers.

> [!IMPORTANT]
> Scale out fast and scale in slowly. Never let one server be special.

### Vertical vs horizontal scaling: a bigger truck or more trucks

You run a delivery business. You have more parcels than your truck can carry. You have two choices:

- **Vertical scaling (scale up):** buy a **bigger truck**. Same driver, same route, more space. This is simple. But trucks can only be so big. The biggest ones cost far more than their extra space is worth. And while you change trucks, nothing is delivered.
- **Horizontal scaling (scale out):** buy **more trucks**. Each one is normal and cheap. If one breaks down, the others keep going. But now you need a dispatcher (the load balancer). Every driver must be able to deliver any parcel. So **no parcel can be locked inside one particular truck.**

"Ten trucks, so ten times as many parcels?" Rajesh asks.

"Only if they don't all load at the same door," Amit says.

Your servers do have one door: every server talks to the same database. So ten trucks can still wait in line there.

| | Vertical (scale up) | Horizontal (scale out) |
|---|---|---|
| **How** | Bigger machine: more CPU, memory, faster disk | More machines of the same size |
| **Limit** | The biggest machine available | In practice your budget, plus shared bottlenecks (the slowest shared parts) such as the database |
| **Cost curve** | Rises faster at the top end. The largest sizes cost more for each unit of power. | About linear: twice the machines, about twice the cost |
| **Downtime to change** | Usually a restart or a move to new hardware | None: add or remove machines while running |
| **Failure** | One machine = one single point of failure (if it stops, everything stops) | One machine dies, the others keep working |
| **Code changes needed** | Usually none | The app must be stateless |
| **Best for** | Databases, young apps, quick help | Web and API layers (tiers), workers, anything that must keep running after a failure |

> **Aha!** Most real systems do **both**. You scale the **web tier out** (cheap, stateless, survives failures). You scale the **database up** for as long as you can, because scaling a database out is much harder. That is [Chapter 4](#sd-replication-sharding).

**A worked example: PulseStream at month 11 (illustrative).** Meera has two options for tonight.

| | Scale up: four servers, one size bigger | Scale out: ten servers of today's size |
|---|---|---|
| Capacity gain | About 2x, if CPU is the limit | About 2.5x |
| Work tonight | Resize each server: four short restarts | None, if the app were stateless |
| What breaks | Nothing new | Sessions, uploads, timers and counters: the whole crisis |
| Next time | One more size up, then the ceiling | Add more servers |

Scaling up is an honest quick fix. Scaling out is the real fix. It works only after the design changes that this chapter explains.

> **Boundary check:** adding web servers does not help if the slow part is behind them. Say the database is at 100% CPU. Ten more web servers only open more connections to it.

**Edge cases and exceptions:**

- **Some licences are priced per CPU core.** Then one big machine can be cheaper than many small ones, or the other way round. Check both prices before you choose.
- **Work limited by memory** (a large in-memory index, or a model) may not split at all. Scale up, or redesign the data so it can be divided into parts.

#### Amdahl's law: why 10 servers don't give you 10 times the speed

Some part of every request cannot be spread across machines, such as a shared database row, a lock or a single queue. **Amdahl's law** says this part limits how much more servers can help:

```text
speed-up = 1 / ((1 - p) + p / n)

p = the share of the work that can run in parallel
n = the number of servers
```

If **95%** of the work runs in parallel:

| Servers (n) | Speed-up |
|---|---|
| 2 | 1.9× |
| 10 | 6.9× |
| 100 | 16.8× |
| infinite | **20×** (the hard ceiling) |

The 5% that runs one at a time (the serial part) limits you to 20× forever. In real systems, the serial part is usually **a shared database, a shared lock, or a single hot key** (one item that everyone uses). Adding web servers does not change it. For example, if every like must change the same row, all likes stand in one line, with 10 servers or with 100.

> **Boundary check:** Amdahl assumes the job stays the same size. Gustafson's law is more positive. When the **workload grows** with the servers (more users, not one user served faster), the parallel part grows too. So the limit goes up. Web traffic usually follows Gustafson, until it meets a shared row.

> **Mini-challenge:** Nisha measures that 10% of each request's time is spent waiting for one shared counter row. What is the most speed-up that any number of web servers can give? What do ten servers give?

<details><summary>Answer</summary>

The limit is 1 / 0.1 = 10x.

With ten servers: 1 / (0.1 + 0.9 / 10) = 1 / 0.19, about 5.3x.

Half the value of your new servers is lost because of one row. Fix the row before you buy more servers: split the counter into several (sharding), or group the updates.

</details>

> **Watch out!** The **Universal Scalability Law** says more. After some point, adding servers makes things **slower**. The servers spend more time working with each other (waiting for locks, keeping caches the same). If throughput (requests handled per second) goes *down* when you add instances, look for a shared lock or a step where servers talk a lot.

### What "stateless" really means

**In plain English:** a stateless server holds nothing in memory that you would miss. Turn it off in the middle of anything, and the next server continues as if nothing happened.

**Any instance can serve any request. Any instance can die at any moment without losing anything important.**

The state (saved data) does not disappear. It moves to a **shared and durable** place (one that keeps data safely). This can be a cache, a database, blob storage, or a signed token that the client carries.

Think of a hotel front desk. Any receptionist can help any guest, because the **booking book** is shared. If the bookings were only in one receptionist's head, every guest would have to wait for that person.

If that person went home sick, every booking would be lost. Stateless servers are the receptionists. The shared store is the booking book.

But a book on the desk costs nothing to read. A shared store is one network step away. If it stops, **every** receptionist is stuck at once. You have swapped many small single points of failure for one shared one. So that one must be highly available (almost always running).

> **Boundary check:** stateless does not mean "no warm-up". An instance's local cache is allowed, because it is safe to lose. For example, a copy of Raju's profile picture may be in it. His cart may not. But many brand-new instances with empty caches will all ask the database at once. Plan for this "cold start" after every big deploy.

### Where state hides

State can be hard to notice. These are the places where PulseStream found it, and where you will find it too:

| Hiding place | What it looks like | What breaks when you scale out |
|---|---|---|
| **Login sessions** | `HttpContext.Session` stored in memory | Users get logged out when they hit a different instance |
| **In-memory caches** | `IMemoryCache` holding user profiles or carts | Each instance has its own copy; updates on one aren't seen on others |
| **Local files** | Uploads written to `C:\uploads` or `/tmp` | The next request, or the background job, runs on an instance that doesn't have the file |
| **Scheduled jobs** | A `Timer` or `BackgroundService` firing every night | Runs once **per instance**: ten instances, ten digest emails |
| **WebSocket connections** | Live comment streams | A message received on server 1 must reach viewers connected to servers 2–10 |
| **Rate-limit counters** | "5 comments per minute" counted in memory | The real limit is 5 × the number of instances |
| **Encryption keys** | ASP.NET Core Data Protection keys (used to encrypt cookies) created separately by each instance | One instance cannot read cookies and antiforgery tokens (protection against fake form posts) made by another |
| **In-process queues** | `Channel<T>` holding "send email later" work | Lost when the instance is removed or restarts |
| **Startup-time config** | Feature flags (on/off switches) read once at start-up | Instances disagree about which features are on |
| **Locks** | `lock (_gate)` around "only one at a time" logic | Only protects one instance; the others run the same code at the same time |

> **Try this yourself:** pick any service you work on. Search its code for `IMemoryCache`, `Session`, `Path.GetTempPath`, `File.WriteAll`, `Timer`, `static Dictionary` and `lock (`. For each result, ask: *what happens when there are ten copies of this app?*

**Edge cases and exceptions:** three more places where state hides, although they do not look like state.

- **In-memory output caching** (saving finished pages). Ten instances have ten caches. A post edited on instance 2 still shows the old text from instance 9. Use a shared output cache store, or a short expiry time.
- **An in-memory idempotency store** (a record of "have I seen this payment key?"). Idempotency means a repeat has no extra effect. If the answer is kept in local memory, a retry that reaches another instance can charge twice. Keep the keys in Redis or the database.
- **Uploads in pieces saved to temporary files.** Piece 1 goes to instance A and piece 2 to instance B. Upload the pieces straight to Blob Storage, which joins them.

> **Mini-challenge:** find the bug before the next Drop.

```csharp
public sealed class CommentLimiter
{
    private static readonly ConcurrentDictionary<string, int> _counts = new();
    public bool Allow(string userId) =>
        _counts.AddOrUpdate(userId, 1, (_, n) => n + 1) <= 5;   // reset by a timer each minute
}
```

<details><summary>Answer</summary>

There are three bugs with one cause.

1. The dictionary belongs to one instance. With 10 instances, a bot gets 50 comments a minute.
2. The reset timer runs on every instance at a different moment.
3. The counts disappear when an instance is removed (scale-in).

Move the counter to Redis with an atomic script (one that runs as a single step) ([Chapter 8](#sd-resilience/h-distributed-rate-limiting-with-redis)).

</details>

### Moving state out: the four standard moves

**1. Sessions → a shared session store, or a signed token.**

- **Shared store:** the session lives in Redis (or a database). The cookie holds only a random session ID. Any instance can look it up.
- **Signed token:** the user's identity and a few claims (facts about the user) go into a **signed** cookie or JWT. The server only checks the signature and stores nothing. This is very good for identity. It is bad for large data or data that changes fast, such as a cart.

**2. Files → blob storage.** Uploads go **straight to Azure Blob Storage**. Ideally the client uploads with a SAS URL (a temporary upload link). Then the file never passes through the web server ([Chapter 10](#sd-data-pipelines) covers this). Every instance and job reads the same blob (stored file).

**3. Counters, caches and locks → Redis.** Rate-limit counters become `INCR` (add one) on a shared key. Shared cache entries live in Redis. "Only one instance at a time" becomes a lease (a lock that expires) ([Chapter 9](#sd-coordination)).

**4. Scheduled jobs → one runner.** Use either a separate job service (an Azure Functions timer, or a Container Apps job), or **leader election** (instances choose one leader). Then exactly one instance runs the job.

A stateless request works like this, step by step:

1. The load balancer picks **any** healthy instance.
2. The instance reads the session ID from the cookie and loads the session from **Redis** (or checks the signed token).
3. It does the work, reading and writing the **database** and **blob storage**.
4. It writes any session changes back to **Redis**.
5. It sends the reply. Nothing it learned stays in its own memory, except **caches that are safe to lose**.

**A worked example: Raju's cart, after the fix.**

| Request | Lands on | What happens |
|---|---|---|
| Log in, add sneakers | Instance 2 | A signed login cookie is created. The cart is saved in Redis under his session ID. |
| Refresh | Instance 7 (brand new) | It checks the cookie and loads the cart from Redis. The sneakers are still there. |
| Instance 2 is scaled in (removed) | - | Nothing is lost. Raju does not depend on it. |
| Checkout | Instance 4 | Reads the cart from Redis, writes the order to the database |

```mermaid
flowchart TB
  U["Raju's phone<br/>cookie: session ID only"] --> LB["Load balancer<br/>picks any instance"]
  LB --> A["Instance A"]
  LB --> B["Instance B"]
  LB --> C["Instance C"]
  subgraph SHARED["Shared state, outside the instances"]
    R["Redis<br/>sessions, counters, locks"]
    DB["Database<br/>orders, posts, users"]
    BL["Blob storage<br/>uploads, thumbnails"]
  end
  A --> R
  B --> R
  C --> R
  A --> DB
  B --> DB
  C --> DB
  A --> BL
  B --> BL
  C --> BL
```

> **Aha!** "Stateless" does not mean "no state". It means **the state is not locked inside the instance.** The instance can be thrown away. You can stop it, copy it or replace it, and nobody notices.

> **Boundary check:** every change adds a network step (usually about a millisecond inside one region) and a dependency. Now a Redis failure logs out everyone at once, instead of some people some of the time. Run the shared store zone-redundant (copies in several data centre zones). Also decide what the app does without it.

**Edge cases and exceptions:**

- **Two tabs, one session.** ASP.NET Core session state does not lock. Two requests at the same time both load the cart and both save it. The last save wins. So socks that Raju adds in one tab can disappear. Save carts as records on the server and update each item separately, not as one session object.
- **Eviction logs people out.** Eviction means Redis deletes data when memory is low. If its policy can delete any key, sessions disappear. Give it spare memory. Keep caches and sessions in separate instances or databases.
- **Signed tokens cannot be taken back.** A stolen JWT works until it expires. Keep its lifetime short. Use it with a refresh token (used to get a new one) that you **can** cancel.

### Sticky sessions: how they work, and why they hurt

**Sticky sessions** (also called **session affinity**) make the load balancer send a user back to the **same instance** every time. There are two common ways:

**The everyday analogy:** a bank where you must always see the same teller, because your file is in their drawer. This works until that teller is sick. It also fails when the bank opens six new counters that only new customers ever use.


- **Cookie affinity (L7, works at the HTTP level):** on the first reply, the load balancer adds a cookie. App Service calls it `ARRAffinity`, and Application Gateway has *cookie-based affinity*. Later requests with that cookie go to the same instance.
- **IP affinity (L4, works at the connection level):** a hash (a number calculated from the client's IP address) picks the instance. It is simple. But everyone behind one office or mobile network address (NAT) goes to the same server.

"It stopped the logouts," Amit says the next morning.

"It did, and quickly," you say. "And who came to the six new servers?"

"Only people who had never been here before," Amit says. "So, almost nobody."

This is what the quick fix costs:

```mermaid
flowchart TB
  LB["Load balancer<br/>with sticky sessions"]
  LB -->|"all existing users"| OLD1["Old instance 1<br/>CPU 96%"]
  LB -->|"all existing users"| OLD2["Old instance 2<br/>CPU 95%"]
  LB -.->|"only brand-new users"| NEW1["New instance 5<br/>CPU 8%"]
  LB -.->|"only brand-new users"| NEW2["New instance 6<br/>CPU 7%"]
  OLD2 --> X["Instance dies<br/>every session on it is lost"]
```

1. **Uneven load.** Users do not arrive evenly, and their sessions do not last the same time. One instance can end up with all the heavy users.
2. **Autoscale stops working well.** New instances get only **new** users. Existing traffic stays on the busy instances. The new servers do nothing, but you still pay for them.
3. **A failure loses data.** When a sticky instance dies, everything it held is lost. Its users all try again at the same time on other instances.

   This happened at 19:38. One restart caused twelve thousand logouts. Then everyone logged in at once on the instances that were already the busiest.
4. **Deployments become slow.** To drain an instance (empty it before stopping), you must wait for all its sessions to expire, or log those users out.
5. **Hidden bugs.** Some code works only because a user always reaches the same instance. It will break when affinity is turned off.

**When sticky sessions are acceptable:**

- **WebSockets and other long connections.** The connection is sticky anyway: it stays on one server until it closes. That is fine, if the server can die and the client reconnects elsewhere **without losing anything**.
- **To improve speed, not to make things correct.** If an instance keeps a warm cache for each user, affinity can raise the hit rate. The app must still give correct results without it.
- **For a short time, during a change.** Turn it on to stop the immediate problem (as Amit did). Then remove the hidden state and turn it off again.

**Edge cases and exceptions:**

- **IP affinity breaks when the user moves.** Raju walks out of the café. His phone changes from Wi-Fi to mobile data, his IP changes, and he reaches a new instance. Affinity by IP lasts only until the IP changes.
- **The chosen instance disappears.** If the instance named in the affinity cookie is gone, the gateway picks a new one and remembers that. Affinity never protected the session. It only delayed the loss.

> **Mini-challenge:** sessions expire after 30 minutes without use. At 19:24 Amit turns affinity on, with 4 old and 6 new instances. If traffic stays the same, about when do the new instances get their fair share?

<details><summary>Answer</summary>

Not until most old sessions have ended. That is at least 30 minutes, and longer for active users whose sessions keep being renewed. Heavy users, who create most of the load, stay stuck the longest. With affinity, a scale-out that should take 90 seconds takes an hour.

</details>

> **Watch out!** App Service turns **ARR affinity on by default**. For a stateless app, turn it off (`clientAffinityEnabled: false`). If you do not, new instances get much less traffic than you expect.

### Scaling WebSockets: the connection is state

Live comments during Priya's streams use WebSockets. A WebSocket is a **long-lived connection to one particular server**. That creates two problems.

"Why can't the next server simply take over?" Rajesh asks.

"An HTTP request is like a letter," Ritu says. "It gets an answer, and any clerk can take the next one. A WebSocket is a phone call. It stays with the person who picked up."

**Problem 1: fan-out across servers** (sending one message to people on many servers). Raju is connected to server 1. Viewers of Priya's stream are connected to servers 1 to 10. When Raju posts a comment, server 1 receives it. Servers 2 to 10 do not know about it.

**The fix is a backplane** (a shared message channel). Every server publishes incoming messages to the channel (Redis pub/sub, or a managed service). Every server also listens and passes the messages to its own connected clients.

**Problem 2: connections are expensive.** Each open connection uses memory and a socket (a network connection slot). Keeping 300,000 quiet viewers on your web servers is wasteful. Every deploy or scale-in also drops thousands of connections at once.

**The better fix is to move the connections** to a managed service: **Azure SignalR Service** (for ASP.NET Core SignalR) or **Azure Web PubSub** (raw WebSockets, any client). The service holds the client connections. Your servers stay stateless and only send messages to groups.

```mermaid
flowchart TB
  subgraph CLIENTS["300,000 viewers"]
    V1["Viewers"]
    V2["Raju"]
  end
  V1 <--> SIG["Azure SignalR Service<br/>holds every connection"]
  V2 <--> SIG
  SIG <--> S1["App instance 1"]
  SIG <--> S2["App instance 2"]
  SIG <--> S3["App instance 3"]
  S1 --> R["Redis or database<br/>comment history"]
  S2 --> R
  S3 --> R
```

**One more trap: the reconnect storm.** When a server or region fails for a moment, every client reconnects **at the same moment**. Always reconnect with **exponential backoff plus random jitter**. This means waiting 1s, 2s, 4s… and adding a random extra each time. Then 300,000 clients spread out over a minute, not the same second.

**A worked example (illustrative):** 300,000 viewers spread over 10 instances is 30,000 connections each. A deploy restarts instance 3.

- Without jitter, 30,000 clients reconnect within a second. Each of the other nine instances gets 3,300 extra handshakes at once, on top of its normal traffic.
- With jitter over 60 seconds, there are 500 reconnects a second across all servers. That is very small.

> **Boundary check:** a Redis pub/sub backplane sends a message once and does not check that it arrived. If an instance is disconnected for a moment, its viewers never get that message. This is fine for live comments, because history comes from the database after reconnecting. It is not fine for anything a user must receive, such as a payment confirmation.

**Edge cases and exceptions:**

- **SignalR on several servers needs sticky sessions.** The first "negotiate" call and the connection must reach the same server. You can avoid this if every client uses only WebSockets and skips negotiation, or if you use Azure SignalR Service.
- **The real cost is fan-out, not connections.** One comment on a stream with 300,000 viewers is 300,000 messages. On huge streams, limit or group the comments before you choose sizes.

### Autoscaling: a thermostat for servers

Autoscaling is a **control loop**, like a thermostat (a device that keeps a room at one temperature): measure, compare with a target, adjust, wait, repeat.

But a room warms up slowly, so a thermostat has time. Traffic can triple in five minutes, and a new instance needs 30 to 90 seconds before it is useful. Autoscale is like a thermostat in a room where someone keeps opening the oven door.

1. **Measure** a metric (a number you watch) at regular times, for example every minute.
2. **Compare** it with a threshold (a limit), using the average over a time window. For example, average CPU over the last 5 minutes.
3. **Act:** if it is above the scale-out limit, add instances. If it is below the scale-in limit, remove some.
4. **Cool down:** wait before acting again. New instances need time to start, and the metric needs time to settle.
5. Repeat.

**A worked example: why 19:14 became 19:18.**

- The rule was "add instances when the 5-minute average CPU is above 70%" (illustrative).
- CPU passed 85% at 19:14. The 5-minute average passed 70% only a couple of minutes later.
- Then instances took about 90 seconds to start and pass the readiness check.

Four minutes from "serious problem" to "help arrives" is normal for reactive autoscale. So it is a safety net, not a plan.

```mermaid
flowchart TB
  M["Measure<br/>CPU, requests, queue length"] --> C{"Above the scale-out<br/>threshold?"}
  C -->|"yes"| O["Add instances<br/>a big step"]
  C -->|"no"| I{"Below the scale-in<br/>threshold for long enough?"}
  I -->|"yes"| N["Remove instances<br/>a small step"]
  I -->|"no"| W["Do nothing"]
  O --> CD["Cool down"]
  N --> CD
  W --> M
  CD --> M
```

#### Three kinds of autoscaling

| Kind | How it decides | Good for | Weak spot |
|---|---|---|---|
| **Reactive** | The metric passes a limit now | Traffic you cannot predict | Always a few minutes late |
| **Scheduled** | A calendar: "at 18:45 on Drop day, minimum 20" | Known events: Drops, launches, the daily evening peak | No help with surprises |
| **Predictive** | Learns daily and weekly patterns and scales before them | Regular cycles | Cannot predict a post that suddenly becomes very popular |

PulseStream needs **all three**:

- scheduled, for Drops;
- predictive (or a simple schedule), for the daily peak at 20:00;
- reactive, as the safety net for surprises like Priya's first video.

> **Boundary check:** autoscale adds only compute (processing power). It cannot scale the database, a partner's rate limit or a single hot key. It also never goes above the maximum you set. If the slow part is not the tier you scale, more instances make things worse.

**Edge cases and exceptions:**

- **Averages hide busy servers.** With sticky sessions, four instances at 96% and six at 8% give an average of 43%. Autoscale thinks all is calm while users suffer. Watch the maximum for each instance, not only the average.
- **Metrics arrive late.** Platform metrics can be a minute or more behind (check the current docs for your platform). Add this to the time window when you estimate how fast autoscale reacts.

#### Which metric?

| Metric | Use it when | Watch out |
|---|---|---|
| **CPU** | Web APIs limited by CPU | Misses slowness caused by waiting for input/output (I/O). CPU can be low while requests wait for the database. |
| **Memory** | Rarely as a scaling trigger | Memory often stays high after the load goes away, so you never scale in |
| **Requests per second per instance** | Web tiers where you know what one instance can handle | First measure it with a load test (a test with a lot of fake traffic) |
| **Concurrent requests / in-flight** (being handled now) | Container Apps HTTP rule, KEDA (a Kubernetes autoscaling tool) | A good early sign that servers are getting full |
| **Queue length or age** | Background workers | Also watch the processing rate, or you will add too many |
| **Latency (p95)** (95% of requests are faster than this) | When users notice it first | A slow database raises latency. More web servers then make the database even slower. |
| **Custom business metric** | e.g. "viewers in live streams" | You have to publish it yourself |

> **Watch out!** Never autoscale the web tier using **latency** alone. Say the database is the slow part:
>
> 1. Higher latency adds more web servers.
> 2. They open more database connections.
> 3. That makes latency worse.
>
> This is a death spiral (a loop that keeps getting worse). Scale on how full the web tier **itself** is (CPU, concurrency). Set a maximum so you cannot overload the database.

#### Flapping, cooldowns and the golden rule

**Flapping** is when autoscale keeps adding and removing instances all evening. It adds instances, the metric falls, it removes them, the metric rises, and it adds them again. Each round costs warm-up time and money, and drops connections.

How to stop it:

- **Different limits for out and in.** Scale out above 60% CPU and scale in below 30%. The gap between them is a safety space.
- **Longer time windows for scale-in.** Scale out on a 5-minute average. Scale in only after 15 minutes of low load.
- **Cooldowns** (waiting time) after every action.

Azure Monitor autoscale also protects against flapping. It estimates the metric **after** a scale-in. If that would cause a scale-out, it skips the scale-in (check the current docs for the exact behaviour).

> **Mini-challenge:** scale out when CPU is above 50%, and scale in when it is below 45%. Five instances average 44%. What happens next?

<details><summary>Answer</summary>

Scale-in removes one instance. The same load on four instances is 44 x 5 / 4 = 55%. That is above 50%, so scale-out adds one again. This repeats all night.

A simple rule: after removing one of n instances, CPU becomes old x n / (n - 1). That number must stay well below the scale-out limit.

</details>

And the golden rule:

> **Scale out fast and in big steps. Scale in slowly and in small steps.**

Having too many servers for a short time costs a few rupees. Having too few during a Drop costs customers and reputation, and makes Rajesh lose patience.

**Two more settings that matter:**

- **Warm-up time.** A .NET instance may need 30–90 seconds to start, JIT-compile (turn the code into machine code), fill caches and pass health checks. Autoscale must allow for this. The load balancer must not send traffic until the **readiness** check passes.
- **Scale-in protection.** Do not remove a busy instance, such as one that is closing WebSocket connections or running a long job. Most platforms let you protect chosen instances or give them extra time.

### JIT warm-up before an instance takes traffic

A new instance is cold in two ways. First the machine or container must start. Then the runtime must warm up: in Java and .NET, a JIT (just-in-time) compiler turns code into faster machine code while it runs. Caches and connection pools are also empty. A standby pool removes the first delay only.

The trouble comes when the health check says "the process is up" and the balancer sends full traffic at once. The new instance answers slowly, just when you added it to help with a burst. For illustration, if 10 new instances join 20, a third of requests reach cold code for several minutes.

So make readiness mean "fast", not only "running":

- Run typical requests through the instance before it reports ready, using safe test data.
- Load the reference data and open the connections it needs.
- Let the balancer raise its share slowly (slow start).
- Reduce compile work where your runtime allows it, for example by compiling ahead of time.

Don't let the warm-up send real payments or emails. Keep it short and put a limit on it, so a broken step can't keep an instance out for ever. Because warm-up adds delay, scale out earlier, or before a known event.

To check it, split p99 latency by instance age, such as under 1 minute, 1 to 5 and over 5. After the fix, the young group should look close to the old one.

### CPU targets and CPU per request as warning signals

**Choose the CPU target per service.** A busy server makes requests wait, and the wait grows sharply near full load (see [Numbers](#sd-numbers)). So a high target that suits one service breaks another. A service with one busy thread, long memory clean-ups or lock waits needs a low target. A service whose many workers share one queue can run much busier, so a low target wastes money. The target also has to leave room for growth while new instances start. Note what the percentage means: the Kubernetes HPA compares use with the CPU a pod **requests**, not with the node's capacity. Set requests from measurements. Then raise the target in steps under a load test and stop before p99 bends.

**Watch CPU per request.** Autoscaling can hide worse code. If a release doubles the work per request, the autoscaler simply adds instances, latency stays flat and nobody is told. So track CPU seconds per 1,000 requests, split by release version, and alert when it rises. Compare it during the rollout of the new version and stop the rollout if it is clearly higher. Also watch instances per 1,000 requests a second. If instances grow much faster than CPU per request explains, look for a loop, such as each new instance having a weaker local cache.

### Graceful shutdown: leaving without slamming the door

Scale-in, deployments and node maintenance all **stop instances on purpose**. With a graceful (careful) shutdown, users notice nothing:

"Why does the server say that it's not ready, when it's still working?" Amit asks.

"Think of a shop at closing time," Ritu says. "You turn the sign to 'Closed', and you still serve the people inside. Then you lock the door."

"And if I lock it first?"

"Then somebody stands at the till with an open wallet, and the light goes out."

1. The platform sends a stop signal (SIGTERM, or App Service's shutdown).
2. The instance **marks itself not ready**: its readiness check starts returning 503 (service unavailable).
3. The load balancer notices and **stops sending new requests**. This takes a few seconds, depending on how often it checks.
4. The instance **finishes the requests it already has**.
5. Background work either **finishes** or is **handed back**. For example, it releases a queue message so another instance takes it.
6. It closes open WebSocket connections **with a message to reconnect**, so clients connect elsewhere with jitter.
7. The instance stops **before** the platform's grace period (allowed time) ends. If it does not, it is killed in the middle of requests.

```mermaid
sequenceDiagram
  participant P as Platform
  participant I as Instance
  participant LB as Load balancer
  participant Q as Queue
  P->>I: Stop signal
  I->>I: Readiness returns 503
  LB->>I: Health probe fails
  LB->>LB: Stop routing new requests here
  I->>I: Finish in-flight requests
  I->>Q: Abandon unfinished messages
  I->>P: Exit cleanly within the grace period
```

**A worked example (illustrative timings):**

- The platform gives 30 seconds.
- The readiness check runs every 5 seconds and needs 2 failures. So the gateway stops sending requests after about 10 seconds.
- The app waits 12 seconds before it stops accepting requests.
- It finishes current requests in the next 10 seconds.
- It exits at about second 22, with eight seconds to spare.

> **Boundary check:** graceful shutdown helps only when the platform warns you first. Crashes, out-of-memory kills and machine failures give no warning. For example, instance 3 got no stop signal at 19:38. It was just gone. So the design must also survive a sudden stop. Graceful shutdown makes planned stops invisible. Durable queues and idempotency make unplanned stops safe.

**Edge cases and exceptions:**

- **Liveness must not fail while draining.** If `/health/live` returns 503 during shutdown, the platform may restart the instance too early. Only the readiness check should change.
- **Long uploads and streams can last longer than any grace period.** Send big uploads straight to Blob Storage. Close streams with a reconnect message early in the shutdown.

> **Mini-challenge:** the shutdown code later in this chapter waits 8 seconds after marking itself not ready. Say the gateway checks every 5 seconds and marks an instance unhealthy after 3 failures. What goes wrong?

<details><summary>Answer</summary>

The gateway needs up to about 15 seconds to stop sending requests. But the app starts shutting down after 8. For about 7 seconds, new requests reach an instance that is closing, and some users see errors.

The wait must be longer than check interval x number of failures, plus some extra. It must also fit inside the grace period.

</details>

### Immutable servers: cattle, not pets

The last idea in this chapter is: **never fix a running server by hand.** Do not log in (SSH) and change files. Do not "just edit the settings on instance 4".

- Build an **image** (a packaged copy of the app and its setup: a container image or VM image) once.
- Deploy **identical copies**.
- To change anything, **build a new image and replace** the instances.
- Settings and secrets come from **outside** the image (App Configuration, Key Vault, environment variables).

This is the whole idea as a pipeline:

```mermaid
flowchart TB
  CHG["A change: code, patch or package"] --> IMG["Build a new image, once"]
  IMG --> ROLL["Replace the instances<br/>with identical copies"]
  ROLL --> I1["Instance 1"]
  ROLL --> I2["Instance 2"]
  ROLL --> I3["Instance N"]
  CFG["App Configuration and Key Vault<br/>config and secrets from outside the image"] -.->|"read at start"| I1
  CFG -.-> I2
  CFG -.-> I3
  SSH["SSH in and patch instance 4"] -.->|"never"| DRIFT["Drift: servers that differ<br/>and autoscale copies the wrong one"]
```

If instance 4 is different from instance 3, autoscale may one day copy the wrong one. Then you spend a night finding out why "it works on some servers". Treat servers like **cattle** (numbered, all the same, easy to replace), not like **pets** (named, special, nursed back to health).

**A worked example (illustrative):** during a problem late at night, someone raises a timeout by hand in the settings file on instance 4. It fixes the problem. A week later, autoscale removes instance 4. Every new instance comes from the image with the old timeout. The problem returns, although no code change was committed.

With immutable servers, the fix would be a new image or an App Configuration value. Then every instance would be the same.

> **Boundary check:** "immutable" applies to stateless compute. Databases, caches and message brokers hold data. So use managed services for them, or look after each one carefully. Settings at run time can still change. Keep them versioned and recorded, or feature flags become the new hidden difference.

**Edge cases and exceptions:**

- **Image tags that can change.** If instances pull `feed-api:latest`, two instances started an hour apart may run different code. Use a fixed version (like `feed-api:1.42.0` below) or an image digest (its unique fingerprint).
- **The emergency fix.** At 2 a.m., it is very tempting to change just one machine. Make the pipeline so fast that building a new image is the quickest fix.

### Ten times more users: find the next limit

Autoscaling adds copies of your app. It doesn't widen the things those copies share. A database, a payment provider or an AI model service has its own limit. More app servers only reach that limit sooner.

Think of adding checkout counters in a shop with one card machine. The queue moves to the machine.

So before growth, walk along one request and write down each limit. This table shows an example with numbers for illustration.

| Layer | Limit today | Need at ten times |
|---|---|---|
| App servers | Autoscale to 40 | 30 |
| Database writes | 3,000 a second | 8,000 a second |
| AI model calls | A fixed quota each minute | Four times the quota |

The first one that breaks is your next job. Model services such as Azure OpenAI set limits per minute. Your quota is per subscription, region, model and deployment type, so ask early. When a service answers "too many requests" (429), wait as it tells you, add a random delay, and stop after a few tries. Put work that can wait in a queue. Decide what users see when you're full, such as a shorter answer or "we'll send it later".

Don't build for ten times the size on day one. Do get right the choices that are costly to change later:

- servers that keep no state
- a data key that can be split later
- slow steps that can run through a queue
- a clear boundary around each outside service

Then most growth needs settings and capacity, not a new design.

Test it with realistic traffic, including long inputs and busy keys, and see what breaks first. The mistake is to say "it scales automatically" without naming what doesn't.

## Trade-offs and alternatives

Everything in these tables works on a quiet Tuesday. Ask what it does on the evening when your traffic triples.

### Vertical vs horizontal scaling

| | Vertical | Horizontal |
|---|---|---|
| **Why** | Fast help with no code changes | Survives failures and can grow almost without limit |
| **When to use** | Databases; early stage; a quick fix while you remove state | Stateless web/API tiers, workers, anything customers see that must survive failure |
| **When NOT to use** | When you already use the largest size, or you cannot accept a restart | When the app still has hidden state, or the slow part is a shared database |
| **Advantages** | Simple; no problems of distributed systems (many machines working together) | No single point of failure; grows with demand; uses cheaper standard sizes |
| **Disadvantages** | A fixed upper limit; single point of failure; downtime to resize | Needs a load balancer and stateless design; more parts to manage |
| **Hidden costs** | High prices at the top sizes; licences priced per core | Shared stores (Redis, Blob) to run; more database connections; harder debugging |

### Where to keep session state

| Option | Why / when | When NOT | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|
| **In memory** | A single instance, or a trial version | Anything with 2+ instances | Fastest, nothing to set up | Lost on restart; forces sticky sessions | When you scale out, you must rewrite it |
| **Redis (distributed cache)** | Most web apps; carts, data for multi-step forms, short-lived data | Data that must never be lost (use the database) | Fast (under a millisecond in the same region); any instance can read it | One more service to run; data is lost if Redis does not save it durably | A network step on every request; choosing size, failover and Entra sign-in setup |
| **Database (SQL/Cosmos DB)** | Sessions that must survive anything; processes under legal rules | Very busy data that changes constantly | Kept safely, can be searched | Slower; adds load to your busiest system | Jobs to clean up expired sessions; many extra writes |
| **Signed token (JWT or encrypted cookie)** | Identity and a few claims | Large or fast-changing data; anything you must cancel at once | No storage on the server; scales very well | Cookies have size limits; hard to cancel before expiry | Managing and changing keys; every request carries the data |

**How to choose:**

- Identity goes in a **signed token**.
- Short-lived working data (carts, drafts) goes in **Redis**.
- Anything that means money or a promise goes in the **database**.

> **Mini-challenge:** where should each of these be kept? (a) Raju's user id and display name. (b) A half-written post draft. (c) "Priya's Drop: Raju has reserved one pair until 21:05". (d) Which tab of the settings page Raju opened last.

<details><summary>Answer</summary>

- (a) A signed token.
- (b) Redis (or the database, if drafts must survive anything).
- (c) The database, because a reservation is a promise about stock.
- (d) The client itself (local storage). The server does not need it at all.

</details>

The same rule as a decision chart:

```mermaid
flowchart TB
  Q{"What kind of state is it?"}
  Q -->|"who the user is, a few claims"| TOK["Signed token<br/>cookie or JWT"]
  Q -->|"short-lived working state<br/>carts, drafts"| RED["Redis<br/>shared session store"]
  Q -->|"money or a promise"| DB["Database"]
  Q -->|"a prototype on one instance"| MEM["In memory<br/>rewrite it the day you scale out"]
```

### Sticky sessions

| | Sticky sessions |
|---|---|
| **Why** | Make an app that keeps state in memory work behind a load balancer |
| **When to use** | WebSockets (sticky anyway); a short-term fix during a change; a speed-up through more cache hits, where correct results do not depend on it |
| **When NOT to use** | As the permanent design for user sessions; with aggressive (fast and frequent) autoscaling |
| **Advantages** | No code change; more local cache hits |
| **Disadvantages** | Uneven load; autoscale does not rebalance; data lost on failure; slow deployments |
| **Hidden costs** | Extra servers to cover the busy ones; long drain times; bugs that appear only when affinity breaks |

### Scaling WebSockets

| Option | Why / when | When NOT | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|
| **Your servers + Redis backplane** | A moderate number of connections; full control | Hundreds of thousands of connections | Cheap to start; no new service | Your servers hold every connection; deploys drop them all | Limits on Redis pub/sub throughput; you must handle reconnect storms |
| **Azure SignalR Service** | Large ASP.NET Core SignalR apps | Clients that do not use SignalR | Takes over the connections; your app stays stateless | Tied to the SignalR protocol | Priced by units and messages: first estimate your fan-out volume |
| **Azure Web PubSub** | Raw WebSockets, any client or language | You need features that only SignalR has | Standard WebSockets; groups; works well with serverless | You build more of the client protocol yourself | Same points about unit and message pricing |
| **Server-Sent Events (SSE) or polling** (asking again and again) | One-way updates; simple clients | Two-way chat with many messages | Plain HTTP; works through most proxies | One direction only (SSE); polling wastes requests | At large scale, most polling replies are empty ([Chapter 1](#sd-networking)) |

### Autoscaling modes

Ask whether you could have known it. For example, Priya's Drop is in the calendar, so it gets a schedule. Her first video was in nobody's calendar. Only the reactive rules could help there.

| | Reactive | Scheduled | Predictive |
|---|---|---|---|
| **When to use** | Always, as the safety net | Known events (Drops, launches, sales) | Strong daily or weekly patterns |
| **When NOT** | As the only protection for a known 10× event | For surprises | For one-time sudden popularity |
| **Advantage** | Handles the unexpected | Capacity is ready **before** the crowd | Smooth, acts early |
| **Disadvantage** | Always minutes late | Money is wasted if the event is smaller | Needs past data; can be wrong |
| **Hidden cost** | The minutes of overload while it catches up | Someone must keep the calendar up to date | Trusting a model that you cannot fully check |

**How to choose:** use them together.

- Set a sensible **minimum** for normal peaks.
- Add **scheduled** profiles for every known event.
- Keep **reactive** rules underneath (scale out fast, in slowly).
- Set the **maximum** at what the database can handle.

## The Azure blueprint and code

> [!CAUTION]
> Set a maximum number of instances that your database can survive. Too many servers can overload it.

### PulseStream's stateless web tier

```mermaid
flowchart TB
  U["Users"] --> FD["Azure Front Door<br/>global entry and caching"]
  FD --> AG["Application Gateway<br/>affinity off, health probes"]
  subgraph WEB["Web tier, any instance serves anyone"]
    W1["Instance 1"]
    W2["Instance 2"]
    W3["Instance N<br/>added by autoscale"]
  end
  AG --> W1
  AG --> W2
  AG --> W3
  W1 --> RD["Azure Managed Redis<br/>sessions, counters, locks"]
  W2 --> RD
  W3 --> RD
  W1 --> SQL["Azure SQL Database"]
  W1 --> BLOB["Blob Storage<br/>uploads and Data Protection keys"]
  W1 --> SIG["Azure SignalR Service<br/>live comment connections"]
  JOB["Container Apps job<br/>daily digest, runs once"] --> SQL
```

What changed after the problem:

- **Sessions** moved to Azure Managed Redis; identity moved into a signed auth cookie.
- **Affinity** turned off everywhere.
- **Uploads** go directly to Blob Storage with a short-lived SAS link ([Chapter 10](#sd-data-pipelines)).
- **Data Protection keys** are stored in Blob Storage and encrypted with a Key Vault key. So every instance shares one set of keys (key ring).
- **The digest email** moved to a Container Apps job that runs once.
- **Rate-limit counters** moved to Redis ([Chapter 8](#sd-resilience) covers the algorithms).
- **Live comments** go through Azure SignalR Service.

### Choosing the compute platform for scale-out

"Which of the four is the best?" Rajesh asks.

"The one that gives us the least work and still does the job," Amit says. "For example, the admin site is a simple web app. It doesn't need Kubernetes."

So look at the row "Ops effort" early:

| | App Service | VM Scale Sets (Flexible) | Container Apps | AKS |
|---|---|---|---|---|
| **Unit you scale** | Instances of a plan | Virtual machines | Replicas of a container | Pods, plus nodes underneath |
| **Autoscale triggers** | Metrics (CPU, memory, HTTP queue), schedules; automatic scaling option on Premium plans (check availability) | Azure Monitor metrics, schedules | KEDA rules: HTTP concurrency, queues, custom, cron (time schedule) | HPA (CPU/memory/custom), KEDA, cluster autoscaler for nodes |
| **Scale to zero** (no running copies) | No | No (can go to 0 VMs, but slow to return) | Yes | Yes for pods with KEDA; nodes need a minimum |
| **Warm-up control** | Health check path, Always On, deployment slots | Application health extension; you manage boot | Min replicas, readiness probes | Readiness probes, minReplicas |
| **Affinity setting** | ARR affinity (on by default; turn off) | Load balancer setting | Session affinity option (off by default) | Ingress or service setting |
| **Ops effort** (work to run it) | Lowest | Highest (you manage the operating system) | Low | High |
| **PulseStream use** | Partner portal, admin site | Old media tools that need full VMs | Most APIs and workers | Only if the platform team needs full Kubernetes |

PulseStream's choices from that last row, as a decision chart:

```mermaid
flowchart TB
  Q1{"Needs a whole virtual machine?<br/>legacy media tools"}
  Q1 -->|"yes"| VMSS["VM Scale Sets<br/>Flexible orchestration"]
  Q1 -->|"no"| Q2{"Platform team needs<br/>full Kubernetes?"}
  Q2 -->|"yes"| AKS["AKS"]
  Q2 -->|"no"| Q3{"A simple web app<br/>like the partner portal or admin site?"}
  Q3 -->|"yes"| APS["App Service"]
  Q3 -->|"no, APIs and workers"| ACA["Container Apps<br/>scale on HTTP concurrency or queue length"]
```

For a more detailed comparison of these platforms, see [Services, Chapter 8](#services-compute).

> **Why Container Apps for the APIs, and not AKS?** PulseStream needs scaling by requests or queue length, and a job for the digest email. Container Apps has both. With AKS, somebody must upgrade the cluster: a new version comes about every four months, and only three are supported. **I'd change when** a tool needs the Kubernetes API, or when a platform team has time for a cluster. [Duel in detail](#why-kubernetes/h-aks-or-container-apps)

### App Service: affinity off, health check on, autoscale that scales out fast

This shows the shape only. Check names and API versions against the current Bicep reference.

```bicep
resource site 'Microsoft.Web/sites@2023-12-01' = {
  name: 'app-pulse-web'
  location: location
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false          // no ARRAffinity cookie: any instance serves anyone
    siteConfig: {
      alwaysOn: true                      // keep instances warm
      healthCheckPath: '/health/ready'    // unhealthy instances are taken out of rotation
      minTlsVersion: '1.2'
    }
  }
}

resource autoscale 'Microsoft.Insights/autoscalesettings@2022-10-01' = {
  name: 'autoscale-pulse-web'
  location: location
  properties: {
    enabled: true
    targetResourceUri: plan.id
    profiles: [
      {
        name: 'everyday'
        capacity: { minimum: '4', maximum: '30', default: '4' }
        rules: [
          {
            // Scale OUT fast: +3 instances when 5-minute average CPU > 60%
            metricTrigger: {
              metricName: 'CpuPercentage'
              metricResourceUri: plan.id
              timeGrain: 'PT1M'
              statistic: 'Average'
              timeWindow: 'PT5M'
              timeAggregation: 'Average'
              operator: 'GreaterThan'
              threshold: 60
            }
            scaleAction: { direction: 'Increase', type: 'ChangeCount', value: '3', cooldown: 'PT3M' }
          }
          {
            // Scale IN slowly: -1 instance only after 15 minutes below 30%
            metricTrigger: {
              metricName: 'CpuPercentage'
              metricResourceUri: plan.id
              timeGrain: 'PT1M'
              statistic: 'Average'
              timeWindow: 'PT15M'
              timeAggregation: 'Average'
              operator: 'LessThan'
              threshold: 30
            }
            scaleAction: { direction: 'Decrease', type: 'ChangeCount', value: '1', cooldown: 'PT10M' }
          }
        ]
      }
      {
        // Scheduled profile: Priya's live Drop. Capacity is ready before the crowd arrives.
        name: 'priya-drop'
        capacity: { minimum: '40', maximum: '60', default: '40' }
        fixedDate: {
          timeZone: 'India Standard Time'
          start: dropStart        // e.g. 30 minutes before the Drop
          end: dropEnd
        }
        rules: []                 // in practice, repeat the CPU rules here too
      }
    ]
  }
}
```

> **Watch out!** When a scheduled or fixed-date profile is active, **only that profile's rules apply**. If you leave its `rules` empty, nothing scales by reaction during the event. Copy the scale-out rule into every profile.

**Per-app scaling:** several small apps can share one plan. App Service can then give each app a different number of instances (`perSiteScaling` on the plan, `numberOfWorkers` on the site). Use it so a quiet admin app does not run on all 40 instances during a Drop.

### Virtual Machine Scale Sets (Flexible orchestration)

This is for the media tools that need full VMs. It shows the shape only, so check the current CLI flags.

```bash
# Zone-redundant, Flexible orchestration scale set
az vmss create \
  --resource-group rg-pulse \
  --name vmss-pulse-media \
  --orchestration-mode Flexible \
  --image Ubuntu2404 \
  --instance-count 3 \
  --zones 1 2 3 \
  --vm-sku Standard_D4s_v5

# Replace instances that fail health checks
# (needs the Application Health extension or a load balancer health probe)
az vmss update -g rg-pulse -n vmss-pulse-media \
  --enable-automatic-repairs true --automatic-repairs-grace-period 30

# Autoscale: out fast, in slowly
az monitor autoscale create -g rg-pulse --resource vmss-pulse-media \
  --resource-type Microsoft.Compute/virtualMachineScaleSets \
  --name autoscale-media --min-count 3 --max-count 20 --count 3

az monitor autoscale rule create -g rg-pulse --autoscale-name autoscale-media \
  --condition "Percentage CPU > 65 avg 5m" --scale out 3 --cooldown 5

az monitor autoscale rule create -g rg-pulse --autoscale-name autoscale-media \
  --condition "Percentage CPU < 25 avg 15m" --scale in 1 --cooldown 15
```

> **Aha!** The **immutable server** idea matters most on VMs. Build a VM image (or use cloud-init, a first-start setup script, kept under version control). To release a new image, replace the instances. Never change one instance by hand.

### Container Apps: KEDA scale rules and a warm minimum

```bicep
resource api 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-pulse-feed-api'
  location: location
  properties: {
    environmentId: env.id
    configuration: {
      ingress: {
        external: false
        targetPort: 8080
        // stickySessions: { affinity: 'none' }   // the default; keep it that way
      }
    }
    template: {
      containers: [
        {
          name: 'api'
          image: 'acrpulse.azurecr.io/feed-api:1.42.0'
          probes: [
            { type: 'Readiness', httpGet: { path: '/health/ready', port: 8080 }, periodSeconds: 5 }
            { type: 'Liveness',  httpGet: { path: '/health/live',  port: 8080 }, periodSeconds: 10 }
          ]
        }
      ]
      scale: {
        minReplicas: 3         // never 0 for a user-facing API: no cold starts at 08:00
        maxReplicas: 60        // capped by what the database can take
        rules: [
          {
            name: 'http-concurrency'
            http: { metadata: { concurrentRequests: '80' } }   // add a replica per ~80 in-flight requests
          }
        ]
      }
    }
  }
}
```

For queue workers, use a **custom KEDA rule** instead. For example, scale the notification worker by the length of the Service Bus queue:

```bicep
rules: [
  {
    name: 'notify-queue'
    custom: {
      type: 'azure-servicebus'
      metadata: { queueName: 'notifications', messageCount: '200', namespace: 'sb-pulse' }
      identity: workerIdentity.id    // managed identity for the scaler (check current support)
    }
  }
]
```

### AKS: the HPA "behavior" block is where the golden rule lives

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: feed-api
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: feed-api
  minReplicas: 4
  maxReplicas: 80
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 0      # react immediately
      policies:
        - type: Percent
          value: 100                     # may double every 30 seconds
          periodSeconds: 30
    scaleDown:
      stabilizationWindowSeconds: 300    # wait 5 minutes of low load first
      policies:
        - type: Pods
          value: 2                       # then remove at most 2 pods a minute
          periodSeconds: 60
```

The **cluster autoscaler** adds nodes (machines) when pods (running app units) have no room. New **nodes** take minutes to arrive. For big known events, add nodes before the event. Or keep spare space with low-priority placeholder pods that real pods can push out.

### C#: sessions in Redis

Packages: `Microsoft.Extensions.Caching.StackExchangeRedis`. This shows the shape only, so check names against the version you install.

```csharp
var builder = WebApplication.CreateBuilder(args);

// The session store is shared: any instance can load any user's session.
builder.Services.AddStackExchangeRedisCache(options =>
{
    // In production, connect to Azure Managed Redis with Microsoft Entra ID
    // (managed identity) instead of an access key.
    options.Configuration = builder.Configuration["Redis:Configuration"];
    options.InstanceName = "pulse:session:";
});

builder.Services.AddSession(options =>
{
    options.IdleTimeout = TimeSpan.FromMinutes(30);
    options.Cookie.Name = "pulse.sid";          // holds only a random ID
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.IsEssential = true;
});

var app = builder.Build();
app.UseSession();

app.MapPost("/cart/items", async (HttpContext ctx, AddItem item) =>
{
    // Session data is loaded from Redis, changed, and written back after the request.
    await ctx.Session.LoadAsync();               // load explicitly: avoids a synchronous Redis call
    var cart = ctx.Session.GetString("cart") is { } json
        ? JsonSerializer.Deserialize<Cart>(json)!
        : new Cart();
    cart.Add(item);
    ctx.Session.SetString("cart", JsonSerializer.Serialize(cart));
    return Results.Ok(cart);
});

app.Run();

record AddItem(string Sku, int Quantity);
```

> **Watch out!** Keep sessions **small** (a few kilobytes). Every request reads and writes the whole session. A 200 KB session × 3,000 requests per second is 600 MB/s of Redis traffic.

### C#: one Data Protection key ring for every instance

Without this, instance 7 cannot decrypt a cookie that instance 1 encrypted. Users then see antiforgery or "invalid cookie" errors right after a scale-out.

Packages: `Azure.Extensions.AspNetCore.DataProtection.Blobs`, `Azure.Extensions.AspNetCore.DataProtection.Keys`, `Azure.Identity`.

```csharp
var credential = new DefaultAzureCredential(); // managed identity in Azure

builder.Services.AddDataProtection()
    .SetApplicationName("pulsestream-web")       // same name on every instance
    .PersistKeysToAzureBlobStorage(
        new Uri(builder.Configuration["DataProtection:BlobUri"]!),  // e.g. .../keys/keys.xml
        credential)
    .ProtectKeysWithAzureKeyVault(
        new Uri(builder.Configuration["DataProtection:KeyUri"]!),   // a Key Vault key that wraps the ring
        credential);
```

### C#: graceful shutdown with a readiness switch

```csharp
public sealed class ReadinessState
{
    private volatile bool _ready = true;
    public bool IsReady => _ready;
    public void MarkNotReady() => _ready = false;
}

builder.Services.AddSingleton<ReadinessState>();

// Give in-flight work up to 25 seconds; keep this below the platform's grace period.
builder.Services.Configure<HostOptions>(o => o.ShutdownTimeout = TimeSpan.FromSeconds(25));

var app = builder.Build();
var readiness = app.Services.GetRequiredService<ReadinessState>();
var lifetime = app.Services.GetRequiredService<IHostApplicationLifetime>();

lifetime.ApplicationStopping.Register(() =>
{
    // Step 2: tell the load balancer to stop sending traffic.
    readiness.MarkNotReady();
    // Step 3: give the load balancer a few probe intervals to notice.
    // (A short blocking wait here is a common, simple pattern; keep it well under the grace period.)
    Thread.Sleep(TimeSpan.FromSeconds(8));
});

app.MapGet("/health/ready", (ReadinessState r) =>
    r.IsReady ? Results.Ok("ready") : Results.StatusCode(503));
app.MapGet("/health/live", () => Results.Ok("alive"));   // never fails just because we're draining
```

This background worker finishes the work it holds in memory, instead of dropping it:

```csharp
public sealed class ThumbnailWorker(Channel<ThumbnailJob> jobs, ILogger<ThumbnailWorker> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // No stoppingToken here: it is cancelled at shutdown, which would abandon queued jobs.
        // The loop ends on its own once StopAsync completes the writer and the channel is empty.
        await foreach (var job in jobs.Reader.ReadAllAsync())
        {
            await ProcessAsync(job, CancellationToken.None);   // finish the job we already started
        }
    }

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        jobs.Writer.TryComplete();          // accept no new in-process work
        log.LogInformation("Draining thumbnail jobs before shutdown");
        await base.StopAsync(cancellationToken);
        // Anything left that can't finish in time should have been a durable queue message
        // (Service Bus), so another instance can pick it up. In-memory queues are state.
    }

    private Task ProcessAsync(ThumbnailJob job, CancellationToken ct) => Task.CompletedTask;
}
```

> **Aha!** The real fix for "lost background work" is not a smarter shutdown. It is **not keeping important work in memory at all**. Put it in a durable queue ([Messaging, Chapter 1](#messaging-why)). Then shutdown is easy: the unfinished message just goes back to the queue.

### C#: live comments through Azure SignalR Service

Package: `Microsoft.Azure.SignalR`.

```csharp
builder.Services.AddSignalR()
    .AddAzureSignalR(options =>
    {
        // Connect with managed identity in production (check the current options API).
        options.ConnectionString = builder.Configuration["Azure:SignalR:ConnectionString"];
    });

app.MapHub<LiveHub>("/hubs/live");

public sealed class LiveHub : Hub
{
    public Task JoinStream(string streamId) =>
        Groups.AddToGroupAsync(Context.ConnectionId, $"stream:{streamId}");

    public async Task PostComment(string streamId, string text)
    {
        // Persist first (database or Redis), then fan out to everyone watching,
        // whichever app instance they happen to be connected through.
        await Clients.Group($"stream:{streamId}").SendAsync("comment", new { streamId, text });
    }
}
```

### Production guardrails

"Fifteen points," Meera says. "Which one is the cheapest?"

"The first," you say. "It's one word in a settings file: `false`. But do point 2 before it. If the sessions are still in memory, everybody is logged out again."

- [ ] **No affinity** on App Service, Application Gateway or Container Apps for stateless apps (`clientAffinityEnabled: false`).
- [ ] **Sessions** are in Redis or a signed token, never `InMemory`, and stay under a few KB.
- [ ] **Data Protection keys** are shared (Blob plus Key Vault), with the same application name everywhere.
- [ ] **Uploads** go to Blob Storage. Nothing important is written to local disk.
- [ ] **Scheduled jobs** run in exactly one place (a job service, or a leader with a lease).
- [ ] **Counters, locks and rate limits** are in Redis, not in instance memory.
- [ ] **Readiness and liveness** have separate addresses. Readiness changes to 503 on shutdown.
- [ ] The **shutdown timeout** is shorter than the platform's grace period.
- [ ] **Autoscale:** out fast and in big steps; in slowly and in small steps; a different limit for each.
- [ ] **Minimum instances** cover the normal daily peak. Every known event has a **scheduled profile**.
- [ ] **Maximum instances** stay within what the database and other services behind (downstream) can handle.
- [ ] **Load test** every release, to know the real requests per second for one instance ([Services, Chapter 11](#services-scale)).
- [ ] **Clients reconnect with backoff and jitter** (longer and slightly random waits).
- [ ] **Images are immutable.** Settings and secrets come from outside the image.
- [ ] **Run on at least 3 instances across availability zones** (separate data centre areas). Then one failure never takes a third of capacity at peak without warning.

## Back-of-the-envelope

**Rajesh's question:** "Next month is Priya's live Drop, with three times last month's audience. How many instances do we need?"

**Step 1: peak load.**

```text
Last viral spike peak    ~ 2,400 requests/s
Expected (3x)            ~ 7,200 requests/s
Safety margin (+30%)     ~ 9,400 requests/s
```

**Step 2: capacity per instance.** The load test says one instance handles **250 requests/s** while staying at a 60% CPU target. Never plan for 100%. Near full load, requests wait in line and latency grows very fast.

```text
Instances needed = 9,400 / 250 ~ 38
+ 1 spare per availability zone
  (N+1 across 3 zones) -> ~41
```

**Step 3: can reactive autoscale get there in time?**

```text
Evaluation window         5 min average
Instance start + warm-up  ~90 s
Cooldown between steps    3 min, adding 3 instances
From 4 to 41 instances    ~ 12 steps x 3 min
                          ~ 36 minutes
The crowd arrives in      ~5 minutes
```

**Conclusion:** reactive autoscale alone **cannot** save a known event. A **scheduled profile** starts 40 instances 30 minutes early. Reactive rules stay underneath for surprises.

The race between crowd and servers, in order:

```mermaid
timeline
  title Drop night, scheduled profile versus reactive rules alone
  30 minutes before : Scheduled profile starts 40 instances : They warm up and pass readiness
  The Drop opens : The crowd arrives within about 5 minutes : Reactive alone starts from 4 instances
  First 5 minutes : Reactive rules are still averaging CPU
  The next half hour : Reactive alone adds 3 instances every 3 minutes : About 12 steps and 36 minutes to reach 41
```

**Step 4: in-flight requests (Little's Law).** This finds how many requests are being handled at the same time.

```text
Concurrent requests = arrival rate x time in system
                    = 9,400 req/s x 0.12 s
                    ~ 1,130 requests in flight
Per instance (41)   ~ 28 in flight
```

Kestrel (the ASP.NET Core web server) can easily handle that. But each of these requests may hold a **database connection**. 41 instances × a pool of 100 = up to 4,100 connections. Many database tiers (size levels) do not allow that many.

Limit the pool size for each instance, or the database becomes the next problem. ([Chapter 4](#sd-replication-sharding) continues from exactly this point.)

> **Mini-challenge:** the next load test shows that one instance handles only 150 requests per second at 60% CPU, not 250. What changes in the plan?

<details><summary>Answer</summary>

9,400 / 150 is about 63 instances. With 3 spares, that is about 66.

- That is above the Drop profile's maximum of 60, so raise it.
- Check the database again: 66 instances x a pool of 100 is 6,600 possible connections.
- Ask why the instance became slower. Fixing that gives you capacity back, which is the cheapest capacity.

</details>

**Step 5: Redis for sessions.**

```text
Concurrent sessions ~ 400,000 viewers x 1 session each
Session size        ~ 2 KB
Memory              ~ 800 MB, plus overhead
                    -> plan ~2 GB
Operations          ~ 9,400 req/s x 2 (read + write)
                    ~ 19,000 ops/s
```

A mid-sized Redis tier can easily handle that. Choose the size by memory **and** operations per second, and check the current tier limits.

## Production war stories

In these stories, everything worked well until the number of servers changed.

**The ten digest emails.** *(Illustrative, but very common.)* After scale-out, a nightly `BackgroundService` timer ran on every instance. Users got one email from each instance. Many emails bounced or were reported as spam. This harmed the reputation of the sending domain for weeks.

**Fix:** move scheduled work to a single runner (a Container Apps job or an Azure Functions timer). Or take a **lease**, so only one instance runs it ([Chapter 9](#sd-coordination)).

**Lesson:** a timer inside a web app is hidden state.

**"The antiforgery token could not be decrypted."** The week after the crisis, PulseStream's login form failed for about 1 in 5 users, always just after a scale-out. Each new instance had created its **own** Data Protection key ring. So one instance could not check a form that another had created.

**Fix:** save the keys to Blob Storage, protect them with Key Vault, and set the same application name on every instance.

**Lesson:** encryption keys are state too.

**The autoscale that flapped all night.** A team set scale-out at CPU above 50% and scale-in below 45%, both using 1-minute windows. Each new instance pushed CPU below 45%. That removed the instance again, which pushed CPU back above 50%.

All night, instances kept starting and stopping. There were warm-up costs, dropped WebSocket connections, and a bill for instances that never served a full minute.

**Fix:** a wide gap between the limits (60% / 30%), a 15-minute window for scale-in, and longer cooldowns.

**Lesson:** the gap between the two limits keeps autoscale stable.

## Interview corner

Answer aloud first. Then add one sentence about what your answer costs.

**Q: What does "stateless service" mean, and is any real service truly stateless?**
A: No useful system is free of state. "Stateless" means the **instance** keeps nothing a user would miss if it disappeared. State lives in shared stores (Redis, databases, blob storage) or in signed tokens that the client carries. Any instance can serve any request.

**Q: Why are sticky sessions considered harmful?**
A: They create uneven load. Autoscale cannot move existing users. Data is lost when the sticky instance dies. Deployments are slow. They are acceptable for WebSockets (sticky anyway) or to improve speed. Correct results must never depend on them.

**Q: How do you autoscale for a known 10× event?**
A: Do not depend on reactive autoscale, because it is minutes late. Add servers with a scheduled profile before the event, and keep reactive rules underneath. Set the maximum at what the database can handle. Do a load test before the event.

**Q: Your web tier autoscales on p95 latency. What can go wrong?**
A: If the database is the slow part, rising latency adds web instances. They add database connections, which raise latency more: a death spiral. Scale on how full the tier itself is (CPU, concurrency). Protect the database with connection limits.

For more scaling questions with follow-up questions, see [Tier 1](#sd-interview-tier1) and [Tier 2](#sd-interview-tier2).

## Check your understanding

1. What does "stateless" mean for a web instance?

<details><summary>Answer</summary>

The instance keeps nothing a user would miss if it disappeared. State lives in shared stores or in signed tokens, so any instance can serve any request.

</details>

2. Ten instances each run a nightly digest timer. What happens, and what's the fix?

<details><summary>Answer</summary>

Users get ten emails. Move the job to a single runner (a Container Apps job or a Functions timer). Or take a lease, so only one instance runs it.

</details>

3. Autoscale added six instances, but they sit at 8% CPU while the old four are at 96%. What's the likely cause?

<details><summary>Answer</summary>

Sticky sessions. Existing users stay stuck to the old instances. Only new users reach the new ones.

</details>

4. Your scheduled Drop profile has `rules: []`. What happens if the Drop is twice as big as planned?

<details><summary>Answer</summary>

Nothing scales. Only the active profile's rules apply. So copy the scale-out rule into every profile.

</details>

5. Which would you choose for 300,000 live viewers: your own servers with a Redis backplane, or Azure SignalR Service?

<details><summary>Answer</summary>

Azure SignalR Service (or Web PubSub). It holds the connections. So deploys and scale-in do not drop them, and your app tier stays stateless.

</details>

6. Why should readiness and liveness be separate endpoints?

<details><summary>Answer</summary>

Readiness changes to 503 during shutdown, so traffic stops. Liveness stays healthy, so the platform does not restart the instance in the middle.

</details>

## Key takeaways

- **Scale out the stateless tiers. Scale up the database for as long as you sensibly can.**
- Amdahl's law: the **serial part** (usually a shared database or lock) limits your speed-up, however many servers you add.
- **Stateless** means state lives in **shared stores**. It does not mean there is no state.
- Search for hidden state: sessions, caches, local files, timers, WebSockets, counters, encryption keys, in-memory queues and locks.
- **Sticky sessions** are a short-term fix, not a design.
- **Move WebSocket connections** to Azure SignalR Service or Web PubSub, and always reconnect with jitter.
- **Autoscale:** out fast and big, in slow and small. Use separate limits, cooldowns and scheduled profiles for known events. Set a maximum that protects the database.
- **Graceful shutdown:** readiness to 503, drain, hand work back, and exit before the grace period ends.
- **Immutable servers:** replace them, never change them by hand.

## Next steps

- [Chapter 4 · Replication, partitioning and sharding](#sd-replication-sharding)
- [Chapter 2 · Load balancers, proxies and gateways](#sd-load-balancing)

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly): chapter 1 on scalability and describing load.
- Alex Xu, *System Design Interview*, volume 1: chapter 1, "Scale from zero to millions of users".
- Gene Amdahl, "Validity of the single processor approach to achieving large scale computing capabilities" (1967); Neil Gunther, the Universal Scalability Law.
- Google, *Site Reliability Engineering*: chapters on load balancing and handling overload.
- Microsoft Learn: "Autoscale in Azure Monitor"; "Best practices for autoscale"; "Get started with autoscale in Azure".
- Microsoft Learn: "Configure an App Service app" (ARR affinity, health check); "High-density hosting with per-app scaling".
- Microsoft Learn: "Virtual Machine Scale Sets orchestration modes"; "Automatic instance repairs".
- Microsoft Learn: "Set scaling rules in Azure Container Apps"; KEDA documentation (keda.sh).
- Kubernetes documentation: "Horizontal Pod Autoscaling" (scaling behaviour and stabilisation windows).
- Microsoft Learn:
  "Distributed caching in ASP.NET Core"; "Session and state management in ASP.NET Core";
  "Configure ASP.NET Core Data Protection"; "ASP.NET Core SignalR hosting and scaling" and "Azure SignalR Service".
- Azure Architecture Center: "Web application with high availability"; "Stateless design" guidance in the Well-Architected Framework (Performance Efficiency and Reliability pillars).
- Microsoft Learn, "Manage Azure OpenAI quota".
