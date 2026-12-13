---
title: Chapter 11 · Multi-region and disaster recovery
track: System Design
date: 2026-12-01
summary: How PulseStream survives losing a whole Azure region at 100 million daily users, covering RPO and RTO, the DR ladder, global routing, cross-region data, conflict resolution with CRDTs, and failover you've actually rehearsed.
---

## In short

Availability zones protect you from a building catching fire. **Regions** protect you from a whole city's worth of data centres going dark. This chapter explains how to run PulseStream in more than one region. It covers how fast you must recover (**RTO**), how much data you can afford to lose (**RPO**), and how to send users to a healthy region. It also covers the hardest part: what happens to data written in two places at once. The answer is rarely "make everything active-active". It's **choosing the right strategy feature by feature**, and then rehearsing the failover until it's boring.

> **Related tracks:** [Azure Infrastructure: Ch 7 · Availability zones, BCDR and composite SLAs](#az-bcdr); [Observability and SRE: Ch 9 · Blameless postmortems and chaos engineering](#sre-postmortems-chaos).

## The scaling crisis

**19:13 IST, a Saturday.** Nikhil's incident bridge has forty-six people on it and nobody talking. On the shared screen, a map of PulseStream's traffic glows red over India. On Ishaan's phone, Anushka's countdown has just reached zero, and 40 million fans are pressing Buy. "Front Door's sending everything to South India," Gauri says. "South India just isn't answering it." Ira unmutes. "How much capacity have we got down there?" A long pause. "Ten per cent."

Rewind thirteen minutes.

**Year 4. 80 million daily active users, climbing fast towards 100 million.**

PulseStream runs in **Central India** (Pune), with a warm standby in **South India**. Europe and the Americas are served from India through Front Door, which caches video at the edge. Ira Deshpande, the CTO, signed off this design eighteen months ago: "Active-passive is enough. A region going down is a once-in-a-decade event."

It was a once-in-a-decade event. It happened on a Saturday.

**19:00 IST.** Ishaan Kapoor, the CEO, launches the biggest Drop in PulseStream's history: Anushka Rathore's limited-edition sneaker collection, released at the same moment worldwide. 40 million followers are counting down. Traffic is **9× a normal Saturday**.

**19:07.** Error rates in Central India start climbing. Not the app: the platform. A networking incident inside the Azure region (the post-incident report later calls it a fault in a regional networking component) means some services can't reach each other. Storage calls time out. SQL connections drop.

**19:09.** Nikhil Bose, the SRE lead, opens the incident bridge. "It's not us. The region's degraded."

**19:12.** Gauri Patil, the network and edge engineer, checks Front Door. The health probes are failing for the Central India origin, so Front Door is already trying the South India origin. Good news, for about thirty seconds.

**19:13.** South India has been running at **10% capacity** to save money: the warm standby. The autoscaler sees the flood and starts adding instances, but new instances take minutes to start, pull images and warm caches. Users get **503s**.

**19:16.** The database is the real problem. PulseStream's main Azure SQL database uses a **failover group** with a Microsoft-managed failover policy and a **one-hour grace period**. The primary isn't fully dead, just unreachable from most of the app, so nothing fails over automatically. Siddharth Nair ("Sid"), who leads Core Platform, asks the question nobody wants to answer:

"Do we force the failover? The last replication lag we saw was about four seconds. If we force it, we lose those four seconds of writes. Including Drop orders."

**19:19.** Ira makes the call: force the failover. The secondary becomes primary in South India. Orders flow again, slowly.

**19:41.** South India finally has enough instances. The Drop is still on, but with a 22-minute hole in the middle.

**21:30.** Central India recovers. Now the second disaster begins. During the chaos, a misconfigured worker in Central India kept accepting "like" and "comment" writes into a local cache-backed queue and flushed them when the region came back. Tanvi Reddy, the database engineer, finds **31,000 comments** written against post versions that no longer match, and like counts that went **backwards** when two regions' totals overwrote each other.

**Sunday, 10:00. The review.** Ishaan is blunt: "Every big Drop is global now. I can't tell 40 million fans 'please wait while the backup wakes up'."

Ira draws three boxes on the whiteboard: India, Europe, US. "Every region serves real traffic, all the time. If one dies, the others absorb it. And we stop pretending every piece of data needs the same rules."

That's this chapter.

> **Production war story:** the 22-minute outage didn't come from the region failing. Regions fail. It came from three decisions made in calm times: a cold-ish standby, a database failover policy nobody had rehearsed, and data that had never been designed for two writers. **DR is designed in peacetime and tested in peacetime, or it doesn't exist.**

## The core mechanism in plain English

### Failure domains: what exactly are you protecting against?

**In plain English:** before you buy protection, name the disaster. A crashed server, a burnt-out building and a whole region going dark need different answers at very different prices, and the most common mistake is paying for the biggest one before handling the small ones.

Think of failures as **nested boxes**. Each bigger box takes out everything inside it.

**The everyday analogy:** a block of flats. One flat's fuse blows (an instance). A floor loses power (a rack). A building floods (a zone). The neighbourhood's water main bursts and every building on the street is dry (a region). Where the analogy breaks: cloud regions also share invisible plumbing, such as regional networking, control planes and identity, so a region can fail with every building standing. That's exactly what happened on Drop night.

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
| **Instance** | One VM, container or process | Daily, at scale | Multiple instances + a load balancer (Chapter 2) |
| **Fault domain / rack** | One rack's power or network switch | Occasionally | Spread instances across fault domains (scale sets, availability sets) |
| **Availability zone** | A whole data centre building or group | Rare | Zone-redundant services, instances in 3 zones |
| **Region** | Many zones at once, or a shared regional component | Rare but real | A second region, with tested failover |
| **Geography** | A legal or physical event affecting a country or area | Very rare | Regions in different geographies, and data residency rules |
| **Cloud provider** | A global control-plane or identity problem | Very rare | Usually accepted; sometimes a degraded "static" mode or a second provider for a tiny critical slice |

> **Aha!** Availability zones are the **cheapest big win** in reliability. They protect against most physical failures, with small latency between zones (usually low single-digit milliseconds). Many teams jump to multi-region before they've made the first region zone-redundant. Do zones first. Regions are for the failures zones can't save you from.

> **Boundary check:** zones and regions protect against **physical** failures. They do nothing for logical ones: a bad deploy goes to every region, and a mistaken `DELETE` replicates to every copy within seconds. Replication is not backup. You still need point-in-time restore and backups that a replication stream can't overwrite.

**Edge cases and exceptions:**

- **Zone numbers are per subscription.** "Zone 1" in one subscription may be a different building from "zone 1" in another. When two subscriptions must line up (or deliberately avoid each other), check the logical-to-physical zone mapping.
- **Not every region has zones, and not every service is zone-redundant.** Check both for each region you pick, before the architecture review, not after.

> 🔗 **Deep dive:** The dependencies that quietly stay in one region (identity, DNS, key vaults, container registries) are listed in [Azure Infrastructure · Ch 7 · Availability zones, BCDR and composite SLAs — The hidden regional dependencies](#az-bcdr/h-the-hidden-regional-dependencies).

### RPO and RTO: the two numbers that design everything

Two questions, asked by the business, not by engineers:

- **RPO (Recovery Point Objective):** "How much **data** can we afford to lose?" Measured in time: "the last 5 seconds of writes".
- **RTO (Recovery Time Objective):** "How long can we be **down**?" Also measured in time: "back within 2 minutes".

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

- If you replicate **asynchronously** every few seconds, your RPO is "a few seconds", **at best**. Under heavy load, lag grows, and so does your real RPO.
- If you need a **new environment built from scratch**, your RTO is hours.

An analogy: you're writing a book.
- **RPO** is how often you save. Save every 10 minutes, and a crash loses up to 10 minutes of writing.
- **RTO** is how long it takes to get a working laptop again. If your spare laptop is in a drawer, fully set up, that's 5 minutes. If you have to buy one and reinstall everything, that's a day.

Where the analogy breaks: you choose when to save a book. Replication lag chooses for you, and it grows when you're busiest, so your real RPO is worst exactly when a Drop is running.

#### Drop night, measured

Here's Saturday's order path against what the business would have written down, had anyone asked (targets illustrative):

| | Target | What actually happened |
|---|---|---|
| **RPO** for orders | Zero for confirmed orders | About 4 seconds of writes lost at the forced failover |
| **RTO** for the Drop | Under 2 minutes | 34 minutes from the first errors (19:07) to enough capacity (19:41) |
| Detection | Under 1 minute | 2 minutes (19:09) |
| Decision to fail over data | Pre-agreed rule | 12 minutes of debate (19:07 to 19:19) |

If the Drop was taking, say, 1,500 orders a second (illustrative), four seconds is about 6,000 orders whose payments may have gone through while their order rows didn't survive. RTO isn't just machines starting: it's detection, plus decision, plus capacity, plus data. Drop night lost most of its time to the last three.

**Edge cases and exceptions:**

- **Rebuildable data has a different RPO.** The search index or a trending list can be rebuilt from its source, so "lose it all and rebuild in 20 minutes" may be an acceptable RPO, if the rebuild is rehearsed.
- **Corruption needs a second RPO.** Replication copies a bad write instantly. For "someone ran the wrong script", your RPO is your backup or point-in-time restore interval, not your replication lag.

> **Mini-challenge:** give an RPO and RTO for each: view counts on a video, "payment captured" records, the trending page, Kunal's direct messages. Which one would you happily rebuild instead of replicating?

<details><summary>Answer</summary>

View counts: seconds to minutes of loss is fine, RTO seconds. Payment captured: RPO zero (outbox plus the payment provider's own records to reconcile), RTO minutes. Trending: rebuild it; RPO "all of it", RTO a few minutes while a fallback list shows. DMs: RPO seconds at most (people notice lost messages), RTO under a minute. Trending is the one to rebuild rather than replicate.

</details>

> **Watch out!** RPO and RTO are **per feature**, not per company. PulseStream can tolerate losing 30 seconds of "view counts" but **zero** seconds of "payment captured". Losing an hour of the trending page doesn't matter; losing an hour of checkout matters a great deal. Asking "what's our RPO?" once for the whole platform leads to one of two mistakes: paying for zero-loss everywhere, or accepting loss where it's unacceptable.

### The DR ladder: five strategies from cheap to bulletproof

Imagine five ways to have a spare kitchen for a restaurant:

1. **Backup & restore:** you keep the recipes in a safe. If the kitchen burns down, you rent a new building, buy equipment and start cooking. Cheap, slow.
2. **Pilot light:** a second kitchen exists with the gas connected and the fridge stocked (data replicated), but no cooks and the ovens are off. Switch on and hire staff when needed.
3. **Warm standby:** the second kitchen runs with a couple of cooks doing small orders. You add cooks when the main kitchen fails.
4. **Active-passive (hot standby):** a fully staffed second kitchen, ready to take every order in minutes, but it isn't taking orders today.
5. **Active-active:** both kitchens take orders every day. If one closes, the other is already cooking, and just gets busier.

Where the analogy breaks: a spare kitchen sits still until you need it. A standby region quietly **drifts**: its secrets expire, its images go stale, its quotas stay small and its runbook ages, all while nobody's looking.

| Strategy | Typical RPO | Typical RTO | Cost | Complexity | Good for |
|---|---|---|---|---|---|
| **Backup & restore** | Hours (last backup) | Hours to days | Lowest | Low | Internal tools, archives, non-critical data |
| **Pilot light** | Minutes (replicated data) | Tens of minutes to hours (deploy compute) | Low | Medium | Systems that can be down briefly but must not lose much data |
| **Warm standby** | Seconds to minutes | Minutes to tens of minutes (scale up) | Medium | Medium | Most business apps |
| **Active-passive (hot)** | Seconds (async) or zero (sync, if latency allows) | Minutes (DNS/routing + data failover) | High (2× compute idle) | Medium-high | Systems where the data model needs one writer |
| **Active-active** | Seconds or zero, depending on the data design | Seconds to a minute (traffic shifts automatically) | Highest (2–3× compute running, plus replication) | Highest | Global, always-on, latency-sensitive products |

The numbers are typical ranges, not promises. **Your real RPO and RTO are whatever your last drill measured.**

Here are the five rungs placed on cost and recovery speed. The placements are judgements from the table, and nothing lands in the fast-and-cheap corner:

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

> **Aha!** Notice what's missing from the table: **"active-active means zero data loss"**. It doesn't. Active-active means **zero waiting for a standby to wake up**. Data loss depends entirely on how your data replicates: if two regions replicate asynchronously, an active-active system can still lose the last few seconds of writes in the region that died.

Drop night on each rung, for the order path (illustrative):

| If South India had been... | What 19:13 would have looked like |
|---|---|
| Pilot light | Data there, no compute: an hour or more to deploy and scale |
| Warm standby at 10% (what PulseStream had) | 503s for 28 minutes while instances started |
| Active-passive, full size | Minutes, mostly spent on the database decision |
| Active-active | Front Door shifts traffic in about a minute; regions already warm |

> **Boundary check:** the ladder is per feature too. Climbing to active-active for checkout doesn't mean the creator analytics dashboard needs it. And every rung assumes the standby can **get** capacity: during a regional outage, everyone else is scaling into the same neighbouring regions at the same time.

> **Mini-challenge:** the creator analytics dashboard is used by creators to check yesterday's earnings. It reads from the lake and a reporting database, and nobody minds if it's down for an hour. Which rung, and what's the one thing you'd still insist on?

<details><summary>Answer</summary>

Pilot light, or even backup and restore: replicated data and an infrastructure-as-code deployment you can run in the other region. Insist on a **rehearsed** restore. A cheap rung is fine; an untested cheap rung is a hope document.

</details>

### Global traffic routing: getting users to a healthy region

Before data, the simplest question: **how does Kunal's phone in Pune know which region to talk to?** Two families of answers.

**The everyday analogy:** DNS routing is a receptionist who tells you a room number over the phone. If the room changes, you still walk to the old one until you think to ring again (that's the TTL). Front Door is a concierge at the front door who walks you to a working room every single time. Where the analogy breaks: if the concierge is off sick, nobody gets in. That's why Front Door is itself a dependency you plan around.

#### Option 1: DNS-based routing (Azure Traffic Manager)

**How it works, step by step:**

1. Kunal's app asks DNS: "What's the IP for `api.pulsestream.example`?"
2. The DNS query reaches Traffic Manager.
3. Traffic Manager looks at its **routing method** and the **health** of each endpoint (it probes each region's `/healthz` on a schedule).
4. It answers with the IP (or CNAME) of the best healthy region.
5. Kunal's phone **caches that answer for the TTL** (time to live), then connects directly to that region. Traffic Manager is **not in the data path**: it only answers DNS questions.

Routing methods:

| Method | Picks | Use when |
|---|---|---|
| **Priority** | The highest-priority healthy endpoint | Active-passive: "always India, South India only if India fails" |
| **Weighted** | Endpoints in proportion to weights | Canary across regions, gradual migration |
| **Performance** | The endpoint with the lowest network latency for the user's DNS resolver | Active-active, latency-sensitive |
| **Geographic** | Endpoint by the user's location (country/continent) | Data residency: EU users must go to EU |
| **Multivalue / Subnet** | Several healthy IPs / by client subnet | Special cases |

**The catch: DNS caching.** If the TTL is 300 seconds, a phone that resolved the name one second before the region died will keep trying the dead region for up to five minutes. Worse, **some resolvers and clients ignore TTLs** and cache longer. Lower TTLs (30–60 seconds) help, at the cost of more DNS queries.

> **Mini-challenge:** Gauri drills a failover with Traffic Manager at a 30-second TTL. Phones move within a minute. But a partner's .NET integration keeps calling the dead region for twenty minutes. Its DNS resolver honours TTLs perfectly. What's holding it there?

<details><summary>Answer</summary>

Connection pooling. DNS is only consulted when a **new** connection opens, and a busy `HttpClient` keeps reusing its open connections to the old IP. Set `PooledConnectionLifetime` on the handler (a few minutes) so connections are recycled and DNS changes are picked up.

</details>

#### Option 2: anycast HTTP routing (Azure Front Door)

**How it works, step by step:**

1. `api.pulsestream.example` points to Front Door, which announces the **same IP address from many edge locations worldwide** (anycast). Kunal's phone connects to the nearest edge, maybe in Mumbai, wherever any region is healthy.
2. The edge terminates TLS and looks at its **origin group**: the regions that can serve this route.
3. Front Door continuously **health-probes** every origin and measures latency.
4. It forwards the request to the best healthy origin (by **priority**, then **weight**, then **latency**).
5. If an origin fails its probes, Front Door stops sending traffic there. **No DNS change is needed**: the phone keeps talking to the same edge IP.

> **Watch out!** Microsoft's current Front Door docs describe **unicast** routing (since May 2026): DNS hands each client the address of an edge chosen from the client's or resolver's location, instead of one anycast IP everywhere (check the current docs). The failover story in this section doesn't change: the client keeps talking to the same edge, and the edge picks a healthy origin.

```mermaid
flowchart TB
  U["Kunal's phone<br/>Pune"] --> E["Nearest Front Door edge<br/>same anycast IP worldwide"]
  E --> HP{"Origin health<br/>and latency"}
  HP -->|"healthy, nearest"| IN["Central India origin"]
  HP -.->|"if India fails"| EU["West Europe origin"]
  HP -.->|"if both fail"| US["East US origin"]
```

| | DNS-based (Traffic Manager) | Anycast HTTP (Front Door) |
|---|---|---|
| **Layer** | DNS only | Layer 7 (HTTP/HTTPS) proxy |
| **In the data path?** | No | Yes |
| **Failover speed** | Probe interval + tolerated failures + **client DNS caching** | Probe interval + tolerated failures; no client DNS change |
| **Protocols** | Anything (TCP, UDP, HTTP) | HTTP/HTTPS (and WebSockets over HTTPS) |
| **Extras** | None | TLS at the edge, caching, WAF, rules engine, Private Link to origins |
| **Hidden cost** | Clients stuck on dead regions due to caching | All traffic flows through it: it's now a critical dependency |
| **Best for** | Non-HTTP traffic, or as a backup layer | Public HTTP APIs and web apps |

> **Watch out!** Health probes must test **what matters**. A `/healthz` that returns 200 because the web server is up, while the database behind it is unreachable, will happily keep routing users into a broken region. Use a "deep enough" health check: can this region actually serve a read and a write? But not so deep that one slow dependency makes every region look unhealthy at once, which causes a global outage by "failing over" to nowhere.

#### How long does failover take, really?

Using the settings in the blueprint later in this chapter (roughly; each edge decides on its own):

| | Traffic Manager | Front Door |
|---|---|---|
| Probes | Every 10 s, 2 failures tolerated, 5 s timeout | Every 30 s, healthy if 3 of the last 4 succeed |
| Detection | About 30 s | About 60 s (two failed probes) |
| Clients notice | Detection + up to the 30 s TTL, longer for clients that ignore it | Immediately after detection: no client change |
| Typical total | 1 to several minutes | About a minute |

**Edge cases and exceptions:**

- **Split views of health.** Each Front Door edge probes on its own, so during a partial failure some edges send users to India while others have given up on it. Expect mixed reports in the first minutes; it's the system working, not lying.
- **Everyone unhealthy.** If every origin in a group fails its probes, Front Door doesn't return an error to everyone; it falls back to sending traffic to all of them (check the current docs). A "too deep" health check therefore fails noisily, not silently.

### Data in many regions: the speed of light is a law, not a guideline

Routing users is the easy part. Data is hard, because of physics.

Light in optical fibre travels at about **200,000 km per second**, roughly two-thirds of its speed in a vacuum. Cables don't run in straight lines, and routers add delay. Some rough round-trip times between Azure regions (they vary; measure your own):

| Path | Rough round trip |
|---|---|
| Two zones in the same region | ~1–2 ms |
| Central India ↔ South India | ~20–30 ms |
| Central India ↔ West Europe | ~110–140 ms |
| West Europe ↔ East US | ~70–90 ms |
| Central India ↔ East US | ~200+ ms |

These are illustrative ranges, not Azure promises. Azure publishes measured round-trip latency statistics between regions; check the current numbers.

**Synchronous replication** means "don't confirm the write until the other region has it too". Zero data loss, but **every write pays the round trip**. A write from Pune that must also land in Virginia costs 200+ ms, every time. Do that inside a checkout with five writes and the user waits a full second just for physics.

**Asynchronous replication** means "confirm locally, ship to other regions in the background". Fast writes, but if the region dies, whatever hadn't shipped yet is lost. RPO = replication lag.

**The everyday analogy:** synchronous replication is registered post: you don't tell the customer it's done until the signed receipt comes back from Virginia. Asynchronous replication is dropping the letter in the postbox and saying "done" straight away. It almost always arrives, unless the postbox itself burns down.

There are three shapes for multi-region data:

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
| **Single global writer** | One region owns all writes | No conflicts, simple | Writes far from the primary are slow; failover needed for writes | Payouts ledger, Drop inventory |
| **Home region per user** ("partitioned by geography") | Kunal's profile lives in India; a Berlin user's lives in Europe | Writes are fast for most users; no conflicts per record | Users who travel get slower writes; cross-user features need care; moving a user's home is a migration | Profiles, DMs (per conversation home), orders |
| **Multi-writer** | Every region writes locally and replicates | Fast writes everywhere, survives region loss | **Conflicts**, and the need to resolve them correctly | Likes, view counts, follows, comments |

> **Aha!** "Home region" is the secret weapon most active-active designs actually use. It gives you **active-active at the system level** (every region serves traffic) while keeping **single-writer at the record level** (each record has one boss). Conflicts become impossible by design, instead of resolved after the fact.

> **Boundary check:** home region removes conflicts, not physics. Kunal on holiday in Berlin still writes to India at about 130 ms a time, and anything shared between homes (a DM between Pune and Berlin, a comment on someone else's post) needs its own rule for which home owns it. And if a home region dies, those users' writes wait for a failover, exactly like single-writer.

**Edge cases and exceptions:**

- **Reading your own write from a replica.** Kunal posts in India, then his next read is served by Europe's replica a few hundred milliseconds behind: his post isn't there. Route a user's reads home for a short while after they write, or use session tokens that carry "at least this version".
- **Re-homing is a migration.** Moving a user from India to the EU home means copying, switching the writer and cleaning up, with residency rules watching. Do it as a planned job, never on the fly because they travelled.

> **Mini-challenge:** Kunal in Pune starts a DM conversation with a fan in Berlin. Profiles are homed per user. Which region should own the **conversation**, and what does the Berlin fan feel?

<details><summary>Answer</summary>

Give the conversation its own home, fixed when it's created (for example, the region of whoever started it: India). Every message is written there once, in order, with no conflicts. The Berlin fan pays a cross-region round trip per send, a few hundred milliseconds at worst, which is fine for chat. Reads can come from a local replica, so scrolling stays fast.

</details>

### Conflicts: when two regions disagree

With multi-writer data, this happens:

- **20:00:00.100** Kunal (routed to India) edits his bio to "Sneaker fan".
- **20:00:00.150** Kunal's tablet (routed to Europe because of a flaky network) edits it to "Sneaker collector".
- Both regions accept the write. Both replicate. Now each region receives the other's version. **Which bio wins?**

**The everyday analogy:** two flatmates each keep a shopping list on their own fridge, and once a day they compare. "Milk" on one and "no milk" on the other is a real argument. But if each simply keeps a **tally of biscuits they've eaten**, merging is easy: nobody ever crosses out the other's marks, and the total is the sum. CRDTs are the art of turning arguments into tallies. Where the analogy breaks: no tally can enforce "we only have one packet". Invariants across replicas still need a single writer.

#### Strategy 1: last-write-wins (LWW)

Each write carries a timestamp; the latest timestamp wins. Simple, and the default in many databases.

**Why it's lossy:**
- One of the two writes is **silently discarded**. For a bio, fine. For "add item to cart", not fine: one item vanishes.
- **Clocks lie** (Chapter 9). If Europe's clock is 80 ms ahead of India's, Europe's *earlier* write can carry a *later* timestamp and win.
- For counters it's a disaster: India says `likes = 1,203`, Europe says `likes = 1,198`; LWW picks one, and **the other region's likes vanish**. That's exactly what made PulseStream's like counts go backwards.

#### Strategy 2: application merge

Store **both** conflicting versions and let code (or a human) decide. "Merge the two carts" is a perfectly good business rule. It's correct, but you must write and test merge logic for every type of record.

#### Strategy 3: CRDTs (conflict-free replicated data types)

A CRDT is a data structure designed so that **any two replicas can always be merged, in any order, any number of times, and they all end up identical**. No coordination, no lost updates. The merge is mathematically guaranteed to converge.

The trick: instead of storing "the answer", store **enough information to rebuild the answer from any combination of updates**.

**G-Counter (grow-only counter): the like counter that never goes backwards.**

Instead of one number, each region keeps **its own slot**:

```text
India's copy:   { India: 1,203, Europe: 410, US: 0 }
Europe's copy:  { India: 1,190, Europe: 415, US: 0 }

Merge rule: for each region's slot, take the MAX.
Merged:         { India: 1,203, Europe: 415, US: 0 }
Value = sum of slots = 1,618
```

Each region only ever **increments its own slot**. Merge takes the max per slot, which is safe because a slot only ever grows. You can merge in any order, merge twice, merge stale copies: the answer always converges.

> **Mini-challenge:** Sid's first `Merge` method **adds** the other copy's slot to its own, instead of taking the max: `_slots[region] += count`. Tests with one merge pass. What happens in production, where replicas re-send state every few seconds?

<details><summary>Answer</summary>

Every repeated merge adds the same likes again, so counts climb without anyone liking anything: 1,203 becomes 2,406, then 3,609. Max is safe because it's **idempotent**: merging the same copy twice changes nothing. Sum isn't, and replication always delivers some state more than once.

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

**PN-Counter (positive-negative counter): likes *and* unlikes.** Two G-Counters, one for increments (P) and one for decrements (N). Value = sum(P) − sum(N).

**LWW-Register: a single value with a timestamp.** It's last-write-wins, but formalised: merge keeps the value with the highest (timestamp, region-id) pair. The region id breaks ties deterministically. It's still lossy by design, so it's only right for "latest value wins" fields like a bio or an avatar URL.

**OR-Set (observed-remove set): followers, saved items, cart contents.** A plain set breaks when one region adds "item X" while another removes it at the same time. An OR-Set tags every **add** with a unique id. A **remove** only removes the tags it has **seen**. So:
- India adds sneaker X (tag `a1`).
- Europe, which has seen `a1`, removes X (removes tag `a1`).
- At the same moment, US adds X again (tag `c7`).
- Merge: tag `a1` removed, tag `c7` present → **X is in the set**. The concurrent add wins over a remove that didn't know about it. That's usually what users expect ("I just added it!").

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
| **G-Counter** | One count per region | Max per region; value = sum | Views, likes (no unlike) |
| **PN-Counter** | Two G-Counters | Merge each; value = P − N | Likes with unlike, follower counts |
| **LWW-Register** | Value + (timestamp, region) | Keep the highest pair | Bio, display name, avatar |
| **OR-Set** | Elements with unique add-tags, plus seen removals | Union adds; apply only observed removes | Follows, wishlists, cart contents |
| **Multi-value register** | All concurrent values | Keep all, let the app choose | "Which shipping address?" conflicts |

> **Aha!** Azure Managed Redis's **active geo-replication** (inherited from Redis Enterprise's active-active technology) uses CRDTs under the hood for data types like counters and sets. When you `INCR` a counter in two regions at once, both increments survive. That's this section, running as a managed service.

#### Version vectors: knowing whether two versions conflict at all

How does a region know two versions are **concurrent** (a real conflict) rather than one simply **newer**? A **version vector**: each version carries a count per region of how many updates it has seen from each.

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

Rule: if every number in X is ≥ the matching number in Y, X **descends from** Y. If neither descends from the other, they're concurrent and need resolving. Amazon's Dynamo paper popularised this idea for shopping carts.

> **Boundary check:** CRDTs guarantee replicas **agree**, not that the answer makes business sense. An OR-Set can resurrect an item a user removed on another device, and a PN-Counter can briefly read below zero if an unlike arrives before its like. Choose the type whose surprises your users can live with.

**Edge cases and exceptions:**

- **Tombstones grow.** OR-Sets remember removed tags so late messages can't bring them back. Without periodic clean-up (once every region has seen the removal), a long-lived follow list grows for ever.
- **Count versus membership.** A PN-Counter gives the **total** likes; whether Kunal currently likes a post is a separate per-user register. Keep both, or he can "like" twice from two devices.
- **Clocks in LWW.** Even with a region id to break ties, a fast clock wins every argument. Use hybrid logical clocks for timestamps ([Chapter 9](#sd-coordination/h-part-e-clocks-you-can-t-trust)).

### Data residency and sovereignty

Some data **must not leave a geography**. EU personal data under GDPR (with rules on transfers), Indian personal data under India's DPDP Act, and contracts with large customers can all restrict where data lives. Check with your legal team; the rules change and depend on the data and the contract.

The design consequence: **"replicate everything everywhere" may be illegal**. PulseStream pins each user's personal data to a **home geography** (India, EU, US). Only non-personal or properly anonymised data (public video files, aggregated counts) replicates globally. Geographic routing (Traffic Manager's geographic method, or Front Door rules) makes sure an EU user's writes land in the EU.

> **Boundary check:** residency covers **every** copy, not just the main database: backups, logs, telemetry, search indexes, caches, support tools and the analytics lake. The usual leak isn't the database; it's a central log workspace in India quietly collecting EU users' email addresses, or an edge cache holding a personalised page.

### Failover and failback: runbooks, split brain, and who presses the button

**Failover** is moving traffic and write authority away from a broken region. **Failback** is moving it back. Both need runbooks: step-by-step, rehearsed, boring documents.

**The split-brain trap.** In active-passive, the scariest outcome isn't "both regions down". It's **"both regions think they're primary"**. If India is only *partly* broken, and you promote South India while India is still accepting some writes, you now have two writers for single-writer data. That's the 31,000 broken comments.

How to avoid it:
1. **One source of truth for "who is primary"**: a configuration that the routing layer and the database agree on, not two separate switches pressed by two people.
2. **Fence the old primary**: before promoting the new primary, cut the old one off: remove it from routing, revoke its write access, or stop its writers. Fencing comes before promotion.
3. **A witness or quorum in a third location** for automated decisions, so two regions that can't see each other don't both declare themselves primary.

**The everyday analogy:** pilots handing over an aircraft say it out loud. "You have control." "I have control." Only then does the first pilot let go. Split brain is two pilots both flying. Fencing is the first pilot's hands visibly off the controls **before** the second takes them. Where the analogy breaks: in a regional outage you often **can't reach** the old primary to tell it to let go, so fencing must work without its cooperation.

**Edge cases and exceptions:**

- **Fencing an unreachable region.** You can't scale to zero what you can't reach. Fence with something the old region must check and can't fake: revoke its workers' identities in Microsoft Entra ID (a global service), or make writers renew a short lease from the new primary.
- **Buffers that flush later.** The 31,000 bad comments came from a worker that queued writes locally and flushed them on recovery. Anything that buffers offline must carry the version it was based on, so stale writes are rejected, not applied.

**Who decides to fail over?**

| Approach | Pros | Cons | Use for |
|---|---|---|---|
| **Fully automatic** | Fastest RTO | False positives: a flapping probe can cause a needless failover with data loss | Stateless tiers, active-active routing |
| **Automatic detection, human decision** ("big red button") | Humans weigh data loss vs downtime | Slower: someone must be awake, reachable and authorised | Database writer failover, anything with data-loss risk |
| **Fully manual** | Total control | Slow, error-prone under stress | Rare, complex, multi-system failovers |

PulseStream's rule after the incident: **routing fails over automatically; data with data-loss risk fails over on a human decision, within a pre-agreed time box**. The rule reads: "If the primary is unreachable for 5 minutes and Azure confirms a regional incident, the on-call incident commander forces failover. No need to ask Ira."

**Failback** is usually harder than failover:
- The old primary has data the new primary doesn't (the unreplicated tail) and vice versa (everything written since).
- You must **reconcile** first, then reverse replication, then move back in a calm, planned window.
- Many teams simply **don't fail back**: the new region stays primary until a planned migration.

#### Drop night, replayed with the new runbook

| Time | What happens (illustrative) |
|---|---|
| 19:07 | Central India degrades |
| 19:08 | Front Door marks India origins unhealthy; traffic shifts to Europe and US, already running at about 60% |
| 19:09 | Nikhil opens the bridge; Drops pause automatically while inventory's writer is checked |
| 19:10 | Fence: India's order workers lose their identities |
| 19:12 | SQL primary unreachable for 5 minutes: the incident commander forces failover, no debate |
| 19:14 | Drops resume. Reconciliation starts from the outbox and the payment provider's records |

Seven minutes of paused Drops instead of 22 minutes of errors, and nobody had to ask Ira.

> **Mini-challenge:** India recovers at 21:30. Sid wants to fail the orders database back straight away, "so Indian users get their latency back before the evening peak". What must happen first, and when would you do it?

<details><summary>Answer</summary>

Reconcile first: the forced failover lost about 4 seconds of writes that may still sit only in India's old copy, and Europe has hours of new writes. Recover or rebuild the lost orders from the outbox and payment records, let India rejoin as a secondary and catch up, then run a **planned** (no data loss) failover in a quiet window. Not before the evening peak: an extra 100 ms is far cheaper than a second incident.

</details>

### DR drills and game days

A DR plan that hasn't been rehearsed is a **hope document**. Practise like a fire drill:

1. **Tabletop exercise** (quarterly): walk through the runbook on paper. "India is gone. What's step 1?" You find missing permissions and out-of-date steps.
2. **Component drills** (monthly): fail over one database, one cache, one region's routing, in a staging environment first, then production during quiet hours.
3. **Region evacuation game day** (twice a year): drain real production traffic out of a region on purpose. Measure the real RTO and RPO.
4. **Chaos experiments**: inject failures (Azure Chaos Studio) such as zone outages, network latency and dependency failures, and confirm the system degrades the way you designed.

> **Boundary check:** a drill proves the path you drilled, under the load you drilled with. A Tuesday-morning evacuation at 20% traffic says little about a Saturday Drop at 9×. Write down abort criteria before every production drill, and keep a stop button for every chaos experiment.

> **Try this yourself:** write down, without looking, the exact commands to fail over your most important database to another region. Who has permission to run them? Where's the runbook? When was it last used? If any answer is "I'm not sure", that's your next sprint's work.

## Trade-offs and alternatives

### Choosing a DR strategy

| | Backup & restore | Pilot light | Warm standby | Active-passive | Active-active |
|---|---|---|---|---|---|
| **Why** | Cheapest protection against total loss | Data safe, compute on demand | Faster recovery, modest cost | Fast recovery with single-writer data | No standby to wake; latency benefits |
| **When to use** | Non-critical systems; also as the last line for everything | Internal systems with relaxed RTO | Most line-of-business apps | Systems whose data must have one writer | Global, always-on, user-facing products |
| **When NOT to use** | Anything with an RTO under hours | User-facing products with strict RTO | Global products with traffic spikes | When the standby can't take full load instantly | When the team can't handle conflict design or the extra cost |
| **Advantages** | Simple, cheap, protects against corruption and deletion too | Low cost, low data loss | Good balance | Simple data model | Best RTO; lower latency for global users |
| **Disadvantages** | Very slow recovery | Slow to scale up | Scale-up time during a crisis | Paying for idle capacity; failover risk | Complex data design; highest cost |
| **Hidden costs** | Restores that fail because nobody tested them | Images, quotas and secrets missing in the standby region | Quota limits: the region can't scale when everyone else is failing over too | "Never-used" standby drifts out of date | Cross-region egress, replication, debugging conflicts, double on-call |

> **Watch out!** **Quota and capacity during a regional outage.** When a whole region fails, *many* customers fail over to the neighbouring regions at the same moment. If your standby plan is "scale up when needed", you're competing for capacity at the worst possible time. For critical tiers, keep enough capacity **already running**, or use reservations or capacity guarantees where your services support them.

### Choosing routing

| | DNS (Traffic Manager) | Anycast L7 (Front Door) |
|---|---|---|
| **Why** | Protocol-agnostic, not in the data path | Fast failover without DNS changes, edge features |
| **When to use** | TCP/UDP services, multi-CDN, as a second layer | Public HTTP APIs, web apps, streaming over HTTPS |
| **When NOT to use** | When you need failover in seconds for HTTP clients | Non-HTTP protocols |
| **Advantages** | Simple, cheap, no single proxy in the path | Health-aware per request, TLS at edge, WAF, caching |
| **Disadvantages** | DNS caching delays failover | Becomes a critical global dependency |
| **Hidden costs** | Clients and resolvers ignoring TTLs | Front Door itself needs a contingency plan (some teams keep a Traffic Manager fallback) |

### Choosing a multi-region data shape

| | Single writer | Home region | Multi-writer + CRDT/merge |
|---|---|---|---|
| **Why** | No conflicts, strongest consistency | Local writes, no conflicts per record | Local writes for everything |
| **When to use** | Money, inventory, anything that must never double | User-owned data | Counters, sets, collaborative or social data |
| **When NOT to use** | Latency-sensitive global writes | Heavily shared records (a celebrity's post edited by many) | Invariants like "stock ≥ 0" or "balance ≥ 0" |
| **Advantages** | Simple reasoning | Best of both for most apps | Survives anything, fast everywhere |
| **Disadvantages** | Slow writes far from the primary; failover needed | Travellers; re-homing users | Only some data types merge cleanly |
| **Hidden costs** | The failover decision itself | Routing logic, migrations between homes | Testing conflict paths, explaining odd results to users |

> **Aha!** The one invariant multi-writer can't protect is a **global constraint**: "we only have 10,000 pairs of sneakers". Two regions each selling "the last pair" is a conflict no CRDT can undo. A shoe can't be in two boxes. That's why PulseStream's **Drop inventory stays single-writer** (or split into per-region allocations, covered in [Case study 2](#sd-case-flash-sale)).

## The Azure blueprint and code

### PulseStream's journey: two regions, then three

**Stage 1 (after the incident): two-region active-active for reads, home-region for writes.**

```mermaid
flowchart TB
  U["Users worldwide"] --> FD["Azure Front Door Premium<br/>anycast, WAF, caching"]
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

**Stage 2 (100M DAU): three regions, every region live.**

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
| Video files | Replicated objects | Blob Storage RA-GZRS + Front Door cache | None (immutable) | Minutes (re-upload possible) | Seconds (served from cache/edge) |
| Likes, views | Multi-writer counters | Cosmos DB / Managed Redis | CRDT-style counters | Seconds | Seconds |
| Follows, wishlists | Multi-writer sets | Cosmos DB | OR-Set style merge (custom resolver) | Seconds | Seconds |
| Comments | Multi-writer, append-only | Cosmos DB | Append-only, so no overwrite conflicts; edits via LWW | Seconds | Seconds |
| Profiles | Home region | Cosmos DB partitioned by user | LWW on rare cross-region edits | Seconds | Under a minute |
| DMs | Home region per conversation | Cosmos DB | Single writer per conversation | Seconds | Under a minute |
| Orders | Home geography | Azure SQL per geography + failover group | Single writer | ~Zero for confirmed orders (outbox + idempotency) | Minutes |
| Drop inventory | Single global writer, per-region allocations | Azure SQL / Cosmos DB strong in one region | No multi-writer allowed | Zero | Minutes (Drops pause during failover) |
| Creator payouts ledger | Single writer | Azure SQL failover group | None (human-decided failover) | Zero tolerated → reconcile | Hours acceptable |
| Sessions | Stateless tokens | None (JWT) + Redis for revocation list | N/A | N/A | Seconds |

### Azure building blocks

| Need | Azure service | Key settings |
|---|---|---|
| Survive a data centre | **Availability zones** | Zone-redundant SKUs for App Service, Container Apps environments, AKS node pools, SQL, Cosmos DB, Redis, Storage (ZRS/GZRS) |
| Global HTTP routing | **Front Door Standard/Premium** | Origin groups, priority/weight, health probe path and interval, Private Link origins |
| DNS-level routing | **Traffic Manager** | Priority/performance/geographic, probe interval, TTL |
| Multi-writer data | **Cosmos DB** with multi-region writes | Regions list, conflict resolution policy per container, consistency level, preferred regions in the SDK |
| Relational DR | **Azure SQL failover groups** / active geo-replication | Read-write and read-only listeners, failover policy, grace period |
| Cache in many regions | **Azure Managed Redis** active geo-replication | Linked caches in each region; CRDT-based merge for supported types |
| Object storage | **Storage** GRS / RA-GRS / GZRS / RA-GZRS | Read access to the secondary; customer-managed failover |
| Messaging | **Service Bus Geo-Replication** (Premium) / Geo-DR | See [Chapter 11 of Messaging](#messaging-operations) |
| VMs | **Azure Site Recovery** | Replication policy, recovery plans, test failovers |
| Rehearsal | **Azure Chaos Studio** | Zone-down, network latency, VM shutdown, dependency faults |

**Paired regions.** Many Azure regions have a **paired region** in the same geography (Central India pairs with South India). Pairs get sequential platform updates (so both aren't updated at once) and are the default target for geo-redundant storage. But **newer regions may not have a pair**, and for active-active you choose your own regions anyway. Check the current region list.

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

Cosmos DB gives you three conflict modes for multi-region writes:
1. **Last writer wins** on `_ts` or a numeric field you choose (default).
2. **Custom with a merge stored procedure**: the database runs your procedure to merge.
3. **Custom without a procedure**: conflicts land in a **conflicts feed**; a background worker reads and resolves them.

**Edge cases and exceptions:**

- **`_ts` is in seconds.** Two edits in the same second tie on `_ts`. Where that matters, resolve on your own numeric field, such as a hybrid logical clock value (check the docs for how ties are broken).
- **A conflicts feed nobody reads.** With custom mode and no procedure, unresolved conflicts simply wait. Alert on the feed's backlog like any queue.
- **Session consistency is per client.** If Front Door sends Kunal's next request to another region, that instance doesn't hold his session token, so he may not see his own write. Keep a user's requests in one region where you can, or pass the session token along.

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

The app connects with **preferred regions**, so each instance reads and writes to its nearest region and fails over automatically:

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
1. Keep a map: region → count.
2. **Increment**: only ever add to **your own region's** slot.
3. **Value**: sum all slots.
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

> **Try this yourself:** create three `GCounter`s for India, Europe and US. Increment each a different number of times. Merge them in every possible order (India←Europe then ←US, US←India then ←Europe…), including merging the same copy twice. Every final value should be identical. That's the "conflict-free" promise you can see with your own eyes.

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

A **failover group** replicates a set of databases to a server in another region and gives you **two stable endpoints**:
- **Read-write listener** `<group-name>.database.windows.net`: always points to the current primary.
- **Read-only listener** `<group-name>.secondary.database.windows.net`: points to the readable secondary.

Your connection string uses the listener, so after failover **no app config changes** are needed.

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

> **Watch out!** With a Microsoft-managed (automatic) failover policy, Azure waits for the grace period before failing over with data loss, because it's protecting you from unnecessary loss during a temporary glitch. That's exactly why PulseStream's database stayed stuck for the "one-hour" window. For critical systems, **own the decision**: use customer-managed failover, with a runbook and a time-boxed rule for when to force it. Microsoft's guidance currently leans the same way; check the latest failover-group docs.

### Storage redundancy at a glance

| Option | Copies | Survives | Read secondary? |
|---|---|---|---|
| LRS | 3 in one data centre | Disk/rack failure | No |
| ZRS | 3 across zones | Zone failure | No |
| GRS | LRS + async LRS in paired region | Region failure (after failover) | No |
| RA-GRS | GRS + read endpoint | Region failure; reads during outage | Yes |
| GZRS | ZRS + async LRS in paired region | Zone and region failure | No |
| RA-GZRS | GZRS + read endpoint | Zone and region failure; reads during outage | Yes |

Geo-replication for storage is **asynchronous**. Microsoft documents a typical recovery point in minutes with no SLA on that number, so check the current docs. **Customer-managed failover** lets you promote the secondary yourself when the primary region is down.

Before you press it, read the account's **Last Sync Time**: everything written before it is safely in the secondary, and everything after it is lost by an unplanned failover. And after failover the account is locally redundant in its new region until you turn geo-redundancy back on (check the current docs), so add "re-enable geo-replication" to the runbook. More in [Azure Infrastructure · Ch 7 — Storage redundancy and what failover actually does](#az-bcdr/h-storage-redundancy-and-what-failover-actually-does).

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

- [ ] Every critical tier is **zone-redundant** in every region before you add regions.
- [ ] RPO and RTO are written **per feature**, agreed with the business, and visible on the wall.
- [ ] Health probes check **readiness** (can serve a real read and write), not just "process is up".
- [ ] Regions in active-active run at a load that leaves room to absorb a failed region (e.g., three regions each ≤ ~60% of total capacity).
- [ ] Data with global invariants (money, stock) has **one writer**, or per-region allocations.
- [ ] Multi-writer containers have an **explicit, tested** conflict resolution policy.
- [ ] Failover authority is written down: who decides, within what time box, without asking whom.
- [ ] **Fencing** steps come before promotion in every runbook.
- [ ] Region evacuation is **drilled** at least twice a year in production; measured RTO/RPO recorded.
- [ ] Secrets, images, quotas and DNS records exist in **every** region (no "it was only in India" surprises).
- [ ] Data residency rules are encoded in routing and data placement, not just in a policy document.
- [ ] Failback is a planned, reconciled operation, never automatic.

## Back-of-the-envelope

**1. Cross-region write latency.** A checkout makes 4 sequential writes. With synchronous replication from Central India to West Europe (~120 ms round trip):

```text
4 writes x 120 ms = 480 ms of pure physics per checkout
```

Async local writes (~5 ms each): `4 × 5 = 20 ms`. That's why sync cross-region replication is reserved for tiny, critical data.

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

Cross-region data transfer is billed (egress between regions), so this is a **real cost driver**. Check the current inter-region bandwidth prices.

**3. Capacity headroom.** Three active regions, each must survive losing one:

```text
If one region fails, the other two carry 100%.
Each region must handle 50% of global peak.
Normal share per region = 33%
  -> run each region at <= 33/50, about 66% of
     its capacity at peak.
```

> **Mini-challenge:** Ishaan asks for a fourth region, in Southeast Asia, so each region "has less to do". If every region must still survive losing one, how hard can each region run at peak now?

<details><summary>Answer</summary>

With four regions, losing one leaves three, so each must handle a third of global peak. Normal share is a quarter. So run each at up to 25/33, about 75% of its capacity. More regions mean less idle headroom per region, which is one real argument for the fourth, alongside latency for users nearby.

</details>

**4. Cost multiplier (rough).** Compared with one region:
- Compute: ~1.5–2× (each region sized for 50% of peak instead of one sized for 100%).
- Data: ~3× storage for globally replicated data, plus multi-region write pricing where applicable.
- Network: inter-region replication egress, plus Front Door.
- People: more on-call complexity and more testing.

A common rule of thumb is that **active-active across three regions costs roughly 2–3× a single region**. Use your own numbers; don't quote this one to finance.

**5. The cost of downtime.** If PulseStream's Drops generate a large share of revenue during peak hours, compare: (revenue per minute at peak × expected outage minutes per year at each DR level) vs the yearly cost of each level. That comparison, not fashion, should pick your strategy.

## Production war stories

> **Production war story: the health check that lied.** In a drill, PulseStream disabled the West Europe database. Front Door kept sending users to West Europe for 40 minutes, because `/healthz` returned 200: the web server was fine. Users got errors on every write. The fix: `/healthz/ready` checks a cheap read **and** write path through the real dependencies, with a short timeout. Also: the dependency check is per region, so one global dependency can't mark every region unhealthy at once.

> **Production war story: the "last" sneakers sold twice.** Before the inventory redesign, a test with two active regions sold **the final pair** of a Drop in both India and Europe within 30 ms. Both regions decremented their copy of `stock = 1` to 0, replicated, and LWW picked one value: `0`. The database looked fine. Two customers had confirmation emails for one shoe. The fix: Drop inventory is **single-writer**, or split into **per-region allocations** (India gets 4,000 pairs, Europe 3,500, US 2,500, rebalanced centrally). See [Case study 2](#sd-case-flash-sale).

> **Production war story: a well-known public one.** In February 2017, a major cloud provider's object-storage service in one large region went down for several hours after a command meant to remove a small number of servers removed far more than intended. Many sites that relied only on that region broke, including, famously, the provider's own status dashboard. The lessons are general: **avoid single-region dependencies for critical paths**, make sure your status page doesn't depend on what it reports on, and put guardrails on tools that can remove capacity.

## Interview corner

**Q: Active-active means zero data loss. True?**
False. Active-active means **no standby to wake up**, so RTO is low. Data loss depends on replication: async replication between active regions still loses the unreplicated tail when a region dies. Zero RPO needs synchronous replication (slow across regions) or designs where losing the tail is harmless (idempotent, re-derivable data).

**Q: How would you keep a like counter correct when two regions accept likes at the same time?**
Don't store a single number with last-write-wins. Use a **CRDT counter**: a PN-Counter with a slot per region, merged by taking the max per slot. Or use a store that does this for you (Azure Managed Redis active geo-replication for counters), and aggregate periodically into the durable record.

**Q: What's split brain and how do you prevent it?**
Two regions both believing they're the primary writer. Prevent it with **one source of truth** for who's primary, **fencing** the old primary before promoting the new one, and a **witness or quorum** in a third location for automated decisions.

**Q: Traffic Manager or Front Door for failover?**
Front Door for HTTP(S): failover happens per request at the edge, without waiting for client DNS caches. Traffic Manager for non-HTTP protocols, or as a backup DNS layer. Mention the trade-off: Front Door is in the data path, so it's a dependency you plan around too.

More in the [Tier 2](#sd-interview-tier2) and [Tier 3](#sd-interview-tier3) interview banks, and the full [flash-sale case study](#sd-case-flash-sale).

## Check your understanding

1. Your three regions all run active-active with asynchronous replication. One dies. Can you lose data?

<details><summary>Answer</summary>

Yes: whatever hadn't replicated yet. Active-active removes the wait for a standby (RTO), not the unreplicated tail (RPO).

</details>

2. Why can a 30-second DNS TTL still leave some clients on a dead region for many minutes?

<details><summary>Answer</summary>

Some resolvers and clients ignore TTLs, and pooled connections never re-resolve DNS until they're recycled. Front Door avoids both, because the client never needs a new address.

</details>

3. Which data must stay single-writer even in an active-active design?

<details><summary>Answer</summary>

Anything with a global invariant: money, Drop inventory, "only 10,000 pairs". No merge can undo selling the last pair twice. Use one writer, or per-region allocations.

</details>

4. What goes wrong if you promote South India before fencing a partly working Central India?

<details><summary>Answer</summary>

Split brain: two writers for single-writer data, and conflicting writes that have to be untangled by hand (the 31,000 comments). Fence first, then promote.

</details>

5. Your readiness probe checks the shared global database. What happens when that database blips?

<details><summary>Answer</summary>

Every region looks unhealthy at once, and failover has nowhere to go. Health checks should be deep enough for each region, but never depend on one thing that all regions share.

</details>

6. Two regions, or three, for a product that must survive losing one region at peak?

<details><summary>Answer</summary>

Two regions must each run at 50% or less of their capacity; three can run at about 66%. Three costs more in replication and operations, but wastes less idle capacity and serves more users nearby.

</details>

## Key takeaways

1. **Zones first, regions second.** Most failures are smaller than a region.
2. **RPO and RTO are per feature**, decided with the business, and proven by drills.
3. The DR ladder runs from backup to active-active; **cost and complexity rise at every step**.
4. **Front Door** fails over per request; **DNS-based** routing waits for caches.
5. The speed of light makes **synchronous cross-region writes expensive**. Use them only where loss is unacceptable.
6. Prefer **home-region** (single writer per record) designs; use **CRDTs or merges** for data that's naturally multi-writer; keep **global invariants single-writer**.
7. **Last-write-wins is lossy**, and clocks make it worse.
8. Prevent **split brain** with one source of truth, fencing and a witness.
9. Decide **who presses the failover button** before you need it. Failback is a planned migration, not a reflex.
10. **Untested DR is a hope, not a plan.**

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
