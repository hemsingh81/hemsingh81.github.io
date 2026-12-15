---
title: Sangam · Ch 6 · The confluence
track: The Scale Chronicles
date: 2026-12-15
summary: At an offsite above the Triveni Sangam, a chaos game day on the retired graph shards uncovers a forgotten writer that created 8.04 million follow edges, about 41,000 of them across blocks, and the team turns six chapters of incidents into one master blueprint for a social network.
---

## In short

Sangam has grown from 4,200 users and 40 requests a second to 240 million users and 4.2 million requests a second. The last step of its graph-store migration is to switch off 32 legacy Postgres clusters, so the team runs a chaos game day first: firewall the old shards and confirm that nothing user-visible changes. Something does. A job from Chapter 3, `onboarding-importer`, still writes follow edges straight into the old shards with its own credentials, bypassing `graph-svc`. A sync left on for the rollback window has been copying its writes into the new store: 8.04 million edges in 30 days, about 41,000 of them following someone who had blocked the follower. Nobody was harmed, because Chapter 4's block checks at every enforcement point held. The fix fences old stores before decommissioning them, gives every store one owner service, and inventories every writer. Then the team spends a day turning six chapters of scars into a final architecture, twelve principles and a 45-minute interview plan.

| Scale card | Value |
|---|---|
| Users | 240M registered, 105M DAU |
| Peak handled | 4.2M RPS (Chapter 5); designed headroom 5.5M RPS |
| Data | 9.6B posts; 38B follow edges; timelines 4.16 TB in RAM |
| Latency target | feed p99 350 ms; block enforcement p99 under 1 s |
| Monthly cost | about $14M (illustrative); legacy graph fleet about $380,000 of it (illustrative) |

**You'll learn:**

- how to design a chaos experiment with a hypothesis, a steady state, a blast radius and abort criteria;
- why a migration ends when the last writer is fenced, not when the last reader moves;
- why every store should have exactly one owner service, and how to inventory writers;
- the complete final architecture of a 240-million-user social network, layer by layer;
- twelve design principles from six incidents, each tied to the chapter that taught it;
- how to run "design a social feed" in a 45-minute interview, minute by minute.

> **Related tracks:** [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions) · [GameDays](#sre-postmortems-chaos/h-gamedays) · [The strangler fig pattern](#dp-strangler-acl/h-pattern-strangler-fig) · [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days)

## Previously on Sangam

Chapter 5 ended with the results-night herd tamed: pushes paced against read capacity, cold start cut from 9 calls to 2, a sharded like counter, posts edge-cached for 5 seconds, and notifications gated on replication watermarks. The graph-store migration finished: dual writes, backfill, shadow reads, cutover region by region. Writes to the 32 legacy clusters were switched off, and a sync stayed on for a 30-day rollback window.

Then Kishore Das, opening panels nobody owned, saw a number that should have been zero: 3.1 writes a second into the read-only legacy shards, from an application called `onboarding-importer`, user `importer_rw`. He filed a ticket, "who is importer_rw?", priority low. The board approved decommissioning the old fleet. Kalyani announced an offsite in Prayagraj, with a chaos game day: "We'll turn the old graph off on purpose and watch nothing happen."

## 1 · The scene and the scale numbers

**Day 1, 08:40. Month 42, mid-July. A guest house above the Triveni Sangam, Prayagraj.**

The monsoon has swollen both rivers. From the veranda you can see the line where the muddy Ganga meets the greener Yamuna, two colours side by side for a long way before they blend. Twenty-eight of Sangam's 410 engineers and leaders are here. The rest are in Kolkata, Hyderabad and Singapore, and the Kolkata command centre is on a video call on a laptop propped against a flowerpot.

Keerthi Shetty has set up on a cane table with her dented steel flask, two laptops and Duckworth, who is wearing a tiny paper life jacket. She has printed the experiment card and taped it to the railing. Ramesh Bose is humming. Lalita Krishnan has brought her napkin folder, which is now a box file. Gauravi Saxena is reading the card for the third time. Kalyani Verma is on her phone to her mother, who has been given a new phone for her birthday and promised to "test Sangam on it" this morning.

Kishore sits at the end of the table with the Why Book. The ticket he filed ten days ago is still unassigned. He has added it to the experiment card under "known unknowns" in his own handwriting.

Before Keerthi starts, Kalyani asks the question she has learned to ask first. "What's the blast radius?"

"Thirty-two clusters that nothing should be using," Keerthi says. "If I'm right, zero. If I'm wrong, we find out at 09:00 with everyone watching, instead of on decommission day with nobody watching."

**The game day and the whole journey, in numbers:**

| Metric | Value |
|---|---|
| Users | 240M registered; 105M DAU; 38M concurrent at the Chapter 5 peak |
| Peak handled | 4.2M RPS (Chapter 5); designed headroom 5.5M RPS |
| Steady traffic this morning | 1.1M RPS: feed 640,000; post/profile 170,000; notifications 60,000; Charcha and search 50,000; other 40,000; likes 100,000; comments 15,000; posts 11,000; follows and blocks 14,000 |
| Read:write this morning | 960,000:140,000, about 6.9:1 |
| Game-day scope | all 32 legacy Postgres graph clusters firewalled (all hosts); the new graph store serving 100% of graph reads and writes |
| Legacy write rate (expected 0) | 3.1 writes/s, `onboarding-importer`, user `importer_rw` |
| Edges it wrote in 30 days | 3.1 × 86,400 × 30 = **8.04M**, carried into the new store by the rollback-window sync |
| Edges that cross a block | **about 41,000** (0.51%) |
| New signups | 210,000/day; 18% use contact import |
| Payloads | follow edge row about 90 B with indexes; graph event about 220 B; push snapshot 3.2 KB |
| Bandwidth | legacy-to-new sync about 0.3 KB/s (3.1 edges/s), invisible on any network panel; cross-region post replication about 1.3 Gbit/s per link at peak (illustrative) |
| Latency SLO | feed p50 40 ms, p95 150 ms, p99 350 ms; block enforcement p99 under 1 s |
| Availability target | 99.99% reads, 99.95% posting |
| Experiment steady state | follow success 99.99%; signup completion 92% |
| Abort criterion | signup completion below 85% for 5 minutes, or any safety SLO breach |
| Team | 410 engineers; 28 at the offsite |
| Monthly cost | about $14M (illustrative); the legacy fleet about $380,000 of it (illustrative) |

**The business goal.** Decommission the old graph fleet this quarter and save about $380,000 a month (illustrative). And, for Kalyani, spend two days making sure the next 100 million users don't have to relearn the last six lessons.

## 2 · The architecture before it breaks

This is the graph after the Chapter 5 migration, as the team believed it to be, plus the two things they didn't know: a side door, and a sync that faced both ways.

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

**How a follow is supposed to happen, and how the importer does it:**

1. A user taps **Follow**. The app calls `graph-svc`, which checks `block_pairs` (a follow across a block is refused), writes the edge to the new graph store, and emits an event.
2. A new user finishes signup, or an existing user taps **Sync contacts**. `adda-core` enqueues an `onboarding-importer` job.
3. The importer, written in Month 10 for the comedian's "one-tap follow", computes suggested accounts and matching contacts and bulk-inserts follow edges. It never learned to call `graph-svc`. In Chapter 3 it wrote to the `follows` table. In Chapter 4, when the graph was sharded, someone pointed it at the shards with its own credentials, because that was the fastest way to keep signups working.
4. During the migration, the original backfill sync (old to new) was left running next to the reverse sync (new to old), "so the two stores can't drift during the rollback window". Only the reverse sync was on the dashboard.
5. So every importer write landed in the legacy shards, and the forward sync quietly copied it into the new store.

The importer's write path, unchanged since Chapter 4:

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

### The mistake

The system allowed a migration to finish without an inventory of everyone who could write to the old store. The `graph-svc` plan, written in Chapter 3, listed four writers of `follows`: follow, unfollow, block clean-up and account deletion. The importer, with its own `importer_rw` login, was never on the list. The migration moved the readers, then those four writers, and declared victory. It kept a sync running for rollback, which was wise, but the sync accepted any write from any source, so a side-door writer's edges were laundered into the new store as if `graph-svc` had made them.

Nobody was careless. The growth engineer who wrote the importer in Month 10, and has since moved teams, built exactly what was asked: one-tap follows for new signups. The engineer who re-pointed it at the shards in Month 27 kept signups working on a busy week. The migration team followed a published four-step plan. The gap was structural: no store had a single owner, database credentials could be issued to any job, and nothing alarmed on a write to a store that was meant to be read-only.

### Live incident timeline

| Time | Event |
|---|---|
| 09:00:00 | Keerthi states the hypothesis: "Firewalling the legacy graph shards changes nothing user-visible." Steady state: follow success 99.99%, signup completion 92%. Abort if signup completion is below 85% for 5 minutes. |
| 09:04:00 | Firewall rules applied to all 32 clusters. |
| 09:06:30 | Alert: `onboarding-importer error rate 100%`. Nobody on the call owns it. |
| 09:09:00 | Signup completion 88% and falling; new users who synced contacts see empty feeds. Kalyani's mother, testing a fresh account on her new phone: "Ma says Sangam has nothing to show her." |
| 09:12:00 | Kishore traces `onboarding-importer`: Month 10 code, re-pointed in Month 27, inserting into `follows` directly with `importer_rw`, bypassing `graph-svc`. |
| 09:15:00 | Signup completion 86.4%, near the abort line. Keerthi keeps the firewall up (the blast radius is contact-import suggestions only) and turns on a manual "suggested accounts" screen. |
| 09:21:00 | Gauravi asks the question that changes the day: "If it bypasses `graph-svc`, does it check blocks?" |
| 09:34:00 | A query over the new store finds about 41,000 importer-created follow edges where the followee had blocked the follower. |
| 09:40:00 | Relief: Chapter 4's enforcement points suppressed every interaction across those edges. No blocked user reached a blocker. The data was wrong; the people were safe. |
| 09:48:00 | CEO interruption: "So we're safe because of the thing we built after the worst night of my life?" |
| 10:05:00 | Dark humour on the whiteboard. |
| 10:20:00 | Fix: the importer becomes a `graph-svc` client; the 41,000 edges are removed through `safety-events`; `importer_rw` is revoked. |
| 10:40:00 | Game day closed. Hypothesis disproved; finding logged as a P1. Signup completion back to 92%. |

### The war room

```plaintext
#gameday-legacy-graph-off   (experiment card pinned)

keerthi.shetty    09:00  hypothesis: firewalling the 32 legacy graph clusters changes nothing
                         user-visible. steady state: follow success 99.99%, signup completion
                         92%. abort: signup < 85% for 5 min, or any safety SLO breach.
                         rollback: drop the firewall rule (60 s). going at 09:04.
keerthi.shetty    09:04  firewall applied. 32 of 32.

  ┌────────────────────────────────────────────────────────────────┐
  │ PAGERDUTY  [TRIGGERED]  P2  onboarding-importer error rate 100% │
  │ service: onboarding-importer   owner: (none)   since 09:06:30   │
  │ error: connection refused  host: graph-legacy-*:5432            │
  └────────────────────────────────────────────────────────────────┘

ramesh.bose       09:07  who owns onboarding-importer?
lalita.krishnan   09:07  the service catalogue says growth, team since renamed. no on-call.
kishore.das       09:08  it's my ticket from last week. importer_rw writing 3.1/s to legacy.
                         I didn't know it was still alive. tracing it now.
keerthi.shetty    09:09  signup completion 88%. falling. watching the abort line.
kalyani.verma     09:09  Ma says Sangam has nothing to show her. She made a fresh account on
                         her new phone "to see what new people see" and synced contacts.
keerthi.shetty    09:10  ma remains our fastest alerting system.
kishore.das       09:12  found it. month 10 code, re-pointed at the graph shards in month 27.
                         INSERT INTO follows ... with its own creds. never calls graph-svc.
lalita.krishnan   09:13  then how are its edges in the new store? reads are 100% new store.
ramesh.bose       09:14  the old->new backfill sync. we left it running for the rollback
                         window. it copies anything that lands in legacy. (humming stops)
keerthi.shetty    09:15  signup 86.4%. blast radius = contact-import suggestions only. keeping
                         the firewall up. turning on the manual suggested-accounts screen.
gauravi.saxena    09:21  If it bypasses graph-svc, does it check blocks?
kishore.das       09:22  ...no. graph-svc does the block check. the importer doesn't call it.
gauravi.saxena    09:22  Then count the edges where the followee had blocked the follower.
                         And tell me whether any of those people were reached.
lalita.krishnan   09:34  41,013 edges in the new store, created by the importer, crossing a
                         block. contact sync makes A follow B even when B blocked A.
gauravi.saxena    09:35  Were any of them reached?
lalita.krishnan   09:40  enforcement logs for those pairs, last 30 days: replies 0, mentions 0,
                         follow notifications 0, feed exposure 0. block_pairs refused every
                         one. the edges exist. nothing crossed them.
gauravi.saxena    09:41  Then the data is wrong and the people are safe. Good. Now fix the data.
kalyani.verma     09:48  So we're safe because of the thing we built after the worst night
                         of my life?
lalita.krishnan   09:48  Yes. Defence in depth is just scar tissue with documentation.
keerthi.shetty    10:05  whiteboard updated: "days since last fan-out incident: 0. days since
                         we found it ourselves: 1."
```

Gauravi didn't smile at the whiteboard. Then she did, a little. "That second number," she said, "is the only one I care about."

## 4 · Live debugging

Keerthi ran the investigation from the veranda while the rain came and went. "Same rules as a real incident," she said. "Graphs before guesses. The only difference is that we started it."

### Step 1 · Who writes to the legacy shards?

Lalita pulled seven days of connection logs from all 32 clusters, grouped by application and database user.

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

The reverse sync was expected: it mirrors `graph-svc`'s writes from the new store into the old one for rollback. The importer was not. `importer_rw` was created in Month 10, granted on the shards in Month 27, and had never been rotated.

### Step 2 · How did its edges reach the new store?

Ramesh opened the sync pipeline's own metrics, including the stream nobody had put on a dashboard.

```plaintext
graph sync · last 30 days
  stream                 direction    rows applied   origin of rows
  cdc-reverse-sync       new -> old    488,300,511   graph-svc 100%
  cdc-backfill (legacy)  old -> new      8,035,200   importer_rw 100%   <- not on any dashboard
  loop guard             skips rows whose origin is the other stream's sink
```

Every one of the 8.04 million edges that the old-to-new stream applied in 30 days came from the importer. None came through `graph-svc`'s API. The backfill stream had done its job during the migration and then kept doing it. The loop guard stopped the two streams copying each other's rows forever, but it treated any other writer to the old store as legitimate.

### Step 3 · Which of those edges cross a block?

Gauravi's question, as a query. In the new store, every importer edge was joined against `block_pairs`.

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

About 41,000 edges, 0.51% of the 8.04 million, connected two people where one had blocked the other. Almost all came from **Sync contacts**: someone's phone book still held a number that belonged to a person who had blocked them, and the importer followed that person on their behalf.

> **Wait, why this?** *"Why run chaos on a path we're about to delete anyway? Turning it off is the plan. Why rehearse it?"* — Kishore
>
> **Reasoning and trade-offs:** Deleting the path *is* the experiment. The only choice is whether you run it on purpose, on a quiet morning, with a hypothesis, abort criteria, a 60-second rollback and the whole team watching, or by accident on decommission day, when the clusters are gone and rollback means restoring 32 databases from backups. Today's run cost about 90 minutes of degraded contact-import suggestions for new users. The decommission-day version would have cost the same breakage, plus no way back.
>
> The cost of a game day is real: people's time, a small, controlled amount of user impact, and the discipline of writing the experiment card. Skip it only if you have a complete, verified inventory of every reader and writer of the thing you are deleting. Nobody does, which is the point Kishore's own ticket had been making for ten days.

### Step 4 · Was anyone reached?

This was the question Gauravi would not move past. Lalita joined the 41,013 pairs against every enforcement log Chapter 4 had created.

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

Zero. Every attempt to cross a block through those edges was refused at the enforcement point, including the follow notification that would have told a blocker "this person followed you". The edges existed and nothing crossed them. The version token and the point checks, built on the worst night of Kalyani's career, had been quietly doing their job for 30 days.

### Step 5 · Who else can write?

If one job had slipped through, others might have. Keerthi asked for a writer inventory, there and then.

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

One unknown writer, the importer. Two analytics jobs with read-only grants, which would break on decommission but couldn't corrupt anything. Nothing else.

### Red herring: "the firewall broke signups"

At 09:09, with signup completion falling, someone on the Kolkata call said what the graph seemed to show: "The firewall broke signups. Roll it back." Keerthi split the funnel before deciding.

```plaintext
signup funnel · 09:04 to 09:20 vs same window yesterday
  step                         today     yesterday
  account created              99.98%    99.98%
  profile and photo            97.1%     97.0%
  contact sync (18% of users)  0% ok     99.6% ok     <- importer: connection refused
  first feed with >= 1 post    88.0%     92.0%
```

Accounts were being created exactly as before. Only the contact-import step failed, and the users who took that path landed on an empty first feed, which is what the completion metric (reaching a feed with at least one post) counted as a drop. The firewall didn't break signups; it revealed that one optional step depended on a database that was supposed to be dead. Ruled out as a reason to abort. The manual suggestions screen covered the gap.

### The root cause

A migration moved the readers and the main writer, but never inventoried all the writers, and it kept a sync that accepted any write to the old store and replayed it into the new one.

| Finding | Number | Effect |
|---|---|---|
| Edges written by `importer_rw` into legacy shards, last 30 days | 8,035,200 | All replayed into the new store by the old-to-new stream |
| Edges that came through `graph-svc`'s API | 0 | No block check, no event, no counts for any of them |
| Edges crossing a block | 41,013 (0.51%) | Wrong data; follower counts inflated slightly |
| Interactions across those edges that reached a blocker | 0 | Chapter 4's enforcement points refused all of them |
| Unknown writers found by the inventory | 1 | The importer |

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 09:15 | Keep the firewall up; switch on the manual "suggested accounts" screen | New users pick follows by hand; first-day follows per user fall from 31 to 19 |
| 10:05 | Feature flag `importer.mode=graph_svc`: the importer calls `graph-svc.Follow(a, b)` per edge, through the `graph-bulk` lane | Each edge now passes a block check and emits an event; importer jobs run about 3× slower |
| 10:12 | Revoke and delete `importer_rw` on all 32 clusters | Anything else using it would fail loudly; nothing did |
| 10:20 | Remove the 41,013 block-crossing edges through `safety-events` | 41,013 people lose a follow they never chose; counts are recomputed |
| 10:30 | Switch off the old-to-new stream; the reverse stream keeps running with an origin filter | Rollback is now strictly one-way, which is what it should have been |

The revocation and the clean-up, as run:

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
> **Reasoning and trade-offs:** The edge is not the only copy of the fact. Follower counts, "people you may know", cached follower lists, timelines that included the followee's posts and notification digests were all derived from it. A silent `DELETE` fixes the source and leaves ghosts in every derived store: a count that never drops, a suggestion that keeps resurfacing a person who blocked you. Publishing each removal as a safety event lets every consumer that built something from the edge un-build it, on the priority lane, with an audit trail Gauravi's team can show a regulator.
>
> The cost is time (minutes, not a second) and the need for every consumer to handle `edge_removed` correctly. A direct delete wins only for a store with no derived data and no consumers, which, at Sangam's size, is almost never.

### Phase B · The permanent fix

**Design goals:**

1. Every store has exactly one owner service, and only that service holds write credentials.
2. A migration is not finished until the old store is fenced: writes revoked, and an alarm on any write attempt.
3. Sync streams replay only writes whose origin is the owner service.
4. Retired paths are exercised on purpose, every quarter.

**1. One owner per store, enforced in CI.** Every data store declares its owner in the service catalogue. A CI check compares the declaration with the grants in the secrets store on every change, and fails the build on any write grant to a non-owner.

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

**2. Fence before you decommission.** The migration runbook gained a step between "writes stopped" and "decommissioned": revoke every write credential, keep the store readable, and alarm on any write attempt for at least one full business cycle. A write attempt against a fenced store is a page, not a dashboard curiosity.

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

**3. Origin-checked sync.** Every write `graph-svc` makes carries an origin header in the change stream. The reverse stream replays only rows with that origin, and the forward stream is deleted, not paused, once cutover completes. A sync that accepts any write is a side door with good intentions.

**4. The importer, rebuilt as a client.** `onboarding-importer` now calls `graph-svc` through the `graph-bulk` lane from Chapter 4, rate-limited to 2,000 edges a second per job. Every edge gets a block check, an event and correct counts.

**5. Quarterly game days on the forgotten.** Every quarter, Keerthi's team picks one retired or rarely used path (an old endpoint, a legacy cluster, a cron job nobody owns) and switches it off on purpose, with an experiment card and abort criteria.

**The game day, re-run two weeks later:** all 32 clusters firewalled again for four hours. Legacy write QPS 0. Signup completion 92.1%. Follow success 99.99%. Zero alerts. The fleet was decommissioned on schedule, saving about $380,000 a month (illustrative).

### The architecture after the fix

On Day 2 the team stopped talking about incidents and drew the whole system on the guest house's long dining table, on butcher paper, with Lalita's napkins weighted down by teacups. This is the master blueprint for Sangam at 240 million users, in three layers.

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

- **Edge.** A CDN with an origin shield: content-addressed images cached for a year; Sitara post objects at `max-age=5, stale-while-revalidate=30, stale-if-error=300` with request coalescing. A WAF and per-user write token buckets. Steering to each user's home region by health. Degradation flags pushed through edge config.
- **Gateway.** Regional gateways shed by priority (P0 posting, blocks, safety, auth; P1 reads; P2 likes and counts; P3 Charcha, suggestions, beacons). The BFF bootstrap makes a cold start 2 calls. Sessions carry consistency tokens: an LSN for your own writes, `blk_ver` for blocks. The `ws-gateway` fleet holds about 70,000 sockets per node with a 30-second ping.
- **Services.** `adda-core` (posts, users), `feed-svc` (hybrid merge, light ranking, block filter), `fanout-workers` (push-mode authors, active followers only, bounded), `graph-svc` (follows, `block_pairs`, versions; the only writer to the graph store), `safety-svc`, `notify-svc` (in-app, WebSocket, push; paced and gated), `counter-svc`, `trend-svc`, `rebuild-svc`, `media-svc` and search.
- **Data.** Postgres post shards by author with LSN-aware replica routing; the graph store (objects and associations, sharded by user, Sitara followers in 64 buckets); Redis Clusters for `tl:` timelines (500 entries, score = millisecond timestamp, member = post ID), `celeb:` lists, `sitara_following:`, counters, sessions and block versions, with L1 caches invalidated by client-side tracking; object storage; a data lake.
- **Async.** Transactional outboxes into Kafka: `post-events`, `engagement-events`, `safety-events`, `graph-events` and `graph-bulk`, with per-partition lag alerts. Flink for trending. Push senders on long-lived HTTP/2 connections to APNs and sharded FCM senders, with backoff and token pruning. CDC forward-only, origin-checked. DLQs with replay.
- **Observability.** SLOs and burn-rate alerts per user journey: post, see your own post, feed, block enforcement, push-to-render. Hot-key detection through LFU sampling. Consumer lag per partition. The push-send against app-open overlay. Tail-based tracing that keeps the celebrity tail. The writer-inventory dashboard.
- **Multi-region.** Mumbai, Hyderabad and Singapore active-active, with users homed by region; region-local fan-out and timelines; cross-region post replication with per-region watermarks; notifications gated on them; G-counters for likes; a region-evacuation runbook; cell-sized shards to limit blast radius.

### The retrospective, chapter by chapter

Before lunch on Day 2, Kalyani asked Kishore to read from the Why Book. He read one question per chapter, and the room answered each in a sentence.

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
| C1 | The feed at 40 RPS; the site frozen for 44 s by an index build | A seq scan, OFFSET pagination, synchronous pushes; a plain `CREATE INDEX` | Index the access path; build indexes concurrently with a lock timeout; move side effects off the request path |
| C2 | "My post disappeared"; about 7,450 duplicate posts | No read-your-writes; a downsized replica | LSN tokens; idempotency keys; replicas sized like primaries |
| C3 | A 5M-follower fan-out took down feeds | Unbounded fan-out, a shared pool, OFFSET batches, a hot key | Hybrid fan-out by active-follower cost; bulkheads; hot-key copies and L1 |
| C4 | Blocks took up to 10 minutes each to work; 41,000 post-block deliveries | Safety treated as eventual; bulk events sharing a partition | Strong at enforcement points; version tokens; separate lanes |
| C5 | 17% errors on a 90M-follower post night | Push rate decoupled from read capacity; a 9-call cold start; one like key; push before replication | Admission-coupled pacing; BFF bootstrap; sharded G-counters; replication-gated notifications |
| C6 | A side-door writer survived the migration | No writer inventory; a sync without origin checks | Fence old stores; inventory writers; game days on retired paths |

Kishore's readings, and the room's one-line answers:

- *C1: "Why not just upgrade the database to 16 cores?"* Because the query was wrong, and a bigger box only buys time for a wrong query.
- *C2: "Why not make replication synchronous?"* Because the slowest replica would then set the speed of every post.
- *C3: "Why didn't autoscaling help?"* Because it scaled the workers, and the database was the bottleneck.
- *C4: "Why not just add more consumers?"* Because one partition has one consumer, and the lane was the problem.
- *C5: "Why are pushes capped at 10,000 a second?"* Because nobody had asked what the door could take. Now the door sets the rate.
- *C6: "Who is importer_rw?"* A job that did exactly what it was asked, in a system that let it.

### The twelve design principles

Lalita wrote these on twelve napkins and laid them along the table. Each one cost Sangam an evening.

1. **Read the plan before you buy the box.** Index the access path; build indexes concurrently with a lock timeout. (C1)
2. **Cursors, not OFFSET.** Every pagination, including internal batch jobs. (C1, C3)
3. **Slow side effects leave the request path.** Pushes, emails, fan-out. (C1)
4. **You must see your own writes.** Prove freshness with LSN tokens and watermarks, not time guesses. (C2, C5)
5. **Make creates idempotent.** Networks repeat; users repeat. (C2)
6. **Put fan-out cost where it is small.** Hybrid push and pull, decided by active-follower cost. (C3)
7. **Bound every concurrency, bulkhead every workload.** Pools, workers, retries with jitter and budgets. (C3, C5)
8. **Hot keys are a law of social networks.** Detect, copy, pre-aggregate, shard counters, coalesce. (C3, C4, C5)
9. **Choose consistency per decision.** Safety is strong at every enforcement point; counts are eventual. (C4)
10. **A partition key is a fairness decision.** Bulk work gets its own lane. (C4)
11. **Couple demand to capacity.** Pace pushes to what reads can absorb; degrade before you drop, by priority. (C5)
12. **A migration ends when the last writer is fenced.** Inventory writers; game-day the retired paths. (C6)

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why not keep the reverse sync forever, as a safety net?

*Asked by Ramesh.*

**Reasoning and trade-offs:** A sync that accepts any write is a side door with a permanent welcome mat. Today's finding came from exactly that: a stream left running "so nothing drifts" carried 8 million edges past every check `graph-svc` enforces. A rollback path is only useful while a rollback is genuinely possible: the old store has the same schema, the team still knows how to operate it, and the data still matches. After 30 days none of that holds, and the sync is cost and risk with no benefit. Rollback paths must expire, and while they live they must check origin. **Keep one longer** only while you are still able and willing to roll back, and say so with a date.

### Q2. Why is "every store has one writer service" worth an extra network hop?

*Asked by Lalita.*

**Reasoning and trade-offs:** One owner means one place for every invariant: the block check, the event, the count, the audit. Today, the importer skipped all four because it could write to the table directly. The cost is real: a few milliseconds per call, a service that must stay up for every write, and a team that owns it on call. Bulk jobs get slower because they go through an API and a rate-limited lane instead of `INSERT`. **Shared database access wins** only for read-only analytics, where nothing you do can break an invariant.

### Q3. Why spend an offsite on a blueprint instead of the roadmap?

*Asked by Kalyani.*

**Reasoning and trade-offs:** The blueprint is the roadmap's set of constraints. Every feature on next year's list (stories, group chats, creator subscriptions) is a fan-out problem wearing a hat: who gets written, who gets notified, which caches go stale, which writer owns the data. Knowing the shape of the system makes those answers quick and consistent. The cost is two days of senior time and a document someone must keep current. **Skip it** when the system still fits in one person's head, as Sangam did in Chapter 1.

### Q4. Why quarterly game days, not after every big change?

*Asked by Keerthi, answering her own question for the room.*

**Reasoning and trade-offs:** Do both. Every significant change gets a targeted experiment: the thing you changed, with its own hypothesis. The quarterly game day exists for the things nobody changed: the forgotten cron job, the old credentials, the path that "nothing uses". Those never appear in a change review, so only a scheduled, deliberately boring exercise finds them. The cost is a morning per quarter and some controlled user impact. **Monthly wins** when the system changes weekly at its edges, with many new integrations and many teams.

## 7 · The cliffhanger

**Day 2, 19:10. The train back to Kolkata.**

The offsite ended with the twelve napkins photographed and the butcher paper rolled up under Lalita's arm. Kishore is asleep against the window. Keerthi has her flask and the on-call phone. Kalyani is scrolling Charcha, because she always is, and stops.

```plaintext
Charcha · rising (15 min window)
  #TvaraExchange   count 412,000   velocity x38
  #ZeroSlippage    count  96,000   velocity x21
  #ResultsWeek     count  61,000   velocity x1.4
```

She opens the news. **Tvara Exchange**, a new stock-and-crypto venue, launches next month. Its founders want live prices inside Charcha, and a partnership email is already in her inbox. She forwards it to Lalita, who reads their technical spec on the train's patchy signal: a few thousand traders on day one but plans for millions, market data streamed to every screen, and one line in bold: *"A fill must never come from a stale book."*

"Every user is a reader of prices," Lalita says. "And every price change is a fan-out." She reaches for a napkin.

Keerthi screws the cap back on her flask. "A social network forgives a late like. An exchange won't forgive a late fill."

Kishore wakes up as the train crosses a river. He takes out the Why Book and reads the last line aloud, the one he wrote at the guest house that morning: *"Why does every feature turn into a fan-out problem? Because every user is a crowd."* He closes it.

**→ Next: [Season 4 · Chapter 1](#sc-s4-c1)**

## The maths, step by step

**1. The importer's edges.** 3.1 writes/s × 86,400 s/day = 267,840 edges a day. Over 30 days: 267,840 × 30 = **8,035,200**, about 8.04M.

**2. Edges crossing a block.** 0.51% × 8,035,200 ≈ 40,980, about **41,000**. The query found 41,013.

**3. The legacy fleet's cost (illustrative).** 32 clusters × about $11,900 a month (illustrative) = $380,800, about **$380,000 a month** (illustrative), or about $4.6M a year (illustrative).

**4. Signups caught by the game day.** 210,000 signups a day ÷ 1,440 minutes ≈ 146 a minute. From 09:04 to 10:20 is 76 minutes: 146 × 76 ≈ 11,100 signups. 18% used contact import: about **2,000** new users who briefly got an empty first feed.

**5. The completion drop.** Completion fell from 92% to 88%, 4 points. All of it came from the 18% on the contact-import path, so about 4 ÷ 18 ≈ **22%** of those users gave up at the empty feed. That is why the abort line (85%) was close but not crossed.

**6. This morning's traffic.** Reads 640,000 + 170,000 + 60,000 + 50,000 + 40,000 = 960,000. Writes 100,000 + 15,000 + 11,000 + 14,000 = 140,000. Total **1.1M RPS**; read:write 960,000 ÷ 140,000 ≈ **6.9:1**.

**7. Designed headroom.** Chapter 5's peak 4.2M RPS × 1.3 ≈ 5.46M, rounded to **5.5M RPS**.

**8. The whole season's growth.**

| | C1 | C2 | C3 | C4 | C5 |
|---|---|---|---|---|---|
| Registered users | 4,200 | 210,000 | 7.2M | 38M | 240M |
| DAU | 1,600 | 95,000 | 1.2M | 12M | 105M |
| Peak API RPS | 40 | 3,600 | 46,000 | 310,000 | 4.2M |
| Monthly cost (illustrative) | $340 | $24,000 after CDN | $180,000 | $1.9M | $14M |
| Cost per DAU per month (illustrative) | $0.21 | $0.25 | $0.15 | $0.16 | $0.13 |

Users grew 240,000,000 ÷ 4,200 ≈ **57,000×**; peak RPS 4,200,000 ÷ 40 = **105,000×**; cost $14M ÷ $340 ≈ **41,000×** (illustrative). Cost per DAU: $340 ÷ 1,600 ≈ $0.21; $24,000 ÷ 95,000 ≈ $0.25; $180,000 ÷ 1.2M = $0.15; $1.9M ÷ 12M ≈ $0.16; $14M ÷ 105M ≈ $0.13 (all illustrative). Scale got cheaper per user only once the architecture stopped fighting it.

**9. The fan-out recap.** At Chapter 5's 40,000 posts/s, 0.5% are by Sitaras (200 posts/s). Push mode for the rest: 39,800 × 140 = **5.57M ZADD/s**. If Sitaras were pushed too, with 20M active followers each: 200 × 20,000,000 = **4 billion ZADD/s** extra. No cluster does that; hybrid fan-out is not an optimisation, it is the only design that exists.

## In plain English

From the guest house veranda, the Sangam looks like one river. Look closer and the muddy Ganga and the greener Yamuna run side by side for a long way, each still carrying its own current. A blueprint is like that: services that "merge" on a diagram still carry their own writers, events and caches, and you have to know which current is which.

Where the analogy breaks: rivers don't have a side channel that nobody mapped. Systems always do, and the only way to find it is to block the channels you know about and see what still flows.

## Edge cases and exceptions

- **Inventories rot.** A writer inventory is true on the day it runs. New jobs, new credentials and emergency fixes appear every week, which is why the check lives in CI, not in a spreadsheet.
- **Not every writer holds credentials.** An admin console, a support tool or a data-repair script run by hand can write through the owner service's own API, with the owner's checks but not its intent. Those need audit trails, not just grants.
- **Game days have real user impact.** About 2,000 new users had a worse first morning. A game day without abort criteria, a rollback and a named owner of the user impact is just an outage you scheduled.
- **One owner per store can become one bottleneck.** If `graph-svc` is down, nobody can follow anyone. The owner needs its own SLOs, bulkheads and a bulk lane, or the rule trades a data risk for an availability risk.
- **Cleaning up through events is slower.** Removing 41,013 edges through `safety-events` took minutes; for 41 million it would take hours. Large clean-ups need rate planning, not just the right lane.
- **The blueprint has no Season 2 of its own.** Stories, group chats and paid features will each add a new fan-out. The principles transfer; the diagrams will need redrawing.

## How to use this in an interview

This chapter is the whole season compressed: the "design a social feed" or "design Twitter or Instagram" question, plus the follow-ups that separate a good answer from a senior one.

**Things to say:**

1. "Fan-out is the core cost. I'll push to active followers for most authors and pull for the few with huge active followings, merged at read time."
2. "I'll choose consistency per decision: blocks strong at every enforcement point, your own posts read-your-writes, counts eventual."
3. "Every store gets one owner service; bulk jobs go through it on a rate-limited lane."
4. "Notifications are load events. I'll pace them against read headroom and gate them on replication in each region."
5. "To migrate, I'll dual-write, backfill, shadow-read, cut over, then fence the old store and run a game day before deleting it."

| Red flag | Strong answer |
|---|---|
| "Fan-out on write for everyone; Redis is fast." | Computes posts × active followers, finds the celebrity case, chooses hybrid by active-follower cost. |
| "Eventually consistent everywhere." | Names the decisions that must be strong (blocks, privacy) and how each enforcement point proves freshness. |
| "Migrate, then delete the old database." | Inventories writers, fences the old store, alarms on writes, game-days the switch-off with abort criteria. |

**Bar-raiser follow-up:** *"You've migrated the graph. How do you prove nobody else still writes to the old store before you delete it?"*

**Answer:** Three layers of evidence. First, grants: list every credential with write privileges on the old store and match each to an owner; anything unmatched is revoked or explained. Second, behaviour: fence the store (revoke writes, keep reads) and alarm on any write attempt for at least a full business cycle, including month-end jobs. Third, experiment: firewall it on purpose with a hypothesis and abort criteria, and watch signups, follows and errors. Only then delete it, with a final backup.

**The 45-minute plan for "design a social feed":**

| Minutes | Step | What to say, with numbers |
|---|---|---|
| 0–5 | Requirements | Asymmetric follows, home feed, posts with media, likes and comments, notifications, trending, blocks. Feed p99 under 400 ms; see your own post immediately; blocks enforced immediately; 99.99% reads. |
| 5–10 | Estimates | DAU 100M; feed reads about 2.4M/s at peak; posts about 40,000/s; fan-out = posts × active followers ≈ 5.6M writes/s; timeline memory = active users × 500 × 64 B ≈ 4 TB; the 90M-follower case; the push-open storm. |
| 10–13 | API | `GET /feed?cursor=`, `POST /posts` with an idempotency key, `POST /blocks`, `GET /v3/bootstrap`, WebSocket events. |
| 13–17 | Data model | Posts sharded by author; the graph with bucketed followers for celebrities; `block_pairs`; timeline ZSETs (score = ms timestamp, member = ID); celebrity lists; sharded counters. |
| 17–25 | High level | Edge and CDN, gateway with priority shedding, `feed-svc`, `fanout-workers`, `graph-svc`, `notify-svc`, Kafka with an outbox, Redis. |
| 25–40 | Two deep dives | Pick two: hybrid fan-out and the threshold; hot keys (L1, copies, sharded counters, edge coalescing); blocks with version tokens; the push storm and admission-coupled pacing. |
| 40–44 | Failure modes | Replica lag, hot partitions, cold-cache herds, notify-before-replicate, retry storms. |
| 44–45 | Wrap-up | What you'd measure first (feed p99, fan-out lag, block-enforcement SLO), and what you'd build next. |

## Mini-challenges

> **Mini-challenge:** A forgotten job writes 3.1 follow edges a second into a store everyone believes is read-only, and a sync copies them into the live store. How many edges arrive in 30 days? If 0.51% of them cross a block, how many is that, and how many would there be after a full year if nobody noticed?

<details><summary>Answer</summary>

Per day: 3.1 × 86,400 = 267,840 edges. Over 30 days: 267,840 × 30 = **8,035,200**, about 8.04M.

Crossing a block: 0.51% × 8,035,200 ≈ **40,980**, about 41,000.

Over a year: 267,840 × 365 ≈ 97.8M edges, and 0.51% of that is about **499,000** block-crossing edges. Every one of them is a place where only the enforcement points stand between a blocked person and the person who blocked them. Chapter 4's checks held for 30 days; the lesson is not to make them hold for a year. A fence alarm on the read-only store would have caught the first write within a minute, on day one.

</details>

> **Mini-challenge:** Sangam retires 32 legacy graph clusters that cost about $11,900 each per month (illustrative). What is the monthly and yearly saving? The game day plus its re-run took 28 people for half a day each, twice, at an internal cost of about $600 per person-day (illustrative). How many days of savings pay for it?

<details><summary>Answer</summary>

Monthly saving: 32 × $11,900 = **$380,800**, about $380,000 a month (illustrative). Yearly: 380,800 × 12 ≈ **$4.57M** (illustrative).

Game-day cost: 28 people × 0.5 day × 2 runs = 28 person-days × $600 = **$16,800** (illustrative).

Daily saving: $380,800 ÷ 30 ≈ $12,700 a day (illustrative). The game days pay for themselves in 16,800 ÷ 12,700 ≈ **1.3 days** of savings. And that ignores the real benefit: finding 41,000 block-crossing edges, and a writer that would have broken signups on decommission day with no way back.

</details>

> **Mini-challenge:** At Chapter 5's peak, 40,000 posts a second are created and 0.5% are by Sitaras. Push-mode authors average 140 active followers. How many timeline writes a second does Sangam do? What would it be if Sitara posts were pushed too, at 20M active followers each?

<details><summary>Answer</summary>

Sitara posts: 0.5% × 40,000 = 200 posts/s. Push-mode posts: 40,000 − 200 = 39,800 posts/s.

Timeline writes today: 39,800 × 140 = **5,572,000 ZADD/s**, about 5.57M, spread across three regions and hundreds of Redis shards. Sitara posts add 200 `ZADD`s to `celeb:` lists, one each.

If Sitaras were pushed: 200 × 20,000,000 = **4,000,000,000 ZADD/s** extra, about 720 times the whole current fan-out. Even at a generous 100,000 writes a second per shard, that would need 40,000 shards for a fraction of a second's work. Hybrid fan-out isn't a tuning choice at this scale; it is the only design that fits.

</details>

## Check your understanding

1. **Recall: what are the four parts of a chaos experiment card, and what were they on this game day?**

<details><summary>Answer</summary>

A hypothesis ("firewalling the legacy graph shards changes nothing user-visible"), a steady state (follow success 99.99%, signup completion 92%), a blast radius (32 legacy clusters, believed unused), and abort criteria (signup completion below 85% for 5 minutes, or any safety SLO breach), plus a rollback: drop the firewall rule in 60 seconds.

</details>

2. **Recall: why did no blocked user reach a blocker, even though 41,000 edges crossed blocks?**

<details><summary>Answer</summary>

Because Chapter 4 moved enforcement off the data and onto every enforcement point. Replies, mentions, follow notifications and pushes do a `block_pairs` point check, and the feed filter, search and Charcha use version-checked block sets. A follow edge alone grants nothing; every interaction across it was refused.

</details>

3. **What happens if you delete the legacy clusters without the game day?**

<details><summary>Answer</summary>

The importer fails on decommission day, contact-import signups get empty feeds, and nobody on call owns the job. There is no quick rollback, because the clusters are gone; restoring them means backups and hours. The 41,000 block-crossing edges also stay in the new store, undetected, because nobody would have looked.

</details>

4. **What happens if you remove the 41,000 edges with a direct SQL delete instead of safety events?**

<details><summary>Answer</summary>

The edges disappear from the graph store, but everything derived from them stays: follower counts too high, "people you may know" still suggesting the blocker, cached follower lists and notification digests still listing them. Those ghosts take days to age out, and there is no audit trail of what was removed or why.

</details>

5. **Which would you choose: one owner service per store, or shared database access with good code review? Why?**

<details><summary>Answer</summary>

One owner service. Code review only sees the code it is shown; the importer was never in the `graph-svc` plan and never reviewed against it. An owner service puts every invariant (block checks, events, counts) in one place that every writer must pass through. Shared access is acceptable only for read-only analytics.

</details>

6. **Which would you choose for a rollback window: a two-way sync or a one-way, origin-checked reverse sync? Why?**

<details><summary>Answer</summary>

One-way and origin-checked. Rollback needs the old store to keep up with the new one, so only new-to-old is required, and only for writes the owner service made. A two-way sync accepts writes from anywhere on the old side and replays them into production, which is exactly how 8.04M unchecked edges arrived.

</details>

7. **Quick calculation: 3.1 writes a second for 30 days. How many rows?**

<details><summary>Answer</summary>

3.1 × 86,400 = 267,840 a day; × 30 = **8,035,200** rows, about 8.04M. A rate too small to show on any network panel (about 0.3 KB a second) still adds up to millions of rows in a month, which is why the alarm must be "any write", not "too many writes".

</details>

8. **Quick calculation: peak traffic grew from 40 to 4.2M requests a second, and monthly cost from about $340 to about $14M (illustrative). How much did each grow, and what happened to cost per request?**

<details><summary>Answer</summary>

Traffic: 4,200,000 ÷ 40 = **105,000×**. Cost: 14,000,000 ÷ 340 ≈ **41,000×** (illustrative). Cost grew about 2.5 times more slowly than traffic, so the cost per unit of peak traffic fell to about 40% of Chapter 1's (illustrative), because caching, hybrid fan-out and edge delivery do far more work per dollar at scale.

</details>

## Key takeaways

- **A migration ends when the last writer is fenced,** not when the last reader moves. Revoke writes, alarm on any write, then game-day the switch-off.
- **Every store has one owner service.** It is the one place for every invariant; everyone else goes through it.
- **Rollback paths are writers.** Make them one-way, origin-checked and time-limited.
- **Chaos engineering is a post-mortem you run first,** with a hypothesis, a steady state, a blast radius and abort criteria.
- **Defence in depth works.** Strong checks at every enforcement point kept people safe even when the data was wrong.
- **Every feature is a fan-out problem.** Ask what one action touches, and what it costs, before you ship it.

## What next?

- **Next:** [Season 4 · Chapter 1](#sc-s4-c1): Tvara Exchange, where a late answer isn't an annoyance but a bad fill.
- **Deep dive:**
  - [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)
  - [The strangler fig pattern](#dp-strangler-acl/h-pattern-strangler-fig)
  - [Deep dives in a 45-minute interview](#sd-interview-framework/h-step-6-deep-dives-15-minutes)
  - [Fan-out on write, on read, and hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid)
- **Challenge the team:**
  - Pick the oldest database you still run. Can you name every credential that can write to it, today, in ten minutes?
  - Which "temporary" sync, cron job or feature flag in your system is older than a year? What would happen if you switched it off tomorrow at 09:00?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Meta Engineering, more details about the October 4 outage (careful, gradual restart; storm drills): https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/
- Stripe, online migrations at scale (dual write, move reads, move writes, remove old data): https://stripe.com/blog/online-migrations
- High Scalability, the architecture Twitter uses to deal with 150M active users (fan-out, active users only, merging large accounts at read time): https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/
- AuthZed, the new enemy problem (consistency tokens for authorisation): https://authzed.com/blog/new-enemies
- Slack Engineering, Slack's outage on January 4th 2021 (cold clients, autoscaling limits): https://slack.engineering/slacks-outage-on-january-4th-2021/
- Discord, how Discord stores trillions of messages (hot partitions, request coalescing): https://discord.com/blog/how-discord-stores-trillions-of-messages
