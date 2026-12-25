---
title: Chapter 11 · Multi-region and disaster recovery
track: System Design
date: 2026-12-01
summary: How PulseStream survives losing a whole Azure region at 100 million daily users. It covers RPO and RTO, the levels of disaster recovery, sending users to the right region, data across regions, fixing conflicting writes with CRDTs, and failover that you have really practised.
---

Raju presses Buy for the fourth time, and the wheel keeps turning. A whole region has just stopped answering. A second one, built for exactly this evening, has got the call. After this chapter, you can decide in calm times how fast you come back, how much data you may lose, and what that costs.

## Learning objectives

After reading this page, you'll be able to:

- Explain RPO and RTO, and set them for each feature.
- Compare the five disaster recovery strategies.
- Route users to a healthy region.
- Handle writes that conflict between regions.
- Plan and practise a failover and a failback.

## In short

Availability zones (separate buildings in one region) protect you if one building catches fire. **Regions** (large areas with many data centres) protect you if all the data centres in one city area stop working. This chapter explains how to run PulseStream in more than one region. It covers:
- how fast you must recover (**RTO**)
- how much data you can accept losing (**RPO**)
- how to send users to a healthy region
- the hardest part: what happens to data written in two places at the same time.

The answer is rarely "make everything active-active" (all regions serve users all the time). The answer is to **choose the right plan for each feature**. Then practise the failover (the switch to another region) until it is boring.

> **Related tracks:** [Azure Infrastructure: Ch 7 · Availability zones, BCDR and composite SLAs](#az-bcdr); [Observability and SRE: Ch 9 · Blameless postmortems and chaos engineering](#sre-postmortems-chaos).

## Words you need

| Word | Simple meaning |
|---|---|
| Region | A group of data centres in one area, such as Central India |
| Availability zone | A separate building or group of buildings inside a region |
| DR (disaster recovery) | The plan to get the system back after a big failure |
| Failover | Move traffic and writing to another region |
| Failback | Move back to the first region later |
| RPO | How much data you can lose, measured in time |
| RTO | How long you can be down |
| Standby | A spare copy waiting to take over |
| Active-active | All regions serve real users at the same time |
| Replication | Copying data to another place |
| Primary | The copy that accepts writes |
| Conflict | Two places change the same data differently |
| Health probe | A regular test call that asks "are you working?" |
| Runbook | Written steps to follow during a problem |
| Split brain | Two places both think they are the primary |

## The scaling crisis

**19:13 IST, a Saturday.** Suresh's incident call has forty-six people on it, and nobody is talking. On the shared screen, a map of PulseStream's traffic glows red over India. On Rajesh's phone, Priya's Drop has been open for thirteen minutes. 40 million fans are pressing Buy.

"Front Door is sending everything to South India," Ritu says. "South India just is not answering." Meera unmutes. "How much capacity do we have down there?" A long pause. "Ten per cent."

Go back thirteen minutes.

**Year 4. 80 million daily active users, growing fast towards 100 million.**

PulseStream runs in **Central India** (Pune), with a warm standby (a small spare copy that is running) in **South India**. Europe and the Americas are served from India through Front Door, which keeps copies of videos close to users.

Meera, the CTO, approved this design eighteen months ago: "Active-passive is enough. A region going down happens once in ten years."

It was a once-in-ten-years event. It happened on a Saturday.

**19:00 IST.** Rajesh, the CEO, starts the biggest Drop in PulseStream's history. It is Priya's limited-edition sneaker collection, released at the same moment all over the world. 40 million followers are counting down. Traffic is **9× a normal Saturday**.

**19:07.** Error rates in Central India start to rise. The problem is not the app. It is the platform. There is a network problem inside the Azure region (the report written afterwards calls it a fault in a regional networking component). Some services cannot reach each other. Storage calls time out. SQL connections drop.

**19:09.** Suresh, the SRE (site reliability engineering) lead, opens the incident call. "It is not us. The region is in bad shape."

**19:12.** Ritu, the network and edge engineer, checks Front Door. The health probes are failing for the Central India origin (the server that Front Door forwards to). So Front Door is already trying the South India origin. This is good news, for about thirty seconds.

**19:13.** South India has been running at **10% capacity** to save money: the warm standby. The autoscaler sees the flood of traffic and starts adding instances (server copies). But new instances take minutes to start, download their images and fill their caches. Users get **503s** (the "service not available" error).

**19:16.** The database is the real problem. PulseStream's main Azure SQL database uses a **failover group** (a setup that keeps a copy in another region). It has a Microsoft-managed failover policy and a **one-hour grace period** (waiting time).

The primary database is not fully dead. Most of the app just cannot reach it. So nothing fails over automatically.

Amit, who leads Core Platform, asks the question nobody wants to answer:

"Do we force the failover? The last replication lag (copy delay) we saw was about four seconds. If we force it, we lose those four seconds of writes. That includes Drop orders."

**19:19.** Meera decides: force the failover. The secondary database in South India becomes the primary. Orders flow again, slowly.

**19:41.** South India finally has enough instances. The Drop is still running, but with 34 bad minutes in the middle.

**21:30.** Central India recovers. Now the second disaster starts. During the confusion, a wrongly configured worker in Central India kept accepting "like" and "comment" writes.

It put them in a local queue held in a cache, and sent them all when the region came back. Nisha, the database engineer, finds **31,000 comments** written against post versions that no longer match.

She also finds like counts that went **backwards**, because two regions' totals replaced each other.

**Sunday, 10:00. The review.** Rajesh is direct: "Every big Drop is global now. I cannot tell 40 million fans 'please wait while the backup wakes up'."

Meera draws three boxes on the whiteboard: India, Europe, US. "Every region serves real users, all the time. If one dies, the others take its load. And we stop pretending that all data needs the same rules."

That is this chapter.

> **Production war story:** the region failing did not cause the 34-minute outage by itself. Regions do fail. The outage came from three decisions made in calm times. They were a standby that was mostly cold, a database failover policy that nobody had practised, and data that was never designed for two writers.

> **You design DR (disaster recovery) in calm times and test it in calm times, or you do not have it.**

## The core mechanism in plain English

First name the disaster. Then put two numbers on it. Only then choose what to buy.

> [!IMPORTANT]
> A disaster recovery plan that you have never practised is only a hope. Run drills.

### Failure domains: what exactly are you protecting against?

**In plain English:** before you buy protection, name the disaster. A crashed server, a burnt building and a whole region going dark need different answers, at very different prices. The most common mistake is paying for the biggest one before handling the small ones. A failure domain is the set of things that fail together.

Think of failures as **boxes inside boxes**. Each bigger box takes down everything inside it.

**The everyday analogy:** a block of flats.
- One flat's fuse blows (an instance).
- A whole floor loses power (a rack).
- A building floods (a zone).
- The main water pipe of the area bursts, and every building on the street has no water (a region).

But cloud regions also share hidden systems, such as regional networking, control planes (the management systems) and identity (sign-in). So a region can fail while every building is still standing. That is exactly what happened on Drop night.

```mermaid
flowchart TB
  subgraph GEO["Geography: e.g. India"]
    subgraph REG["Region: Central India"]
      subgraph AZ1["Availability zone 1"]
        subgraph FD["Fault domain / rack"]
          I["Instance / VM / pod"]
        end
      end
      AZ2["Availability zone 2"]
      AZ3["Availability zone 3"]
    end
    REG2["Region: South India"]
  end
  CLOUD["Whole cloud provider<br/>rare, but not zero"]
```

| Failure domain | What fails | How often (roughly) | Your protection |
|---|---|---|---|
| **Instance** | One VM, container or process | Daily, in a large system | Several instances + a load balancer (Chapter 2) |
| **Fault domain / rack** | One rack's power or network switch | Now and then | Spread instances across fault domains (scale sets, availability sets) |
| **Availability zone** | A whole data centre building or group | Rare | Zone-redundant services, instances in 3 zones |
| **Region** | Many zones at once, or a shared regional part | Rare but real | A second region, with tested failover |
| **Geography** | A legal or physical event affecting a country or area | Very rare | Regions in different geographies, and data residency rules (where data may be kept) |
| **Cloud provider** | A worldwide management or identity problem | Very rare | Usually accepted. Sometimes a reduced "static" mode, or a second provider for a tiny critical part. |

Zone-redundant means the service is spread over several zones.

> **Aha!** Availability zones are the **cheapest big win** for reliability. They protect against most physical failures. The delay between zones is small (usually a few milliseconds). Many teams jump to multi-region before their first region is zone-redundant. Do zones first. Regions are for failures that zones cannot save you from.

> **Boundary check:** zones and regions protect against **physical** failures. They do nothing for logical ones (mistakes in code or data). A bad deploy goes to every region. A wrong `DELETE` is copied to every copy within seconds. Replication is not backup. You still need point-in-time restore (go back to an earlier moment) and backups that replication cannot overwrite.

**Edge cases and exceptions:**

- **Zone numbers are per subscription.** "Zone 1" in one subscription may be a different building from "zone 1" in another. When two subscriptions must match (or must be kept apart on purpose), check how the zone numbers map to real buildings.
- **Not every region has zones, and not every service is zone-redundant.** Check both for each region you choose. Do it before the architecture review, not after.

> 🔗 **Deep dive:** Some parts stay in one region without you noticing (identity, DNS, key vaults, container registries). They are listed in [Azure Infrastructure · Ch 7 · Availability zones, BCDR and composite SLAs — The hidden regional dependencies](#az-bcdr/h-the-hidden-regional-dependencies).

### RPO and RTO: the two numbers that design everything

The business asks these two questions, not the engineers:

- **RPO (Recovery Point Objective):** "How much **data** can we accept losing?" It is measured in time: "the last 5 seconds of writes".
- **RTO (Recovery Time Objective):** "How long can we be **down**?" It is also measured in time: "back within 2 minutes".

"Lose data? Nothing, of course," says Rajesh. "And we're never down."

"The view counts, too?" asks Meera. "Then we pay for a number that nobody would miss."

Picture a timeline:

```text
   last good          disaster          service back
   replica sync        strikes             up
        |                 |                  |
--------o=================X==================o----> time
        |<----- RPO ----->|<------ RTO ----->|
         data written here   users can't use
         may be lost         the service here
```

- If you copy data **asynchronously** (in the background) every few seconds, your RPO is "a few seconds", **at best**. Under heavy load, the delay grows, and so does your real RPO.
- If you need to **build a new environment from nothing**, your RTO is hours.

An analogy: you are writing a book.
- **RPO** is how often you save. If you save every 10 minutes, a crash loses up to 10 minutes of writing.
- **RTO** is how long it takes to get a working laptop again. If a spare laptop is ready in a drawer, that is 5 minutes. If you must buy one and install everything again, that is a day.

But you choose when to save a book. With replication, the delay chooses for you. It grows when you are busiest. So your real RPO is worst exactly when a Drop is running.

#### Drop night, measured

Here is Saturday's order flow, compared with what the business would have asked for, if anyone had asked (targets illustrative):

| | Target | What actually happened |
|---|---|---|
| **RPO** for orders | Zero for confirmed orders | About 4 seconds of writes lost at the forced failover |
| **RTO** for the Drop | Under 2 minutes | 34 minutes from the first errors (19:07) to enough capacity (19:41) |
| Detection (noticing) | Under 1 minute | 2 minutes (19:09) |
| Decision to fail over data | A rule agreed in advance | 12 minutes of debate (19:07 to 19:19) |

Say the Drop was taking 1,500 orders a second (illustrative). Then four seconds is about 6,000 orders. Their payments may have gone through, but their order rows did not survive.

RTO is not only the time for machines to start. It is detection, plus decision, plus capacity, plus data. Drop night lost most of its time on the last three.

**Edge cases and exceptions:**

- **Data you can rebuild has a different RPO.** The search index or a trending list can be rebuilt from its source. So "lose all of it and rebuild in 20 minutes" may be fine, if you have practised the rebuild.
- **Damaged data needs a second RPO.** Replication copies a bad write at once. For "someone ran the wrong script", your RPO is how often you back up (or your point-in-time restore interval), not your replication lag.

> **Mini-challenge:** give an RPO and RTO for each: view counts on a video, "payment captured" records, the trending page, Raju's direct messages. Which one would you be happy to rebuild instead of replicating?

<details><summary>Answer</summary>

View counts: losing seconds to minutes is fine, RTO seconds. Payment captured: RPO zero (use an outbox, and check against the payment company's own records), RTO minutes. An outbox is a table where you save the message to send in the same step as the data.

Trending: rebuild it. RPO "all of it", RTO a few minutes while a backup list is shown. DMs: RPO a few seconds at most (people notice lost messages), RTO under a minute. Trending is the one to rebuild rather than replicate.

</details>

> **Watch out!** RPO and RTO are **per feature**, not per company. PulseStream can accept losing 30 seconds of "view counts", but **zero** seconds of "payment captured". Losing an hour of the trending page does not matter. Losing an hour of checkout matters a lot. If you ask "what is our RPO?" once for the whole platform, you make one of two mistakes. You pay for zero loss everywhere, or you accept loss where it is not acceptable.

### The DR ladder: five strategies from cheap to bulletproof

Picture five ways to have a spare kitchen for a restaurant:

1. **Backup & restore:** you keep the recipes in a safe. If the kitchen burns down, you rent a new building, buy equipment and start cooking. Cheap, and slow.
2. **Pilot light:** a second kitchen exists. The gas is connected and the fridge is full (data is replicated). But there are no cooks and the ovens are off. You switch on and hire staff when you need them.
3. **Warm standby:** the second kitchen is open with a couple of cooks doing small orders. You add cooks when the main kitchen fails.
4. **Active-passive (hot standby):** a second kitchen with all its staff, ready to take every order in minutes. But it takes no orders today.
5. **Active-active:** both kitchens take orders every day. If one closes, the other is already cooking and just gets busier.

But a spare kitchen does not change until you need it. A standby region slowly **drifts** (becomes out of date) while nobody is looking. Its secrets (passwords and keys) expire, its images get old, its quotas (limits) stay small and its runbook ages.

| Strategy | Typical RPO | Typical RTO | Cost | Complexity | Good for |
|---|---|---|---|---|---|
| **Backup & restore** | Hours (last backup) | Hours to days | Lowest | Low | Internal tools, archives, data that is not critical |
| **Pilot light** | Minutes (replicated data) | Tens of minutes to hours (deploy the servers) | Low | Medium | Systems that can be down for a short time but must not lose much data |
| **Warm standby** | Seconds to minutes | Minutes to tens of minutes (add servers) | Medium | Medium | Most business apps |
| **Active-passive (hot)** | Seconds (async copy) or zero (sync copy, if the delay allows) | Minutes (DNS/routing + data failover) | High (2× servers, half idle) | Medium-high | Systems where the data needs one writer |
| **Active-active** | Seconds or zero, depending on the data design | Seconds to a minute (traffic moves automatically) | Highest (2–3× servers running, plus replication) | Highest | Global products that must always be on and be fast |

Async means the copy happens in the background. Sync means the write waits until the copy is done. The numbers are typical ranges, not promises. **Your real RPO and RTO are whatever your last drill (practice run) measured.**

Here are the five levels placed by cost and recovery speed. The positions are opinions based on the table. Nothing is in the "fast and cheap" corner:

```mermaid
quadrantChart
  title The DR ladder, cost against recovery time
  x-axis Slow recovery --> Fast recovery
  y-axis Low cost --> High cost
  quadrant-1 Fast and expensive
  quadrant-2 Slow and expensive
  quadrant-3 Slow and cheap
  quadrant-4 Fast and cheap
  Backup and restore: [0.08, 0.08]
  Pilot light: [0.3, 0.24]
  Warm standby: [0.55, 0.45]
  Active-passive: [0.76, 0.7]
  Active-active: [0.93, 0.92]
```

> **Aha!** Notice that the table does not say **"active-active means zero data loss"**. It does not. Active-active means **no waiting for a standby to wake up**. Data loss depends only on how your data replicates. If two regions replicate asynchronously, an active-active system can still lose the last few seconds of writes in the region that died.

Drop night at each level, for the order flow (illustrative):

| If South India had been... | What 19:13 would have looked like |
|---|---|
| Pilot light | Data is there, no servers: an hour or more to deploy and scale |
| Warm standby at 10% (what PulseStream had) | 503s for 28 minutes while instances started |
| Active-passive, full size | Minutes, mostly spent on the database decision |
| Active-active | Front Door moves traffic in about a minute. Regions are already warm. |

> **Boundary check:** you also choose the level per feature. Using active-active for checkout does not mean the creator analytics dashboard needs it. And every level assumes the standby can **get** capacity. When a region fails, everyone else is adding servers in the same nearby regions at the same time.

> **Mini-challenge:** creators use the creator analytics dashboard to check yesterday's earnings. It reads from the data lake and a reporting database. Nobody minds if it is down for an hour. Which level, and what is the one thing you would still insist on?

<details><summary>Answer</summary>

Pilot light, or even backup and restore: replicated data, and an infrastructure-as-code setup (servers described in code) that you can run in the other region. Insist on a restore that you have **practised**. A cheap level is fine. An untested cheap level is only a hope written down.

</details>

### Global traffic routing: getting users to a healthy region

Before data, the simplest question: **how does Raju's phone in Pune know which region to talk to?** There are two families of answers.

**The everyday analogy:**
- DNS routing is a receptionist who tells you a room number on the phone. If the room changes, you still walk to the old one until you think of calling again. That waiting time is the TTL.
- Front Door is a helper at the building entrance who walks you to a working room every single time.

But if the helper is off sick, nobody gets in. That is why Front Door is also something your plan must cover.

#### Option 1: DNS-based routing (Azure Traffic Manager)

DNS is the internet's address book: it turns a name into an IP address.

**How it works, step by step:**

1. Raju's app asks DNS: "What is the IP for `api.pulsestream.example`?"
2. The DNS question reaches Traffic Manager.
3. Traffic Manager looks at its **routing method** and the **health** of each endpoint (address). It tests each region's `/healthz` page on a schedule.
4. It answers with the IP (or CNAME, another name) of the best healthy region.
5. Raju's phone **keeps that answer for the TTL** (time to live). Then it connects directly to that region. Traffic Manager is **not in the data path**: it only answers DNS questions.

Routing methods:

| Method | Picks | Use when |
|---|---|---|
| **Priority** | The healthy endpoint with the highest priority | Active-passive: "always India, South India only if India fails" |
| **Weighted** | Endpoints in proportion to weights | Canary (try a small share first) across regions, slow migration |
| **Performance** | The endpoint with the lowest network delay for the user's DNS resolver | Active-active, where speed matters |
| **Geographic** | Endpoint by the user's location (country/continent) | Data residency: EU users must go to EU |
| **Multivalue / Subnet** | Several healthy IPs / by the client's network range | Special cases |

A DNS resolver is the server that looks up names for the user.

**The catch: DNS caching (keeping old answers).** Say the TTL is 300 seconds. A phone that looked up the name one second before the region died will keep trying the dead region for up to five minutes. Worse, **some resolvers and apps ignore TTLs** and keep answers longer. Lower TTLs (30–60 seconds) help, but cause more DNS questions.

> **Mini-challenge:** Ritu practises a failover with Traffic Manager and a 30-second TTL. Phones move within a minute. But a partner company's .NET program keeps calling the dead region for twenty minutes. Its DNS resolver follows TTLs perfectly. What is keeping it there?

<details><summary>Answer</summary>

Connection pooling (reusing open connections). DNS is asked only when a **new** connection opens. A busy `HttpClient` keeps reusing its open connections to the old IP. Set `PooledConnectionLifetime` on the handler (a few minutes), so connections are replaced and DNS changes are noticed.

</details>

#### Option 2: anycast HTTP routing (Azure Front Door)

Anycast means many places share one IP address, and you reach the nearest one.

**How it works, step by step:**

1. `api.pulsestream.example` points to Front Door. Front Door's DNS answers with the address of a **nearby edge location** (a Front Door site close to the user). This is called unicast routing, used since May 2026. Before that, Front Door used one anycast address. Raju's phone connects to that edge, maybe in Mumbai, no matter which region is healthy.
2. The edge ends the TLS (secure) connection and looks at its **origin group**: the regions that can serve this request.
3. Front Door keeps **health-probing** every origin and measuring delay.
4. It forwards the request to the best healthy origin (by **priority**, then **weight**, then **latency**, which means delay).
5. If an origin fails its probes, Front Door stops sending traffic there. **No DNS change is needed**: the phone keeps talking to the same edge IP.

> **Watch out!** The heading keeps its old name. But now DNS chooses the edge from the location of the user or their resolver, instead of one anycast IP everywhere (check the current docs). The failover explanation in this section does not change: the client keeps talking to the same edge, and the edge picks a healthy origin.

```mermaid
flowchart TB
  U["Raju's phone<br/>Pune"] --> E["Nearest Front Door edge<br/>DNS-steered, unicast"]
  E --> HP{"Origin health<br/>and latency"}
  HP -->|"healthy, nearest"| IN["Central India origin"]
  HP -.->|"if India fails"| EU["West Europe origin"]
  HP -.->|"if both fail"| US["East US origin"]
```

| | DNS-based (Traffic Manager) | Edge HTTP (Front Door) |
|---|---|---|
| **Layer** | DNS only | Layer 7 (HTTP/HTTPS) proxy (a server in the middle) |
| **In the data path?** | No | Yes |
| **Failover speed** | Probe interval + allowed failures + **client DNS caching** | Probe interval + allowed failures. No client DNS change. |
| **Protocols** | Anything (TCP, UDP, HTTP) | HTTP/HTTPS (and WebSockets over HTTPS) |
| **Extras** | None | TLS at the edge, caching, WAF (web firewall), rules engine, Private Link to origins |
| **Hidden cost** | Clients stay stuck on dead regions because of caching | All traffic goes through it, so your system now depends heavily on it |
| **Best for** | Non-HTTP traffic, or as a backup layer | Public HTTP APIs and web apps |

> **Watch out!** Health probes must test **what matters**. A `/healthz` page may return 200 (OK) because the web server is up, while the database behind it cannot be reached. Then users are still sent into a broken region. Use a check that is "deep enough": can this region really serve a read and a write? But not too deep. If one slow shared service makes every region look unhealthy at once, you "fail over" to nowhere and cause a global outage.

#### How long does failover take, really?

These use the settings in the blueprint later in this chapter (roughly; each edge decides on its own):

| | Traffic Manager | Front Door |
|---|---|---|
| Probes | Every 10 s, 2 failures allowed, 5 s timeout | Every 30 s, healthy if 3 of the last 4 succeed |
| Detection | About 30 s | About 60 s (two failed probes) |
| Clients notice | Detection + up to the 30 s TTL, longer for clients that ignore it | Right after detection: no change on the client |
| Typical total | 1 to several minutes | About a minute |

**Edge cases and exceptions:**

- **Different views of health.** Each Front Door edge tests on its own. So during a partial failure, some edges send users to India while others have stopped. Expect mixed reports in the first minutes. The system is working as designed.
- **Everyone unhealthy.** If every origin in a group fails its probes, Front Door does not return an error to everyone. Instead, it sends traffic to all of them (check the current docs). So a health check that is "too deep" fails in a way you can see, not silently.

### Data in many regions: the speed of light is a law, not a guideline

Sending users to the right place is the easy part. Data is hard, because of physics.

Light in optical fibre (glass cable) travels at about **200,000 km per second**. That is about two-thirds of its speed in empty space. Cables do not run in straight lines, and routers add delay. Here are rough round-trip times (there and back) between Azure regions. They change, so measure your own:

| Path | Rough round trip |
|---|---|
| Two zones in the same region | ~1–2 ms |
| Central India ↔ South India | ~20–30 ms |
| Central India ↔ West Europe | ~110–140 ms |
| West Europe ↔ East US | ~70–90 ms |
| Central India ↔ East US | ~200+ ms |

These are example ranges, not Azure promises. Azure publishes measured delay numbers between regions. Check the current ones.

**Synchronous replication** means "do not confirm the write until the other region has it too". There is no data loss, but **every write pays the round trip**. A write from Pune that must also reach Virginia costs 200+ ms, every time.

Put that inside a checkout with five writes, and the user waits a full second just because of physics.

**Asynchronous replication** means "confirm here, and send to other regions in the background". Writes are fast. But if the region dies, anything not yet sent is lost. For example, 4 seconds of delay on Drop night were 4 seconds of orders. RPO = replication lag.

**The everyday analogy:**
- Synchronous replication is registered post. You do not tell the customer it is done until the signed receipt comes back from Virginia.
- Asynchronous replication is putting the letter in the postbox and saying "done" at once. It almost always arrives, unless the postbox itself burns down.

There are three designs for data in many regions:

```mermaid
flowchart TB
  subgraph A["1 · Single global writer"]
    A1["All writes go to one primary region"] --> A2["Other regions: read replicas"]
  end
  subgraph B["2 · Home region per user or tenant"]
    B1["Each user's data has one home region"] --> B2["Writes for that user go home<br/>other regions read copies"]
  end
  subgraph C["3 · Multi-writer"]
    C1["Any region accepts any write"] --> C2["Regions exchange writes<br/>and resolve conflicts"]
  end
```

| Shape | How it works | Pros | Cons | PulseStream uses it for |
|---|---|---|---|---|
| **Single global writer** | One region handles all writes | No conflicts, simple | Writes far from the primary are slow. Writes need a failover. | Payouts ledger (money records), Drop inventory (stock) |
| **Home region per user** ("partitioned by geography") | Raju's profile lives in India. A Berlin user's lives in Europe. | Writes are fast for most users. No conflicts for one record. | Users who travel get slower writes. Features across users need care. Moving a user's home is a migration. | Profiles, DMs (per conversation home), orders |
| **Multi-writer** | Every region writes locally and replicates | Fast writes everywhere, survives losing a region | **Conflicts**, and you must resolve them correctly | Likes, view counts, follows, comments |

> **Aha!** "Home region" is the key idea most active-active designs really use. The whole system is **active-active** (every region serves traffic). But each record has **a single writer** (one boss). Conflicts cannot happen by design, so you do not have to fix them later.

> **Boundary check:** home region removes conflicts. It does not remove physics.
> - Raju on holiday in Berlin still writes to India, at about 130 ms each time.
> - Anything shared between homes (a DM between Pune and Berlin, a comment on someone else's post) needs its own rule for which home owns it.
> - If a home region dies, those users' writes wait for a failover, just like single-writer.

**Edge cases and exceptions:**

- **Reading your own write from a replica.** Raju posts in India. His next read is served by Europe's copy, which is a few hundred milliseconds behind. His post is not there. For a short time after a user writes, send their reads to their home region. Or use session tokens that say "at least this version".
- **Changing home is a migration.** To move a user from India to the EU home, you copy the data, switch the writer and clean up. Follow residency rules while you do it. Do it as a planned job. Never do it on the spot just because they travelled.

> **Mini-challenge:** Raju in Pune starts a DM conversation with a fan in Berlin. Each user's profile has a home region. Which region should own the **conversation**, and what does the Berlin fan notice?

<details><summary>Answer</summary>

Give the conversation its own home, fixed when it is created (for example, the region of the person who started it: India). Every message is written there once, in order, with no conflicts. The Berlin fan pays one trip to another region for each send, a few hundred milliseconds at worst.

That is fine for chat. Reads can come from a local copy, so scrolling stays fast.

</details>

### Conflicts: when two regions disagree

With multi-writer data, this happens:

- **20:00:00.100** Raju (sent to India) edits his bio (profile text) to "Sneaker fan".
- **20:00:00.150** Raju's tablet (sent to Europe because of an unstable network) edits it to "Sneaker collector".
- Both regions accept the write. Both copy it. Now each region receives the other's version. **Which bio wins?**

**The everyday analogy:** two people who share a flat each keep a shopping list on their own fridge. Once a day they compare. "Milk" on one list and "no milk" on the other is a real argument. But if each one only keeps a **count of biscuits they have eaten**, joining them is easy. Nobody crosses out the other's marks, and the total is the sum. CRDTs turn arguments into counts like these. But no count can enforce "we only have one packet". Rules that must hold across all copies still need a single writer.

#### Strategy 1: last-write-wins (LWW)

Each write carries a timestamp (date and time). The newest timestamp wins. It is simple, and it is the default in many databases.

**Why it loses data:**
- One of the two writes is **thrown away without any warning**. For a bio, that is fine. For "add item to cart", it is not: one item disappears.
- **Clocks can be wrong** (Chapter 9). Say Europe's clock is 80 ms ahead of India's. Then Europe's *earlier* write can have a *later* timestamp, and it wins.
- For counters it is a disaster. India says `likes = 1,203`. Europe says `likes = 1,198`. LWW picks one, and **the other region's likes disappear**. That is exactly why PulseStream's like counts went backwards.

#### Strategy 2: application merge

Keep **both** versions, and let code (or a person) decide. "Join the two carts" is a perfectly good business rule. The result is correct, but you must write and test merge (joining) code for every type of record.

#### Strategy 3: CRDTs (conflict-free replicated data types)

A CRDT is a data structure with one special property. **Any two copies can always be merged, in any order, any number of times, and they all end up the same**. The regions do not need to talk first, and no update is lost. Maths guarantees that the copies converge (become equal).

The trick: do not store only "the answer". Store **enough information to build the answer again from any mix of updates**.

**G-Counter (grow-only counter): the like counter that never goes backwards.**

Instead of one number, each region keeps **its own slot**:

```text
India's copy:   { India: 1,203, Europe: 410, US: 0 }
Europe's copy:  { India: 1,190, Europe: 415, US: 0 }

Merge rule: for each region's slot, take the MAX.
Merged:         { India: 1,203, Europe: 415, US: 0 }
Value = sum of slots = 1,618
```

Each region only ever **adds to its own slot**. Merge takes the larger number (max) for each slot. This is safe, because a slot only ever grows. You can merge in any order, merge twice, or merge old copies: the answer always ends up the same.

> **Mini-challenge:** Amit's first `Merge` method **adds** the other copy's slot to its own, instead of taking the max: `_slots[region] += count`. Tests with one merge pass. What happens in production, where copies send their state again every few seconds?

<details><summary>Answer</summary>

Every repeated merge adds the same likes again. So counts climb although nobody likes anything: 1,203 becomes 2,406, then 3,609. Max is safe because it is **idempotent**: merging the same copy twice changes nothing. Sum is not, and replication always sends some data more than once.

</details>

Last-write-wins and a G-Counter, side by side:

```mermaid
flowchart TB
  subgraph LWWBOX["One number, last write wins"]
    I1["India: likes = 1,203"] --> PICK["Keep the later timestamp"]
    E1["Europe: likes = 1,198"] --> PICK
    PICK --> LOST["One region's likes vanish<br/>the count can go backwards"]
  end
  subgraph GCBOX["G-Counter, one slot per region"]
    I2["India's copy<br/>India 1,203, Europe 410"] --> MAX["Take the max per slot"]
    E2["Europe's copy<br/>India 1,190, Europe 415"] --> MAX
    MAX --> SUM["India 1,203, Europe 415<br/>value 1,618, never backwards"]
  end
```

**PN-Counter (positive-negative counter): likes *and* unlikes.** It uses two G-Counters, one for adds (P) and one for removes (N). Value = sum(P) − sum(N).

**LWW-Register: a single value with a timestamp.** It is last-write-wins with a strict rule: merge keeps the value with the highest (timestamp, region-id) pair. The region id decides ties, always in the same way. It still loses data by design.

So use it only for fields where "newest value wins", like a bio or a profile picture URL.

**OR-Set (observed-remove set): followers, saved items, cart contents.** A plain set breaks when one region adds "item X" while another removes it at the same time. An OR-Set gives every **add** a unique id (a tag). A **remove** only removes the tags it has **seen**. So:
- India adds sneaker X (tag `a1`).
- Europe, which has seen `a1`, removes X (removes tag `a1`).
- At the same moment, US adds X again (tag `c7`).
- Merge: tag `a1` is removed, tag `c7` is there → **X is in the set**. An add made at the same time beats a remove that did not know about it. That is usually what users expect ("I just added it!").

The same three steps as a sequence:

```mermaid
sequenceDiagram
  participant IN as India
  participant EU as Europe
  participant US as US
  IN->>IN: Add sneaker X with tag a1
  IN->>EU: Replicate the add of a1
  EU->>EU: Remove X, which removes tag a1 only
  US->>US: At the same moment, add X again with tag c7
  EU->>US: Replicate the removal of a1
  US->>EU: Replicate the add of c7
  Note over IN,US: After merging, a1 is gone and c7 remains, so X is in the set
```

| CRDT | Stores | Merge rule | PulseStream use |
|---|---|---|---|
| **G-Counter** | One count per region | Max per region. Value = sum. | Views, likes (no unlike) |
| **PN-Counter** | Two G-Counters | Merge each one. Value = P − N. | Likes with unlike, follower counts |
| **LWW-Register** | Value + (timestamp, region) | Keep the highest pair | Bio, display name, avatar (profile picture) |
| **OR-Set** | Items with unique add-tags, plus the removes seen | Join all adds. Apply only removes that were seen. | Follows, wishlists, cart contents |
| **Multi-value register** | All values written at the same time | Keep all, let the app choose | "Which shipping address?" conflicts |

> **Aha!** Azure Managed Redis has **active geo-replication** (copying in both directions between regions, based on Redis Enterprise's active-active technology). Inside, it uses CRDTs for data types like counters and sets. When you `INCR` (add one to) a counter in two regions at once, both additions survive. That is this section, running as a ready-made service.

#### Version vectors: knowing whether two versions conflict at all

How does a region know if two versions were made **at the same time** (a real conflict), or if one is simply **newer**? It uses a **version vector**: each version carries, for every region, a count of the updates it has seen from that region.

```text
Version A: { India: 3, Europe: 1 }
Version B: { India: 3, Europe: 2 }
  -> B has seen everything A has, plus more.
     B is newer. No conflict.

Version C: { India: 4, Europe: 1 }
Version D: { India: 3, Europe: 2 }
  -> each has seen something the other hasn't.
     CONCURRENT. Conflict!
```

Rule: if every number in X is ≥ the matching number in Y, then X **descends from** Y (X was built on top of Y). If neither descends from the other, they were made at the same time and must be resolved. Amazon's Dynamo paper made this idea popular for shopping carts.

> **Boundary check:** CRDTs guarantee that copies **agree**. They do not guarantee that the answer makes business sense. An OR-Set can bring back an item that a user removed on another device. A PN-Counter can show less than zero for a moment, if an unlike arrives before its like. Choose the type whose surprises your users can accept.

**Edge cases and exceptions:**

- **Tombstones grow.** A tombstone is a record that something was removed. OR-Sets remember removed tags, so late messages cannot bring them back. Clean them up from time to time, after every region has seen the removal. If you do not, a long-used follow list grows for ever.
- **Count versus membership.** A PN-Counter gives the **total** likes. Whether Raju likes a post right now is a separate record per user. Keep both, or he can "like" twice from two devices.
- **Clocks in LWW.** Even with a region id to decide ties, a fast clock wins every argument. Use hybrid logical clocks (clock time plus a counter) for timestamps ([Chapter 9](#sd-coordination/h-part-e-clocks-you-can-t-trust)).

### Data residency and sovereignty

Some data **must not leave a geography** (a country or area). Several things can limit where data is kept. These are EU personal data under GDPR (the EU privacy law, with rules on transfers), Indian personal data under India's DPDP Act, and contracts with large customers.

Ask your legal team. The rules change, and they depend on the data and the contract.

What this means for the design: **"copy everything everywhere" may be illegal**. PulseStream keeps each user's personal data in a **home geography** (India, EU, US). Only data that is not personal, or has had identities properly removed (public video files, total counts), is copied worldwide. For example, the profile of a Berlin fan stays in the EU, but Priya's public video goes everywhere.

Geographic routing (Traffic Manager's geographic method, or Front Door rules) makes sure an EU user's writes are stored in the EU.

> **Boundary check:** residency rules cover **every** copy, not only the main database. That includes backups, logs, monitoring data, search indexes, caches, support tools and the data lake for analytics. The usual leak is not the database. It is a central log store in India quietly collecting EU users' email addresses, or an edge cache holding a personal page.

### Keep data local and share only what is needed

**Process locally, share aggregates.** Some laws require certain personal or payment data to be stored and processed inside one country. Sending each request abroad breaks the law or the time limit. Note what the law limits: which data may leave. It may still allow knowledge to arrive. So run the service and its data in the country. Send in summaries made elsewhere, such as a risk score for a shop or a count of fraud attempts, which carry no raw local records. Send out only what legal review allows, often totals with a minimum group size. Ask for that review for every data flow in every country, because rules differ, and even a total can identify a person. Check logs, backups and support tools too, since copies hide there.

**Replicate selectively.** Copying everything to every region means paying to store and write it everywhere. In Cosmos DB, the throughput you buy is reserved in each region, and storage is billed in each. For illustration, if most comments on a creator's post are read only in her own country, most remote copies serve nobody.

So give data a home region, where it is written and kept. Copy widely only what is read widely, such as popular videos through the edge cache, or a small global list that says where each user lives. Fetch rare remote items on demand and accept the extra delay. To decide, join view logs to the place where content was made, and measure the share of reads that come from elsewhere. Split the bill by region to see the saving.

### Failover and failback: runbooks, split brain, and who presses the button

**Failover** is moving traffic and the right to write away from a broken region. **Failback** is moving them back. Both need runbooks: step-by-step, practised, boring documents.

**The split-brain trap.** In active-passive, the worst result is not "both regions are down". It is **"both regions think they are primary"**. Say India is only *partly* broken, and you promote (make primary) South India while India still accepts some writes.

Now you have two writers for data that allows only one. That is how you get the 31,000 broken comments.

How to avoid it:
1. **One source of truth for "who is primary"**: one setting that both the routing layer and the database follow. Not two separate switches pressed by two people.
2. **Fence the old primary**: before you promote the new one, block the old one. Remove it from routing, take away its write access, or stop its writers. For example, if India's order workers lose their identities, they can't write any more, even if they are still running. Fencing comes before promotion.
3. **A witness or quorum in a third location** for automatic decisions. A witness is an outside judge, and a quorum is a majority. This stops two regions that cannot see each other from both declaring themselves primary.

**The everyday analogy:** pilots who hand over control of a plane say it aloud. "You have control." "I have control." Only then does the first pilot let go. Split brain is two pilots both flying. Fencing means the first pilot's hands are clearly off the controls **before** the second takes them. But in a regional outage you often **cannot reach** the old primary to tell it to let go. So fencing must work without its help.

**Edge cases and exceptions:**

- **Fencing a region you cannot reach.** You cannot scale to zero what you cannot reach. Fence with something the old region must check and cannot fake. Remove its workers' identities in Microsoft Entra ID (a global sign-in service). Or make writers renew a short lease (a time-limited permission) from the new primary.
- **Buffers that send later.** The 31,000 bad comments came from a worker that stored writes locally and sent them after recovery. Anything that stores writes while offline must include the version it was based on. Then old writes are rejected, not applied.

**Who decides to fail over?**

| Approach | Pros | Cons | Use for |
|---|---|---|---|
| **Fully automatic** | Fastest RTO | False alarms: an unstable probe can cause a failover that was not needed, with data loss | Stateless parts (they store no data), active-active routing |
| **Automatic detection, human decision** ("big red button") | People compare data loss with downtime | Slower: someone must be awake, reachable and allowed to decide | Database writer failover, anything with a risk of data loss |
| **Fully manual** | Total control | Slow, easy to make mistakes under stress | Rare, complex failovers across many systems |

PulseStream's rule after the incident: **routing fails over automatically. Data with a risk of loss fails over when a person decides, within a time limit agreed in advance.** The rule says: "Say the primary is unreachable for 5 minutes and Azure confirms a regional incident. Then the on-call incident commander (the person in charge) forces failover. No need to ask Meera."

**Failback** is usually harder than failover:
- The old primary has data that the new primary does not have (the last writes that were not copied). The new primary has everything written since.
- You must **reconcile** (compare and fix) first, then reverse the replication, then move back in a calm, planned time slot.
- Many teams simply **do not fail back**. The new region stays primary until a planned migration.

#### Drop night, replayed with the new runbook

| Time | What happens (illustrative) |
|---|---|
| 19:07 | Central India starts failing |
| 19:08 | Front Door marks India origins unhealthy. Traffic moves to Europe and US, which are already running at about 60%. |
| 19:09 | Suresh opens the incident call. Drops pause automatically while the inventory writer is checked. |
| 19:10 | Fence: India's order workers lose their identities |
| 19:12 | SQL primary unreachable for 5 minutes: the incident commander forces failover, with no debate |
| 19:14 | Drops start again. Reconciliation starts from the outbox and the payment company's records. |

There are seven minutes of paused Drops instead of 34 minutes of errors, and nobody had to ask Meera.

> **Mini-challenge:** India recovers at 21:30. Amit wants to move the orders database back at once, "so Indian users get fast responses again before the evening peak". What must happen first, and when would you do it?

<details><summary>Answer</summary>

Reconcile first. The forced failover lost about 4 seconds of writes that may still be only in India's old copy. Europe has hours of new writes.

Recover or rebuild the lost orders from the outbox and payment records. Let India join again as a secondary and catch up. Then do a **planned** failover (no data loss) in a quiet time slot.

Do not do it before the evening peak: an extra 100 ms costs much less than a second incident.

</details>

### DR drills and game days

A DR plan that has not been practised is only a **hope written down**. Practise like a fire drill:

1. **Tabletop exercise** (every three months): go through the runbook on paper. "India is gone. What is step 1?" You find missing permissions and old steps. For example, step 3 needs a right that only Amit has, and Amit is on holiday.
2. **Component drills** (monthly): fail over one database, one cache, or one region's routing. Do it first in a staging (test) environment, then in production during quiet hours.
3. **Region evacuation game day** (twice a year): move real production traffic out of a region on purpose. Measure the real RTO and RPO.
4. **Chaos experiments**: cause failures on purpose (Azure Chaos Studio), such as zone outages, slow networks and failing services. Confirm that the system fails in the way you designed.

> **Boundary check:** a drill proves only the path you practised, with the load you practised with. Moving traffic on a Tuesday morning at 20% load says little about a Saturday Drop at 9×. Before every production drill, write down when you will stop it. Keep a stop button for every chaos experiment.

> **Try this yourself:** write down, without looking, the exact commands to fail over your most important database to another region. Who has permission to run them? Where is the runbook? When was it last used? If any answer is "I am not sure", that is your work for the next sprint.

### A cold second region is not ready

Moving traffic to another region takes a minute or two. That's only half of a failover. The second region must also carry the load at once, and a region that slept can't.

Think of a car that stood in a garage for a year. You have a second car, but the battery is flat on the day you need it.

These things are often cold:

| Cold part | What happens in the first minutes |
|---|---|
| Caches | Every request goes to the database |
| Number of instances | Two run, thirty are needed, and new ones take time |
| Connections | Thousands are opened together |
| Program code | The first calls are slow while the runtime prepares |
| Quota | The region may not allow you thirty instances at all |

The cache is the largest surprise. If 90% of requests normally end there, an empty cache sends **ten times** as many to the database.

If your promise is short, such as a payment within ten seconds, choose one of these ways:

1. **Let the second region work every day.** Send it a real share of traffic, for example 10%. Then you know that it works, and its caches are warm.
2. **Keep it warm without users.** Run enough instances, and copy the most used keys all the time.
3. **Let the load in slowly**, and refuse the rest politely, if your business can live with that.

Small independent cells are a third design. Each one serves a part of the customers and is always warm. If one fails, only its customers must move, and the other cells need a little free room each.

Test it at a busy hour, with a clock. Count from the failure until the promise holds again, not until the traffic has moved.

The mistake people make is to test the failover at night. With little traffic, a cold region looks fine.

### Questions to ask before you add a region

A request like "we need it in a second country, and both sides active" already names a design. Don't draw it yet. First find the problem behind it, because different problems need very different work.

Think of someone who asks for a second kitchen. They may want hot food for a far-off table, or a backup if the cooker fails.

This table shows three common reasons and the smallest first step for each.

| The real problem | Ask | Smallest first step |
|---|---|---|
| Pages feel slow there | Which screens, and how slow, measured how? | Cache and edge delivery, then read copies nearby |
| Fear of an outage | What does one hour without the system cost? How much data may be lost? | A tested standby that matches those targets |
| A law or a contract | Which data, and what exactly must stay where? | Keep that data in the country, and ask legal to confirm |

Then ask about writes. Which records must really be changed in both regions? If two places change the same record, someone must decide who wins. Rules such as "never sell more than we have" get much harder.

Ask about the price too. You pay for more running resources and data transfer. Every release, schema change and incident now involves two places. Ask who will be on call, and who will practise the switch.

For illustration, PulseStream hears that viewers in a new market complain about slow video. A check shows that most waiting is for files that an edge cache can serve. That step costs far less than two active regions.

Offer the steps as a ladder, and say what would move you up a rung. The mistake is to argue for or against "active-active" before anyone has said what must get better.

## Trade-offs and alternatives

Faster recovery costs more money and adds complexity. So choose for each feature, not once for the whole company.

### Choosing a DR strategy

| | Backup & restore | Pilot light | Warm standby | Active-passive | Active-active |
|---|---|---|---|---|---|
| **Why** | Cheapest protection against losing everything | Data is safe, servers start when needed | Faster recovery, moderate cost | Fast recovery with single-writer data | No standby to wake, and users get faster responses |
| **When to use** | Systems that are not critical. Also the last safety net for everything. | Internal systems where a long RTO is fine | Most everyday business apps | Systems whose data must have one writer | Global products, always on, used directly by users |
| **When NOT to use** | Anything that needs an RTO of less than hours | User products with a strict RTO | Global products with sudden traffic jumps | When the standby cannot take the full load at once | When the team cannot handle conflict design or the extra cost |
| **Advantages** | Simple, cheap, also protects against damaged and deleted data | Low cost, little data loss | Good balance | Simple data design | Best RTO. Less delay for users worldwide. |
| **Disadvantages** | Very slow recovery | Slow to add servers | Time needed to add servers during a crisis | You pay for unused servers. Failover has risk. | Complex data design. Highest cost. |
| **Hidden costs** | Restores that fail because nobody tested them | Images, quotas and secrets missing in the standby region | Quota limits: the region cannot grow when everyone else is failing over too | A standby that is never used becomes out of date | Data transfer between regions, replication, fixing conflicts, double on-call |

> **Watch out!** **Quota and capacity during a regional outage.** When a whole region fails, *many* customers move to the nearby regions at the same moment. If your plan is "add servers when needed", you compete for them at the worst possible time. For critical parts, keep enough capacity **already running**. Or use reservations or capacity guarantees where your services support them.

### Choosing routing

| | DNS (Traffic Manager) | Edge L7 (Front Door) |
|---|---|---|
| **Why** | Works with any protocol, not in the data path | Fast failover without DNS changes, extra edge features |
| **When to use** | TCP/UDP services, multi-CDN (several content delivery networks), as a second layer | Public HTTP APIs, web apps, streaming over HTTPS |
| **When NOT to use** | When HTTP clients need failover in seconds | Protocols that are not HTTP |
| **Advantages** | Simple, cheap, no single server in the middle of the path | Checks health for each request, TLS at edge, WAF, caching |
| **Disadvantages** | DNS caching delays failover | Your whole system depends on it |
| **Hidden costs** | Clients and resolvers that ignore TTLs | Front Door itself needs a backup plan (some teams keep Traffic Manager as a fallback) |

"So which one do we take?" asks Amit.

"Front Door for the app," says Ritu. "And Traffic Manager behind it, for the day when Front Door is the problem."

### Choosing a multi-region data shape

| | Single writer | Home region | Multi-writer + CRDT/merge |
|---|---|---|---|
| **Why** | No conflicts, strongest consistency (everyone sees the same data) | Local writes, no conflicts for one record | Local writes for everything |
| **When to use** | Money, stock, anything that must never happen twice | Data owned by one user | Counters, sets, shared or social data |
| **When NOT to use** | Global writes where speed matters | Records shared by many (a celebrity's post edited by many) | Rules that must always be true, like "stock ≥ 0" or "balance ≥ 0" |
| **Advantages** | Easy to understand | The best of both for most apps | Survives anything, fast everywhere |
| **Disadvantages** | Slow writes far from the primary. Needs failover. | Travellers, and moving a user's home | Only some data types merge cleanly |
| **Hidden costs** | The failover decision itself | Routing logic, moving users between homes | Testing conflict cases, explaining strange results to users |

> **Aha!** Multi-writer cannot protect one thing: a **global constraint** (a limit for the whole world), such as "we only have 10,000 pairs of sneakers". Two regions each selling "the last pair" is a conflict that no CRDT can undo. One pair of shoes cannot go to two people. That is why PulseStream's **Drop inventory stays single-writer** (or is split into a share for each region, covered in [Case study 2](#sd-case-flash-sale)).

## The Azure blueprint and code

PulseStream didn't jump to three regions. It took one step, learned from it, and took the next.

> [!WARNING]
> Last-writer-wins conflict handling drops one of two writes made at the same time. Don't use it for data you can't lose.

### PulseStream's journey: two regions, then three

**Stage 1 (after the incident): two regions, both active for reads, and a home region for writes.**

```mermaid
flowchart TB
  U["Users worldwide"] --> FD["Azure Front Door Premium<br/>global edge, WAF, caching"]
  FD --> IN["Central India<br/>zone-redundant app tier"]
  FD --> EU["West Europe<br/>zone-redundant app tier"]
  subgraph DATA["Data layer"]
    CDB["Cosmos DB<br/>multi-region writes<br/>likes, follows, comments"]
    SQL["Azure SQL failover group<br/>orders, payouts: single writer"]
    RED["Azure Managed Redis<br/>active geo-replication"]
    BLOB["Storage RA-GZRS<br/>video files"]
  end
  IN --> DATA
  EU --> DATA
```

**Stage 2 (100M DAU, daily active users): three regions, every region live.**

```mermaid
flowchart TB
  FD["Front Door Premium<br/>priority + latency routing"] --> IN["Central India"]
  FD --> EU["West Europe"]
  FD --> US["East US"]
  IN <-->|"Cosmos DB multi-region writes"| EU
  EU <-->|"Cosmos DB multi-region writes"| US
  US <-->|"Cosmos DB multi-region writes"| IN
  IN -.->|"SQL geo-replication<br/>orders homed per geography"| EU
  EU -.->|"SQL geo-replication"| US
  TM["Traffic Manager<br/>fallback DNS layer"] -.-> IN
```

**Per-feature consistency choices:**

| Feature | Data shape | Store | Conflict handling | RPO target | RTO target |
|---|---|---|---|---|---|
| Video files | Copied objects | Blob Storage RA-GZRS + Front Door cache | None (files never change) | Minutes (can upload again) | Seconds (served from cache/edge) |
| Likes, views | Multi-writer counters | Cosmos DB / Managed Redis | CRDT-style counters | Seconds | Seconds |
| Follows, wishlists | Multi-writer sets | Cosmos DB | OR-Set style merge (custom resolver) | Seconds | Seconds |
| Comments | Multi-writer, append-only (only add) | Cosmos DB | Only adds, so no overwrite conflicts. Edits use LWW. | Seconds | Seconds |
| Profiles | Home region | Cosmos DB partitioned (split) by user | LWW for rare edits from two regions | Seconds | Under a minute |
| DMs | Home region per conversation | Cosmos DB | Single writer per conversation | Seconds | Under a minute |
| Orders | Home geography | Azure SQL per geography + failover group | Single writer | ~Zero for confirmed orders (outbox + idempotency) | Minutes |
| Drop inventory | Single global writer, a share per region | Azure SQL / Cosmos DB strong in one region | No multi-writer allowed | Zero | Minutes (Drops pause during failover) |
| Creator payouts ledger | Single writer | Azure SQL failover group | None (a person decides failover) | Zero loss accepted → reconcile | Hours are acceptable |
| Sessions | Stateless tokens (nothing stored on the server) | None (JWT) + Redis for revocation list | N/A | N/A | Seconds |

A JWT is a signed token that the app carries. A revocation list is the list of cancelled tokens.

"Ten rows?" asks Rajesh. "I had one question: are we safe now?"

"Read the row with the likes, then the row with the orders," says Nisha. "We may lose some seconds of likes. We may not lose a confirmed order. That's why there is no single answer."

> **Why Cosmos DB for likes, and not Azure SQL?** Raju's like should be saved near India, and a like from Berlin near Berlin. An Azure SQL failover group has one place for writes, so half of the world would wait for the other half. Cosmos DB can take writes in several regions. The price is a rule for conflicts. **I'd change when** the data is money or stock. There, one writer is right. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

### Azure building blocks

| Need | Azure service | Key settings |
|---|---|---|
| Survive losing a data centre | **Availability zones** | Zone-redundant SKUs (product versions) for App Service, Container Apps environments, AKS node pools, SQL, Cosmos DB, Redis, Storage (ZRS/GZRS) |
| Global HTTP routing | **Front Door Standard/Premium** | Origin groups, priority/weight, health probe path and interval, Private Link origins |
| DNS-level routing | **Traffic Manager** | Priority/performance/geographic, probe interval, TTL |
| Multi-writer data | **Cosmos DB** with multi-region writes | Regions list, conflict resolution policy per container, consistency level, preferred regions in the SDK |
| Relational database DR | **Azure SQL failover groups** / active geo-replication | Read-write and read-only listeners (addresses), failover policy, grace period |
| Cache in many regions | **Azure Managed Redis** active geo-replication | Linked caches in each region. CRDT-based merge for supported types. |
| File (object) storage | **Storage** GRS / RA-GRS / GZRS / RA-GZRS | Read access to the secondary. You can start the failover yourself (customer-managed). |
| Messaging | **Service Bus Geo-Replication** (Premium) / Geo-DR | See [Chapter 11 of Messaging](#messaging-operations) |
| VMs | **Azure Site Recovery** | Replication policy, recovery plans, test failovers |
| Practice | **Azure Chaos Studio** | Zone down, network delay, VM shutdown, failures in services you depend on |

**Paired regions.** Many Azure regions have a **paired region** in the same geography (Central India pairs with South India). Pairs get platform updates one after the other, so both are not updated at once. They are also the default target for geo-redundant storage (copies in another region).

"South India is our pair," says Amit. "So it's ready for us?"

"A pair gets its updates at another time," says Ritu. "It doesn't get our servers. Those we must run ourselves."

But **newer regions may not have a pair**. And for active-active, you choose your own regions anyway. Check the current region list.

### Front Door: origin group with health probes

```bicep
// Shape only: check property names against the current API version.
resource originGroup 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = {
  parent: frontDoorProfile
  name: 'api-regions'
  properties: {
    loadBalancingSettings: {
      sampleSize: 4                     // recent probes considered
      successfulSamplesRequired: 3      // healthy if 3 of 4 succeed
      additionalLatencyInMilliseconds: 50 // origins within 50 ms of the fastest share traffic
    }
    healthProbeSettings: {
      probePath: '/healthz/ready'       // checks DB + cache reachability, not just "process up"
      probeRequestType: 'GET'
      probeProtocol: 'Https'
      probeIntervalInSeconds: 30
    }
    sessionAffinityState: 'Disabled'    // stateless tier
  }
}

resource originIndia 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  parent: originGroup
  name: 'central-india'
  properties: {
    hostName: 'api-in.pulsestream.internal.example'
    priority: 1
    weight: 1000
    enabledState: 'Enabled'
  }
}
// Repeat for west-europe and east-us with the same priority for active-active,
// or priority 2 / 3 for active-passive.
```

### Traffic Manager as a fallback layer

```bicep
resource tm 'Microsoft.Network/trafficmanagerprofiles@2022-04-01' = {
  name: 'tm-pulsestream-api'
  location: 'global'
  properties: {
    trafficRoutingMethod: 'Priority'
    dnsConfig: { relativeName: 'pulsestream-api', ttl: 30 }   // low TTL = faster DNS failover
    monitorConfig: {
      protocol: 'HTTPS'
      port: 443
      path: '/healthz/ready'
      intervalInSeconds: 10
      toleratedNumberOfFailures: 2
      timeoutInSeconds: 5
    }
  }
}
```

### Cosmos DB: multi-region writes and conflict resolution

```bicep
// Shape only.
resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: 'cosmos-pulsestream'
  location: 'centralindia'
  properties: {
    databaseAccountOfferType: 'Standard'
    enableMultipleWriteLocations: true
    consistencyPolicy: { defaultConsistencyLevel: 'Session' } // strong isn't available with multi-region writes
    locations: [
      { locationName: 'centralindia', failoverPriority: 0, isZoneRedundant: true }
      { locationName: 'westeurope',   failoverPriority: 1, isZoneRedundant: true }
      { locationName: 'eastus',       failoverPriority: 2, isZoneRedundant: true }
    ]
  }
}

resource comments 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = {
  parent: socialDb
  name: 'comments'
  properties: {
    resource: {
      id: 'comments'
      partitionKey: { paths: ['/postId'], kind: 'Hash' }
      conflictResolutionPolicy: {
        mode: 'LastWriterWins'
        conflictResolutionPath: '/_ts'   // or your own numeric field
      }
    }
  }
}

resource follows 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = {
  parent: socialDb
  name: 'follows'
  properties: {
    resource: {
      id: 'follows'
      partitionKey: { paths: ['/userId'], kind: 'Hash' }
      conflictResolutionPolicy: {
        mode: 'Custom'          // no procedure: conflicts go to the conflicts feed for your code to merge
      }
    }
  }
}
```

Cosmos DB gives you three ways to handle conflicts when many regions write:
1. **Last writer wins** on `_ts` (the timestamp) or a number field you choose (default).
2. **Custom with a merge stored procedure** (code kept inside the database): the database runs your procedure to merge.
3. **Custom without a procedure**: conflicts go into a **conflicts feed** (a list). A background worker reads and resolves them.

"The first one is the default," says Amit. "So we don't have to do anything?"

"For a bio, that's fine," says Nisha. "For follows, it throws one of them away and tells nobody. They go to the conflicts feed."

**Edge cases and exceptions:**

- **`_ts` is in seconds.** Two edits in the same second tie on `_ts`. Where that matters, decide using your own number field, such as a hybrid logical clock value (check the docs for how ties are decided).
- **A conflicts feed nobody reads.** With custom mode and no procedure, unresolved conflicts just wait. Set an alert when the feed piles up, like for any queue.
- **Session consistency is per client.** Session consistency means a user sees their own writes while they keep the same session token. Front Door may send Raju's next request to another region. That server does not have his session token, so he may not see his own write. Keep a user's requests in one region where you can, or pass the token along.

What happens to one conflict under each policy:

```mermaid
flowchart TB
  W1["Write in Central India"] --> CF{"The same item written in two regions<br/>a conflict is detected"}
  W2["Write in West Europe"] --> CF
  CF -->|"Last writer wins, the default"| LWW["Highest _ts or chosen numeric field wins<br/>the other write is discarded<br/>the comments container"]
  CF -->|"Custom with a merge procedure"| SPROC["The database runs your<br/>stored procedure to merge"]
  CF -->|"Custom without a procedure"| FEED["Conflicts feed<br/>the follows container"]
  FEED --> WK["Background worker<br/>reads and resolves"]
```

The app connects with a list of **preferred regions**. So each server reads and writes in its nearest region, and fails over automatically:

```csharp
// Shape only: check names against the Microsoft.Azure.Cosmos version you install.
var client = new CosmosClient(
    accountEndpoint: "https://cosmos-pulsestream.documents.azure.com:443/",
    tokenCredential: new DefaultAzureCredential(),
    clientOptions: new CosmosClientOptions
    {
        // The region this instance runs in first, then the fallbacks.
        ApplicationPreferredRegions = new List<string>
        {
            Regions.CentralIndia, Regions.WestEurope, Regions.EastUS
        },
        ConsistencyLevel = ConsistencyLevel.Session
    });
```

### A G-Counter in C#

The algorithm in plain English:
1. Keep a map (a lookup table): region → count.
2. **Increment**: only ever add to **your own region's** slot.
3. **Value**: add up all slots.
4. **Merge** with another copy: for every region, keep the **larger** of the two counts.

```csharp
// A grow-only counter CRDT. Shape only: a teaching example, not a library.
public sealed class GCounter
{
    private readonly Dictionary<string, long> _slots = new();
    private readonly string _myRegion;

    public GCounter(string myRegion) => _myRegion = myRegion;

    public void Increment(long by = 1)
    {
        if (by < 0) throw new ArgumentException("A G-Counter only grows.");
        _slots[_myRegion] = _slots.GetValueOrDefault(_myRegion) + by;
    }

    public long Value => _slots.Values.Sum();

    // Commutative, associative and idempotent: merge in any order, any number of times.
    public void Merge(IReadOnlyDictionary<string, long> other)
    {
        foreach (var (region, count) in other)
            _slots[region] = Math.Max(_slots.GetValueOrDefault(region), count);
    }

    public IReadOnlyDictionary<string, long> Snapshot() => new Dictionary<string, long>(_slots);
}

// A PN-Counter is two G-Counters: likes (P) and unlikes (N).
public sealed class PNCounter
{
    private readonly GCounter _p, _n;
    public PNCounter(string region) { _p = new(region); _n = new(region); }
    public void Like() => _p.Increment();
    public void Unlike() => _n.Increment();
    public long Value => _p.Value - _n.Value;
    public void Merge(PNCounter other) { _p.Merge(other._p.Snapshot()); _n.Merge(other._n.Snapshot()); }
}
```

> **Try this yourself:** create three `GCounter`s for India, Europe and US. Add to each one a different number of times. Merge them in every possible order (India←Europe then ←US, US←India then ←Europe…), including merging the same copy twice. Every final value should be the same. That is the "conflict-free" promise, and you can see it yourself.

### A version-vector comparison

```csharp
public enum Ordering { Before, After, Equal, Concurrent }

public static Ordering Compare(IReadOnlyDictionary<string, long> a, IReadOnlyDictionary<string, long> b)
{
    bool aAhead = false, bAhead = false;
    foreach (var region in a.Keys.Union(b.Keys))
    {
        long x = a.GetValueOrDefault(region), y = b.GetValueOrDefault(region);
        if (x > y) aAhead = true;
        if (y > x) bAhead = true;
    }
    return (aAhead, bAhead) switch
    {
        (false, false) => Ordering.Equal,
        (true, false)  => Ordering.After,       // a has seen everything b has, and more
        (false, true)  => Ordering.Before,
        _              => Ordering.Concurrent    // real conflict: resolve or keep both
    };
}
```

### Azure SQL failover groups

A **failover group** copies a set of databases to a server in another region. It gives you **two addresses that never change**:
- **Read-write listener** `<group-name>.database.windows.net`: always points to the current primary.
- **Read-only listener** `<group-name>.secondary.database.windows.net`: points to the secondary copy that you can read.

Your connection string uses the listener. So after a failover you **do not need to change the app's settings**.

```bicep
// Shape only.
resource fog 'Microsoft.Sql/servers/failoverGroups@2023-08-01-preview' = {
  parent: sqlIndia
  name: 'fog-pulsestream-orders'
  properties: {
    partnerServers: [ { id: sqlSouthIndia.id } ]
    databases: [ ordersDb.id ]
    readWriteEndpoint: {
      failoverPolicy: 'Manual'   // human-decided failover for data with loss risk
      // With 'Automatic', you also set a grace period with data loss (minimum 1 hour).
    }
    readOnlyEndpoint: { failoverPolicy: 'Enabled' }
  }
}
```

**Planned vs forced failover:**

```bash
# Planned failover: waits for full sync, no data loss (use for drills and planned moves)
az sql failover-group set-primary \
  --name fog-pulsestream-orders \
  --resource-group rg-data-southindia \
  --server sql-pulsestream-southindia

# Forced failover: promotes the secondary now. Data not yet replicated is LOST.
az sql failover-group set-primary \
  --name fog-pulsestream-orders \
  --resource-group rg-data-southindia \
  --server sql-pulsestream-southindia \
  --allow-data-loss
```

"The two commands look the same," says Amit.

"Look at the last line," says Suresh. "On Drop night, that line cost four seconds of orders. For a drill, leave it out."

The two commands, side by side as a sequence:

```mermaid
sequenceDiagram
  participant OPS as Incident commander
  participant FOG as Failover group
  participant P as Primary, Central India
  participant S as Secondary, South India
  Note over OPS,S: Planned failover, for drills and planned moves
  OPS->>FOG: set-primary
  FOG->>S: Wait until fully in sync with the primary
  FOG->>S: Swap roles, no data lost
  Note over OPS,S: Forced failover, the primary is unreachable
  OPS->>FOG: set-primary with allow-data-loss
  FOG->>S: Promote now
  Note over P,S: Writes not yet shipped are lost, about 4 seconds on Drop night
```

> **Watch out!** With a Microsoft-managed (automatic) failover policy, Azure waits for the grace period before a failover that loses data. It is protecting you from needless loss during a short problem. That is exactly why PulseStream's database stayed stuck for the "one-hour" period. For critical systems, **make the decision yourself**. Use customer-managed failover, with a runbook and a rule that says after how long you force it. Microsoft's advice currently points the same way. Check the latest failover-group docs.

### Storage redundancy at a glance

| Option | Copies | Survives | Read secondary? |
|---|---|---|---|
| LRS | 3 in one data centre | Disk/rack failure | No |
| ZRS | 3 across zones | Zone failure | No |
| GRS | LRS + async LRS in paired region | Region failure (after failover) | No |
| RA-GRS | GRS + read address | Region failure. Can read during the outage. | Yes |
| GZRS | ZRS + async LRS in paired region | Zone and region failure | No |
| RA-GZRS | GZRS + read address | Zone and region failure. Can read during the outage. | Yes |

Copying storage between regions is **asynchronous**. Microsoft documents a typical recovery point of minutes, with no SLA (guarantee) on that number, so check the current docs. **Customer-managed failover** lets you promote the secondary yourself when the primary region is down.

Before you press it, read the account's **Last Sync Time**. Everything written before that time is safe in the secondary. Everything after it is lost by an unplanned failover.

Also, after failover the account is only locally redundant in its new region, until you turn geo-redundancy on again (check the current docs). So add "turn geo-replication on again" to the runbook. More in [Azure Infrastructure · Ch 7 — Storage redundancy and what failover actually does](#az-bcdr/h-storage-redundancy-and-what-failover-actually-does).

### A region-evacuation runbook (outline)

```text
RUNBOOK: Evacuate region <R>
Owner: incident commander on call
Last drill: <date>   Last measured RTO: <x min>

0. Declare the incident. Open the bridge.
   Assign: commander, comms, scribe.
1. CONFIRM: Is <R> degraded? (Azure status, Service
   Health alert, our probes from 2+ other regions)
2. TRAFFIC (automatic, verify): Front Door has marked
   <R> origins unhealthy. If not within 2 minutes:
   disable <R> origins in Front Door manually.
3. CAPACITY: Confirm the remaining regions are
   scaling. Pre-approved: raise max replicas to <N>.
4. FEATURES: Pause Drops (feature flag
   drops.enabled=false) until inventory writer is
   confirmed.
5. FENCE: Make sure <R> workers can't write (scale
   to 0 / revoke identities) before any promotion
   in step 6.
6. DATA (human decision, only after step 5 is
   confirmed):
   a. Cosmos DB: multi-write accounts keep working
      in other regions. Verify.
   b. Azure SQL orders: if primary unreachable
      > 5 min, FORCE failover (allow data loss).
      Record the time. Start the reconciliation job
      (outbox + payment provider records).
   c. Redis: linked caches keep serving; warm-up
      not required.
7. COMMS: Status page update every 15 minutes.
8. RECOVERY: Do NOT fail back automatically.
   Reconcile, then schedule failback in a quiet
   window.
```

### Production guardrails

Suresh stops at the seventh point: who decides, within what time, and without asking whom. "That line is worth 12 minutes," he says.

- [ ] Every critical part is **zone-redundant** in every region before you add regions.
- [ ] RPO and RTO are written **per feature**, agreed with the business, and easy for everyone to see.
- [ ] Health probes check **readiness** (can it serve a real read and write?), not just "the process is up".
- [ ] Active-active regions run with enough spare room to take the load of a failed region (e.g., three regions each ≤ ~60% of total capacity).
- [ ] Data with global rules (money, stock) has **one writer**, or a share for each region.
- [ ] Multi-writer containers have a **clear, tested** rule for resolving conflicts.
- [ ] The right to fail over is written down: who decides, within what time, and without asking whom.
- [ ] In every runbook, **fencing** steps come before promotion.
- [ ] Moving a region's traffic away is **practised** at least twice a year in production. The measured RTO/RPO is recorded.
- [ ] Secrets, images, quotas and DNS records exist in **every** region (no "it was only in India" surprises).
- [ ] Data residency rules are built into routing and data storage, not only written in a policy document.
- [ ] Failback is a planned operation with reconciliation, never automatic.

## Back-of-the-envelope

"What will it cost us?" asks Rajesh.

"Waiting time, data transfer, and servers that wait for a bad day," says Meera. The numbers are rough, but the order of size is right.

**1. Cross-region write latency.** A checkout makes 4 writes, one after another. With synchronous replication from Central India to West Europe (~120 ms round trip):

```text
4 writes x 120 ms = 480 ms of pure physics per checkout
```

Local writes with async copying (~5 ms each):

`4 × 5 = 20 ms`.

That is why synchronous replication between regions is used only for tiny, critical data.

**2. Replication bandwidth.** PulseStream's multi-writer data at peak:

```text
Peak social writes (likes, comments, follows)
  = about 60,000 writes/s
Average replicated size (doc + overhead)
  = about 1.5 KB
Per destination region:
  60,000 x 1.5 KB = about 90 MB/s, about 720 Mbit/s
Three regions, each sending to two others:
  total = 3 x 2 x (1/3 of writes each)
  -> each region ships its own ~20,000 writes/s
     to 2 peers = about 60 MB/s outbound per region
```

You pay for data sent between regions (egress), so this is a **real cost**. Check the current prices for bandwidth between regions.

**3. Capacity headroom (spare room).** There are three active regions, and the system must survive losing one:

```text
If one region fails, the other two carry 100%.
Each region must handle 50% of global peak.
Normal share per region = 33%
  -> run each region at <= 33/50, about 66% of
     its capacity at peak.
```

> **Mini-challenge:** Rajesh asks for a fourth region, in Southeast Asia, so each region "has less to do". If the system must still survive losing one region, how busy can each region be at peak now?

<details><summary>Answer</summary>

With four regions, losing one leaves three. So each must handle a third of the global peak. Its normal share is a quarter.

So each can run at up to 25/33, about 75% of its capacity. With more regions, each one needs less unused spare room. That is one real reason for the fourth, along with less delay for nearby users.

</details>

**4. Cost multiplier (rough).** Compared with one region:
- Servers: ~1.5–2× (each region sized for 50% of peak, instead of one region sized for 100%).
- Data: ~3× storage for data copied worldwide, plus multi-region write pricing where it applies.
- Network: data sent between regions for replication, plus Front Door.
- People: more complex on-call work and more testing.

A common rough rule is that **active-active across three regions costs about 2–3× one region**. Use your own numbers. Do not give this one to the finance team.

**5. The cost of downtime.** Say PulseStream's Drops bring a large share of revenue at peak hours. Then compare two numbers for each DR level:
- money earned per minute at peak × expected minutes of outage per year at that level
- the yearly cost of that level.

This comparison should choose your plan, not fashion.

## Production war stories

In the first two stories, everything looked fine on the screen.

> **Production war story: the health check that lied.** In a drill, PulseStream turned off the West Europe database. Front Door kept sending users to West Europe for 40 minutes, because `/healthz` returned 200: the web server was fine. Users got errors on every write. The fix: `/healthz/ready` tests a cheap read **and** write through the real services behind it, with a short timeout. Also, each region checks its own services, so one shared global service cannot mark every region unhealthy at once.

> **Production war story: the "last" sneakers sold twice.** This was before the inventory redesign. A test with two active regions sold **the final pair** of a Drop in both India and Europe within 30 ms. Each region reduced its own copy of `stock = 1` to 0 and sent it to the other. LWW picked one value: `0`.

> The database looked fine. Two customers had confirmation emails for one pair of shoes. The fix: Drop inventory has a **single writer**, or is split into **a share for each region**. India gets 4,000 pairs, Europe 3,500, US 2,500, adjusted from one central place. See [Case study 2](#sd-case-flash-sale).

> **Production war story: a well-known public one.** In February 2017, a large cloud provider's file storage service in one large region went down for several hours. A command meant to remove a few servers removed far more than planned. Many sites that used only that region broke. Famously, this included the provider's own status page. The lessons apply to everyone: **do not let critical paths depend on one region**. Make sure your status page does not depend on the thing it reports on. Put safety limits on tools that can remove servers.

## Interview corner

Answer aloud first, then compare. Give numbers early. For example: "Orders: no loss, back in minutes. View counts: some seconds may go."

**Q: Active-active means zero data loss. True?**
False. Active-active means **no standby to wake up**, so RTO is low. Data loss depends on replication. Async replication between active regions still loses the writes not yet copied when a region dies.

Zero RPO needs synchronous replication (slow between regions). Or it needs a design where losing the last writes does no harm (data that is safe to repeat or can be calculated again).

**Q: How would you keep a like counter correct when two regions accept likes at the same time?**
Do not store one number with last-write-wins. Use a **CRDT counter**: a PN-Counter with a slot per region, merged by taking the max of each slot. Or use a store that does this for you (Azure Managed Redis active geo-replication for counters). From time to time, add up the total into your permanent record.

**Q: What's split brain and how do you prevent it?**
Two regions both believe they are the primary writer. Prevent it with **one source of truth** for who is primary. Also **fence** the old primary before you promote the new one. Use a **witness or quorum** in a third location for automatic decisions.

**Q: Traffic Manager or Front Door for failover?**
Front Door for HTTP(S): it fails over for each request at the edge, without waiting for clients' DNS caches. Traffic Manager for protocols that are not HTTP, or as a backup DNS layer. Also say the trade-off: Front Door is in the data path, so your plan must cover losing it too.

More in the [Tier 2](#sd-interview-tier2) and [Tier 3](#sd-interview-tier3) interview banks, and the full [flash-sale case study](#sd-case-flash-sale).

## Check your understanding

1. Your three regions all run active-active with asynchronous replication. One dies. Can you lose data?

<details><summary>Answer</summary>

Yes: anything that had not been copied yet. Active-active removes the wait for a standby (RTO). It does not protect the writes not yet copied (RPO).

</details>

2. Why can a 30-second DNS TTL still leave some clients on a dead region for many minutes?

<details><summary>Answer</summary>

Some resolvers and clients ignore TTLs. Reused (pooled) connections never ask DNS again until they are replaced. Front Door avoids both problems, because the client never needs a new address.

</details>

3. Which data must stay single-writer even in an active-active design?

<details><summary>Answer</summary>

Anything with a global rule: money, Drop inventory, "only 10,000 pairs". No merge can undo selling the last pair twice. Use one writer, or a share for each region.

</details>

4. What goes wrong if you promote South India before fencing a partly working Central India?

<details><summary>Answer</summary>

Split brain: two writers for data that allows one, and conflicting writes that people must fix by hand (the 31,000 comments). Fence first, then promote.

</details>

5. Your readiness probe checks the shared global database. What happens when that database has a short failure?

<details><summary>Answer</summary>

Every region looks unhealthy at once, and failover has nowhere to go. Health checks should be deep enough for each region, but must never depend on one thing that all regions share.

</details>

6. Two regions, or three, for a product that must survive losing one region at peak?

<details><summary>Answer</summary>

With two regions, each must run at 50% of its capacity or less. With three, each can run at about 66%. Three costs more in replication and operations. But it wastes less unused capacity and serves more users nearby.

</details>

## Key takeaways

1. **Zones first, regions second.** Most failures are smaller than a region.
2. **RPO and RTO are per feature.** Decide them with the business and prove them with drills.
3. The DR ladder goes from backup to active-active. **Cost and complexity rise at every step**.
4. **Front Door** fails over for each request. **DNS-based** routing waits for caches.
5. The speed of light makes **synchronous writes between regions expensive**. Use them only where loss is not acceptable.
6. Prefer **home-region** designs (single writer per record). Use **CRDTs or merges** for data that naturally has many writers. Keep data with **global rules single-writer**.
7. **Last-write-wins loses data**, and clocks make it worse.
8. Prevent **split brain** with one source of truth, fencing and a witness.
9. Decide **who presses the failover button** before you need it. Failback is a planned migration, not an automatic reaction.
10. **Untested DR is a hope, not a plan.**

## Next steps

- [Chapter 7 · CAP, PACELC and consistency models](#sd-consistency)
- [Chapter 8 · Rate limiting and fault tolerance](#sd-resilience)

## Sources

- Microsoft Learn, Azure Architecture Center: "Multi-region web application", "Mission-critical workload" guidance, and the Well-Architected Framework reliability pillar (disaster recovery, failure mode analysis).
- Microsoft Learn: "What are availability zones?", "Azure cross-region replication pairings", and "Azure network round-trip latency statistics".
- Microsoft Learn: Azure Front Door — origins and origin groups, health probes; Azure Traffic Manager — routing methods, endpoint monitoring.
- Microsoft Learn: Azure Cosmos DB — "Distribute data globally", "Conflict types and resolution policies", "Consistency levels", "Configure multi-region writes".
- Microsoft Learn: Azure SQL Database — "Failover groups overview & best practices", "Active geo-replication".
- Microsoft Learn: Azure Storage redundancy; "Azure Storage disaster recovery planning and failover".
- Microsoft Learn: Azure Managed Redis — active geo-replication.
- Microsoft Learn: Azure Site Recovery; Azure Chaos Studio.
- Marc Shapiro et al., "Conflict-free Replicated Data Types" (2011).
- Giuseppe DeCandia et al., "Dynamo: Amazon's Highly Available Key-value Store" (2007): version vectors and shopping-cart merges.
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 5 (replication: multi-leader, conflict resolution).
- Betsy Beyer et al., *Site Reliability Engineering* (Google): disaster testing and incident management.
