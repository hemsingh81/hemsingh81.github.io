---
title: Interview bank · Tier 3, staff and principal
track: System Design
date: 2026-12-01
summary: Eighteen staff- and principal-level system design questions, from active-active conflicts and region outages to six full design rounds, each with model answers, red flags and hard interviewer follow-ups.
---

## In short

This is the deep end. Tier 1 checked that you know the building blocks. Tier 2 checked that you can scale them and survive their edge cases. Tier 3 checks something different: **can you be trusted with a whole platform, a whole team and a whole budget?** Questions Q41–Q52 are the judgement questions a staff or principal engineer gets. Q53–Q58 are six complete design rounds, walked through the way a strong candidate would run them, with numbers, diagrams, failure modes and a plan for month 1, 6 and 12.

PulseStream is at **100 million daily active users**. Every answer uses it.

## What changes at staff and principal level

Here's the uncomfortable truth: at this level, **knowing the right answer is not enough**. The interviewer assumes you know what a quorum is. What they're really testing is whether you can make a good decision when the requirements are fuzzy, the trade-offs are expensive, and three teams disagree.

Ira Deshpande, PulseStream's CTO, put it bluntly when she interviewed her first principal engineer: *"A senior engineer tells me how to build it. A principal tells me whether we should build it, what it will cost us in two years, and how we'll know if we were wrong."*

| Lens | Senior answer | Staff / principal answer |
|---|---|---|
| **Scope** | One service, done well | Many systems, many teams, and the seams between them |
| **Ambiguity** | Waits for clear requirements | Turns fuzzy goals into explicit requirements and writes the assumptions down |
| **Trade-offs** | "It depends" | "It depends on X. At our numbers, X is true, so I choose A, and here's what would make me switch to B." |
| **Failure** | Mentions retries | Starts from the blast radius: what breaks, for whom, for how long, and how we stop it spreading |
| **Cost** | Ignores it, or guesses | Builds a unit-cost model: cost per 1,000 users, per order, per video minute |
| **Change** | Designs the end state | Designs the **migration path** and keeps every step reversible |
| **People** | Solves it alone | Names who must agree, who owns what, and how decisions are recorded |
| **Saying no** | Builds what's asked | Pushes back with data when a request is risky or unnecessary |

### The answer shape that works

Strong staff answers almost always follow the same arc. Learn it once and use it for every question on this page.

```mermaid
flowchart TB
  A["1 · Clarify<br/>users, scale, what 'good' means"] --> B["2 · Frame the decision<br/>what are we really choosing between?"]
  B --> C["3 · Options with trade-offs<br/>at our numbers, not in general"]
  C --> D["4 · Recommend<br/>pick one and say why"]
  D --> E["5 · Failure and blast radius<br/>what breaks, for whom, how long"]
  E --> F["6 · Rollout and reversibility<br/>how we get there safely"]
  F --> G["7 · How we'd know<br/>metrics, SLOs, kill switches"]
```

> **Aha!** Step 6 is the one most candidates skip, and it's the one principals care about most. Any architecture looks great on a whiteboard. The hard part is getting from today's system to that one **without a single bad night**.

### How these answers are scored

Interviewers at this level usually score four things:

1. **Judgement:** did you pick sensible defaults and justify them with numbers?
2. **Depth on demand:** when pushed on one area, can you go three levels down?
3. **Failure thinking:** do you volunteer the ways your design breaks?
4. **Communication:** could a VP and a junior engineer both follow you?

Every question below includes **What great candidates add** (the details that move a "hire" to a "strong hire") and **Red flags** (the answers that quietly end the interview).

---

## Part A · Staff and principal judgement questions

### Multi-region and consistency

### Q41. PulseStream runs active-active in three regions. Two users edit the same data in different regions at the same moment. How do you handle conflicting writes?

**Short answer:** First, **design conflicts away**: give every entity a single home region or a single writer wherever possible. Second, for data that is naturally mergeable (likes, view counts, carts), use **CRDTs** so every region can write and the results merge automatically. Third, use **last-writer-wins** only where losing an update is acceptable. Money and stock never go active-active without a single writer.

**Full answer:**

The trap in this question is answering "we'll use last-writer-wins" and stopping. LWW is a policy for *throwing data away*. Sometimes that's fine. Often it isn't.

A principal answer starts by **classifying the data**, because conflicts are a per-feature problem, not a per-database problem:

| Data | Conflict likely? | Strategy | Why |
|---|---|---|---|
| **Profile edits** (bio, avatar) | Rare: one person edits their own profile | Home-region writes, field-level LWW as a fallback | Losing one of two near-simultaneous bio edits is acceptable |
| **Likes and view counts** | Constant | **CRDT counter** (each region keeps its own count; the total is the sum) | Additions commute: order doesn't matter, nothing is lost |
| **Comments** | None: append-only | Insert-only with globally unique IDs; order by hybrid logical clock | You never overwrite a comment, so there's nothing to conflict |
| **Shopping cart** | Occasional (phone and laptop) | **OR-set CRDT** (add and remove sets that merge) | Merging both devices' items is what users expect |
| **Drop stock** | Constant at peak | **Single writer**: one region owns each Drop's stock | Overselling a limited edition is a real-money, real-trust failure |
| **Payments and ledger** | Must never happen | Single write region, strong consistency, idempotency keys | Correctness beats latency |

```mermaid
flowchart TB
  FD["Azure Front Door<br/>routes each user to the nearest region"] --> EU["EU region"]
  FD --> IN["India region"]
  FD --> US["US region"]
  EU --> RT{"Which data?"}
  IN --> RT
  US --> RT
  RT -->|"likes, carts"| CRDT["Write locally<br/>CRDT merge everywhere"]
  RT -->|"profile"| HOME["Forward to the user's<br/>home region"]
  RT -->|"stock, money"| OWNER["Forward to the single<br/>owning region"]
```

**How the CRDT counter works, in plain words.** Each region keeps its own number: `{EU: 1,200, IN: 3,400, US: 900}`. A region only ever increments its own slot. When regions sync, each slot takes the **maximum** value it has seen. The displayed total is the sum. Because "take the max of each slot" gives the same answer no matter what order the syncs arrive in, there's nothing to resolve. For likes you can undo, keep a second set of slots for decrements (a PN-counter).

**On Azure:** Cosmos DB with **multi-region writes** lets every region accept writes. You choose a conflict resolution policy per container:

- **Last-writer-wins** on `_ts` or on a custom numeric path (for example a version you assign).
- **Custom**: a merge stored procedure, or leave conflicts in the **conflicts feed** and resolve them in your own code.

For the CRDT counters, the cleanest design is one document per region per counter (`post123:EU`, `post123:IN`, `post123:US`). Each region only writes its own document, so there are no conflicts at all, and you sum them on read or in a background job.

Keep stock and the ledger in a container (or account) with a **single write region**. Remember that Cosmos DB's **Strong** consistency level isn't available with multi-region writes, which is exactly why the "must never conflict" data lives elsewhere.

**What great candidates add:**
- They make **conflict rate an SLI**: a sudden jump in conflicts usually means a routing bug.
- They use **server-assigned versions or hybrid logical clocks** for LWW, never raw device clocks.
- They explain that "home region" also simplifies data residency (Q51).

**Red flags:**
- "Cosmos DB handles conflicts for us," with no idea what it does with the losing write.
- Using LWW for stock or balances.
- Assuming clocks across regions agree to the millisecond.

**Follow-up:** *You chose LWW on timestamps for profiles. One region's clock is 3 seconds fast. What happens?*
That region silently wins every conflict for 3 seconds' worth of writes, even when its write was actually older. The fix is to stop trusting wall clocks for ordering. Use a **hybrid logical clock** (wall time plus a counter that only moves forward and always exceeds anything it has seen), or a per-entity **version number** incremented on every write, with the region ID as a tie-breaker. Cosmos DB lets you point LWW at a custom numeric path, so you set that path to your version.

**Follow-up:** *Kunal moves from Pune to Berlin for a year. His home region is India. Now every profile write crosses the world. What do you do?*
Make home region **movable**. Track write locality: if most of a user's writes come from another region for, say, two weeks, schedule a migration. Pause writes for that user for a moment, copy their data, flip the home-region pointer in the routing table, and resume. Residency rules may forbid the move for some data (Q51), so the migration checks policy first. Reads were always local, so Kunal only noticed slow saves.

**Follow-up:** *A network partition heals and the conflicts feed has 2 million entries. How do you process them safely?*
Treat it like any backlog: resolve **idempotently** (re-running a resolution gives the same result), in parallel by partition key, with rate limits so you don't starve live traffic. Prioritise by impact (carts before bios). Alert if the backlog isn't shrinking. Afterwards, the postmortem asks why 2 million conflicts happened at all: conflict-free designs should produce very few.

### Q42. Product wants "strong consistency everywhere, to be safe". How do you choose consistency per feature, and how do you defend it?

**Short answer:** Ask one question per feature: **"What does the user see go wrong if this is a few seconds stale, and what does that cost us?"** Then pick the weakest model that keeps that cost acceptable. Defend it in the product's language: user-visible behaviour, latency and money, not "CAP theorem".

**Full answer:**

"Strong everywhere" sounds safe. In a global system it means every like, every comment and every feed load waits for agreement across regions. That's often 100–200 milliseconds of extra latency per write, more database throughput consumed, and lower availability during a network problem. **Safety you pay for on every single request should buy something.**

Here's the table you'd bring to the product meeting:

| Feature | If it's stale for a few seconds… | Model | On Azure |
|---|---|---|---|
| Home feed | A post appears 3 s later. Nobody notices. | Eventual | Cosmos DB Eventual or Consistent prefix |
| Like count | "1.2M" vs "1.2M". Invisible. | Eventual, approximate display | CRDT counters (Q41) |
| **My own new post** | "I posted and it vanished!" Support tickets. | **Read-your-writes** | Cosmos DB **Session** consistency with the session token |
| Comments thread | A reply shows before the comment it replies to. Confusing. | **Causal / consistent prefix** | Per-thread partition key plus consistent prefix |
| Direct messages | Messages out of order. Very confusing. | Per-conversation ordering | Single writer per conversation (sequence numbers) |
| **Drop stock** | We sell 1,050 of 1,000 pairs. Refunds, angry creators, press. | **Strong / linearizable** | Single-region strong store, conditional decrement |
| **Payments** | Double charge. Regulators. | **Strong + idempotent** | Azure SQL (Hyperscale) in one write region |

Notice that only **two rows** need strong consistency, and both are small, well-bounded datasets.

The same table on two axes (judgement placements): strong consistency is affordable where the harm is real and the volume is small.

```mermaid
quadrantChart
  title Harm if stale vs request volume
  x-axis Little harm if stale --> Real harm if stale
  y-axis Low request volume --> High request volume
  quadrant-1 Session or causal
  quadrant-2 Eventual is right
  quadrant-3 Low stakes
  quadrant-4 Strong is affordable
  Home feed: [0.18, 0.85]
  Like count: [0.3, 0.72]
  Own new post: [0.58, 0.8]
  Comments thread: [0.78, 0.7]
  Direct messages: [0.64, 0.6]
  Drop stock: [0.72, 0.3]
  Payments: [0.85, 0.15]
```

**Defending it.** Translate each choice into a sentence the product manager can repeat to their boss:

- *"If we make likes strongly consistent worldwide, every like waits for three continents to agree. That's slower taps for 100 million people, to make a number nobody reads to the digit exactly right."*
- *"Your own posts will always show up for you immediately. Other people might see them a second or two later, which is how every major social app works."*
- *"Stock and payments are strongly consistent. We will never oversell a Drop or charge anyone twice."*

Then **write it down**: an ADR per decision, with the user-visible behaviour, the reason, and what would make you revisit it.

**What great candidates add:**
- Cosmos DB's five levels mapped clearly: Strong, Bounded staleness, Session, Consistent prefix, Eventual.
- The insight that **read-your-writes** solves most "consistency" complaints, and it's cheap.
- A test plan: fault injection and history checking, not "we tested it on my laptop".

**Red flags:**
- Agreeing to strong everywhere to avoid an argument.
- Picking eventual everywhere and hand-waving stock.
- Explaining the decision in jargon the product team can't use.

**Follow-up:** *The product manager insists the like count must be exact and live, because creators screenshot it.*
Give them exactness where it matters. Show a live **approximate** count in the app ("1.2M"), and an **exact** count on the creator dashboard that's reconciled every minute from the CRDT slots. Creators screenshot the dashboard. If they still want exact-live everywhere, put the latency and cost on the table and let them decide in writing.

**Follow-up:** *How do you prove the system actually gives the consistency you claim?*
Run **history-checking tests**: many clients do reads and writes while you inject faults (Chaos Studio for zone or network faults), record every operation with timestamps, then feed the history to a checker that verifies it is consistent with the claimed model (linearizability checkers such as Porcupine or Knossos, the Jepsen approach). Also monitor in production: for example, log when a user's read returns an older version than their last write (a read-your-writes violation counter).

**Follow-up:** *Session consistency needs the session token. What happens when the mobile app talks to two different backend services?*
The token is per Cosmos DB client session. If service A writes and service B reads, B doesn't have A's token, so the user may not see their own write. Fixes: pass the session token (or a "last write version") back to the client and forward it to whichever service reads next, or route the read through the same service that wrote. This is a classic real-world bug, so naming it is a strong signal.

### Growth, change and cost

### Q43. How do you design PulseStream so it can grow 10× without a rewrite?

**Short answer:** You don't build for 10× now. You **find the next bottleneck in every layer, keep the expensive-to-reverse decisions right, and leave seams** (stateless compute, partitionable keys, async boundaries, cells) so scaling becomes configuration and capacity, not redesign. Then you prove it with a 10× load test.

**Full answer:**

Ten times PulseStream is a billion daily users. Nobody builds that on day one, and nobody should. The principal skill is knowing **which decisions are cheap to change later and which aren't**.

**Expensive to reverse (get these right now):**

| Decision | Why it's hard to change later |
|---|---|
| **Partition / shard key** (user ID, creator ID, tenant) | Changing it means moving every row |
| **ID format** (64-bit, time-sortable, globally unique) | Baked into URLs, caches, other teams' databases |
| **Public API contracts** | Mobile apps in the wild stay old for years |
| **Tenancy and data-residency model** | Legal and data-placement consequences |
| **Sync vs async boundaries** | Changing a call chain to events reshapes failure behaviour everywhere |

**Cheap to change (defer these):** instance sizes, cache sizes, number of shards (if the key is right), which managed service tier you use, most internal service boundaries.

**The seams that make 10× boring:**

1. **Stateless compute** everywhere: scaling is "more replicas".
2. **Data partitioned by a key that spreads load**, even if you only have one partition today.
3. **Queues between producers and slow consumers**, so spikes are absorbed rather than passed on.
4. **Idempotency** on every write, so retries at higher load don't corrupt data.
5. **Limits as configuration**: rate limits, pool sizes, timeouts and fan-out caps in config, not code.
6. **Cells** (Q52), so you scale by adding copies of a proven unit rather than growing one giant system.

**Then find the curve, not just the number.** Some components scale linearly with users (API servers). Some scale **super-linearly**: fan-out on write (a post goes to N followers), N×N service chatter, all-pairs comparisons. A 10× user growth can be a 100× growth in fan-out work. Ask of every component: *"If users grow 10×, does this grow 10×, or more?"*

**Prove it.** Run Azure Load Testing at 10× expected peak against a production-like environment, watch where latency bends, and keep a **headroom table**:

| Component | Today's peak | Tested limit | Headroom | Next bottleneck |
|---|---|---|---|---|
| API (Container Apps) | 175k req/s | 900k req/s | 5.1× | Database connections |
| Feed store (Cosmos DB) | 1.2M RU/s | 4M RU/s | 3.3× | Hot partitions for celebrities |
| Redis | 3M ops/s | 8M ops/s | 2.7× | Network bandwidth per node |

*(Illustrative numbers.)* The lowest headroom is your next project.

**What great candidates add:**
- They distinguish **organic 10×** (a year away) from **spike 10×** (a viral creator tonight), which needs load shedding, not capacity.
- They mention the **people** side: on-call load, deploy frequency and team boundaries also have to scale.
- They name a decision they'd deliberately **not** make yet.

**Red flags:**
- "We'll use microservices and Kubernetes, so it scales."
- Designing for a billion users on day one.
- No load test, just confidence.

**Follow-up:** *What would you deliberately NOT build yet?*
Multi-region active-active for features that don't need it, a custom database, a service mesh, a global event-sourcing platform. Each is expensive to run and easy to add later **if** the seams exist. The rule: build the seam now, build the scale when the headroom table says so.

**Follow-up:** *The 10× arrives as one night: a celebrity creator goes viral and traffic jumps 10× in 6 minutes.*
Capacity can't save you; autoscaling takes minutes. You need **load shedding and graceful degradation**: protect the core paths (watch, post, buy), shed or degrade the rest (recommendations become "trending", view counts freeze), admission queues for checkout, and aggressive caching of the celebrity's content. Pre-warm when you know a big moment is coming (marketing tells you about Drops).

**Follow-up:** *Which metric tells you that you're three months from a scaling wall?*
The **headroom trend** per component: tested limit divided by peak, plotted weekly. If database headroom drops from 3× to 2× in a quarter, extrapolate the line. Add saturation signals: connection pool usage, partition-level throughput, queue age. Walls rarely arrive unannounced; they're on a graph nobody looks at.

### Q44. A whole Azure region goes down in the middle of a global Drop. Walk me through the first 30 minutes.

**Short answer:** Detect in under 2 minutes, declare an incident with clear roles, **let pre-agreed automation move traffic** (Front Door health probes), protect the databases with the failover you designed for, decide with the business whether to pause or extend the Drop, communicate early, and **don't fail back** until things are calm.

**Full answer:**

This is a "show me you've done this" question. The interviewer wants **sequence, roles and decisions**, not a list of services.

| Time | What happens | Who |
|---|---|---|
| **0–2 min** | Synthetic probes and Front Door health probes fail for the West Europe origins. Alerts fire on error rate and availability SLO burn. | Automation, on-call |
| **2–5 min** | On-call declares a Sev 1. **Incident commander** (IC) assigned: Nikhil Bose. Roles: ops lead, comms lead, scribe. A bridge opens. | Nikhil |
| **3–6 min** | **Is it us?** Check the change log: any deploy or config change in the last hour? Check Azure Service Health. If it's our deploy, roll back instead of failing over. | Ops lead |
| **5–8 min** | Front Door has already shifted traffic to healthy origins (health probes, priority/weight routing). Confirm the other regions are absorbing it: CPU, connection pools, queue depth. | Gauri Patil (edge) |
| **6–10 min** | **Data layer.** Cosmos DB: confirm the account failed over write region (service-managed failover) or trigger it. Azure SQL ledger: decide **planned vs forced** failover of the failover group. Forced may lose the last seconds of writes, so the ledger's reconciliation (Q58) must run afterwards. | Tanvi Reddy |
| **8–12 min** | **Capacity.** The other regions now take 50% more traffic. Raise autoscale ceilings, confirm quota, and switch on degradation: recommendations off, view counts frozen, video quality capped. | Ops lead |
| **10–15 min** | **Business decision**: Ishaan and Ira decide whether to **pause the Drop**, extend it by an hour, or keep going with admission queueing. Stock is owned by one region (Q41); if that was the failed region, stock ownership moves only after the database failover is confirmed. | IC with Ishaan |
| **10–15 min** | **Comms**: status page, in-app banner, creator channel. "Drop paused, you won't lose your place." | Comms lead |
| **15–30 min** | Stabilise. Watch error budget burn, queue ages, payment success rate. Freeze all deploys. Start a timeline for the postmortem. | Everyone |
| **When the region returns** | **Do not fail back immediately.** Wait for stability, reconcile data, warm caches, then shift traffic back gradually. | IC |

```mermaid
flowchart TB
  A["Probes fail in one region"] --> B{"Was it our change?"}
  B -->|"yes"| C["Roll back the change"]
  B -->|"no"| D["Front Door routes traffic<br/>to healthy regions"]
  D --> E{"Write region lost<br/>for stock or ledger?"}
  E -->|"yes"| F["Database failover<br/>then reconcile"]
  E -->|"no"| G["Scale survivors<br/>and degrade extras"]
  F --> G
  G --> H{"Pause the Drop?"}
  H -->|"business decides"| I["Comms to users<br/>and creators"]
  I --> J["Stabilise, freeze deploys<br/>fail back later, slowly"]
```

> **Aha!** The most important work happened **months before**: health probes tuned, regions sized to absorb a lost neighbour (N+1 at region level), runbooks rehearsed in game days, and the "pause the Drop" decision pre-agreed with the business. In a real incident you execute a plan; you don't invent one.

**What great candidates add:**
- **"Is it us?"** as an early step: most outages are self-inflicted.
- The difference between **planned and forced** failover, and what data you might lose.
- A **reconciliation** step after failover for anything financial.

**Red flags:**
- "Azure handles failover automatically" with no detail.
- No roles, no communication, everyone debugging at once.
- Failing back the moment the region looks green.

**Follow-up:** *The surviving regions don't have enough capacity: your quota caps you at 70% of what you need.*
This is why capacity for a lost region must be arranged **in advance**: quota increases agreed ahead of big events, capacity reservations for critical VM sizes, and N+1 region sizing for the core paths. In the moment, shed load: admission queue for the Drop, turn off non-essential features, lower video bitrates (bandwidth and CPU), and prioritise logged-in buyers over anonymous browsers. Serving 70% of users well beats serving 100% badly.

**Follow-up:** *The failed region comes back after 40 minutes. What now?*
Leave traffic where it is. Let the recovered region's databases catch up and verify replication health. Reconcile any data written during the split (ledger reconciliation, conflict feeds). Warm its caches, then move traffic back in steps (10%, 25%, 50%) with hysteresis so you don't flip-flop. Fail back in a calm hour, not during the Drop.

**Follow-up:** *How do you know your failover actually works before you need it?*
Game days. Chaos Studio can inject zone and dependency faults, and you can block a region at Front Door in a controlled test. Run a full region evacuation every quarter during a normal hour, measure time to recover, and fix whatever surprised you. If you've never failed over, you don't have a disaster recovery plan, you have a hope.

### Q45. p99 latency for the home feed doubled overnight. PulseStream has 200 services. How do you find the cause?

**Short answer:** Confirm it's real and **scope it** (which endpoint, region, zone, client, since exactly when). Correlate with **changes** (deploys, config, traffic mix, dependency versions). Then follow **slow traces**, not averages, down the critical path. The usual culprits are queueing near saturation, thread-pool starvation, connection pools, GC pauses, cache hit ratio drops, retries, and fan-out tail amplification.

**Full answer:**

Two hundred services means you can't "look at everything". You need a **funnel** that narrows the search fast.

Here's the funnel the four steps below walk through:

```mermaid
flowchart TB
  s["Feed p99 doubled"] --> sc{"p50 flat,<br/>only p99 up?"}
  sc -->|"yes"| tail["Tail causes<br/>pauses, contention, a slow minority"]
  sc -->|"no"| broad["Whole distribution slower<br/>look for a shared cause"]
  tail --> split["Split by region, zone,<br/>endpoint, version, segment"]
  broad --> split
  split --> chg{"Does a change line up<br/>with the window?"}
  chg -->|"yes"| cohort["Compare cohorts<br/>roll back the change"]
  chg -->|"no"| trace["Slowest 1% of traces<br/>time on the critical path"]
  trace --> sus["Check the usual suspects<br/>pools, GC, cache hit ratio,<br/>retries, fan-out"]
```

**Step 1: confirm and scope.** Is it p99 only, or p50 too? A p50 that's flat while p99 doubles points at **tail** causes (pauses, contention, a slow minority of calls). Split the metric by region, zone, endpoint, app version and customer segment. "Only Android in India" is a very different bug from "everything in every region".

**Step 2: what changed?** Pull the change timeline for the window: deploys across all 200 services, feature-flag flips, config pushes, infrastructure changes, dependency upgrades, and **traffic mix** (did a new country launch? did a celebrity go live?). Most regressions line up with a change. Feature flags and progressive rollouts make this easy, because you can compare cohorts.

**Step 3: follow the slow requests.** In Application Insights (or any OpenTelemetry backend), take the slowest 1% of feed requests and look at their **end-to-end transactions**. Ask: where does the time go on the **critical path**? A slow span in a parallel branch that isn't on the critical path doesn't matter.

**Step 4: know the usual suspects.**

| Suspect | Signature | Check |
|---|---|---|
| **Queueing near saturation** | Latency explodes as utilisation passes ~70–80% | CPU, pool usage, request queue length |
| **.NET thread-pool starvation** | Bursts of slowness, rising thread count, sync-over-async code | .NET runtime counters: thread-pool queue length |
| **Connection pool exhaustion** | Waits before the call even starts | Pool wait time, `SqlClient` / `HttpClient` metrics |
| **GC pauses** | Periodic spikes, large heaps | GC pause time, allocation rate |
| **Cache hit ratio drop** | More database calls per request | Hit ratio per cache, after a key or TTL change |
| **Retries** | Duplicate dependency calls, slower under errors | Retry counters, dependency call count per request |
| **Fan-out tail amplification** | Feed calls 50 backends; one slow one makes the whole request slow | Fan-out width per request |
| **Cross-zone or cross-region hops** | A dependency moved; every call pays network latency | Dependency location in traces |

**The maths of fan-out**, which interviewers love: if the feed calls **100** backends in parallel, and each backend is slow (above its p99) **1%** of the time, the chance that **at least one** is slow is `1 − 0.99^100 ≈ 63%`. So a "1-in-100" problem in each backend becomes a "most requests" problem for the feed. That's why p99 at the leaves becomes something like p50 at the top. This is the core idea of Dean and Barroso's *The Tail at Scale*.

**Fixes, by cause:** reduce fan-out (precompute, aggregate), **hedged requests** (send a backup request if the first is slower than p95, cancel the loser), tighter per-call timeouts inside a **total deadline budget**, request coalescing, fixing sync-over-async, right-sizing pools, and adding capacity before 70% utilisation.

**What great candidates add:**
- p50 vs p99 shape as the first diagnostic clue.
- The fan-out formula, with real numbers.
- They'd add a **latency budget** per hop so the next regression shows which service broke its budget.

**Red flags:**
- "Add more servers" before finding the cause.
- Looking only at averages.
- Debugging 200 services one by one.

**Follow-up:** *Your traces are sampled at 1%, and the slow requests are rare. The sample doesn't contain them.*
Head-based sampling decides at the start of the request, before you know it'll be slow. Switch to **tail-based sampling** (decide after the request finishes: keep all errors and all slow requests, sample the rest), for example in an OpenTelemetry Collector tier. Also use **exemplars**: link latency histogram buckets to example trace IDs, so the slow bucket points straight at a slow trace.

**Follow-up:** *The regression only appears in one availability zone.*
Something about that zone is different: a noisy neighbour on shared hosts, a degraded network path, a dependency instance that only lives there, or a cache node in that zone that restarted cold. Compare zone-level metrics. Short term, drain the zone at the load balancer; long term, find the asymmetry and fix it.

**Follow-up:** *Nothing changed. No deploys, no config. Latency still doubled.*
Then the **world** changed: traffic mix (one celebrity, one country), data shape (a user now has 2 million followers, so their queries are bigger), data growth crossing a threshold (an index no longer fits in memory, a partition split), certificate or DNS changes at a provider, or a dependency's own regression. "Nothing changed" usually means "nothing **we** deployed changed".

### Q46. Should PulseStream run its own Kafka, Redis and Elasticsearch clusters, or use the Azure managed services? How do you decide?

**Short answer:** Buy the **commodity**, build the **differentiator**. Compare **total cost of ownership**, not the infrastructure line: people time for on-call, upgrades, patching and incidents usually outweighs the price difference. Check the hard limits and the exit cost of the managed service before committing.

**Full answer:**

The classic mistake is comparing one line of the bill: "Event Hubs costs more than three VMs running Kafka." That's true and irrelevant.

**Total cost of ownership:**

```text
TCO per year = infrastructure
             + people  (engineers × share of their time × loaded cost)
             + incidents (expected outages × cost per outage)
             + opportunity cost (what those engineers would build instead)
             − exit value (how easily you could leave)
```

*(Fill in your own numbers; never quote someone else's prices in an interview.)*

**Run it per component:**

| Component | Self-hosted on AKS | Managed on Azure | What usually decides it |
|---|---|---|---|
| Streaming | Kafka (e.g. Strimzi) | Event Hubs (Kafka endpoint) | Do you need Kafka features Event Hubs lacks? If not, managed wins on people cost |
| Cache | Redis on VMs or pods | Azure Managed Redis | Managed: failover, patching, geo-replication handled |
| Search | Elasticsearch / OpenSearch | Azure AI Search | Need custom plugins or very specific relevance tuning? Self-host may win |
| Relational | PostgreSQL on VMs | Azure Database for PostgreSQL / Azure SQL | Managed almost always: backups, HA, patching |

**The questions that decide it:**

1. **Is it differentiating?** PulseStream wins on feed quality, creator tools and Drops. It does not win by running Kafka better than Microsoft.
2. **Do we hit a hard limit?** Every managed service has limits (throughput units, partition counts, index sizes). Map your 3-year forecast against them.
3. **What's the exit cost?** Prefer managed services that speak **open protocols** (Kafka protocol on Event Hubs, Redis protocol, PostgreSQL wire protocol), so leaving is a migration, not a rewrite.
4. **Do we have the skills?** Self-hosting a stateful system at 100M DAU needs real depth. Do you have three people who can be paged at 3 a.m. for it?

**PulseStream's choice:** managed for almost everything; self-hosted only where a managed limit or feature gap is proven, and then with a dedicated platform team owning it.

**What great candidates add:**
- People cost dominates, and on-call **burnout** is a real cost.
- Open-protocol managed services as the lock-in hedge.
- Revisit the decision on a schedule, because both your scale and the services change.

**Red flags:**
- Comparing VM prices to managed prices and stopping.
- "Managed services are always better" or "always cheaper to self-host", without numbers.
- Ignoring hard limits until production hits them.

**Follow-up:** *At 50M users you hit a hard limit on the managed service.*
You should have seen it coming on the headroom chart. Options in order: use the next tier or a dedicated cluster offering; **split the workload** across multiple namespaces/instances (by region or by product area); change the design so less traffic goes through it (batch, compress, filter at source); and only then consider self-hosting for that one workload.

**Follow-up:** *The team says "we can run Kafka for a third of the price".*
Ask them to fill in the TCO formula honestly: who's on call, how many hours a month on upgrades and broker failures, the plan for disk-full and rebalance incidents, and the security patch process. If it still wins after that, and the team has the depth, it may be right. Often the numbers flip once people time is in.

**Follow-up:** *The managed service raises its price 40%.*
That's the exit-cost question arriving. If you built on open protocols, you have a credible alternative, which is also your negotiating position. Meanwhile, optimise usage (retention, compression, right-sizing). Build the alternative only if the new TCO genuinely crosses over.

### Q47. PulseStream's main relational database is 40 TB and near its limits. Migrate it to sharded storage with zero downtime.

**Short answer:** Pick the shard key from real query patterns, put a **routing layer** in front of data access, **backfill** the new shards and keep them in sync with **change data capture**, verify with **shadow reads**, then cut over **reads and then writes** gradually per cohort, keeping **reverse replication** so you can roll back. Never ask the application to dual-write.

**Full answer:**

**Phase 0: choose the shard key.** Look at the top queries by frequency and cost. For PulseStream, almost everything is scoped to a **user** or a **creator**, so `user_id` is the natural key. Then deal with what doesn't fit:

| Problem | Solution |
|---|---|
| Unique usernames across all users | A small **global lookup table** (username → user_id), its own store |
| Queries across users (admin search, analytics) | Search index and analytics store fed by CDC, not the shards |
| Relationships spanning two users (Kunal follows Anushka) | Store both directions, each on its owner's shard; keep them in sync via events |
| Auto-increment IDs that collide across shards | Switch to globally unique, time-sortable IDs (Snowflake-style) **before** the migration |

```mermaid
flowchart TB
  P1["1 · Routing layer in the app<br/>all data access goes through it"] --> P2["2 · Backfill new shards<br/>from a snapshot"]
  P2 --> P3["3 · CDC keeps shards in sync<br/>old database stays the source of truth"]
  P3 --> P4["4 · Shadow reads<br/>compare old vs new, log mismatches"]
  P4 --> P5["5 · Move reads per cohort<br/>1%, 10%, 50%, 100%"]
  P5 --> P6["6 · Move writes per cohort<br/>brief per-user write fence"]
  P6 --> P7["7 · Reverse CDC to the old database<br/>keeps rollback possible"]
  P7 --> P8["8 · Decommission<br/>after weeks of calm"]
```

**The phases, in plain words:**

1. **Routing layer.** One library or service decides "where does user X live?" Today the answer is always "the old database". This is the seam.
2. **Backfill.** Copy a consistent snapshot into the new shards.
3. **CDC.** Stream every change from the old database to the shards (Azure SQL change data capture or change tracking feeding Event Hubs via Debezium, or a managed migration service). The old database is still the source of truth.
4. **Shadow reads.** For a sample of requests, read from both and compare. Log every mismatch. Fix until mismatches are effectively zero.
5. **Move reads** per cohort of users.
6. **Move writes** per cohort. For each cohort: briefly fence writes (milliseconds to seconds), wait for CDC to catch up, flip the routing table, unfence. Now the shards are the source of truth for that cohort.
7. **Reverse replication.** Stream shard changes back to the old database so you can flip back if something goes wrong.
8. **Decommission** only after weeks of stability.

**Why not dual-write from the app?** Because the two writes can't be atomic. One succeeds, one fails, and you have silent divergence. CDC from a single source of truth avoids that.

**On Azure:** the target could be Cosmos DB (partition key `/userId`), Azure SQL databases managed with the elastic database tools (shard map manager), or Azure Database for PostgreSQL elastic clusters (Citus-based; check current status). Hyperscale might also buy years of headroom without sharding at all, which is worth checking first.

**What great candidates add:**
- They ask **"do we need to shard at all?"** first: Hyperscale, read replicas, archiving cold data and moving analytics off the OLTP database often buy years.
- They fix **ID generation** before moving data.
- A **write fence per cohort** instead of a global downtime window.

**Red flags:**
- A weekend downtime window at 100M DAU.
- App-level dual writes.
- No rollback plan once writes have moved.

**Follow-up:** *Shadow reads show 0.01% mismatches. Is that good enough to cut over?*
No, not without knowing **what** they are. Classify them: timing (CDC lag at the moment of comparison: fine), ordering differences in unordered results (fine), real data differences (not fine). Real differences mean a transformation or CDC bug, and at 100M users 0.01% is 10,000 people. Fix until the only mismatches are explainable timing ones.

**Follow-up:** *A feature needs a transaction across two users on different shards: sending money between creators.*
Don't use a distributed transaction. Model it as a **saga** with an idempotent, recorded intent: debit on shard A with a "pending transfer" record, credit on shard B, mark complete; compensate on failure. For money specifically, route it through the ledger (Q58), which is a single strongly consistent system by design.

**Follow-up:** *Writes have been on the shards for three days and you discover a bug. Roll back.*
Because reverse CDC has been keeping the old database current, rollback is a routing change: fence writes for the affected cohort, let reverse CDC drain, flip routing back, unfence. Then fix the bug, re-verify with shadow reads, and try again. If you didn't build reverse replication, rollback means data loss, which is why it's in phase 7.

### Q48. Do the capacity planning and FinOps for PulseStream at 100M DAU. Where does the money go, and how do you control it?

**Short answer:** Build a **traffic model** (DAU → requests → peak), measure **resource cost per request**, add headroom for peaks and zone or region loss, and track **unit costs** (per 1,000 DAU, per order, per video minute). For a video app, **egress bandwidth** usually dwarfs compute. Control it with tagging, showback, budgets, anomaly alerts, reservations for the steady base, autoscaling for peaks, and lifecycle tiers for storage.

**Full answer:**

**The traffic model:**

```text
API requests per day  = 100M DAU × 50 requests per user        = 5 billion
Average QPS           = 5,000,000,000 / 86,400                 ≈ 58,000
Peak QPS (3× average)                                          ≈ 175,000
Drop spikes (short bursts, 3× peak)                            ≈ 500,000
```

**Compute, roughly:** if one vCPU handles ~500 typical API requests per second (measure yours), peak needs `175,000 / 500 = 350 vCPU`. Add 30% headroom and enough to survive losing one of three zones (×1.5) and you're near **700 vCPU** for the API tier at peak. That's a few dozen large nodes: real money, but not the biggest line.

**Video bandwidth, the real giant:**

```text
Watch time per user per day   = 10 minutes = 600 seconds
Average bitrate               = 1 Mbps
Data per user per day         = 600 s × 1 Mb/s = 600 Mb = 75 MB
Total per day                 = 100M × 75 MB = 7.5 PB
Average egress                = 7.5 × 10^15 bytes × 8 / 86,400 s ≈ 694 Gbps
```

Seven and a half petabytes a day. Even at small per-GB rates, **egress and CDN delivery dominate the bill**. This changes priorities: better codecs, adaptive bitrate tuned so phones don't pull 1080p on a small screen, high CDN cache hit ratios, and keeping origin traffic low matter more than shaving API servers.

**Unit economics.** Track a few numbers on the main dashboard:

| Unit cost | Why it matters |
|---|---|
| **Cost per 1,000 DAU per day** | The overall efficiency trend |
| **Cost per video minute delivered** | The biggest variable cost |
| **Cost per order** | Drops and shopping profitability |
| **Cost per creator upload** | Transcoding and storage per piece of content |

**The FinOps operating model:**

1. **Tag everything** (team, product, environment, cost centre); enforce with Azure Policy.
2. **Showback:** each team sees its own costs weekly in Cost Management.
3. **Budgets and anomaly alerts** per team and per subscription.
4. **Reservations / savings plans** for the steady baseline (the capacity you always run); **autoscale** for peaks; **spot** capacity for interruptible batch work like transcoding backfills.
5. **Storage lifecycle**: hot → cool → cold → archive for old videos and logs; delete what nobody needs.
6. **Log and telemetry discipline:** sampling, retention, basic/auxiliary log tiers (check current names).
7. **Architecture reviews include cost**: every design doc has a cost section with unit costs.

**What great candidates add:**
- They find the **dominant cost** (egress here) before optimising anything.
- **Unit costs** rather than total bill: the bill should grow with users, but unit cost should fall.
- Cost as a first-class SLO-like metric owned by engineering, not just finance.

**Red flags:**
- Sizing for average traffic.
- Optimising compute while ignoring bandwidth.
- No headroom for losing a zone.

**Follow-up:** *The CFO says the cloud bill doubled last month. What do you do in the first week?*
Day 1: break the increase down by service, team and tag; it's usually 2–3 line items. Day 2: correlate with changes (a new feature, a log level left on debug, a retention change, a runaway job, cross-region traffic from a misconfigured replica). Days 3–5: quick wins (turn off the runaway thing, fix the retention, right-size). End of week: a written report, plus guardrails so it can't silently happen again (budgets, anomaly alerts, cost section in design review).

**Follow-up:** *How do you forecast capacity for a huge Drop?*
Use history from similar Drops: peak concurrent users per follower of the creator, conversion rate, requests per buyer. Multiply by the creator's audience, add a safety factor, load test that number, pre-scale (raise autoscale floors an hour before), pre-warm caches, and agree quota with Azure in advance. Then compare forecast to actual afterwards and improve the model.

**Follow-up:** *Reservations or autoscale?*
Both. Reserve the **floor**: the capacity you run 24/7 even at the quietest hour. Autoscale everything above it. Reserving peak capacity wastes money most of the day; autoscaling the floor wastes the discount.

### Hard problems at scale

### Q49. Anushka Rathore has 40 million followers. When she posts or goes live, she breaks the cache, the database and the feed. Fix the hot-key problem everywhere.

**Short answer:** Treat celebrities as a **different class of key**. In the feed, use **hybrid fan-out** (push for normal users, pull for celebrities). In the cache, use **local in-process caching, key replication and request coalescing**. In the database, **split hot writes** (sharded counters) and **isolate** hot keys rather than resharding everything. Detect hot keys automatically.

**Full answer:**

One person, three failures:

| Layer | What breaks | Fix |
|---|---|---|
| **Feed** | Fan-out on write: one post = 40M feed inserts | **Pull for celebrities**: followers merge her recent posts at read time |
| **Cache** | Millions of reads/s for one key hit one Redis shard | **L1 in-process cache** (1–5 s TTL) + **key replicas** (`post:123#0` … `#7`) + **request coalescing** |
| **Database** | Likes and comments on one post hammer one partition | **Sharded counters** (N sub-counters, summed on read) + comments partitioned by `postId + bucket` |
| **Live chat** | 5M concurrent viewers | Broadcast via Azure Web PubSub groups; **sample** and rate-limit comments shown |

**Feed: hybrid fan-out.**

```mermaid
flowchart TB
  POST["New post"] --> CHK{"Author has more than<br/>~1M followers?"}
  CHK -->|"no"| PUSH["Fan-out on write<br/>insert into each follower's feed"]
  CHK -->|"yes"| STORE["Store once in the<br/>celebrity posts index"]
  READ["Kunal opens his feed"] --> PRE["Precomputed feed<br/>from normal accounts"]
  READ --> PULL["Pull recent posts from the<br/>celebrities he follows"]
  PRE --> MERGE["Merge and rank"]
  PULL --> MERGE
```

The threshold isn't magic; tune it from your own cost curves.

**Cache: three tricks together.**

1. **L1 in-process cache** on every API instance with a short TTL (1–5 seconds). A thousand instances each hold the post in memory; Redis sees roughly one request per instance per TTL instead of millions.
2. **Key replication**: store the value under 8 keys with suffixes; readers pick one at random. Eight Redis shards share the load. Writes update all 8 (rare: the post itself rarely changes).
3. **Request coalescing / single-flight**: on a miss, only one request per instance rebuilds the value; the others wait for it. This prevents a stampede when the TTL expires.

**Database: split the hot write.** A like counter with one row receives 50,000 increments a second and becomes a lock queue. Use **N sub-counters** (`likes:post123:0` … `:63`); each like increments a random one; reads sum them (and the sum is cached). In Cosmos DB, the same idea spreads writes across logical partitions instead of one.

**Detection.** Hot keys shouldn't be discovered by an outage. Sample access logs into a **count-min sketch** or use Redis hot-key tooling, alert when one key exceeds a share of shard traffic, and automatically promote it to "hot" handling (replicas, L1).

**What great candidates add:**
- Hybrid fan-out with a **tunable threshold**.
- Write sharding for counters, with the read-cost trade-off.
- **Automatic** hot-key detection and promotion.

**Red flags:**
- "Add more Redis shards." (One key still lives on one shard.)
- Fan-out on write for everyone.
- Resharding the whole database for one user.

**Follow-up:** *Your consistent hashing ring works great, until one celebrity accounts for 40% of traffic on a single shard. How do you fix the hotspot without resharding the whole cluster?*
Fix the **key**, not the ring. For reads: replicate the hot key across several shards with suffixes, and put an in-process L1 cache in front, so the shard sees a fraction of the load. For writes: split them (sharded counters, append-only buckets). If one tenant-sized entity is genuinely enormous, **isolate** it: move just that key range to a dedicated shard (most systems let you split a single range or assign a key to a specific node), or give that node more weight. The other 99.99% of keys never move.

**Follow-up:** *Sharded counters make reads expensive: summing 64 keys for every view.*
Cache the sum with a short TTL (1–2 seconds): readers hit one cached value; a background job or the first miss recomputes it. Use more sub-counters only for keys that are actually hot (start at 1, promote to 64). Display is approximate anyway ("1.2M"), which is fine for likes.

**Follow-up:** *Anushka goes live and 5 million people open the comment stream.*
Don't deliver every comment to everyone; nobody can read 50,000 comments a second. Accept comments into a queue, rate-limit per user, **sample** a readable stream (with priority for comments from people the viewer follows, and moderation), and broadcast through Azure Web PubSub groups partitioned across many hubs/units. The full comment set is still stored for later.

### Q50. Design workflows across services that behave "exactly once" (for example, a Drop purchase: reserve stock, charge, create order, notify) even though networks retry and messages duplicate.

**Short answer:** True exactly-once delivery doesn't exist across services. You get **exactly-once effects** from **at-least-once delivery + idempotent processing + deduplication**: idempotency keys at the edge, a transactional **outbox** for events, **inbox/dedup** on consumers, conditional updates on state machines, provider idempotency keys for payments, and **reconciliation** as the final safety net.

**Full answer:**

Here's the chain, edge to edge:

```mermaid
flowchart TB
  C["Kunal taps Buy<br/>client sends Idempotency-Key"] --> API["Checkout API<br/>stores key + result, unique constraint"]
  API --> TX["One local transaction<br/>order row + outbox row"]
  TX --> RELAY["Outbox relay publishes<br/>MessageId = outbox ID"]
  RELAY --> BUS["Service Bus<br/>duplicate detection on"]
  BUS --> PAY["Payments consumer<br/>inbox table dedups by MessageId"]
  PAY --> PSP["Payment provider call<br/>with its own idempotency key"]
  PAY --> NOTIF["Notifications consumer<br/>dedup by order ID"]
  REC["Nightly reconciliation<br/>orders vs payments vs stock"] -.->|"finds anything missed"| API
```

**The rules, in plain words:**

1. **Idempotency key at the edge.** The client generates a key per purchase attempt. The API inserts the key first (unique constraint), then does the work, then stores the response. A retry with the same key returns the stored response. If the same key arrives with a **different body**, reject it (hash the payload).
2. **Local transaction + outbox.** Writing the order and "please publish OrderPlaced" in one database transaction means you never have an order without its event, or an event without its order. See [the outbox chapter](#messaging-outbox).
3. **Deterministic message IDs.** The relay uses the outbox row ID as the message ID, so a relay crash and replay produces the *same* message, which the broker or consumer can drop.
4. **Idempotent consumers.** Each consumer records processed message IDs in an inbox table in the same transaction as its own work.
5. **Conditional state transitions.** "Mark order PAID only if it is currently PENDING" (an ETag or `WHERE status = 'PENDING'`). A duplicate transition becomes a no-op.
6. **External side effects carry their own keys.** The payment provider gets an idempotency key derived from the order ID.
7. **Reconciliation.** A job compares orders, payments and stock movements and flags anything that doesn't add up. Everything above reduces the errors; reconciliation catches the rest.

For deeper detail on each piece: [idempotency and sagas](#services-resilience), [delivery semantics](#messaging-delivery).

**What great candidates add:**
- "Exactly-once **effect**", never "exactly-once delivery".
- The **payload hash** check on idempotency keys.
- Reconciliation as a designed component, not an afterthought.

**Red flags:**
- "Kafka has exactly-once, so we're covered." (That covers Kafka-to-Kafka processing, not your payment provider.)
- Check-then-act without a unique constraint (two concurrent retries both pass the check).
- No plan for side effects that can't be undone.

**Follow-up:** *The outbox relay publishes the message, then crashes before marking the row as sent. What happens?*
On restart it publishes the same row again: a duplicate. That's expected and safe: the message has the **same MessageId** (the outbox row ID), so Service Bus duplicate detection drops it if it's inside the detection window, and the consumer's inbox table drops it if not. This is exactly why the consumer must be idempotent: the outbox guarantees *at least once*, never *exactly once*.

**Follow-up:** *The dedup store (say, Redis) is down. Do you process or reject?*
It depends on the cost of a duplicate. For **payments and stock**, fail closed: reject or pause and let messages wait, because a duplicate charge is worse than a delay. For **likes or view counts**, fail open: a duplicate like is harmless. Better still, keep the dedup record in the **same database** as the business write, so it can't be "down" independently.

**Follow-up:** *Emails can't be un-sent. How do you avoid sending the order confirmation twice?*
Record "confirmation sent for order X" **before** calling the email provider with an idempotency key derived from the order ID (if the provider supports one). If the call fails ambiguously, you can either retry (risking a duplicate) or not (risking none). For a confirmation email, a rare duplicate is acceptable, so retry. For a "your payout of ₹50,000 is on its way" message, check status with the provider before resending.

### Q51. PulseStream operates in the EU, India and the US. How do you design for data residency and sovereignty?

**Short answer:** Classify the data, give every user a **home geography** at sign-up, keep their personal data in **regional data planes** within that geography (including backups, logs and DR regions), keep only non-personal or pseudonymous metadata in a thin **global control plane**, use **region-specific encryption keys**, and enforce placement with policy, not good intentions. Legal decides the rules; architecture makes them enforceable.

**Full answer:**

An architect shouldn't pretend to be a lawyer. Laws like the EU's GDPR, India's Digital Personal Data Protection Act 2023 (and its rules) and various US state laws differ, and they change. Your job is to build a system where **whatever legal decides can actually be enforced**, and proven.

**Step 1: classify the data.**

| Class | Examples | Residency |
|---|---|---|
| **Personal data** | Name, email, phone, address, DMs, watch history | Stays in the user's home geography |
| **Payment data** | Cards (tokenised by the provider), transactions | Home geography; card data stays with the payment provider |
| **Public content** | A creator's public video and caption | Can be delivered worldwide (that's the point of publishing) |
| **Operational telemetry** | Logs, traces | Treated as personal if they contain identifiers; keep regional |
| **Aggregates** | "Views per country per day" | Can be global once properly anonymised |

**Step 2: regional data planes, thin global control plane.**

```mermaid
flowchart TB
  subgraph GLOBAL["Global control plane: no personal data"]
    DIR["User directory<br/>pseudonymous ID to home geography"]
    CFG["Config, feature flags,<br/>public content catalogue"]
  end
  subgraph EU["EU data plane"]
    EUD["Personal data, DMs,<br/>orders, logs, backups"]
  end
  subgraph IN["India data plane"]
    IND["Personal data, DMs,<br/>orders, logs, backups"]
  end
  subgraph US["US data plane"]
    USD["Personal data, DMs,<br/>orders, logs, backups"]
  end
  FD["Front Door"] --> DIR
  DIR --> EU
  DIR --> IN
  DIR --> US
```

**Step 3: the details people forget.**
- **Backups and DR** must stay in the same geography: choose a DR region inside it.
- **Logs and traces**: a Log Analytics workspace per geography; scrub identifiers before anything goes global.
- **Encryption**: customer-managed keys in a Key Vault **per geography**, so data copied elsewhere by mistake is unreadable.
- **Support access**: engineers in another country access data only through just-in-time, audited, minimised views.
- **Enforcement**: Azure Policy "allowed locations" per subscription; every geography in its own subscriptions so a misconfigured resource is denied, not just discouraged.

**Cross-geography features** (Kunal in Pune follows a creator in Berlin) work because the creator's **public** content is global, while Kunal's follow relationship and watch history stay in India.

**What great candidates add:**
- Backups, logs and support access, not just the primary database.
- Policy enforcement and **audit evidence**.
- Home geography as a routing concept shared with Q41.

**Red flags:**
- "We'll put an EU region in." (And replicate everything globally anyway.)
- Giving legal advice instead of building enforceable mechanisms.
- Forgetting telemetry, which is full of user IDs.

**Follow-up:** *A user moves from the EU to India permanently.*
Treat it as a **governed migration**: confirm the legal basis (legal decides), copy their data to the new data plane, verify, flip the home-geography pointer, then delete from the old plane (including caches; backups age out under the retention policy). Log every step for audit.

**Follow-up:** *The analytics team wants global numbers across all three geographies.*
Aggregate **inside** each geography, apply anonymisation (minimum group sizes, removing rare combinations), and export only aggregates to a global analytics store. If they need per-user analysis, it runs in-region.

**Follow-up:** *A celebrity's post goes viral worldwide. Doesn't caching it in every region break residency?*
Public content isn't personal data in the same way, and it was published to be seen worldwide. Cache and deliver it globally. But the **viewer data** (who watched, who liked) stays in each viewer's home geography and flows to the creator only as aggregates or under the creator-facing rules legal approves.

### Q52. When would you say no to microservices for a new PulseStream product? And when would you use a cell-based architecture?

**Short answer:** Say no to microservices when the team is small, the domain is still unclear, or there's no platform to run them: start with a **modular monolith**. Use **cells** when the business needs a **small blast radius** at very large scale: run many independent copies of the full stack, each serving a slice of users, behind a thin router. Add **shuffle sharding** to stop one noisy customer harming others.

**Full answer:**

**Saying no to microservices.** A new product, PulseStream Studio (creator analytics), with 6 engineers and requirements that change weekly, should be a **modular monolith**: one deployable, clear modules inside, one database with a schema per module. You get fast iteration, simple debugging and ACID transactions. If a module later needs independent scaling or a separate team, extract it. See [Breaking the monolith](#services-breaking-monolith) for the full argument.

**Cells: limiting the blast radius.** At 100M DAU, one bad deploy or one poisoned config can hurt everybody at once. A **cell** is a complete, independent copy of the stack (compute, databases, caches, queues) serving a fixed subset of users.

```mermaid
flowchart TB
  FD["Front Door"] --> ROUTER["Cell router<br/>user ID to cell, very simple"]
  ROUTER --> C1["Cell 1<br/>full stack, users 0 to 9M"]
  ROUTER --> C2["Cell 2<br/>full stack, users 9M to 18M"]
  ROUTER --> C3["Cell 3<br/>full stack"]
  ROUTER --> CN["Cell N<br/>full stack"]
  GLOBAL["Thin global services<br/>identity, catalogue"] -.-> C1
  GLOBAL -.-> C2
```

**Why it's powerful:**
- **Blast radius = 1/N.** A bad deploy rolls out to one cell first; if it breaks, 1/N of users notice.
- **Proven scaling unit.** Each cell is load tested to a known size; growth means adding cells.
- **Easy capacity reasoning.** "One cell holds 10M users" beats modelling one giant system.

**The costs:** duplicated infrastructure (some fixed overhead per cell), cross-cell features (search, global feeds) need a global layer, the **router must be extremely simple and reliable**, and moving a user between cells is a migration.

On Azure, this is the **Deployment Stamps** pattern from the Azure Architecture Center: each stamp in its own resource group or subscription, deployed from the same templates, with Front Door or a routing service sending users to their stamp.

**Shuffle sharding.** Even inside a shared service, you can limit the harm one customer does. Instead of putting each customer on 1 of 8 nodes (so a noisy customer harms 1/8 of everyone), give each customer a **random combination of 2 nodes out of 8**. There are `8 × 7 / 2 = 28` possible pairs, so two customers rarely share both nodes; if one customer's traffic kills their two nodes, most other customers still have at least one healthy node. With 100 nodes and 5 per customer, there are about **75 million** combinations, so the chance that another customer shares exactly the same set is tiny.

**What great candidates add:**
- Cells and microservices are **orthogonal**: a cell can contain a monolith or microservices.
- The router is the one global single point of failure, so they design it to be boringly simple, cached and static.
- Progressive deployment **cell by cell** as the main reliability benefit.

**Red flags:**
- Microservices for a 6-person team on a new product.
- Cells described without the router or cross-cell problem.
- Confusing shuffle sharding with ordinary hashing.

**Follow-up:** *A celebrity has more followers than a whole cell can serve.*
Celebrity *content* isn't served from one cell; it's public content cached globally. The celebrity's *account* (their profile, their orders, their DMs) lives in one cell like anyone else's. If one account's own traffic (creator dashboard, live shopping admin) is too big, give it a dedicated cell or dedicated capacity within its cell.

**Follow-up:** *How many cells, and how big?*
Big enough that fixed overhead per cell is small relative to its cost, small enough that losing one is survivable and the blast radius is acceptable. Start from "what fraction of users can we tolerate hurting at once?" (say 5% → at least 20 cells), then load test one cell to find its limit, and keep each cell at a safe fraction of that.

**Follow-up:** *A bug in the cell router sends everyone to cell 1.*
That's why the router must be the simplest component you own: a static, versioned mapping table cached at the edge, changed rarely, with the same progressive rollout and automatic rollback as everything else, plus per-cell admission limits so cell 1 rejects overflow rather than collapsing. Test the router's failure modes in game days.

---

## Part B · Full system design rounds

Each round below is written the way a strong candidate would run a 45-minute interview: **requirements → estimates → API → data model → architecture → deep dives → failure modes → trade-offs → Azure mapping → evolution plan**. The [45-minute framework page](#sd-interview-framework) explains the timing.

### Q53. Design a distributed key-value store, Dynamo-style.

**Short answer:** A ring of nodes using **consistent hashing with virtual nodes**; each key replicated to **N = 3** nodes in different zones; **tunable quorums** (R + W > N for read-your-writes); **hinted handoff** and **sloppy quorums** for availability; **version vectors** (or last-writer-wins) for conflicts; **read repair** and **Merkle-tree anti-entropy** to heal; **gossip** for membership; an **LSM-tree** storage engine on each node.

**Full answer:**

#### Requirements

PulseStream needs a store for session state, carts, feature preferences and presence: simple `get(key)` and `put(key, value)`, very high throughput, always writable.

- **Functional:** `get`, `put`, `delete`; values up to 1 MB (most around 1 KB); optional TTL.
- **Non-functional:** always available for writes (AP-leaning), p99 under 10 ms in-region, scale horizontally, survive a zone failure, tunable consistency per request.

#### Capacity estimates (illustrative)

```text
Keys                      = 10 billion
Average value             = 1 KB
Raw data                  = 10 TB; with N = 3 replicas → 30 TB
Peak reads                = 2 million/s;  writes = 500,000/s
Replica work (R = 2, W = 2, N = 3):
  reads  → 2M × 2 replicas      = 4M replica reads/s
  writes → 500k × 3 replicas    = 1.5M replica writes/s
Assume one node handles ~50,000 replica operations/s
Nodes for throughput      = 5.5M / 50k = 110; + 30% headroom ≈ 145 nodes
Storage per node          = 30 TB / 145 ≈ 210 GB  → easily fits on local NVMe
```

Throughput, not storage, decides the cluster size. That's common for hot key-value workloads.

#### API

```text
GET    /kv/{key}?consistency=one|quorum|all       → value + version context
PUT    /kv/{key}  body: value, context, ttl?       → new version context
DELETE /kv/{key}  body: context                    → tombstone
```

The **context** (version vector) returned by `get` is passed back on `put`, so the store knows which version the client saw.

#### Architecture

```mermaid
flowchart TB
  CL["Client library<br/>knows the ring, picks coordinator"] --> CO["Coordinator node<br/>first healthy node in preference list"]
  CO --> R1["Replica 1<br/>zone 1"]
  CO --> R2["Replica 2<br/>zone 2"]
  CO --> R3["Replica 3<br/>zone 3"]
  R1 --> LSM["Per node: WAL + memtable<br/>+ SSTables, LSM-tree"]
  GOS["Gossip<br/>membership and failure detection"] -.-> CO
  AE["Anti-entropy<br/>Merkle trees between replicas"] -.-> R2
```

#### Deep dives

**Partitioning: consistent hashing with virtual nodes.** Hash each key onto a ring. Each physical node owns many small ranges (say 256 virtual nodes), so load spreads evenly and adding a node takes a little from everyone. A key's **preference list** is the next N distinct physical nodes clockwise, chosen so they land in **different zones**.

**Writes, step by step:**
1. The client sends `put` to a coordinator (a node in the key's preference list).
2. The coordinator assigns a new version (increments its slot in the version vector).
3. It writes locally (WAL first, then memtable) and sends to the other replicas.
4. When **W** replicas acknowledge, it returns success.

**Reads:** the coordinator asks the replicas and waits for **R** answers. If they disagree, it returns all conflicting versions ("siblings") or resolves them, and **read-repairs** stale replicas in the background.

**Quorums:** with N = 3, choosing R = 2 and W = 2 gives R + W > N, so every read overlaps at least one replica that saw the latest acknowledged write. Choosing R = 1, W = 1 is fastest but may read stale data.

**Sloppy quorum and hinted handoff:** if a replica is down, the coordinator writes to the next healthy node with a **hint** ("this belongs to node B"). When B returns, the hint is handed back. Writes stay available during failures, at the cost that a quorum read might briefly miss the latest write.

**Conflicts:** concurrent writes to the same key in different places produce **siblings**. Options: return them to the client to merge (carts merge nicely), use CRDTs, or use **last-writer-wins** with a hybrid logical clock (simple, but drops one write).

**Anti-entropy:** replicas build a **Merkle tree** of their key ranges (a tree of hashes). Comparing two trees from the top down quickly finds which small ranges differ, so they exchange only those keys instead of comparing all 210 GB.

**Membership:** nodes **gossip** state to a few random peers every second; failure detection uses timeouts or a phi-accrual detector so a slow node isn't declared dead too eagerly.

#### Failure modes

| Failure | Behaviour |
|---|---|
| One node down | Sloppy quorum + hinted handoff; reads still reach R replicas |
| Zone down | Each key still has 2 replicas in other zones; quorum holds |
| Network partition | Both sides accept writes (AP); conflicts resolved after healing |
| Node slow, not dead | Coordinator uses the fastest R responses; consider hedged reads |
| Disk corruption | Checksums on SSTables; repair from other replicas |

#### Trade-offs

- **AP vs CP:** always-writable means you must handle conflicts. If the use case can't tolerate that (stock), use a strongly consistent store instead.
- **Version vectors vs LWW:** vectors never lose writes but push merging onto clients; LWW is simple but lossy.
- **Vnodes:** smoother balance and faster rebuilds, but more metadata and more ranges to repair.

#### Azure mapping

In real life you'd rarely build this. **Cosmos DB** (partitioned, multi-region, tunable consistency) or **Azure Managed Instance for Apache Cassandra** (a Dynamo-family design) gives you it as a service. If you truly had to build it: AKS with storage-optimised VMs with local NVMe, nodes spread across availability zones, a StatefulSet per node pool, and Blob Storage for snapshots.

#### Evolution plan

- **Month 1:** use Cosmos DB with partition key = key; measure access patterns and cost.
- **Month 6:** if cost or a limit forces it, evaluate managed Cassandra; add client-side caching for hot keys.
- **Month 12:** only if neither fits, build a custom store, and then only for the narrow workload that needs it.

**What great candidates add:**
- Throughput-driven sizing with replica work multiplied in.
- Zone-aware preference lists.
- "I'd buy this, not build it", with reasons.

**Red flags:**
- Hash mod N instead of consistent hashing.
- No conflict story in an AP system.
- Forgetting that replication multiplies write load.

**Follow-up:** *You add 10 nodes to the 145-node cluster. How much data moves, and how do you stop it hurting live traffic?*
With virtual nodes, roughly `10 / 155 ≈ 6.5%` of the data moves, taken evenly from every existing node. Stream it **throttled** (bandwidth limits per node), during quieter hours, and only switch ownership of a range after its copy is complete and verified.

**Follow-up:** *Two clients write the same cart in two zones during a partition. What does the user see?*
After the partition heals, the next read returns two siblings. The cart service merges them (union of items, with removals tracked as an OR-set), writes the merged version with a vector that dominates both, and the user sees one cart with everything they added. They might see a removed item reappear in rare cases, which is why carts use OR-sets rather than plain unions.

**Follow-up:** *How do you delete data in a system where replicas might have missed the delete?*
Write a **tombstone** (a delete marker with a version) instead of removing the data. Keep tombstones longer than the maximum time a replica can be out of sync (the repair interval), or a stale replica might "resurrect" the deleted value during anti-entropy. Garbage-collect them during compaction afterwards.

### Q54. Design a global distributed cache for PulseStream (profiles, post metadata, feed fragments) across four regions.

**Short answer:** **Regional cache clusters**, not one global cluster. **Cache-aside** with sharding by hash slots, replicas per shard across zones, **invalidation by events** from the database change feed in every region, **versioned values** and short TTLs as a safety net, and hot-key protection (L1 in-process cache, key replicas, request coalescing). Optional active geo-replication for data that must be warm everywhere.

**Full answer:**

#### Requirements

- **Functional:** get/set with TTL for profiles, post metadata and feed fragments; invalidate on change.
- **Non-functional:** p99 under 2 ms in-region; 95%+ hit ratio; survive node and zone loss; stale data bounded to a few seconds after writes.

#### Capacity estimates (illustrative)

```text
Global peak cache reads     = 5 million/s, spread over 4 regions → ~1.25M/s per region
Hot profiles                = 200M × 2 KB = 400 GB
Hot post metadata + feeds   ≈ 600 GB
Hot set per region          ≈ 1 TB (each region caches what its users read)
Usable memory per shard     ≈ 100 GB  → 10 primary shards + 10 replicas per region
Ops per shard               = 1.25M / 10 = 125k/s  → comfortable for Redis-class nodes
```

#### Architecture

```mermaid
flowchart TB
  APP["API instance<br/>L1 in-process cache, 2 s TTL"] --> RC["Regional Redis cluster<br/>hash-slot shards + zone replicas"]
  RC -->|"miss"| DB["Cosmos DB<br/>multi-region"]
  DB --> CF["Change feed<br/>in every region"]
  CF --> INV["Invalidator<br/>deletes or updates keys"]
  INV --> RC
  INV -.->|"broadcast"| APP
```

#### Deep dives

**Why regional, not global?** A cache's job is to be **close**. A cross-region round trip is tens to hundreds of milliseconds; a local hit is under a millisecond. Each region caches what its own users read, so the regional hot sets differ (India's hot creators aren't Germany's).

**Sharding.** Redis Cluster splits the key space into **16,384 hash slots** spread across shards. Clients know the slot map and go straight to the right shard. Resharding moves slots, not the whole cluster.

**Invalidation, the hard part.** Phil Karlton's famous line says cache invalidation is one of the two hard things in computer science, and it's still true. The design:

1. Writes go to the database only (cache-aside).
2. The database's **change feed**, read in each region, drives an invalidator that deletes (or overwrites) the affected keys.
3. Every cached value carries a **version**; the invalidator never replaces a newer version with an older one.
4. A **TTL** (minutes) on everything is the safety net if an invalidation is ever lost.

**Stampede protection.** When a hot key expires, thousands of requests miss at once. Use **request coalescing** (one rebuild per key per instance), **probabilistic early refresh** (refresh a little before expiry, more likely as expiry approaches), and **stale-while-revalidate** (serve the old value briefly while one request refreshes it).

**Penetration protection.** Bots request IDs that don't exist, so every request misses and hits the database. Cache **negative results** briefly ("not found" for 30 s) and put a Bloom filter of valid IDs in front for the worst offenders.

**Hot keys:** L1 in-process caching, key replicas with suffixes, coalescing (see Q49).

#### Failure modes

| Failure | Effect | Mitigation |
|---|---|---|
| Shard primary dies | Replica promoted in seconds | Zone-spread replicas; clients refresh the slot map |
| Whole regional cache lost | Every request misses → database meltdown | Rate-limit cache-miss traffic to the database, warm the cache from a snapshot, shed non-essential reads |
| Invalidation lag | Stale reads for seconds | Versioned writes, short TTLs for sensitive keys |
| Mass expiry at one moment (avalanche) | Synchronized misses | Add random **jitter** to TTLs |

#### Trade-offs

- **Delete vs update on invalidation:** deleting is simpler and safer (next read rebuilds); updating avoids a miss but risks writing stale data if events arrive out of order (versions fix that).
- **Geo-replicated cache vs regional caches:** geo-replication keeps data warm everywhere but adds cross-region conflict handling and cost; use it for small, globally hot data only.

#### Azure mapping

**Azure Managed Redis** per region (clustering, zone redundancy; active geo-replication where it's worth it — check current tier support), **Cosmos DB change feed** with Azure Functions or a Container Apps worker for invalidation, Front Door caching for public, cacheable HTTP responses at the edge.

#### Evolution plan

- **Month 1:** one Redis cluster per region, cache-aside, TTL only.
- **Month 6:** change-feed invalidation with versions; L1 caches; stampede protection.
- **Month 12:** automatic hot-key detection; selective geo-replication for globally hot keys; cache warm-up tooling for regional failover.

**What great candidates add:**
- "Losing the cache can take down the database" as a first-class failure mode.
- Versioned invalidation.
- TTL jitter for avalanche protection.

**Red flags:**
- One global cache cluster.
- No invalidation story except "short TTL".
- Treating the cache as a source of truth.

**Follow-up:** *During a network partition, invalidation events for one region are lost. What happens?*
That region serves stale values until their TTLs expire, which is why TTLs exist even with event-driven invalidation. When the change-feed reader recovers, it resumes from its checkpoint and replays the missed changes, so no event is truly lost unless retention runs out. For sensitive keys (prices during a Drop), use a much shorter TTL.

**Follow-up:** *You must add shards during peak traffic.*
Redis Cluster migrates hash slots one at a time while serving traffic; clients follow redirects. It works, but it adds load. Prefer scaling ahead of peak based on the headroom chart; if forced, migrate slowly and watch latency.

**Follow-up:** *Why not just make the database faster and skip the cache?*
At 5M reads/s, the cache is cheaper per read by orders of magnitude and much faster. But keep the database able to survive a **partial** cache loss: if your system only works with a 99% hit ratio, a cache incident becomes a full outage.

### Q55. Design a metrics and monitoring system for PulseStream: ingestion, storage, downsampling, querying and alerting.

**Short answer:** Agents (OpenTelemetry collectors) push to an **ingestion tier**, buffered by a **partitioned log**; **ingesters** keep recent data in memory with a WAL and flush compressed **time-series blocks** to object storage; a **compactor** merges and **downsamples**; a **query tier** fans out and caches; a separate **alert evaluator** runs rules, with **meta-monitoring** watching the watcher. Control **cardinality** ruthlessly. Or buy it: Azure Monitor managed Prometheus + Managed Grafana.

**Full answer:**

#### Requirements

- **Functional:** ingest metrics (counters, gauges, histograms) with labels; query with aggregations; dashboards; alert rules with notifications.
- **Non-functional:** ingest 5M points/s; recent queries under 1 s; retention: full resolution 15 days, 1-minute for 90 days, 1-hour for 2 years; alerting must work even when the main system is degraded.

#### Capacity estimates

```text
Sources                 = 50,000 hosts / pods
Series per source       = 1,000
Active series           = 50 million
Scrape interval         = 10 s  → 50M / 10 = 5 million points/s
Compressed point size   ≈ 1.5 bytes (delta-of-delta timestamps + XOR values, Gorilla-style)
Per day                 = 5M × 86,400 × 1.5 B ≈ 648 GB
Full resolution, 15 days ≈ 10 TB
1-minute rollups: 6× fewer points, but each keeps 4 values (min, max, sum, count)
                        ≈ 648 GB ÷ 6 × 4 ≈ 430 GB/day → about 39 TB for 90 days
1-hour rollups:         ≈ 648 GB ÷ 360 × 4 ≈ 7 GB/day → about 5 TB for 2 years
```

> **Aha!** Notice that 1-minute rollups don't save much disk per day, because each point now carries four aggregates. Downsampling is mainly about **query speed** over long time ranges. The real storage saving comes from **deleting the raw 10-second data** after 15 days.

The real limit isn't bytes, it's **active series in memory**: 50M series, each with labels and a recent-samples buffer, need serious RAM across the ingester fleet.

#### Architecture

```mermaid
flowchart TB
  AG["OpenTelemetry collectors<br/>on every node"] --> GW["Ingestion gateway<br/>auth, limits, cardinality checks"]
  GW --> LOG["Partitioned log<br/>Event Hubs, by series hash"]
  LOG --> ING["Ingesters<br/>in-memory head + WAL"]
  ING --> OBJ["Object storage<br/>compressed 2-hour blocks"]
  OBJ --> CMP["Compactor<br/>merge + downsample"]
  CMP --> OBJ
  Q["Query tier<br/>fan-out, cache, dedup"] --> ING
  Q --> OBJ
  AL["Alert evaluator<br/>rules every 30 s"] --> Q
  AL --> NOTIF["Paging and chat"]
```

#### Deep dives

**Compression.** Timestamps arrive at regular intervals, so store the **difference of differences** (usually zero, which takes 1 bit). Values change slowly, so XOR each value with the previous one and store only the changed bits. This is how Facebook's Gorilla got to about 1.4 bytes per point.

**Downsampling.** Old data is rarely viewed at 10-second detail. The compactor rolls blocks up into 1-minute and 1-hour aggregates (keep **min, max, sum and count**, not just the average, so you can still compute correct averages and spot peaks).

**Cardinality control.** One careless label can explode the series count: `user_id` on a metric for 100M users creates 100M series. The gateway enforces **per-team series limits**, rejects banned labels (user IDs, request IDs, raw URLs), and reports top offenders. High-cardinality detail belongs in **traces and logs**, not metrics.

**HA ingestion.** Run ingesters in pairs or with replication from the log; the query tier **deduplicates** samples from replicas.

**Alerting.** The evaluator runs rules on a schedule (for example, SLO burn-rate alerts). It must be **independent enough** to keep working when dashboards are slow.

#### Failure modes

| Failure | Mitigation |
|---|---|
| Ingester crash | Replay from WAL and the partitioned log |
| Cardinality explosion | Gateway limits; drop or aggregate offending series |
| Query of death (a year across 50M series) | Query limits, cost estimation, use rollups, cancel long queries |
| The monitoring system itself is down | **Meta-monitoring** from outside: a "dead man's switch" alert that fires if heartbeats stop |

#### Trade-offs

- **Push vs pull:** pull (Prometheus scraping) makes target health visible; push suits short-lived jobs and serverless. Many systems use both.
- **Build vs buy:** building this is a team's full-time job forever. Buying is usually right unless metrics are your product.

#### Azure mapping

**Buy:** Azure Monitor managed service for Prometheus (ingestion, storage, PromQL), Azure Managed Grafana (dashboards), Azure Monitor alerts. **Custom analytics on telemetry:** Azure Data Explorer. **Build pieces:** Event Hubs as the buffer, Blob Storage for blocks, AKS for ingesters.

#### Evolution plan

- **Month 1:** managed Prometheus + Managed Grafana; SLOs for the top 10 user journeys.
- **Month 6:** cardinality governance, recording rules for expensive queries, burn-rate alerting.
- **Month 12:** per-team cost showback for telemetry; tail-based trace sampling linked to metrics via exemplars.

**What great candidates add:**
- Cardinality as the main scaling risk.
- Keeping min/max/sum/count in rollups.
- Meta-monitoring.

**Red flags:**
- Storing raw points in a relational table.
- No retention or downsampling plan.
- Alerting that depends on the same overloaded query path as dashboards.

**Follow-up:** *A team adds `user_id` as a label and ingest jumps 20×.*
The gateway should have rejected it. If it didn't, drop that label at the gateway (relabelling), alert the team, and backfill nothing. Then add the label to the banned list and give the team the right tool: per-user detail goes to logs or traces.

**Follow-up:** *How do you get paged if the monitoring system itself is down?*
An always-firing "heartbeat" alert routed to an **external** service that pages if the heartbeat **stops** arriving (a dead man's switch). Plus simple synthetic checks run from outside your own platform.

**Follow-up:** *Someone queries p99 latency across all services for the last year.*
Answer from **1-hour rollups**, not raw data. But note: you can't average percentiles. Store **histograms** (bucket counts) in the rollups so a yearly p99 can be computed correctly from merged buckets.

### Q56. Design a web crawler. PulseStream wants to crawl the shop pages creators link to (for link previews and scam detection) and build a "Discover shops" index.

**Short answer:** A **URL frontier** with priority queues and **per-host politeness queues**, a fleet of async **fetchers** with DNS and robots.txt caches, **URL dedup** with a Bloom filter plus an exact store, **content dedup** with fingerprints (SimHash), a parser that extracts links back into the frontier, raw pages in **object storage**, and a **re-crawl scheduler** driven by how often pages change. Partition everything by **host**.

**Full answer:**

#### Requirements

- **Functional:** given seed URLs, fetch pages, extract links, store content, re-crawl to keep it fresh; respect `robots.txt`; feed link previews and the shops index.
- **Non-functional:** 1 billion pages per month; polite (never hammer a site); robust against traps and malicious pages; scalable by adding workers.

#### Capacity estimates

```text
Pages per month        = 1 billion
Seconds per month      ≈ 30 × 86,400 = 2,592,000
Average fetch rate     = 1e9 / 2.59e6 ≈ 386 pages/s; plan for ~1,000/s peak
Average page size      = 100 KB → 100 TB/month raw, ~20 TB compressed
Average bandwidth      = 386 × 100 KB ≈ 38.6 MB/s ≈ 310 Mbps
Known URLs             = 10 billion
Bloom filter for "seen URLs" at 1% false positives:
  bits per URL ≈ 9.6 → 10e9 × 9.6 bits ≈ 96e9 bits ≈ 12 GB of memory
Concurrent fetches     ≈ rate × average fetch time = 1,000/s × 1 s ≈ 1,000 in flight
```

#### Architecture

```mermaid
flowchart TB
  SEED["Seeds<br/>links from creator posts"] --> FR["URL frontier<br/>priority + per-host queues"]
  FR --> FE["Fetchers<br/>async, DNS + robots caches"]
  FE --> RAW["Blob Storage<br/>raw pages, compressed"]
  FE --> PA["Parser<br/>links, text, metadata"]
  PA --> CD{"Content seen before?<br/>SimHash"}
  CD -->|"new"| IDX["Shops index<br/>and link previews"]
  PA --> UD{"URL seen before?<br/>Bloom + exact store"}
  UD -->|"new"| FR
  SCH["Re-crawl scheduler<br/>by change rate"] --> FR
```

#### Deep dives

**The frontier, two layers (the classic Mercator design):**
1. **Front queues by priority**: important URLs (creator shops with lots of traffic, recently changed pages) first.
2. **Back queues by host**: each host has its own queue, and a host is only fetched again after a **politeness delay** (for example, one request per few seconds per host, or whatever `robots.txt` Crawl-delay asks). A heap of "next allowed fetch time per host" decides what to fetch next.

**Partition by host.** Hash the **host name** to decide which crawler node owns it. Then politeness and robots.txt for a host live on one node, without coordination.

**URL dedup.** Normalise URLs first (lower-case host, remove default ports, sort query parameters, drop tracking parameters like `utm_*`). Check a **Bloom filter**: "definitely new" or "probably seen". A 1% false-positive rate means about 1% of new URLs get wrongly skipped; for a general crawler that's acceptable, and for important seeds you confirm against an exact key-value store.

**Content dedup.** Many URLs serve the same or nearly the same page. **SimHash** gives near-duplicate pages fingerprints that differ in only a few bits, so you can skip storing and indexing duplicates.

**Traps.** Infinite calendars (`/calendar?month=…` forever), session IDs in URLs, endlessly deep paths. Defences: maximum depth per host, maximum URLs per host per crawl cycle, URL pattern detection, and normalisation.

**Re-crawl.** Track how often each page actually changes (compare fingerprints across visits) and schedule re-crawls adaptively: a shop's front page daily, an old blog post monthly.

**Safety.** You're downloading untrusted content: fetchers run in a sandbox with strict size and time limits, no JavaScript by default, and parsing happens in isolated workers.

#### Failure modes

| Failure | Mitigation |
|---|---|
| A fetcher node dies | Its host queues are reassigned (consistent hashing on host); in-flight URLs retried |
| One giant host (50M URLs) | Per-host caps per cycle; it's crawled slowly but steadily |
| DNS becomes the bottleneck | Local caching resolver, async DNS |
| A site returns errors | Exponential back-off per host; stop after repeated failures |
| Malicious page (zip bomb, huge response) | Size limits, timeouts, sandboxed parsers |

#### Trade-offs

- **Freshness vs coverage:** re-crawling known pages competes with discovering new ones; the priority queue is where that trade-off lives.
- **Bloom filter vs exact store:** memory vs accuracy.
- **Rendering JavaScript:** much better coverage of modern shops, roughly an order of magnitude more expensive per page. Render only where needed.

#### Azure mapping

Fetchers and parsers on **Container Apps** (KEDA scaling on frontier depth) or **AKS**; raw pages in **Blob Storage** with lifecycle rules (cool tier after 30 days); frontier on **Azure Managed Redis** (sorted sets for per-host next-fetch times) plus a durable store (Cosmos DB) for the full URL table; **Azure AI Search** for the shops index; **NAT Gateway** for a stable, published set of egress IPs (so site owners can identify and contact you).

#### Evolution plan

- **Month 1:** crawl only linked shop pages for previews and scam signals; simple per-host queues.
- **Month 6:** full two-layer frontier, SimHash dedup, adaptive re-crawl.
- **Month 12:** selective JavaScript rendering, scam-classification models on crawled pages, multi-region crawling closer to target sites.

**What great candidates add:**
- Partition by host and two-layer frontier.
- URL normalisation before dedup.
- Treating crawled content as hostile.

**Red flags:**
- One global FIFO queue (impolite and unfair).
- Ignoring robots.txt.
- No trap protection.

**Follow-up:** *One host has 50 million URLs and dominates the frontier.*
Per-host queues already stop it hogging fetchers, because that host is fetched at most at its politeness rate. Add a per-host **budget per cycle** and prioritise within the host (top pages first). The host gets crawled continuously but slowly, while everyone else proceeds normally.

**Follow-up:** *The Bloom filter needs to grow beyond memory.*
Partition it by host hash across nodes (each node owns the filter for its hosts), or use a scalable Bloom filter that adds layers as it fills. Keep the exact URL store on disk as the source of truth.

**Follow-up:** *How do you detect that a page changed without downloading it?*
Send conditional requests (`If-None-Match` with the ETag, `If-Modified-Since`): unchanged pages answer `304 Not Modified` with no body. Sitemaps with `lastmod` dates also help prioritise.

### Q57. Design typeahead (search autocomplete) for PulseStream's search box.

**Short answer:** Precompute **top-k suggestions per prefix** offline from search logs, store them in a **prefix → suggestions** key-value map (a trie under the hood), serve it from **memory** in every region with p99 of a few milliseconds, cache short prefixes at the **edge**, blend in **trending** terms from a streaming pipeline, then lightly **personalise** and **filter** on the way out. Clients debounce keystrokes.

**Full answer:**

#### Requirements

- **Functional:** as the user types, return up to 10 suggestions (creators, products, hashtags); support trending terms; filter offensive and banned terms; multiple languages.
- **Non-functional:** end-to-end under ~100 ms (server p99 under 10 ms); highly available; suggestions reflect trends within minutes.

#### Capacity estimates

```text
Searches                = 100M DAU × 5 searches/day = 500M per day
Requests per search     ≈ 4 (client debounces, about 1 request per 2 keystrokes)
Requests per day        = 2 billion → 2e9 / 86,400 ≈ 23,000 QPS average
Peak (3×)               ≈ 70,000 QPS
Unique prefixes stored  ≈ 50 million
Per prefix              = 10 suggestions × ~30 bytes ≈ 300 bytes
Total                   ≈ 50M × 300 B = 15 GB → fits in memory, replicated per region
```

#### API

```text
GET /suggest?q=anu&lang=hi&limit=10
→ ["anushka rathore", "anushka drop", "anubhav sneakers", ...]
```

#### Architecture

```mermaid
flowchart TB
  APP["App<br/>debounce 100 to 150 ms"] --> FD["Front Door<br/>caches 1 to 2 character prefixes"]
  FD --> SVC["Suggest service<br/>in-memory prefix map"]
  SVC --> BLEND["Blend trending<br/>+ light personalisation<br/>+ safety filter"]
  LOGS["Search logs<br/>Event Hubs"] --> BATCH["Daily batch build<br/>top-k per prefix"]
  LOGS --> STREAM["Stream job<br/>trending terms, decayed counts"]
  BATCH --> STORE["Versioned snapshot<br/>in Blob Storage"]
  STORE --> SVC
  STREAM --> TREND["Trending store<br/>Redis"]
  TREND --> BLEND
```

#### Deep dives

**Why precompute?** Walking a trie and ranking all completions at request time is too slow at 70k QPS. Instead, each trie node already stores its **top-10** completions. Looking up a prefix is a single map read.

**Building it (daily batch):**
1. Count queries from the last N days, weighting recent days more.
2. Drop junk: bot traffic, very rare queries (privacy: never suggest something only one person typed), banned terms.
3. For every prefix of every popular query, keep the top 10 by score.
4. Write a **versioned snapshot** to Blob Storage; serving nodes load it and swap atomically.

**Trending (streaming):** a stream job counts queries per minute with **exponential decay**, and spots terms whose rate jumps well above their baseline (Anushka announces a Drop and "anushka drop" spikes). Those terms are blended into results within minutes, between daily builds.

**Sharding.** 15 GB fits on one large node, but for throughput and availability, **replicate the whole map** on several nodes per region. If it ever outgrows one node, shard by prefix range (`a–f`, `g–m`, …), watching for skew (far more queries start with "s" than "x").

**Edge caching.** Very short prefixes (1–2 characters) are a small set and hugely popular, so cache them at Front Door for a minute or two. That removes a large share of traffic before it reaches your service.

**Personalisation** is a light re-rank of the shared top-k (boost creators the user follows), not a per-user trie.

#### Failure modes

| Failure | Mitigation |
|---|---|
| A snapshot build produces garbage | Validate before publishing (size, top prefixes look sane); keep the previous version for instant rollback |
| Trending gets poisoned by bots | Rate limits, bot filtering, a minimum number of distinct users before a term can trend |
| A serving node is cold | Load the snapshot before joining the load balancer (readiness probe) |
| Offensive suggestion slips through | Block-list check at serve time, plus a fast manual override list |

#### Trade-offs

- **Freshness vs cost:** daily batch is cheap and stable; streaming adds freshness and complexity.
- **Precomputed top-k vs on-the-fly ranking:** speed vs flexibility (personalisation stays light).
- **Edge caching:** big savings, but cached suggestions are slightly stale.

#### Azure mapping

Search logs into **Event Hubs**; daily build on **Azure Databricks** or Fabric; trending with **Azure Stream Analytics** (or Databricks structured streaming) into **Azure Managed Redis**; snapshots in **Blob Storage**; the suggest service on **Container Apps** in every region; **Front Door** caching for short prefixes. Full search results themselves come from **Azure AI Search** (see [semantic search](#azure-semantic-search)).

#### Evolution plan

- **Month 1:** daily batch top-k, in-memory serving, debounced client.
- **Month 6:** streaming trends, edge caching, safety filtering pipeline.
- **Month 12:** multilingual and transliteration support (Hindi typed in Latin script), light personalisation, typo tolerance.

**What great candidates add:**
- Debouncing as part of the capacity maths.
- Privacy: never suggest rare queries.
- Versioned, validated snapshots with rollback.

**Red flags:**
- `SELECT … WHERE query LIKE 'anu%'` on every keystroke.
- No safety filtering.
- No trending path.

**Follow-up:** *Anushka announces a surprise Drop on stream. Everyone types her name within 30 seconds.*
The prefix "anu" is already cached and served from memory, so the load is fine. The challenge is **freshness**: the stream job sees "anushka drop" spike within a minute and pushes it to the trending store, so it appears in suggestions while the moment is live. Edge cache TTLs for those short prefixes should be short (a minute) for exactly this reason.

**Follow-up:** *Users type with typos ("anuska").*
Add a fuzzy layer: precompute common misspellings from logs (queries followed quickly by a corrected query), or do an edit-distance lookup against a smaller set of top terms when an exact prefix returns few results.

**Follow-up:** *How do you support Hindi typed in Latin script, and Devanagari?*
Normalise and transliterate both forms to a shared key during the build (for example map "anushka" and "अनुष्का" to the same entry), store display forms separately, and return suggestions in the script the user is typing.

### Q58. Design PulseStream's payment ledger: purchases, creator payouts, refunds and fees, with double-entry accounting and reconciliation.

**Short answer:** An **append-only, double-entry ledger**: every money movement is a **journal transaction** made of entries that **sum to zero**; balances are derived from entries (with snapshots), never edited in place; corrections are **reversing entries**; everything is **idempotent**; it lives in a **single strongly consistent store**; and **reconciliation** against the payment provider and bank statements runs continuously to catch any mismatch.

**Full answer:**

#### Requirements

- **Functional:** record purchases, fees, creator earnings, payouts, refunds and chargebacks; show balances; produce statements and audit trails.
- **Non-functional:** never lose or invent money; full auditability (who, what, when, why); idempotent; strong consistency; tamper evidence; survive Drop bursts.

#### Capacity estimates

```text
Transactions on a busy day   = 20 million
Average rate                 = 20M / 86,400 ≈ 231/s
Drop bursts (50×, minutes)   ≈ 12,000/s
Entries per transaction      ≈ 4 (customer, creator, platform fee, payment-provider receivable)
Entry size                   ≈ 200 bytes → 800 B per transaction
Per day                      = 20M × 800 B = 16 GB
Per year                     ≈ 16 GB × 365 ≈ 5.8 TB
```

Modest size, high correctness requirements. This is a consistency problem, not a big-data problem.

#### The double-entry idea, in plain words

Money never appears or disappears; it **moves between accounts**. Every transaction records where it came from and where it went, and the amounts cancel out. Kunal buys a ₹2,000 hoodie in Anushka's Drop, with a 10% platform fee:

| Account | Debit | Credit |
|---|---|---|
| Payment provider receivable | ₹2,000 | |
| Creator payable: Anushka | | ₹1,800 |
| Platform fee revenue | | ₹200 |

Debits = credits = ₹2,000. If any transaction doesn't balance, the ledger rejects it. That single rule catches whole classes of bugs.

#### Data model

```text
accounts(account_id, owner_type, owner_id, currency, type)
transactions(txn_id, idempotency_key UNIQUE, type, status, created_at, metadata)
entries(entry_id, txn_id, account_id, direction, amount_minor, currency, created_at)
balance_snapshots(account_id, as_of_entry_id, balance_minor)
```

- **Amounts in integer minor units** (paise, cents), never floating point.
- **Entries are insert-only.** No updates, no deletes. A refund is a new transaction that reverses the original.
- The constraint "sum of a transaction's entries is zero per currency" is checked when the transaction is written.

#### Architecture

```mermaid
flowchart TB
  CK["Checkout and payouts<br/>services"] --> LAPI["Ledger API<br/>idempotency key required"]
  LAPI --> VAL["Validate<br/>balanced, accounts exist, limits"]
  VAL --> DB["Azure SQL<br/>append-only ledger tables"]
  DB --> OUT["Outbox<br/>LedgerPosted events"]
  PSP["Payment provider<br/>webhooks + settlement files"] --> REC["Reconciliation<br/>three-way match"]
  BANK["Bank statements"] --> REC
  DB --> REC
  REC --> BRK["Breaks queue<br/>for finance ops"]
  DB --> DIG["Database digests<br/>tamper evidence"]
```

#### Deep dives

**Idempotency.** Every ledger call carries an idempotency key (for example `purchase:{orderId}`), protected by a unique constraint. A retried call returns the original transaction, so a network retry can never post twice.

**State and the payment provider.** A card payment moves through `authorised → captured → settled`, and can become `refunded` or `charged back`. Each state change is a ledger transaction between the right accounts. Provider webhooks arrive late, duplicated and out of order, so handle them idempotently and use **conditional transitions** ("only capture if currently authorised").

**Hot accounts.** The platform fee account receives a credit in **every** transaction. If you keep its balance in one row and update it each time, every purchase in a Drop queues on that row's lock. Fixes: don't maintain running balances on hot accounts at write time; **derive** balances from entries plus periodic **snapshots**; or split the hot account into N sub-accounts (`fees:0` … `fees:15`) and sum them for reporting.

**Reconciliation, the safety net.** Even a perfect ledger can disagree with the outside world: a webhook never arrived, the provider settled a different amount, a bank transfer bounced. Every day (and intraday for big Drops), match three sources: **our ledger**, the **provider's settlement report**, and the **bank statement**. Anything that doesn't match goes to a **breaks queue** with an owner and an age, and breaks older than a threshold page someone.

**Tamper evidence.** Azure SQL Database **ledger tables** (append-only ledger tables for entries) keep a cryptographic history, and the database's **digests** can be stored in immutable Blob Storage or Azure Confidential Ledger, so you can later prove the history wasn't altered.

#### Failure modes

| Failure | Mitigation |
|---|---|
| Provider charged the card, our write failed | Webhook or reconciliation finds the provider's charge with no ledger transaction → post it (idempotently) or refund |
| Duplicate webhook | Idempotency key on provider event ID |
| Region failover with lost last seconds (forced failover) | Reconciliation against the provider rebuilds anything missing |
| Bug posts wrong amounts | Reversing entries + corrected entries; never edit history |
| Burst overload | Queue intake ahead of the ledger API; the ledger is the slowest, most careful step on purpose |

#### Trade-offs

- **Single strongly consistent store vs sharding:** a single Azure SQL Hyperscale database comfortably handles this volume and keeps multi-account transactions atomic. Shard only when you must, and then shard by **ledger book** (for example per country or legal entity) so transactions stay within one shard.
- **Derived vs stored balances:** derived balances are always correct but slower to read; snapshots plus recent entries give both.
- **Synchronous vs asynchronous posting:** checkout can wait for a fast ledger write, or record intent and post asynchronously; money movements users see (balances, payouts) should post synchronously.

#### Azure mapping

**Azure SQL Database Hyperscale** with ledger tables for the books; transactional outbox to **Service Bus** for downstream events; reconciliation jobs on **Container Apps jobs** or **Azure Data Factory** reading settlement files from **Blob Storage**; digests to immutable Blob Storage or **Azure Confidential Ledger**; strict RBAC and Privileged Identity Management for anyone who can touch the books.

#### Evolution plan

- **Month 1:** double-entry schema, idempotent posting, daily reconciliation with the provider.
- **Month 6:** intraday reconciliation during Drops, hot-account sub-accounts, ledger tables and digest storage, a finance-ops breaks console.
- **Month 12:** multi-currency with explicit FX accounts, per-country books for residency (Q51), automated payout batching with pre-payout checks.

**What great candidates add:**
- The "entries sum to zero" invariant enforced in code **and** checked continuously.
- Reconciliation as a core component, not a report.
- Hot-account handling.

**Red flags:**
- A `balance` column updated in place with floats.
- Deleting or editing entries to fix mistakes.
- Trusting the payment provider's webhooks to always arrive.

**Follow-up:** *The payment provider says a charge succeeded, but our ledger write failed and the user sees an error.*
The money moved, so the ledger must eventually reflect it. The provider's webhook (or the next reconciliation run) finds a successful charge with no matching transaction. The system then completes the order if stock still exists (posting the purchase with the same idempotency key) or refunds automatically if it can't. The user gets a clear message either way. This is why the checkout flow records a **pending intent** before calling the provider: you know what the charge was for.

**Follow-up:** *Kunal gets a refund after Anushka has already been paid out.*
Post the refund as a transaction that debits Anushka's creator payable account, which can go **negative**. Her next payouts offset it (a negative balance carries forward), per the creator terms. The ledger records exactly what happened, in order, with no edits.

**Follow-up:** *Finance says the books are off by ₹4,312 at month end.*
Run reconciliation at finer granularity: by day, then by account, then by transaction type, until the difference is isolated to specific transactions. Because entries are immutable and every transaction balances, the difference must be a **missing or extra transaction** relative to an external source, not silent corruption, which narrows the search enormously.

---

## Questions to ask your interviewer

At staff and principal level, your questions are part of the evaluation. They show what you'll care about on day one.

1. "What's the hardest technical decision the team has made in the last year, and would you make it again?"
2. "Where does the architecture hurt today: which system wakes people up at night?"
3. "How are architectural decisions recorded and reviewed? Who has the final say when teams disagree?"
4. "What does the team's on-call load look like, and how is it measured?"
5. "How do you measure reliability: SLOs per user journey, or uptime per service?"
6. "What's the biggest scaling event you expect in the next 12 months?"
7. "How much of a staff engineer's time here goes to hands-on design versus coaching and reviews?"
8. "What would make this hire a clear success after six months?"

## Your 21-day system design prep plan

Read one or two pages a day, then **practise out loud**: set a 45-minute timer and design something on a whiteboard or paper, using the [interview framework](#sd-interview-framework).

| Day | Read | Practise |
|---|---|---|
| 1 | [The PulseStream story](#sd-story) | Sketch PulseStream at 100 users, 1M and 100M |
| 2 | [Numbers every engineer should know](#sd-numbers) | Estimate QPS and storage for three apps you use daily |
| 3 | [Networking, DNS, CDNs and the edge](#sd-networking) | Explain what happens when you type a URL, in 5 minutes |
| 4 | [Load balancers, proxies and gateways](#sd-load-balancing) | Compare L4 and L7 balancing out loud |
| 5 | [Scaling out and statelessness](#sd-scaling) | Design autoscaling for a viral spike |
| 6 | [Replication, partitioning and sharding](#sd-replication-sharding) | Choose shard keys for a social app; find the hotspot |
| 7 | [SQL vs NoSQL and storage engines](#sd-storage-engines) | Explain B-trees vs LSM-trees with a drawing |
| 8 | [Distributed caching](#sd-caching) | Design a cache for a celebrity post; handle a stampede |
| 9 | [CAP, PACELC and consistency models](#sd-consistency) | Pick a consistency model for five features and defend it |
| 10 | [Rate limiting and fault tolerance](#sd-resilience) | Implement a token bucket on paper |
| 11 | [IDs, locks, consensus and clocks](#sd-coordination) | Explain Raft leader election simply |
| 12 | [Blobs, search and data pipelines](#sd-data-pipelines) | Design a large-file upload flow |
| 13 | [Multi-region and disaster recovery](#sd-multi-region) | Plan RPO and RTO for three kinds of data |
| 14 | [Case study 1: URL shortener and rate limiter](#sd-case-url-shortener) | Full 45-minute mock |
| 15 | [Case study 2: Global flash-sale checkout](#sd-case-flash-sale) | Full 45-minute mock |
| 16 | [Case study 3: Notifications and news feed](#sd-case-news-feed) | Full 45-minute mock |
| 17 | [Case study 4: Chat and presence](#sd-case-chat) | Full 45-minute mock |
| 18 | [Case study 5: Video upload and streaming](#sd-case-video) and [Case study 6: Proximity search](#sd-case-proximity) | Two shorter mocks |
| 19 | [The 45-minute interview](#sd-interview-framework) and [Tier 1](#sd-interview-tier1) | Answer Tier 1 questions out loud |
| 20 | [Tier 2](#sd-interview-tier2) | Answer, then attempt every follow-up |
| 21 | This page (Tier 3) | One staff question (Q41–Q52) and one full round (Q53–Q58), timed |

Want more depth on the Azure side? Pair days 4, 13 and 15 with [gateways](#services-gateways), [scale and reliability](#services-scale) and [the outbox pattern](#messaging-outbox).

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly): replication, partitioning, consistency, stream processing.
- Alex Xu, *System Design Interview*, volumes 1 and 2: web crawler, typeahead, key-value store, metrics monitoring and payment system case studies.
- DeCandia et al., "Dynamo: Amazon's Highly Available Key-value Store" (SOSP 2007).
- Pelkonen et al., "Gorilla: A Fast, Scalable, In-Memory Time Series Database" (VLDB 2015).
- Heydon and Najork, "Mercator: A Scalable, Extensible Web Crawler" (1999).
- Jeffrey Dean and Luiz André Barroso, "The Tail at Scale" (Communications of the ACM, 2013).
- Shapiro et al., "Conflict-free Replicated Data Types" (2011); Kulkarni et al., "Logical Physical Clocks" (hybrid logical clocks, 2014).
- Daniel Abadi, "Consistency Tradeoffs in Modern Distributed Database System Design" (PACELC, 2012).
- Betsy Beyer et al., *Site Reliability Engineering* (Google): SLOs, incident management, monitoring.
- AWS Builders' Library, "Workload isolation using shuffle-sharding".
- Microsoft Learn: Azure Architecture Center, *Deployment Stamps pattern*; Cosmos DB *conflict resolution* and *consistency levels*; Azure SQL Database *ledger overview*; Azure Monitor *managed service for Prometheus*; Azure Front Door *health probes and routing*; Azure Well-Architected Framework *cost optimisation*; Azure Chaos Studio; Azure Load Testing.
