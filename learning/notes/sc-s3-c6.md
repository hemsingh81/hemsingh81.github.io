---
title: Sangam · Ch 6 · The confluence
track: The Scale Chronicles
date: 2026-12-15
summary: At a team trip above the Triveni Sangam, a planned failure test on the old graph databases finds a forgotten job that created 8.04 million follow links, about 41,000 of them across blocks, and the team turns six chapters of incidents into one master plan for a social network.
---

The team is ready to switch off its old databases, but tests the switch-off first. You'll learn when a data move is really finished.

## Learning objectives

After reading this page, you'll be able to:

- Plan a failure test with a clear prediction and stop rules.
- Explain when a migration is truly complete.
- List every program that writes to a data store.
- Give each store exactly one owner service.
- Present the full social network design in an interview.

## In short

Here's the whole chapter in brief. A **migration** is a move of data or work to a new system.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Sangam has grown from 4,200 users and 40 requests a second to 240 million users and 4.2 million requests a second.

The team has moved its social graph (who follows whom) to a new store. The last step is to switch off 32 old Postgres clusters. First they run a chaos game day (they break something on purpose to see what happens).

They block all network access to the old servers and check that users notice nothing. But something does change.

- A job from Chapter 3, `onboarding-importer`, still writes follow links (edges) straight into the old servers.
- It uses its own database login. It never goes through `graph-svc` (the service that owns the graph).
- A sync (automatic copy) was left on so the team could go back. It has been copying those writes into the new store.
- That is 8.04 million edges in 30 days. About 41,000 of them follow someone who had blocked the follower.
- Nobody was harmed, because Chapter 4's block checks held everywhere.

The fix:

- lock old stores before shutting them down;
- give every store exactly one owner service;
- keep a full list of everything that writes to each store.

Then the team spends a day turning six chapters of hard lessons into a final design, twelve principles and a 45-minute interview plan.

| Scale card | Value |
|---|---|
| Users | 240M registered, 105M DAU (daily active users) |
| Peak handled | 4.2M RPS (requests per second, Chapter 5); designed to handle 5.5M RPS |
| Data | 9.6B posts; 38B follow edges; timelines 4.16 TB in RAM |
| Latency target | feed p99 350 ms; block enforcement p99 under 1 s |
| Monthly cost | about $14M (illustrative); old graph servers about $380,000 of it (illustrative) |

> **Related tracks:** [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions) · [GameDays](#sre-postmortems-chaos/h-gamedays) · [The strangler fig pattern](#dp-strangler-acl/h-pattern-strangler-fig) · [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days)

## Words you need

| Word | Simple meaning |
|---|---|
| Social graph | The data about who follows and blocks whom |
| Edge | One link in the graph, such as "A follows B" |
| Migration | Moving data and traffic from an old system to a new one |
| Cutover | The moment traffic moves to the new system |
| Rollback | Going back to the old way if something breaks |
| Sync | Automatic copying of changes from one store to another |
| Backfill | Copying the old data into the new store |
| Credentials | A login and password used by a person or a job |
| Fence | Lock a store so that nobody can write to it |
| Game day | A planned test where you break something on purpose |
| Owner service | The only service allowed to write to a store |
| Enforcement point | A place in the code that must obey a block |
| Decommission | Switch off and remove for good |
| Inventory | A full list of what exists |

## Previously on Sangam

Here's how results night ended.

Chapter 5 ended with the results-night crowd under control:

- pushes sent only as fast as reads could handle;
- a cold start cut from 9 calls to 2;
- a split (sharded) like counter;
- posts cached near users for 5 seconds;
- notifications sent only after the post had arrived in the region.

The graph-store migration was finished: writing to both stores, copying old data, comparing reads, then moving region by region. Writes to the 32 old clusters were switched off. A sync stayed on for 30 days so the team could go back.

Then Kishore Das opened screens that nobody owned. He saw a number that should have been zero. 3.1 writes a second were going into the old, read-only servers. They came from an application called `onboarding-importer`, using the database user `importer_rw`. He raised a ticket, "who is importer_rw?", with low priority.

The board approved shutting down the old servers. Kalyani announced a team trip to Prayagraj, with a chaos game day: "We'll turn the old graph off on purpose and watch nothing happen."

## 1 · The scene and the scale numbers

The team meets where two rivers join. It's test day for the old database servers.

**Day 1, 08:40. Month 42, mid-July. A guest house above the Triveni Sangam, Prayagraj.**

The monsoon rains have filled both rivers. From the veranda you can see where the muddy Ganga meets the greener Yamuna. The two colours flow side by side for a long way before they mix.

- 28 of Sangam's 410 engineers and leaders are here. The rest are in Kolkata, Hyderabad and Singapore. The Kolkata command centre is on a video call, on a laptop leaning against a flowerpot.
- **Keerthi Shetty** has set up on a cane table with her dented steel flask, two laptops and Duckworth, who is wearing a tiny paper life jacket. She has printed the experiment card (the test plan) and taped it to the railing.
- **Ramesh Bose** is humming.
- **Lalita Krishnan** has brought her napkin folder, which is now a large file box.
- **Gauravi Saxena** is reading the card for the third time.
- **Kalyani Verma** is on the phone with her mother, who got a new phone for her birthday and has promised to "test Sangam on it" this morning.

Kishore sits at the end of the table with the Why Book. The ticket he raised ten days ago still has no owner. He has added it to the experiment card under "known unknowns" (things we know we do not know), in his own handwriting.

Before Keerthi starts, Kalyani asks the question she has learned to ask first. "What's the blast radius?"

"Thirty-two clusters that nothing should be using," Keerthi says. "If I'm right, zero. If I'm wrong, we find out at 09:00 with everyone watching, instead of on shutdown day with nobody watching."

**The game day and the whole journey, in numbers:**

| Metric | Value |
|---|---|
| Users | 240M registered; 105M DAU; 38M active at once at the Chapter 5 peak |
| Peak handled | 4.2M RPS (Chapter 5); designed to handle 5.5M RPS |
| Normal traffic this morning | 1.1M RPS: feed 640,000; post/profile 170,000; notifications 60,000; Charcha and search 50,000; other 40,000; likes 100,000; comments 15,000; posts 11,000; follows and blocks 14,000 |
| Read:write this morning | 960,000:140,000, about 6.9:1 |
| Game-day scope | network access blocked (firewalled) to all 32 old Postgres graph clusters, on all machines; the new graph store handles 100% of graph reads and writes |
| Old-store write rate (expected 0) | 3.1 writes/s, `onboarding-importer`, user `importer_rw` |
| Edges it wrote in 30 days | 3.1 × 86,400 × 30 = **8.04M**, copied into the new store by the sync kept for going back |
| Edges that cross a block | **about 41,000** (0.51%) |
| New signups | 210,000/day; 18% use contact import (finding friends from the phone's contacts) |
| Message sizes | follow edge row about 90 B with indexes; graph event about 220 B; push copy of a post 3.2 KB |
| Bandwidth | old-to-new sync about 0.3 KB/s (3.1 edges/s), too small to see on any network graph; copying posts between regions about 1.3 Gbit/s per link at peak (illustrative) |
| Latency SLO (written target) | feed p50 40 ms, p95 150 ms, p99 350 ms; block enforcement p99 under 1 s |
| Availability target | 99.99% reads, 99.95% posting |
| Normal state for the test | follow success 99.99%; signup completion 92% |
| Stop rule (abort criterion) | signup completion below 85% for 5 minutes, or any safety SLO broken |
| Team | 410 engineers; 28 at the offsite (the team trip) |
| Monthly cost | about $14M (illustrative); the old servers about $380,000 of it (illustrative) |

**The business goal.** Shut down the old graph servers this quarter and save about $380,000 a month (illustrative). And, for Kalyani, spend two days making sure that the next 100 million users do not mean learning the last six lessons again.

## 2 · The architecture before it breaks

This is the data graph as the team believed it was, plus two things they missed.

This is the graph after the Chapter 5 migration, as the team believed it was. It also shows two things they did not know about: a side door, and a sync that copied in both directions.

```mermaid
flowchart LR
  api["API gateway"] --> gsvc["graph-svc"]
  gsvc --> newg["New graph store<br/>100 percent of reads and writes"]
  gsvc -.->|"writes switched off"| legacy["Legacy graph shards<br/>32 Postgres clusters"]
  newg --> rev["Reverse sync new to old<br/>rollback window"]
  rev --> legacy
  legacy --> fwd["Original sync old to new<br/>left running"]
  fwd --> newg
  importer["onboarding-importer<br/>user importer_rw"] --> legacy
  signup["Signup and contact sync"] --> importer
  analytics["Two analytics jobs<br/>read only"] --> legacy
  newg --> enforce["Enforcement points<br/>block_pairs checks"]
```

**How a follow should happen, and how the importer does it:**

1. A user taps **Follow**. The app calls `graph-svc`. It checks `block_pairs` (a follow across a block is refused), writes the edge to the new graph store, and sends an event.
2. A new user finishes signup, or an existing user taps **Sync contacts**. `adda-core` adds an `onboarding-importer` job to a queue.
3. The importer works out suggested accounts and matching contacts, and inserts many follow edges at once.
   - It was written in Month 10 for the comedian's "one-tap follow".
   - It never learned to call `graph-svc`.
   - In Chapter 3 it wrote to the `follows` table.
   - In Chapter 4, when the graph was split into shards, someone pointed it at the shards with its own login. That was the fastest way to keep signups working.
4. During the migration, the first copying sync (old to new) was left running next to the reverse sync (new to old). The aim was "so the two stores can't drift during the rollback window". Only the reverse sync was on the dashboard.
5. So every importer write landed in the old servers, and the forward sync quietly copied it into the new store.

The importer's write code, not changed since Chapter 4:

```python
# onboarding_importer/writer.py (Month 10, re-pointed in Month 27)
def bulk_follow(follower_id: int, followee_ids: list[int]) -> None:
    shard = legacy_shard_for(follower_id)               # direct DB access, importer_rw
    with shard.connect(user="importer_rw") as conn:
        conn.executemany(
            "INSERT INTO follows (follower_id, followee_id, created_at) "
            "VALUES (%s, %s, now()) ON CONFLICT DO NOTHING",
            [(follower_id, f) for f in followee_ids],
        )
    # no graph-svc call: no block check, no event, no counts
```

```text
  who can write to the graph? (what the docs said)

     graph-svc  ---->  new graph store

  who could write to the graph? (what was true)

     graph-svc  ---->  new graph store  <---+
                                           |  sync old->new
     importer_rw --->  legacy shards  -----+
```

## 3 · The mistake and the war room

The test starts. You'll see the prediction, the timeline and what turns up.

### The mistake

The system let a migration finish without a list of everyone who could write to the old store.

- The `graph-svc` plan, written in Chapter 3, listed four writers of `follows`: follow, unfollow, block clean-up and account deletion.
- The importer, with its own `importer_rw` login, was never on the list.
- The migration moved the readers, then those four writers, and said it was done.
- It kept a sync running for going back, which was wise. But the sync accepted any write from any source. So the side door's edges entered the new store looking as if `graph-svc` had made them.

Nobody was careless:

- The growth engineer who wrote the importer in Month 10 (and has since moved teams) built exactly what was asked: one-tap follows for new signups.
- The engineer who pointed it at the shards in Month 27 kept signups working in a busy week.
- The migration team followed a published four-step plan.

The gap was in the design:

- no store had a single owner;
- database logins could be given to any job;
- nothing raised an alarm on a write to a store that should be read-only.

### Live incident timeline

| Time | Event |
|---|---|
| 09:00:00 | Keerthi states the hypothesis: "Firewalling the legacy graph shards changes nothing user-visible." (Blocking the old servers changes nothing users can see.) Normal state: follow success 99.99%, signup completion 92%. Stop if signup completion is below 85% for 5 minutes. |
| 09:04:00 | Firewall rules are applied to all 32 clusters. |
| 09:06:30 | Alert: `onboarding-importer error rate 100%`. Nobody on the call owns it. |
| 09:09:00 | Signup completion is 88% and falling. New users who synced contacts see empty feeds. Kalyani's mother, testing a new account on her new phone: "Ma says Sangam has nothing to show her." (Ma means Mum.) |
| 09:12:00 | Kishore traces `onboarding-importer`: code from Month 10, pointed elsewhere in Month 27. It inserts into `follows` directly with `importer_rw`, skipping `graph-svc`. |
| 09:15:00 | Signup completion is 86.4%, close to the stop line. Keerthi keeps the firewall on (only contact-import suggestions are affected) and turns on a manual "suggested accounts" screen. |
| 09:21:00 | Gauravi asks the question that changes the day: "If it bypasses `graph-svc`, does it check blocks?" |
| 09:34:00 | A query on the new store finds about 41,000 follow edges made by the importer, where the followed person had blocked the follower. |
| 09:40:00 | Relief: Chapter 4's enforcement points stopped every action across those edges. No blocked user reached the person who blocked them. The data was wrong; the people were safe. |
| 09:48:00 | The CEO interrupts: "So we're safe because of the thing we built after the worst night of my life?" |
| 10:05:00 | Dark jokes on the whiteboard. |
| 10:20:00 | Fix: the importer becomes a client of `graph-svc`; the 41,000 edges are removed through `safety-events`; `importer_rw` loses its access. |
| 10:40:00 | Game day closed. The hypothesis was wrong. The finding is logged as P1 (top priority). Signup completion is back to 92%. |

### The war room

```plaintext
#gameday-legacy-graph-off   (experiment card pinned)

keerthi.shetty    09:00  hypothesis: firewalling the 32 legacy graph clusters changes nothing
                         users can see. normal state: follow success 99.99%, signup completion
                         92%. stop if: signup < 85% for 5 min, or any safety SLO broken.
                         undo: remove the firewall rule (60 s). starting at 09:04.
keerthi.shetty    09:04  firewall applied. 32 of 32.

  ┌────────────────────────────────────────────────────────────────┐
  │ PAGERDUTY  [TRIGGERED]  P2  onboarding-importer error rate 100% │
  │ service: onboarding-importer   owner: (none)   since 09:06:30   │
  │ error: connection refused  host: graph-legacy-*:5432            │
  └────────────────────────────────────────────────────────────────┘

ramesh.bose       09:07  who owns onboarding-importer?
lalita.krishnan   09:07  the service list says growth, a team since renamed. nobody on call.
kishore.das       09:08  it's my ticket from last week. importer_rw writing 3.1/s to legacy.
                         I didn't know it was still alive. tracing it now.
keerthi.shetty    09:09  signup completion 88%. falling. watching the stop line.
kalyani.verma     09:09  Ma says Sangam has nothing to show her. She made a fresh account on
                         her new phone "to see what new people see" and synced contacts.
keerthi.shetty    09:10  ma is still our fastest alert system.
kishore.das       09:12  found it. month 10 code, pointed at the graph shards in month 27.
                         INSERT INTO follows ... with its own login. never calls graph-svc.
lalita.krishnan   09:13  then how are its edges in the new store? reads are 100% new store.
ramesh.bose       09:14  the old->new backfill sync. we left it running for the rollback
                         window. it copies anything that lands in legacy. (humming stops)
keerthi.shetty    09:15  signup 86.4%. only contact-import suggestions are affected. keeping
                         the firewall on. turning on the manual suggested-accounts screen.
gauravi.saxena    09:21  If it bypasses graph-svc, does it check blocks?
kishore.das       09:22  ...no. graph-svc does the block check. the importer doesn't call it.
gauravi.saxena    09:22  Then count the edges where the followed person had blocked the
                         follower. And tell me if any of those people were reached.
lalita.krishnan   09:34  41,013 edges in the new store, made by the importer, crossing a
                         block. contact sync makes A follow B even when B blocked A.
gauravi.saxena    09:35  Were any of them reached?
lalita.krishnan   09:40  enforcement logs for those pairs, last 30 days: replies 0, mentions 0,
                         follow notifications 0, seen in feed 0. block_pairs refused every
                         one. the edges exist. nothing crossed them.
gauravi.saxena    09:41  Then the data is wrong and the people are safe. Good. Now fix the data.
kalyani.verma     09:48  So we're safe because of the thing we built after the worst night
                         of my life?
lalita.krishnan   09:48  Yes. Several layers of safety are just old wounds, written down.
keerthi.shetty    10:05  whiteboard updated: "days since last fan-out incident: 0. days since
                         we found it ourselves: 1."
```

Gauravi did not smile at the whiteboard. Then she did, a little. "That second number," she said, "is the only one I care about."

## 4 · Live debugging

The team follows the connections and data, one question at a time. They ask if anyone was harmed.

Keerthi ran the investigation from the veranda while the rain came and went. "Same rules as a real incident," she said. "Graphs before guesses. The only difference is that we started it."

### Step 1 · Who writes to the legacy shards?

Lalita collected seven days of connection logs from all 32 clusters. She grouped them by application and database user.

```sql
SELECT application_name, usename,
       sum(xact_commit_writes)            AS write_txns,
       round(sum(rows_written) / 604800.0, 2) AS rows_per_s
FROM   legacy_conn_audit                   -- shipped from every cluster's logs
WHERE  ts > now() - interval '7 days'
GROUP  BY 1, 2 ORDER BY rows_per_s DESC;

 application_name     | usename         | write_txns | rows_per_s
----------------------+-----------------+------------+-----------
 onboarding-importer  | importer_rw     |    612,480 |      3.10
 cdc-reverse-sync     | cdc_sync        |  1,903,114 |    188.40
 analytics-graph-wk   | analytics_ro    |          0 |      0.00
 growth-attribution   | analytics_ro    |          0 |      0.00
```

- The reverse sync was expected. It copies `graph-svc`'s writes from the new store into the old one, so the team can go back.
- The importer was not expected. `importer_rw` was created in Month 10 and given access to the shards in Month 27. Its password had never been changed.

### Step 2 · How did its edges reach the new store?

Ramesh opened the sync tool's own metrics. This included the copy stream that nobody had put on a dashboard.

```plaintext
graph sync · last 30 days
  stream                 direction    rows applied   origin of rows
  cdc-reverse-sync       new -> old    488,300,511   graph-svc 100%
  cdc-backfill (legacy)  old -> new      8,035,200   importer_rw 100%   <- not on any dashboard
  loop guard             skips rows whose origin is the other stream's sink
```

- The old-to-new stream applied 8.04 million edges in 30 days. Every one came from the importer.
- None came through the `graph-svc` API.
- The backfill stream had done its job during the migration, and then kept doing it.
- The loop guard (a rule that stops endless copying) stopped the two streams copying each other's rows. But it treated any other writer to the old store as normal.

### Step 3 · Which of those edges cross a block?

This is Gauravi's question, written as a query. Every importer edge in the new store was compared with `block_pairs`.

```sql
SELECT count(*) AS crossing_blocks
FROM   follows_imported f                       -- the 8,035,200 edges, by origin tag
JOIN   block_pairs b
  ON   b.lo_user = least(f.follower_id, f.followee_id)
 AND   b.hi_user = greatest(f.follower_id, f.followee_id)
WHERE  (b.lo_blocks_hi OR b.hi_blocks_lo);

 crossing_blocks
-----------------
          41,013
```

About 41,000 edges, 0.51% of the 8.04 million, connected two people where one had blocked the other. Almost all came from **Sync contacts**. Someone's phone contacts still had the number of a person who had blocked them. The importer then followed that person for them.

> **Wait, why this?** *"Why run chaos on a path we're about to delete anyway? Turning it off is the plan. Why rehearse it?"* — Kishore
>
> **Reasoning and trade-offs:** Deleting the path *is* the experiment. The only choice is how you run it:
>
> - on purpose, on a quiet morning, with a hypothesis, stop rules, a 60-second undo and the whole team watching; or
> - by accident on shutdown day, when the clusters are gone, and going back means restoring 32 databases from backups.
>
> Today's run cost about 90 minutes of poor contact-import suggestions for new users. On shutdown day, the same things would have broken, with no way back.
>
> A game day has a real cost: people's time, a small and controlled effect on users, and the care needed to write the test plan. Skip it only if you have a full, checked list of every reader and writer of the thing you are deleting. Nobody has that. Kishore's own ticket had been saying so for ten days.

### Step 4 · Was anyone reached?

Gauravi would not move on until this was answered. Lalita compared the 41,013 pairs with every enforcement log that Chapter 4 had created.

```plaintext
enforcement logs · the 41,013 block-crossing pairs · last 30 days
  path                         attempts   allowed   refused by
  reply create                    2,114         0   block_pairs point check
  mention notification              607         0   block_pairs point check
  "X followed you" notification  41,013         0   block_pairs point check
  push send                         388         0   last-mile point check
  feed filter (blocker's posts)  96,420         0   versioned block set
  search and Charcha previews     1,950         0   versioned block set
```

Zero.

- Every attempt to cross a block through those edges was refused at the enforcement point.
- This includes the follow notification that would have told a blocker "this person followed you".
- The edges existed, and nothing crossed them.

The version token and the direct checks, built on the worst night of Kalyani's working life, had been quietly doing their job for 30 days.

### Step 5 · Who else can write?

If one job had slipped through, others might have too. Keerthi asked for a list of all writers, right then.

```bash
$ sg-secrets list --grants --privilege 'INSERT|UPDATE|DELETE' --format table \
    | sg-owners join --expect-owner-service
STORE                GRANTEE          OWNER SERVICE   MATCH
graph (new)          graph-svc        graph-svc       ok
graph (new)          cdc_sync         graph-svc       ok (migration tool)
graph (legacy)       importer_rw      (none)          UNKNOWN WRITER
graph (legacy)       cdc_sync         graph-svc       ok (rollback window)
posts (32 shards)    adda-core        adda-core       ok
timelines (redis)    feed-svc         feed-svc        ok
timelines (redis)    fanout-workers   feed-svc        ok (same owner)
counters (redis)     counter-svc      counter-svc     ok
---
1 unknown writer · 2 read-only analytics grants on graph (legacy) · 0 others
```

- There was one unknown writer: the importer.
- Two analytics jobs had read-only access. They would break at shutdown, but they could not damage data.
- There was nothing else.

### Red herring: "the firewall broke signups"

A red herring is a clue that leads the wrong way. At 09:09, signup completion was falling. Someone on the Kolkata call said what the graph seemed to show: "The firewall broke signups. Roll it back." Before deciding, Keerthi split the signup steps (the funnel) apart.

```plaintext
signup funnel · 09:04 to 09:20 vs same window yesterday
  step                         today     yesterday
  account created              99.98%    99.98%
  profile and photo            97.1%     97.0%
  contact sync (18% of users)  0% ok     99.6% ok     <- importer: connection refused
  first feed with >= 1 post    88.0%     92.0%
```

- Accounts were being created exactly as before.
- Only the contact-import step failed.
- Users who took that step landed on an empty first feed. The completion number (reaching a feed with at least one post) counted this as a drop.

The firewall did not break signups. It showed that one optional step depended on a database that was supposed to be dead. It was not a reason to stop the test. The manual suggestions screen covered the gap.

### The root cause

The migration moved the readers and the main writer, but never listed all the writers. And it kept a sync that accepted any write to the old store and copied it into the new one.

| Finding | Number | Effect |
|---|---|---|
| Edges written by `importer_rw` into old servers, last 30 days | 8,035,200 | All copied into the new store by the old-to-new stream |
| Edges that came through `graph-svc`'s API | 0 | No block check, no event, no counts for any of them |
| Edges crossing a block | 41,013 (0.51%) | Wrong data; follower counts slightly too high |
| Actions across those edges that reached a blocker | 0 | Chapter 4's enforcement points refused all of them |
| Unknown writers found by the list | 1 | The importer |

## 5 · The two-phase fix

Phase A limits the problem. Phase B gives every store one owner and draws the whole design.

> [!IMPORTANT]
> A migration ends when the last writer is locked out, not when the last reader has moved.

### Phase A · Stop the bleeding

"Stop the bleeding" means: stop the harm now, and fix it properly later.

| Time | Action | Side effect, or work left for later |
|---|---|---|
| 09:15 | Keep the firewall on; turn on the manual "suggested accounts" screen | New users choose follows by hand. Follows per user on the first day fall from 31 to 19. |
| 10:05 | Feature flag (on/off switch) `importer.mode=graph_svc`: the importer calls `graph-svc.Follow(a, b)` for each edge, through the `graph-bulk` lane | Each edge now passes a block check and sends an event. Importer jobs run about 3× slower. |
| 10:12 | Remove and delete `importer_rw` on all 32 clusters | Anything else using it would fail loudly. Nothing did. |
| 10:20 | Remove the 41,013 block-crossing edges through `safety-events` | 41,013 people lose a follow they never chose. Counts are calculated again. |
| 10:30 | Switch off the old-to-new stream. The reverse stream keeps running, with a filter on where each write came from. | Going back now copies in one direction only, which is how it should have been. |

The access removal and the clean-up, as run:

```sql
-- On each of the 32 legacy clusters (run by the fleet tool, logged)
REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA graph FROM importer_rw;
ALTER ROLE importer_rw NOLOGIN;
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'importer_rw';
```

```go
// safety-svc: remove block-crossing edges as safety events, not silent deletes.
for _, e := range crossingEdges { // 41,013 rows from Step 3
    outbox.Publish("safety-events", e.BlockerID, SafetyEvent{
        Type:   "edge_removed",
        Edge:   e.ID,
        Reason: "block_violation_import",
        Actor:  "gameday-legacy-graph",
    })
}
// graph-svc consumes: deletes the edge, fixes counts, drops it from suggestions,
// and tells feed-svc and notify-svc to forget anything derived from it.
```

> **Wait, why this?** *"Why remove the 41,000 edges through `safety-events` and not with one SQL delete? A delete takes a second."* — Gauravi
>
> **Reasoning and trade-offs:** The edge is not the only copy of the fact. Other data was built from it:
>
> - follower counts;
> - "people you may know";
> - cached follower lists;
> - timelines that included the followed person's posts;
> - notification summaries.
>
> A silent `DELETE` fixes the source but leaves ghosts (old leftovers) in every one of these. A count never goes down. A suggestion keeps showing a person who blocked you. Sending each removal as a safety event lets every service that built something from the edge remove it too. It runs on the priority lane, with a history that Gauravi's team can show to a regulator.
>
> The cost is time (minutes, not one second), and every consumer must handle `edge_removed` correctly. A direct delete is better only for a store with no data built from it and no consumers. At Sangam's size, that almost never happens.

### Phase B · The permanent fix

**Design goals:**

1. Every store has exactly one owner service. Only that service has a login that can write.
2. A migration is not finished until the old store is fenced: write access removed, and an alarm on any attempt to write.
3. Sync streams copy only writes that came from the owner service.
4. Retired paths are tested on purpose, every quarter.

**1. One owner per store, enforced in CI** (the automatic build checks). Every data store names its owner in the service catalogue (the list of services). On every change, a CI check compares this with the access rights in the secrets store. It fails the build if a non-owner can write.

```yaml
# catalogue/stores/graph.yaml
store: graph
owner_service: graph-svc
writers_allowed: [graph-svc, cdc_sync]      # cdc_sync only during a declared migration
migration:
  state: fenced                             # dual_write | backfill | shadow | cutover | fenced | retired
  fence_alarm: page on any INSERT/UPDATE/DELETE from a non-owner
readers_allowed: [analytics_ro]
```

**2. Fence before you shut down.** The migration guide got a new step between "writes stopped" and "shut down":

- remove every write login;
- keep the store readable;
- alarm on any write attempt for at least one full business cycle.

A write attempt on a fenced store pages (calls) someone. It is not just a line on a dashboard.

```mermaid
stateDiagram-v2
  [*] --> DualWrite
  DualWrite --> Backfill: old data copied to new
  Backfill --> ShadowRead: comparator at 1, 10, 100 percent
  ShadowRead --> ReadCutover: region by region
  ReadCutover --> WritesStopped: owner stops old writes
  WritesStopped --> Fenced: revoke all write grants, alarm on any write
  Fenced --> GameDay: firewall on purpose with abort criteria
  GameDay --> Fenced: finding, fix, retry
  GameDay --> Decommissioned: hypothesis held
  Decommissioned --> [*]
```

**3. Sync that checks where a write came from.** Every write from `graph-svc` carries an origin tag in the change stream. The reverse stream copies only rows with that tag.

After cutover, the forward stream is deleted, not just paused. A sync that accepts any write is a side door, even if it was meant well.

**4. The importer, rebuilt as a client.** `onboarding-importer` now calls `graph-svc` through the `graph-bulk` lane from Chapter 4. Each job is limited to 2,000 edges a second. Every edge gets a block check, an event and correct counts.

**5. Game days every quarter on forgotten things.** Every quarter, Keerthi's team chooses one retired or rarely used path. Examples are an old endpoint, an old cluster or a scheduled job with no owner. They switch it off on purpose, with a test plan and stop rules.

**The game day, run again two weeks later:** all 32 clusters were firewalled again, for four hours.

- Writes per second to the old servers: 0.
- Signup completion: 92.1%.
- Follow success: 99.99%.
- Zero alerts.

The old servers were shut down on the planned date, saving about $380,000 a month (illustrative).

### The architecture after the fix

On Day 2, the team stopped talking about incidents. They drew the whole system on the guest house's long dining table, on brown paper, with Lalita's napkins held down by teacups. This is the master plan for Sangam at 240 million users, in three layers.

**Layer 1: the edge and the front door.**

```mermaid
flowchart LR
  users["240M users<br/>mobile and web"] --> steer["Global traffic steering<br/>home region by health"]
  steer --> cdn["CDN with origin shield<br/>images 1 year, Sitara posts 5 s"]
  cdn --> waf["WAF and edge rate limits<br/>per-user write token buckets"]
  waf --> gw["Regional API gateway<br/>priority shedding P0 to P3"]
  gw --> bff["BFF<br/>GET /v3/bootstrap"]
  gw --> ws["ws-gateway fleet<br/>about 70,000 sockets per node"]
  flags["Edge config<br/>degradation levels"] --> gw
  flags --> bff
  tokens["Session tokens<br/>LSN and blk_ver"] --> gw
```

**Layer 2: the services and the stores they own.**

```mermaid
flowchart LR
  bff["BFF"] --> feed["feed-svc<br/>hybrid merge, filters"]
  bff --> core["adda-core<br/>posts, users"]
  bff --> gsvc["graph-svc<br/>follows, block_pairs"]
  bff --> counter["counter-svc<br/>sharded G-counters"]
  feed --> rebuild["rebuild-svc<br/>lite, full, pre-warm"]
  feed --> redis["Redis Clusters<br/>tl, celeb, counters, L1"]
  fanout["fanout-workers<br/>push mode, bounded"] --> redis
  core --> pg["Postgres post shards<br/>LSN-aware routing"]
  gsvc --> gstore["Graph store<br/>bucketed Sitara followers"]
  safety["safety-svc<br/>takedowns, T and S tools"] --> gsvc
  media["media-svc and search"] --> obj["Object storage<br/>media renditions"]
  counter --> redis
```

**Layer 3: events, regions and the watchers.**

```mermaid
flowchart LR
  outbox["Transactional outboxes"] --> kafka["Kafka per region<br/>post, engagement, safety,<br/>graph, graph-bulk"]
  kafka --> fan["fanout-workers"]
  kafka --> notify["notify-svc<br/>paced, watermark-gated"]
  kafka --> trend["trend-svc on Flink<br/>CMS plus Top-K"]
  kafka --> lake["Data lake<br/>analytics"]
  kafka --> dlq["DLQs with replay"]
  notify --> push["Push senders<br/>APNs HTTP/2, FCM"]
  mum["Mumbai 55 percent"] <--> hyd["Hyderabad 35 percent"]
  mum <--> sgp["Singapore 10 percent"]
  hyd <--> sgp
  wm["Replication watermarks"] --> notify
  obs["SLOs, burn-rate alerts,<br/>writer inventory"] --> kafka
```

**The components, layer by layer:**

**Edge (closest to users).**

- A CDN with an origin shield (one middle cache in front of our servers).
- Images have addresses made from their content and are cached for a year.
- Sitara (celebrity) post objects use `max-age=5, stale-while-revalidate=30, stale-if-error=300` with request coalescing (many equal requests become one).
- A WAF (web firewall) and write limits for each user (token buckets).
- Each user is sent to their home region, based on region health.
- Degradation flags (reduced-mode switches) are sent through edge config.

**Gateway.**

- Regional gateways refuse requests by priority under overload: P0 posting, blocks, safety, login; P1 reads; P2 likes and counts; P3 Charcha, suggestions, usage tracking messages.
- The BFF (a server layer built for the app) bootstrap call makes a cold start 2 calls.
- Sessions carry consistency tokens: an LSN (database log position) for your own writes, `blk_ver` for blocks.
- The `ws-gateway` servers hold about 70,000 open connections each, with a 30-second ping.

**Services.**

- `adda-core` (posts, users).
- `feed-svc` (mixes two kinds of timeline, simple ranking, block filter).
- `fanout-workers` (for push-mode authors, active followers only, with a limit).
- `graph-svc` (follows, `block_pairs`, versions; the only writer to the graph store).
- `safety-svc`.
- `notify-svc` (in-app, WebSocket, push; paced and gated).
- `counter-svc`, `trend-svc`, `rebuild-svc`, `media-svc` and search.

**Data.**

- Postgres post shards, split by author, with reads sent to replicas that are new enough (LSN-aware).
- The graph store (objects and links, split by user; Sitara followers in 64 buckets).
- Redis Clusters for `tl:` timelines (500 entries, score = time in milliseconds, member = post ID), `celeb:` lists, `sitara_following:`, counters, sessions and block versions. L1 caches (inside each server) are cleared using client-side tracking (Redis says when a key changes).
- Object storage and a data lake (a large store for analytics).

**Async (work done later, in the background).**

- Transactional outboxes (messages saved together with the data) feed Kafka: `post-events`, `engagement-events`, `safety-events`, `graph-events` and `graph-bulk`, with lag alerts for each partition.
- Flink for trending.
- Push senders on long-lived HTTP/2 connections to APNs, and several FCM senders, with backoff and removal of old tokens.
- CDC (copying changes) in one direction only, with origin checks.
- DLQs (queues for failed messages) with replay.

**Observability (watching the system).**

- SLOs and burn-rate alerts (how fast you use up the allowed errors) for each user journey: post, see your own post, feed, block enforcement, push to screen.
- Finding hot keys by LFU sampling (counting the most used keys).
- Consumer lag for each partition.
- The graph of push sends against app opens.
- Tracing that decides what to keep after a request ends, so slow celebrity cases are kept.
- The dashboard listing all writers.

**Multi-region.**

- Mumbai, Hyderabad and Singapore are all live at once (active-active). Each user has a home region.
- Fan-out and timelines stay inside a region.
- Posts are copied between regions, with a watermark (time mark of what has arrived) for each region. Notifications wait for it.
- G-counters for likes (each region adds its own slot).
- A written plan for emptying a region.
- Small, separate units (cells) so that a failure affects fewer users.

### The retrospective, chapter by chapter

Before lunch on Day 2, Kalyani asked Kishore to read from the Why Book. He read one question for each chapter, and the room answered each one in a sentence.

```mermaid
timeline
  title Sangam, Month 5 to Month 42
  Month 5 : The feed that read everything : 40 RPS, a seq scan and a plain CREATE INDEX
  Month 9 : My post disappeared : 3,600 RPS, replica lag and 7,450 duplicates
  Month 16 : Five million doorbells : 46,000 RPS, unbounded fan-out starves the pool
  Month 27 : The block that didn't : 310,000 RPS, safety events behind a bulk purge
  Month 40 : Ninety million : 4.2M RPS, a push rate with no link to read capacity
  Month 42 : The confluence : a forgotten writer and the master blueprint
```

| Ch | What broke | Root cause | Lesson |
|---|---|---|---|
| C1 | The feed at 40 RPS; the site frozen for 44 s by building an index | Reading the whole table, OFFSET paging, pushes sent during the request; a plain `CREATE INDEX` | Add an index for how you read; build indexes concurrently with a lock timeout; move side work out of the request |
| C2 | "My post disappeared"; about 7,450 duplicate posts | Users could not see their own writes; a replica made too small | LSN tokens; idempotency keys (repeat-safe request IDs); replicas as big as primaries |
| C3 | A fan-out to 5M followers took down feeds | Fan-out with no limit, one shared pool, OFFSET batches, a hot key | Hybrid fan-out based on active followers; bulkheads (separate pools); copies of hot keys and L1 caches |
| C4 | Blocks took up to 10 minutes each to work; 41,000 deliveries after blocks | Safety treated as "can arrive later"; bulk events sharing a partition | Strong at enforcement points; version tokens; separate lanes |
| C5 | 17% errors on the night of a post to 90M followers | Push speed not linked to read capacity; a 9-call cold start; one like key; push before copying | Pacing linked to capacity; BFF bootstrap; split G-counters; notifications wait for copying |
| C6 | A side-door writer was still there after the migration | No list of writers; a sync with no origin checks | Fence old stores; list writers; game days on retired paths |

Kishore's questions, and the room's one-line answers:

- *C1: "Why not just upgrade the database to 16 cores?"* Because the query was wrong, and a bigger machine only buys time for a wrong query.
- *C2: "Why not make replication synchronous?"* Because then the slowest copy would decide the speed of every post.
- *C3: "Why didn't autoscaling help?"* Because it added workers, and the database was the limit.
- *C4: "Why not just add more consumers?"* Because one partition has one consumer, and the shared lane was the problem.
- *C5: "Why are pushes capped at 10,000 a second?"* Because nobody had asked what the door could take. Now the door sets the speed.
- *C6: "Who is importer_rw?"* A job that did exactly what it was asked to do, in a system that let it.

### The twelve design principles

Lalita wrote these on twelve napkins and laid them along the table. Each one cost Sangam an evening.

1. **Read the query plan before you buy a bigger machine.** Index for how you read; build indexes concurrently with a lock timeout. (C1)
2. **Use cursors (a saved position), not OFFSET (skip N rows).** For all paging, including internal batch jobs. (C1, C3)
3. **Move slow side work out of the request.** Pushes, emails, fan-out. (C1)
4. **Users must see their own writes.** Prove data is new with LSN tokens and watermarks, not guesses about time. (C2, C5)
5. **Make "create" requests safe to repeat (idempotent).** Networks repeat; users repeat. (C2)
6. **Put fan-out cost where it is small.** Mix push and pull, decided by how many followers are active. (C3)
7. **Limit everything that runs at once, and keep each kind of work separate.** Pools, workers, retries with random delays and budgets. (C3, C5)
8. **Social networks always have hot keys.** Find them, copy them, add up first, split counters, join equal requests. (C3, C4, C5)
9. **Choose consistency for each decision.** Safety is strong at every enforcement point; counts can catch up later. (C4)
10. **A partition key decides fairness.** Bulk work gets its own lane. (C4)
11. **Link demand to capacity.** Send pushes only as fast as reads can handle; reduce features before you fail requests, by priority. (C5)
12. **A migration ends when the last writer is fenced.** List all writers; run game days on retired paths. (C6)

## 6 · Wait, why this? Rapid-fire questions

These questions cover safety nets, owners and how often to test.

### Q1. Why not keep the reverse sync forever, as a safety net?

*Asked by Ramesh.*

**Reasoning and trade-offs:**

- A sync that accepts any write is a side door that is always open.
- Today's finding came from exactly that. A stream left running "so nothing drifts" carried 8 million edges past every check that `graph-svc` makes.
- A way back is only useful while going back is really possible. The old store has the same structure, the team still knows how to run it, and the data still matches.
- After 30 days none of that is true. The sync is then only cost and risk.

So a way back must have an end date, and while it exists it must check where writes came from. **Keep it longer** only while you are still able and willing to go back, and give a date.

### Q2. Why is "every store has one writer service" worth an extra network hop?

*Asked by Lalita.*

**Reasoning and trade-offs:**

- One owner means one place for every rule that must always be true: the block check, the event, the count, the audit record.
- Today the importer skipped all four, because it could write to the table directly.
- The cost is real: a few milliseconds per call, a service that must be up for every write, and a team that is on call for it.
- Bulk jobs get slower, because they use an API and a limited lane instead of `INSERT`.

**Shared database access is fine** only for read-only analytics, where nothing you do can break a rule.

### Q3. Why spend an offsite on a blueprint instead of the roadmap?

*Asked by Kalyani.*

**Reasoning and trade-offs:**

- The blueprint gives the limits that the roadmap (the list of future work) must follow.
- Every feature on next year's list (stories, group chats, creator subscriptions) is a fan-out problem in different clothes. Who gets written? Who gets notified? Which caches get old? Which writer owns the data?
- If you know the shape of the system, you can answer these quickly and in the same way each time.
- The cost is two days of senior people's time, and a document that someone must keep up to date.

**Skip it** while one person can still hold the whole system in their head, as with Sangam in Chapter 1.

### Q4. Why quarterly game days, not after every big change?

*Asked by Keerthi, answering her own question for the room.*

**Reasoning and trade-offs:** Do both.

- Every big change gets its own focused test of the thing you changed, with its own hypothesis.
- The quarterly game day is for things nobody changed: the forgotten scheduled job, the old logins, the path that "nothing uses".
- Those never appear in a change review. Only a planned, deliberately boring test finds them.
- The cost is one morning per quarter and some controlled effect on users.

**Monthly is better** when the edges of the system change every week, with many new integrations and many teams.

## 7 · The cliffhanger

The season ends on a train home to Kolkata.

**Day 2, 19:10. The train back to Kolkata.**

The offsite ended with photos of the twelve napkins, and the brown paper rolled up under Lalita's arm. Kishore is asleep against the window. Keerthi has her flask and the on-call phone. Kalyani is scrolling Charcha, because she always is. Then she stops.

```plaintext
Charcha · rising (15 min window)
  #TvaraExchange   count 412,000   velocity x38
  #ZeroSlippage    count  96,000   velocity x21
  #ResultsWeek     count  61,000   velocity x1.4
```

She opens the news. **Tvara Exchange**, a new place to trade shares and crypto, opens next month. Its founders want live prices inside Charcha, and an email about working together is already in her inbox. She sends it to Lalita. Lalita reads their technical document on the train's weak signal:

- a few thousand traders on day one, but plans for millions;
- market prices sent to every screen;
- one line in bold: *"A fill must never come from a stale book."* (A trade must never use old order data.)

"Every user is a reader of prices," Lalita says. "And every price change is a fan-out." She reaches for a napkin.

Keerthi screws the cap back on her flask. "A social network forgives a late like. An exchange won't forgive a late fill."

Kishore wakes up as the train crosses a river. He takes out the Why Book and reads the last line aloud. He wrote it at the guest house that morning: *"Why does every feature turn into a fan-out problem? Because every user is a crowd."* He closes it.

**→ Next: [Season 4 · Chapter 1](#sc-s4-c1)**

## The maths, step by step

This section works out the extra links, costs and the season's growth.

**1. The importer's edges.**

- 3.1 writes/s × 86,400 s/day = 267,840 edges a day.
- Over 30 days: 267,840 × 30 = **8,035,200**, about 8.04M.

**2. Edges crossing a block.**

- 0.51% × 8,035,200 ≈ 40,980, about **41,000**.
- The query found 41,013.

**3. The cost of the old servers (illustrative).**

- 32 clusters × about $11,900 a month (illustrative) = $380,800, about **$380,000 a month** (illustrative).
- That is about $4.6M a year (illustrative).

**4. Signups affected by the game day.**

- 210,000 signups a day ÷ 1,440 minutes ≈ 146 a minute.
- From 09:04 to 10:20 is 76 minutes: 146 × 76 ≈ 11,100 signups.
- 18% used contact import: about **2,000** new users briefly got an empty first feed.

**5. The drop in completion.**

- Completion fell from 92% to 88%, which is 4 points.
- All of it came from the 18% using contact import.
- So about 4 ÷ 18 ≈ **22%** of those users gave up at the empty feed.
- That is why the stop line (85%) was close but not crossed.

**6. This morning's traffic.**

- Reads: 640,000 + 170,000 + 60,000 + 50,000 + 40,000 = 960,000.
- Writes: 100,000 + 15,000 + 11,000 + 14,000 = 140,000.
- Total **1.1M RPS**.
- Read:write is 960,000 ÷ 140,000 ≈ **6.9:1**.

**7. Spare capacity in the design.** Chapter 5's peak 4.2M RPS × 1.3 ≈ 5.46M, rounded to **5.5M RPS**.

**8. The whole season's growth.**

| | C1 | C2 | C3 | C4 | C5 |
|---|---|---|---|---|---|
| Registered users | 4,200 | 210,000 | 7.2M | 38M | 240M |
| DAU | 1,600 | 95,000 | 1.2M | 12M | 105M |
| Peak API RPS | 40 | 3,600 | 46,000 | 310,000 | 4.2M |
| Monthly cost (illustrative) | $340 | $24,000 after CDN | $180,000 | $1.9M | $14M |
| Cost per DAU per month (illustrative) | $0.21 | $0.25 | $0.15 | $0.16 | $0.13 |

Growth:

- Users: 240,000,000 ÷ 4,200 ≈ **57,000×**.
- Peak RPS: 4,200,000 ÷ 40 = **105,000×**.
- Cost: $14M ÷ $340 ≈ **41,000×** (illustrative).

Cost per DAU (all illustrative):

- $340 ÷ 1,600 ≈ $0.21
- $24,000 ÷ 95,000 ≈ $0.25
- $180,000 ÷ 1.2M = $0.15
- $1.9M ÷ 12M ≈ $0.16
- $14M ÷ 105M ≈ $0.13

Each user became cheaper only when the design stopped working against the scale.

**9. Fan-out, again.**

- At Chapter 5's 40,000 posts/s, 0.5% are by Sitaras (200 posts/s).
- The rest use push mode: 39,800 × 140 = **5.57M ZADD/s** (timeline writes).
- If Sitara posts were pushed too, with 20M active followers each: 200 × 20,000,000 = **4 billion ZADD/s** extra.

No cluster can do that. Hybrid fan-out is not just a speed-up. It is the only design that works.

## In plain English

The same lesson is told with two rivers that flow side by side.

From the guest house veranda, the Sangam looks like one river. Look closer, and the muddy Ganga and the greener Yamuna flow side by side for a long way, each with its own current.

A system plan is like that. Services that look "joined" on a diagram still have their own writers, events and caches. You have to know which current is which.

Where this example stops working: rivers do not have a hidden side channel that nobody drew on the map. Systems always do. The only way to find it is to block the channels you know about and see what still flows.

## Edge cases and exceptions

These are the gaps to watch during any move.

- **Lists get old.** A list of writers is true only on the day you make it. New jobs, new logins and emergency fixes appear every week. That is why the check runs in CI, not in a spreadsheet.
- **Not every writer has its own login.** An admin console, a support tool or a data-repair script run by hand can write through the owner service's API. It gets the owner's checks, but not the owner's intention. Those need history records (audit trails), not only access rules.
- **Game days affect real users.** About 2,000 new users had a worse first morning. A game day without stop rules, an undo and a named owner for the user effect is just an outage that you planned.
- **One owner per store can become one weak point.** If `graph-svc` is down, nobody can follow anyone. The owner needs its own SLOs, bulkheads (separate pools) and a bulk lane. Without them, you swap a data risk for an availability risk.
- **Cleaning up through events is slower.** Removing 41,013 edges through `safety-events` took minutes. For 41 million it would take hours. Large clean-ups need a speed plan, not only the right lane.
- **The blueprint has no plan for what comes next.** Stories, group chats and paid features will each add a new fan-out. The principles still apply; the diagrams will need to be drawn again.

## How to use this in an interview

Use this section to turn the season into a 45-minute interview answer.

This chapter is the whole season made short. It is the "design a social feed" or "design Twitter or Instagram" question, plus the follow-up questions that separate a good answer from a senior one.

**Things to say:**

1. "Fan-out is the main cost. For most authors I'll push to active followers. For the few with huge active followings I'll pull, and merge at read time."
2. "I'll choose consistency for each decision: blocks strong at every enforcement point, your own posts read-your-writes, counts eventual."
3. "Every store gets one owner service; bulk jobs go through it on a lane with a speed limit."
4. "Notifications create load. I'll pace them against spare read capacity and, in each region, wait for the post to arrive."
5. "To migrate, I'll write to both stores, copy old data, compare reads, switch over, then fence the old store and run a game day before deleting it."

| Red flag | Strong answer |
|---|---|
| "Fan-out on write for everyone; Redis is fast." | Calculates posts × active followers, finds the celebrity case, chooses hybrid based on active followers. |
| "Eventually consistent everywhere." | Says which decisions must be strong (blocks, privacy) and how each enforcement point proves its data is new. |
| "Migrate, then delete the old database." | Lists all writers, fences the old store, alarms on writes, tests the switch-off on a game day with stop rules. |

**Bar-raiser follow-up** (a harder question): *"You've migrated the graph. How do you prove nobody else still writes to the old store before you delete it?"*

**Answer:** Use three kinds of proof.

1. **Access rights:** list every login that can write to the old store, and match each to an owner. Remove or explain anything that does not match.
2. **Behaviour:** fence the store (remove writes, keep reads). Alarm on any write attempt for at least a full business cycle, including month-end jobs.
3. **Experiment:** firewall it on purpose, with a hypothesis and stop rules. Watch signups, follows and errors.

Only then delete it, after a final backup.

**The 45-minute plan for "design a social feed":**

| Minutes | Step | What to say, with numbers |
|---|---|---|
| 0–5 | Requirements | One-way follows, home feed, posts with media, likes and comments, notifications, trending, blocks. Feed p99 under 400 ms; see your own post at once; blocks work at once; 99.99% reads. |
| 5–10 | Estimates | DAU 100M; feed reads about 2.4M/s at peak; posts about 40,000/s; fan-out = posts × active followers ≈ 5.6M writes/s; timeline memory = active users × 500 × 64 B ≈ 4 TB; the 90M-follower case; the wave of opens after a push. |
| 10–13 | API | `GET /feed?cursor=`, `POST /posts` with an idempotency key, `POST /blocks`, `GET /v3/bootstrap`, WebSocket events. |
| 13–17 | Data model | Posts split by author; the graph with follower buckets for celebrities; `block_pairs`; timeline ZSETs (sorted sets; score = time in ms, member = ID); celebrity lists; split counters. |
| 17–25 | High level | Edge and CDN, gateway that sheds by priority, `feed-svc`, `fanout-workers`, `graph-svc`, `notify-svc`, Kafka with an outbox, Redis. |
| 25–40 | Two deep dives | Pick two: hybrid fan-out and where to draw the line; hot keys (L1, copies, split counters, joining requests at the edge); blocks with version tokens; the push storm and pacing linked to capacity. |
| 40–44 | Failure modes | Replica lag, hot partitions, empty-cache herds, notifying before copying, retry storms. |
| 44–45 | Wrap-up | What you would measure first (feed p99, fan-out lag, block-enforcement SLO), and what you would build next. |

## Mini-challenges

Try these problems to check what you've learnt from the season.

> **Mini-challenge:** A forgotten job writes 3.1 follow edges a second into a store everyone believes is read-only, and a sync copies them into the live store. How many edges arrive in 30 days? If 0.51% of them cross a block, how many is that, and how many would there be after a full year if nobody noticed?

<details><summary>Answer</summary>

- Per day: 3.1 × 86,400 = 267,840 edges.
- Over 30 days: 267,840 × 30 = **8,035,200**, about 8.04M.
- Crossing a block: 0.51% × 8,035,200 ≈ **40,980**, about 41,000.
- Over a year: 267,840 × 365 ≈ 97.8M edges. 0.51% of that is about **499,000** block-crossing edges.

Each one is a place where only the enforcement points protect a person from someone they blocked. Chapter 4's checks held for 30 days. The lesson is not to make them hold for a year. A fence alarm on the read-only store would have caught the first write within a minute, on day one.

</details>

> **Mini-challenge:** Sangam retires 32 legacy graph clusters that cost about $11,900 each per month (illustrative). What is the monthly and yearly saving? The game day plus its re-run took 28 people for half a day each, twice, at an internal cost of about $600 per person-day (illustrative). How many days of savings pay for it?

<details><summary>Answer</summary>

**Saving:**

- Monthly: 32 × $11,900 = **$380,800**, about $380,000 a month (illustrative).
- Yearly: 380,800 × 12 ≈ **$4.57M** (illustrative).

**Game-day cost:** 28 people × 0.5 day × 2 runs = 28 person-days × $600 = **$16,800** (illustrative).

**Payback:**

- Daily saving: $380,800 ÷ 30 ≈ $12,700 a day (illustrative).
- 16,800 ÷ 12,700 ≈ **1.3 days** of savings.

And that does not count the real benefit: finding 41,000 block-crossing edges, and a writer that would have broken signups on shutdown day with no way back.

</details>

> **Mini-challenge:** At Chapter 5's peak, 40,000 posts a second are created and 0.5% are by Sitaras. Push-mode authors average 140 active followers. How many timeline writes a second does Sangam do? What would it be if Sitara posts were pushed too, at 20M active followers each?

<details><summary>Answer</summary>

- Sitara posts: 0.5% × 40,000 = 200 posts/s.
- Push-mode posts: 40,000 − 200 = 39,800 posts/s.
- Timeline writes today: 39,800 × 140 = **5,572,000 ZADD/s**, about 5.57M, spread across three regions and hundreds of Redis shards.
- Sitara posts add 200 `ZADD`s to `celeb:` lists, one each.

If Sitara posts were pushed: 200 × 20,000,000 = **4,000,000,000 ZADD/s** extra. That is about 720 times all of today's fan-out. Even with a generous 100,000 writes a second per shard, you would need 40,000 shards, for only a moment of work.

At this scale, hybrid fan-out is not a tuning choice. It is the only design that fits.

</details>

## Check your understanding

1. **Recall: what are the four parts of a chaos experiment card, and what were they on this game day?**

<details><summary>Answer</summary>

- **Hypothesis:** "firewalling the legacy graph shards changes nothing user-visible".
- **Steady state:** follow success 99.99%, signup completion 92%.
- **Blast radius:** 32 old clusters, believed to be unused.
- **Abort criteria:** signup completion below 85% for 5 minutes, or any safety SLO broken.

There was also an undo (rollback): remove the firewall rule in 60 seconds.

</details>

2. **Recall: why did no blocked user reach a blocker, even though 41,000 edges crossed blocks?**

<details><summary>Answer</summary>

Because Chapter 4 moved the protection away from the data and onto every enforcement point. Replies, mentions, follow notifications and pushes make a direct `block_pairs` check. The feed filter, search and Charcha use block sets with checked versions. A follow edge alone gives no rights; every action across it was refused.

</details>

3. **What happens if you delete the legacy clusters without the game day?**

<details><summary>Answer</summary>

The importer fails on shutdown day. New users who import contacts get empty feeds, and nobody on call owns the job. There is no quick way back, because the clusters are gone; restoring them means backups and hours of work.

The 41,000 block-crossing edges also stay in the new store, not found, because nobody would have looked.

</details>

4. **What happens if you remove the 41,000 edges with a direct SQL delete instead of safety events?**

<details><summary>Answer</summary>

The edges disappear from the graph store, but everything built from them stays. Follower counts are too high. "People you may know" still suggests the blocker. Cached follower lists and notification summaries still list them. These leftovers take days to disappear, and there is no record of what was removed or why.

</details>

5. **Which would you choose: one owner service per store, or shared database access with good code review? Why?**

<details><summary>Answer</summary>

One owner service. Code review only sees the code it is shown. The importer was never in the `graph-svc` plan and was never reviewed against it. An owner service puts every rule (block checks, events, counts) in one place that every writer must pass through. Shared access is acceptable only for read-only analytics.

</details>

6. **Which would you choose for a rollback window: a two-way sync or a one-way, origin-checked reverse sync? Why?**

<details><summary>Answer</summary>

One-way, with origin checks. To go back, the old store only needs to keep up with the new one. So you only need new-to-old copying, and only for writes made by the owner service.

A two-way sync accepts writes from anywhere on the old side and copies them into the live system. That is exactly how 8.04M unchecked edges arrived.

</details>

7. **Quick calculation: 3.1 writes a second for 30 days. How many rows?**

<details><summary>Answer</summary>

3.1 × 86,400 = 267,840 a day. × 30 = **8,035,200** rows, about 8.04M.

This rate is too small to see on any network graph (about 0.3 KB a second). But it still adds up to millions of rows in a month. That is why the alarm must be "any write", not "too many writes".

</details>

8. **Quick calculation: peak traffic grew from 40 to 4.2M requests a second, and monthly cost from about $340 to about $14M (illustrative). How much did each grow, and what happened to cost per request?**

<details><summary>Answer</summary>

- Traffic: 4,200,000 ÷ 40 = **105,000×**.
- Cost: 14,000,000 ÷ 340 ≈ **41,000×** (illustrative).

Cost grew about 2.5 times more slowly than traffic. So the cost for each unit of peak traffic fell to about 40% of Chapter 1's (illustrative). At this scale, caching, hybrid fan-out and edge delivery do far more work for each dollar.

</details>

## Key takeaways

- **A migration ends when the last writer is fenced,** not when the last reader moves. Remove write access, alarm on any write, then test the switch-off on a game day.
- **Every store has one owner service.** It is the one place for every rule; everyone else goes through it.
- **A way back also writes data.** Make it one-way, with origin checks and an end date.
- **Chaos engineering is a post-mortem (incident review) that you do first,** with a hypothesis, a steady state, a blast radius and stop rules.
- **Several layers of safety work.** Strong checks at every enforcement point kept people safe even when the data was wrong.
- **Every feature is a fan-out problem.** Ask what one action touches, and what it costs, before you release it.

## What next?

- **Next:** [Season 4 · Chapter 1](#sc-s4-c1): Tvara Exchange, where a late answer is not a small problem but a bad trade.
- **Deep dive:**
  - [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)
  - [The strangler fig pattern](#dp-strangler-acl/h-pattern-strangler-fig)
  - [Deep dives in a 45-minute interview](#sd-interview-framework/h-step-6-deep-dives-15-minutes)
  - [Fan-out on write, on read, and hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid)
- **Challenge the team:**
  - Pick the oldest database you still run. Can you name every login that can write to it, today, in ten minutes?
  - Which "temporary" sync, scheduled job or feature flag in your system is older than a year? What would happen if you switched it off tomorrow at 09:00?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Meta Engineering, more details about the October 4 outage (careful, gradual restart; storm drills): https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/
- Stripe, online migrations at scale (dual write, move reads, move writes, remove old data): https://stripe.com/blog/online-migrations
- High Scalability, the architecture Twitter uses to deal with 150M active users (fan-out, active users only, merging large accounts at read time): https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/
- AuthZed, the new enemy problem (consistency tokens for authorisation): https://authzed.com/blog/new-enemies
- Slack Engineering, Slack's outage on January 4th 2021 (cold clients, autoscaling limits): https://slack.engineering/slacks-outage-on-january-4th-2021/
- Discord, how Discord stores trillions of messages (hot partitions, request coalescing): https://discord.com/blog/how-discord-stores-trillions-of-messages
