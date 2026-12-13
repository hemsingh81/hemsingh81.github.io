---
title: Chapter 3 · Scaling out and statelessness
track: System Design
date: 2026-12-01
summary: Why adding servers isn't enough on its own, where hidden state lives, why sticky sessions hurt, and how to autoscale PulseStream from 10K to 100K users on Azure.
---

## In short

Adding servers only helps if **any server can handle any request**. That's what **stateless** means. Logged-in sessions, uploaded files, background jobs, rate-limit counters and WebSocket connections all have to live somewhere **shared**, not inside one server's memory. Once they do, scaling out is a matter of tuning a few numbers: **scale out fast, scale in slowly, and never let one instance be special.**

> **Related tracks:** [Kubernetes and AKS: Ch 9 · Autoscaling pods, nodes and events](#k8s-autoscaling); [Azure Services Field Guide: Ch 1 · Choosing and configuring Azure compute](#azs-compute).

## The scaling crisis

**Month 11. 41,000 users.** PulseStream runs on **four app servers** behind the Application Gateway you set up in [Chapter 2](#sd-load-balancing). Autoscale is switched on, with a maximum of 12. Everyone feels quietly proud.

Then **Anushka Rathore** joins. She's a sneaker creator with a big following on other apps, and tonight she posts her first PulseStream video: an unboxing of a limited-edition pair.

**19:02.** Anushka posts.

**19:09.** Requests per second climb from 300 to 900. Her followers share the link everywhere.

**19:14.** 2,400 requests per second. CPU on all four servers passes 85%. Autoscale wakes up, as designed.

**19:18.** Six new instances join the pool. The dashboard turns green. Sid (Siddharth Nair, backend engineer #1) puts both hands in the air.

**19:20.** The support inbox explodes. Sid's phone buzzes, then buzzes again, then doesn't stop. Ishaan forwards a screenshot from Anushka herself: her own cart, empty.

> "I keep getting logged out!"
> "My cart was empty after I refreshed."
> "Upload failed: file not found???"

**Kunal**, a PulseStream user in Pune, adds the sneakers to his cart three times. Each time he refreshes, he's back on the login page.

**19:22.** Sid finds the first culprit. "Sessions are stored **in server memory**. The load balancer sends Kunal's next request to a new instance, and that instance has never heard of him."

What happened to Kunal, request by request:

```mermaid
sequenceDiagram
  participant K as Kunal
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

**19:24.** Sid flips on **cookie-based affinity** (sticky sessions) on the gateway. Logouts stop. Everyone breathes out.

**19:31.** Ira Deshpande, the CTO, is staring at the instance dashboard. "Why are the four old servers at **96% CPU** while the six new ones sit at **8%**?"

Because every existing user is now **glued** to the server that holds their session. Only brand-new users land on the new instances. Autoscale paid for six servers that are doing nothing.

**19:38.** Instance 3 runs out of memory and restarts. Every session on it disappears. Twelve thousand people are logged out at once, all log back in at the same moment, and instances 1, 2 and 4 get even hotter.

**19:44.** Two more bugs surface:
- **Uploads** were saved to the **local disk** of whichever instance received them. The thumbnail job runs on a different instance and can't find the file.
- The **daily digest email** is a timer inside the app. With 10 instances, it runs **10 times**. Some users get ten copies of "Here's what you missed today."

**19:51.** Sid notices one more: the "5 comments per minute" spam limit is counted **in each server's memory**. With 10 servers, a bot gets **50** comments a minute.

**20:40.** Traffic calms down. Autoscale removes instances, and each one takes its users' sessions with it. Another wave of logouts.

At the post-mortem the next morning, Ira writes one sentence on the whiteboard:

> **"We scaled the servers. We forgot to scale the design."**

Ishaan Kapoor, the CEO, has one question: "Anushka says she'll do a live Drop next month, with three times the audience. Will we survive?"

That's this chapter.

## The core mechanism in plain English

### Vertical vs horizontal scaling: a bigger truck or more trucks

You run a delivery business, and you have more parcels than your truck can carry. You have two choices:

- **Vertical scaling (scale up):** buy a **bigger truck**. Same driver, same route, more capacity. Simple. But trucks only get so big, the biggest ones are disproportionately expensive, and while you swap trucks, nothing gets delivered.
- **Horizontal scaling (scale out):** buy **more trucks**. Each one is ordinary and cheap. If one breaks down, the others keep going. But now you need a dispatcher (the load balancer), and every driver must be able to deliver any parcel, so **no parcel can be locked inside one particular truck.**

Where the analogy breaks: trucks don't share a warehouse door. Your servers do: every one of them talks to the same database, so ten trucks can still queue at one loading bay.

| | Vertical (scale up) | Horizontal (scale out) |
|---|---|---|
| **How** | Bigger machine: more CPU, memory, faster disk | More machines of the same size |
| **Limit** | The biggest machine available | Effectively your budget, plus shared bottlenecks such as the database |
| **Cost curve** | Gets steeper at the top end; the largest sizes cost more per unit of power | Roughly linear: twice the machines, about twice the cost |
| **Downtime to change** | Usually a restart or move to new hardware | None: add or remove machines while running |
| **Failure** | One machine = one single point of failure | One machine dies, the rest carry on |
| **Code changes needed** | Usually none | The app must be stateless |
| **Best for** | Databases, early-stage apps, quick relief | Web and API tiers, workers, anything that must survive failure |

> **Aha!** Most real systems do **both**. You scale the **web tier out** (cheap, stateless, resilient) and you scale the **database up** for as long as you can, because scaling a database out is much harder. That's [Chapter 4](#sd-replication-sharding).

**A worked example: PulseStream at month 11 (illustrative).** Ira has two options for tonight.

| | Scale up: four servers, one size bigger | Scale out: ten servers of today's size |
|---|---|---|
| Capacity gain | About 2x, if CPU is the limit | About 2.5x |
| Work tonight | Resize each server: four short restarts | None, if the app were stateless |
| What breaks | Nothing new | Sessions, uploads, timers and counters: the whole crisis |
| Next time | One more size up, then the ceiling | Add more servers |

Scale-up is the honest quick fix. Scale-out is the real fix, and it only works after the design changes this chapter covers.

> **Boundary check:** scaling out the web tier does nothing for a bottleneck that sits behind it. If the database is at 100% CPU, ten more web servers just open more connections to it.

**Edge cases and exceptions:**

- **Licences priced per core** can make the big machine cheaper than many small ones, or the reverse. Price both before you choose.
- **Memory-bound work** (a big in-memory index, a model) may not split at all. Scale up, or redesign the data so it can be partitioned.

#### Amdahl's law: why 10 servers don't give you 10 times the speed

Some part of every request can't be spread across machines: a shared database row, a lock, a single queue. **Amdahl's law** says that part limits how much more servers can help:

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

That 5% serial part caps you at 20× forever. In real systems the serial part is usually **a shared database, a shared lock, or a single hot key**. Adding web servers doesn't touch it.

> **Boundary check:** Amdahl assumes the job stays the same size. Gustafson's law is the friendlier twin: when the **workload grows** with the servers (more users, not one user faster), the parallel part grows too and the ceiling rises. Web traffic is usually Gustafson's world, until it hits a shared row.

> **Mini-challenge:** Tanvi measures that 10% of each request's time is spent waiting on one shared counter row. What's the most speed-up any number of web servers can buy, and what do ten servers give?

<details><summary>Answer</summary>

The ceiling is 1 / 0.1 = 10x. With ten servers: 1 / (0.1 + 0.9 / 10) = 1 / 0.19, about 5.3x. Half your new servers' value is lost to one row. Fix the row (shard the counter, or batch the updates) before buying more servers.

</details>

> **Watch out!** The **Universal Scalability Law** goes further: past a certain point, adding servers makes things **slower**, because they spend more time coordinating (contention for locks, keeping caches in sync). If throughput goes *down* when you add instances, look for a shared lock or a chatty coordination step.

### What "stateless" really means

**In plain English:** a stateless server has no memory you'd miss. Switch it off mid-sentence, and the next server carries on as if nothing happened.

A **stateless** server keeps nothing between requests that a user would miss if the server vanished. **Any instance can serve any request, and any instance can die at any moment without losing anything that matters.**

The state doesn't disappear. It moves somewhere **shared and durable**: a cache, a database, blob storage, or a signed token the client carries.

Think of a hotel front desk. Any receptionist can help any guest, because the **booking ledger** is shared. If the ledger lived in one receptionist's head, every guest would have to queue for that one person, and if they went home sick, every booking would be lost. Stateless servers are receptionists; the shared store is the ledger.

Where the analogy breaks: a ledger on the desk is free to read. A shared store is a network hop away, and if it goes down, **every** receptionist is stuck at once. You've traded many small single points of failure for one shared one, so that one must be highly available.

> **Boundary check:** stateless doesn't mean "no warm-up". An instance's local cache is allowed state (safe to lose), but a fleet of brand-new instances with empty caches will all hit the database together. Plan for cold starts after every big deploy.

### Where state hides

State is sneaky. Here's where PulseStream found it, and where you'll find it too:

| Hiding place | What it looks like | What breaks when you scale out |
|---|---|---|
| **Login sessions** | `HttpContext.Session` stored in memory | Users get logged out when they hit a different instance |
| **In-memory caches** | `IMemoryCache` holding user profiles or carts | Each instance has its own copy; updates on one aren't seen on others |
| **Local files** | Uploads written to `C:\uploads` or `/tmp` | The next request, or the background job, runs on an instance that doesn't have the file |
| **Scheduled jobs** | A `Timer` or `BackgroundService` firing every night | Runs once **per instance**: ten instances, ten digest emails |
| **WebSocket connections** | Live comment streams | A message received on server 1 must reach viewers connected to servers 2–10 |
| **Rate-limit counters** | "5 comments per minute" counted in memory | Real limit = 5 × number of instances |
| **Encryption keys** | ASP.NET Core Data Protection keys generated per instance | Cookies and antiforgery tokens made on one instance can't be read on another |
| **In-process queues** | `Channel<T>` of "send email later" work | Lost when the instance is scaled in or restarts |
| **Startup-time config** | Feature flags read once at boot | Instances disagree about which features are on |
| **Locks** | `lock (_gate)` around "only one at a time" logic | Only protects one instance; the others run the same code at the same time |

> **Try this yourself:** pick any service you work on and search its code for `IMemoryCache`, `Session`, `Path.GetTempPath`, `File.WriteAll`, `Timer`, `static Dictionary` and `lock (`. Each hit is a question: *what happens when there are ten of me?*

**Edge cases and exceptions:** three more hiding places that don't look like state.

- **In-memory output caching.** Ten instances, ten caches: a post edited on instance 2 still shows the old text from instance 9. Use a shared output cache store, or a short expiry.
- **An in-memory idempotency store.** "Have I seen this payment key?" answered from local memory lets a retry that lands on another instance charge twice. Keep keys in Redis or the database.
- **Chunked uploads to temp files.** Chunk 1 lands on instance A, chunk 2 on instance B. Upload chunks straight to Blob Storage, where the blocks are assembled.

> **Mini-challenge:** spot the bug before the next Drop.

```csharp
public sealed class CommentLimiter
{
    private static readonly ConcurrentDictionary<string, int> _counts = new();
    public bool Allow(string userId) =>
        _counts.AddOrUpdate(userId, 1, (_, n) => n + 1) <= 5;   // reset by a timer each minute
}
```

<details><summary>Answer</summary>

Three bugs, one root. The dictionary is per instance, so with 10 instances a bot gets 50 comments a minute. The reset timer runs on every instance at a different moment. And the counts vanish on scale-in. Move the counter to Redis with an atomic script ([Chapter 8](#sd-resilience/h-distributed-rate-limiting-with-redis)).

</details>

### Moving state out: the four standard moves

**1. Sessions → a shared session store, or a signed token.**

- **Shared store:** the session lives in Redis (or a database). The cookie holds only a random session ID. Any instance looks it up.
- **Signed token:** the user's identity and a few claims go into a **signed** cookie or JWT. The server just checks the signature; nothing is stored. Great for identity, bad for large or fast-changing data (a cart).

**2. Files → blob storage.** Uploads go **straight to Azure Blob Storage**, ideally from the client using a short-lived SAS URL, so the file never touches the web server at all ([Chapter 10](#sd-data-pipelines) covers this). Every instance and every job reads the same blob.

**3. Counters, caches and locks → Redis.** Rate-limit counters become `INCR` on a shared key. Shared cache entries live in Redis. "Only one instance at a time" becomes a lease ([Chapter 9](#sd-coordination)).

**4. Scheduled jobs → one runner.** Either a separate job service (an Azure Functions timer, a Container Apps job), or a **leader election** so exactly one instance runs it.

Here's what a stateless request looks like, step by step:

1. The load balancer picks **any** healthy instance.
2. The instance reads the session ID from the cookie and loads the session from **Redis** (or validates the signed token).
3. It does the work, reading and writing the **database** and **blob storage**.
4. It writes any session changes back to **Redis**.
5. It responds. Nothing it learned stays in its own memory except **caches that are safe to lose**.

**A worked example: Kunal's cart, after the fix.**

| Request | Lands on | What happens |
|---|---|---|
| Log in, add sneakers | Instance 2 | Signed auth cookie issued; cart written to Redis under his session ID |
| Refresh | Instance 7 (brand new) | Validates the cookie, loads the cart from Redis: sneakers still there |
| Instance 2 is scaled in | - | Nothing is lost; Kunal never touched it again |
| Checkout | Instance 4 | Reads the cart from Redis, writes the order to the database |

```mermaid
flowchart TB
  U["Kunal's phone<br/>cookie: session ID only"] --> LB["Load balancer<br/>picks any instance"]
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

> **Aha!** "Stateless" doesn't mean "no state". It means **the state isn't trapped in the instance.** The instance becomes a disposable worker: you can kill it, clone it or replace it, and nobody notices.

> **Boundary check:** every move adds a network hop (usually about a millisecond in-region) and a dependency. A Redis outage now logs everyone out at once instead of some people some of the time. Run the shared store zone-redundant, and decide what the app does without it.

**Edge cases and exceptions:**

- **Two tabs, one session.** ASP.NET Core session state doesn't lock: two concurrent requests both load the cart, both write, and the last write wins. Kunal adds socks in one tab and they vanish. Keep carts as server-side records with per-item updates, not one session blob.
- **Eviction logs people out.** If Redis runs low on memory with an eviction policy that removes any key, sessions disappear. Size it with headroom, and keep caches and sessions in separate instances or databases.
- **Signed tokens can't be recalled.** A stolen JWT works until it expires. Keep lifetimes short and pair them with a refresh token you **can** revoke.

### Sticky sessions: how they work, and why they hurt

**Sticky sessions** (also called **session affinity**) make the load balancer send a user back to the **same instance** every time. There are two common ways:

**The everyday analogy:** a bank where you must always see the same teller, because your file sits in their drawer. It works until that teller is off sick, or until the bank opens six new counters that only strangers ever use.


- **Cookie affinity (L7):** on the first response, the load balancer adds a cookie (App Service calls it `ARRAffinity`; Application Gateway has *cookie-based affinity*). Later requests carrying that cookie go to the same instance.
- **IP affinity (L4):** a hash of the client's IP address picks the instance. Simple, but everyone behind one office or mobile carrier NAT lands on the same server.

It's a quick fix for in-memory sessions, which is exactly why Sid reached for it at 19:24. Here's what it costs:

```mermaid
flowchart TB
  LB["Load balancer<br/>with sticky sessions"]
  LB -->|"all existing users"| OLD1["Old instance 1<br/>CPU 96%"]
  LB -->|"all existing users"| OLD2["Old instance 2<br/>CPU 95%"]
  LB -.->|"only brand-new users"| NEW1["New instance 5<br/>CPU 8%"]
  LB -.->|"only brand-new users"| NEW2["New instance 6<br/>CPU 7%"]
  OLD2 --> X["Instance dies<br/>every session on it is lost"]
```

1. **Uneven load.** Users don't arrive evenly, and their sessions don't last the same time. One instance ends up with all the heavy users.
2. **Autoscale stops working.** New instances only get **new** users. Your existing traffic stays on the hot instances, so the new capacity sits idle while you pay for it.
3. **Failover loses data.** When a sticky instance dies, everything it held dies too, and its users all retry at once somewhere else.

   That's what happened at 19:38: one restart, twelve thousand logouts, and a login stampede onto the instances that were already hottest.
4. **Deployments get slow.** To drain an instance, you must wait for all its sessions to expire, or log those users out.
5. **Hidden bugs.** Code that only works because a user always hits the same instance will break the day affinity is off.

**When stickiness is acceptable:**

- **WebSockets and other long connections.** The connection itself is sticky by nature: it lives on one server until it closes. That's fine, as long as the server can die and the client reconnects somewhere else **without losing anything**.
- **As a performance hint, not a requirement.** If an instance keeps a warm per-user cache, affinity can raise the hit rate. Correctness must never depend on it.
- **Temporarily, during a migration.** Turn it on to stop the bleeding (as Sid did), then remove the hidden state and turn it off again.

**Edge cases and exceptions:**

- **IP affinity breaks on the move.** Kunal walks out of the café; his phone switches from Wi-Fi to mobile data, his IP changes, and he lands on a new instance. Sticky by IP is sticky until someone moves.
- **The pinned instance disappears.** When the instance in the affinity cookie is gone, the gateway picks a new one and re-pins. Affinity never protected the session; it only delayed the loss.

> **Mini-challenge:** sessions expire after 30 minutes idle. At 19:24 Sid turns affinity on with 4 old and 6 new instances. Roughly when do the new instances carry their fair share, if traffic stays steady?

<details><summary>Answer</summary>

Not until most old sessions have ended, so at least 30 minutes, and longer for active users whose sessions keep refreshing. Heavy users, the ones who cause the load, stay glued the longest. Affinity turns a 90-second scale-out into an hour-long one.

</details>

> **Watch out!** App Service turns **ARR affinity on by default**. For a stateless app, switch it off (`clientAffinityEnabled: false`), or new instances will get far less traffic than you expect.

### Scaling WebSockets: the connection is state

Live comments during Anushka's streams use WebSockets. A WebSocket is a **long-lived connection to one specific server**. That creates two problems.

**In plain English:** an HTTP request is a letter: it arrives, gets answered, and any clerk can handle the next one. A WebSocket is a phone call that stays open. The call is tied to whoever picked up.

**Problem 1: fan-out across servers.** Kunal is connected to server 1. Anushka's stream has viewers connected to servers 1 to 10. When Kunal posts a comment, server 1 receives it, but servers 2 to 10 have no idea it happened.

**The fix is a backplane.** Every server publishes incoming messages to a shared channel (Redis pub/sub, or a managed service), and every server subscribes and forwards messages to its own connected clients.

**Problem 2: connections are expensive.** Each open connection uses memory and a socket. Holding 300,000 idle viewers on your web servers is wasteful, and every deploy or scale-in drops thousands of connections at once.

**The better fix is to offload connections** to a managed service: **Azure SignalR Service** (for ASP.NET Core SignalR) or **Azure Web PubSub** (raw WebSockets, any client). The service holds the client connections; your servers stay stateless and simply send messages to groups.

```mermaid
flowchart TB
  subgraph CLIENTS["300,000 viewers"]
    V1["Viewers"]
    V2["Kunal"]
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

**One more trap: the reconnect storm.** When a server or a region blips, every client reconnects **at the same instant**. Always reconnect with **exponential backoff plus random jitter** (wait 1s, 2s, 4s… each with a random extra), so 300,000 clients spread out over a minute instead of arriving in the same second.

**A worked example (illustrative):** 300,000 viewers spread over 10 instances is 30,000 connections each. A deploy restarts instance 3. Without jitter, 30,000 clients reconnect within a second, and the surviving nine instances each take an extra 3,300 handshakes at once, on top of their own traffic. With jitter over 60 seconds, that's 500 reconnects a second across the fleet: noise.

> **Boundary check:** a Redis pub/sub backplane is fire-and-forget. A message published while an instance is briefly disconnected is simply lost for its viewers. Fine for live comments (history comes from the database on reconnect); not fine for anything a user must receive, like a payment confirmation.

**Edge cases and exceptions:**

- **SignalR across several servers needs sticky sessions,** unless every client uses WebSockets only and skips negotiation, or you use Azure SignalR Service. The negotiate call and the connection must reach the same server.
- **Fan-out, not connections, is the real cost.** One comment to a 300,000-viewer stream is 300,000 messages. Throttle or batch comments on huge streams before you size anything.

### Autoscaling: a thermostat for servers

Autoscaling is a **control loop**, like a thermostat: measure, compare with a target, adjust, wait, repeat.

Where the analogy breaks: a room warms gradually, so a thermostat can afford to be lazy. Traffic can triple in five minutes, and a new instance takes 30 to 90 seconds before it's useful. Autoscale is a thermostat in a room where someone keeps opening the oven door.

1. **Measure** a metric every interval (say, every minute).
2. **Compare** it with a threshold, averaged over a time window (say, average CPU over the last 5 minutes).
3. **Act:** if it's above the scale-out threshold, add instances; if it's below the scale-in threshold, remove some.
4. **Cool down:** wait before acting again, so new instances have time to start and the metric has time to settle.
5. Repeat.

**A worked example: why 19:14 became 19:18.** The rule was "add instances when 5-minute average CPU is above 70%" (illustrative). CPU crossed 85% at 19:14, but the 5-minute average only crossed 70% a couple of minutes later. Then instances took about 90 seconds to start and pass readiness. Four minutes from "on fire" to "help arrives" is normal for reactive autoscale, which is why it's a safety net and not a plan.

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
| **Reactive** | Metric crosses a threshold now | Unpredictable traffic | Always a few minutes late |
| **Scheduled** | A calendar: "at 18:45 on Drop day, minimum 20" | Known events: Drops, launches, daily evening peak | Useless for surprises |
| **Predictive** | Learns daily and weekly patterns and scales before them | Regular cycles | Can't predict a viral post |

PulseStream needs **all three**: scheduled for Drops, predictive (or a simple schedule) for the 20:00 daily peak, and reactive as the safety net for surprises like Anushka's first video.

> **Boundary check:** autoscale adds compute, nothing else. It can't scale the database, a partner's rate limit or a single hot key, and it's always capped by the maximum you set. If the bottleneck isn't the tier being scaled, more instances make things worse.

**Edge cases and exceptions:**

- **Averages hide hot spots.** With sticky sessions, four instances at 96% and six at 8% average 43%: autoscale sees a calm fleet while users suffer. Watch the maximum per instance, not just the mean.
- **Metrics arrive late.** Platform metrics can lag by a minute or more (check the current docs for your platform). Add that to the evaluation window when you estimate reaction time.

#### Which metric?

| Metric | Use it when | Watch out |
|---|---|---|
| **CPU** | CPU-bound web APIs | Misses I/O-bound slowness: CPU can be low while requests queue on the database |
| **Memory** | Rarely as a scaling trigger | Memory often doesn't drop after load goes away, so you never scale in |
| **Requests per second per instance** | Web tiers with a known capacity per instance | You must measure that capacity with a load test first |
| **Concurrent requests / in-flight** | Container Apps HTTP rule, KEDA | A good early signal of saturation |
| **Queue length or age** | Background workers | Pair it with the processing rate, or you'll over-scale |
| **Latency (p95)** | When users feel it first | A slow database raises latency, and adding web servers makes the database even slower |
| **Custom business metric** | e.g. "viewers in live streams" | You have to publish it yourself |

> **Watch out!** Never autoscale the web tier on **latency** alone. If the database is the bottleneck, higher latency adds more web servers, which open more database connections, which makes latency worse. That's a death spiral. Scale on the web tier's **own** saturation (CPU, concurrency), and cap the maximum so you can't drown the database.

#### Flapping, cooldowns and the golden rule

**Flapping** is when autoscale adds instances, the metric drops, it removes them, the metric rises, it adds them again… all evening. Each cycle costs warm-up time and money, and drops connections.

The cures:

- **Different thresholds for out and in.** Scale out above 60% CPU, scale in below 30%. The gap between them is a buffer.
- **Longer windows for scale-in.** Scale out on a 5-minute average, scale in only after 15 minutes of low load.
- **Cooldowns** after every action.

Azure Monitor autoscale also guards against flapping by estimating the metric **after** a scale-in and skipping it if that would trigger a scale-out (check the current docs for the exact behaviour).

> **Mini-challenge:** scale-out is "CPU above 50%", scale-in "CPU below 45%". Five instances average 44%. What happens next?

<details><summary>Answer</summary>

Scale-in removes one. The same load on four instances is 44 x 5 / 4 = 55%, which is above 50%, so scale-out adds one back. Repeat all night. The rule of thumb: after removing one of n instances, CPU becomes old x n / (n - 1), and that must stay well below the scale-out threshold.

</details>

And the golden rule:

> **Scale out fast and in big steps. Scale in slowly and in small steps.**

Being briefly over-provisioned costs a few rupees. Being under-provisioned during a Drop costs customers, reputation and Ishaan's patience.

**Two more settings that matter:**

- **Warm-up time.** A .NET instance may need 30–90 seconds to start, JIT-compile, fill caches and pass health checks. Autoscale must account for it, and the load balancer must not send traffic until the **readiness** check passes.
- **Scale-in protection.** Don't remove an instance that's busy: one still draining WebSocket connections, or one running a long job. Most platforms let you protect specific instances or give them a grace period.

### Graceful shutdown: leaving without slamming the door

Scale-in, deployments and node maintenance all **stop instances on purpose**. A graceful shutdown means no user notices:

**The everyday analogy:** a shop at closing time. Flip the sign to "Closed", serve the customers already inside, then lock the door. The mistake is locking the door with customers still at the till.


1. The platform sends a stop signal (SIGTERM, or App Service's shutdown).
2. The instance **marks itself not ready**: its readiness check starts returning 503.
3. The load balancer notices and **stops sending new requests** (this takes a few seconds, depending on the probe interval).
4. The instance **finishes in-flight requests**.
5. Background work either **finishes** or is **handed back** (for example, abandon a queue message so another instance picks it up).
6. Open WebSocket connections are closed **with a reconnect hint**, so clients reconnect elsewhere with jitter.
7. The instance exits **before** the platform's grace period ends. If it doesn't, it gets killed mid-request.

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

**A worked example (illustrative timings):** the platform gives 30 seconds. The readiness probe runs every 5 seconds and needs 2 failures, so the gateway stops routing after about 10 seconds. The app waits 12 seconds before it stops accepting requests, finishes in-flight work within the next 10, and exits at about second 22. Eight seconds of margin.

> **Boundary check:** graceful shutdown only helps when the platform asks politely. Crashes, out-of-memory kills and host failures give you no warning at all, so the design must survive a sudden kill anyway. Graceful shutdown makes planned stops invisible; durable queues and idempotency make unplanned ones safe.

**Edge cases and exceptions:**

- **Liveness must not fail while draining.** If `/health/live` returns 503 during shutdown, the platform may restart the instance mid-drain. Only readiness flips.
- **Long uploads and streams outlive any grace period.** Send big uploads straight to Blob Storage, and close streams with a reconnect hint early in the drain.

> **Mini-challenge:** the shutdown code later in this chapter sleeps 8 seconds after marking itself not ready. Suppose the gateway probes every 5 seconds and marks an instance unhealthy after 3 failures. What goes wrong?

<details><summary>Answer</summary>

The gateway needs up to about 15 seconds to stop routing, but the app starts shutting down after 8. For roughly 7 seconds, new requests reach an instance that's closing, and some users see errors. The wait must exceed probe interval x failure threshold, plus a margin, and still fit inside the grace period.

</details>

### Immutable servers: cattle, not pets

The last idea in this chapter: **never fix a running server by hand.** No SSH-and-patch, no "just edit the config on instance 4".

- Build an **image** (a container image, or a VM image) once.
- Deploy **identical copies**.
- To change anything, **build a new image and replace** the instances.
- Configuration and secrets come from **outside** the image (App Configuration, Key Vault, environment variables).

Here's the whole idea as a pipeline:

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

If instance 4 is different from instance 3, autoscale will one day create a copy of the wrong one, and you'll spend a night finding out why "it works on some servers". Servers are **cattle** (numbered, identical, replaceable), not **pets** (named, unique, nursed back to health).

**A worked example (illustrative):** during a late-night incident, someone raises a timeout in the config file on instance 4 by hand. It fixes the problem. A week later autoscale removes instance 4, every new instance comes from the image with the old timeout, and the incident comes back with no change in any commit. With immutable servers, the fix would have been a new image or an App Configuration value, and every instance would agree.

> **Boundary check:** immutable applies to stateless compute. Databases, caches and message brokers hold data, so they're managed services or carefully run pets. And runtime configuration still changes; keep it versioned and audited, or flags become the new drift.

**Edge cases and exceptions:**

- **Mutable image tags.** If instances pull `feed-api:latest`, two instances started an hour apart may run different code. Pin a version (as `feed-api:1.42.0` does below) or an image digest.
- **The emergency hotfix.** The temptation to patch one box is strongest at 2 a.m. Make the pipeline fast enough that a new image is the quickest fix.

## Trade-offs and alternatives

### Vertical vs horizontal scaling

| | Vertical | Horizontal |
|---|---|---|
| **Why** | Fast relief with no code changes | Resilience and near-unlimited growth |
| **When to use** | Databases; early stage; a quick fix while you remove state | Stateless web/API tiers, workers, anything customer-facing that must survive failure |
| **When NOT to use** | When you've already hit the largest size, or you can't afford the restart | When the app still has hidden state, or the bottleneck is a shared database |
| **Advantages** | Simple; no distributed problems | No single point of failure; scales with demand; cheaper commodity sizes |
| **Disadvantages** | Hard ceiling; single point of failure; downtime to resize | Needs a load balancer and stateless design; more moving parts |
| **Hidden costs** | Premium pricing at the top sizes; licences priced per core | Shared stores (Redis, Blob) to run; more connections to the database; harder debugging |

### Where to keep session state

| Option | Why / when | When NOT | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|
| **In memory** | Single instance, prototypes | Anything with 2+ instances | Fastest, zero setup | Lost on restart; forces sticky sessions | The day you scale out, you rewrite it |
| **Redis (distributed cache)** | Most web apps; carts, wizard state, short-lived data | Data that must never be lost (use the database) | Fast (sub-millisecond in the same region); any instance can read it | Another service to run; data lost if Redis isn't durable | Network hop on every request; sizing, failover, Entra auth setup |
| **Database (SQL/Cosmos DB)** | Sessions that must survive anything; regulated flows | Very hot, high-churn data | Durable, queryable | Slower; adds load to your busiest system | Cleanup jobs for expired sessions; write amplification |
| **Signed token (JWT or encrypted cookie)** | Identity and a few claims | Large or fast-changing data; anything you must revoke instantly | No server storage at all; scales perfectly | Cookie size limits; hard to revoke before expiry | Key management and rotation; every request carries the data |

**How to choose:** identity goes in a **signed token**, short-lived working state (carts, drafts) goes in **Redis**, and anything that represents money or a promise goes in the **database**.

> **Mini-challenge:** where does each go? (a) Kunal's user id and display name. (b) A half-written post draft. (c) "Anushka's Drop: Kunal has reserved one pair until 21:05". (d) Which tab of the settings page Kunal last opened.

<details><summary>Answer</summary>

(a) Signed token. (b) Redis (or the database if drafts must survive anything). (c) Database: a reservation is a promise about stock. (d) The client itself (local storage); the server doesn't need it at all.

</details>

The same rule as a decision:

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
| **Why** | Make an app with in-memory state work behind a load balancer |
| **When to use** | WebSockets (natural affinity); a temporary fix during a migration; a cache-hit optimisation where correctness doesn't depend on it |
| **When NOT to use** | As the permanent design for user sessions; with aggressive autoscaling |
| **Advantages** | No code change; better local cache hit rates |
| **Disadvantages** | Uneven load; autoscale doesn't rebalance; data lost on failure; slow deployments |
| **Hidden costs** | Over-provisioning to cover the hot instances; long drain times; bugs that only appear when affinity breaks |

### Scaling WebSockets

| Option | Why / when | When NOT | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|
| **Your servers + Redis backplane** | Moderate connection counts; full control | Hundreds of thousands of connections | Cheap to start; no new service | Your servers hold every connection; deploys drop them all | Redis pub/sub throughput limits; reconnect storms you must handle |
| **Azure SignalR Service** | ASP.NET Core SignalR apps at scale | Non-SignalR clients | Offloads connections; your app stays stateless | Tied to the SignalR protocol | Priced by units and messages: model your fan-out volume first |
| **Azure Web PubSub** | Raw WebSockets, any client or language | You need SignalR-specific features | Standard WebSockets; groups; serverless-friendly | You build more of the client protocol yourself | Same unit and message pricing considerations |
| **Server-Sent Events (SSE) or polling** | One-way updates; simple clients | Two-way chat at high rates | Plain HTTP; works through most proxies | One direction only (SSE); polling wastes requests | Polling at scale is mostly empty responses ([Chapter 1](#sd-networking)) |

### Autoscaling modes

| | Reactive | Scheduled | Predictive |
|---|---|---|---|
| **When to use** | Always, as the safety net | Known events (Drops, launches, sales) | Strong daily or weekly patterns |
| **When NOT** | As the only protection for a known 10× event | For surprises | For one-off viral spikes |
| **Advantage** | Handles the unknown | Capacity is ready **before** the crowd | Smooth, proactive |
| **Disadvantage** | Always minutes late | Wasted money if the event is smaller | Needs history; can be wrong |
| **Hidden cost** | The minutes of overload while it catches up | Someone must maintain the calendar | Trusting a model you can't fully inspect |

**How to choose:** combine them. Set a sensible **minimum** for normal peaks, add **scheduled** profiles for every known event, and keep **reactive** rules (scale out fast, in slowly) underneath. Cap the **maximum** at what the database can handle.

## The Azure blueprint and code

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

What changed after the crisis:

- **Sessions** moved to Azure Managed Redis; identity moved into a signed auth cookie.
- **Affinity** turned off everywhere.
- **Uploads** go directly to Blob Storage with a short-lived SAS ([Chapter 10](#sd-data-pipelines)).
- **Data Protection keys** are stored in Blob Storage and wrapped with a Key Vault key, so every instance shares one key ring.
- **The digest email** moved to a Container Apps job that runs once.
- **Rate-limit counters** moved to Redis ([Chapter 8](#sd-resilience) covers the algorithms).
- **Live comments** go through Azure SignalR Service.

### Choosing the compute platform for scale-out

| | App Service | VM Scale Sets (Flexible) | Container Apps | AKS |
|---|---|---|---|---|
| **Unit you scale** | Instances of a plan | Virtual machines | Replicas of a container | Pods, plus nodes underneath |
| **Autoscale triggers** | Metrics (CPU, memory, HTTP queue), schedules; automatic scaling option on Premium plans (check availability) | Azure Monitor metrics, schedules | KEDA rules: HTTP concurrency, queues, custom, cron | HPA (CPU/memory/custom), KEDA, cluster autoscaler for nodes |
| **Scale to zero** | No | No (can go to 0 VMs, but slow to return) | Yes | Yes for pods with KEDA; nodes need a minimum |
| **Warm-up control** | Health check path, Always On, deployment slots | Application health extension; you manage boot | Min replicas, readiness probes | Readiness probes, minReplicas |
| **Affinity setting** | ARR affinity (on by default; turn off) | Load balancer setting | Session affinity option (off by default) | Ingress or service setting |
| **Ops effort** | Lowest | Highest (you own the OS) | Low | High |
| **PulseStream use** | Partner portal, admin site | Legacy media tools needing full VMs | Most APIs and workers | Only if the platform team needs full Kubernetes |

PulseStream's picks from that last row, as a decision:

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

For a deeper comparison of these platforms, see [Services, Chapter 8](#services-compute).

### App Service: affinity off, health check on, autoscale that scales out fast

Shape only — check names and API versions against the current Bicep reference.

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
        // Scheduled profile: Anushka's live Drop. Capacity is ready before the crowd arrives.
        name: 'anushka-drop'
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

> **Watch out!** When a scheduled or fixed-date profile is active, **only that profile's rules apply**. If you leave its `rules` empty, nothing scales reactively during the event. Copy the scale-out rule into every profile.

**Per-app scaling:** if several small apps share one plan, App Service can scale each app to a different number of instances (`perSiteScaling` on the plan, `numberOfWorkers` on the site). Use it to stop a quiet admin app from running on all 40 instances during a Drop.

### Virtual Machine Scale Sets (Flexible orchestration)

For the media tools that need full VMs. Shape only — check the current CLI flags.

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

> **Aha!** The **immutable server** idea matters most on VMs. Bake a VM image (or use cloud-init from a versioned script), and roll out new images by replacing instances. Never patch one instance by hand.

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

For queue workers, use a **custom KEDA rule** instead. For example, scale the notification worker on Service Bus queue length:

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

The **cluster autoscaler** adds nodes when pods can't be scheduled. Remember that new **nodes** take minutes to arrive. For big known events, pre-scale the node pool, or keep spare capacity with low-priority placeholder pods that real pods can push out.

### C#: sessions in Redis

Packages: `Microsoft.Extensions.Caching.StackExchangeRedis`. Shape only — check names against the version you install.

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

> **Watch out!** Keep sessions **small** (a few kilobytes). Every request reads and writes the whole thing. A 200 KB session × 3,000 requests per second is 600 MB/s of Redis traffic.

### C#: one Data Protection key ring for every instance

Without this, a cookie encrypted by instance 1 can't be decrypted by instance 7, and users see antiforgery or "invalid cookie" errors right after a scale-out.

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

A background worker that drains in-process work instead of dropping it:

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

> **Aha!** The real fix for "lost background work" isn't a smarter shutdown: it's **not keeping important work in memory at all**. Put it in a durable queue ([Messaging, Chapter 1](#messaging-why)), and shutdown becomes trivial: the unfinished message simply goes back on the queue.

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

- [ ] **No affinity** on App Service, Application Gateway or Container Apps for stateless apps (`clientAffinityEnabled: false`).
- [ ] **Sessions** in Redis or a signed token, never `InMemory`; keep them under a few KB.
- [ ] **Data Protection keys** shared (Blob plus Key Vault) and the same application name everywhere.
- [ ] **Uploads** go to Blob Storage; nothing important is written to local disk.
- [ ] **Scheduled jobs** run in exactly one place (a job service, or a leader lease).
- [ ] **Counters, locks and rate limits** live in Redis, not in instance memory.
- [ ] **Readiness and liveness** endpoints are separate; readiness flips to 503 on shutdown.
- [ ] **Shutdown timeout** is shorter than the platform's grace period.
- [ ] **Autoscale:** out fast and in big steps; in slowly and in small steps; different thresholds for each.
- [ ] **Minimum instances** cover the normal daily peak; **scheduled profiles** for every known event.
- [ ] **Maximum instances** capped at what the database and downstream services can handle.
- [ ] **Load test** every release to know the real requests per second per instance ([Services, Chapter 11](#services-scale)).
- [ ] **Clients reconnect with backoff and jitter.**
- [ ] **Images are immutable**; config and secrets come from outside the image.
- [ ] **Run on at least 3 instances across availability zones**, so one failure never takes a third of capacity at peak with no warning.

## Back-of-the-envelope

**Ishaan's question:** "Anushka's live Drop next month, three times last month's audience. How many instances?"

**Step 1: peak load.**

```text
Last viral spike peak    ~ 2,400 requests/s
Expected (3x)            ~ 7,200 requests/s
Safety margin (+30%)     ~ 9,400 requests/s
```

**Step 2: capacity per instance.** The load test says one instance handles **250 requests/s** while staying at a 60% CPU target. Never plan for 100%: queueing makes latency explode near saturation.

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

**Conclusion:** reactive autoscale alone **can't** save a known event. A **scheduled profile** starts 40 instances 30 minutes early, and reactive rules stay underneath for surprises.

The race, laid out in order:

```mermaid
timeline
  title Drop night, scheduled profile versus reactive rules alone
  30 minutes before : Scheduled profile starts 40 instances : They warm up and pass readiness
  The Drop opens : The crowd arrives within about 5 minutes : Reactive alone starts from 4 instances
  First 5 minutes : Reactive rules are still averaging CPU
  The next half hour : Reactive alone adds 3 instances every 3 minutes : About 12 steps and 36 minutes to reach 41
```

**Step 4: in-flight requests (Little's Law).**

```text
Concurrent requests = arrival rate x time in system
                    = 9,400 req/s x 0.12 s
                    ~ 1,130 requests in flight
Per instance (41)   ~ 28 in flight
```

That's comfortable for Kestrel, but every one of them may hold a **database connection**. 41 instances × a pool of 100 = up to 4,100 connections, which is more than many database tiers allow. Cap the pool size per instance, or the database becomes the next crisis. ([Chapter 4](#sd-replication-sharding) picks up exactly there.)

> **Mini-challenge:** the next load test shows one instance handles only 150 requests per second at 60% CPU, not 250. What changes in the plan?

<details><summary>Answer</summary>

9,400 / 150 is about 63 instances, plus 3 spares: about 66. That's above the Drop profile's maximum of 60, so raise it, and recheck the database: 66 instances x a pool of 100 is 6,600 possible connections. Also ask why the instance got slower, because the cheapest capacity is the capacity you get back by fixing a regression.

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

That's comfortably within a mid-sized Redis tier. Size it by memory **and** operations, and check the current tier limits.

## Production war stories

**The ten digest emails.** *(Illustrative, but extremely common.)* After scale-out, a nightly `BackgroundService` timer ran on every instance. Users got one email per instance, and the bounce and complaint rate damaged the sending domain's reputation for weeks. **Fix:** move scheduled work to a single runner (a Container Apps job or an Azure Functions timer), or take a **lease** so only one instance runs it ([Chapter 9](#sd-coordination)). **Lesson:** a timer inside a web app is hidden state.

**"The antiforgery token could not be decrypted."** The week after the crisis, PulseStream's login form failed for roughly 1 in 5 users, always right after a scale-out. Each new instance had generated its **own** Data Protection key ring, so forms rendered by one instance couldn't be validated by another. **Fix:** persist keys to Blob Storage, protect them with Key Vault, and set the same application name on every instance. **Lesson:** encryption keys are state too.

**The autoscale that flapped all night.** A team set scale-out at CPU above 50% and scale-in below 45%, both on 1-minute windows. Every instance added pushed CPU below 45%, which removed it again, which pushed CPU back above 50%. Through the night, instances churned constantly: warm-up costs, dropped WebSocket connections, and a bill for instances that never served a full minute. **Fix:** a wide gap between thresholds (60% / 30%), a 15-minute window for scale-in, and longer cooldowns. **Lesson:** the gap between the two thresholds is what keeps autoscale stable.

## Interview corner

**Q: What does "stateless service" mean, and is any real service truly stateless?**
A: No useful system is free of state. "Stateless" means the **instance** keeps nothing a user would miss if it disappeared. State lives in shared stores (Redis, databases, blob storage) or in signed tokens the client carries. Any instance can serve any request.

**Q: Why are sticky sessions considered harmful?**
A: They create uneven load, stop autoscale from rebalancing existing users, lose data when the sticky instance dies, and slow deployments. They're acceptable for WebSockets (naturally sticky) or as a performance hint, never as the thing correctness depends on.

**Q: How do you autoscale for a known 10× event?**
A: Don't rely on reactive autoscale: it's minutes late. Pre-scale with a scheduled profile before the event, keep reactive rules underneath, cap the maximum at what the database can handle, and load-test beforehand.

**Q: Your web tier autoscales on p95 latency. What can go wrong?**
A: If the database is the bottleneck, rising latency adds web instances, which add database connections, which raise latency further: a death spiral. Scale on the tier's own saturation (CPU, concurrency) and protect the database with connection caps.

More scaling questions with follow-ups: [Tier 1](#sd-interview-tier1) and [Tier 2](#sd-interview-tier2).

## Check your understanding

1. What does "stateless" mean for a web instance?

<details><summary>Answer</summary>

The instance keeps nothing a user would miss if it vanished. State lives in shared stores or in signed tokens, so any instance can serve any request.

</details>

2. Ten instances each run a nightly digest timer. What happens, and what's the fix?

<details><summary>Answer</summary>

Users get ten emails. Move the job to a single runner (a Container Apps job or a Functions timer), or take a lease so only one instance runs it.

</details>

3. Autoscale added six instances, but they sit at 8% CPU while the old four are at 96%. What's the likely cause?

<details><summary>Answer</summary>

Sticky sessions. Existing users stay glued to the old instances; only new users reach the new ones.

</details>

4. Your scheduled Drop profile has `rules: []`. What happens if the Drop is twice as big as planned?

<details><summary>Answer</summary>

Nothing scales. Only the active profile's rules apply, so copy the scale-out rule into every profile.

</details>

5. Which would you choose for 300,000 live viewers: your own servers with a Redis backplane, or Azure SignalR Service?

<details><summary>Answer</summary>

Azure SignalR Service (or Web PubSub). It holds the connections, so deploys and scale-in don't drop them and your app tier stays stateless.

</details>

6. Why should readiness and liveness be separate endpoints?

<details><summary>Answer</summary>

Readiness flips to 503 while draining so traffic stops; liveness stays healthy so the platform doesn't restart the instance mid-drain.

</details>

## Key takeaways

- **Scale out the stateless tiers; scale up the database for as long as you sensibly can.**
- Amdahl's law: the **serial part** (usually a shared database or lock) caps your speed-up, no matter how many servers you add.
- **Stateless** means state lives in **shared stores**, not that state doesn't exist.
- Hunt for hidden state: sessions, caches, local files, timers, WebSockets, counters, encryption keys, in-memory queues and locks.
- **Sticky sessions** are a temporary patch, not a design.
- **Offload WebSocket connections** to Azure SignalR Service or Web PubSub, and always reconnect with jitter.
- **Autoscale:** out fast and big, in slow and small; separate thresholds; cooldowns; scheduled profiles for known events; a maximum that protects the database.
- **Graceful shutdown:** readiness to 503, drain, hand work back, exit before the grace period ends.
- **Immutable servers:** replace, never patch by hand.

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
- Microsoft Learn: "Distributed caching in ASP.NET Core"; "Session and state management in ASP.NET Core"; "Configure ASP.NET Core Data Protection"; "ASP.NET Core SignalR hosting and scaling" and "Azure SignalR Service".
- Azure Architecture Center: "Web application with high availability"; "Stateless design" guidance in the Well-Architected Framework (Performance Efficiency and Reliability pillars).
