---
title: Interview bank · Tier 3, staff and principal
track: System Design
date: 2026-12-01
summary: Eighteen system design questions for staff and principal level, from two-way (active-active) conflicts and region outages to six full design rounds. Each has model answers, red flags and hard follow-up questions.
---

The person who knows the most can fail this interview. And one of the strongest answers in it is "I wouldn't build that."

After this page, you can defend a decision with numbers and say what would change your mind. You can also lead a full design round, from the first question to the plan for month 12.

## Learning objectives

After reading this page, you'll be able to:

- Defend design choices with numbers and user impact.
- Plan for growth, outages, migrations and cost.
- Handle very busy users and workflows that run across services.
- Run a full system design round from requirements to trade-offs.

## In short

This is the hardest level.
- Tier 1 checked that you know the building blocks.
- Tier 2 checked that you can scale them and handle their unusual cases.
- Tier 3 checks something different: **can people trust you with a whole platform, a whole team and a whole budget?**

Questions Q41–Q52 test judgement, as asked of a staff or principal engineer (very senior levels). Q53–Q58 are six complete design rounds. They show how a strong candidate would run them, with numbers, diagrams, failure cases and a plan for month 1, 6 and 12.

PulseStream has **100 million daily active users**. Every answer uses it.

## What changes at staff and principal level

At this level, **knowing the right answer is not enough**. The interviewer expects you to know what a quorum is. What they really test is this: can you make a good decision when the requirements are unclear, the choices are costly and three teams disagree? For example, finance wants one region because it's cheaper. The feed team wants three, and the lawyers say that some data may not leave its country.

Meera, PulseStream's CTO, said it directly when she interviewed her first principal engineer: *"A senior engineer tells me how to build it. A principal tells me whether we should build it, what it will cost us in two years, and how we'll know if we were wrong."*

| Lens | Senior answer | Staff / principal answer |
|---|---|---|
| **Scope** | One service, done well | Many systems, many teams, and the places where they connect |
| **Unclear needs** | Waits for clear requirements | Turns unclear goals into clear requirements and writes the assumptions down |
| **Trade-offs** | "It depends" | "It depends on X. At our numbers, X is true, so I choose A, and here is what would make me switch to B." |
| **Failure** | Mentions retries | Starts with the blast radius (how far damage spreads): what breaks, for whom, for how long, and how we stop it spreading |
| **Cost** | Ignores it, or guesses | Builds a cost per unit: per 1,000 users, per order, per video minute |
| **Change** | Designs the final system | Designs the **migration path** (how to get there) and makes every step possible to undo |
| **People** | Solves it alone | Names who must agree, who owns what, and how decisions are written down |
| **Saying no** | Builds what is asked | Disagrees, with data, when a request is risky or not needed |

### The answer shape that works

Strong staff answers almost always follow the same order. Learn it once and use it for every question on this page.

```mermaid
flowchart TB
  A["1 · Clarify<br/>users, scale, what 'good' means"] --> B["2 · Frame the decision<br/>what are we really choosing between?"]
  B --> C["3 · Options with trade-offs<br/>at our numbers, not in general"]
  C --> D["4 · Recommend<br/>pick one and say why"]
  D --> E["5 · Failure and blast radius<br/>what breaks, for whom, how long"]
  E --> F["6 · Rollout and reversibility<br/>how we get there safely"]
  F --> G["7 · How we'd know<br/>metrics, SLOs, kill switches"]
```

> **Aha!** Most candidates skip step 6, and principals care about it most. Any design looks great on a whiteboard. The hard part is moving from today's system to the new one **without one bad night**.

### How these answers are scored

Interviewers at this level usually score four things:

1. **Judgement:** did you choose sensible defaults and explain them with numbers?
2. **Depth when asked:** if they push on one area, can you go three levels deeper?
3. **Failure thinking:** do you say how your design can break, before you are asked?
4. **Communication:** could both a VP and a junior engineer follow you?

Number 4 sounds easy. "I'd take PN-counters for the likes and a single writer for the stock," says a candidate.

"Good," says Meera. "And how do you tell our CEO?"

"The number of likes can be a bit late. The last pair of sneakers can't be sold twice."

Every question below has:
- **What great candidates add:** the details that turn a "hire" into a "strong hire";
- **Red flags:** the answers that end the interview without anyone saying so.

---

## Part A · Staff and principal judgement questions

### Multi-region and consistency

### Q41. PulseStream runs active-active in three regions. Two users edit the same data in different regions at the same moment. How do you handle conflicting writes?

> **The idea:** When two regions accept writes, both may change the same item at once. Avoid this where you can. Where you can't, choose a merge rule that fits the data.

**Short answer:**
1. **Design so conflicts cannot happen:** where possible, give each item one home region or one writer.
2. For data that can be merged easily (likes, view counts, carts), use **CRDTs** (data types made to merge). Every region can write, and the results merge on their own.
3. Use **last-writer-wins** only where losing an update is acceptable.

Money and stock never go active-active (writes in several regions) without a single writer.

**Full answer:**

The trap here is to say "we will use last-writer-wins" and stop. LWW is a rule for *throwing data away*. Sometimes that is fine. Often it is not.

"The last writer wins," says the candidate. "And who tells the other one?" asks Meera.

A principal first **sorts the data into types**. Conflicts must be solved for each feature, not for each database:

| Data | Conflict likely? | Strategy | Why |
|---|---|---|---|
| **Profile edits** (bio, avatar) | Rare: one person edits their own profile | Write in the home region; LWW for each field as a backup | Losing one of two bio edits made at almost the same time is acceptable |
| **Likes and view counts** | All the time | **CRDT counter** (each region keeps its own count; the total is the sum) | Adding works in any order, and nothing is lost |
| **Comments** | None: you only add new ones | Insert only, with globally unique IDs; order by hybrid logical clock | You never overwrite a comment, so nothing can conflict |
| **Shopping cart** | Sometimes (phone and laptop) | **OR-set CRDT** (sets of adds and removes that merge) | Users expect items from both devices |
| **Drop stock** | All the time at peak | **Single writer**: one region owns each Drop's stock | Selling more than you have of a limited item costs real money and trust |
| **Payments and ledger** | Must never happen | One write region, strong consistency, idempotency keys | Being correct matters more than speed |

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

**How the CRDT counter works, in plain words.**
- Each region keeps its own number: `{EU: 1,200, IN: 3,400, US: 900}`.
- A region only adds to its own slot.
- When regions sync, each slot takes the **largest** value it has seen.
- The total shown is the sum.

"Take the largest in each slot" gives the same answer whatever order the syncs arrive in. So there is nothing to resolve. For likes that can be undone, keep a second set of slots for subtractions (a PN-counter).

**On Azure:** Cosmos DB with **multi-region writes** lets every region accept writes. You choose a conflict rule for each container:

- **Last-writer-wins** on `_ts` or on your own number field (for example a version you set).
- **Custom:** a merge stored procedure, or leave conflicts in the **conflicts feed** and solve them in your own code.

For CRDT counters, the simplest design is one document per region per counter (`post123:EU`, `post123:IN`, `post123:US`). Each region writes only its own document, so there are no conflicts at all. You add them up when you read, or in a background job.

Keep stock and the ledger (money records) in a container (or account) with **one write region**. Cosmos DB's **Strong** consistency is not available with multi-region writes. That is exactly why the "must never conflict" data lives somewhere else.

**What great candidates add:**
- They track the **conflict rate as an SLI** (service measure). A sudden rise usually means a routing bug.
- For LWW they use **versions set by the server or hybrid logical clocks**, never device clocks.
- They explain that a "home region" also makes data location rules easier (Q51).

**Red flags:**
- "Cosmos DB handles conflicts for us," without knowing what happens to the losing write.
- Using LWW for stock or balances.
- Assuming clocks in different regions agree to the millisecond.

**Follow-up:** *You chose LWW on timestamps for profiles. One region's clock is 3 seconds fast. What happens?*
For any writes within 3 seconds, that region wins every conflict, even when its write was older. No one notices. The fix is to stop trusting real clocks for order. Use a **hybrid logical clock** (real time plus a counter that only moves forward and is always higher than anything it has seen). Or use a **version number** for each item that grows on every write, with the region ID to break ties. Cosmos DB lets LWW use your own number field, so point it at your version.

**Follow-up:** *Raju moves from Pune to Berlin for a year. His home region is India. Now every profile write crosses the world. What do you do?*
Make the home region **movable**. Watch where writes come from. If most of a user's writes come from another region for, say, two weeks, plan a move:
1. pause writes for that user for a moment;
2. copy their data;
3. change the home region pointer in the routing table;
4. start writes again.

Data location laws may forbid moving some data (Q51), so check the policy first. Reads were always local, so Raju only noticed slow saves.

**Follow-up:** *A network partition heals and the conflicts feed has 2 million entries. How do you process them safely?*
Treat it like any backlog:
- solve each one in a way that is **safe to repeat** (running it again gives the same result);
- work in parallel by partition key;
- limit the speed, so live traffic is not starved;
- do the most important first (carts before bios);
- alert if the backlog is not shrinking.

Afterwards, the postmortem (review after an incident) asks why there were 2 million conflicts. A design without conflicts should produce very few.

### Q42. Product wants "strong consistency everywhere, to be safe". How do you choose consistency per feature, and how do you defend it?

> **The idea:** Fresh data has a price in speed and availability. So ask what goes wrong for the user if each feature is a few seconds old.

**Short answer:** Ask one question for each feature: **"What does the user see go wrong if this data is a few seconds old, and what does that cost us?"** Then choose the weakest model that keeps that cost acceptable. Defend it in product words: what users see, delay and money. Do not say "CAP theorem".

**Full answer:**

"Strong everywhere" sounds safe. But in a global system, it means every like, comment and feed load waits for regions to agree. That often adds 100–200 milliseconds to each write.

It uses more database capacity. It also lowers availability when the network has problems. **If you pay for safety on every request, it should give you something.**

Here is the table you would bring to the product meeting:

| Feature | If it is old for a few seconds… | Model | On Azure |
|---|---|---|---|
| Home feed | A post appears 3 s later. No one notices. | Eventual | Cosmos DB Eventual or Consistent prefix |
| Like count | "1.2M" and "1.2M". You cannot see a difference. | Eventual, rounded display | CRDT counters (Q41) |
| **My own new post** | "I posted and it disappeared!" Support tickets. | **Read-your-writes** | Cosmos DB **Session** consistency with the session token |
| Comment thread | A reply shows before the comment it answers. Confusing. | **Causal / consistent prefix** | Partition key per thread plus consistent prefix |
| Direct messages | Messages in the wrong order. Very confusing. | Order per conversation | One writer per conversation (sequence numbers) |
| **Drop stock** | We sell 1,050 of 1,000 pairs. Refunds, angry creators, news stories. | **Strong / linearizable** | Strong store in one region; subtract only if enough |
| **Payments** | Charged twice. Regulators get involved. | **Strong + idempotent** | Azure SQL (Hyperscale) in one write region |

Only **two rows** need strong consistency. Both are small sets of data with clear limits.

The same table on two axes (our judgement): strong consistency is cheap enough where the harm is real and the traffic is small.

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

**Defending it.** Turn each choice into a sentence the product manager can repeat to their boss:

- *"If likes are strongly consistent worldwide, every like waits for three continents to agree. That means slower taps for 100 million people, to make exact a number nobody reads exactly."*
- *"Your own posts will always appear for you at once. Others may see them a second or two later. Every big social app works this way."*
- *"Stock and payments are strongly consistent. We will never sell more than a Drop has, or charge anyone twice."*

Then **write it down**: one ADR (short decision record) per decision, with what users see, the reason, and what would make you change it.

**What great candidates add:**
- Cosmos DB's five levels, clearly explained: Strong, Bounded staleness, Session, Consistent prefix, Eventual.
- **Read-your-writes** solves most "consistency" complaints, and it is cheap.
- A test plan: add faults on purpose and check the history, not "we tested it on my laptop".

**Red flags:**
- Agreeing to strong everywhere to avoid an argument.
- Choosing eventual everywhere and not really answering about stock.
- Explaining the decision in words the product team cannot use.

**Follow-up:** *The product manager says the like count must be exact and live, because creators take screenshots of it.*
Be exact where it matters. Show a live **rounded** count in the app ("1.2M"). Show an **exact** count on the creator dashboard, rebuilt every minute from the CRDT slots. Creators take screenshots of the dashboard. If they still want exact and live everywhere, show the delay and cost, and let them decide in writing.

**Follow-up:** *How do you prove the system really gives the consistency you claim?*
Run **history-checking tests**:
- many clients read and write while you add faults (Chaos Studio for zone or network faults);
- record every operation with its time;
- give the history to a checker tool, which verifies it matches the model you claim (linearizability checkers such as Porcupine or Knossos, the Jepsen method).

Also watch production. For example, count each time a user reads an older version than their last write (a read-your-writes failure).

**Follow-up:** *Session consistency needs the session token. What happens when the mobile app talks to two different backend services?*
The token belongs to one Cosmos DB client session. If service A writes and service B reads, B does not have A's token. So the user may not see their own write. Fixes:
- send the session token (or a "last write version") back to the app, and pass it to the service that reads next;
- or send the read through the service that did the write.

This is a common real bug, so naming it is a strong sign.

### Growth, change and cost

### Q43. How do you design PulseStream so it can grow 10× without a rewrite?

> **The idea:** You don't build for ten times the size on day one. You make the choices that are hard to change correctly, and leave room to add the rest.

**Short answer:** Do not build for 10× now. Instead:
- **find the next bottleneck** (slowest part) in every layer;
- get the decisions that are costly to undo right;
- **leave seams** (places where you can change or grow later): stateless compute, keys that can be split, async steps, cells.

Then growth needs only settings and capacity, not a new design. Prove it with a 10× load test.

**Full answer:**

Ten times PulseStream is a billion daily users. Nobody builds that on day one, and nobody should. The principal skill is to know **which decisions are cheap to change later and which are not**.

**Costly to undo (get these right now):**

| Decision | Why it is hard to change later |
|---|---|
| **Partition / shard key** (user ID, creator ID, tenant) | Changing it means moving every row |
| **ID format** (64-bit, sortable by time, unique everywhere) | It is used in URLs, caches and other teams' databases |
| **Public API contracts** | Old mobile app versions stay in use for years |
| **Customer separation and data location model** | Legal effects, and effects on where data is kept |
| **Sync or async boundaries** | Changing a chain of calls to events changes how failures behave everywhere |

**Cheap to change (decide later):** instance sizes, cache sizes, number of shards (if the key is right), which managed service tier you use, most borders between internal services.

**The seams that make 10× easy:**

1. **Stateless compute** everywhere: to scale, add more copies.
2. **Data split by a key that spreads load**, even if there is only one partition today.
3. **Queues between senders and slow receivers**, so spikes wait in line and are not passed on.
4. **Idempotency** on every write, so retries under high load do not damage data.
5. **Limits set in configuration**: rate limits, pool sizes, timeouts and fan-out limits, not fixed in code.
6. **Cells** (Q52): scale by adding copies of a proven unit, not by growing one giant system.

**Then find how the work grows, not just the number.** Some parts grow in line with users (API servers). Some grow **much faster**: fan-out on write (one post is copied to N followers), every service calling every other, comparing every item with every item. 10× more users can mean 100× more fan-out work. For example, there are ten times as many posts a day, and each one goes to ten times as many followers.

Ask about each part: *"If users grow 10×, does this grow 10×, or more?"*

**Prove it.** Run Azure Load Testing at 10× the expected peak, in a setup like production. Watch where delay starts to rise. Keep a **headroom table** (spare capacity):

| Component | Today's peak | Tested limit | Headroom | Next bottleneck |
|---|---|---|---|---|
| API (Container Apps) | 175k req/s | 900k req/s | 5.1× | Database connections |
| Feed store (Cosmos DB) | 1.2M RU/s | 4M RU/s | 3.3× | Hot partitions for celebrities |
| Redis | 3M ops/s | 8M ops/s | 2.7× | Network bandwidth per node |

*(Illustrative numbers.)* The part with the least spare capacity is your next project.

**What great candidates add:**
- They separate **normal 10× growth** (a year away) from a **10× spike** (a creator goes viral tonight). A spike needs load shedding (refusing some work), not capacity.
- They mention the **people** side: on-call work, how often you deploy and team borders must also scale.
- They name a decision they would **not** make yet, on purpose.

**Red flags:**
- "We will use microservices and Kubernetes, so it scales."
- Designing for a billion users on day one.
- No load test, only confidence.

**Follow-up:** *What would you choose NOT to build yet?*
Multi-region active-active for features that do not need it, your own database, a service mesh, a global event-sourcing platform. Each is costly to run and easy to add later, **if** the seams exist. The rule: build the seam now, and build the scale when the headroom table says so.

**Follow-up:** *The 10× happens in one night: a famous creator goes viral and traffic jumps 10× in 6 minutes.*
More capacity cannot save you, because autoscaling takes minutes. You need **load shedding and graceful degradation** (turning features down on purpose):
- protect the main paths (watch, post, buy);
- drop or reduce the rest (recommendations become "trending", view counts stop changing);
- a waiting queue for checkout;
- cache the creator's content heavily.

When you know a big moment is coming (marketing tells you about Drops), add capacity in advance.

**Follow-up:** *Which measure tells you that you are three months from a scaling limit?*
The **headroom trend** for each part: tested limit divided by peak, plotted every week. If database headroom falls from 3× to 2× in a quarter, continue the line into the future. Also watch signs of fullness: connection pool use, throughput per partition, how old queued messages are. Limits rarely arrive without warning. They are on a graph that nobody looks at.

### Q44. A whole Azure region goes down in the middle of a global Drop. Walk me through the first 30 minutes.

> **The idea:** In an outage, order and clear roles matter more than clever tools. Find the problem, move traffic safely, protect the data and keep people informed.

**Short answer:**
- Detect it in under 2 minutes.
- Declare an incident with clear roles.
- **Let automation you agreed earlier move traffic** (Front Door health probes).
- Protect the databases with the failover you designed.
- Decide with the business whether to pause or extend the Drop.
- Tell users early.
- **Do not fail back** (move back) until things are calm.

**Full answer:**

This question means "show me you have done this". The interviewer wants **order, roles and decisions**, not a list of services.

| Time | What happens | Who |
|---|---|---|
| **0–2 min** | Test calls (synthetic probes) and Front Door health probes fail for the West Europe origins. Alerts fire on error rate and on fast use of the availability SLO budget. | Automation, on-call |
| **2–5 min** | On-call declares a Sev 1 (most serious incident). **Incident commander** (IC) is named: Suresh. Roles: operations lead, communications lead, note taker. A call opens. | Suresh |
| **3–6 min** | **Is it us?** Check the change log: any deploy or configuration change in the last hour? Check Azure Service Health. If our deploy caused it, roll back instead of failing over. | Ops lead |
| **5–8 min** | Front Door has already moved traffic to healthy origins (health probes, priority/weight routing). Check that the other regions can take it: CPU, connection pools, queue length. | Ritu (edge) |
| **6–10 min** | **Data layer.** Cosmos DB: confirm the account moved its write region (service-managed failover) or start it. Azure SQL ledger: choose **planned or forced** failover of the failover group. Forced may lose the last seconds of writes, so ledger reconciliation (checking records match, Q58) must run afterwards. | Nisha |
| **8–12 min** | **Capacity.** The other regions now get 50% more traffic. Raise autoscale limits, check quota, and turn features down: recommendations off, view counts stopped, video quality limited. | Ops lead |
| **10–15 min** | **Business decision:** Rajesh and Meera decide whether to **pause the Drop**, extend it by an hour, or continue with a waiting queue. One region owns the stock (Q41). If that region failed, ownership moves only after the database failover is confirmed. | IC with Rajesh |
| **10–15 min** | **Communication:** status page, message in the app, creator channel. "Drop paused, you won't lose your place." | Comms lead |
| **15–30 min** | Make it stable. Watch error budget use, age of queued messages, payment success rate. Stop all deploys. Start a timeline for the postmortem. | Everyone |
| **When the region returns** | **Do not move back at once.** Wait until it is stable, check and fix data, warm caches, then move traffic back slowly. | IC |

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

> **Aha!** The most important work was done **months before**:
> - health probes tuned;
> - regions sized to take over a lost neighbour (N+1 at region level);
> - written guides (runbooks) practised in game days (planned failure practice);
> - the "pause the Drop" decision agreed with the business.
>
> In a real incident you follow a plan. You do not invent one.

**What great candidates add:**
- Asking **"Is it us?"** early: most outages are caused by ourselves.
- The difference between **planned and forced** failover, and what data you might lose.
- A **reconciliation** step (checking records match) after failover for anything about money.

**Red flags:**
- "Azure handles failover automatically", with no detail.
- No roles, no messages, everyone debugging at once.
- Moving back as soon as the region looks healthy.

**Follow-up:** *The other regions do not have enough capacity: your quota limits you to 70% of what you need.*
This is why capacity for a lost region must be arranged **before**. Ask for more quota before big events and reserve capacity for important VM sizes. Size regions as N+1 for the main paths. During the incident, reduce load:
- a waiting queue for the Drop;
- turn off features that are not essential;
- lower video bitrates (saves bandwidth and CPU);
- serve logged-in buyers before anonymous visitors.

Serving 70% of users well is better than serving 100% badly.

**Follow-up:** *The failed region comes back after 40 minutes. What now?*
Leave traffic where it is. Let the recovered region's databases catch up and check that copying is healthy. Fix any data written during the split (ledger reconciliation, conflict feeds). Warm its caches. Then move traffic back in steps (10%, 25%, 50%), with a waiting margin so you do not switch back and forth. Move back in a quiet hour, not during the Drop.

**Follow-up:** *How do you know your failover works before you need it?*
Game days. Chaos Studio can create zone and dependency faults, and you can block a region at Front Door in a controlled test. Every quarter, move everything out of one region during a normal hour. Measure the time to recover and fix what surprised you. If you have never failed over, you do not have a disaster recovery plan. You only hope.

### Q45. p99 latency for the home feed doubled overnight. PulseStream has 200 services. How do you find the cause?

> **The idea:** When something slows down, narrow the search step by step. Find where and when it is slow, and then check what changed.

**Short answer:**
1. Check it is real and **find its limits** (which endpoint, region, zone, client, and since exactly when).
2. Compare with **changes** (deploys, configuration, traffic mix, versions of other services).
3. Follow **slow traces** (the path of single requests), not averages, along the slowest chain of calls.

The usual causes are queues when a resource is nearly full, and thread-pool starvation (no free threads). Others are connection pools, GC pauses, fewer cache hits and retries. Another is fan-out tail amplification (one request calling many, so slow cases add up).

**Full answer:**

With two hundred services, you cannot look at everything. You need a **funnel**: steps that narrow the search fast.

"Two hundred services," says Amit. "Which one do I open first?"

"None," says Suresh. "First tell me who is slow. Everybody, or only a few?"

The four steps below follow this funnel:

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

**Step 1: confirm and find the limits.** Is only p99 slower, or p50 too? If p50 is flat but p99 doubles, look for **tail** causes (problems with the slowest few calls: pauses, waiting for locks, a slow group of calls).

Split the measure by region, zone, endpoint, app version and type of customer. "Only Android in India" is a very different bug from "everything in every region".

**Step 2: what changed?** Get the list of changes for that time:
- deploys across all 200 services;
- feature flags switched;
- configuration changes;
- infrastructure changes;
- upgraded libraries or services;
- **traffic mix** (did a new country launch? did a celebrity go live?).

Most slowdowns match a change. Feature flags and slow rollouts make this easy, because you can compare groups of users.

**Step 3: follow the slow requests.** In Application Insights (or any OpenTelemetry tool), take the slowest 1% of feed requests. Look at their **end-to-end transactions** (the whole path). Ask: where does the time go on the **critical path** (the chain that decides the total time)?

A slow step in a parallel branch outside this path does not matter.

**Step 4: know the usual causes.**

| Suspect | Sign | Check |
|---|---|---|
| **Queues near full use** | Delay rises very fast once use passes ~70–80% | CPU, pool use, request queue length |
| **.NET thread-pool starvation** | Bursts of slowness, more and more threads, code that blocks while waiting for async work (sync-over-async) | .NET runtime counters: thread-pool queue length |
| **Connection pool used up** | Waiting before the call even starts | Pool wait time, `SqlClient` / `HttpClient` metrics |
| **GC pauses** | Regular spikes, large memory heaps | GC pause time, allocation rate |
| **Fewer cache hits** | More database calls per request | Hit ratio per cache, after a key or TTL change |
| **Retries** | Repeated calls to other services, slower when errors happen | Retry counters, number of service calls per request |
| **Fan-out tail amplification** | The feed calls 50 backends; one slow one makes the whole request slow | Number of calls per request |
| **Cross-zone or cross-region hops** | A service moved; every call now pays network delay | Where each service is, shown in traces |

**The maths of fan-out**, which interviewers like:
- The feed calls **100** backends at the same time.
- Each backend is slow (above its p99) **1%** of the time.
- The chance that all 100 are fast is `0.99^100`.
- So the chance that **at least one** is slow is `1 − 0.99^100 ≈ 63%`.

So a "1 in 100" problem in each backend becomes a problem for most feed requests. The p99 of the small services becomes something like the p50 of the top one. This is the main idea of *The Tail at Scale* by Dean and Barroso.

**Fixes, by cause:**
- call fewer services (calculate results in advance, combine them);
- **hedged requests** (if the first call is slower than p95, send a backup and cancel the slower one);
- shorter timeouts per call, inside a **total time limit**;
- join identical requests (coalescing);
- fix sync-over-async code;
- set pool sizes correctly;
- add capacity before use reaches 70%.

**What great candidates add:**
- Comparing p50 and p99 is the first clue.
- The fan-out formula, with real numbers.
- They would add a **delay budget** for each step, so next time you can see which service went over.

**Red flags:**
- "Add more servers" before finding the cause.
- Looking only at averages.
- Debugging 200 services one by one.

**Follow-up:** *Your traces are sampled at 1% (only 1% are kept), and the slow requests are rare. The sample does not contain them.*
Head-based sampling decides at the start of a request, before you know it will be slow. Switch to **tail-based sampling**: decide after the request ends. Keep all errors and all slow requests, and sample the rest, for example in an OpenTelemetry Collector layer. Also use **exemplars**: link each range in the delay chart to example trace IDs, so the slow range points straight to a slow trace.

**Follow-up:** *The slowdown appears in only one availability zone.*
Something in that zone is different. It may be a noisy neighbour on shared machines, a damaged network path, or a service instance that only lives there. Or a cache node that restarted empty. Compare measures for each zone. Short term: move traffic out of the zone at the load balancer. Long term: find the difference and fix it.

**Follow-up:** *Nothing changed. No deploys, no configuration. Delay still doubled.*
Then the **outside world** changed:
- traffic mix (one celebrity, one country);
- data shape (a user now has 2 million followers, so their queries are bigger);
- data growth passing a limit (an index no longer fits in memory, a partition split);
- certificate or DNS changes at a provider;
- a problem in a service you depend on.

"Nothing changed" usually means "nothing **we** deployed changed".

### Q46. Should PulseStream run its own Kafka, Redis and Elasticsearch clusters, or use the Azure managed services? How do you decide?

> **The idea:** A managed service costs money, but running it yourself costs people's time. Compare the full cost, and build only what makes your product special.

**Short answer:** Buy what is **common to everyone**. Build what **makes you different**. Compare the **total cost of ownership**, not only the server price. People's time for on-call, upgrades, patches and incidents usually costs more than the price difference. Before you commit, check the managed service's fixed limits and the cost of leaving it.

**Full answer:**

The classic mistake is to compare one line of the bill: "Event Hubs costs more than three VMs running Kafka." That is true, but it does not answer the question.

**Total cost of ownership (TCO):**

```text
TCO per year = infrastructure
             + people  (engineers × share of their time × loaded cost)
             + incidents (expected outages × cost per outage)
             + opportunity cost (what those engineers would build instead)
             − exit value (how easily you could leave)
```

*(Put in your own numbers. Never quote another company's prices in an interview.)*

"I can run Kafka for us," says Amit.

"I know," says Meera. "Also at three on a Sunday morning? And when you're on holiday?" That's the second line of the formula.

**Do this for each component:**

| Component | Self-hosted on AKS | Managed on Azure | What usually decides it |
|---|---|---|---|
| Streaming | Kafka (e.g. Strimzi) | Event Hubs (Kafka endpoint) | Do you need Kafka features that Event Hubs lacks? If not, managed wins on people cost |
| Cache | Redis on VMs or pods | Azure Managed Redis | Managed: failover, patching and geo-replication are done for you |
| Search | Elasticsearch / OpenSearch | Azure AI Search | Need your own plugins or very special ranking? Self-hosting may win |
| Relational | PostgreSQL on VMs | Azure Database for PostgreSQL / Azure SQL | Managed almost always: backups, high availability, patching |

**The questions that decide it:**

1. **Does it make us different?** PulseStream wins with a good feed, creator tools and Drops. It does not win by running Kafka better than Microsoft.
2. **Will we hit a fixed limit?** Every managed service has limits (throughput units, partition counts, index sizes). Compare them with your 3-year forecast.
3. **What does leaving cost?** Prefer managed services that use **open protocols** (Kafka protocol on Event Hubs, Redis protocol, PostgreSQL wire protocol). Then leaving is a migration, not a rewrite.
4. **Do we have the skills?** Running a data system yourself at 100M DAU needs deep knowledge. Do you have three people who can be woken at 3 a.m. for it?

**PulseStream's choice:** managed for almost everything. Self-hosted only where a managed limit or a missing feature is proven, and then a dedicated platform team owns it.

**What great candidates add:**
- People cost is the biggest part, and on-call **burnout** (exhaustion) is a real cost.
- Managed services with open protocols reduce lock-in (being unable to leave).
- Review the decision on a schedule, because your size and the services both change.

**Red flags:**
- Comparing VM prices with managed prices and stopping there.
- "Managed is always better" or "self-hosting is always cheaper", without numbers.
- Ignoring fixed limits until production hits them.

**Follow-up:** *At 50M users you hit a fixed limit of the managed service.*
The headroom chart should have warned you. Options, in order:
1. use the next tier, or a dedicated cluster offer;
2. **split the work** across several namespaces or instances (by region or product area);
3. change the design so less traffic goes through it (batch, compress, filter at the source);
4. only then, think about self-hosting that one workload.

**Follow-up:** *The team says "we can run Kafka for a third of the price".*
Ask them to fill in the TCO formula honestly:
- who is on call;
- hours per month for upgrades and broker (Kafka server) failures;
- the plan for full disks and rebalance incidents;
- the security patch process.

If self-hosting still wins, and the team has the skills, they may be right. Often the result changes once people's time is included.

**Follow-up:** *The managed service raises its price 40%.*
Now the cost of leaving matters. If you built on open protocols, you have a real other option. That also helps you negotiate. Meanwhile, use less (retention, compression, correct sizes). Build the other option only if the new TCO is really higher than self-hosting.

### Q47. PulseStream's main relational database is 40 TB and near its limits. Migrate it to sharded storage with zero downtime.

> **The idea:** Moving a live database is like moving house while you live in it. Copy the data, keep it up to date, check it and switch slowly. Keep a way back.

**Short answer:**
1. Choose the shard key from real query patterns.
2. Put a **routing layer** in front of data access.
3. **Backfill** (copy old data into) the new shards and keep them up to date with **change data capture**.
4. Check with **shadow reads** (read both and compare).
5. Move **reads, then writes**, slowly, one group of users at a time.
6. Keep **reverse replication** so you can go back.

Never ask the application to write to both places.

**Full answer:**

**Phase 0: choose the shard key.** Look at the most frequent and most costly queries. At PulseStream, almost everything belongs to a **user** or a **creator**, so `user_id` is the natural key. Then handle what does not fit:

| Problem | Solution |
|---|---|
| Usernames must be unique across all users | A small **global lookup table** (username → user_id) in its own store |
| Queries across many users (admin search, analytics) | A search index and analytics store filled by CDC, not the shards |
| Links between two users (Raju follows Priya) | Store both directions, each on its owner's shard; keep them in step with events |
| Auto-increment IDs that repeat across shards | Change to globally unique IDs that sort by time (Snowflake style) **before** the migration |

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

1. **Routing layer.** One library or service decides "where does user X live?" At first the answer is always "the old database". This is the seam (the place where you can switch).
2. **Backfill.** Copy a consistent snapshot into the new shards.
3. **CDC.** Send every change from the old database to the shards. Use Azure SQL change data capture or change tracking into Event Hubs through Debezium, or a managed migration service. The old database is still the source of truth.
4. **Shadow reads.** For some requests, read from both and compare. Log every difference. Fix until there are almost none.
5. **Move reads**, one group of users at a time.
6. **Move writes**, one group at a time. For each group: block writes very briefly (milliseconds to seconds), wait for CDC to catch up, change the routing table, and allow writes again. The shards are now the source of truth for that group.
7. **Reverse replication.** Send shard changes back to the old database, so you can switch back if something goes wrong.
8. **Remove the old system** only after weeks without problems.

**Why not let the app write to both?** The two writes cannot happen as one unbreakable step. One works and one fails, and the copies become different without anyone knowing. CDC from one source of truth avoids this.

**On Azure:** the target could be:
- Cosmos DB (partition key `/userId`);
- Azure SQL databases managed with the elastic database tools (shard map manager);
- Azure Database for PostgreSQL elastic clusters (based on Citus; check current status).

Hyperscale might also give years of spare room without any sharding. Check that first.

**What great candidates add:**
- First they ask **"do we need to shard at all?"** Hyperscale, read replicas, moving old data away and moving analytics off the live database often give years.
- They fix **ID creation** before they move data.
- They block writes **for one group at a time**, not for the whole system.

**Red flags:**
- A weekend of downtime at 100M DAU.
- The app writing to both places.
- No way back after writes have moved.

**Follow-up:** *Shadow reads show 0.01% differences. Is that good enough to switch?*
No, not until you know **what** they are. Sort them:
- timing (CDC was behind at the moment of comparison): fine;
- different order in results that have no fixed order: fine;
- real differences in data: not fine.

Real differences mean a bug in the data conversion or CDC. With 100M users, 0.01% is 10,000 people. Fix until the only differences left are timing ones you can explain.

**Follow-up:** *A feature needs one transaction across two users on different shards: sending money between creators.*
Do not use a distributed transaction. Build it as a **saga** (a chain of steps, each with an undo step) with a saved, safe-to-repeat intention:
1. take money on shard A and record a "pending transfer";
2. add money on shard B;
3. mark it complete;
4. if it fails, undo the first step.

For money, it is better to send it through the ledger (Q58), which is designed as one strongly consistent system.

**Follow-up:** *Writes have gone to the shards for three days and you find a bug. Go back.*
Reverse CDC has kept the old database up to date. So going back is only a routing change:
1. block writes for the affected group;
2. let reverse CDC finish copying;
3. point routing back;
4. allow writes again.

Then fix the bug, check again with shadow reads, and retry. Without reverse replication, going back means losing data. That is why it is step 7.

### Q48. Do the capacity planning and FinOps for PulseStream at 100M DAU. Where does the money go, and how do you control it?

> **The idea:** **FinOps** means managing cloud cost as a team habit. Start from how much traffic you expect, then find which part costs the most.

**Short answer:**
1. Build a **traffic model** (DAU → requests → peak).
2. Measure the **resource cost of one request**.
3. Add spare capacity for peaks and for losing a zone or region.
4. Track **unit costs** (per 1,000 DAU, per order, per video minute).

For a video app, **egress bandwidth** (data sent out) usually costs far more than compute. Control costs with tags, showback (showing each team its costs), budgets and alerts for unusual spending. Also use reservations for the steady part, autoscaling for peaks and cheaper storage levels for old data.

**Full answer:**

**The traffic model:**

```text
API requests per day  = 100M DAU × 50 requests per user        = 5 billion
Average QPS           = 5,000,000,000 / 86,400                 ≈ 58,000
Peak QPS (3× average)                                          ≈ 175,000
Drop spikes (short bursts, 3× peak)                            ≈ 500,000
```

**Compute, roughly** (say one vCPU handles ~500 typical API requests per second; measure yours):
- Peak needs `175,000 / 500 = 350 vCPU`.
- Add 30% spare capacity.
- Allow for losing one of three zones (×1.5).
- The result is near **700 vCPU** for the API layer at peak.

That is a few dozen large machines. It is real money, but not the biggest cost.

"So where is it?" asks Rajesh. "Show me the machine that eats it."

"It isn't a machine," says Nisha. "It's what we send out: ten minutes of video a day, for each of 100 million people."

**Video bandwidth, the really big cost:**

```text
Watch time per user per day   = 10 minutes = 600 seconds
Average bitrate               = 1 Mbps
Data per user per day         = 600 s × 1 Mb/s = 600 Mb = 75 MB
Total per day                 = 100M × 75 MB = 7.5 PB
Average egress                = 7.5 × 10^15 bytes × 8 / 86,400 s ≈ 694 Gbps
```

That is seven and a half petabytes a day. Even with a small price per GB, **sending data out and CDN delivery are most of the bill**. This changes what matters most:
- better video compression (codecs);
- adaptive bitrate, so a small phone screen does not download 1080p;
- a high CDN cache hit ratio;
- little traffic to the origin.

These matter more than saving on API servers.

**Unit costs.** Say the bill grows by 40% and the number of users by 60%. The total looks bad, but each user costs less than before. You see that only with a cost per unit. Show a few of these numbers on the main dashboard:

| Unit cost | Why it matters |
|---|---|
| **Cost per 1,000 DAU per day** | Shows if you are getting more or less efficient |
| **Cost per video minute delivered** | The biggest cost that changes with use |
| **Cost per order** | Whether Drops and shopping make money |
| **Cost per creator upload** | Video conversion and storage for each item |

**How to run FinOps** (managing cloud money as a team):

1. **Tag everything** (team, product, environment, cost centre). Enforce it with Azure Policy.
2. **Showback:** each team sees its own costs every week in Cost Management.
3. **Budgets and unusual spending alerts** for each team and subscription.
4. **Reservations or savings plans** for the steady base (capacity you always run). **Autoscale** for peaks. **Spot** capacity (cheap, but can be taken away) for batch work that can be stopped, such as converting old videos.
5. **Storage lifecycle:** hot → cool → cold → archive for old videos and logs. Delete what nobody needs.
6. **Control logs and telemetry:** sampling, how long you keep them, cheaper basic or auxiliary log levels (check current names).
7. **Design reviews include cost:** every design document has a cost section with unit costs.

**What great candidates add:**
- They find the **biggest cost** (egress here) before they improve anything.
- They use **unit costs**, not only the total bill. The bill should grow with users, but the cost per unit should fall.
- Engineering owns cost as an important measure, like an SLO, not only the finance team.

**Red flags:**
- Sizing for average traffic.
- Improving compute cost and ignoring bandwidth.
- No spare capacity for losing a zone.

**Follow-up:** *The CFO says the cloud bill doubled last month. What do you do in the first week?*
- **Day 1:** split the increase by service, team and tag. Usually 2–3 items cause it.
- **Day 2:** compare with changes: a new feature, debug logging left on, a longer keeping period. Also a job that does not stop, or traffic between regions from a wrongly set replica.
- **Days 3–5:** quick wins: stop the runaway job, fix the keeping period, choose correct sizes.
- **End of week:** a written report, plus protections so it cannot happen again without notice (budgets, alerts, cost section in design review).

**Follow-up:** *How do you forecast capacity for a huge Drop?*
Use the history of similar Drops. Look at peak users at the same time per follower of the creator, how many buy, and requests per buyer. Then:
1. multiply by the creator's audience;
2. add a safety factor;
3. load test that number;
4. scale up in advance (raise minimum instances an hour before);
5. fill caches in advance;
6. agree quota with Azure early.

Afterwards, compare the forecast with what happened and improve the model.

**Follow-up:** *Reservations or autoscale?*
Use both. Reserve the **minimum**: the capacity you run 24/7, even in the quietest hour. Autoscale everything above it. If you reserve for the peak, you waste money most of the day. If you autoscale the minimum, you lose the discount.

### Hard problems at scale

### Q49. Priya has 40 million followers. When she posts or goes live, she breaks the cache, the database and the feed. Fix the hot-key problem everywhere.

> **The idea:** A **hot key** is one item that receives a huge share of requests. One famous user can overload a single server, so treat that user differently.

**Short answer:** Treat famous users as a **different kind of key**.
- **Feed:** use **hybrid fan-out** (push posts to followers for normal users; followers pull posts for celebrities).
- **Cache:** use **in-memory cache inside each app, copies of the key and request coalescing** (one load for many requests).
- **Database:** **split busy writes** (sharded counters) and **separate** busy keys, not reshard everything.

Find hot keys automatically.

**Full answer:**

One person causes three kinds of failure:

| Layer | What breaks | Fix |
|---|---|---|
| **Feed** | Fan-out on write: one post = 40M inserts into feeds | **Pull for celebrities**: followers' feeds add her recent posts when they are read |
| **Cache** | Millions of reads per second for one key reach one Redis shard | **In-process L1 cache** (1–5 s TTL) + **key copies** (`post:123#0` … `#7`) + **request coalescing** |
| **Database** | Likes and comments on one post overload one partition | **Sharded counters** (N small counters, added up on read) + comments split by `postId + bucket` |
| **Live chat** | 5M viewers at the same time | Send through Azure Web PubSub groups; **show only a sample** of comments and limit the rate |

**Feed: hybrid fan-out.**

```mermaid
flowchart TB
  POST["New post"] --> CHK{"Author has more than<br/>~1M followers?"}
  CHK -->|"no"| PUSH["Fan-out on write<br/>insert into each follower's feed"]
  CHK -->|"yes"| STORE["Store once in the<br/>celebrity posts index"]
  READ["Raju opens his feed"] --> PRE["Precomputed feed<br/>from normal accounts"]
  READ --> PULL["Pull recent posts from the<br/>celebrities he follows"]
  PRE --> MERGE["Merge and rank"]
  PULL --> MERGE
```

There is no magic number for the limit. Adjust it using your own cost measurements.

**Cache: three methods together.**

1. **In-process L1 cache** on every API instance with a short TTL (1–5 seconds). A thousand instances each keep the post in memory. Redis then gets about one request per instance per TTL, not millions.
2. **Key copies:** save the value under 8 keys with different suffixes. Each reader picks one at random. Eight Redis shards share the load. A write updates all 8 (rare, because the post itself rarely changes).
3. **Request coalescing / single-flight:** on a miss, only one request per instance rebuilds the value, and the others wait. This prevents a stampede when the TTL ends.

**Database: split the busy write.** A like counter in one row gets 50,000 increases a second and becomes a queue waiting for a lock. Use **N small counters** (`likes:post123:0` … `:63`). Each like adds to a random one.

Reads add them all up (and cache the total). In Cosmos DB, the same idea spreads writes over several logical partitions.

**Finding hot keys.** You should not learn about a hot key from an outage.
- Sample access logs into a **count-min sketch** (a small structure that estimates how often each key appears), or use Redis hot-key tools.
- Alert when one key takes too large a share of a shard's traffic.
- Then handle it automatically as "hot" (copies, L1).

**What great candidates add:**
- Hybrid fan-out with a limit you **can adjust**.
- Splitting counter writes, and the cost this adds to reads.
- **Automatic** detection and handling of hot keys.

**Red flags:**
- "Add more Redis shards." (One key still lives on one shard.)
- Fan-out on write for everyone.
- Resharding the whole database for one user.

**Follow-up:** *Your consistent hashing ring works well, until one celebrity takes 40% of the traffic on one shard. How do you fix this without resharding the whole cluster?*
Fix the **key**, not the ring.
- **Reads:** copy the hot key to several shards using suffixes, and put an in-process L1 cache in front. Then the shard sees only a small part of the load.
- **Writes:** split them (sharded counters, buckets you only add to).
- If one item is truly enormous, **separate** it. Move only that key range to its own shard, or give that node more weight. Most systems can split one range or place a key on a chosen node.

The other 99.99% of keys never move.

**Follow-up:** *Sharded counters make reads costly: adding up 64 keys for every view.*
Cache the total with a short TTL (1–2 seconds). Readers get one cached value, and a background job or the first miss calculates it again. Use more small counters only for keys that are really hot (start with 1, raise to 64). The number shown is rounded anyway ("1.2M"), which is fine for likes.

**Follow-up:** *Priya goes live and 5 million people open the comment stream.*
Do not send every comment to everyone. Nobody can read 50,000 comments a second.
- Put comments into a queue.
- Limit the rate for each user.
- Choose a **sample** that people can read (put comments from people the viewer follows first, and apply moderation).
- Send through Azure Web PubSub groups spread over many hubs or units.

All comments are still saved for later.

### Q50. Design workflows across services that behave "exactly once" (for example, a Drop purchase: reserve stock, charge, create order, notify) even though networks retry and messages duplicate.

> **The idea:** Messages can arrive more than once, so you can't stop every repeat. Instead, make sure a repeat has no extra effect.

**Short answer:** Exactly-once delivery across services does not exist. What you can get is **exactly-once effects**: the result happens only once. You get this from **at-least-once delivery + safe-to-repeat (idempotent) processing + removing duplicates**:
- idempotency keys at the entry point;
- a transactional **outbox** (events saved in the same transaction as the data);
- an **inbox** on consumers that records processed messages;
- updates that happen only if the state is as expected;
- the payment company's idempotency keys;
- **reconciliation** (checking records match) as the last safety net.

**Full answer:**

Think of the button of a lift. Five people press it, and the lift still comes once. The other presses just have no extra effect. For example, Raju's phone may send "buy" three times, and he still gets one pair.

Here is the whole chain, from start to end:

```mermaid
flowchart TB
  C["Raju taps Buy<br/>client sends Idempotency-Key"] --> API["Checkout API<br/>stores key + result, unique constraint"]
  API --> TX["One local transaction<br/>order row + outbox row"]
  TX --> RELAY["Outbox relay publishes<br/>MessageId = outbox ID"]
  RELAY --> BUS["Service Bus<br/>duplicate detection on"]
  BUS --> PAY["Payments consumer<br/>inbox table dedups by MessageId"]
  PAY --> PSP["Payment provider call<br/>with its own idempotency key"]
  PAY --> NOTIF["Notifications consumer<br/>dedup by order ID"]
  REC["Nightly reconciliation<br/>orders vs payments vs stock"] -.->|"finds anything missed"| API
```

**The rules, in plain words:**

1. **Idempotency key at the entry point.** The client creates a key for each purchase attempt. The API first saves the key (with a unique constraint), then does the work, then saves the response. A retry with the same key gets the saved response. If the same key arrives with a **different body**, reject it (compare a hash of the body).
2. **Local transaction + outbox.** Save the order and the "please publish OrderPlaced" note in one database transaction. Then you never have an order without its event, or an event without its order. See [the outbox chapter](#messaging-outbox).
3. **Message IDs that do not change.** The relay (the sender) uses the outbox row ID as the message ID. If it crashes and sends again, it sends the *same* message, which the broker or consumer can drop.
4. **Idempotent consumers.** Each consumer saves processed message IDs in an inbox table, in the same transaction as its own work.
5. **Conditional state changes.** "Mark order PAID only if it is PENDING now" (an ETag or `WHERE status = 'PENDING'`). A repeated change then does nothing.
6. **Outside actions have their own keys.** The payment company gets an idempotency key made from the order ID.
7. **Reconciliation.** A job compares orders, payments and stock changes, and flags anything that does not match. The rules above reduce errors. Reconciliation catches the rest.

For more detail on each part: [idempotency and sagas](#services-resilience), [delivery semantics](#messaging-delivery).

**What great candidates add:**
- They say "exactly-once **effect**", never "exactly-once delivery".
- The **body hash** check on idempotency keys.
- Reconciliation is designed as a real component, not added later.

**Red flags:**
- "Kafka has exactly-once, so we are covered." (That covers processing from Kafka to Kafka, not your payment company.)
- Check, then act, without a unique constraint (two retries at the same time both pass the check).
- No plan for actions that cannot be undone.

**Follow-up:** *The outbox relay publishes the message, then crashes before marking the row as sent. What happens?*
When it restarts, it publishes the same row again, so there is a duplicate. This is expected and safe. The message has the **same MessageId** (the outbox row ID). If it is inside the detection window, Service Bus duplicate detection drops it. If not, the consumer's inbox table drops it. This is exactly why the consumer must be idempotent: the outbox promises *at least once*, never *exactly once*.

**Follow-up:** *The store of processed IDs (say, Redis) is down. Do you process or reject?*
It depends on the cost of a duplicate.
- **Payments and stock:** fail closed. Reject or pause, and let messages wait. A double charge is worse than a delay.
- **Likes or view counts:** fail open. A double like does no harm.

Even better, keep the record of processed IDs in the **same database** as the business write. Then it cannot be "down" on its own.

**Follow-up:** *You cannot take back an email. How do you avoid sending the order confirmation twice?*
Record "confirmation sent for order X" **before** you call the email provider. Use an idempotency key made from the order ID (if the provider supports one). If the call fails and you do not know the result, you can retry (risk: a duplicate) or not (risk: nothing sent).

For a confirmation email, a rare duplicate is acceptable, so retry. For a "your payout of ₹50,000 is on its way" message, check the status with the provider before sending again.

### Q51. PulseStream operates in the EU, India and the US. How do you design for data residency and sovereignty?

> **The idea:** **Data residency** means data must stay in a certain place. Sort your data by type, give each user a home area and enforce the rules in the system.

**Short answer:**
1. Sort the data into types.
2. Give every user a **home geography** (region group, such as the EU) at sign-up.
3. Keep their personal data in **regional data planes** inside it, including backups, logs and disaster recovery regions.
4. Keep only non-personal or pseudonymous (name replaced by a code) data in a small **global control plane**.
5. Use **encryption keys for each region**.
6. Enforce data location with policy rules, not good intentions.

Lawyers decide the rules. The architecture makes sure the rules are followed.

**Full answer:**

An architect should not pretend to be a lawyer. Laws differ and change: the EU's GDPR, India's Digital Personal Data Protection Act 2023 (and its rules) and various US state laws. Your job is to build a system where **whatever the lawyers decide can really be enforced**, and proven.

**Step 1: classify the data.**

| Class | Examples | Where it stays |
|---|---|---|
| **Personal data** | Name, email, phone, address, DMs, watch history | Stays in the user's home geography |
| **Payment data** | Cards (the payment company gives tokens instead), transactions | Home geography; card data stays with the payment company |
| **Public content** | A creator's public video and caption | Can be delivered worldwide (that is why it was published) |
| **Operational telemetry** | Logs, traces | Treated as personal if they contain identifiers; keep in the region |
| **Aggregates (totals)** | "Views per country per day" | Can be global after all personal details are properly removed |

**Step 2: regional data planes, small global control plane.**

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
- **Backups and disaster recovery** must stay in the same geography. Choose a backup region inside it.
- **Logs and traces:** one Log Analytics workspace per geography. Remove identifiers before anything goes global.
- **Encryption:** your own keys (customer-managed) in a Key Vault **per geography**. Then data copied elsewhere by mistake cannot be read.
- **Support access:** engineers in another country see data only through limited views, given just when needed, and recorded.
- **Enforcement:** Azure Policy "allowed locations" per subscription. Each geography has its own subscriptions, so a wrongly set resource is refused, not only discouraged.

**Features across geographies** (Raju in Pune follows a creator in Berlin) work because the creator's **public** content is global. Raju's follow and watch history stay in India.

**What great candidates add:**
- Backups, logs and support access, not only the main database.
- Policy enforcement and **proof for auditors**.
- Home geography is also used for routing, as in Q41.

**Red flags:**
- "We will add an EU region." (And then copy everything to all regions anyway.)
- Giving legal advice instead of building ways to enforce the rules.
- Forgetting telemetry, which is full of user IDs.

**Follow-up:** *A user moves from the EU to India for good.*
Treat it as a **controlled migration**:
1. confirm the legal basis (lawyers decide);
2. copy their data to the new data plane;
3. check it;
4. change the home geography pointer;
5. delete from the old plane, including caches (backups expire under the retention rules).

Log every step for audit.

**Follow-up:** *The analytics team wants global numbers across all three geographies.*
Add up the data **inside** each geography. Make it anonymous (minimum group sizes, remove rare combinations). Send only totals to a global analytics store. If they need analysis per user, it runs inside the region.

**Follow-up:** *A celebrity's post goes viral worldwide. Does caching it in every region break data location rules?*
Public content is not personal data in the same way, and it was published for the world to see. Cache and deliver it globally. But the **viewer data** (who watched, who liked) stays in each viewer's home geography. The creator sees it only as totals, or under rules for creators that lawyers approve.

### Q52. When would you say no to microservices for a new PulseStream product? And when would you use a cell-based architecture?

> **The idea:** Microservices and cells both add work to run. Use them only when the problem they solve is real, such as team size or the size of a failure.

**Short answer:**
- **Say no to microservices** when the team is small, the business area is still unclear or there is no platform to run them. Start with a **modular monolith** (one app with clear modules inside).
- **Use cells** when the business needs a **small blast radius** (small damage area) at very large scale. A cell is one of many independent copies of the full system. Each serves a part of the users, behind a thin router.
- Add **shuffle sharding** to stop one noisy customer hurting others.

**Full answer:**

**Saying no to microservices.** Take a new product, PulseStream Studio (creator analytics), with 6 engineers and requirements that change every week. It should be a **modular monolith**:
- one thing to deploy;
- clear modules inside;
- one database with a separate schema per module.

You get fast changes, easy debugging and ACID transactions. If a module later needs its own scaling or its own team, take it out. See [Breaking the monolith](#services-breaking-monolith) for the full argument.

**Cells: limiting the blast radius.** At 100M DAU, one bad deploy or one bad configuration can hurt everyone at once. A **cell** is a complete, independent copy of the system (compute, databases, caches, queues). It serves a fixed group of users. For example, somebody makes a typing mistake in a configuration file. In one big system, 100 million people see it. With 20 cells, 5 million see it, and the release stops there.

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

**Why it helps:**
- **Blast radius = 1/N.** A bad deploy goes to one cell first. If it breaks, only 1/N of users notice.
- **Proven unit of growth.** Each cell is load tested to a known size. To grow, add cells.
- **Easy capacity planning.** "One cell holds 10M users" is simpler than modelling one giant system.

**The costs:**
- repeated infrastructure (some fixed cost for each cell);
- features across cells (search, global feeds) need a global layer;
- the **router must be very simple and reliable**;
- moving a user between cells is a migration.

On Azure, this is the **Deployment Stamps** pattern from the Azure Architecture Center. Each stamp (cell) has its own resource group or subscription and is deployed from the same templates. Front Door or a routing service sends users to their stamp.

**Shuffle sharding.** Even inside a shared service, you can limit the harm one customer does.
- Putting each customer on 1 of 8 nodes means a noisy customer harms 1/8 of everyone.
- Instead, give each customer a **random pair of 2 nodes out of 8**.
- There are `8 × 7 / 2 = 28` possible pairs, so two customers rarely share both nodes.
- If one customer's traffic kills their two nodes, most other customers still have at least one healthy node.
- With 100 nodes and 5 per customer, there are about **75 million** combinations. The chance that another customer has exactly the same set is tiny.

**What great candidates add:**
- Cells and microservices are **independent choices**: a cell can hold a monolith or microservices.
- The router is the one global single point of failure. So they design it to be very simple, cached and fixed.
- The main reliability gain is deploying **one cell at a time**.

**Red flags:**
- Microservices for a 6-person team on a new product.
- Describing cells without the router or the cross-cell problem.
- Mixing up shuffle sharding with normal hashing.

**Follow-up:** *A celebrity has more followers than a whole cell can serve.*
Celebrity *content* is not served from one cell. It is public content, cached globally. The celebrity's *account* (profile, orders, DMs) lives in one cell like anyone else's. If that one account's own traffic (creator dashboard, live shopping admin) is too big, give it its own cell or reserved capacity inside its cell.

**Follow-up:** *How many cells, and how big?*
Big enough that the fixed cost per cell is small compared with its total cost. Small enough that losing one is survivable and the damage is acceptable. Start with "what share of users can we accept hurting at once?" (say 5% → at least 20 cells). Then load test one cell to find its limit, and keep each cell well below it.

**Follow-up:** *A bug in the cell router sends everyone to cell 1.*
That is why the router must be the simplest part you own:
- a fixed, versioned mapping table cached at the edge;
- changed rarely;
- released slowly with automatic rollback, like everything else;
- plus a traffic limit per cell, so cell 1 rejects the extra instead of collapsing.

Test how the router fails in game days.

---

## Part B · Full system design rounds

Each round below is written as a strong candidate would run a 45-minute interview. The order is: **requirements → estimates → API → data model → architecture → deep dives → failure modes → trade-offs → Azure mapping → growth plan**. The [45-minute framework page](#sd-interview-framework) explains the timing.

### Q53. Design a distributed key-value store, Dynamo-style.

> **The idea:** A key-value store saves a value under a key, across many servers. The design copies each key and lets you choose how many copies must answer.

**Short answer:**
- A ring of servers using **consistent hashing with virtual nodes**.
- Each key is copied to **N = 3** servers in different zones.
- **Adjustable quorums** (R + W > N to read your own writes).
- **Hinted handoff** and **sloppy quorums** (a stand-in server takes the write) to stay available.
- **Version vectors** (or last-writer-wins) for conflicts.
- **Read repair** and **Merkle-tree anti-entropy** (comparing copies) to fix differences.
- **Gossip** (servers tell each other) to know who is in the group.
- An **LSM-tree** storage engine on each server.

**Full answer:**

#### Requirements

PulseStream needs a store for session data, carts, user settings and presence (who is online). It needs simple `get(key)` and `put(key, value)`, very high traffic, and writes that always work.

- **Functional** (what it does): `get`, `put`, `delete`; values up to 1 MB (most around 1 KB); optional TTL.
- **Non-functional** (how well it does it): always accepts writes (leans AP), p99 under 10 ms inside a region, scales out. It also survives a zone failure, with consistency chosen per request.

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

Traffic decides the cluster size here, not storage. That is common for busy key-value work.

#### API

```text
GET    /kv/{key}?consistency=one|quorum|all       → value + version context
PUT    /kv/{key}  body: value, context, ttl?       → new version context
DELETE /kv/{key}  body: context                    → tombstone
```

`get` returns a **context** (version vector). The client sends it back with `put`, so the store knows which version the client saw.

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

**Splitting data: consistent hashing with virtual nodes.** Hash each key onto a ring. Each real server owns many small ranges (say 256 virtual nodes). So load spreads evenly, and a new server takes a little from everyone. A key's **preference list** is the next N different real servers clockwise, chosen to be in **different zones**.

**Writes, step by step:**
1. The client sends `put` to a coordinator (a server in the key's preference list).
2. The coordinator gives a new version (adds one to its slot in the version vector).
3. It writes locally (WAL first, then memtable) and sends to the other replicas.
4. When **W** replicas confirm, it returns success.

**Reads:** the coordinator asks the replicas and waits for **R** answers. If they disagree, it returns all the conflicting versions ("siblings") or picks one. In the background it **read-repairs** (updates) old replicas.

**Quorums:** with N = 3, choose R = 2 and W = 2, so R + W > N. Then every read includes at least one replica that saw the latest confirmed write. R = 1, W = 1 is fastest but may read old data.

**Sloppy quorum and hinted handoff:** if a replica is down, the coordinator writes to the next healthy server with a **hint** ("this belongs to node B"). When B returns, the data is handed back to it. Writes keep working during failures. The cost: a quorum read may miss the latest write for a short time.

**Conflicts:** two writes to one key at the same time in different places create **siblings** (two versions). Options:
- return both to the client to merge (carts merge well);
- use CRDTs;
- use **last-writer-wins** with a hybrid logical clock (simple, but drops one write).

**Anti-entropy:** replicas build a **Merkle tree** of their key ranges (a tree of hashes). Comparing two trees from the top down quickly shows which small ranges differ. They exchange only those keys instead of comparing all 210 GB.

**Membership:** every second, servers **gossip** (share their state) with a few random others. They find failures using timeouts or a phi-accrual detector (a method that estimates how likely a failure is), so a slow server is not declared dead too quickly.

#### Failure modes

| Failure | Behaviour |
|---|---|
| One server down | Sloppy quorum + hinted handoff; reads still reach R replicas |
| Zone down | Each key still has 2 replicas in other zones; quorum still works |
| Network partition | Both sides accept writes (AP); conflicts are solved after it heals |
| Server slow, not dead | Coordinator uses the fastest R replies; consider hedged reads |
| Disk damage | Checksums on SSTables; repair from other replicas |

#### Trade-offs

- **AP or CP:** if writes always work, you must handle conflicts. If the use case cannot accept that (stock), use a strongly consistent store.
- **Version vectors or LWW:** vectors never lose writes, but clients must merge. LWW is simple but loses data.
- **Virtual nodes:** better balance and faster rebuilds, but more data to track and more ranges to repair.

#### Azure mapping

In real life you would rarely build this. **Cosmos DB** (partitioned, many regions, adjustable consistency) or **Azure Managed Instance for Apache Cassandra** (a Dynamo-family design) gives you this as a service. If you truly had to build it:
- AKS with storage-optimised VMs with local NVMe disks;
- servers spread across availability zones;
- a StatefulSet per node pool;
- Blob Storage for snapshots.

#### Evolution plan

- **Month 1:** use Cosmos DB with partition key = key; measure how it is used and what it costs.
- **Month 6:** if cost or a limit forces a change, look at managed Cassandra; add client-side caching for hot keys.
- **Month 12:** only if neither fits, build your own store, and only for the narrow job that needs it.

**What great candidates add:**
- Size the system by traffic, including the extra work for copies.
- Preference lists that consider zones.
- "I would buy this, not build it", with reasons.

**Red flags:**
- Hash mod N instead of consistent hashing.
- No plan for conflicts in an AP system.
- Forgetting that copies multiply the write load.

**Follow-up:** *You add 10 servers to the 145-server cluster. How much data moves, and how do you stop it hurting live traffic?*
With virtual nodes, about `10 / 155 ≈ 6.5%` of the data moves, taken evenly from every existing server. Copy it **slowly** (a bandwidth limit per server), in quieter hours. Change ownership of a range only after its copy is complete and checked.

**Follow-up:** *Two clients write the same cart in two zones during a partition. What does the user see?*
After the partition heals, the next read returns two siblings. The cart service merges them (all items together, with removals tracked in an OR-set). It writes the merged version with a vector that is newer than both. The user sees one cart with everything they added. In rare cases, a removed item may come back. That is why carts use OR-sets and not simple joins.

**Follow-up:** *How do you delete data when some replicas might have missed the delete?*
Write a **tombstone** (a delete mark with a version) instead of removing the data. Keep tombstones longer than the longest time a replica can be out of step (the repair interval). Otherwise an old replica might bring the deleted value back during anti-entropy. Remove them later during compaction.

### Q54. Design a global distributed cache for PulseStream (profiles, post metadata, feed fragments) across four regions.

> **The idea:** A global cache is really several local caches. Each region keeps data close to its users, and events tell them when data changes.

**Short answer:**
- **A cache cluster in each region**, not one global cluster.
- **Cache-aside**, split by hash slots, with copies of each shard across zones.
- In every region, **delete cached items using events** from the database change feed.
- **Versioned values** and short TTLs as a safety net.
- Hot-key protection (in-process L1 cache, key copies, request coalescing).
- Optional active geo-replication for data that must be ready everywhere.

**Full answer:**

#### Requirements

- **Functional:** get and set with TTL for profiles, post details and feed pieces; remove them when data changes.
- **Non-functional:** p99 under 2 ms inside a region and 95%+ of requests found in cache. Survive loss of a server or zone. After writes, data is old for a few seconds at most.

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

**Why regional and not global?** A cache's job is to be **close**. A round trip to another region takes tens to hundreds of milliseconds. A local hit takes under a millisecond. Each region caches what its own users read. So the popular items differ by region (India's popular creators are not Germany's).

**Sharding.** Redis Cluster splits keys into **16,384 hash slots** spread over shards. Clients know the slot map and go straight to the right shard. Resharding moves slots, not the whole cluster.

**Invalidation** (removing old cached data) is the hard part. A famous line by Phil Karlton says it is one of the two hard things in computer science, and that is still true. The design:

1. Writes go only to the database (cache-aside).
2. Each region reads the database's **change feed**, and a small service (invalidator) deletes (or replaces) the changed keys.
3. Every cached value has a **version**. The invalidator never replaces a newer version with an older one.
4. A **TTL** (minutes) on everything is the safety net if an event is lost.

**Stampede protection.** When a hot key expires, thousands of requests miss at once. Use:
- **request coalescing** (one rebuild per key per instance);
- **probabilistic early refresh** (refresh a little before expiry, more likely as expiry gets close);
- **stale-while-revalidate** (serve the old value for a short time while one request refreshes it).

**Penetration protection.** Bots ask for IDs that do not exist, so every request misses and reaches the database. Cache **"not found" results** for a short time (30 s). For the worst cases, put a Bloom filter of real IDs in front.

**Hot keys:** in-process L1 caching, copies of keys with suffixes, and coalescing (see Q49).

#### Failure modes

| Failure | Effect | How to reduce it |
|---|---|---|
| Shard primary dies | A replica takes over in seconds | Replicas spread over zones; clients reload the slot map |
| Whole regional cache lost | Every request misses → the database collapses | Limit cache-miss traffic to the database, fill the cache from a snapshot, drop less important reads |
| Invalidation is late | Old data for seconds | Versioned writes, short TTLs for sensitive keys |
| Many keys expire at one moment (avalanche) | Many misses at the same time | Add random **jitter** to TTLs |

#### Trade-offs

- **Delete or update on invalidation:** deleting is simpler and safer (the next read rebuilds it). Updating avoids a miss, but can write old data if events arrive in the wrong order (versions fix this).
- **Geo-replicated cache or regional caches:** geo-replication keeps data ready everywhere, but adds conflicts between regions and cost. Use it only for a small set of data that is popular worldwide.

#### Azure mapping

- **Azure Managed Redis** per region (clustering, zone redundancy; active geo-replication where worth it — check current tier support).
- **Cosmos DB change feed** with Azure Functions or a Container Apps worker for invalidation.
- Front Door caching at the edge for public HTTP responses that can be cached.

#### Evolution plan

- **Month 1:** one Redis cluster per region, cache-aside, TTL only.
- **Month 6:** change-feed invalidation with versions; L1 caches; stampede protection.
- **Month 12:** automatic hot-key detection; geo-replication only for keys popular worldwide; tools to fill the cache after a regional failover.

**What great candidates add:**
- Treat "losing the cache can bring down the database" as a main failure case.
- Invalidation with versions.
- Random TTL jitter against avalanches.

**Red flags:**
- One global cache cluster.
- No plan for invalidation except "short TTL".
- Treating the cache as the source of truth.

**Follow-up:** *During a network partition, invalidation events for one region are lost. What happens?*
That region serves old values until their TTLs end. That is why we keep TTLs even with event-based invalidation. When the change feed reader recovers, it continues from its checkpoint and reads the missed changes. So no event is really lost unless the retention time runs out. For sensitive keys (prices during a Drop), use a much shorter TTL.

**Follow-up:** *You must add shards during peak traffic.*
Redis Cluster moves hash slots one at a time while it serves traffic, and clients follow redirects. It works, but it adds load. It is better to scale before the peak, using the headroom chart. If you must do it at peak, move slowly and watch delay.

**Follow-up:** *Why not just make the database faster and skip the cache?*
At 5M reads per second, the cache is many times cheaper per read, and much faster. But make sure the database can survive losing **part** of the cache. If your system only works when 99% of reads hit the cache, a cache problem becomes a full outage.

### Q55. Design a metrics and monitoring system for PulseStream: ingestion, storage, downsampling, querying and alerting.

> **The idea:** A monitoring system collects numbers over time and raises alerts. It must keep working when the system it watches is in trouble.

**Short answer:**
1. Agents (OpenTelemetry collectors) send data to an **ingestion layer** (the entry point).
2. A **partitioned log** holds it as a buffer.
3. **Ingesters** keep recent data in memory with a WAL, and save compressed **time-series blocks** to object storage.
4. A **compactor** merges blocks and **downsamples** them (keeps fewer points).
5. A **query layer** asks many parts and caches results.
6. A separate **alert evaluator** runs the rules, and **meta-monitoring** watches the monitoring itself.

Strictly control **cardinality** (the number of different series). Or buy it: Azure Monitor managed Prometheus + Managed Grafana.

**Full answer:**

#### Requirements

- **Functional:** take in metrics (counters, gauges, histograms) with labels; queries with totals and averages; dashboards; alert rules with notifications.
- **Non-functional:** take in 5M points per second; queries on recent data under 1 s. Keep full detail for 15 days, 1-minute data for 90 days and 1-hour data for 2 years. Alerts must work even when the main system is weak.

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

> **Aha!** 1-minute rollups (summaries) do not save much disk per day, because each point now holds four values. Downsampling mainly makes **queries faster** over long periods. The real storage saving comes from **deleting the raw 10-second data** after 15 days.

The real limit is not bytes. It is the number of **active series in memory**. 50M series, each with labels and a buffer of recent samples, need a lot of RAM across the ingester servers.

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

**Compression.** Timestamps come at regular times, so store the **difference of differences** (usually zero, which takes 1 bit). Values change slowly, so XOR each value with the one before and store only the changed bits. This is how Facebook's Gorilla reached about 1.4 bytes per point.

**Downsampling.** People rarely look at old data at 10-second detail. The compactor turns blocks into 1-minute and 1-hour summaries. Keep **min, max, sum and count**, not only the average. Then you can still calculate correct averages and see peaks.

**Cardinality control.** One careless label can make the number of series explode. A `user_id` label on a metric, with 100M users, creates 100M series. The entry gateway:
- limits series **per team**;
- rejects banned labels (user IDs, request IDs, raw URLs);
- reports the worst users of the limit.

Very detailed data belongs in **traces and logs**, not in metrics.

**High availability ingestion.** Run ingesters in pairs, or copy from the log. The query layer **removes duplicate** samples from the copies.

**Alerting.** The evaluator runs rules on a schedule (for example, SLO burn-rate alerts: how fast the error budget is used). It must be **independent enough** to keep working when dashboards are slow.

#### Failure modes

| Failure | How to reduce it |
|---|---|
| Ingester crashes | Read again from the WAL and the partitioned log |
| Cardinality explosion | Gateway limits; drop or combine the bad series |
| Query of death (one year across 50M series) | Query limits, cost estimate, use summaries, cancel long queries |
| The monitoring system itself is down | **Meta-monitoring** from outside: a "dead man's switch" alert that fires if the "I am alive" signals stop |

For example, a night without a single alert can mean two things. Everything is fine, or the alerts are broken. Only the last line of this table tells you which.

#### Trade-offs

- **Push or pull:** with pull (Prometheus collects from each target), you can see if a target is healthy. Push suits short jobs and serverless. Many systems use both.
- **Build or buy:** building this is a full-time job for a team, for ever. Buying is usually right, unless metrics are your product.

#### Azure mapping

- **Buy:** Azure Monitor managed service for Prometheus (collection, storage, PromQL), Azure Managed Grafana (dashboards), Azure Monitor alerts.
- **Your own analysis of telemetry:** Azure Data Explorer.
- **Parts to build with:** Event Hubs as the buffer, Blob Storage for blocks, AKS for ingesters.

#### Evolution plan

- **Month 1:** managed Prometheus + Managed Grafana; SLOs for the top 10 user tasks.
- **Month 6:** rules to control cardinality, recording rules (saved results) for costly queries, burn-rate alerts.
- **Month 12:** show each team its telemetry cost; tail-based trace sampling linked to metrics through exemplars.

**What great candidates add:**
- Cardinality is the main scaling risk.
- Keeping min, max, sum and count in summaries.
- Meta-monitoring.

**Red flags:**
- Storing raw data points in a relational table.
- No plan for how long to keep data or for downsampling.
- Alerts that depend on the same overloaded query path as dashboards.

**Follow-up:** *A team adds `user_id` as a label and ingest (incoming data) jumps 20×.*
The gateway should have rejected it. If it did not, remove that label at the gateway (relabelling), alert the team, and do not fill in old data. Then add the label to the banned list and give the team the right tool: detail per user goes to logs or traces.

**Follow-up:** *How are you paged if the monitoring system itself is down?*
Keep a "heartbeat" alert that always fires. Send it to an **external** service that pages you if the heartbeat **stops** arriving (a dead man's switch). Also run simple test calls from outside your own platform.

**Follow-up:** *Someone asks for p99 delay across all services for the last year.*
Answer from **1-hour summaries**, not raw data. Note that you cannot average percentiles. Store **histograms** (counts per range) in the summaries. Then you can calculate a correct yearly p99 by adding the ranges together.

### Q56. Design a web crawler. PulseStream wants to crawl the shop pages creators link to (for link previews and scam detection) and build a "Discover shops" index.

> **The idea:** A **web crawler** visits pages and follows their links. It must avoid doing the same work twice and must not overload any website.

**Short answer:**
- A **URL frontier** (the list of pages to visit) with priority queues and **politeness queues per host** (website).
- Many async **fetchers** that cache DNS and robots.txt (the site's rules for crawlers).
- **Removal of repeated URLs** with a Bloom filter plus an exact store.
- **Removal of repeated content** with fingerprints (SimHash).
- A parser that puts new links back into the frontier.
- Raw pages in **object storage**.
- A **re-crawl scheduler** based on how often pages change.

Split everything by **host**.

**Full answer:**

#### Requirements

- **Functional:** start from seed URLs, fetch pages, take out links, save content, visit again to keep it fresh; obey `robots.txt`; feed link previews and the shops index.
- **Non-functional:** 1 billion pages per month; polite (never overload a site); safe against traps and harmful pages; grows by adding workers.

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

**The frontier in two layers (the classic Mercator design):**
1. **Front queues by priority:** important URLs go first (busy creator shops, pages that changed recently).
2. **Back queues by host:** each host has its own queue. A host is fetched again only after a **politeness delay** (for example one request every few seconds per host, or what the `robots.txt` Crawl-delay asks). A heap (a structure that keeps the earliest item on top) of "next allowed fetch time per host" decides what to fetch next.

**Split by host.** Hash the **host name** to decide which crawler server owns it. Then politeness rules and robots.txt for a host live on one server, with no coordination.

**Removing repeated URLs.**
1. First make URLs uniform: lower-case the host, remove default ports, sort query parameters, drop tracking parameters such as `utm_*`.
2. Check a **Bloom filter**: "definitely new" or "probably seen".
3. A 1% false-positive rate means about 1% of new URLs are wrongly skipped. For a general crawler this is acceptable. For important seeds, check an exact key-value store.

**Removing repeated content.** Many URLs show the same or almost the same page. **SimHash** gives nearly equal pages fingerprints that differ in only a few bits. So you can skip saving and indexing the copies.

**Traps.** Calendars with no end (`/calendar?month=…` for ever), session IDs in URLs, paths that go deeper and deeper. Protections: maximum depth per host, maximum URLs per host in each round, detecting URL patterns, and making URLs uniform.

**Re-crawl.** Track how often each page really changes (compare fingerprints between visits). Visit again based on this: a shop's front page daily, an old blog post monthly.

**Safety.** You download content you cannot trust. So fetchers run in a sandbox (closed environment) with strict size and time limits, no JavaScript by default, and pages are read in separate workers.

#### Failure modes

| Failure | How to reduce it |
|---|---|
| A fetcher server dies | Its host queues move to other servers (consistent hashing on host); URLs in progress are retried |
| One giant host (50M URLs) | A limit per host in each round; it is crawled slowly but steadily |
| DNS becomes the bottleneck | A local caching resolver, async DNS |
| A site returns errors | Wait longer each time for that host; stop after many failures |
| Harmful page (zip bomb, a tiny file that opens into a huge one, or a huge response) | Size limits, timeouts, parsers in a sandbox |

#### Trade-offs

- **Freshness or coverage:** visiting known pages again competes with finding new ones. The priority queue is where you make this choice.
- **Bloom filter or exact store:** less memory or more accuracy.
- **Running JavaScript (rendering):** covers modern shops much better, but costs about ten times more per page. Do it only where needed.

#### Azure mapping

- Fetchers and parsers on **Container Apps** (KEDA adds instances when the frontier is long) or **AKS**.
- Raw pages in **Blob Storage**, moved to the cool tier after 30 days by lifecycle rules.
- The frontier on **Azure Managed Redis** (sorted sets for the next fetch time of each host), plus a durable store (Cosmos DB) for the full URL table.
- **Azure AI Search** for the shops index.
- **NAT Gateway** for a fixed, published set of outgoing IPs, so site owners can see who you are and contact you.

#### Evolution plan

- **Month 1:** crawl only linked shop pages, for previews and scam signs; simple queues per host.
- **Month 6:** the full two-layer frontier, SimHash, adjustable re-crawl.
- **Month 12:** run JavaScript only where needed, models that detect scams on crawled pages, crawling from regions closer to the target sites.

**What great candidates add:**
- Splitting by host, and a two-layer frontier.
- Making URLs uniform before removing repeats.
- Treating crawled content as dangerous.

**Red flags:**
- One global first-in, first-out queue (rude to sites and unfair).
- Ignoring robots.txt.
- No protection against traps.

**Follow-up:** *One host has 50 million URLs and fills the frontier.*
Queues per host already stop it from using all the fetchers, because that host is fetched only at its polite rate. Add a **budget per round** for each host, and do its most important pages first. The host is crawled all the time but slowly, and everyone else continues normally.

**Follow-up:** *The Bloom filter needs more than the memory you have.*
Split it across servers by host hash (each server keeps the filter for its own hosts). Or use a scalable Bloom filter that adds layers as it fills. Keep the exact URL store on disk as the source of truth.

**Follow-up:** *How do you know a page changed without downloading it?*
Send conditional requests (`If-None-Match` with the ETag, `If-Modified-Since`). Unchanged pages answer `304 Not Modified` with no body. Sitemaps with `lastmod` dates also help you decide what to visit first.

### Q57. Design typeahead (search autocomplete) for PulseStream's search box.

> **The idea:** Typeahead shows suggestions while you type, so it must be very fast. The trick is to prepare the answers before anyone asks.

**Short answer:**
1. Calculate the **top-k suggestions for each prefix** (the letters typed so far) in advance, from search logs.
2. Store them in a **prefix → suggestions** key-value map (built as a trie, a tree of letters).
3. Serve it from **memory** in every region, with p99 of a few milliseconds.
4. Cache short prefixes at the **edge**.
5. Mix in **trending** (suddenly popular) words from a streaming pipeline.
6. Then lightly **personalise** and **filter** before sending.

The client waits for a short pause in typing before it sends a request (debounce).

**Full answer:**

#### Requirements

- **Functional:** while the user types, return up to 10 suggestions (creators, products, hashtags); support trending words; remove offensive and banned words; several languages.
- **Non-functional:** total time under ~100 ms (server p99 under 10 ms); highly available; new trends appear within minutes.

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
→ ["priya rathore", "priya drop", "anubhav sneakers", ...]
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

**Why calculate in advance?** At 70k QPS, it is too slow to walk the trie and rank all endings during each request. Instead, each trie node already stores its **top-10** endings. Looking up a prefix is then one read from a map.

**Building it (a daily batch job):**
1. Count searches from the last N days, giving recent days more weight.
2. Remove junk: bot traffic, very rare searches (privacy: never suggest something only one person typed), banned words.
3. For every prefix of every popular search, keep the top 10 by score.
4. Write a **versioned snapshot** to Blob Storage. Serving servers load it and switch to it in one step.

**Trending (streaming):** a stream job counts searches per minute, giving older counts less and less weight (**exponential decay**). It finds words whose rate jumps far above normal (Priya announces a Drop and "priya drop" spikes). These words are added to the results within minutes, between daily builds.

**Sharding.** 15 GB fits on one large server. But for more traffic and availability, **copy the whole map** to several servers in each region. If it ever grows too big for one server, split by prefix range (`a–f`, `g–m`, …). Watch for uneven load (far more searches start with "s" than "x").

**Edge caching.** Very short prefixes (1–2 characters) are a small set and very popular. So cache them at Front Door for a minute or two. This removes a large part of the traffic before it reaches your service.

**Personalisation** is a light re-ordering of the shared top-k (move creators the user follows higher). It is not a separate trie for each user.

#### Failure modes

| Failure | How to reduce it |
|---|---|
| A build produces bad data | Check it before publishing (size, top prefixes look sensible); keep the previous version to switch back at once |
| Bots push false words into trending | Rate limits, bot filtering, a minimum number of different users before a word can trend |
| A serving server is empty at start | Load the snapshot before it joins the load balancer (readiness probe) |
| An offensive suggestion gets through | Check a block list when serving, plus a fast manual block list |

#### Trade-offs

- **Freshness or cost:** a daily batch is cheap and steady. Streaming adds fresh data and complexity.
- **Calculated in advance or ranked live:** speed or flexibility (personalisation stays light).
- **Edge caching:** big savings, but cached suggestions are a little old.

#### Azure mapping

- Search logs go into **Event Hubs**.
- The daily build runs on **Azure Databricks** or Fabric.
- Trending uses **Azure Stream Analytics** (or Databricks structured streaming) and writes to **Azure Managed Redis**.
- Snapshots are in **Blob Storage**.
- The suggest service runs on **Container Apps** in every region.
- **Front Door** caches short prefixes.

The full search results come from **Azure AI Search** (see [semantic search](#azure-semantic-search)).

#### Evolution plan

- **Month 1:** daily batch top-k, served from memory, debounce in the client.
- **Month 6:** streaming trends, edge caching, safety filtering.
- **Month 12:** many languages and transliteration (Hindi typed in English letters), light personalisation, forgiving spelling mistakes.

**What great candidates add:**
- Include debounce in the capacity maths.
- Privacy: never suggest rare searches.
- Versioned, checked snapshots that can be switched back.

**Red flags:**
- `SELECT … WHERE query LIKE 'anu%'` on every key press.
- No safety filtering.
- No way to show trending words.

**Follow-up:** *Priya announces a surprise Drop on a live stream. Everyone types her name within 30 seconds.*
The prefix "anu" is already cached and served from memory, so the load is fine. The hard part is **freshness**. The stream job sees "priya drop" rise within a minute and sends it to the trending store. So it appears in suggestions while the moment is live. For this reason, edge cache TTLs for these short prefixes should be short (a minute).

**Follow-up:** *Users make typing mistakes ("anuska").*
Add a fuzzy layer. Collect common misspellings from logs in advance (searches quickly followed by a corrected search). Or, when an exact prefix gives few results, compare with a smaller set of top words that differ by only a few letters (edit distance).

**Follow-up:** *How do you support Hindi typed in English letters, and also Devanagari?*
During the build, convert both forms to one shared key. For example, "priya" and "अनुष्का" point to the same entry. Store the display forms separately. Return suggestions in the script the user is typing.

### Q58. Design PulseStream's payment ledger: purchases, creator payouts, refunds and fees, with double-entry accounting and reconciliation.

> **The idea:** A **ledger** is a record of money movements. You only add entries, and each movement balances to zero. So mistakes are fixed with new entries.

**Short answer:**
- A **double-entry ledger** (every money movement is recorded on both sides) that you only **add to**.
- Every money movement is a **journal transaction** made of entries that **add up to zero**.
- Balances are calculated from entries (with saved snapshots), and never edited directly.
- Mistakes are fixed with **reversing entries** (new entries that cancel old ones).
- Everything is **safe to repeat**.
- It lives in **one strongly consistent store**.
- **Reconciliation** (matching) with the payment company and bank statements runs all the time to catch any difference.

**Full answer:**

#### Requirements

- **Functional:** record purchases, fees, creator earnings, payouts, refunds and chargebacks (the bank takes money back); show balances; produce statements and audit history.
- **Non-functional:** never lose or create money; full history for audit (who, what, when, why). Safe to repeat and strong consistency; changes to history can be detected; survive Drop bursts.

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

The size is modest, but correctness must be very high. This is a consistency problem, not a big data problem.

#### The double-entry idea, in plain words

Money never appears or disappears. It **moves between accounts**. Every transaction records where money came from and where it went, and the two sides cancel out. Raju buys a ₹2,000 hoodie in Priya's Drop, with a 10% platform fee:

| Account | Debit | Credit |
|---|---|---|
| Payment provider receivable | ₹2,000 | |
| Creator payable: Priya | | ₹1,800 |
| Platform fee revenue | | ₹200 |

Debits = credits = ₹2,000. If a transaction does not balance, the ledger rejects it. This one rule catches many kinds of bugs.

#### Data model

```text
accounts(account_id, owner_type, owner_id, currency, type)
transactions(txn_id, idempotency_key UNIQUE, type, status, created_at, metadata)
entries(entry_id, txn_id, account_id, direction, amount_minor, currency, created_at)
balance_snapshots(account_id, as_of_entry_id, balance_minor)
```

- **Store amounts as whole numbers of the smallest unit** (paise, cents). Never use floating point.
- **Entries are only added.** No updates, no deletes. A refund is a new transaction that reverses the first one.
- The rule "the entries of one transaction add up to zero for each currency" is checked when the transaction is written.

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

**Safe to repeat (idempotency).** Every ledger call carries an idempotency key (for example `purchase:{orderId}`), protected by a unique constraint. A repeated call returns the first transaction, so a network retry can never record money twice.

**State and the payment company.** A card payment moves through `authorised → captured → settled` (approved, taken, paid out to us). It can become `refunded` or `charged back`. Each change is a ledger transaction between the right accounts.

The company's webhooks (messages to your server) arrive late, twice and in the wrong order. So handle them safely and use **conditional changes** ("only capture if it is authorised now").

**Hot accounts.** The platform fee account gets money in **every** transaction. If you keep its balance in one row and update it each time, every purchase in a Drop waits for that row's lock. Fixes:
- do not keep a running balance on busy accounts while writing;
- **calculate** balances from entries plus regular **snapshots**;
- or split the busy account into N smaller accounts (`fees:0` … `fees:15`) and add them up for reports.

**Reconciliation, the safety net.** Even a perfect ledger can disagree with the outside world: a webhook never arrived, the company paid a different amount, a bank transfer failed. Every day (and during the day for big Drops), match three sources:
- **our ledger**;
- the **payment company's settlement report**;
- the **bank statement**.

Anything that does not match goes to a **breaks queue** with an owner and an age. Items older than a limit page someone.

**Proof against changes.** Azure SQL Database **ledger tables** (add-only ledger tables for entries) keep a cryptographic history. The database's **digests** (summary codes) can be stored in immutable (unchangeable) Blob Storage or Azure Confidential Ledger. Later you can prove the history was not changed.

#### Failure modes

| Failure | How to reduce it |
|---|---|
| The company charged the card, but our write failed | A webhook or reconciliation finds the charge with no ledger transaction → record it (safe to repeat) or refund |
| The same webhook arrives twice | Idempotency key based on the company's event ID |
| Region failover that loses the last seconds (forced failover) | Reconciliation with the payment company rebuilds anything missing |
| A bug records wrong amounts | Reversing entries plus correct entries; never edit history |
| Too much traffic at once | A queue in front of the ledger API; the ledger is the slowest, most careful step on purpose |

#### Trade-offs

- **One strongly consistent store or sharding:** one Azure SQL Hyperscale database easily handles this volume and keeps transactions over several accounts atomic (all or nothing). Shard only when you must. Then shard by **ledger book** (for example per country or legal company), so each transaction stays in one shard.
- **Calculated or stored balances:** calculated balances are always correct but slower to read. Snapshots plus recent entries give both.
- **Record now or later:** checkout can wait for a fast ledger write, or save the intention and record later. Money changes that users see (balances, payouts) should be recorded at once.

#### Azure mapping

- **Azure SQL Database Hyperscale** with ledger tables for the books.
- A transactional outbox to **Service Bus** for events to other services.
- Reconciliation jobs on **Container Apps jobs** or **Azure Data Factory**, reading settlement files from **Blob Storage**.
- Digests in immutable Blob Storage or **Azure Confidential Ledger**.
- Strict RBAC (role-based access) and Privileged Identity Management for anyone who can touch the books.

#### Evolution plan

- **Month 1:** double-entry design, safe-to-repeat recording, daily reconciliation with the payment company.
- **Month 6:** reconciliation during Drops, sub-accounts for busy accounts, ledger tables and digest storage, a screen for the finance team to handle mismatches.
- **Month 12:** several currencies with clear exchange accounts, books per country for data location (Q51), automatic grouped payouts with checks first.

**What great candidates add:**
- The rule "entries add up to zero" is enforced in code **and** checked all the time.
- Reconciliation is a core part, not a report.
- A plan for busy accounts.

**Red flags:**
- A `balance` column changed directly using floating point numbers.
- Deleting or editing entries to fix mistakes.
- Trusting that the payment company's webhooks always arrive.

**Follow-up:** *The payment company says a charge worked, but our ledger write failed and the user sees an error.*
The money moved, so the ledger must show it in the end. The company's webhook (or the next reconciliation run) finds a successful charge with no matching transaction. The system then:
- completes the order if stock still exists (records the purchase with the same idempotency key);
- or refunds automatically if it cannot.

In both cases the user gets a clear message. This is why checkout saves a **pending intention** before it calls the payment company: you know what the charge was for.

**Follow-up:** *Raju gets a refund after Priya has already been paid.*
Record the refund as a transaction that takes money from Priya's creator payable account. That account can go **below zero**. Her next payouts cover it (the negative balance carries forward), as the creator terms say. The ledger shows exactly what happened, in order, with no edits.

**Follow-up:** *Finance says the books are wrong by ₹4,312 at the end of the month.*
Run reconciliation in smaller and smaller parts until you find the exact transactions. Go by day, then by account, then by transaction type. Entries never change and every transaction balances. So the difference must be a **missing or extra transaction** compared with an outside source, not hidden damage. This makes the search much smaller.

---

## Questions to ask your interviewer

At staff and principal level, the interviewer also judges your questions. They show what you will care about on day one.

1. "What is the hardest technical decision the team made in the last year, and would you make it again?"
2. "Where does the architecture hurt today: which system wakes people up at night?"
3. "How are design decisions written down and reviewed? Who decides when teams disagree?"
4. "How heavy is the team's on-call work, and how do you measure it?"
5. "How do you measure reliability: SLOs for each user task, or uptime for each service?"
6. "What is the biggest scaling event you expect in the next 12 months?"
7. "How much of a staff engineer's time goes to designing and how much to coaching and reviews?"
8. "What would make this hire a clear success after six months?"

Two or three are enough. And if the answer to number 2 is "Nothing ever breaks here", ask how they know.

## Your 21-day system design prep plan

Read one or two pages a day. Then **practise out loud**: set a 45-minute timer and design something on a whiteboard or paper, using the [interview framework](#sd-interview-framework).

"I've read everything," you'll say on day 10. But what did you say aloud? In your head, every answer sounds good.

| Day | Read | Practise |
|---|---|---|
| 1 | [The PulseStream story](#sd-story) | Draw PulseStream at 100 users, 1M and 100M |
| 2 | [Numbers every engineer should know](#sd-numbers) | Estimate QPS and storage for three apps you use every day |
| 3 | [Networking, DNS, CDNs and the edge](#sd-networking) | Explain what happens when you type a URL, in 5 minutes |
| 4 | [Load balancers, proxies and gateways](#sd-load-balancing) | Compare L4 and L7 balancing out loud |
| 5 | [Scaling out and statelessness](#sd-scaling) | Design autoscaling for a viral spike |
| 6 | [Replication, partitioning and sharding](#sd-replication-sharding) | Choose shard keys for a social app; find the hotspot |
| 7 | [SQL vs NoSQL and storage engines](#sd-storage-engines) | Explain B-trees vs LSM-trees with a drawing |
| 8 | [Distributed caching](#sd-caching) | Design a cache for a celebrity post; handle a stampede |
| 9 | [CAP, PACELC and consistency models](#sd-consistency) | Pick a consistency model for five features and defend it |
| 10 | [Rate limiting and fault tolerance](#sd-resilience) | Write a token bucket on paper |
| 11 | [IDs, locks, consensus and clocks](#sd-coordination) | Explain Raft leader election simply |
| 12 | [Blobs, search and data pipelines](#sd-data-pipelines) | Design a large file upload |
| 13 | [Multi-region and disaster recovery](#sd-multi-region) | Plan RPO and RTO for three kinds of data |
| 14 | [Case study 1: URL shortener and rate limiter](#sd-case-url-shortener) | Full 45-minute practice interview |
| 15 | [Case study 2: Global flash-sale checkout](#sd-case-flash-sale) | Full 45-minute practice interview |
| 16 | [Case study 3: Notifications and news feed](#sd-case-news-feed) | Full 45-minute practice interview |
| 17 | [Case study 4: Chat and presence](#sd-case-chat) | Full 45-minute practice interview |
| 18 | [Case study 5: Video upload and streaming](#sd-case-video) and [Case study 6: Proximity search](#sd-case-proximity) | Two shorter practice interviews |
| 19 | [The 45-minute interview](#sd-interview-framework) and [Tier 1](#sd-interview-tier1) | Answer Tier 1 questions out loud |
| 20 | [Tier 2](#sd-interview-tier2) | Answer, then try every follow-up |
| 21 | This page (Tier 3) | One staff question (Q41–Q52) and one full round (Q53–Q58), with a timer |

Want to learn more about the Azure side? Add [gateways](#services-gateways), [scale and reliability](#services-scale) and [the outbox pattern](#messaging-outbox) to days 4, 13 and 15.

## Summary

- Start with the requirements and explain what each choice costs.
- Choose consistency, build or buy, and architecture by their effect on users and teams.
- Plan failures and migrations with clear steps and a way back.
- Treat very busy keys and repeated messages as normal cases.
- In a full design round, move from requirements to trade-offs in order.

## Next steps

- [The 45-minute system design interview](#sd-interview-framework)
- [Interview bank · Tier 2, scaling and distributed edge cases](#sd-interview-tier2)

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
- Microsoft Learn: Azure Architecture Center, *Deployment Stamps pattern*; Cosmos DB *conflict resolution* and *consistency levels*.
  Azure SQL Database *ledger overview*; Azure Monitor *managed service for Prometheus*; Azure Front Door *health probes and routing*.
  Azure Well-Architected Framework *cost optimisation*; Azure Chaos Studio; Azure Load Testing.
