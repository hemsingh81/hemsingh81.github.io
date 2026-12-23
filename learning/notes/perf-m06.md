---
title: Module 6 answers · Data pipelines, AI inference and end-user performance (Q261–Q312)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architecture answers to the Module 6 performance engineering questions, for Solution Architect and Enterprise Architect level. They cover stream processing and consumer lag, batch and warehouse work, AI and LLM inference, web and mobile speed, API gateways and rate limits, and speed checks in the delivery pipeline. Each answer gives the root cause, the production fix, the trade-offs, where the fix stops working, and a hard follow-up question.
---

This page answers 52 questions about data pipelines, AI models and what users see on screen. You'll also cover API gateways and speed checks in the release process. Each area has its own limit, and finding it first saves time and money.

## Learning objectives

After reading this page, you'll be able to:

- Find why a stream or batch job falls behind, and how to speed it up.
- Explain where time goes in an AI request and how to share model capacity.
- Improve what users see on web and mobile, on weak phones and networks.
- Protect APIs with fair limits, and catch slowdowns before release.

## In short

This page holds the full answers to Module 6 of the performance engineering interview bank. The examples come from banking, e-commerce and social networks. The scenarios cover:

- stream processing and consumer lag (how far the reader is behind the writer)
- batch and warehouse workloads
- AI and LLM (large language model) inference
- web and mobile front-end performance
- API gateways and rate limiting
- performance regression gates in the delivery pipeline (checks that block slower code)

**All 52 answers are here: Q261–Q312.** 30 are at Solution Architect level and 22 at Enterprise Architect level. Each answer says which. The previous module is [Module 5 answers](#perf-m05). The next module continues in [Module 7 answers](#perf-m07). The titles are also listed in the [master index](#perf-index/h-module-6-data-pipelines-ai-inference-and-end-user-performance-q261-q312).

We checked product behaviour, defaults, limits, versions and dates against Microsoft Learn and other official documentation in December 2026. The pages we used are listed under Sources.

- Some scenarios assume something the documentation does not confirm. The answer then says so.
- Anything we could not confirm is marked "check the current docs".
- Snippets marked "shape only" show the idea. They are not tested scripts.
- Timings, volumes and ratios that are not in a scenario are illustrative.
- The only prices given are the scenarios' own figures.

All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production problem, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon. Then an everyday scene that works the same way, and where that comparison stops working. |
| **1. Root cause / core challenge** | The resource that fills up first, and the hidden limit or link. How to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | First reduce the harm, then fix it properly, then add a guardrail (an automatic check). Enterprise Architect answers add the standard, funding model or rules that make teams keep it. |
| **3. Key trade-offs** | What the fix costs. It ends with where the fix stops working. |
| **Edge cases and exceptions** | Unusual inputs, races and platform exceptions that change the answer, and what to do about each. |
| **Follow-up** | The next question from a tough interviewer, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example**. It does the sums with the scenario's numbers. Each section ends with a **mini-challenge**. The page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read.
>
> - Spend 30 seconds naming the resource that fills up first, and give a number for it.
> - Spend two minutes on the fix, in order.
> - Spend 30 seconds on trade-offs.
>
> Interviewers notice if you ask for a bigger SKU (size or tier) before you name the real limit.

## Stream processing throughput and consumer lag (Q261–Q269)

### Q261. Per-card ordering caps fraud stream parallelism

> **Scenario.** A card company streams 22,000 authorisations a second through Event Hubs. They are split by card number, so that velocity features (how often a card is used) see each card's events in order. Each partition's consumer handles one event at a time. The busiest consumers run at 85% CPU. p99 time from event to score is 1.8 s against a 250 ms target, and more consumers than partitions do nothing. How do you work in parallel inside a partition without breaking per-card order? What does that do to checkpoints (saved read position) and replay?

> **The idea:** One partition keeps events in order and also limits parallel work. To go faster, process different keys side by side inside it.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a card issuer checks every card payment for fraud as it arrives. Each card's payments must be checked in the order they happened. At busy times the checking now has a big queue. A fraud score can arrive almost two seconds after the payment. The bank wanted it in a quarter of a second. Late scores mean fraud gets approved, or good customers wait at the till (checkout).

**The everyday analogy:** think of a passport office with 32 counters.

- Each counter serves the applicants whose surnames hash to it (a hash turns a name into a counter number).
- It serves one applicant at a time, because each family's forms must be stamped in order.
- Opening a 33rd counter does nothing, because nobody is sent to it.
- The fix is to put several clerks behind each counter. Each clerk gets a fixed set of surnames. So a family always meets the same clerk and stays in order.

Where the analogy breaks: a passport office can tell you which forms are finished. A stream keeps only one bookmark per counter. So you must work out which bookmark is safe when clerks finish out of order.

#### Architectural answer

**1. Root cause / core challenge**

On Event Hubs a partition (one ordered lane of the stream) does two things. It keeps events in order, **and** it limits how much work can run in parallel.

- Learn says clearly that the number of partitions equals the maximum number of parallel consumers per consumer group.
- A consumer group is one set of readers for the stream.
- Extra processor instances do nothing.

Using the card number as the key is right for ordering. But the code then processes one event at a time per partition. So each partition's throughput (events per second) is 1 / service time (time to handle one event).

The arithmetic (the partition count is illustrative, because the scenario does not give it):

- 22,000 events/s across 32 partitions is about 690 events/s per partition.
- With normal key skew (uneven spread), the busiest partitions get about 900/s.
- At 85% busy, the service time is about 0.85 / 900, roughly **0.94 ms** per event.
- With one server at 85% busy (ρ = 0.85), the average wait is about ρ / (1 − ρ) ≈ 5.7 service times. That is about 5 ms.
- So the normal wait does not explain a 1.8 s p99 (the time that 99% of events stay under).
- **Bursts do explain it.** Say a partition gets 10% more events than it can handle for 20 s.
- The backlog (waiting events) is then 90 × 20 = 1,800 events.
- Clearing it takes 1,800 × 0.94 ms ≈ **1.7 s**.
- At 85% busy there is no spare room for a lunchtime peak.

Also check what the 85% measures. A single-threaded handler can use only one core. So a pod may show spare CPU while the partition is full.

The handler may mostly wait for a read from the feature store (the database of fraud signals). Then the fix is the same: handle more work at once in each partition.

**How to prove it:** for each partition, chart event age (`now − EnqueuedTime`) next to the arrival rate. The age should rise exactly when a partition's rate goes above about 1,000/s. It should fall as fast as the backlog is cleared.

**2. Production architectural fix**

```mermaid
flowchart LR
  P["Partition 7<br/>keyed by card"] --> D["Dispatcher<br/>hash card mod 8"]
  D --> L1["Lane 1<br/>one card at a time"]
  D --> L2["Lane 2"]
  D --> L8["Lane 8"]
  L1 --> F["Velocity features<br/>idempotent by auth ID"]
  L2 --> F
  L8 --> F
  F --> T["Completion tracker"]
  T --> C["Checkpoint at<br/>lowest unfinished offset"]
```

1. **Lanes inside each partition, chosen by key.** The dispatcher (the part that hands out work) receives events in order. It sends each one to lane `hash(card) mod N` (N = 8, illustrative).
   - Each lane is a queue with a size limit and one reader, which works through it in order.
   - So one card's events still run in order, while eight different cards run at once.
   - The size limit gives backpressure (slowing the source). When lanes are full, the dispatcher stops pulling.
2. **Receive in batches.** Read many events at once, not one callback per event. Then the dispatcher does not become the new bottleneck. One way is the batch-processing hooks of the `EventProcessor<TPartition>` base class (shape only - check the current docs).
3. **Checkpoint the low-water mark.** A checkpoint is the saved "read up to here" position.
   - Lanes finish out of order. But Event Hubs keeps one checkpoint per partition per consumer group.
   - So record which offsets (event positions) are done.
   - Save only the **highest offset below which every event is done**.
   - Save it every second or every few thousand events. Saving after every event overloads the checkpoint store.
4. **Make replay harmless.** After a crash, or when another instance takes over the partition, the new owner replays from the low-water mark. So some finished events run again.
   - With 900 events/s and a one-second checkpoint, expect up to about 900 replays per partition per failover. Add whatever was still in progress.
   - So count velocity (how often a card is used) by authorisation ID. Add only if the ID is new. Keep the ID (TTL, time to live) longer than the longest feature window.
   - The decision store must keep the first score for each authorisation and ignore repeats.
5. **Plan for spare room.** Choose the number of lanes so each partition runs at about 60% of its new capacity at peak, or less. Then the 1.7 s burst delay becomes tens of milliseconds.
6. **Long-term capacity.**
   - Standard allows 32 partitions per event hub, fixed when you create it.
   - Premium allows up to 100 per event hub. You can add partitions but never remove them.
   - Learn warns that adding them changes which partition each key goes to.
   - So treat more partitions as a new hub with a planned switch-over, not a change in place.
7. **Guardrail.** Alert on p99 event age per partition and on lane queue length, not on consumer CPU.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Lanes in a partition | N times more parallel work. Order is kept per card. | You must track the low-water mark. Replays must be idempotent (safe to run twice). |
| More partitions | Easy to add consumers | You must change tier. Keys move, which breaks order during the switch. |
| Faster handler | Helps everything | Limited by how fast the feature store replies |

**Where this stops working:** some features need order across cards, such as merchant velocity (how fast one shop takes payments). A lane keyed by card cannot give that. That feature needs its own stream keyed by merchant. A very busy merchant then becomes the new single lane.

**Edge cases and exceptions:**

- **Changing N in a new release.** If the lane count changes while events are being processed, two lanes can handle one card at once. Then order is lost. Finish all work in the partition, checkpoint, then restart with the new N.
- **A slow outside call blocks one lane.** One card waiting on a 2 s timeout holds up every card in that lane. Set a timeout shorter than the scoring time budget. If it expires, use a default score and mark it as a default.
- **Ownership moves in the middle of a batch.** When a partition is moved to another instance, the old owner must stop handing out work. It must drop unfinished work and not checkpoint past it. Otherwise the new owner skips events.

#### Follow-up question and quick answer

> **Follow-up:** Why not save a separate checkpoint for each lane, so finished work is not replayed?
>
> **Quick answer:** The service holds one offset per partition per consumer group. So a checkpoint per lane means building your own offset store and your own restart code. The low-water mark replays at most about a second of events, and idempotent features make those replays harmless. Build your own store only if the replay cost is large enough to measure.

> 🔗 **Go deeper:** [Q67. Event Hubs consumers capped by 32 partitions](#sa-m02/h-q67-event-hubs-consumers-capped-by-32-partitions) · [Q65. Fraud workers at 92 percent utilisation and a 2-second queue](#perf-m02/h-q65-fraud-workers-at-92-percent-utilisation-and-a-2-second-queue) · [Consumers, consumer groups and offsets](#messaging-kafka/h-consumers-consumer-groups-and-offsets)

### Q262. Late mobile events stall flash-sale price windows

> **Scenario.** A marketplace works out sales speed per product (SKU) for changing prices, in Azure Stream Analytics with one-minute windows. During flash sales, events from phone apps arrive up to 90 seconds late. If late events are allowed five minutes, every price update is five minutes behind demand. If only five seconds, 12% of events are dropped or given new times, and sales speed is too low. Which time do you group by, how do you choose the allowed delay, and would you publish early results and correct them later?

> **The idea:** An event has two times: when it happened and when it arrived. Waiting for late events makes results more complete but slower.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** during a flash sale (a short, big discount), the marketplace sets prices from how fast each product sells each minute. Some phone apps send their "someone bought this" events up to a minute and a half late. If the system waits for late events, prices react five minutes late. If it does not wait, it counts too few sales and sets prices too low.

**The everyday analogy:** a cricket scorer must post the score at the end of each over (set of six balls). But some runs are confirmed later, after a video review.

- Post at once, and the board is wrong for a short time.
- Wait until every review is done, and the crowd looks at a board that does not change.
- A good scorer posts at once and corrects the score when the review is done.

Where the analogy breaks: a scorer knows exactly which balls are being reviewed. A stream processor never knows if more late events are still coming. It has to guess with a watermark (a marker saying "events up to this time have arrived").

#### Architectural answer

**1. Root cause / core challenge**

There are two clocks:

- **Event time:** when the shopper tapped buy. It is inside the event data.
- **Arrival time:** when Event Hubs received it (`EventEnqueuedUtcTime`).

Velocity (sales per minute) must be grouped into time windows by event time, using `TIMESTAMP BY`. Otherwise a phone that reconnects and uploads at once puts 90 seconds of purchases into one minute. That looks like a sudden peak that never happened.

The surprise is how Stream Analytics turns its tolerances (allowed lateness settings) into delay. Learn describes the rules:

- While events are arriving, the watermark is the largest event time seen minus the **out-of-order** tolerance.
- When an input partition has no events, the watermark is the estimated arrival time minus the **late-arrival** tolerance. So output waits that long.
- With many partitions, one is often quiet. So a five-minute tolerance becomes a five-minute delay.
- An event older than its arrival time minus the late-arrival tolerance is **dropped or adjusted**.
- Adjusted means given a new timestamp: its `System.Timestamp` changes, but the time inside the event does not.
- Stream Analytics sends windowed results **only when the window ends**. It does not support partial results. So one job cannot send a result early and correct it later.

The sums with a five-second tolerance:

- 12% of events are late.
- If they are adjusted, they move into a later one-minute window.
- The correct window is then 12% too low, and the next one is too high.
- A product selling 1,000 units a minute shows 880, then a false jump later.
- If they are dropped, they are lost completely.

**How to prove it:** chart the **Late Input Events**, **Out-of-Order Events** and **Watermark Delay** metrics. Also draw a histogram of `arrival − event time` by app version and network type.

**2. Production architectural fix**

1. **Choose the tolerance from real data, not a guess.** Measure how late events are.
   - Say 97% of events arrive within 20 s (illustrative), and the slowest reach 90 s.
   - Then a 20 s tolerance catches almost everything that matters.
   - It adds 20 s of delay, not five minutes.
2. **Use two outputs: provisional (early) and final.**
   - A fast job uses event time with the small tolerance. It writes `velocity_provisional` each minute.
   - A second job uses a wide tolerance (two minutes, more than the 90 s maximum). It writes `velocity_final`.
   - The pricing engine sets prices from the provisional figure.
   - It then applies the final figure as a correction. Limit the size of each step so prices do not keep jumping.
3. **Or move this stage to an engine that can update results.** Spark Structured Streaming or Flink can send a window early. It then sends corrected results until the watermark passes. This is cleaner when corrections are common. The cost is running a second engine.
4. **Fix the clocks you can.** Phone clocks are often wrong. Have the app send its own clock time when it uploads. Correct each event by `server receive time − client send time`.
5. **Partition by SKU (product code).** Then each window's state is in one partition, and `PARTITION BY PartitionId` keeps the job parallel.
6. **Guardrail.** Alert if the share of events later than the tolerance goes above an agreed level (for example 2%, illustrative). This catches a bad app release that sends events in batches.

```sql
-- shape only - check the current docs
SELECT SKU, COUNT(*) AS UnitsPerMin, System.Timestamp() AS WindowEnd
INTO velocityProvisional
FROM purchases PARTITION BY PartitionId
TIMESTAMP BY EventTimeUtc
GROUP BY PartitionId, SKU, TumblingWindow(minute, 1)
```

**3. Key trade-offs**

| Choice | Freshness | Accuracy | Cost |
|---|---|---|---|
| Arrival time | Seconds | False peaks when phones reconnect | Lowest |
| Event time, 5 s | About 5 s | 12% moved or lost | Low |
| Event time, 5 min | About 5 min | Almost complete | Prices are far behind demand |
| Provisional plus final | Seconds, corrected in about 2 min | Becomes correct | Two jobs, and correction logic |

**Where this stops working:** sometimes a price must be final when the customer sees it, for example a regulated price display. Then provisional figures cannot set it. You must either wait, or set prices from a slower, averaged signal.

**Edge cases and exceptions:**

- **Events from the future.** Learn fixes the early-arrival window at five minutes. So a phone with a fast clock has its events dropped. Correct the clock error on the client side, or these events disappear without any warning.
- **A product that rarely sells.** A product that sells once an hour has no window until a sale arrives. Its velocity looks like zero, not unknown. In the pricing engine, treat "no window" as missing data.
- **Replays after a failure.** A correction can arrive twice. Use SKU and window end as the key of the final output, and upsert (update or insert).

#### Follow-up question and quick answer

> **Follow-up:** Would substreams with `TIMESTAMP BY ... OVER` solve the slow phones?
>
> **Quick answer:** Substreams give each key its own watermark. This helps when senders' clocks differ. But Learn says the late-arrival tolerance then limits how far apart substreams can be, so very late uploads are still adjusted. It helps with wrong clocks, not with network delay. So you still need the provisional and final outputs.

> 🔗 **Go deeper:** [Q289. Kafka Streams windows on append time](#sa-m06/h-q289-kafka-streams-windows-on-append-time) · [4. POS events: Event Hubs to bronze, then a watermarked aggregate with restatement](#de-delta-streaming/h-4-pos-events-event-hubs-to-bronze-then-a-watermarked-aggregate-with-restatement)

### Q263. Trending hashtag state grows to 1.4 TB

> **Scenario.** A social network computes trending hashtags in Apache Flink using ten-minute sliding windows that move every ten seconds, so each event belongs to 60 windows. Stored state in RocksDB has grown to 1.4 TB. Checkpoints take four minutes and slow the job each time. On New Year's Eve the job falls seven minutes behind. How do you cut state and checkpoint cost, with smaller pre-totalled blocks, incremental checkpoints or approximate counting, and how much accuracy will you give up?

> **The idea:** Overlapping windows can count the same event many times. Store small totals and add them together instead.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a social network finds which hashtags are trending (popular right now). It counts the last ten minutes again every ten seconds. The stored counts have grown to 1.4 TB. Every safety copy (checkpoint) takes four minutes and slows the job. On New Year's Eve the job fell seven minutes behind. A "trending" list that is seven minutes old is not useful.

**The everyday analogy:** think of a hall where people count votes. Every vote is copied onto 60 overlapping count sheets, one for each ten-minute period it belongs to. The clerks spend all night copying.

- A better hall writes each vote on only one ten-second sheet.
- When a result is needed, it adds 60 small sheets together.

Where the analogy breaks: real votes must be counted exactly. A trending list only needs the top to be right. So you can also estimate the many rare hashtags that nobody will ever see.

#### Architectural answer

**1. Root cause / core challenge**

A ten-minute window that moves forward every ten seconds gives 600 / 10 = **60 overlapping windows**. The way the job is written decides what this costs:

- **A sliding `DataStream` window with a full window function** keeps every event in each window it belongs to. That is 60 copies.
- **With an incremental aggregate** (a running total), it keeps one total per hashtag per window. But every event still updates 60 totals. That is 60 state writes.
- **Slicing (also called panes)** stores one part-count per hashtag for each ten-second slice. So each event updates **one** slice. A window is the sum of 60 slices. Flink SQL's hopping windows (windows that move in steps) work this way, using window table-valued functions (the slicing design in FLINK-21054).

So say there are 1 million events a second on New Year's Eve (illustrative). The simple design does 60 million state updates a second. The sliced design does 1 million.

The second cost is **hashtag cardinality** (the number of different hashtags). Most hashtags appear once or twice. Yet each one holds state for ten minutes. These many rare ones, not the top 100, are most of the 1.4 TB.

The third cost is **checkpointing** (saving a copy of state so the job can restart).

- The Flink docs say incremental RocksDB checkpoints save only the changes since the last one. But they are **off by default**. (RocksDB is the local store Flink uses for state.)
- A full 1.4 TB copy each time explains the four minutes.
- Aligned barriers (markers that wait for all inputs) then block input during the checkpoint. This appears as backpressure (the source is slowed).
- Unaligned checkpoints move the barriers through faster. But the Flink docs warn they do not fix the cause of backpressure.

**How to prove it:**

- In the Flink UI checkpoint history, compare full size with checkpointed data size.
- Check the RocksDB state size for each operator (processing step).
- Count the different hashtags in each ten-minute window. Split them into those seen once and the rest.

**2. Production architectural fix**

1. **Turn on incremental checkpoints now** (`execution.checkpointing.incremental: true`).
   - Each checkpoint then uploads only new SST files (RocksDB data files), usually a small part of 1.4 TB.
   - For the barrier delay, consider unaligned checkpoints.
   - Also consider the changelog state backend. Flink says it reduces checkpoint time in exactly-once mode.
2. **Rewrite the job to add up slices.**
   - Move to a Flink SQL `HOP` window aggregation.
   - Or build it yourself. Count each hashtag in ten-second tumbling (non-overlapping) windows. A second operator keeps the last 60 slices per hashtag and adds them.
   - Each event then touches one slice.
3. **Split very busy keys.** On New Year's Eve one hashtag can carry a large share of traffic to one subtask (parallel worker). Use two-phase (local-global) aggregation: count in each subtask first, then add the results. Flink's table tuning docs describe this pattern for skew (uneven load).
4. **Reduce the rare hashtags with approximate counting.**
   - For each slice, keep a Count-Min sketch (a small fixed-size table that estimates counts) for all hashtags.
   - Also keep a top-K list (for example the top 1,000, illustrative).
   - If a hashtag outside the top-K suddenly grows, the sketch notices it and adds it to the list.
   - State then has a fixed size per slice. It no longer grows with the number of hashtags.
5. **Keep state for less time.** Use state TTL (time to live) or window clean-up. Delete slices quickly once they are older than the window plus the allowed lateness.
6. **Guardrail.** Alert when checkpoint duration passes a set share of the interval, and alert on event-time lag.

**What accuracy to give up:**

- A Count-Min sketch never counts too low. It can only count too high, by an amount set by its width (illustrative: within 0.1% of total traffic).
- For trending, that error matters only for hashtags near the cut-off.
- Agree a target with the product owner. For example, the top 50 must match an exact offline count, say, 98% of the time.
- Check this every night against a batch job.

**3. Key trade-offs**

| Fix | Gain | Cost |
|---|---|---|
| Incremental checkpoints | Checkpoint time falls a lot | Recovery reads many files. Shared files need clean-up. |
| Slicing | 60× fewer state writes | A rewrite. Late events for deleted slices need care. |
| Sketch plus top-K | State has a fixed size | Counts are too high near the cut-off |
| Local-global | Survives very busy hashtags | An extra operator and network step |

**Where this stops working:** the product may need exact counts per hashtag, for example to pay creators. Then estimates are not acceptable. You must size the exact state again. It is best on a backend such as ForSt, which keeps state in remote storage.

**Edge cases and exceptions:**

- **Late events for a deleted slice.** After a slice is added up and removed, a late event cannot be added. A Flink issue (FLINK-21305) reported this for cumulative windows. Set allowed lateness a little above your real worst delay, and count dropped events.
- **Spam peaks.** Bot accounts can push a hashtag into the top-K. Remove known bots before counting. Otherwise the sketch will correctly count spam and show it as trending.
- **Restoring after a rewrite.** A new operator layout cannot load the old state. Plan the switch: run both jobs, start the new one with empty state, and switch after one full window.

#### Follow-up question and quick answer

> **Follow-up:** Why not just move the window every 60 seconds instead of 10?
>
> **Quick answer:** Then each event is in 10 windows instead of 60. That saves six times the work for one config line. But the trending list then updates every 60 s, not every 10 s, and the product team may reject that. Slicing keeps the 10 s step at almost the cost of a tumbling window, so do slicing first.

> 🔗 **Go deeper:** [Q29. Celebrity post stalls one projector partition](#perf-m01/h-q29-celebrity-post-stalls-one-projector-partition) · [Structured Streaming: a table that never stops growing](#de-delta-streaming/h-structured-streaming-a-table-that-never-stops-growing)

### Q264. Unbatched tick publishing saturates the brokers

> **Scenario.** A trading firm publishes 1.2 million price messages a second to a Kafka cluster. Producer batching is in effect off, with the strongest confirmation setting, to keep publish delay low. Broker CPU is 80% and publish p99 is 45 ms. A test with a 5 ms linger (wait to fill a batch) halves broker load, but the trading programs will not accept the extra delay. Do you split speed-critical and analysis traffic into different topics or clusters, and how do you tune batching, compression and confirmations for each?

> **The idea:** A message broker works per request more than per byte. Sending messages in batches saves work but adds a short wait.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a trading firm sends over a million price updates (ticks) a second through its message system. It told the system to send each one at once and wait until it is safely copied. The servers (brokers) are now so busy that sending can take up to 45 ms in the slow cases. This hurts the trading programs that need prices fast. Waiting a few milliseconds to send messages in groups (batches) halves the load. But the trading programs will not accept that delay.

**The everyday analogy:** a city courier office sends every parcel on its own motorbike as soon as it arrives.

- The gates fill with bikes, and even urgent parcels wait to get out.
- A sensible office keeps a few fast bikes for urgent parcels.
- It sends everything else by van every few minutes.

Where the analogy breaks: a van saves fuel per parcel. A Kafka batch also compresses better, so it saves both trips and bytes.

#### Architectural answer

**1. Root cause / core challenge**

Broker CPU depends mostly on the number of **requests**, not bytes.

- With batching off (`linger.ms=0` and small `batch.size`), each send request holds only a few records.
- So 1.2 million messages a second becomes hundreds of thousands of requests a second.
- Each request costs network handling and a write to the log.
- With `acks=all`, the leader also waits for followers (copy brokers) to fetch the data before it replies.

Kafka itself has moved away from this. Since 4.0 the producer default for `linger.ms` (how long to wait to fill a batch) is 5 ms, not 0. `acks=all` and idempotence (no duplicates on retry) are on by default.

Now the queue maths:

- With one server, the average wait is about ρ / (1 − ρ) service times, where ρ is how busy it is.
- At 80% broker CPU that is **4** service times.
- At 40% it is about 0.67.
- So the 45 ms publish p99 is mostly requests waiting in a queue, not copying.

This gives the key point:

- The 5 ms linger test **halved broker load**.
- Suppose you use it only for the flows that can wait.
- Then the urgent flows run on brokers that are about 40% busy.
- Their queue delay could fall by more than the 5 ms you did not add to them.

The second point: `acks=all` waits for every in-sync replica (up-to-date copy). For **market data**, a lost tick is replaced by the next one a few microseconds later. Safe storage matters for orders and fills (completed trades), not for every tick.

**How to prove it:** check the broker metrics for request rate and request queue time. Check records per request (`records-per-request-avg` on the producer). Split publish latency by topic.

**2. Production architectural fix**

1. **Sort flows by who reads them.**
   - Execution algorithms (automated trading programs) need a small set of instruments within milliseconds.
   - Analytics, surveillance and storage need everything, complete, but can wait 50 ms.
2. **Use separate topics, and probably a separate cluster for the urgent path.** On a shared cluster, peaks in analytics still make urgent requests wait. Give the urgent topic its own brokers (or its own small cluster), sized to stay below 40% busy at peak.
3. **Set each class differently:**

| Setting | Latency-critical topic | Analytical topic |
|---|---|---|
| `linger.ms` | 0 | 10-20 (illustrative) |
| `batch.size` | Default | Larger, for example 256 KB |
| `compression.type` | none or lz4 | zstd or lz4 |
| `acks` | 1, after a risk decision | all |
| Partitions | Enough to spread load, no more | Sized for consumers |

   With `acks=1`, the leader replies when its own log has the record. If the leader fails before followers copy it, the last few ticks are lost. Agree this in writing with the trading desk and risk team. The next tick restores the latest price.

4. **Remember natural batching.** Even with `linger.ms=0`, records that arrive while a request is being sent join the next batch. Keep `max.in.flight.requests.per.connection` at the default of 5 with idempotence on. Then order is kept in each partition.
5. **Ask if Kafka is right for the fastest path.** The algorithms may need ticks in under a millisecond. Then Kafka on a shared network may be the wrong tool. A common design is a direct feed handler or multicast (one send to many receivers), with Kafka keeping the record. Measure before you decide.
6. **Guardrail.** Load-test at 1.5 times peak (illustrative). Alert on broker request queue time, not only CPU.

**3. Key trade-offs**

- **Separate cluster:** protects the urgent path. It costs more brokers, more operations work and a second upgrade plan.
- **Batching analytics flows:** halves broker load. It adds 10-20 ms to data that nobody trades on.
- **`acks=1` on ticks:** lower publish delay. You can lose a few ticks when the leader changes.
- **zstd:** the best compression. It uses more producer CPU than lz4, so test at peak.

**Where this stops working:** regulators may require a complete record of every tick as published, with no gaps. Then `acks=1` on the only copy is not enough. You publish ticks fast with `acks=1` and also record them with `acks=all`. You pay twice.

**Edge cases and exceptions:**

- **Very busy instruments.** When the market opens, a few instruments can carry most ticks. If they share one partition, that partition's leader is full while the cluster looks idle. Use the instrument as the key, and spread the top instruments across brokers.
- **Compression with tiny batches.** Compressing a batch of two ticks costs CPU and saves almost nothing. Compression helps only on the analytics topic, where batches are large.
- **Upgrading to Kafka 4.x clients.** Producers that never set `linger.ms` get 5 ms of linger without any warning. Set it clearly on the urgent producers before you upgrade.

#### Follow-up question and quick answer

> **Follow-up:** The trading desk asks for one cluster with "priority lanes". Can you do that?
>
> **Quick answer:** Kafka has client quotas, which limit noisy producers. It has no request priority. So urgent requests still wait behind analytics requests on the same broker threads. Quotas help, but only a separate set of brokers gives a reliable lane. Show the desk the p99 per topic before and after the split.

> 🔗 **Go deeper:** [Producers: keys, idempotence, batching and compression](#messaging-kafka/h-producers-keys-idempotence-batching-and-compression) · [acks and min.insync.replicas — the durability contract](#messaging-kafka/h-acks-and-min-insync-replicas-the-durability-contract) · [Q28. Day-trader streams of 400,000 events](#perf-m01/h-q28-day-trader-streams-of-400-000-events)

### Q265. Exactly-once mode halves clickstream throughput

> **Scenario.** A fashion shop's recommendation pipeline reads 300,000 click events a second, adds data and writes to a feature store. Turning on exactly-once transactions (each event counted once) in its Kafka-compatible pipeline halved throughput. End-to-end delay rose from 2 to 9 seconds at sale peaks. The data team says duplicates would spoil recommendations. Is exactly-once worth this cost, or do you make the final store safe against repeats? How do you prove the duplicate rate does no harm?

> **The idea:** Exactly-once transactions cost speed. A store that safely ignores repeats can give the same result more cheaply.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a fashion shop sends every click to the system that recommends clothes. The data team turned on a strict "process every click exactly once" mode. The pipeline then handled half as many clicks. During sales it went from two seconds behind to nine. The team fears that without this mode, duplicate clicks would change what shoppers see.

**The everyday analogy:** think of a desk that records wedding gift envelopes.

- A supervisor must sign each envelope before the next one is opened.
- Nothing is ever recorded twice, but the queue of guests goes out of the hall.
- A better desk records envelopes quickly. At the end it checks that no envelope number appears twice.

Where the analogy breaks: the envelopes have numbers on them. Clicks have an ID only if the app adds one. So the cheap check needs a unique event ID that you may not have yet.

#### Architectural answer

**1. Root cause / core challenge**

Kafka transactions give exactly-once **inside Kafka**. Reading input, writing output topics and saving offsets happen together, all or nothing. They have costs:

- Each batch starts and commits a transaction. A commit marker is written to every partition used.
- Consumers with `isolation.level=read_committed` cannot read past the oldest open transaction. So the total delay includes the whole transaction time.
- To get speed back, teams make transactions longer, which raises delay. That explains the jump from 2 to 9 s.

The point people miss: the sink (final destination) is a **feature store**, not a Kafka topic. Kafka transactions do not cover writes to an outside store. The pipeline writes features and then commits.

A crash between the two still replays and writes again. So the team may be losing half its throughput for a guarantee that **stops one step before** the place where duplicates would matter.

The numbers for at-least-once (every event processed, sometimes twice):

- 300,000 events/s is about 26 billion a day.
- Duplicates appear only after a failure or rebalance (partitions moving between consumers).
- They are roughly the events since the last commit.
- With a 5 s commit interval (illustrative), one crash replays about 1.5 million events.
- That is **about 0.006%** of a day.
- Even ten incidents a day would stay well under 0.1%.

Also check the platform. On the Kafka endpoint of Event Hubs, Learn lists Kafka transactions as **public preview**, in Premium and Dedicated only.

**How to prove it:** for each hour, count the different event IDs and the total events in the sink. Compare any extra events with consumer group rebalances.

**2. Production architectural fix**

1. **Give every event a fixed ID where it starts.** The app or edge collector adds a unique ID once. Without it, nothing later can remove duplicates.
2. **Make the sink safe for repeats.**
   - Write features as upserts (update or insert), with a key of entity plus feature (for example `user:123/viewed_last_hour`).
   - For counts, calculate totals for event-time windows from events with duplicates removed.
   - Then a replay calculates the same value again. It does not add to it.
3. **Remove duplicates cheaply in the stream.** Keep the event IDs seen in a limited time window (for example ten minutes, illustrative) in operator state, and drop repeats. Replays after a crash fall inside that window.
4. **Turn transactions off on the main path.** Use the idempotent producer (on by default) and at-least-once commits. Capacity goes back to about 600,000 events/s and delay to about 2 s.
5. **Keep exactly-once where money is.** One branch of the pipeline may write orders or credits to Kafka topics. Transactions are worth it there.
6. **Prove the duplicate rate does no harm.**
   - Measure: the ratio of different IDs to total events, daily, per feature.
   - Test: replay a day of clicks offline and add duplicates at 10 times the measured rate. Compare offline ranking metrics (for example NDCG or predicted click-through) with the clean run.
   - Set a pass level with the data team. For example, "no measurable change at 10 times the normal duplicate rate" (illustrative). If it passes, the argument is over.

**3. Key trade-offs**

| Approach | Throughput | Latency | Guarantee |
|---|---|---|---|
| Kafka transactions | About half | 9 s at peak | Exactly-once into Kafka topics only |
| Idempotent sink | Full | About 2 s | Same effect as once, if IDs do not change |
| Plain at-least-once | Full | About 2 s | A few duplicates that you can measure |

**Where this stops working:** some feature stores can only add to a number. They have no upsert or conditional write. Then replays add to counters, and the sink cannot be made safe for repeats.

You must then keep transactions, with a transactional outbox (a saved list of messages to send) into Kafka, or change the store.

**Edge cases and exceptions:**

- **Retries that change the ID.** If the mobile SDK makes a new ID on every resend, the check sees two different events. Create the ID when the click happens, not when it is sent.
- **Duplicate check state lost in a new release.** A job restarted from empty forgets the IDs it saw and lets replays through. Restore this state from a savepoint, or make the replay window it covers wider.
- **Bots.** Clicks that look like duplicates may be real repeated clicks by a bot. Remove duplicates by ID, not by content. Filter bots separately.

#### Follow-up question and quick answer

> **Follow-up:** The data team says "even 0.01% duplicates is wrong data". How do you reply?
>
> **Quick answer:** Agree that it is wrong. Then show it is smaller than the errors they already accept: bot traffic, ad blockers and lost mobile events usually change counts by much more. Put the measured duplicate rate on the same chart as those. Then fix it properly with IDs and upserts, which removes duplicates without losing throughput.

> 🔗 **Go deeper:** [Transactions — exactly-once, but only inside Kafka](#messaging-kafka/h-transactions-exactly-once-but-only-inside-kafka) · [Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version)

### Q266. No freshness SLO across 140 streaming teams

> **Scenario.** A banking group's 140 teams share Event Hubs for payments, fraud and customer alerts. Each team measures lag differently: in messages, offsets or not at all. The last three old-data incidents were reported by customers before any alert. The regulator now asks for proof that fraud signals reach decisions within agreed times. Which freshness measure becomes the company standard (SLI), how do you measure event age from start to end? Who owns lag on a shared stream?

> **The idea:** The same number of waiting messages means different delays on different streams. Measure lag in time.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a banking group has 140 teams sharing one event streaming platform for payments, fraud checks and customer messages. Each team measures "how far behind" in a different way, or not at all. So the last three times data was out of date, customers noticed before any alarm did. The regulator now wants proof that fraud signals reach decisions within agreed times. Today nobody can show it.

**The everyday analogy:** a train station that says "four trains are waiting outside the platform" tells passengers almost nothing.

- Four trains on a busy city line is two minutes.
- Four trains on a small country line is two hours.
- Passengers care about minutes late. So punctuality is measured in minutes against the timetable.

Where the analogy breaks: trains have a printed timetable. Events have a "when it happened" time only if the producer (sender) adds one. So the first job is to make every producer add it.

#### Architectural answer

**1. Root cause / core challenge**

Lag counted in messages or offsets **depends on the rate**.

- 10,000 messages behind is half a second on a stream doing 20,000 events/s.
- It is ten minutes on a stream doing 16/s.

One alert limit cannot be right for both. So teams either set none, or set alerts that fire all the time and get switched off. Even worse, a consumer (reader) that has **stopped** on a quiet stream shows almost no lag. That is how customers notice before the alerts.

The business promise is about **age**: how old is the event when a decision uses it? So the company-wide SLI (service level indicator, the measure you track) is:

> Proportion of events whose age at the point of use, `decision time − event time`, is within the stream's agreed threshold.

For the fraud flow that might be "99.5% of authorisation events scored within 2 s of the card tap" (illustrative). Three more signals show where the problem is:

- **Publish delay:** `EnqueuedTime − event time`. The producer owns it.
- **Backlog age:** the newest event waiting on a partition compared with the one being processed. The consumer owns it.
- **Heartbeat age:** for quiet streams. It is the age of the newest test heartbeat each consumer group has seen.

**How to prove the gap today:** replay the timelines of the three incidents against these signals. If backlog age would have passed the limit minutes before the first customer complaint, it is the right SLI.

**2. Production architectural fix**

```mermaid
flowchart LR
  PR["Producer<br/>stamps event time"] --> EH["Event Hubs<br/>adds enqueued time"]
  HB["Platform heartbeat<br/>every 10 s per partition"] --> EH
  EH --> CG["Consumer group<br/>one owning team"]
  CG --> DE["Fraud decision"]
  CG --> M["Age histograms<br/>Azure Monitor"]
  DE --> M
  M --> R["SLO report<br/>for the regulator"]
```

1. **Use one standard for time.**
   - Every producer adds an event time, using the CloudEvents `time` attribute as the header rule, plus trace context (IDs that link one request across services).
   - The platform's producer library does this by default. A team can opt out only with an approved exception.
2. **Add measurement in one library, not 140.**
   - The consumer library records histograms (counts by range, not a log for each event). It records age at decision and backlog age per stream, consumer group and partition.
   - In .NET, `EventProcessorClient` can track the details of the last enqueued event per partition. This gives backlog age without extra calls (shape only - check the current docs).
   - At, say, 50,000 events/s, a log per event would be over 4 billion rows a day. Histograms are a few hundred time series.
3. **Publish heartbeats.** The platform writes a test event to every partition every 10 s (illustrative). If a consumer of a quiet stream stops, heartbeat age rises even with no business traffic.
4. **Give every part of a shared stream an owner:**
   - The **producer team** owns publish delay and the event contract (the agreed format).
   - The **platform team** owns namespace capacity (throughput or processing units, throttling) and the measurement library.
   - Each **consumer group belongs to one team**. That team owns its backlog and its age SLO (service level objective, the target).
   - No consumer group is created without an owner tag and a stated limit. The onboarding pipeline rejects it.
5. **Alert on burn rate,** not on single misses. The error budget is the amount of failure the SLO allows. Page when the fraud SLO's budget is used up fast over 5 minutes and 1 hour together.
6. **Give the regulator evidence.** Send a monthly report for each regulated flow: SLI against limit, every miss with its incident number and length, and how it is measured. Keep the summary data for as long as your record-keeping policy says.

**How to make it stick across the company:**

- **Who decides:** the operational resilience committee approves limits for regulated flows. The architecture board owns the standard. The platform team builds the standard, easy way to do it.
- **Rollout:**
  - Phase 1: fraud and payments (about 20 teams, one quarter).
  - Phase 2: customer notifications.
  - Phase 3: the rest.
  - Teams that use the library get onboarding and alerting free. Teams that do not must show the same evidence another way.
- **Success measures:**
  - Share of consumer groups with an SLI (target 100% of regulated flows in phase 1).
  - Share of stale-data incidents found by an alert before any customer report (target 90%, illustrative).
  - Time to detect.
- **Cost:** the platform pays for the library and dashboards. The cost of monitoring data is shown to each team as cost per monitored stream.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Age-based SLI | Means the same on all streams | Producer clocks must be trustworthy |
| Shared library | Same maths everywhere | The platform owns a critical dependency |
| Heartbeats | Finds silent stops | Extra events. Consumers must ignore them. |
| Consumer-owned lag | Clear ownership | Lag caused by the producer must be separated |

**Where this stops working:** some events have no trustworthy start time, such as files from an old batch system or partner feeds. Age can then only start when the event is received by the stream. For these, the SLO must say "from receipt". The regulator must be told which flows are measured that way.

**Edge cases and exceptions:**

- **Ages below zero.** A producer with a fast clock makes events look younger than zero. Set them to zero, count how many, and alert the producer team when the count rises.
- **Replays and backfills (loading old data).** Processing last week's data again makes every event days old and uses up the budget. Mark replayed events as backfill and leave them out of the valid event count.
- **One consumer group, two jobs.** If a team uses one consumer group for both fraud scoring and reporting, its SLO is unclear. Split it into two consumer groups, within the tier's limit per hub.

#### Follow-up question and quick answer

> **Follow-up:** Why not use the namespace metrics in Azure Monitor and save building a library?
>
> **Quick answer:** Namespace metrics describe the broker: messages in and out, throttled requests, errors. They do not say how old an event is when a team's decision uses it. That is what the regulator asks. Use them for the platform team's own SLO, and use the library for consumers.

> 🔗 **Go deeper:** [SLI design: good events over valid events](#sre-slos/h-sli-design-good-events-over-valid-events) · [Q67. Eleven minutes of consumer lag nobody pushed back on](#perf-m02/h-q67-eleven-minutes-of-consumer-lag-nobody-pushed-back-on) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

### Q267. Cross-cloud topic mirroring lags 40 seconds

> **Scenario.** After a merger, a social media group runs a 600-broker Kafka system of its own on another cloud, and Event Hubs on Azure. Topics are copied both ways so that feed ranking on each side sees all user activity. But copying adds 40 seconds of delay at peak and doubles traffic cost between clouds. Ranking needs events within ten seconds. Do you move to one platform, copy only the topics each side really uses, or move consumers to the data? How do you build the business case?

> **The idea:** Copying every topic between clouds costs time and money. Copy only what the other side really reads.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** two social media businesses merged. One runs a very large event platform that it manages itself on another cloud. The other runs Event Hubs on Azure. Every engagement event (likes, views, shares) is copied both ways, so both feed ranking systems see everything. But at peak the copy arrives 40 seconds late. It also doubles the bill for data leaving each cloud. Ranking needs events within ten seconds. So feeds are ranked with old signals.

**The everyday analogy:** two newspaper offices in different cities fax every page they write to each other all day, so both can write the front page.

- The fax line is full of sports results that nobody in the other city reads.
- So the front-page story arrives late.
- A smarter office sends only the pages the other office asked for, or a one-page summary instead of all the notes.

Where the analogy breaks: fax lines cost the same both ways. Cloud egress (data leaving a cloud) is billed by the side the data leaves. So each direction has its own price and its own owner.

#### Architectural answer

**1. Root cause / core challenge**

Mirroring (copying topics to another cluster) with MirrorMaker 2 (MM2) is a consumer on one side and a producer on the other. Learn documents MM2 between Kafka and Event Hubs, in both directions. Three things cause its lag:

- **Volume:** every byte of every mirrored topic leaves one cloud. Mirroring both ways means each side's whole stream does. If engagement traffic is 2 GB/s per side (illustrative), that is about 170 TB a day in each direction.
- **Parallelism:** MM2 runs a fixed number of tasks. Each round trip on the link takes tens of milliseconds. At peak, too few tasks cannot keep up. Lag builds and then clears after the peak. That is the 40 s.
- **Lost compression:** Learn's Kafka notes for Event Hubs say compression is supported only in Premium and Dedicated, and only gzip. So records mirrored into a Standard namespace travel and arrive uncompressed (check the current docs).

The design question is not "how do we mirror faster". It is **"which bytes does each side actually need?"** Ranking on each side needs engagement **signals** (totals) per post and per user, not every raw event.

**How to prove it:** measure MM2 copy delay and bytes for each topic. Join this to a list of consumers: which consumer groups on the other side read each mirrored topic. A topic with no reader on the other side is only cost.

**2. Production architectural fix**

```mermaid
flowchart LR
  subgraph A["Other cloud"]
    KA["Kafka estate"] --> AG1["Engagement aggregator"]
  end
  subgraph B["Azure"]
    EH["Event Hubs"] --> AG2["Engagement aggregator"]
  end
  AG1 -->|"features every second"| EH
  AG2 -->|"features every second"| KA
  KA -.->|"mirror only consumed topics"| EH
```

1. **Mirror only what is read (weeks).**
   - Use the consumer list to mirror only topics that have a reader on the other side.
   - Many companies find a large share have none. Assume 30% are needed (illustrative). That cuts mirrored bytes by about 70%.
   - Raise the MM2 task count.
   - Turn on producer compression where the target supports it.
   - Run MM2 near the target cluster. The producer side is sensitive to delay, so it should be local.
2. **Do the calculation next to the data (one quarter).**
   - Run an engagement aggregator next to each source. Every second it turns raw likes, views and shares into counters per post and per user.
   - Send these features across, not the raw events.
   - If a post's 1,000 events a second become one feature update a second, bytes fall by several powers of ten.
   - Lag falls to the counting interval plus one round trip. That is well under ten seconds.
3. **Decide on merging platforms separately, with its own business case (a year or more).**
   - Merging 600 brokers is a migration programme with its own risk.
   - If the target is Event Hubs, check that it fits first. Dedicated allows 1,024 partitions per event hub and 2,000 per capacity unit. Kafka transactions there are in preview, and compression is gzip only.
   - A 10 s ranking need should not force a move of several years when steps 1 and 2 already meet it.

**Building the business case** (for the CFO and the group architecture board):

| Line | Today | Filtered mirror | Features, not events | Consolidate |
|---|---|---|---|---|
| Inter-cloud egress | 2× baseline | About 0.6× | Small | Near zero |
| Freshness | 40 s | Under 10 s, if tuned | Seconds | Seconds |
| One-off cost | None | Low | Medium | High |
| Risk | Same as now | Low | Medium | High |

Show it as **cost per million engagement events delivered to ranking**. Value freshness with an A/B test: rank one group of users on 40 s signals and another on 5 s, and measure engagement. That number turns "faster is nicer" into money.

**3. Key trade-offs**

- **Filtering:** cheap and quick. But each new consumer on the other side must ask to add a topic, or it gets nothing and no error.
- **Features, not events:** the biggest saving. But the other side no longer has raw events for one-off analysis. Send raw data in compressed files every hour for that.
- **Consolidation:** ends the problem. But new feature work stops during the migration, and all the risk moves to one platform.

**Where this stops working:** ranking models on each side may need the order of single events, such as the exact order of a user's last 50 actions. Totals lose that information. Then mirror per-user event streams only for active users, or move ranking for those users to the side where their events arrive.

**Edge cases and exceptions:**

- **Topic loops.** Two-way mirroring can copy a mirrored topic back again. By default MM2 adds the source cluster's name to the front of copied topic names. Never set "mirror everything" with renaming turned off.
- **Consumer offsets after failover.** Offsets differ between clusters. MM2's checkpoint connector translates consumer group offsets. But run a failover drill before you rely on it for anything except ranking.
- **Viral peaks on one side.** A celebrity post can cause a peak in one side's feature stream. Limit feature updates per post per second. The other side only needs the latest count.

#### Follow-up question and quick answer

> **Follow-up:** Who pays for the egress, and how do you stop each side reducing only its own bill?
>
> **Quick answer:** Charge egress to the team that reads the data, not to the cloud it leaves, through FinOps showback (showing each team its cost). Then a team that asks for a mirrored topic sees its monthly cost and has a reason to ask for features instead. Review the list of mirrored topics every quarter in the architecture forum.

> 🔗 **Go deeper:** [Q8. Shard directory bottleneck after a cross-cloud merger](#perf-m01/h-q8-shard-directory-bottleneck-after-a-cross-cloud-merger) · [Q294. Event Hubs, Confluent Cloud or AKS for 400 MB/s](#sa-m06/h-q294-event-hubs-confluent-cloud-or-aks-for-400-mb-s) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q268. Four stream engines with ninefold cost spread

> **Scenario.** A retail group's 30 brands process order, stock and click events on four different engines. These are Stream Analytics, Flink on AKS, Spark Structured Streaming and Functions triggered by Event Hubs. Cost per million events differs nine times between brands. Two brands missed real-time stock updates last Black Friday. The platform team wants one standard engine. How do you compare the engines fairly on throughput, delay and cost at peak? How do you move over without risking the next peak?

> **The idea:** A large cost difference often comes from how an engine is used, not the engine. Compare them with the same test work.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** a retail group has 30 brands. Each picked its own tool to process live orders, stock and clicks, and they ended up with four different tools. Some brands pay nine times more per million events than others. Two brands could not update stock in real time on Black Friday, so shoppers saw items that were already sold out. The platform team wants one standard tool, without breaking the next peak.

**The everyday analogy:** a group of 30 hotels uses four different laundry systems.

- Some send all washing out.
- Some own big machines that are idle most of the week.
- Two ran out of clean towels on the busiest weekend.

Comparing only the monthly bill is unfair. The fair test is cost per clean towel on the busiest weekend, with the same towels. Where the analogy breaks: washing machines do not care what is in the load.

Stream engines behave very differently on simple filtering and on windowed joins. So you test each type of work separately.

#### Architectural answer

**1. Root cause / core challenge**

A ninefold cost difference is rarely caused by the engine. The usual causes are:

- **Low use:** a brand sized for Black Friday, running all year at 5% average use, pays for peak every hour.
- **Price per run at high volume:** a Functions app started for each small batch pays for every run. A long-running engine does not.
- **Too much capacity in self-managed clusters:** Flink on AKS with node pools that nobody scales down. Note that Flink on HDInsight on AKS was retired on 31 January 2025. So Flink on AKS today means running it yourself with an operator (software that manages it in Kubernetes).

The two missed stock updates are probably not caused by the engine either. First check partition count against consumers, throttling at the sink (destination) and very busy keys.

So a fair comparison keeps **workload, data and sink the same** and measures at **peak**, not on a quiet Tuesday.

**How to prove it:** for each brand, split cost per million events into compute at peak, compute off peak, and operations hours. The difference usually becomes small once you separate out idle time off peak.

**2. Production architectural fix**

1. **Define three test workloads** that cover everything the brands do:
   - (a) simple enrich and route (clickstream)
   - (b) totals per key in time windows (stock level per SKU per store)
   - (c) joining a stream to a table, with late data (orders against reservations)
2. **Test each engine on each workload.** Use the same Event Hubs input, partition count, payload and sink. Run at last Black Friday's peak times 1.5 (illustrative), for two hours. Record:
   - the highest rate (events/s) it can hold with p99 end-to-end delay under target (for example 5 s for stock, illustrative);
   - the **catch-up rate** after a 10-minute backlog, which decides if a short problem becomes a missed update;
   - the recovery time after losing a node;
   - the cost per million events at peak and averaged over a month, including idle time and operations time.
3. **Standardise on a short list, not one engine.** A typical result:
   - one **default** for pipelines that keep state (whichever wins workloads b and c at your scale);
   - **Stream Analytics** allowed for simple SQL alerting. It is cheap to run and needs no cluster. (Learn suggests about 7 MB/s of input per streaming unit as a starting size.)
   - **Functions** allowed only for simple actions on one event at a time, with no state, at moderate rates.
4. **Fix low use at the same time.** Scale down off peak, automatically or on a schedule. Scale up before known peaks. Much of the ninefold gap closes here, with any engine.
5. **Migrate without putting the peak at risk:**
   - Stop streaming changes from about six weeks before Black Friday (illustrative).
   - Move brands one at a time between January and August.
   - The new pipeline reads with its **own consumer group** on the same hub (check the tier's limit of consumer groups per hub). It writes to a shadow sink (a test copy).
   - Compare results for two weeks. Stock counts per SKU per minute must match within an agreed limit.
   - Switch over. Keep the old job stopped but ready to deploy until after the peak.
   - Practise the peak on the new engine with test load before the change freeze.

**How to make it stick:** the platform engineering board owns the short list. FinOps publishes cost per million events per brand each month. Success means a cost difference under 2× (illustrative), no missed real-time stock updates at peak, and fewer engines for on-call staff to support.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One engine | One set of skills, one on-call rota | Poor fit for some work. One engine failure hits all brands. |
| Small menu | Right fit for each type of work | Two or three sets of skills to keep |
| Managed (Stream Analytics) | No cluster to run | Less control over state and lateness |
| Self-managed Flink | Most control, lowest latency | You own upgrades, checkpoints and the operator |

**Where this stops working:** brands may share almost nothing: different event formats, different speed needs, separate profit and loss. Then a central standard costs more to migrate than it saves. In that case standardise the **contracts** (event format, freshness SLI, cost reporting) and let brands choose within them.

**Edge cases and exceptions:**

- **Test with full state.** In its first hour a windowed job has empty state and looks fast. Run long enough for state to reach its normal size before you measure.
- **Shadow consumers double the read traffic.** A second consumer group reads every event again. On Standard this counts against outgoing throughput units. Plan capacity for the period when both run.
- **Different behaviour, different numbers.** Engines treat late events differently. So a "mismatch" may be an error in the old engine. Agree the correct answer from a batch recount before you blame the new engine.

#### Follow-up question and quick answer

> **Follow-up:** A brand on Functions says its cost is lowest, so why move it?
>
> **Quick answer:** Do not move it, if its work has no state and its peak delay met the target. The list allows Functions for exactly that. Move it only if it builds windowed totals by hand in a database. This usually shows as the sink being the busiest part at peak.

> 🔗 **Go deeper:** [Q17. Event Hubs lag with a flat instance count](#sa-m01/h-q17-event-hubs-lag-with-a-flat-instance-count) · [How the bake-off was run](#de-warehouse-showdown/h-how-the-bake-off-was-run)

### Q269. Auto-inflate ceiling throttles viral event ingress

> **Scenario.** A social app sends likes, views and shares to a Standard-tier Event Hubs namespace with auto-inflate (automatic growth) limited to 20 throughput units. During a viral live event, incoming traffic hits the limit. Senders get "server busy" errors, and their retries add 30% more traffic, so like and view counts fall 12 minutes behind. Also, auto-inflate never shrank after last month's jump. How do you plan intake capacity, choose between a higher limit, another tier or sampling near the user, and stop retries making the overload worse?

> **The idea:** A stream service limits both bytes and number of events. Many tiny events reach the count limit first.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a social app sends every like, view and share to a streaming service that has a capacity limit. During a live event that spread fast, traffic hit the limit and the service started refusing events. The apps retried, which added even more traffic, so like counts fell 12 minutes behind. The capacity then stayed at its peak size for a month, and the bill showed it.

**The everyday analogy:** a concert hall has 20 entry gates.

- When the crowd is more than the gates can pass, fans who are turned away join the queue again at once.
- So the queue grows faster than the crowd.
- The hall could open more gates, let groups in on one ticket, or turn away people without tickets.

Where the analogy breaks: fans who are turned away go home in the end. Apps that retry never get tired unless you tell them to stop. So you must design how they give up.

#### Architectural answer

**1. Root cause / core challenge**

On the Standard tier, one throughput unit (TU, a unit of bought capacity) allows incoming data of **1 MB/s or 1,000 events/s, whichever comes first**. Twenty TUs give 20 MB/s or **20,000 events/s**. Likes and views are tiny.

So the **event count** limit is reached long before the byte limit. Above it, Learn says incoming requests are throttled (refused) with a `ServiceBusy` failure.

Then three things made it worse:

- **Retries add load.** The SDK's retry policy retries refused requests. If the app also retries, the two multiply. With 30% extra traffic, the load sent is 1.3 times real demand. All of it competes for the same 20,000 events/s.
- **The backlog maths.** Say demand was 24,000 events/s for 40 minutes (illustrative).
  - The shortfall is 4,000 × 2,400 = 9.6 million events waiting in app buffers.
  - When demand falls to 12,000/s, the spare 8,000/s clears them in 20 minutes.
  - So counters stay behind long after the peak.
- **No scale-down.** Learn says auto-inflate (automatic adding of TUs) **doesn't automatically scale down**. You have paid for 20 TUs every hour since last month's peak.

**How to prove it:** check the namespace's `ThrottledRequests`, `IncomingMessages` and `IncomingBytes` per minute, plus retry counts on the client side. If messages per second stay flat at about 20,000 while throttles rise, you are at the limit. If retries rise faster than users, retries are adding the load.

**2. Production architectural fix**

1. **Today:** raise the auto-inflate limit to **40 TUs**, the Standard maximum. That gives 40,000 events/s. It is the last easy step on this tier.
2. **Add up at the edge. Do not sample likes.**
   - Views and likes are counts. The collector API holds them for one second.
   - It then sends "post 123: +412 views, +37 likes" instead of 449 events.
   - For a viral post, that is several hundred times fewer events, and nothing is lost.
   - Sample (keep only some of) signals used only for analytics, for example view-duration pings. Never sample actions that users expect to see counted.
3. **Fix retries:**
   - Retry in one layer only: the SDK's, with exponential backoff (waits that double) and jitter (a random part). Remove retry loops in the app.
   - Set a **retry budget**: retries may be at most, say, 10% of requests per client (illustrative). Above that, drop the event or set it aside.
   - **Drop by priority** in the producer's limited buffer: keep shares, then likes. Drop view pings first.
4. **Plan incoming capacity.** Take normal events/s after adding up at the edge. Multiply by the largest viral peak factor seen. Multiply by 1.5 for spare room (illustrative). If the result is over 40,000 events/s, Standard cannot hold it.
5. **Then change tier, if needed.**
   - Premium is sized in processing units (PUs), from 1 to 16. It has no event-rate limit per unit.
   - Learn's rough guide is about 5-10 MB/s incoming per PU.
   - Auto-inflate is only on Standard. On Premium you set PUs yourself or script the change.
6. **Scale down on purpose.** A scheduled job (Azure Automation or a pipeline) sets TUs back to normal at night when traffic has been low for some hours. It also scales up before **known** live events.
7. **Do not use post ID as the key for views.** A viral post on one partition is limited to about 1 MB/s. Spread raw events and add them up later.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Ceiling to 40 TUs | Twice the spare room, today | You pay for what you use. Hard limit at 40. |
| Edge aggregation | Hundreds of times fewer events | The collector holds state. Up to 1 s more delay. |
| Sampling | Less volume | Users see wrong numbers. Use for analytics only. |
| Premium | Higher limit, isolation | No auto-inflate. Higher base cost. |

**Where this stops working:** the product may need every single event later, for example to detect fraud on each ad view. Then adding up at the edge removes what fraud detection needs. The raw stream must then be sized for peak on Premium or Dedicated. The adding up happens after the hub.

**Edge cases and exceptions:**

- **Scale-down during a surprise peak.** A nightly scale-down script can run just as a new viral event starts. Make it check the last 15 minutes of traffic before it reduces.
- **Edge collector restarts.** A crash loses the one second of counts it was holding. That is acceptable for views. For likes, write the user's action to the database first and count from there.
- **Clients that ignore backoff.** Old app versions that retry too hard keep sending. Have the collector send back a "slow down" hint. Retire versions that ignore it.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set auto-inflate to 40 and leave it?
>
> **Quick answer:** That only doubles capacity, and one more viral event will use it up. It also never scales back down, so the bill only goes up. Adding up at the edge removes most events for good, and the retry budget stops overload from multiplying. Then 40 TUs is spare room, not the whole plan.

> 🔗 **Go deeper:** [Q76. Hidden SDK retries turn throttling into 28-second checkouts](#perf-m02/h-q76-hidden-sdk-retries-turn-throttling-into-28-second-checkouts) · [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions)

> **Mini-challenge:** A social app sends "view" events of about 150 bytes each to a Standard-tier event hub with 32 partitions. Auto-inflate is limited to 12 throughput units (TUs). During a live final, views reach 16,000 a second for 30 minutes. Counts fall behind and producers log `ServiceBusy` errors. The on-call engineer wants to double the consumers from 32 instances to 64. Predict what that changes. How long do the counts stay behind after views drop to 8,000 a second? What would you do instead?

<details><summary>Answer</summary>

It changes almost nothing.

- Check both TU limits. 16,000 × 150 bytes is 2.4 MB/s, far below the 12 MB/s limit.
- But 12 TUs accept only 12,000 events a second. So the **event count** is the limit, and 4,000 events a second are refused ([Q269](#perf-m06/h-q269-auto-inflate-ceiling-throttles-viral-event-ingress)).
- The problem is on the incoming side, not with consumers.
- Also, a consumer group cannot use more instances than partitions. So the extra 32 do nothing ([Q261](#perf-m06/h-q261-per-card-ordering-caps-fraud-stream-parallelism)).

The backlog:

- 4,000 × 1,800 s = 7.2 million events waiting in producers' buffers and retries.
- When views fall to 8,000 a second, 4,000 a second is spare.
- 7.2 million ÷ 4,000 = 1,800 s. That is **another 30 minutes**, or longer if app retries add more load.

The fix:

- Raise the limit before known events. Standard stops at 40 TUs, and auto-inflate never scales down by itself.
- At the edge, add views into counts per post each second.
- Keep one retry layer with backoff.

</details>

## Batch, analytics and warehouse performance (Q270–Q278)

### Q270. Month-end accrual breaks a 3.5-hour window

> **Scenario.** A retail bank's end-of-day run adds interest and general-ledger entries for 40 million accounts on Azure Databricks within a 3.5-hour window. Normal days take three hours. Month-end volumes are three times higher, and the run took five hours, so statements were late. The run is 14 steps one after another. Four of them share no inputs, and one checking step re-reads the whole ledger history every night. Where is the critical path (the longest chain of steps), and what do you change so the year-end run fits?

> **The idea:** Total run time has a fixed part and a part that grows with data. Only the longest chain of steps decides when it ends.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every night a bank calculates the interest on 40 million accounts and posts it to its accounts book (ledger). The job must finish in three and a half hours so statements go out on time. Normal nights take three hours. At month-end there is three times as much work, the job took five hours, and statements were late. Year-end will be even bigger.

**The everyday analogy:** a wedding cook's kitchen does 14 jobs strictly one after another: chop, then marinate, then fry the starters, then bake the bread, then serve.

- Four of those jobs do not need each other at all. But the bread still waits for the starters.
- Also, every night one cook counts again every plate the business has ever served before signing off.

Where the analogy breaks: a kitchen can hire more cooks for the big night. Some bank steps cannot be split, because each account's balance depends on the step before. So more workers only help the steps that are truly independent.

#### Architectural answer

**1. Root cause / core challenge**

Fit a simple model to the two runs: run time = fixed part F + volume part V × load.

- Normal night: F + V = 3 h.
- Month-end: F + 3V = 5 h.
- So V = **1 h** and F = **2 h**.
- Only one third of a normal night grows with volume. Two hours are fixed.

The fixed part is the real problem. It comes from three places:

- **Steps in a chain.** Fourteen steps run one after another, so the run time is all of them added up. Four steps share no inputs. They should not be on the critical path (the longest chain of dependent steps), but in practice they are.
- **Reading history again.** The reconciliation (check that totals match) reads the full ledger history again. It grows every night with **history**, not with the day's volume. This slowly growing cost will keep using up the window, even on quiet days.
- **Cost per step:** starting clusters, writing temporary tables, small files.

At year-end, say volume is four times normal, plus adding interest to balances once a year (illustrative). Then 2 + 4 × 1 = **6 h**, which is 2.5 h too long. Adding nodes reduces only V. It hardly changes F.

**How to prove it:** from the job's run history, draw last month-end as a Gantt chart (a bar per step on a time line). Show start, end and rows processed for each step. Mark which steps took about 3× more and which did not.

The steps that did not grow, and the gaps between steps, are F.

**2. Production architectural fix**

```mermaid
flowchart LR
  A["Extract and validate"] --> B["Interest accrual"]
  A --> C["Fees"]
  A --> D["FX revaluation"]
  A --> E["Dormancy flags"]
  A --> G["Statement prep"]
  B --> H["GL posting"]
  C --> H
  D --> H
  E --> H
  H --> R["Incremental reconciliation"]
  R --> S["Statements"]
  G --> S
  H -.-> W["Weekly full reconciliation<br/>off the critical path"]
```

1. **Turn the chain into a DAG** (a map of which step depends on which).
   - In Lakeflow Jobs (Databricks Jobs), declare the real dependencies so the four independent steps run in parallel.
   - If they took 15, 10, 8 and 7 minutes one after another (illustrative), they now take 15.
   - Give each task its own job cluster, sized for its month-end volume.
2. **Reconcile only what changed.**
   - Check tonight's postings plus control totals carried forward (count and sum per account range). Do not read all history again.
   - Read only changed rows with the Delta **change data feed** (a record of row changes) on the ledger table.
   - Run the full historical reconciliation weekly, outside the window and after statements. It then finds errors after the event.
3. **Shorten the volume part.**
   - Cluster the account and ledger tables on account ID (liquid clustering), so each step reads only what it needs.
   - Turn on Photon (a faster query engine) for the steps that are mostly SQL.
   - Use the Spark UI to check for skew (uneven load) on large company accounts.
4. **Move work out of the night.** Calculate interest each day as part of the day's postings. Month-end then only adds it to balances. Prepare month-end working data during the day before.
5. **Start earlier where inputs allow.** If input files arrive in stages, start the steps that need only the early files.
6. **Guardrail.** Each night, calculate the length of the critical path and the expected year-end time from F and V. Alert when expected year-end time is over 80% of the window (illustrative), months before it fails.

**3. Key trade-offs**

| Change | Saves | Costs |
|---|---|---|
| Parallel DAG | The time of the shorter independent steps | More clusters running at the same time at peak |
| Incremental reconciliation | Most of the growing fixed cost | The control owner must approve. Plus a weekly full run. |
| Daily accrual | Moves month-end work into the day | Posting logic changes. More testing. |
| More nodes | Only the volume part | Money, and each extra node helps less |

**Where this stops working:** at some point the critical path is only steps that depend on each other for each account (accrual, then posting, then reconciliation). Nothing more can run in parallel. The choices are then a faster engine for each step, fewer rows for each step (daily accrual), or a later deadline agreed with the statements team.

**Edge cases and exceptions:**

- **Backdated corrections.** A correction to last quarter changes old rows. The change data feed records them. So incremental reconciliation must include changed history partitions, not only today's.
- **A failed task in the middle of the DAG.** Running the whole job again wastes the window. Make each task idempotent (safe to run again) by overwriting its own output partition. Use the job's repair-and-rerun to restart only failed tasks.
- **Year-end day counts.** Leap years and day-count rules change the interest for one night. Run the year-end calculation on a copy a week early, to check both time and correct results.

#### Follow-up question and quick answer

> **Follow-up:** The control owner says the full reconciliation is a key control and must run every night. What now?
>
> **Quick answer:** Keep running it every night, but take it off the critical path. Statements go out after the incremental reconciliation passes. The full run finishes later and starts the exceptions process if it finds anything. You can still show every night that the data is complete. Get the control owner's approval for this change in writing.

> 🔗 **Go deeper:** [Q61. Overnight post-trade batch meets a T+1 cutoff](#perf-m02/h-q61-overnight-post-trade-batch-meets-a-t-1-cutoff) · [Q275. Six hundred jobs and a vanishing batch window](#perf-m06/h-q275-six-hundred-jobs-and-a-vanishing-batch-window) · [Jobs, stages and tasks](#de-spark-internals/h-jobs-stages-and-tasks)

### Q271. Shuffling 9 TB to join a 1.8 GB catalogue

> **Scenario.** A marketplace joins 12 TB of daily click data to a 1.8 GB product catalogue in Spark to build sales reports. The catalogue is too big to broadcast (send a copy to every worker). So both sides are shuffled (moved between workers). That means 9 TB moved, a 2.5-hour run and the biggest item on the data bill. A colleague wants to raise the broadcast limit to 2 GB. What happens to worker and driver memory if you do? How do you compare that with bucketing in advance, trimming the catalogue or another join method?

> **The idea:** Joining a large table may move huge amounts of data between machines. Make each side smaller before the join.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a marketplace joins one day of shopper clicks, 12 TB, to its product list, to see which products lead to sales. The product list is a little too big to copy everywhere. So Spark moves both sides around the network (a shuffle). It moves 9 TB, takes two and a half hours, and is the largest line on the data bill. A colleague wants to just raise the size limit, so the product list is copied to every machine instead.

**The everyday analogy:** an exam office has 1,800 exam supervisors and a thick list of students.

- Option one: sort every answer sheet by student number and send each pile to the right desk.
- Option two: copy the whole list for every supervisor. This is quick if the list is thin. At 1,800 pages per copy, the copier and the desks are overloaded.
- The smart choice is to copy only the three columns people need.

Where the analogy breaks: paper does not grow when you pick it up. A table loaded into memory takes several times its compressed size on disk.

#### Architectural answer

**1. Root cause / core challenge**

A broadcast join copies the small table to every executor (worker process), so the big table does not move.

- Spark's `spark.sql.autoBroadcastJoinThreshold` is **10 MB** by default.
- Azure Databricks' AQE (adaptive query execution, which changes the plan while running) switches to broadcast below **30 MB**.
- At 1.8 GB the catalogue is far above both. So Spark uses a sort-merge join and shuffles both sides.

What raising the limit to 2 GB really does:

- **Size estimates are sizes on disk.** The 1.8 GB is compressed column files. As a hash table (lookup structure) in memory it can be several times larger. At 3-5× (illustrative) that is **5-9 GB**.
- **Spark has a fixed 8 GB broadcast limit.** Above it, the query fails with "Cannot broadcast the table that is larger than 8GB". On a busy day you could be close to failure.
- **The driver (coordinating process) builds it.** The driver collects the small side, builds the structure, then sends it out.
  - It needs memory for both the collected rows and the built structure.
  - A driver sized only for planning will run out of memory, or spend minutes on garbage collection (memory clean-up).
  - The default `spark.sql.broadcastTimeout` is 300 s.
- **Every executor holds a full copy.** With 200 executors (illustrative), that is 200 copies of 5-9 GB. Other stages need that memory, so they spill (write to disk).

The shuffle cost itself: 9 TB is written to local disk and read back over the network. That is most of the 2.5 hours.

**How to prove it:** in the Spark UI, look at the join stage's shuffle write and read, and spill. Then check which catalogue columns the report really uses, and how many products appear in one day's clicks.

**2. Production architectural fix**

1. **Make the catalogue smaller first.**
   - The report needs perhaps product ID, category, brand and a price band.
   - Choose those four columns from the wide catalogue. Keep only products that are on sale or appear in today's clicks.
   - That can take 1.8 GB down to tens of MB (illustrative).
   - Then a `BROADCAST` hint is safe. Spark's docs say the hint overrides the limit.
2. **Add up clicks before the join.**
   - A conversion report needs counts per product per day per funnel stage (step towards a sale), not 12 TB of raw rows.
   - Group the clickstream by product ID and stage first.
   - Spark adds up partly on each executor before its shuffle. So what moves is one row per product per executor, not every click.
3. **Then join the small totals to the small catalogue.** Use a broadcast or even a normal shuffle. Both sides are now small.

```sql
-- shape only - check the current docs
WITH clicks AS (
  SELECT product_id, stage, COUNT(*) AS n
  FROM clickstream WHERE event_date = :d
  GROUP BY product_id, stage)
SELECT /*+ BROADCAST(c) */ c.category, c.brand, k.stage, SUM(k.n)
FROM clicks k JOIN catalogue_slim c ON k.product_id = c.product_id
GROUP BY c.category, c.brand, k.stage
```

4. **Pre-bucketing, only if you must join raw rows.**
   - Bucketing both sides by product ID into the same number of buckets lets Spark join without a shuffle.
   - But you pay to write 12 TB in buckets every day. Delta tables also reject Hive-style bucketing (check the current docs).
   - Liquid clustering on product ID helps Spark skip files. It does not avoid the shuffle.
5. **Guardrail.** Alert when any job's shuffle bytes are more than, say, half its input bytes (illustrative). Then review its plan.

**3. Key trade-offs**

| Option | Shuffle | Memory risk | Cost |
|---|---|---|---|
| Threshold to 2 GB | None on the clickstream side | High: driver, executors, 8 GB limit | Easy to break. Fails as the catalogue grows. |
| Prune plus hint | None on clicks | Low | A small catalogue view to maintain |
| Aggregate first | Tiny | Low | The report must work from totals |
| Bucketing | None at join | Low | Daily write cost. Not on Delta. |

**Where this stops working:** the report may need row-level detail, for example the path of each session joined to product details. Then you cannot add up first. Making the catalogue smaller plus broadcast still works while it stays small.

If it grows past a few hundred MB, a one-time bucketed or co-partitioned (split the same way) layout is worth the cost.

**Edge cases and exceptions:**

- **Old statistics.** The optimiser may think a table is tiny when it is not. It then broadcasts by mistake and the driver fails. Collect statistics after big loads. Never set the limit so high that a wrong estimate is dangerous.
- **Left outer joins.** Databricks' AQE cannot broadcast the left side of a left outer join. Put the catalogue on the right, or rewrite the query.
- **Skewed best-sellers.** AQE splits very large partitions in sort-merge and shuffle hash joins, but never in broadcast joins. After adding up, this skew mostly goes away anyway.

#### Follow-up question and quick answer

> **Follow-up:** Why not just cache the catalogue on every executor once a day?
>
> **Quick answer:** That is a broadcast with another name. Every executor still holds the full copy in memory, with the same memory pressure. The real fix is to make the copy so small that it does not matter.

> 🔗 **Go deeper:** [Join strategies and broadcast thresholds](#de-spark-internals/h-join-strategies-and-broadcast-thresholds) · [Executor memory: why tasks spill](#de-spark-internals/h-executor-memory-why-tasks-spill)

### Q272. Creator dashboards scan raw events at 9 am

> **Scenario.** A video platform's creator dashboard queries raw viewing events in its lakehouse SQL endpoint. At 9 am, 3,000 creators open it at once. Each query reads 40 to 200 GB, p95 load time is 48 seconds, and the capacity slows other work. What do you total in advance, at what level of detail and how often? How do you add events that arrive late, and which questions should still use raw data?

> **The idea:** A dashboard that reads raw events repeats the same work for every user. Total the data once, in advance.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** creators on a video platform open their statistics dashboard each morning, and at 9 am 3,000 of them do it at once. Each dashboard counts the raw viewing events again from the start. So pages take nearly a minute to load, and the shared analytics capacity is throttled (slowed or refused) for everyone else. Creators wait, and other teams' reports fail.

**The everyday analogy:** a shop owner, every morning, puts every receipt since the shop opened on the counter and adds them up. She could just read yesterday's line in her account book. When 3,000 shop owners do this in the same back office at 9 am, nobody gets a seat. Where the analogy breaks: a shop's receipts do not arrive late. Viewing events do. So the account book must allow yesterday's line to be corrected this morning.

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic:

- 3,000 dashboards × 40-200 GB = **120-600 TB read** in the 9 am hour.
- That is to draw charts that need a few thousand rows each.
- Almost all of that work was already done yesterday.

On Microsoft Fabric, the lakehouse SQL analytics endpoint (the SQL query service) charges that work to a capacity (bought compute power).

- Learn says most Warehouse and SQL analytics endpoint operations count as background work. Their cost is smoothed (spread) over 24 hours.
- Smoothing spreads the bill, not the reading. The peak still uses up future capacity.
- Once the next 10 minutes of capacity are used, interactive work on the whole capacity (reports, notebooks) is delayed. After an hour it is refused.
- That is the "throttles other workloads".

The design mistake is to serve **many reads with predictable questions** from raw events. Creator dashboards ask the same questions every day: views, watch time, likes and subscribers per video over time, split a few ways.

**How to prove it:** in the Fabric Capacity Metrics app, check capacity units (CU) used by operation at 9 am. Group the query history by query shape. Usually a few query shapes cause almost all the reading.

**2. Production architectural fix**

1. **Add up in advance, at the level of detail the dashboard shows:**
   - `video_hourly`: creator, video, hour, country (top 20 plus "other"), device class. It holds views, watch seconds, likes, shares, new subscribers. Kept for 14 days.
   - `video_daily`: the same per day, kept for the life of the video.
   - `creator_daily_summary`: one row per creator per day, for the first page.
   - A creator with 500 videos (illustrative) produces about 500 × 24 × 30 = 360,000 hourly rows a day. That is megabytes, not gigabytes.
2. **Update only changes every 15 minutes.**
   - Fabric's materialized lake views (saved query results) can refresh incrementally when the change data feed is turned on for the sources.
   - Learn says `SUM`, `COUNT`, `MIN` and `MAX` refresh incrementally with no partitioning needed. Other totals need partitioned sources.
   - Or use a scheduled Spark job with `MERGE`. Check the current feature status for your tenant.
3. **Include late events by event time.**
   - Group by when the view happened, not when it arrived.
   - Each refresh recalculates every hour that has new events, within a correction window of, say, 72 hours (illustrative). It merges by video and hour.
   - Mark the last two hours as "provisional" in the screen.
   - Events later than 72 hours go to a nightly correction of the daily table.
4. **Count unique viewers correctly.** Counts of different people cannot be added across hours. Store a sketch (a small summary that can be combined) in each row. Spark has the `hll_sketch_agg` family for this, from Spark 3.5; check your runtime. Combine sketches for any date range.
5. **Point the dashboard at the summary tables** through a semantic model or an API that reads them. Load the first page in advance at 08:45.
6. **Keep raw events for the right questions:**
   - questions about single viewers (fake views)
   - new measures not yet modelled
   - any filter on rare details
   - audits
   Send these to a separate workspace on its own capacity, with query timeouts.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hourly plus daily tables | Far less data read, by several powers of ten | Pipelines to run and test |
| 15-minute refresh | Almost live numbers | Refresh compute every 15 minutes |
| 72 h restatement | Late events are counted | Numbers change after first view |
| Sketches for uniques | Correct date ranges | About 2% error, illustrative |

**Where this stops working:** creators may get free exploration (any filter, any detail, any range). Summaries cannot cover every possible query. Then you need an engine built for interactive slicing of large data, such as the Eventhouse in Real-Time Intelligence, sized as a separate product.

**Edge cases and exceptions:**

- **Time zones.** "Yesterday" for a creator in Sydney is not yesterday in UTC. Store hourly rows in UTC and add them into days in the creator's time zone at query time. A daily table made in UTC in advance will be wrong for half the world.
- **Viral videos.** One video with 50 million views an hour overloads one partition of the refresh. Partition the refresh by groups of creators, not by video, so one hit does not stop the rest.
- **Deleted or private videos.** The summaries still include them. Filter on the video's current status at query time. Otherwise creators see numbers for videos they removed.

#### Follow-up question and quick answer

> **Follow-up:** Why not just buy a bigger capacity for the 9 am hour?
>
> **Quick answer:** You would pay to read the same 120-600 TB every morning. The reading grows with history, so you will outgrow the bigger capacity too. Adding up in advance removes the repeated work for good. Use scaling only as a short-term fix for a launch week, not as the design.

> 🔗 **Go deeper:** [Fabric capacity: F SKUs, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [Q816. Spark bursts throttling a shared F128](#sa-m17/h-q816-spark-bursts-throttling-a-shared-f128) · [Q276. Unopened dashboards burn 70 percent of warehouse compute](#perf-m06/h-q276-unopened-dashboards-burn-70-percent-of-warehouse-compute)

### Q273. Late loads collide with morning merchandising reports

> **Scenario.** A grocery shop's nightly loads into its Synapse dedicated SQL pool used to finish by 05:00. Data has grown, and they now run to 08:30. From 08:00, the 400 buyers' reports wait up to six minutes behind them. Finance has refused to make the pool three times bigger. How do you use workload isolation, importance and scheduling, cached results or materialised views (saved query results) to protect morning reports? What would make you move the loads to separate compute?

> **The idea:** Loads and reports compete for the same memory and queue. Give each group its own share and priority.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a grocery shop chain loads yesterday's sales into its data warehouse every night. The loads used to finish by 5 am. Now they run until 8:30. From 8 am, the 400 buyers who plan the shelves wait up to six minutes for each report. Finance has refused to make the warehouse three times bigger. So the answer must come from sharing it better.

**The everyday analogy:** a hospital has one goods lift.

- At night the laundry trolleys use it, and that is fine.
- But there is now more laundry. Trolleys are still using the lift at 8 am when patients arrive, so patients queue at the doors.
- You can reserve the lift for patients after 8, send urgent laundry first so it finishes earlier, or build a separate service lift.

Where the analogy breaks: a lift carries one load at a time. A warehouse shares memory and CPU among many queries. So you can reserve parts of it, instead of taking turns.

#### Architectural answer

**1. Root cause / core challenge**

In a Synapse dedicated SQL pool, every query needs a **memory grant** (reserved memory) before it starts.

- Loads usually run with large grants. When they run into the morning, reports wait in the queue.
- With equal importance, the pool schedules **first in, first out**, and tries to maximise total work done.
- Learn's example shows a small query can jump ahead of a larger one that does not fit. But nothing jumps ahead of what is already running.
- Load steps such as partition switches also need exclusive locks on the tables that reports read.

Little's law (queue length = arrival rate × waiting time) shows the size of the queue.

- 400 merchandisers (buyers) open a dashboard at about 08:00, and each runs a few queries. The arrival rate might be about 1 query/s (illustrative).
- A 6-minute wait means about 1 × 360 = **360 queries waiting**.
- Say reports were guaranteed 20 slots at the same time, and each takes about 10 s.
- Then capacity is 2 queries/s. That is twice the demand, and the queue disappears.

Then the loads. They run too long because data volumes grew, and nothing orders them by who needs the data first.

**How to prove it:** from 07:30 to 09:00, check `sys.dm_pdw_exec_requests` for status `Suspended` and wait times by label. Check `sys.dm_pdw_resource_waits` to see which requests hold the resources that reports wait for.

**2. Production architectural fix**

1. **Separate reports with workload groups.**
   - A workload group is a set of queries with its own reserved share. Reserve a share for reports.
   - Guaranteed concurrency (queries at once) is `MIN_PERCENTAGE_RESOURCE` divided by `REQUEST_MIN_RESOURCE_GRANT_PERCENT`.
   - The minimum grant depends on the service level (for example 1.5% at DW3000c).
   - So 30% / 1.5% gives **20 guaranteed** report queries (illustrative values).
2. **Limit loads in business hours.**
   - Cap the loads group with `CAP_PERCENTAGE_RESOURCE`.
   - Use a classifier (a rule that sorts requests) with `START_TIME` and `END_TIME` to give loads `BELOW_NORMAL` importance after 07:30.
   - Reports run at `HIGH`. So waiting reports go first when resources become free, and get locks before lower-importance loads.

```sql
-- shape only - check the current docs; times are UTC
CREATE WORKLOAD GROUP wgReports WITH (
  MIN_PERCENTAGE_RESOURCE = 30, CAP_PERCENTAGE_RESOURCE = 60,
  REQUEST_MIN_RESOURCE_GRANT_PERCENT = 1.5);
CREATE WORKLOAD CLASSIFIER wcLoadsDaytime WITH (
  WORKLOAD_GROUP = 'wgLoads', MEMBERNAME = 'etl_role',
  START_TIME = '07:30', END_TIME = '10:00', IMPORTANCE = BELOW_NORMAL);
```

3. **Order loads by who reads them.** Load the merchandising mart (the buyers' report tables) first, so it finishes by 06:00. Load the large history or finance tables last. Reports then no longer wait for data they never read.
4. **Turn on result-set caching** (saving query results).
   - Identical dashboard queries are answered from the cache and, per Learn, use no concurrency slots.
   - But cached results are thrown away when the data changes. So caching works only after the mart has finished loading. That is another reason to load it first.
5. **Use materialized views with care.** A materialized view is a saved, pre-calculated result. It is updated in the same transaction as each load into the base table, so each one makes loading slower. Add them only on tables that load early. Check the overhead with `DBCC PDW_SHOWMATERIALIZEDVIEWOVERHEAD`.
6. **Make loads cheaper:** use `COPY INTO` into staging tables, CTAS (create table as select) and partition switching. Update statistics only on changed partitions.

**When to move loads to separate compute:**

- loads still run past 07:30 on normal days after all this, or
- the reservation for reports leaves loads with too little overnight, or
- growth will use up the window within two quarters.

Then transform the data in Spark on its own compute, and load only finished tables into the pool. Or plan a move to Fabric Data Warehouse, which Learn now recommends to dedicated SQL pool customers.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Report isolation | Guaranteed queries at once | Reserved memory is idle overnight |
| Importance and time classifier | Reports first after 07:30 | Loads run slower in the morning |
| Load ordering | Mart ready early | Pipeline redesign |
| Result-set cache | Repeat queries are free | No use while tables still change |
| Separate compute | Ends the competition | Another platform and pipeline |

**Where this stops working:** the loads alone may need more than one night at the current size. Then separating them does not help; you only choose who waits. Loads must then move to separate compute, or the pool must be made bigger for the load window only.

**Edge cases and exceptions:**

- **Classifier times are UTC.** For a UK shop, 08:00 is 07:00 UTC in summer. Set the classifier windows to cover both. Otherwise the protection starts an hour late for half the year.
- **Label weighting.** Learn gives a `WLM_LABEL` match more weight than a time window. A load step with a label for another classifier avoids the daytime rule. Test the sorting with real labels.
- **Scaling cancels work.** Changing the size of a dedicated pool cancels running queries. So a "scale up for the load window" plan must finish scaling before loads start, never during them.

#### Follow-up question and quick answer

> **Follow-up:** Buyers say even 20 slots at once will queue on Monday mornings. What then?
>
> **Quick answer:** Measure Monday's arrival rate and time per query, and set `MIN_PERCENTAGE_RESOURCE` using Little's law, not the average day. Most Monday queries are the same dashboards. So result-set caching on a finished mart removes much of the load before you reserve more.

> 🔗 **Go deeper:** [Q276. Unopened dashboards burn 70 percent of warehouse compute](#perf-m06/h-q276-unopened-dashboards-burn-70-percent-of-warehouse-compute) · [Caches: why the second query is cheaper](#de-warehouse-showdown/h-caches-why-the-second-query-is-cheaper)

### Q274. Tripling VaR nodes buys only 1.6 times

> **Scenario.** An investment bank's daytime value-at-risk (possible loss) run revalues 2 million positions across 10,000 random market scenarios on an Azure Batch pool, in 40 minutes. The trading desk wants a new result every 15 minutes. But three times more nodes made the run only 1.6 times faster. What does that tell you about the part that cannot run in parallel? Where is that time likely to be, and how do you reach 15 minutes without tripling cost again?

> **The idea:** Some part of a job can't run in parallel, and it limits the speed-up. Adding machines alone won't remove it.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the bank's risk number, VaR (value at risk: how much it could lose), takes 40 minutes to calculate. Traders want a new one every 15 minutes. The team bought three times as many machines and the job only got a little faster. So most of the money paid for idle machines. Until the part that cannot be shared out is fixed, no number of machines gets the run under 15 minutes.

**The everyday analogy:** a wedding kitchen hires 60 extra cooks to cut vegetables.

- But one head cook still tastes and serves every dish.
- And one caretaker turns on the gas at the start.
- The cutting finishes very quickly. The queue at the head cook does not move.

Where the analogy breaks: in the risk run, some of the "head cook" work can be split into a tree of smaller tasters. A kitchen cannot do that with one person's sense of taste.

#### Architectural answer

**1. Root cause / core challenge**

Amdahl's law says how much faster a job gets on N times the nodes: 1 ÷ (s + (1 − s) ÷ N). Here s is the serial fraction (the share that cannot run in parallel). Solve it for N = 3 and a speed-up of 1.6:

- 1 ÷ 1.6 = 0.625 = s + (1 − s) ÷ 3, so s = 0.4375.
- Of the 40 minutes, about **17.5 minutes are serial** and 22.5 minutes parallel.
- On three times the nodes: 17.5 + 22.5 ÷ 3 = 25 minutes. That is the 1.6 times they saw.
- With **endless** nodes the run still takes 17.5 minutes. **No number of nodes reaches 15 minutes.**

"Serial" here means anything that does not get shorter when you add nodes. It includes competition that grows with more nodes. Measure with 1x, 2x and 3x nodes. If the time stops falling, it is Amdahl's law. If it gets worse at 3x, a shared resource is being overloaded.

Where the 17.5 minutes usually hide in a Monte Carlo VaR run (many random scenarios):

- **Pool start.** Nodes are created for each run, a start task installs pricing libraries, and every node downloads container images.
- **Market data snapshot and curve calibration** (building price curves from market data) on one node before any task starts.
- **Staging.** Every node downloads the same multi-gigabyte position and market files from one storage account. So downloads get slower as N grows.
- **The reduce (combining results).** A full profit and loss (P&L) table is 2 million × 10,000 = 20 billion values. At 8 bytes each that is 160 GB, all sent to one node to find the quantile (the value at a chosen rank).
- **The last slow tasks.** Large tasks or one slow pricer leave most nodes idle while the last few finish.

**How to prove it:** export each task's start and end times from the Batch job and chart busy nodes over time. Efficiency is the area under that line divided by nodes × total time. Timed spans for calibration, staging and reduce turn the 17.5 minutes into named steps.

```mermaid
flowchart LR
  A["Pool start<br/>and start task"] --> B["Snapshot and<br/>curve calibration"]
  B --> C["Stage positions<br/>and market data"]
  C --> D["Parallel revaluation<br/>tasks on Batch"]
  D --> E["Single aggregator<br/>160 GB P and L matrix"]
  E --> F["VaR quantile<br/>and publish"]
```

*Only the middle box gets shorter when you add nodes. Everything else is the 17.5 minutes.*

**2. Production architectural fix**

1. **Keep a warm pool (nodes already running) through the trading day.** Use a dedicated baseline with an autoscale formula. Use application packages or a custom image with the pricers already installed, and no start task for each run. Pool start is then no longer on the critical path.
2. **Calibrate all the time, not once per run.** Build curves for each currency and surface in parallel as market data changes, and give each snapshot a version. The VaR run picks up the newest checked version in seconds.
3. **Split the inputs.** Each task reads only its part of the positions from a partitioned store. Reference data is cached on the node once a day. Spread busy files across storage accounts, or use a cache tier. Then staging no longer grows with N.
4. **Add up in the tasks first (map side).**
   - P&L can be added across positions within one scenario.
   - Each task adds its positions into one list of numbers (vector) per book. (Illustrative: 500 books × 10,000 scenarios × 8 bytes = 40 MB.) It does not send 20 billion values.
   - A tree reduce (combining in stages) joins the vectors in a few seconds. Finding the quantile on the final vector is then easy.
5. **Do less work.**
   - Between full revaluations, revalue only new or changed trades, and positions whose risk factors moved more than a limit.
   - Add their P&L vectors to the saved book vectors.
   - Run a full revaluation every hour (illustrative).
   - This changes the calculation method. Model validation must approve it before the trading desk relies on it.
6. **Use cheap capacity last.** Learn says Batch queues tasks again if Spot eviction stops them. (Spot nodes are cheap but can be taken away.) Use Spot above a dedicated baseline for revaluation tasks, never for the node that combines results.

Illustrative result:

- Serial work falls to about 3 minutes.
- Incremental revaluation touches 30% of positions, so parallel work is 22.5 × 0.3 = 6.75 minutes.
- That is **about 10 minutes on the current node count**. It is inside the 15-minute target, with room for a slow run.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Warm pool | No start-up time in any run | You pay for idle nodes during trading hours |
| Map-side aggregation | Removes a 160 GB bottleneck | The reporting tree is fixed in task code |
| Incremental revaluation | Less parallel work | Model change, validation effort, results can slowly differ |
| Spot nodes | Cheaper extra capacity | Tasks queued again make the last part longer |

**Where this stops working:** trading may be so heavy that most positions change every 15 minutes. Or the regulator may require full revaluation for every published figure. Then incremental revaluation saves little. The parallel part must then get faster on each node: vectorised or GPU pricers, or approved simpler models.

**Edge cases and exceptions:**

- **Different random numbers break the sum.** Incremental vectors can only be added if every run that day uses the same scenarios and random seeds. A run with new seeds mixes two samples, and VaR jumps for no market reason. Fix the scenarios at the start of the day.
- **An estimate from about 100 numbers.** At 99% over 10,000 scenarios, VaR is about the 100th worst result. So random sampling error is real. Compare incremental and full results on the hourly run, and alert when the difference is larger than an agreed limit.
- **The last task is on a Spot node that is taken away.** The whole run waits for the task to run again. Put the final group of tasks and the combining node on dedicated nodes.

#### Follow-up question and quick answer

> **Follow-up:** Why not move the revaluation to GPUs and skip all this?
>
> **Quick answer:** GPUs shorten only the parallel 22.5 minutes. The 17.5 serial minutes stay, so the minimum is still above 15. Fix the serial steps first. Then GPUs are a cost question about the remaining revaluation, not a way to save the project.

> 🔗 **Go deeper:** [Q43. Spot eviction wave sinks a Monte Carlo deadline](#sa-m01/h-q43-spot-eviction-wave-sinks-a-monte-carlo-deadline) · [Q46. Batch pool cold start eats the first hour](#sa-m01/h-q46-batch-pool-cold-start-eats-the-first-hour)

### Q275. Six hundred jobs and a vanishing batch window

> **Scenario.** A bank's overnight batch has 600 jobs across a mainframe, an on-premises data-moving (ETL) platform and Azure. Nine teams own them, and dependencies are held in two schedulers. Statements and regulator files must be ready by 06:00. But digital channels now need the core open 24 hours a day. So the time window gets smaller every year and has been missed four times this quarter. How do you map and own the company's critical path, and which work do you move first to run during the day or on events?

> **The idea:** Only jobs on the longest dependent chain decide the finish time. First make that chain visible.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** every night the bank runs 600 linked jobs to produce statements and regulatory files by 6 in the morning. Each year customers need the systems open for longer, so the night gets shorter. Four times this quarter the files were late. Nobody owns the whole chain. So each team improves only its own jobs, and the overall deadline is still missed.

**The everyday analogy:** a plane is prepared at the gate by five different companies: cleaning, food, fuel, bags and boarding.

- Making the food team twice as fast saves nothing if fuelling is what delays departure.
- Only the person who coordinates everything can see that.

Where the analogy breaks: preparing a plane is the same every day. A bank's longest batch chain changes with volumes, month-end and which input file was late.

#### Architectural answer

**1. Root cause / core challenge**

This is not 600 slow jobs. It is one **critical path** (the longest chain of dependent jobs) that nobody can see. The dependencies are split across two schedulers and nine teams. Only jobs on the longest chain decide the finish time. Speeding up the others gains nothing.

Three things make it run too long:

- **Averages hide the slow cases.** Teams plan using mean (average) run times. The finish time depends on the p90 (the time 90% of runs stay under) of each job on the path, and how they add up.
- **Handoffs between schedulers** usually check again and again for a file, or start at a fixed time. So each handoff adds waiting time as a safety margin.
- **The window shrinks from the start.** Each extra hour of 24-hour service for customers gives the batch a later start, or a shorter time with systems paused.

**Worked example (illustrative):**

- Say the critical path holds 31 jobs.
- Their p50 (typical) run times add up to 5 h 10 min. Their p90 run times add up to 6 h 40 min.
- A start at 23:00 gives seven hours.
- That is comfortable at p50, with about 20 minutes spare at p90, and late when two slow jobs happen on the same night.
- Four overruns a quarter is exactly that pattern.

**How to prove it:** export job definitions, dependencies and 90 days of real start and end times from both schedulers and the mainframe's job logs into one graph. Calculate the longest path using p50 and p90 run times.

Calculate each job's **slack**: how late it can finish without moving 06:00. Usually fewer than 10% of jobs (illustrative) have no slack.

**2. Production architectural fix**

1. **One graph, one owner.**
   - Create a batch service owner role. This person answers for the 06:00 result across all nine teams, with a weekly review of the critical path.
   - Job owners still answer for their jobs.
   - The service owner can reorder, change priority and refuse changes that add minutes to the path.
2. **Write the dependencies down clearly.**
   - Replace fixed start times and file checks with event triggers between schedulers, such as a "finished" message on a shared message bus. Each one removes waiting time.
   - Join the two schedulers through one list of dependencies before you think about replacing either.
3. **Quick wins, on the path only.** Reorder jobs to run in parallel, split the longest jobs, and remove jobs whose output nobody reads. Owners must confirm before anything is switched off.
4. **Move work out of the night.** Rank by minutes on the path times how easy it is to move:
   - **First: extracts and feeds.** Use change data capture (reading each change as it happens) from the core system into the event platform during the day. This replaces full extracts at night. Loads at night then handle only the last changes.
   - **Second: statements.** Build statement data bit by bit as transactions post. The night run then only closes and formats. It does not assemble.
   - **Third: regulatory files.** Calculate during the day, and check against the end-of-day cut-off at night.
   - **Last: interest accrual and ledger close.** These need one agreed cut-off for the business date. Use a logical cut-off (move the business date and take a snapshot) instead of pausing the core system, so customer channels stay open.
5. **Guardrail.** Every new job is recorded with an owner, an SLO and its dependencies. A pull request (code change request) that adds minutes to the critical path needs the service owner's approval.

**Who decides and how you measure:**

- The architecture board approves the target design. The batch service owner manages the list of work.
- Money follows the minutes removed from the path.
- Success means p90 slack at 06:00 above an agreed buffer (illustrative: 60 minutes), no overruns in a quarter, and night-time mainframe use falling each quarter.

**3. Key trade-offs**

- **Event-driven feeds** remove night work. But they add a pipeline that always runs and must be monitored and reconciled. Late or repeated events need idempotent loads.
- **Incremental statements** move computing into the day, when the mainframe is busiest and most expensive. Check the cost before you move it.
- **A single service owner** limits the freedom of nine teams. Without support from senior leaders the person only reports problems and cannot act.
- **Regulators care about the cut-off.** Files built during the day must still match the end-of-day ledger exactly, with an audit trail.

**Where this stops working:** the core system may be unable to give a consistent snapshot without pausing. Then the ledger close stays a fixed night-time block. The lasting fix is then to modernise the core, and batch work only buys time.

**Edge cases and exceptions:**

- **Month-end and year-end paths differ.** The longest path on 31 December is not the one on a Tuesday. Calculate the path for each type of day and keep separate buffers.
- **A rerun after a failure runs a job twice.** The critical path must allow time for one rerun of its longest job. Otherwise the first job crash after midnight makes you late for certain. Make the top 10 jobs on the path able to restart from checkpoints.
- **A daylight-saving night has 23 or 25 hours.** Schedulers handle this differently. Test the night when clocks go forward.

#### Follow-up question and quick answer

> **Follow-up:** A team says their job cannot move into the day because the source table is only consistent at end of day. What do you do?
>
> **Quick answer:** Ask what "consistent" means. Usually it means a balanced ledger at a cut-off. Capture changes all day into a staging copy. At the cut-off, apply only the last changes and run a reconciliation check. If even that is impossible, the job stays on the path, but a named person owns its p90 and money is given to speed it up.

> 🔗 **Go deeper:** [Q61. Overnight post-trade batch meets a T+1 cutoff](#perf-m02/h-q61-overnight-post-trade-batch-meets-a-t-1-cutoff) · [Q149. Rehosted COBOL batch overruns the night](#perf-m03/h-q149-rehosted-cobol-batch-overruns-the-night) · [Q270. Month-end accrual breaks a 3.5-hour window](#perf-m06/h-q270-month-end-accrual-breaks-a-3-5-hour-window)

### Q276. Unopened dashboards burn 70 percent of warehouse compute

> **Scenario.** A global shop's data warehouse bill has tripled in two years. A review finds that 70% of query compute comes from 5% of dashboards. These refresh every 15 minutes across 40 brands, and most have not been opened in a month. Teams say they need near-live data on big trading days. How do you charge warehouse cost to dashboards and owners, set refresh rules by business need, and stop the bill growing again?

> **The idea:** A dashboard that refreshes often costs money even if nobody opens it. Show each owner the cost and refresh by real need.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** a few reports run their queries again every 15 minutes, day and night, for 40 brands. Almost nobody looks at them. They cause most of the data warehouse bill. Teams defend them because on busy sales days they want fresh numbers. But nobody has asked which decisions need data that fresh.

**The everyday analogy:** a hotel refills the drinks fridge in every room every 15 minutes, even rooms that have been empty for a month. The manager once heard a guest complain about warm drinks. If the hotel refills when a guest arrives, and daily for used rooms, the complaint never comes back. Where the analogy breaks: a warehouse can sometimes answer a "refill" from a cache at almost no cost. So not every refresh costs the same.

#### Architectural answer

**1. Root cause / core challenge**

People set refresh frequency out of worry, not from what decisions need. And nobody sees the cost of each dashboard.

- A 15-minute refresh is **96 runs a day**, every day, for each dashboard and each brand.
- Most runs read data that changes much less often.
- If the source tables load every hour, three of every four refreshes read the same data again.

**Worked example (illustrative):** take the heavy 5% of dashboards, which use 70% of compute.

- Half were not opened in 30 days: stop them. Their share falls to zero.
- The other half need fresh data on trading days. A 15-minute refresh during 12 trading hours only is 48 runs a day, half of today's 96.
- The heavy group's compute falls to 0.5 × 0 + 0.5 × 0.5 = 25% of today.
- That is 70% × 0.25 = 17.5% of the bill.
- So it **saves about 52% of total query compute**, before any query tuning.

**How to prove it:** measure compute for each dashboard, not each warehouse.

- **Snowflake:** `QUERY_ATTRIBUTION_HISTORY` gives credits per query, without warehouse idle time. The docs say the data can be up to eight hours late, and very short queries (about 100 ms or less) are left out. Join `QUERY_TAG` values set by the BI (reporting tool) connection.
- **Databricks:** `system.query.history` records `query_source.dashboard_id`, `client_application` and `query_tags`, usually within an hour. Join to `system.billing.usage` for cost.
- **BI usage logs:** last opened, different viewers per week.

Idle warehouse time is not assigned to any query. So share it out in proportion. Otherwise dashboards look cheaper than they are.

**2. Production architectural fix**

1. **Publish showback (show each team its cost) within 30 days.** Make one table per brand and owner. It shows dashboard, compute cost per month, refreshes per day, views per week, and cost per view. Sort by cost per view. That one column ends most arguments.
2. **Set refresh levels by the decision, not by what people like:**

| Tier | Who qualifies | Refresh |
|---|---|---|
| Live trading | A named decision made within the hour, such as markdowns (price cuts) or stock-outs | 15 minutes, trading hours only, or started after each load |
| Operational | Daily management | Hourly in business hours |
| Standard (default) | Everything else | Daily after the overnight load |
| Dormant | Not opened in 30 days | Refresh only when opened |

3. **Refresh when data arrives, not by the clock.** Start the refresh from the "load complete" event. Then a 15-minute schedule never reads unchanged tables again. Use result caches where the platform has them.
4. **Build once for 40 brands.** The same dashboard template for 40 brands runs 40 almost identical queries. Build one shared summary table, partitioned by brand and updated only with changes. Point every brand's dashboard at it.
5. **Serve real-time decisions from a real-time path.** Trading may need stock or sales by the minute. A streaming summary or an operational database answers this more cheaply than repeated warehouse queries.
6. **Guardrails that stop the problem coming back:**
   - The default level for any new dashboard is Standard. Higher levels need an owner, a named decision and an end date after 90 days.
   - Refresh stops automatically after 30 days without opening, with a notice to the owner.
   - Each brand gets a warehouse budget with alerts for unusual spending. After two quarters it moves from showback to chargeback (the brand pays).

**Who decides and how you measure:** a data FinOps group (data platform lead, brand analytics heads and finance) approves levels and exceptions each month. Measure compute per view of an active dashboard, the share of compute from unused dashboards (target close to zero), and warehouse cost per unit of brand revenue.

**3. Key trade-offs**

- **Refresh on events** needs reliable "load complete" signals. A missed event leaves a dashboard old without any warning. Show the data time on every page.
- **Shared summaries** tie 40 brands to one data model. So a change for one brand needs a release for all.
- **Chargeback** changes behaviour but causes arguments about sharing idle time. Agree the formula before the first bill.
- **Stopping dashboards** will affect someone's quarterly review. Refresh when opened reduces the problem.

**Where this stops working:** the cost may sit in a few truly heavy dashboards that people use often. Then levels save little. The fix is then query and model design: pruning (skipping data), clustering and summaries made in advance.

**Edge cases and exceptions:**

- **Embedded or exported dashboards look unused.** A dashboard that feeds an email summary or a shop screen shows no views in BI logs. Check subscriptions and API users before you stop it. Pause it, do not delete it.
- **Peak-day exceptions become permanent.** Black Friday justifies 15 minutes for a week, not a year. Give event exceptions a fixed end date.
- **Cached results hide a failed load.** After a failed load, a refresh from the cache shows yesterday's numbers as new. Show the time the data was loaded, not the refresh time.

#### Follow-up question and quick answer

> **Follow-up:** A brand director says their 15-minute dashboard is essential, but it gets two views a week on average. What do you say?
>
> **Quick answer:** Show the cost per view and ask which decision it supports within 15 minutes. If there is one, keep it live in trading hours, refresh it when data arrives and charge the brand. If there is none, move it to hourly with refresh when opened, and review it in a month.

> 🔗 **Go deeper:** [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) · [Data FinOps on the warehouse bill](#de-quality-governance/h-data-finops-where-the-60k-goes) · [Caches: why the second query is cheaper](#de-warehouse-showdown/h-caches-why-the-second-query-is-cheaper)

### Q277. Analysts and feature pipelines on one capacity

> **Scenario.** A social media group's 40 data teams (domains) share one large Fabric capacity. Unplanned queries from 3,000 analysts often slow the 06:00 refresh that feeds the ranking models, which then use data up to eight hours old. Giving each domain its own capacity would leave average use near 18%. How do you design the company capacity model, with levels, separation for critical pipelines and chargeback? Which use and freshness targets decide it?

> **The idea:** Shared capacity lets one group's heavy use slow another. Protect the critical pipeline and set limits for the rest.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** thousands of analysts, and the pipeline that feeds the feed ranking models, all use one shared pool of compute. When analysts run heavy queries, the morning pipeline is refused. The ranking models then work from data up to eight hours old. Giving every team its own pool would fix that, but most of the compute would sit idle.

**The everyday analogy:** a public swimming pool where the swim club's 06:00 training keeps being cancelled. The public sessions the evening before ran over, and the lifeguards' hours are used up.

- Building 40 private pools would end the clashes, but leave 40 pools mostly empty.
- The answer is a reserved lane for the club, shared lanes for everyone else, and a limit on how long one group can use the water.

Where the analogy breaks: Fabric borrows its "hours" from the next 24 hours. So a busy evening can cancel a session that starts many hours later.

#### Architectural answer

**1. Root cause / core challenge**

Fabric smooths (spreads) usage over time, and that turns analyst activity into a morning outage. Learn's throttling rules (throttling means delaying or refusing work):

- Interactive operations (a person is waiting) are spread over 5 to 64 minutes. **Background** operations are spread over **24 hours**. Fabric counts almost all **Warehouse** operations as background, and also Spark jobs and pipelines.
- Throttling depends on how much future capacity is already used.
  - Over 10 minutes: new interactive jobs are delayed 20 seconds.
  - Over 60 minutes: new interactive jobs are refused.
  - Over 24 hours: **all** new requests are refused, including background.
- Jobs already running are not throttled. Only new requests are.

So an evening of heavy analyst warehouse queries and notebooks fills the next 24 hours with spread background usage. At 06:00 the feature refresh (updating the model input data) is a **new** request. It is refused or starts late. The ranking models then use yesterday's features, up to eight hours old.

**Worked example (illustrative):** let total demand be D capacity units.

- Forty team capacities at 18% average use need 1 ÷ 0.18 = **5.6D** of capacity.
- One shared capacity run at about 95% needs about 1.05D, but it throttles.
- The target design is in between.

**How to prove it:** in the Capacity Metrics app, the throttling charts and System events show background refusals around 06:00. The drill-down for one time point shows which workspaces filled the carryforward (usage owed to the future). The refused refresh appears with `CapacityLimitExceeded`.

**2. Production architectural fix**

1. **Put the critical pipeline on its own capacity.**
   - Learn's surge protection guidance says clearly: to fully protect critical solutions, isolate them in their own capacity.
   - Marking a workspace **Mission critical** frees it from workspace-level surge protection, but **not** from capacity-level throttling.
   - Size the critical capacity for the feature refresh's own peak plus spare room.
2. **Run three levels:**

| Tier | Holds | Target average utilisation | Protection |
|---|---|---|---|
| Critical | Feature refresh, ranking feeds | 40 to 50% | Own capacity, sized for its peak |
| Engineering | Teams' scheduled pipelines | 60 to 70% | Capacity-level surge protection |
| Analyst | One-off queries, notebooks | 60 to 70% | Workspace-level surge protection per team |

   The percentages are illustrative. Set them from your Metrics app history.

3. **Limit each team on the analyst level.** Workspace-level surge protection sets a CU (capacity unit) limit per workspace over a moving 24 hours. It can block a workspace that passes it. Learn notes the check runs every five minutes, so treat it as a soft limit.
4. **Turn on capacity-level surge protection** on the shared levels. It refuses new background operations when the 24-hour background percentage passes your limit, long before the capacity reaches heavy throttling.
5. **Share the data, not the compute.** Analysts read the features through OneLake shortcuts (links to data, without copying). Learn says the throttling state of the **consuming** capacity decides if calls are throttled. So analysts' reads load the analyst level, not the critical one.
6. **Charge each team.** The Fabric Chargeback app (preview, refreshed daily) splits usage by workspace, item and user. Run showback for a quarter. Then charge each team its share of the shared levels. The critical level is a platform cost, paid centrally.

Illustrative capacity:

- Critical: 15% of demand at 45% use is 0.33D.
- The other 85% at 65% use is 1.31D.
- The total is about **1.64D**, compared with 5.6D for 40 separate capacities.

**Who decides and how you measure:** a data platform council (platform owner, team leads and finance) sets the level rules and approves moves into the critical level. The measures used to decide:

- **Freshness:** features ready by 06:30 on 99% of days (illustrative), and data never more than one hour old.
- **Use:** shared levels at 60 to 70% average, with almost no background refusals.
- **Analyst experience:** p95 time for interactive queries.

**3. Key trade-offs**

- **A separate critical capacity** is idle between runs. That idle time is the price of guaranteed freshness, so pay for it centrally.
- **Workspace blocks** stop all of one team's analysts during the quarter. Add notifications and a fast way to unblock.
- **Three levels** mean more capacities to size and watch than one.

**Where this stops working:** the analyst level may stay above 70% after limits, or demand may change a lot from week to week. Then fixed capacity is the wrong tool. Consider paying per use for the uneven part. Check the current status and terms of Fabric's on-demand and Spark autoscale billing first.

**Edge cases and exceptions:**

- **An interactive query starts a chain of background work.** Learn says Fabric can then throttle the background operation as if it were interactive. So an analyst's report can start work that fails in a way you do not expect. Test the analyst level with real report paths.
- **Pausing to clear throttling bills what you owe.** Pausing and resuming a capacity ends throttling at once, but the built-up carryforward is billed immediately. Use it only in an emergency, with finance's agreement, not as a normal fix.
- **A blocked workspace can be blocked again at once.** Workspace rules use a moving 24-hour window that does not reset after a block. Unblock it with its usage forgiven, or raise the limit first.

#### Follow-up question and quick answer

> **Follow-up:** Why not just schedule the feature refresh at 02:00, so it finishes before analysts start?
>
> **Quick answer:** Smoothing spreads yesterday's background usage over the next 24 hours. So 02:00 can be throttled as much as 06:00. A quiet time on the clock does not help. Only a separate capacity, limits on the other users, or refusing their work earlier helps.

> 🔗 **Go deeper:** [Fabric capacity: F SKUs, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [Q250. Twenty-five bank clusters at 28 percent utilisation](#perf-m05/h-q250-twenty-five-bank-clusters-at-28-percent-utilisation)

### Q278. Full graph feature rebuild takes seven hours

> **Scenario.** A social network recalculates follower features every night, for 900 million users from 200 TB of connections. Examples are mutual-follow counts and community scores. The Spark run takes seven hours. Only 0.4% of connections change each day. A design that processes only changes would take about 40 minutes. Unfollows, blocks and deleted accounts make it harder. How do you design it so deletes are handled correctly? How often would you still rebuild everything to catch errors that build up?

> **The idea:** If only a little data changes, process the changes. Deletes need care, and a regular full rebuild finds errors.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every night the network calculates facts about who follows whom for 900 million people, from the start, even though almost nothing changed. It takes seven hours. Updating only what changed would take 40 minutes. The hard part is removals. When someone unfollows, blocks or deletes their account, the numbers must go down correctly, and a deleted person must really disappear.

**The everyday analogy:** a city prints its whole phone book again every night because 0.4% of the numbers changed. Printing a short list of changes is much cheaper. But when a family moves away, you must also remove them from the "neighbours on this street" lists. Where the analogy breaks: some graph features, such as community scores, are like the book's map of neighbourhoods. One change can move borders far from the house that moved.

#### Architectural answer

**1. Root cause / core challenge**

A graph has nodes (people) and edges (who follows whom). The full rebuild reads 200 TB to handle 0.4% of it: 0.8 TB of changed edges. 7 hours against 40 minutes is a 10.5 times difference in daily compute. But features differ in how far one change spreads, and that decides the design:

| Feature | Blast radius of one edge change | Incremental approach |
|---|---|---|
| Follower and following counts | The two ends of the edge | Exact: add or subtract one |
| Mutual-follow count per user | The two ends of the edge | Exact: compare before and after for the pair |
| Common-neighbour counts between pairs | Every neighbour of both ends | Exact, but very large for users with many links |
| Community scores | Could be everyone | Approximate: start from yesterday, repeat locally |

**Incremental designs usually fail on deletes.**

- Applying events one at a time fails when a user follows, unfollows and follows again in one day.
- It also fails when both directions change together.
- Deleting an account turns one event into removing every edge that touches it. For a large account that is millions of rows.

**How to prove it:** for two weeks, run the incremental path next to the full rebuild and compare the outputs for each feature. The differences show which features are exact and how fast the approximate ones move away from the correct value.

```mermaid
flowchart LR
  A["Edges Delta table<br/>change data feed"] --> B["Net changes per pair<br/>between versions"]
  B --> C["Affected pairs: before<br/>and after state"]
  C --> D["Counter deltas<br/>MERGE into features"]
  C --> E["Frontier users for<br/>community update"]
  F["Account deletions"] --> B
  D --> G["Feature store"]
  E --> G
```

*Every feature reads the same set of net changes, so the order of events within the day does not matter.*

**2. Production architectural fix**

1. **Capture changes on the edge table.**
   - On Azure Databricks, change data feed (a record of row changes) gives `_change_type` values `insert`, `update_preimage`, `update_postimage` and `delete`, with `_commit_version`.
   - Learn now describes **automatic** change data feed (Databricks Runtime 19 or above, row tracking on Delta), as well as the older `delta.enableChangeDataFeed` property.
   - Read it with Structured Streaming and a checkpoint, using `availableNow` to run it as a daily batch.
2. **Treat blocks and deletions as edge deletes.** A block removes edges in both directions and adds a block record that stops the user following again. An account deletion writes a tombstone (a "this was deleted" record). A job turns it into all edges in and out, and deletes them in batches of limited size.
3. **Calculate from the final state, not from events.** Take each pair changed between versions V0 and V1. Read its edge in both directions at V0 (time travel reads an old version) and at V1. Then:
   - Follower change = follows at V1 − follows at V0.
   - Mutual change = mutual at V1 − mutual at V0, applied to both users.
   - This is idempotent (safe to run twice), and many changes on the same day do no harm.
4. **Apply with an idempotent MERGE.** Each feature row stores the last version applied. Running V0 to V1 again changes nothing.
5. **Limit the very large features.** For common-neighbour counts, update exactly for normal users. For users above a follower limit (illustrative: 1 million followers), recalculate their rows in the full rebuild, or use sketches (small estimating summaries) such as HyperLogLog.
6. **Update communities locally.** Label propagation finds communities by passing labels between neighbours. Start it from yesterday's labels. Repeat it only within two steps of the changed edges.
7. **Make erasure real.**
   - Change data feed and time travel keep deleted rows until retention (keeping time) ends.
   - Deletion vectors mark rows as deleted without rewriting files.
   - Set log and file retention so that a purge and `VACUUM` (file clean-up) finish within your erasure deadline (`REORG TABLE ... APPLY (PURGE)` shape only; check the current docs).
   - Delete the user's own feature rows directly. Do not wait for the counters.
8. **Full rebuild weekly, plus a daily check for drift.** Each night, recalculate a random 0.1% of users exactly and compare. Alert if exact features differ at all, or if community scores move past a limit. Run the 7-hour rebuild weekly, and at once if the drift check fails.

Daily average compute: (6 × 0.67 h + 7 h) ÷ 7 = about **1.6 hours**, against 7.

**3. Key trade-offs**

- **Time travel for the "before" state** needs old versions kept for at least one day, plus spare time for reruns. Keeping them longer costs storage and delays erasure.
- **Approximate community scores** may change ranking quality. Approve releases using an offline ranking measure, not only feature differences.
- **Two code paths** (incremental and full) must stay the same. Share one library of feature definitions, and test that both give the same result on a small test graph.

**Where this stops working:** daily change may rise far above 0.4%. Or a feature may depend on the whole graph (a new score like PageRank). Then incremental work costs almost as much as a full rebuild.

If it costs more than about a third of a full rebuild (illustrative), run the full rebuild nightly and keep the design simple.

**Edge cases and exceptions:**

- **A celebrity deletes their account.** One tombstone becomes tens of millions of edge deletes, and the day's incremental run grows very large. Handle large deletions in their own rate-limited job. Delete the user's own features first.
- **A schema change breaks the feed.** Learn says change data feed cannot be read across schema changes that do more than add, such as renaming a column. Plan an edge table change as a full rebuild day.
- **Retention ends during an outage.** If the incremental job is down longer than the change data is kept, the missing versions are gone. Alert when the job's delay gets close to the retention time, and use a full rebuild instead.

#### Follow-up question and quick answer

> **Follow-up:** The privacy team asks how you prove a deleted account no longer affects anyone's features. What do you show?
>
> **Quick answer:** A deletion audit. It shows the time of the tombstone, the finish of the edge delete job and the feature rows removed. It also shows the purge and `VACUUM` that physically removed the files. Then show the comparison from the next full rebuild. It must show no feature calculated from that user's edges.

> 🔗 **Go deeper:** [Deletion vectors: crossing out a line instead of reprinting the book](#de-delta-streaming/h-deletion-vectors-crossing-out-a-line-instead-of-reprinting-the-book) · [Structured Streaming: a table that never stops growing](#de-delta-streaming/h-structured-streaming-a-table-that-never-stops-growing)

> **Mini-challenge:** A retail group's warehouse runs 32 queries at once (illustrative). From 08:00 to 08:30, store managers send 1.25 report queries a second, and each takes 20 s. All day, 120 dashboards refresh every 10 minutes, and each refresh takes 50 s. Half have not been opened in a month, and their source tables load hourly. Reports queue for minutes. Finance offers to double the pool. The platform lead wants to change the refreshes instead. Who is right, and why?

<details><summary>Answer</summary>

The platform lead is right. Use Little's law: busy slots = arrival rate × time each query holds a slot.

- Reports hold 1.25 × 20 = 25 slots.
- Refreshes arrive at 120 ÷ 600 s = 0.2 a second and hold 0.2 × 50 = 10.
- Demand is 35 slots, but there are only 32.
- So reports get at most 22 slots and finish 22 ÷ 20 = 1.1 a second.
- The queue grows by 0.15 a second. 0.15 × 1,800 s = 270 queries waiting by 08:30.
- The wait is about 270 ÷ 1.1 ≈ 245 s, roughly four minutes ([Q273](#perf-m06/h-q273-late-loads-collide-with-morning-merchandising-reports)).

Doubling works, but it pays for 64 slots all day to fix 30 minutes.

Instead, stop the 60 unopened dashboards, and refresh the rest hourly to match the loads ([Q276](#perf-m06/h-q276-unopened-dashboards-burn-70-percent-of-warehouse-compute)):

- 60 ÷ 3,600 × 50 ≈ 0.8 slots.
- Reports then have about 31 slots for a demand of 25, so about 80% busy.

To make it last: set a refresh rule linked to use and source freshness, plus workload groups that reserve capacity for reports.

</details>

## AI and LLM inference performance (Q279–Q287)

### Q279. Compliance check holds back the first token

> **Scenario.** A bank's customer-service assistant rewrites the question and searches in two ways with semantic reranking. It writes an answer and runs a compliance check on the whole answer before showing anything. End-to-end p95 is 9.2 seconds, and the first word appears after six seconds, so 30% of users leave the chat. Compliance says nothing unchecked may reach a customer. Which steps can run in parallel, be shorter or be shown as they arrive? How do you keep the compliance check without holding back the whole answer?

> **The idea:** A user waits for every step that runs before the first word. Run steps together and check the answer in pieces.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when a customer asks the bank's chat assistant a question, they see an empty screen for six seconds, and almost a third give up. Most of that wait is steps running one after another. The last step is a compliance (rules) check of the whole answer. The check must stay. But it does not have to wait for the last word before the first word is checked.

**The everyday analogy:** at a newspaper, the lawyer reads each story only after the reporter has typed the last line, so the printing machines wait. If the lawyer reads each paragraph as it arrives, the first page is printed while the reporter is still writing. Where the analogy breaks: some legal problems appear only across paragraphs. For example, a later paragraph can make a promise in paragraph one misleading. So a final read of the whole story is still useful.

#### Architectural answer

**1. Root cause / core challenge**

Every step waits for the one before, and the slowest step delays the first visible text. Here is an illustrative time budget for a typical request (replace it with your trace):

| Step | Time |
|---|---|
| Query rewrite (LLM call) | 0.7 s |
| Hybrid retrieval | 0.3 s |
| Semantic reranking | 0.5 s |
| Answer generation to the last token | 3.5 s |
| Compliance check on the full answer | 1.0 s |
| **First visible text** | **6.0 s** |

(Retrieval means finding documents. Reranking means sorting them by how relevant they are. A token is a small piece of a word.)

Long answers and a slow compliance call push p95 to 9.2 s. The model produces its first token after about 0.7 s. But the user sees nothing until the full answer and its check are finished. So the compliance design, not the model, decides the wait.

Two facts affect the fix:

- Semantic ranker reranks at most the **top 50** results, and Learn notes it uses a lot of resources. Its cost depends on what you send it.
- With Azure OpenAI's **default** streaming, content is held and checked by the content filter before it is returned. But Learn warns the last part may be returned before the filter is applied to it.
- **Asynchronous Filter** mode returns tokens before filtering and reports problems later.
- Neither is your compliance control. Both only give input to it.

**2. Production architectural fix**

1. **Run the first steps in parallel.**
   - Start retrieval on the original question at the same time as the rewrite.
   - Skip the rewrite for first questions that make sense alone (a cheap classifier decides).
   - Use a small, fast model for rewriting.
   - Run compliance checks on the question and retrieved passages at the same time as generation, not after it.
2. **Check the stream in pieces. Do not hold the whole answer.**
   - Stream the answer into a **release buffer** (a holding area) on the server.
   - Cut it at the end of each sentence. Send each sentence to a fast compliance classifier.
   - Show it to the customer only when it passes.
   - While sentence *k* is checked, the model writes *k* + 1. So checking overlaps writing.
3. **Keep a final check of the whole answer.**
   - It covers rules across sentences, such as a rate quoted without its conditions.
   - Agree with compliance what it may do: add a required warning text, or, rarely, remove the answer and pass the customer to a human agent.
   - Every sentence shown has still been reviewed. That meets "nothing unreviewed".
4. **Write less.** Limit answer length, put the direct answer first, and ask for a clear structure, not long essays.
5. **Show progress, not content.** "Checking your account documents" with source titles appears at once. It is system text, not model output, so it needs no review.

```mermaid
sequenceDiagram
  participant U as Customer
  participant O as Orchestrator
  participant R as Retrieval
  participant G as Model
  participant C as Compliance
  U->>O: Question
  par Retrieval and rewrite
    O->>R: Hybrid query, raw text
    O->>G: Optional short rewrite
  end
  R-->>O: Top passages, reranked
  O->>G: Generate, streaming
  G-->>O: Sentence 1
  O->>C: Check sentence 1
  G-->>O: Sentence 2
  C-->>O: Pass
  O-->>U: Show sentence 1
  O->>C: Check sentence 2
  G-->>O: End of answer
  O->>C: Whole-answer check
  C-->>O: Pass
```

*Checks run while writing continues, and the customer reads sentence one while sentence two is checked.*

Illustrative result:

- Retrieval and rerank take 0.8 s, the first token 0.7 s, the first sentence about 0.3 s, and its check 0.3 s.
- So **first visible text appears at about 2.1 s**.
- The total time also falls, because the 1.0 s full-answer check now runs during the last sentences.

**How to prove it:** record a timed span for each stage. Chart the time to first visible text against the share of users who give up. With compliance's agreement, A/B test the sentence-by-sentence stream against today's flow with real traffic.

**3. Key trade-offs**

- **Checking each sentence** means many more compliance calls (illustrative: eight per answer). They need a fast classifier with its own capacity and SLO.
- **Removing an answer already shown** surprises the customer. Measure how often the final check fails. If it is not rare, make the sentence rules stricter.
- **Skipping the rewrite** can make retrieval worse for unclear follow-up questions. Choose by question type, and watch groundedness (whether answers match the sources).

**Where this stops working:** most compliance rules may need the whole answer (advice on what suits a customer, product suggestions). Then checking sentence by sentence cannot decide early. For those requests, use answer templates approved in advance, or a smaller model that writes a draft faster.

**Edge cases and exceptions:**

- **A number split between pieces.** Cutting by characters can show "4." before "5% APR" (annual interest rate) arrives, and each half passes on its own. Cut only at sentence ends, and treat lists and tables as one unit.
- **The customer leaves during the answer.** Generation and checks keep running and keep costing. Cancel the model call and waiting checks when the client disconnects.
- **A retry after a failure gives a different answer.** The customer has seen half of one answer and then gets another. Retry only before anything is shown. After that, pass to a person or apologise.

#### Follow-up question and quick answer

> **Follow-up:** Could you turn on Asynchronous Filter to remove the delay from the filter's buffering?
>
> **Quick answer:** Only if your own release buffer still holds each sentence until your compliance check passes. Learn says asynchronous mode can show content before its violation signal arrives. So on its own it breaks "nothing unreviewed". Behind your own check it is fine.

> 🔗 **Go deeper:** [Latency anatomy: where the 15 seconds go](#rag-multimodal-latency/h-latency-anatomy-where-the-15-seconds-go) · [Q256. Semantic ranker queue rejects month-end help queries](#perf-m05/h-q256-semantic-ranker-queue-rejects-month-end-help-queries)

### Q280. Three million product descriptions before peak

> **Scenario.** A marketplace must write descriptions for 3 million products, about 1,800 tokens each. Peak season starts in three weeks. It runs them through its Standard deployment of Azure OpenAI in Microsoft Foundry. This produces 429s that also hurt the live shopping assistant, and at this speed the job needs eleven days. One option is a global batch deployment, with its own queued-token limit and 24-hour target time. Others are to buy short-term provisioned throughput (reserved capacity) or to slow the job yourself. What do the throughput numbers say?

> **The idea:** A large job with a deadline doesn't need instant answers. Run it in batch, away from the live traffic.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the marketplace needs millions of product descriptions written by AI before the busy season. The job runs through the same channel as the live shopping assistant. That makes both slow and full of errors, and customers notice. The job would finish in time anyway. The real problem is that it takes capacity away from customers.

**The everyday analogy:** a bakery takes a festival order for 3 million biscuits and bakes them in the shop oven during opening hours. So customers who walk in wait for bread. The fix is not a bigger shop oven. It is to send the festival order to a wholesale bakery that works at night at a lower price. Where the analogy breaks: the wholesale "bakery" aims for 24 hours per order but does not promise it. So you still plan in groups and check each delivery.

#### Architectural answer

**1. Root cause / core challenge**

Do the arithmetic first:

- Total tokens: 3,000,000 × 1,800 = **5.4 billion**.
- Current rate: 5.4 billion ÷ (11 days × 1,440 minutes) = about **341,000 tokens a minute**.
- Eleven days fits inside three weeks, with ten days left for review.
- **The job is not too slow. It is in the wrong lane.**

The job and the assistant use the same Standard (pay per use) capacity. They share either one deployment, or limits taken from the same quota for that model (per subscription, per region). Every 429 (too many requests) that the job causes also hits shoppers, and retries make it worse.

Global batch (a service that processes large files later) puts the job in another lane. Learn's batch page says:

- Requests use a **separate enqueued-token quota** (the number of tokens allowed to wait), "so your online workloads aren't disrupted", at **50% less cost** than Global Standard.
- The target is 24 hours, but finishing is not guaranteed. Jobs that take longer keep running until they are done or cancelled.
- A file holds at most **100,000 requests** and 200 MB. Enqueued quota counts the tokens **in the file**, which are input tokens, until each job is fully finished or ended.

**Worked example (illustrative split):** say 300 input and 1,500 output tokens per SKU (product code).

- Files: 3,000,000 ÷ 100,000 = at least **30 files**.
- Enqueued input: 3,000,000 × 300 = **0.9 billion tokens**.
- Learn lists the `gpt-5.5` global batch quota as 5 billion enqueued tokens for Enterprise agreements and 200 million by default.
- With Enterprise, everything can wait in the queue at once. With the default, you need about five groups of 180 million each.

**2. Production architectural fix**

1. **Stop the harm today.** Give the job a token rate limiter on the client side, set to a fixed share of quota. Move it to its own deployment with a lower limit, so the assistant keeps its spare room.
2. **Do less work before you buy capacity.** Many SKUs are only size or colour variants. Write one description per parent product and fill in the variant details from a template. If 3 million SKUs become 600,000 parents (illustrative), tokens fall five times.
3. **Run the main job on global batch.**
   - Write JSONL files (one request per line) of up to 100,000 requests. Turn on dynamic quota, which Learn recommends.
   - Submit a test of 100,000 requests first. Measure time taken, failures and quality.
   - Then release the rest in groups that fit your enqueued quota.
   - Use the fail-fast queuing feature with exponential backoff (waits that double), where your region supports it.
4. **Keep a small Standard lane** to redo failed and rejected descriptions, with its own token limit.
5. **Check quality for every group.** Use automatic checks (length, banned claims, details matching the catalogue) and human review of a sample before publishing.
6. **Measure:**
   - the assistant's 429 rate and p95 latency (back to normal)
   - batch job states and error files
   - descriptions published per day against the deadline

```python
# shape only - check the current docs
job = client.batches.create(
    input_file_id=file_id,
    endpoint="/chat/completions",
    completion_window="24h",   # the only accepted value today
)
```

**Why not the other two options?**

- **Short-term provisioned throughput** (reserved capacity, sold in PTUs, provisioned throughput units) is billed per PTU per hour. Learn says reservations and quota do not guarantee capacity: it may not be there when you need it. Work with a lot of output also needs many more PTUs. Reserved capacity buys steady response times, which a bulk job does not need.
- **Slowing the job yourself** protects shoppers. But you still pay Standard prices, and the job takes longer than 11 days.

**3. Key trade-offs**

| Option | Speed to finish | Effect on live assistant | Cost |
|---|---|---|---|
| Global batch | In groups, 24-hour target each, not guaranteed | None: separate quota | Batch rate, 50% below Global Standard |
| Hourly provisioned | Predictable once deployed | None if separate | Per PTU-hour, capacity not guaranteed |
| Self-throttled Standard | Slower than 11 days | Protected | Standard rate |

**Where this stops working:** descriptions may need to appear within hours of a product being listed. Then batch's 24-hour target is too slow for the daily flow. Send new listings through a rate-limited Standard lane, and keep batch for loading the backlog.

**Edge cases and exceptions:**

- **A job runs past 24 hours near the deadline.** Learn says it keeps running and does not expire. So a late group can still finish, but you cannot plan on it. Keep the last week free and submit the largest groups first.
- **Errors come in a separate file.** Some requests fail because of content filtering or bad input, while the job still shows "completed". Match request IDs and send the failures again. Otherwise you publish 98% of the catalogue and do not notice.
- **The model version changes between groups.** The writing style changes halfway through the catalogue. Fix the deployment's model version for the whole run.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks if batch really saves money when you still need the Standard lane.
>
> **Quick answer:** The Standard lane only redoes failures, a few per cent of the tokens. The main job runs at the batch rate, half of Global Standard. Writing once per parent product saves more than either.

> 🔗 **Go deeper:** [Q310. Sizing a PTU baseline with Standard spillover](#sa-m07/h-q310-sizing-a-ptu-baseline-with-standard-spillover) · [PTU vs pay-as-you-go, honestly](#llmops-finops/h-ptu-vs-pay-as-you-go-honestly)

### Q281. Moderation GPUs idle at 35 percent

> **Scenario.** A short-video app runs an open-weight model on AKS GPU nodes, served with vLLM, to check comments. GPU use averages 35%, yet p99 delay is 2.1 seconds at peak and the team wants more GPUs. Requests are short texts with very small answers, and each copy handles at most eight at once. How do you tune batching, concurrency and the number of copies for throughput within a delay target? Which measures, such as tokens per second per GPU and queue time, decide?

> **The idea:** A model server can work on many requests at once. A low limit on that leaves the GPU mostly idle.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the app checks every comment with an AI model running on expensive graphics cards (GPUs). The cards are mostly idle. But at peak, a comment can wait two seconds to be checked, so the team wants to buy more cards. The waiting is not because the cards are busy. A rule lets each card work on only eight comments at once.

**The everyday analogy:** a roadside restaurant has a clay oven that can bake 40 breads at once. But the waiter takes only eight orders on each trip to the kitchen. Customers queue at the door while the oven is two-thirds empty, and the owner thinks about building a second oven. Where the analogy breaks: an oven bakes 40 breads as fast as eight. A GPU gets a little slower as the batch grows. So there is a best size, not "always fill it".

#### Architectural answer

**1. Root cause / core challenge**

vLLM (software that serves language models) uses **continuous batching**: on each step it puts every running request into one GPU pass.

- A limit of eight requests at once per replica (copy of the server) limits that batch to eight.
- Short prompts with very small outputs are mostly **prefill** (reading the input).
- Eight short prefills leave most of the GPU unused.
- The rest wait in front of the limit. That **queue time** is the 2.1 seconds.

**Little's law** (requests at once = rate × time) shows it (illustrative numbers):

- At a batch of eight, a request takes about 120 ms. So one replica serves 8 ÷ 0.12 = **67 requests a second**.
- If peak arrivals reach 80 a second per replica, the queue keeps growing until traffic falls. p99 is then mostly waiting.
- At 64 at once, the time per request might rise to 200 ms. But throughput becomes 64 ÷ 0.2 = **320 a second**, and the queue disappears.

The 35% number is also misleading. The usual utilisation measure (`DCGM_FI_DEV_GPU_UTIL`, the `nvidia-smi` figure) counts time when any program part (kernel) is running, not how much of the chip is busy. Profiling measures such as `DCGM_FI_PROF_SM_ACTIVE` are closer (check the current DCGM docs and turn them on in the exporter).

Even better, measure the output you care about: **classifications a second per GPU within the latency target**.

**How to prove it:**

- vLLM reports `vllm:request_queue_time_seconds`, `vllm:num_requests_waiting` and `vllm:num_requests_running`.
- If requests wait outside vLLM (for example a limit in a gateway), record a timed span for that queue too.
- At peak you will see running stuck at eight, waiting going up, and queue time making up most of p99.

**2. Production architectural fix**

1. **Find the best point with a load test, not a guess.**
   - Replay real comments at increasing concurrency (requests at once) per replica: 8, 16, 32, 64, 128.
   - Chart throughput against p99 total time, including queue.
   - Pick the highest throughput where p99 stays safely under the target. An illustrative choice is under 300 ms at 70% of the throughput at the knee. The knee is the point where delay starts rising fast.
2. **Move the limit into the engine.** Remove the client-side limit of eight, and set vLLM's `--max-num-seqs` to the chosen number. Keep a small entry queue in front with a timeout. Then overload drops requests instead of building a long queue.
3. **Tune for prefill.**
   - vLLM's tuning guide says chunked prefill (reading long input in pieces) is on by default in V1.
   - Larger `--max-num-batched-tokens` values improve time to first token and throughput. It recommends above 8,192 for throughput.
   - Smaller values are better for the time between output tokens.
   - With very small outputs, choose the larger setting.
   - Watch `vllm:kv_cache_usage_perc` and preemptions (requests pushed out to free memory). If preemptions appear, the batch is too big.
4. **Make each request smaller.** Put the moderation rules first and keep them exactly the same, so prefix caching (reusing the shared start) can work. Limit the output to one label with structured output. Or switch to a specially trained classifier that returns one label in one pass.
5. **Size the number of replicas from that point.** Replicas = peak arrivals ÷ throughput per replica at the chosen point × (1 + spare room). Illustrative: 2,000 a second ÷ 300 × 1.3 = 9 replicas.
6. **Scale on the queue, not GPU use.** Use KEDA (a Kubernetes autoscaler) on `vllm:num_requests_waiting` or queue time, because GPU use reacts late and misleads. Keep a minimum number of replicas running. Starting a GPU node and loading the model take minutes.

| Measure | Why it decides |
|---|---|
| Classifications a second per GPU | This is what you buy |
| p99 queue time | Shows if the limit or the GPU is the problem |
| p99 end-to-end time at peak | The target |
| KV cache use and preemptions | They set the largest batch size |

**3. Key trade-offs**

- **Bigger batches** raise throughput and also each request's processing time. Past the knee, p99 rises fast.
- **Removing the limit** lets bursts reach the replica. The entry queue and timeout then protect it.
- **A dedicated classifier** is faster and cheaper. But it needs training data, testing and regular retraining.

**Where this stops working:** even the best setup may miss the latency target with a batch of one. Then the model is too big for the job. A smaller or distilled model (trained to copy a bigger one) is better than any batching.

So is a cheap first filter that sends only unclear comments to the large model.

**Edge cases and exceptions:**

- **A burst of long comments.** A few very long comments (pasted spam) make prefill large and delay the whole batch. Cut inputs that are too long, or send them to a separate lane.
- **Averages hide the peak.** A 35% daily average can exist even though the cards are full for 20 minutes after a viral post. Load-test at the rates of the busiest minute, not hourly averages.
- **More concurrency changes how failures look.** Running out of memory or preemption shows as latency peaks, not errors. Alert on preemption counts after each tuning change.

#### Follow-up question and quick answer

> **Follow-up:** Why not split each GPU into MIG slices and run more small replicas?
>
> **Quick answer:** Slicing (MIG, Multi-Instance GPU) helps when one replica cannot use a whole GPU even at its best batch size. Here the problem is an artificial limit. Remove it first and find the best point. Consider MIG only if a full GPU is still underused at the latency target.

> 🔗 **Go deeper:** [Q68. New Year upload backlog on a fixed GPU farm](#perf-m02/h-q68-new-year-upload-backlog-on-a-fixed-gpu-farm) · [Q121. Feed ranking GPUs take 12 minutes to join](#perf-m03/h-q121-feed-ranking-gpus-take-12-minutes-to-join)

### Q282. Fifteen-hundred-token dispute summaries take 30 seconds

> **Scenario.** A card company's dispute assistant writes a 1,500-token case summary for each chargeback (disputed payment), and staff wait about 30 seconds for it. The team wants a faster, more costly model. Input prompts are 6,000 tokens, the first token arrives after 900 ms, and writing runs at about 50 tokens a second. What do these numbers say about where time goes? How do output format, length limits, streaming and model choice each change the wait?

> **The idea:** A model reads the prompt first, then writes one token at a time. A long answer spends most of its time on writing.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** staff who handle payment disputes wait half a minute for the AI to write each case summary. The team thinks a more expensive model will be faster. But almost all the wait is the model writing a long summary, one word at a time. Asking for a shorter, better organised summary helps much more than paying more.

**The everyday analogy:** a manager speaks a four-page memo to a typist who types at a steady speed, and staff wait for the whole memo before reading.

- A more expensive typist does not help if they type at the same speed.
- A one-page memo, handed over one paragraph at a time, does help.

Where the analogy breaks: you can ask a language model to write three short sections at once on three "typewriters". A single typist cannot.

#### Architectural answer

**1. Root cause / core challenge**

Split the wait into its two steps:

- **Prefill** (reading the input): 6,000 input tokens. This is already inside the 900 ms time to first token.
- **Decode** (writing the output): 1,500 output tokens ÷ 50 tokens a second = **30 seconds**.
- Total: 0.9 + 30 = **30.9 seconds**. Decode is 97% of the wait.

So the wait depends on **output length ÷ writing speed**. Input length hardly matters. And "more expensive" does not mean "faster". Larger, more capable models often write **more slowly**. A reasoning model also produces hidden reasoning tokens before the visible summary, which can make the wait longer.

**How to prove it:**

- For each call, log time to first token, output tokens, total time and any reasoning tokens.
- Chart total time against output tokens. The points form a line that rises by 1 ÷ 50 seconds per token.
- Then ask the staff which parts of the summary they read before they decide.

**2. Production architectural fix**

Each change and its effect (illustrative where marked):

| Lever | Change | Wait until a usable summary |
|---|---|---|
| Today | 1,500 tokens at 50 a second | about 31 s |
| Structured output | Fixed fields: reason code, timeline, evidence, recommendation, about 350 tokens | about 8 s |
| Streaming, decision first | Recommendation and reason code in the first 60 tokens | first useful line in about 2 s |
| Parallel sections | Three calls of about 120 tokens each | about 3.4 s |
| Faster small model | 350 tokens at 150 a second (illustrative) | about 3.2 s |
| Pre-generate on arrival | Summary built when the chargeback arrives | about 0 s |

1. **Write the summary in advance, first of all.** A chargeback (a disputed card payment) waits in a queue before anyone opens it. Create the summary when it arrives and save it. The staff member then does not wait, and the 30 seconds pass while nobody is waiting. Create it again only when new evidence arrives.
2. **Make the output shorter with a schema (fixed layout).**
   - Define the fields the staff use, with a length limit for each.
   - Structured output keeps the layout stable. A fixed output limit stops a summary that grows too long.
   - Check the parameter name for your API and model. For example, `max_completion_tokens` on reasoning models also counts reasoning tokens.
3. **Stream in the order of the decision.** Send the recommendation and reason code first, and the evidence after. The staff member can start work while the rest arrives.
4. **Write separate sections in parallel.** Timeline, evidence and recommendation can be three calls on the same 6,000-token input. Keep the shared input as an identical start of each prompt. Then prompt caching reduces the repeated input cost and reading time.
5. **Choose the model last, using evidence.** Run a set of test disputes (correct reason code, no invented facts, dates the regulator cares about) on two or three models. Compare quality and writing speed. Set reasoning effort to the lowest level that passes.
6. **If you need a time promise for live calls,** compare priority processing or provisioned throughput, which Learn lists with defined latency targets, with the cheaper fixes above.

**3. Key trade-offs**

- **Writing in advance** uses tokens on cases that may be withdrawn or never opened. This is usually cheap compared with staff time, but measure it.
- **Parallel sections** make input tokens three times higher, unless the shared start is cached. The sections can also disagree with each other. Add a short consistency check.
- **Shorter summaries** can leave out the one detail an auditor wants later. Keep links to the full evidence in the record, not in the summary.

**Where this stops working:** staff may truly need a long story, for example for an arbitration filing with the card scheme. Then writing time cannot be reduced much. Writing in advance and streaming are then the only useful changes.

**Edge cases and exceptions:**

- **The output limit cuts off the recommendation.** If the limit is reached during reasoning or before the last field, the staff member gets half a summary. Put the decision field first. Treat a `finish_reason` of "length" as a failure to retry, not a result.
- **New evidence arrives after the summary was written.** The saved summary is out of date but still looks correct. Give each summary a version linked to its set of evidence, and write it again for every new document.
- **Queues at month-end.** At peak, writing speed on shared capacity can fall below 50 tokens a second. Measure speed at peak before you promise staff a number.

#### Follow-up question and quick answer

> **Follow-up:** The vendor's faster model writes 120 tokens a second but costs four times more per token. Is it worth it?
>
> **Quick answer:** Look at it only after the cheaper changes. With summaries written in advance, staff wait zero seconds either way, so the faster model gains nothing. For live cases with no queue, 350 tokens at 50 a second is about 8 seconds, and at 120 about 4. Compare the value of those 4 seconds with the cost and the test results.

> 🔗 **Go deeper:** [Q302. Reasoning tokens consume the summary cap](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap) · [Latency engineering, briefly](#llmops-finops/h-latency-engineering-briefly)

### Q283. Semantic cache hits wrong product at 0.85

> **Scenario.** An electronics shop's shopping assistant gets 400,000 product questions a day, mostly different forms of about 2,000 questions. A semantic cache (reuses answers to similar questions) before the model almost never hits at a 0.95 similarity limit. At 0.85 it hits 38% of the time, but some answers describe the wrong model of a similar product or give yesterday's price. How do you design the cache key and its limits, choose the threshold, and remove entries when price or stock changes?

> **The idea:** Similar questions are not always the same question. A cached answer must match the right product and still be current.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the shopping assistant saves answers and uses them again for similar questions. If it reuses them only for almost identical questions, it rarely saves anything. If it is less strict, it answers a question about one laptop with facts about another, or gives an old price. The fix is to decide which product the question is about before looking for a similar question.

**The everyday analogy:** a pharmacist keeps ready answer cards for common questions.

- If she matches on how a question sounds, "is the 500 mg one safe with coffee?" gets the card for the 250 mg tablet.
- A card with a price printed on it is wrong on the day the price changes.
- A good pharmacist files cards by product and strength, and reads the price from today's till.

Where the analogy breaks: the pharmacist knows that 250 and 500 are different. An embedding often does not, and that is exactly the problem. (An embedding is a list of numbers that stands for the meaning of a text.)

#### Architectural answer

**1. Root cause / core challenge**

A semantic cache reuses a saved answer when a new question has a similar meaning. Three separate faults are mixed together:

- **Embeddings hide small differences in names.** "Battery life of the X200?" and "battery life of the X300?" are almost the same in meaning. So their similarity score is very high. One threshold (pass mark) cannot both group differently worded questions and keep model numbers apart.
- **The cache stores facts that change.** A saved answer that says "now 499" is wrong as soon as the price changes, however similar the question is.
- **The threshold is one number for everything,** tuned on hit rate (how often a saved answer is used), not on wrong answers.

Also know your tool's scale. In API Management's `llm-semantic-cache-lookup`, `score-threshold` goes from 0.0 to 1.0, and **lower values require higher similarity**. Learn suggests starting around 0.05 and warns that values above 0.2 may cause wrong matches. So a "0.85" setting means very different things in different caches.

**Worked example:**

- 400,000 questions a day at a 38% hit rate is **152,000 saved answers used a day**.
- If 1% of hits are about the wrong product, that is 1,520 wrong answers a day.
- That means wrong specifications, returns and complaints.

**How to prove it:** take a sample of 1,000 hits and mark each as correct or wrong. Split the wrong ones by cause: different product, old price or stock, or a really different question.

**2. Production architectural fix**

1. **Find the product before you look in the cache.**
   - Get the SKU or model from the question and page (the product page the user is on, or a catalogue search on model numbers).
   - Make it part of the cache's **partition key** (the group it searches in), with locale (language and country) and catalogue content version.
   - In APIM (API Management), `vary-by` elements are joined to form the partition.
   - Similarity then searches only within one product's questions.
2. **Cache templates, not facts that change.** Save answers with blank places for price, stock and delivery date. Fill them when you answer, from the live pricing and stock services. Price changes then need no cache clearing at all.
3. **Version the stable content.** Put a hash (short fingerprint) of the product's specification in the key. When the specification changes, new questions find nothing, and old entries expire by TTL (time to live). No delete job is needed.
4. **Group questions into standard types.** With about 2,000 questions that come again and again, classify each into a standard intent (battery life, compatibility, warranty). Use intent + SKU as the key. Before peak, prepare answers for the top intents of the top SKUs.
5. **Choose the threshold from labelled pairs.**
   - Build a set of question pairs marked "same answer" or "different answer", within one product partition.
   - Pick the least strict threshold that keeps **precision** (share of hits that are correct) above your target (illustrative: 99.5%). Then read the hit rate.
   - Add a margin rule: use a hit only if the best match beats the second best by a set amount.
6. **Limit by user where answers are personal.** Anything about the customer's orders or account is never shared between users.
7. **Guardrail.** Send a sample of hits to a review queue each day, and alert when the wrong-answer rate passes the target.

Expected effect (illustrative): within one product's partition, a less strict threshold is safe. So the hit rate can rise above 38% while answers about the wrong product fall towards zero.

**3. Key trade-offs**

- **Finding the product** adds a step, and it can fail. When no product is found, skip the cache. Do not guess.
- **Live blank places** add a pricing and stock call to every saved answer. These reads are cheap, and the data must be fresh anyway.
- **Keys with a content version** throw away good entries after tiny specification changes. Hash only the fields that answers use.

**Where this stops working:** most questions may compare products or be open ("best laptop for video editing under 1,000"). Then no single product key fits, and hits fall. Prompt caching and a cheaper model then save more money than a semantic cache.

**Edge cases and exceptions:**

- **Two products in one question.** "Is the X200 charger compatible with the X300?" Use the sorted pair of SKUs as the key. Or skip the cache for questions about more than one product.
- **A recall or safety notice.** A saved "yes, safe to use" must be removed at once, not when the TTL ends. Keep an off switch per SKU that changes the key version immediately.
- **Country changes the answer.** Warranty terms and plug types differ by country. Locale belongs in the partition key, not only in the prompt.

#### Follow-up question and quick answer

> **Follow-up:** Product managers want the cache to answer "is it in stock near me?" too. Should it?
>
> **Quick answer:** Cache the words, never the fact. The template says "it's available at". The store list comes from the live stock service when you answer, based on location. Stock changes faster than anything else the assistant says.

> 🔗 **Go deeper:** [Semantic caching: reusing answers, carefully](#rag-multimodal-latency/h-semantic-caching-reusing-answers-carefully) · [Choosing the threshold from labelled pairs](#llmops-finops/h-choosing-the-threshold-from-labelled-pairs) · [Q329. Semantic cache outlives a rule change](#sa-m07/h-q329-semantic-cache-outlives-a-rule-change)

### Q284. Forty-six AI apps with stranded provisioned throughput

> **Scenario.** A banking group runs 46 generative AI use cases, each with its own Azure OpenAI deployments across nine subscriptions. Some reserved deployments are used only 15%, while other teams' Standard deployments are throttled at month-end. Each business line protects its own capacity. How do you share capacity behind one AI gateway with priorities and chargeback? What delay and risk does the gateway add, and how do you show each business line it will keep capacity at its own peak?

> **The idea:** Reserved capacity split between teams can sit idle while others are refused. Share it through one gateway with fair rules.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank has paid for reserved AI capacity. In some teams it sits mostly idle, while other teams' apps fail at month-end because they lack capacity. Each business line keeps what it bought, because it fears losing it when it matters. Sharing would fix both problems. But that works only if every team can trust that its own busy days are protected.

**The everyday analogy:** in an office, departments have booked meeting rooms permanently. Finance's room is empty most days, while sales staff wait in the corridor at quarter-end. A central booking desk fixes both: it guarantees each department a room at its own busy times, and lends the room to others at other times. Where the analogy breaks: a meeting room is free or not. AI capacity is shared token by token, so "my room" becomes "my guaranteed share per minute".

#### Architectural answer

**1. Root cause / core challenge**

Capacity is split by who owns it, not by who needs it.

- Provisioned deployments (reserved capacity, sized in PTUs) are billed per PTU per hour, used or not.
- Spillover sends extra requests to a Standard (pay per use) deployment. Learn says it only reaches a Standard deployment of the same model **in the same resource**.
- So PTUs used at 15% in one subscription cannot take another team's month-end overflow.

Sharing wins because peaks happen at different times. **Worked example (illustrative):**

- Add up each business line's own peak: 10,000 normalised units.
- The group's combined peak is 5,500, because payments peak at month-end, cards on Mondays and wealth at market open.
- A pool sized for 5,500 plus 15% spare is 6,300.
- That is **37% less capacity** than today's total, with no line below its own peak.

**How to prove it:** collect token use per minute for every deployment for three months. Draw two lines: the sum of the separate peaks, and the peak of the sum. The gap between them is the money. Add 429 (too many requests) counts per deployment to show who is throttled and when.

**2. Production architectural fix**

1. **Put the gateway in front first, without sharing capacity.** Use API Management as the AI gateway. Set up one API per model family, and one product or subscription per use case. Send token measures per use case with `llm-emit-token-metric`. Two months of data builds trust before anyone gives anything up.
2. **Share capacity in a platform subscription per data zone.** Move provisioned capacity to shared Foundry resources. Put Standard deployments of the same model and version next to them for spillover.
3. **Route by priority with backend pools.**
   - A pool holds up to 30 backends (model deployments), with priority groups and weights inside each group.
   - Learn: lower-priority groups get traffic only when every higher-priority backend's circuit breaker has tripped. (A circuit breaker stops sending to a backend that is failing.)
   - Use a breaker rule on 429 and 5xx errors with `acceptRetryAfter`.
4. **Give each line a guaranteed minimum (floor).**
   - Each business line has a token-per-minute right equal to its measured month-end p95 demand (illustrative).
   - Enforce it with `llm-token-limit`, using the business line as the key.
   - Critical lines go to the provisioned pool first.
   - Best-effort and batch work goes to Standard-only pools or global batch.
5. **Charge back in two parts.**
   - The floor is charged as a fixed share of the shared provisioned cost, used or not, as today.
   - Use above the floor is charged at Standard rates.
   - Idle pool cost is shared in proportion to floors, so nobody pays for capacity they did not reserve.
6. **Govern.** An AI platform board (platform owner, business line technology leads, risk and finance) approves floors every quarter from the measurements. Reservations move to the pool as each line's current term ends.

```mermaid
flowchart LR
  A["Business line apps"] --> B["API Management<br/>AI gateway"]
  B --> C{"Priority and<br/>token limits"}
  C -->|"critical"| D["Pooled PTU<br/>Azure OpenAI"]
  C -->|"best effort"| E["Standard<br/>Azure OpenAI"]
  D -.->|"spillover"| E
  F["Batch jobs"] --> G["Global batch<br/>deployment"]
  B --> H["Azure Monitor<br/>tokens per line"]
```

*Critical work uses the pool first. Batch never shares the live lane.*

**What the gateway adds:**

- **Delay:** one more step, plus the time to run policies. Measure it with a test request (through the gateway and direct) at p50 and p99. It should be small compared with model time, but prove it.
- **Single point of failure:** use gateways across availability zones and regions in each data zone. Write down an emergency direct path for critical apps.
- **Limits are approximate:** Learn says token limits are counted per gateway instance and per region and are not added together. Load balancing and breakers are also approximate across instances. So floors are not exact at the edges.
- **Data location:** each pool must stay inside the data zone that contracts allow.

**Showing a line it will not lose capacity:** replay last month-end's traffic for all lines through the shared design in a test environment. Publish each line's served tokens, 429 rate and delay against its floor. Then run the first live month-end with a switch that goes back to the old deployments.

**3. Key trade-offs**

- **Floors at p95** leave less to share than floors at average use. Start generous and reduce as data arrives.
- **A central platform team** becomes something every AI release depends on. Give teams self-service onboarding and a published SLO.
- **Sharing across nine subscriptions** changes cost centres. Finance must agree how costs are split before the first bill.

**Where this stops working:** business lines may peak at the same time. Then the peak of the sum is close to the sum of peaks, and sharing saves little. The answer is then to reduce demand: caching, smaller models and moving work to batch.

**Edge cases and exceptions:**

- **A retry flood from one app.** A bug that retries every 429 can use up the shared pool. Token limits per line contain it, but also alert on retries per line.
- **One line needs a different model version.** A pool must run one model and version. Otherwise answers differ by backend. Give that line its own small pool until it upgrades.
- **A large `Retry-After` value.** Learn warns Azure OpenAI can return a very long one. With `acceptRetryAfter`, a breaker can then stay open that long. Limit how long it stays open, or alert when a backend stays out.

#### Follow-up question and quick answer

> **Follow-up:** The payments line says its regulator requires dedicated capacity that it controls. What do you offer?
>
> **Quick answer:** A dedicated provisioned deployment in the platform subscription, kept for payments and reached only by payments, with the same gateway, measurements and chargeback. Payments keeps control and separation. The bank still gets one list of deployments, one set of guardrails, and the chance to lend capacity later.

> 🔗 **Go deeper:** [APIM backend pools, circuit breakers and PTU spillover](#rag-multimodal-latency/h-apim-backend-pools-circuit-breakers-and-ptu-spillover) · [Q315. Retry-After keeps the PTU backend tripped](#sa-m07/h-q315-retry-after-keeps-the-ptu-backend-tripped)

### Q285. Three thousand GPUs at 31 percent utilisation

> **Scenario.** A social media group runs 3,000 GPUs for feed ranking, recommendation data and generative features, in its own data centres and two clouds. Average use is 31%, each product team has its own pool, and the GPU bill is now bigger than all other compute together. How do you move to one shared model-serving platform, and decide where GPU splitting, cheap spot capacity for batch work or cheaper models fit? Which unit cost, such as cost per thousand model calls at the delay target, do you manage by?

> **The idea:** Separate pools each keep their own spare room. One shared platform can use the idle time better.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the company owns 3,000 very expensive chips (GPUs) for its AI features. On average they do useful work less than a third of the time. Every product team has its own private set, sized for its busiest hour. The bill could fall a lot by sharing them, filling quiet hours with work that can wait, and using smaller models where they are good enough.

**The everyday analogy:** in a hospital, every department owns its own MRI scanner. Each sized it for its busiest day, so most scanners are idle. A shared scanning department, with priority for emergencies, booked times for other patients and routine scans at night, needs half as many machines. Where the analogy breaks: patients can walk between departments. Some AI work cannot move freely between data centres and clouds, because its data and its time limit keep it in place.

#### Architectural answer

**1. Root cause / core challenge**

Each private pool is sized for its own peak plus spare room. So idle time is multiplied by the number of teams. At 31%, the whole fleet does **3,000 × 0.31 = 930 GPUs' worth** of work on average.

The types of work have different patterns, and that is the opportunity:

| Workload | Latency need | Shape | Interruptible |
|---|---|---|---|
| Feed ranking | Tight, tens of milliseconds | Daily cycle, follows users | No |
| Generative features | Seconds | Daily cycle, with bursts | No |
| Batch embeddings | Hours | Can be moved | Yes, with checkpoints |

(Embeddings are lists of numbers that stand for the meaning of content.)

**Worked example (illustrative):**

- Say the combined live peak needs 1,400 GPUs, or 1,680 with 20% spare.
- Batch embeddings fill the quiet periods instead of owning a pool.
- The fleet then falls from 3,000 to about **1,700 to 1,900**, before any model change.

Also check how "utilisation" is measured. A measure of time the GPU is busy can read high while the chip does little work, and low when a fast model is idle. Manage by work done, not by busy time.

**How to prove it:** for each pool, collect hourly GPU busy time, requests or tokens served, and latency against target for three months. Put the pools' demand lines on top of each other. The gap between the sum of pool sizes and the peak of the combined line is what you can gain by merging.

**2. Production architectural fix**

1. **Build one inference platform for each type of location.**
   - Use Kubernetes with a standard serving stack (such as vLLM or Triton), and common autoscaling, model registry and monitoring.
   - Run it in the data centres and both clouds.
   - Teams deploy models, not clusters.
2. **Three service classes with clear promises:**
   - **Guaranteed:** ranking and live generative features. Reserved capacity, scheduled first, never stopped to make room (pre-empted).
   - **Burstable:** internal and experimental features. They use the guaranteed pool's spare capacity and can be squeezed.
   - **Pre-emptible:** batch embeddings and loading old data. They run in quiet periods and on spot or Spot capacity (cheap, can be taken away), save checkpoints, and are removed first.
3. **Split GPUs where one model cannot fill one.**
   - On AKS, multi-instance GPU (MIG) splits supported NVIDIA GPUs into up to seven separate parts. On an A100 80 GB, `MIG1g` gives seven.
   - Learn notes the profile cannot be changed after the node pool is created, and the managed MIG profile option is in preview (Nov 2026).
   - Use MIG for small embedding and classifier models, and whole GPUs for large ones.
4. **Make models cheaper before you buy hardware.**
   - Distil ranking models (train a smaller model to copy a bigger one).
   - Quantise (use smaller numbers) where quality stays the same.
   - Send generative requests through a cascade: small model first, large model only when needed.
   - Each change must pass the product's offline and live quality checks.
5. **Place work by where the data is and how fast it must be.** Ranking runs close to the feature store and users. Batch embeddings go wherever capacity is cheapest that week, including the other cloud's spot market, if moving the data costs less than the saving.
6. **Manage by a unit cost.** Cost per 1,000 inferences (model answers) **that meet the latency target**, per model class:
   - Top of the sum: full GPU cost, including idle time. This is hardware cost spread over its life, power and space, or cloud rates. Add a share of the platform team.
   - Bottom of the sum: inferences served within the SLO. Misses do not count.
   - For generative models, also track cost per 1,000 output tokens.

**Who decides and how you measure:**

- A platform council: the inference platform owner, product engineering leads and finance.
- Product teams buy guaranteed capacity through quarterly plans, and pay for pre-emptible work by use.
- Success means unit cost per class falls each quarter, more work is delivered per GPU, and SLOs are met as often or more often.
- Roll out in phases: batch embeddings first (lowest risk, fills the most idle time), then generative features, then ranking.

**3. Key trade-offs**

- **Shared pools** bring noisy neighbours (one team slowing others). Priority classes and limits per team are required, not optional.
- **Spot capacity** saves money but makes deadlines less certain. Keep a dedicated minimum for embedding jobs that a product launch depends on.
- **MIG layouts are fixed per node pool.** So a change in the mix of models means new pools. Keep a few standard layouts, not one per team.
- **One platform in three environments** needs a team that can run it. If it has too little money, teams will build private pools again.

**Where this stops working:** ranking alone may be most of the fleet and run at the same level all day. Then sharing saves little. Model efficiency and hardware generation decide cost, not scheduling.

**Edge cases and exceptions:**

- **Model load time stops sharing.** A model that takes 10 minutes to load cannot borrow capacity for a 5-minute burst. Keep busy models loaded on reserved capacity, and share only what can start fast.
- **Spot nodes are taken away together.** A shortage in a region removes many nodes at once, often when live demand is also high. Never let the guaranteed class depend on spot.
- **The unit cost improves while users suffer.** Pushing more inferences onto each GPU can raise p99 to just under the target everywhere. Track the SLO margin (how far under), not only whether it is met.

#### Follow-up question and quick answer

> **Follow-up:** A product lead refuses to join the platform because their own pool "is always available". What do you offer?
>
> **Quick answer:** The guaranteed class. It is reserved capacity at least equal to their measured peak, never taken away. It has a published SLO, and its unit cost is shown next to today's. They lose nothing at peak and stop paying for their own idle time. Their quiet periods are used for batch work.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Q250. Twenty-five bank clusters at 28 percent utilisation](#perf-m05/h-q250-twenty-five-bank-clusters-at-28-percent-utilisation)

### Q286. Self-host a small model or rent a large one

> **Scenario.** A retail group's shopping assistant handles 30 million conversations a month on a managed large model. p95 reply time is 4 seconds, and finance says the cost per conversation cannot continue. A team suggests a small open model, tuned on their data, on the company's own GPUs. They say it is three times faster and a fifth of the cost. How do you compare total cost and speed fairly? Include quality, peak capacity, operations and model updates. What result would make you keep the managed model?

> **The idea:** A test at full load makes self-hosting look cheap. Compare the whole cost at real usage and equal quality.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the shopping assistant uses a large AI model rented by use, and finance says each conversation costs too much. A team says a small model on the company's own hardware would be three times faster and five times cheaper. That may be true in a test lab and false on a busy Saturday. So the comparison must include everything the real service needs.

**The everyday analogy:** a restaurant chain decides whether to cook in its own central kitchen or keep ordering from a catering company. The kitchen looks cheaper per meal if you count only one busy lunch. But it also needs cooks on quiet days, a backup kitchen, new menus every season and someone to fix the ovens. Where the analogy breaks: the catering company's prices fall every year as models get cheaper. So the comparison is only valid for a limited time.

#### Architectural answer

**1. Root cause / core challenge**

The team almost certainly measured at **full load in a test**: a full GPU, steady traffic, one region and today's model. Real use differs in four ways, and each changes the numbers:

- **Utilisation (share of time in use).** Self-hosted cost per conversation grows as 1 ÷ utilisation. When sized for peak, average use is often 30 to 40% (illustrative).
- **Redundancy (spare copies).** A second region or zone, plus N+1 spare capacity (one more than needed).
- **People and process.** On-call, platform upgrades, security patches, evaluation, safety filtering and monitoring.
- **Refresh.** Training the model again as the catalogue, rules and base models change.

**Worked example (illustrative):**

- 30 million conversations a month is about 1 million a day.
- If the peak hour has 10% of the day, that is 100,000 an hour, or **28 conversations a second**. The fleet is sized for that.
- Claimed cost at full load: 0.2 of the managed (rented) cost.
- At 35% average utilisation: 0.2 ÷ 0.35 = **0.57**.
- Add a second region and N+1 (× 1.3): **0.74**.
- The platform team, evaluation and refresh add a fixed cost. At this volume it might add 0.1: about **0.85 of managed**.

At 0.85 the decision is no longer about cost. It is about quality, speed at peak and risk.

**2. Production architectural fix**

Compare the options with a controlled test with agreed rules, not a debate.

1. **Compare four options, not two.** Model size × hosting: large managed, small managed, small self-hosted, and perhaps large self-hosted. A small **managed** model often gives most of the saving without the operations work, and people often forget to ask about it.
2. **Set the quality level first.**
   - Use one test set built from real conversations.
   - Score task success (correct product, correct policy answer), groundedness (answers match the sources), safety and handover to a human.
   - Include rare questions, not only the common ones.
   - A model that hands over 3% more conversations may cost more in staff time than it saves in tokens.
3. **Measure speed where it matters.** Replay a record of a peak hour against each option at peak concurrency, with streaming. Report time to first token and p95 full response. "Three times faster" with one user means nothing at 28 conversations a second.
4. **Calculate the cost of the whole service for 12 months:**

| Cost line | Managed | Self-hosted |
|---|---|---|
| Inference | Tokens × rate, after caching savings | GPUs sized for peak, at measured utilisation |
| Resilience | Included in the service | Second region, N+1 |
| People | Integration and evaluation | Also on-call, upgrades, security |
| Model refresh | Version upgrades and re-evaluation | Training again, re-evaluation, rollout |
| Exit and risk | Price and version changes | Hardware replacement, unused capacity |

5. **Run it with live traffic.** Send a copy of 5% of traffic to the best other option for two weeks (shadow test). Then A/B test on sales, problems solved and handovers.

**Who decides and how you measure:** an architecture and investment group (product owner, platform lead, finance and risk). They decide on cost per **solved** conversation at the p95 latency target, with quality the same or better.

**What keeps the managed model:**

- Total self-hosting cost is about 0.8 of managed or higher after allowing for risk (illustrative limit).
- Quality is worse on rare questions, or more conversations are handed over.
- p95 at peak is no better than managed once real concurrency is applied.
- Traffic is too uneven to keep owned GPUs busy.

The best answer is often a **router**. The small model handles the common intents where it is as good. The large managed model takes the rest.

**3. Key trade-offs**

- **Self-hosting** gives control of speed, data and model behaviour. It costs a platform team that is always needed.
- **Managed** gets price cuts and model upgrades for free. But versions change on the provider's timetable.
- **A router** saves from both. But it adds a classifier, two sets of evaluations and two ways to fail.

**Where this stops working:** volume may be much higher, or traffic steady enough to keep owned GPUs more than about 70% busy. Then self-hosting's fixed costs are spread over much more work, and it can clearly win. Run the comparison again when volume, model prices or traffic pattern change a lot.

**Edge cases and exceptions:**

- **The trained model only knows last season.** A model tuned on summer questions fails on the holiday returns policy. Test on recent traffic it has not seen, and budget a refresh before each peak season.
- **The peak arrives before the hardware.** GPU delivery can take months, and a launch can need more than the fleet has. Keep a managed backup route set up and tested.
- **Prices fall in the middle of the project.** A managed price cut can remove the business case before go-live. Plan a review point and price both options again.

#### Follow-up question and quick answer

> **Follow-up:** The team says the small model's quality is "the same", based on 200 sample conversations they scored. Is that enough?
>
> **Quick answer:** No. Two hundred samples cannot reliably show a two-point fall in the solved rate, and they are probably the easy, common questions. Use a test set of thousands, chosen from every type including rare ones. Also run a live A/B test on solved rate and handovers before you decide.

> 🔗 **Go deeper:** [Unit economics: cost per conversation and per resolved ticket](#llmops-finops/h-unit-economics-cost-per-conversation-and-per-resolved-ticket) · [Model routing and cascading](#llmops-finops/h-model-routing-and-cascading)

### Q287. EU data-zone deployments raise assistant latency

> **Scenario.** A European group with banking and retail divisions must process customer prompts inside the EU. So its assistants move from Global Standard to Data Zone Standard deployments. Afterwards p95 delay rises from 2.4 to 3.9 seconds, and 429s appear at the 11:00 and 20:00 peaks. Twelve apps are affected, and the business wants the old speed back. How do you get throughput back inside the data boundary, with reserved capacity, spreading over regions or changing the workload? How do you explain the choice to the risk committee?

> **The idea:** A smaller allowed area means a smaller pool of capacity. Reserve the steady load and rent the extra.

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** to keep customer prompts inside the EU, the company moved its AI assistants to a different deployment type. They now answer more slowly. At the two busiest times of day, some customers get an error instead of an answer. Twelve products have the problem at the same moment.

**The everyday analogy:** a hotel assistant used to book cars from any company in the country. A new rule allows only companies licensed in this city. At check-out time, every hotel assistant in the city calls the same few companies. The fix is to book cars in advance for the most important guests, and move the airport trips to quieter hours. Where the analogy breaks: the "city" is the whole EU zone. So opening booking desks in more EU regions may not give any more cars.

#### Architectural answer

**1. Root cause / core challenge**

The move made the pool of capacity smaller, not the model.

- Learn says Global Standard sends requests to any Azure region that has the model, and has the highest default quota.
- Data Zone Standard sends them only inside a zone that Microsoft defines, here the EU Data Boundary.

Three effects follow:

- **Peaks at the same time.** At 11:00 and 20:00 every EU workload is busy together. A global pool could use regions where people were asleep. The zone pool cannot.
- **Quota runs out.** The 429 errors mean the apps hit tokens-per-minute (TPM) or requests-per-minute limits.
  - Learn says Data Zone Standard quota is shared per model and version per data zone.
  - Since May 2026 quota has been moving to pools at subscription level, model by model (check the current docs).
  - Twelve apps use one shared pool.
- **Usage tiers.** Learn says that above a tenant's monthly usage tier, Standard latency "may be more than two times higher". The rise from 2.4 to 3.9 seconds is 1.6 times, which fits.

One option is closed. Priority processing works on Data Zone Standard only in the US zone. Learn lists EU Data Zone Standard as not supported.

**How to prove it:** split the Azure OpenAI request and latency measures by deployment and status code. Chart TPM per app against quota at the two peaks. Compare latency at the same output length, so longer answers do not look like a slower platform.

**2. Production architectural fix**

1. **Stop the harm you cause yourselves.** Put the twelve apps behind one API Management AI gateway, with an `llm-token-limit` per app. Make clients obey `Retry-After`, with jitter (a random extra wait). Clients that all retry together turn a 5% overload into a flood of 429s.
2. **Reserve the normal load, rent the extra.**
   - Buy **Data Zone Provisioned** throughput (PTUs, reserved capacity) for the steady load that customers see. Learn says it has less variation in latency.
   - Turn on **spillover** to a Data Zone Standard deployment in the same resource, as Learn recommends. Then requests that PTUs refuse with 429 are retried on pay-as-you-go automatically.
   - Size PTUs near the p90 of TPM in peak minutes, not the highest peak.
3. **Order the backends.** Use a priority-based API Management backend pool, PTU first, with a circuit breaker (stops sending to a failing backend) that obeys `Retry-After`. Before you add resources in more EU regions for "regional spread", confirm they add quota. If quota is shared per zone per subscription, they add resilience (safety against failure), not capacity.
4. **Change the pattern of work.**
   - Move work no customer is waiting for, such as call summaries and evaluation runs, to **Data Zone Batch** (50% cheaper, 24-hour target).
   - Move internal jobs away from the peaks.
   - Limit `max_tokens` per use case.
   - Send classification prompts to a smaller model.
5. **Guardrail.** Block the `GlobalStandard` SKU with Azure Policy in regulated subscriptions. Alert on the 429 rate per app, and on PTU use above 90% at peak.

```mermaid
flowchart LR
  apps["Twelve assistant apps"] --> gw["API Management<br/>token limit per app"]
  gw --> ptu["Data Zone Provisioned<br/>base load"]
  ptu -- "429 spills over" --> dzs["Data Zone Standard<br/>burst"]
  gw --> batch["Data Zone Batch<br/>summaries, evaluations"]
```

**Showing it to the risk committee.** Explain it as one boundary and three ways to pay for speed inside it, using the table below. None of them moves data out of the zone. The committee confirms the boundary.

The AI platform owner decides capacity inside it. FinOps reports cost per thousand conversations next to each app's p95 every month.

**3. Key trade-offs**

| Option | Latency and 429s | Cost | Risk |
|---|---|---|---|
| Data Zone Provisioned plus spillover | Least variation for the normal load | Reserved PTUs, paid when idle | Wrong size wastes money |
| More Data Zone Standard quota | Helps 429s. Variation stays. | Pay per token | Quota can become tight again |
| Workload shaping and Batch | Frees peak capacity | Cheaper | Some outputs arrive hours later |
| Back to Global Standard | Old performance | Cheapest | Breaks the data boundary. Not an option. |

**Where this stops working:** the peak may be much higher than the normal load, for example four times higher for two hours a day. PTUs sized for the normal load then leave most of the peak on spillover.

The spillover goes to the same limited zone pool. The answer is then smaller models and fewer tokens per answer, not more capacity.

**Edge cases and exceptions:**

- **The EU zone may include EFTA countries** (such as Norway and Switzerland, which are not EU members). Learn says the zone follows the EU Data Boundary, which can include Norway and Switzerland, and regions can be added without notice. If a regulator means "EU member states only", ask legal to confirm it fits before you buy PTUs.
- **Spillover is not free.** The service tries the provisioned deployment first, which can add delay to spilled requests. Long requests rejected with a 400 error also spill.
- **A noisy neighbour in your own tenant.** Usage tiers count tokens across every subscription in the tenant. A batch experiment in another division can push the tenant over its tier and slow every assistant. Put batch work on Batch deployments. Learn says usage tiers do not apply to Global Batch (check the current docs for Data Zone Batch).

#### Follow-up question and quick answer

> **Follow-up:** Product asks to send prompts with no customer data to Global Standard to get the speed back. Do you agree?
>
> **Quick answer:** Only for content the system creates, such as artificial test traffic. Text that customers type can contain personal data, whatever the app intends. A classifier that decides "no customer data" becomes a control that the risk committee must own and audit. Keep customer traffic in the zone and fix capacity there.

> 🔗 **Go deeper:** [Q284. Forty-six AI apps with stranded provisioned throughput](#perf-m06/h-q284-forty-six-ai-apps-with-stranded-provisioned-throughput) · [Part 5: Provisioned vs pay-as-you-go, the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even) · [Unit economics: cost per conversation and per resolved ticket](#llmops-finops/h-unit-economics-cost-per-conversation-and-per-resolved-ticket)

> **Mini-challenge:** A bank's mortgage assistant takes 700 ms to its first token, then writes 600-token answers at 40 tokens a second. A policy check then runs on the whole answer for 1.2 s before anything is shown. A vendor offers a model with a 350 ms time to first token that writes 35 tokens a second, and promises customers will "see answers twice as fast". Predict the real effect, and say what you would change instead.

<details><summary>Answer</summary>

Split the wait.

- Today: 0.7 s to the first token, plus 600 ÷ 40 = 15 s of decode (writing), plus the 1.2 s check.
- So the customer sees nothing for **16.9 s**. Decode is 89% of it ([Q282](#perf-m06/h-q282-fifteen-hundred-token-dispute-summaries-take-30-seconds)).
- The new model: 0.35 + 600 ÷ 35 (about 17.1 s) + 1.2 ≈ **18.7 s**.
- Halving time to first token saves 0.35 s. The slower writing costs 2.1 s.
- The offer is about 11% **slower**.

The real changes are output length and when text is shown ([Q279](#perf-m06/h-q279-compliance-check-holds-back-the-first-token)).

- Limit answers with a structured format to, say, 250 tokens (illustrative): 0.7 + 6.25 + 1.2 ≈ 8.2 s.
- Then stream and check sentence by sentence. Say the first 30-token sentence takes 0.75 s and a check per sentence takes 0.3 s (both illustrative). The first words then appear after about 1.8 s.
- Keep the whole-answer check only for requests that truly need it, such as advice on what suits a customer.

</details>

## Web and mobile front-end performance (Q288–Q295)

### Q288. Client-rendered listing pages miss LCP at 4.1 seconds

> **Scenario.** A fashion shop's product list pages are a single-page app built in the browser. Real-user data shows a p75 Largest Contentful Paint of 4.1 seconds on mobile, against the 2.5-second "good" limit. This is because the main image is requested only after 1.4 MB of JavaScript has loaded and run. The team suggests server-side rendering (the server builds the page), but peak traffic is 20 times normal and those servers would need to grow with it. What gets LCP below 2.5 seconds? How do you compare SSR, streaming, static pages and edge caching against server cost at peak?

> **The idea:** The main image can't appear until the browser knows about it and fetches it. Don't make it wait for scripts.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** on phones, the main product picture on the listing page takes about four seconds to appear. By then many shoppers start to leave. The picture waits for a large package of code to download and run first. The obvious fix, building pages on servers, looks expensive on sale days.

**The everyday analogy:** a museum keeps its most famous painting in the dark. It stays dark until each visitor has collected a thick guide booklet at the door and finished reading it.

- Lighting the painting as soon as the visitor walks in costs nothing extra.
- Printing a new booklet for every visitor would be expensive. But nobody needs a personal booklet for a painting that looks the same to everyone.

Where the analogy breaks: a listing page is not quite the same for everyone, because prices, stock and order change during the day. So the "printed" copy must expire quickly.

#### Architectural answer

**1. Root cause / core challenge**

LCP (Largest Contentful Paint) is the time until the largest visible item appears. web.dev splits it into four parts: time to first byte (TTFB), **resource load delay**, resource load duration and element render delay. It says resource load delay should be close to zero.

Here it is most of the 4.1 seconds, because the browser cannot find the hero (main) image until JavaScript builds the page.

An illustrative time budget for a mid-range phone on a slow 4G connection:

| Part | Today | After the fix |
|---|---|---|
| TTFB | 0.4 s | 0.3 s from the edge cache |
| Resource load delay | 2.6 s: download, parse and run 1.4 MB, then fetch data | about 0.1 s: image found in the HTML |
| Load duration | 0.8 s | 0.6 s with an image of the right size |
| Render delay | 0.3 s | 0.2 s |
| **LCP** | **4.1 s** | **about 1.2 s** |

The worry about SSR (server-side rendering: the server builds the HTML) assumes its cost grows with traffic. It really grows with **cache misses** (requests the cache cannot answer). Category listing pages are the same for every visitor, so they can be cached at the edge (servers close to users).

**Worked example:**

- Normal render load is R pages a second, and the peak is 20R.
- If the edge answers 95% of requests (hit ratio), the origin server renders 20R × 0.05 = **R**, the same as a normal day.
- At 80%, it renders 4R.
- So the hit ratio, not SSR, decides the server bill.

**How to prove it:** use the `web-vitals` attribution build in real-user monitoring (RUM) to report the four parts at p75 for each page template. Confirm the order of requests with a test waterfall chart.

**2. Production architectural fix**

1. **This week, make the image easy to find, without SSR.** Serve a fixed HTML page per category that contains the hero `<img>` with `fetchpriority="high"`. Or preload it. web.dev warns against giving high priority to more than one or two images, and against lazy loading (loading late) the LCP image.
2. **Build the top of the page on the server, and cache it at the edge.**
   - Build the top categories in advance, at build time or on the first request.
   - Serve them through Front Door with a clear `Cache-Control: public, s-maxage=...` and a short TTL.
   - Purge (remove) by path when prices change.
   - Use streaming SSR only for cache misses, so the `<head>` and main image markup arrive before the slow data.
3. **Keep personal parts off the cached page.** Load "recommended for you", basket count and member prices in the browser after LCP. Use a separate route that is not cached. Learn recommends separate routes for fixed and changing content, with caching turned off for the changing ones.
4. **Make the JavaScript smaller.** Split code by route, delay widgets lower down the page, and hydrate (make interactive) the product grid in stages. LCP no longer needs this once the HTML carries the image, but INP (response to taps) does.
5. **Use the right image size.** Use `srcset` and `sizes` with AVIF or WebP (newer image formats), served from the edge.
6. **Guardrail.** Set a budget per template in CI (the automated build): test LCP and JavaScript bytes on a slowed mobile setup. Alert on real-user p75 LCP per template, and check the edge hit ratio on the sale-day dashboard.

**3. Key trade-offs**

| Choice | LCP gain | Cost at 20x peak | Catch |
|---|---|---|---|
| Static shell plus preload | Large | Almost none | Grid still built in the browser |
| Static generation | Largest | Build time only | Old until rebuilt or purged |
| SSR cached at the edge | Large | Grows with misses | Purging must be done carefully |
| Streaming SSR uncached | Moderate | Grows with traffic | Most expensive at peak |

**Where this stops working:** the listing may become personal for each shopper, for example ordered by each user's history. Then the edge hit ratio falls sharply and server cost grows with traffic again. Keep the page frame and main image the same for everyone, and fetch the personal order in the browser.

**Edge cases and exceptions:**

- **A missing `Cache-Control` header.** Learn says that without one, Front Door caches for a random time of one to three days. One forgotten header on a page with prices shows old prices during a sale. Make a clear header a release check.
- **Cookies on cacheable responses.** Front Door removes `Set-Cookie` from cacheable responses. If the server sets a session cookie on the listing HTML, shoppers lose it without any warning. Set cookies on API routes, not on cached pages.
- **The LCP element changes.** On narrow screens a heading or advert banner can be the LCP element instead of the main image. Check the reported element in real-user data before you tune the wrong thing.

#### Follow-up question and quick answer

> **Follow-up:** The team releases SSR and LCP falls to 2.1 seconds, but INP gets worse. Why?
>
> **Quick answer:** The page now looks ready before hydration has finished. So the first taps arrive while the main thread is busy. Hydrate in stages, starting with the filters and product grid that shoppers touch first. Remove the JavaScript that SSR made unnecessary.

> 🔗 **Go deeper:** [LCP: four parts, and what moves each](#ng-ssr/h-lcp-four-parts-and-what-moves-each) · [INP: the SSR trap](#ng-ssr/h-inp-the-ssr-trap) · [Q108. Personalised product pages defeat the edge at 60x](#perf-m03/h-q108-personalised-product-pages-defeat-the-edge-at-60x)

### Q289. Thirty-four tags push checkout INP to 480 ms

> **Scenario.** A homewares shop's checkout has a p75 Interaction to Next Paint (delay after a tap) of 480 ms. This is on mid-range Android phones, and is more than twice the 200 ms "good" limit. Traces show long tasks from 34 marketing and analytics tags loaded through a tag manager. A basket component also redraws the whole page on every key press in the address form. How do you find and split the long tasks? What rules do you put on outside tags so marketing cannot silently undo the fix?

> **The idea:** The browser can't respond to a tap while a long script runs. Remove or split the long tasks.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** on ordinary Android phones, the checkout page freezes for about half a second after a tap or key press. Shoppers typing their address feel the page working against them. Some give up at the last step, which is the most expensive place to lose a sale.

**The everyday analogy:** one person runs a tea stall at a station. Customers queue, but the owner also stops to talk with each of 34 sales agents who walk up. And every time a customer says one letter of their order, the owner makes the whole tray again. Customers wait because the owner is busy with other things when they speak, not because tea is slow. Where the analogy breaks: a browser cannot ask a script to wait once it has started. A long task runs to the end. So the fix is to cut work into short pieces before it runs.

#### Architectural answer

**1. Root cause / core challenge**

INP (Interaction to Next Paint) measures how long the page takes to respond. web.dev defines it as the delay of the slowest click, tap or key press on the page, ignoring one extreme value for every 50 interactions.

Good is 200 ms or less. Poor is above 500 ms. At 480 ms, the checkout is close to poor.

Each interaction has three parts, and this page is slow in two:

- **Input delay.** A key press arrives while a tag (third-party script) is running a long task, so the response waits.
- **Processing time.** The basket component draws the whole page again on every key press.
- **Presentation delay.** A big page update means an expensive layout and paint (drawing).

**Worked example (illustrative):**

- 480 ms = 220 ms waiting behind a tag task + 190 ms redrawing the page + 70 ms layout and paint.
- Fixing only the redraw leaves about 290 ms, still too slow.
- Fixing only the tags leaves about 260 ms.
- You need both.

**How to prove it:** add the `web-vitals` attribution build. It reports which element was used, and splits each interaction into input delay, processing and presentation delay. Add the Long Animation Frames API (Chromium browsers only; check current support).

It names the script URL behind each long frame. Group by script source: that is the cost of your tags, in milliseconds.

**2. Production architectural fix**

1. **Fix the redraw (engineering owns this).**
   - Keep the address form's state inside the form.
   - Calculate basket totals again only when an input that affects them changes, such as the postcode once it is complete.
   - Memoise (save and reuse) the basket view.
   - A key press should change one field, not the page.
2. **Break up the remaining long tasks.** Split validation and analytics calls into small pieces. Pause between them with `scheduler.yield()` where it exists. MDN lists it as not Baseline (not in all main browsers), so check for it first and use `setTimeout` if it is missing. Update the screen first and record data after.
3. **Remove tags from checkout.** Check all 34:
   - Remove tags with no owner, or with no report that anyone reads.
   - Load the rest after the page can be used, or only after the user agrees (consent).
   - Move conversion tracking pixels to the order confirmation page, where nothing is typed.
   - Where the supplier supports it, send events through a server-side tagging endpoint. Then the page sends one message instead of running 34 scripts.
4. **Manage tags so the fix lasts.**
   - **A tag register.** Every tag has an owner, a purpose, a list of allowed pages and an end date. Checkout allows only a short list of essential tags, such as payment fraud and core analytics.
   - **A main-thread budget.** (The main thread does the page's work.) Tags on checkout may use, say, 50 ms of it in a slowed test run (illustrative). An automatic test of the checkout journey, with the live tag manager, runs every night. A failure is visible to everyone.
   - **Technical enforcement.** A Content Security Policy `script-src` allow list on checkout means a new supplier domain cannot load without an engineering change. Marketing still uses the tag manager, but cannot add new sources.
   - **Tracing in production.** RUM records the tag manager version, so a worse INP can be linked to the publish that caused it.

**3. Key trade-offs**

| Lever | INP gain | Cost |
|---|---|---|
| Local form state, memoised basket | Large. Engineering owns it. | Code rework and regression tests |
| Yielding | Moderate | Total work takes slightly longer |
| Fewer and later tags | Large on checkout | Marketing loses some tracking data |
| Server-side tagging | Large | A new service to run. Supplier support differs. |
| CSP allowlist | Stops it getting worse again | Adding new suppliers is slower |

**Where this stops working:** on cheap phones, the framework's own code may fill the main thread. Then removing tags and memoising will not reach 200 ms. You need less JavaScript on checkout overall: a lighter checkout built on the server, with only small interactive areas (islands).

**Edge cases and exceptions:**

- **Test tools do not measure INP.** It needs a real interaction. Test runs report Total Blocking Time (TBT) as a stand-in. So block releases in CI on TBT, and confirm with real-user INP after release.
- **CrUX is Chrome only.** (CrUX is Google's real-user data from Chrome.) It leaves out Chrome on iOS and Android WebView. If many shoppers check out inside a social app's built-in browser, your RUM sees them and CrUX does not.
- **Consent banners count too.** A consent tool that loads every approved tag the moment the shopper clicks "accept" creates a long task on that click. Spread the loading over several idle periods.

#### Follow-up question and quick answer

> **Follow-up:** Marketing says server-side tagging loses data their tools need. How do you settle it?
>
> **Quick answer:** Run a two-week split test: half the checkout traffic uses tags in the browser, half uses server-side events. Compare tracked sales with INP and completed checkouts. If the tracking loss is smaller than the gain in completed checkouts, the data settles it. Keep browser tags only for suppliers that cannot take server events, and only on the confirmation page.

> 🔗 **Go deeper:** [What this has to do with INP](#ng-change-detection/h-what-this-has-to-do-with-inp) · [Real-user Core Web Vitals](#ng-ssr/h-real-user-core-web-vitals)

### Q290. Twenty-two SDKs delay app start to 4.8 seconds

> **Scenario.** A social app's Android cold start (opening from closed) is now 4.8 seconds at p90. Data shows users who wait more than three seconds are twice as likely to leave the first session. Profiling shows 70% of start-up goes on setting up 22 SDKs (code libraries) on the main thread and waiting for remote settings before the first feed screen. How do you reorganise start-up, with lazy set-up, cached settings, baseline profiles and a first feed page fetched early? How do you stop the number creeping back?

> **The idea:** Work done before the first screen delays it. Start only what that screen needs, and leave the rest for later.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the app takes almost five seconds to show its feed when it is opened from closed. People who wait more than three seconds are twice as likely to give up on their first visit. For a social app, that first visit decides if a new user ever comes back.

**The everyday analogy:** a shopkeeper arrives to open her shop. Before serving anyone, she unlocks 22 cupboards one by one, including the spare parts cupboard nobody needs before noon. Then she waits by the phone for head office to read out today's prices, although yesterday's list is on the wall. Customers stand outside the whole time. Where the analogy breaks: some cupboards hold the fire extinguisher. A crash reporter must be ready before anything can go wrong. So "open later" does not suit every SDK.

#### Architectural answer

**1. Root cause / core challenge**

A cold start means opening the app when it is not already in memory. Two things delay the first screen, and neither is the feed:

- **SDK start-up on the main thread.** (An SDK is a third-party code library.) 70% of 4.8 s is about **3.4 s**. It is spent in `Application.onCreate` and content provider start-up code, plus the wait for remote config (settings from a server).
- **A network call that everything waits for.** The app may block while it fetches remote config on a slow mobile network. That adds one round trip to every cold start, and sometimes a very slow one.

Android vitals treats a cold start of 5 seconds or more as excessive. It measures time to initial display (TTID, first screen drawn). A 4.8 s p90 is just under that line, so many users are already over it.

The business measure is the first screen with the feed. That is closer to time to full display (TTFD). Report it with `reportFullyDrawn`, or `ReportDrawnWhen` in Compose.

**Worked example:**

- 4.8 s × 70% = 3.36 s of SDK and config work.
- Say only four SDKs truly need to start before the first screen. Together they cost about 0.4 s (illustrative). Config comes from the cache.
- Start-up becomes 4.8 − 3.36 + 0.4 = **about 1.8 s**, before any compiler gains.

**How to prove it:** record a cold start in Perfetto (a tracing tool), using the Android App Startups view and the main thread. Add `Trace` sections around each SDK's start-up code. Use Macrobenchmark's start-up test on a cheap real phone for repeatable numbers.

**2. Production architectural fix**

1. **Sort all 22 SDKs into three groups:**
   - *Before first screen:* crash reporting, and a minimal sign-in and session check.
   - *After first screen:* analytics, attribution (which advert brought the user), ads, chat and so on.
   - *On first use:* payments, maps, the camera editor.

   Move content provider start-up code to the Jetpack App Startup library, so "later" is clearly defined. Android's advice is lazy start-up (only when needed), through singletons or dependency injection such as Hilt. Hold analytics events in memory until that SDK starts.
2. **Do not wait for remote config.**
   - At start, use the last fetched values. On first install, use default values shipped inside the app.
   - Fetch new values in the background. Apply them at the next launch, or at a safe screen change.
   - Anything that truly needs a new value, such as a forced upgrade check, runs in parallel and interrupts only if needed.
3. **Load the first feed page early.**
   - Save the last feed page on the phone and show it at once, marked as refreshing.
   - Fetch page one while the rest of start-up runs, not after it.
   - Schedule a background fetch with WorkManager on networks with no data charges, so tomorrow's cold start has new content.
4. **Compile the start-up code in advance.**
   - Ship Baseline Profiles and a Startup Profile (lists of code to prepare early). Create them with the Baseline Profile Gradle plugin and Macrobenchmark.
   - Android's docs say Baseline Profiles make code run about 30% faster from the first launch.
   - Startup profiles also improve the DEX layout (order of code in the app file). This needs R8 with full optimisation.
5. **Stop the slow growth.**
   - **A CI budget.** Run Macrobenchmark `StartupTimingMetric` on one fixed cheap phone for every release candidate. Fail the build if median or p90 TTID gets worse by more than, say, 5% (illustrative).
   - **Rules for new SDKs.** A new SDK needs an owner, a start-up group (before, after or on first use) and a measured start-up cost. The default is "on first use".
   - **Watch real users.** Alert on Play vitals and your own TTFD at p90, by release and device type.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Deferred SDKs | Largest gain | Early analytics arrive later. Held events can be lost if the app is closed. |
| Cached config | Removes a network call | Users have old settings for one launch |
| Cached first feed | Content at once | Slightly old. Private data is stored on the phone. |
| Baseline Profiles | Faster code from install | Build pipeline work. Gain differs by app store. |

**Where this stops working:** at some point only crash reporting and the first screen drawing are left. The cost is then the screen itself: many nested parts and heavy first drawing on slow processors. The next step is a simpler first screen, not more delaying.

**Edge cases and exceptions:**

- **Installs from outside Google Play.** Android's docs note that some other app stores may not apply Baseline Profiles at install. Users then see no gain until the phone optimises the app in the background, probably overnight. In growth markets with many such installs, measure by install source.
- **Delayed SDKs that crash later.** An analytics SDK may now start on a background thread and crash there, in the middle of a session. Run every delayed start inside a try-catch, with an off switch in config.
- **Warm starts hide the problem.** (A warm start is when the app is already in memory.) Developers reopen such an app and see one second. Test after fully stopping the app, as Macrobenchmark's cold start does.

#### Follow-up question and quick answer

> **Follow-up:** The ads team says delaying their SDK reduces ad income in the first session. What do you do?
>
> **Quick answer:** Measure both sides, with a group of users kept on the old version. Users who start faster and stay longer usually see more ads later than they lose in the first five seconds. If the ads SDK must be ready early, start it on a background thread just after the first screen. That loses only milliseconds of ad time.

> 🔗 **Go deeper:** [Q311. Weekly app release regresses start time for millions](#perf-m06/h-q311-weekly-app-release-regresses-start-time-for-millions) · [Q90. Six cold TLS connections per mobile checkout](#perf-m02/h-q90-six-cold-tls-connections-per-mobile-checkout)

### Q291. Offline-first balances on 2G networks

> **Scenario.** A mobile bank is entering markets where many customers use 2G and busy 3G. From login to first balance takes nine seconds at p75, and 18% of sessions time out. Product wants an offline-first app that shows the last known balance at once and updates in the background. The risk team worries that customers may act on an old balance. How do you design caching, syncing and data size for poor networks, and how do you show data age so speed never misleads anyone?

> **The idea:** On weak networks, each round trip is slow. Make fewer trips, send less, and show how old saved data is.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** in the new markets, customers wait nine seconds to see their balance. Almost one session in five gives up with a timeout. Showing the last known balance at once would feel fast. But a customer who sees an old balance may spend money they no longer have. So the app must never hide how old the balance is.

**The everyday analogy:** you write your bank balance in pencil in a pocket diary, with the date next to it.

- Looking at the diary takes no time, and it is usually close enough to decide about buying lunch.
- But you would call the bank before paying rent.
- If the date was last month, you would not trust the number at all.

Where the analogy breaks: the diary cannot tell you about a card payment that is still pending (not yet final). The app can show pending items it already knows about. It must not act as if there are none.

#### Architectural answer

**1. Root cause / core challenge**

On 2G and busy 3G, the bandwidth (data speed) is low. But the **round-trip time (RTT)**, the time for a request to go and a reply to come back, does the damage. From login to first balance there is probably a chain of round trips, one after another. Each costs hundreds of milliseconds.

**Worked example (illustrative):**

- Say the RTT is 700 ms and the journey makes 8 round trips one after another.
- They are: DNS, TCP, a TLS 1.2 handshake (two round trips), token exchange, then profile, accounts and balances calls.
- That is 5.6 s.
- Add 40 KB of JSON at a real speed of 100 kbps: 40 × 8 = 320 kb, or 3.2 s.
- The total is **about 8.8 s**, close to the nine-second p75.
- Say the client times out at 10 seconds, and the session at the 82nd percentile takes 10 seconds. Then **18%** of sessions time out, as seen.

So the timeout is a symptom. The cure is fewer round trips and fewer bytes.

**How to prove it:** split real-user timings by network type and phase (DNS, connect, TLS, each API call). Then repeat the journey in the lab on a simulated 2G connection.

**2. Production architectural fix**

1. **Reduce round trips.**
   - Use TLS 1.3 with session resumption (reusing an earlier secure session), and one long-lived HTTP/2 or HTTP/3 connection.
   - Renew tokens in the background before they expire, not during login.
   - Add a "home summary" endpoint in a backend-for-frontend (BFF, a server made for this app). It returns the accounts and balances in one call.

   Eight round trips become two or three: about 2 s at a 700 ms RTT.
2. **Reduce bytes.**
   - Send only what the first screen shows: perhaps 1 to 2 KB compressed, with no transaction history.
   - Use conditional requests (`ETag` with `If-None-Match`). An unchanged balance then costs a 304 ("not modified") response with no body.
   - Load history later, one page at a time.
3. **Design to work offline first, and be honest about age.**
   - Save the last balance on the phone, encrypted with a key in the Android Keystore or iOS Keychain. Delete it on logout.
   - Mark it with the **server's "as of" time for the ledger**, not the time the phone received it.
   - Show it by these rules, agreed with the risk team:

| Age | What the customer sees |
|---|---|
| Under 1 minute | Balance as normal |
| 1 minute to 24 hours | "Balance at 09:14, updating" with a spinner |
| Over 24 hours | Greyed out: "Last updated 3 days ago, may have changed" |

   - Show pending items the app knows about. Label the "available" and "ledger" balances clearly and separately.
4. **A saved balance must never approve anything.** Payments and transfers always check the live balance on the server. The saved value is only for reading. If the customer starts a payment while offline, queue it with an idempotency key (so it cannot be paid twice). Show "not sent yet" until the server confirms.
5. **Update in the background.** Schedule updates with WorkManager (or the iOS equivalent) when there is a network connection. A push message saying "balance changed" starts an update. It does not contain the amount. So no balance appears on the lock screen unless the customer chooses that.
6. **Make timeouts fit the network.** Set separate connect and read timeouts, longer on networks known to be slow. Make retries idempotent. Show saved data while they run, so a slow network shows a spinner, not an error.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| One summary call | Fewer round trips | A BFF to own and version |
| Cached balance with labels | Screen appears at once | An old balance may be misread. Data is stored on the phone. |
| Delta and 304 responses | Fewer bytes | The server must produce stable ETags |
| Push-triggered sync | Fresh without repeated asking | Push delivery is unreliable in some markets |

**Where this stops working:** customers who share phones, or use basic feature phones, gain little from saving data on the phone, and others may see their balance. For them, a simple USSD or SMS (text message) service or a very small web page is better than an offline-first app.

**Edge cases and exceptions:**

- **A wrong phone clock.** A phone with a wrong date makes "updated 2 minutes ago" false. Calculate age from the server's "as of" time plus a monotonic timer (one that only counts forward) since the fetch. Never use the phone's clock alone.
- **A balance before login.** Showing the saved balance before the fingerprint or face unlock is fast. But whether to show it is a decision for the risk team, not engineering. By default, show it only after unlock.
- **Two devices, one account.** A transfer made on a tablet does not reach the phone's saved copy until the next update. Show the "as of" time, and mark the copy old when the "balance changed" push arrives.

#### Follow-up question and quick answer

> **Follow-up:** The risk team asks you to prove customers are not acting on old balances. What do you measure?
>
> **Quick answer:** At the start of each payment, record the age of the saved balance. Also record how often the server's live check refuses a payment that the saved balance would have allowed. Report both for each market every month. If refusals rise, grey out the balance at a younger age.

> 🔗 **Go deeper:** [Q91. Two-megabyte feed pages on 3G networks](#perf-m02/h-q91-two-megabyte-feed-pages-on-3g-networks) · [Deep dive 4 · Offline delivery and multi-device sync](#sd-case-chat/h-deep-dive-4-offline-delivery-and-multi-device-sync)

### Q292. Nine of twenty-five brand sites fail Core Web Vitals

> **Scenario.** A retail group runs 25 brand websites on three front-end frameworks, built by its own teams and four agencies. Real-user data from Chrome shows nine sites failing Core Web Vitals on mobile, and the slowest also sell the least on mobile. Each brand's marketing team adds its own tags and media. How do you decide whether to move brands onto one front-end platform, set group speed rules with real-user monitoring, and show the return brand by brand?

> **The idea:** A shared platform fixes some speed problems, not all of them. Measure real users first.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** nine of the company's 25 shop websites are slow on phones by Google's own measure, and the slowest sell the least. Each brand built its site its own way, with different agencies, and each adds its own tracking and pictures. Leaders must choose: rebuild everyone on one shared platform, or set and enforce a group standard. They also want to know where the money comes back.

**The everyday analogy:** a shopping centre has 25 shop fronts built by different builders. In nine, the door sticks, and those shops sell the least.

- The owner can rebuild every entrance to one design.
- Or publish a door standard and check against it, and rebuild only for shops whose door keeps sticking.

Where the analogy breaks: shoppers can see a sticking door. The customers lost by a slow site are invisible unless you measure them in field data (data from real users).

#### Architectural answer

**1. Root cause / core challenge**

Core Web Vitals are Google's three speed measures: LCP (main content appears), INP (response to taps) and CLS (how much the page moves around). Three separate problems hide in "nine sites fail":

- **Measurement.**
  - CrUX (Google's real-user data) comes from Chrome only. It leaves out Chrome on iOS, Android WebView and other Chromium browsers.
  - It covers only pages and origins (sites) with enough visitors.
  - The CrUX API reports a moving 28-day window, and site-level data mixes every page template together.
  - A brand whose visitors mostly use iPhones may be judged on a small part of its shoppers.
- **Cause.** Slow sites selling worst is only a correlation (they happen together). Weak brands may also have weak products or prices. Before spending, estimate how much sales rise per second of faster LCP for *your* shoppers.
- **Ownership.** With four agencies and 25 marketing teams, nobody owns speed. Each new tag or video makes sense alone, and together they make a slow site.

**Worked example (illustrative):**

- A brand has 2 million mobile visits a month, and 1.8% end in an order (conversion).
- A test shows 5% more conversion (relative) when LCP falls below 2.5 seconds.
- That is 2,000,000 × 0.018 × 0.05 = **1,800 extra orders a month**.
- Multiply by the profit margin per order, and compare with the fix's cost in team-weeks.
- Do this for each brand. A small brand with the same problem may never earn back a migration.

**2. Production architectural fix**

1. **Measure first (months 0 to 3).**
   - Add one real-user monitoring (RUM) script to all 25 sites. It reports LCP, INP and CLS by template and device, with sales events.
   - Keep CrUX as the outside scorecard.
   - Run speed experiments on two or three brands, such as an image or tag fix with a group kept on the old version. This gives your own estimate of sales gain per second.
2. **Set a group standard.**
   - **Targets.** At p75 on mobile: LCP 2.5 seconds or less, INP 200 ms or less, CLS 0.1 or less (web.dev's "good" limits).
   - **Budgets.** A JavaScript and image budget per template, and a budget for third-party tags per page.
   - **Contracts.** Agency work contracts include the standard as conditions for acceptance. Releases that break it are not accepted.
3. **Share tools before frameworks.** These cut the most work without a migration:
   - one image pipeline at the edge (resize, modern formats, caching)
   - one tag register and consent tool, with an allowed list per brand
   - shared design system components with good speed built in
4. **Decide about the platform brand by brand.** Move a brand onto the shared front-end platform when:
   - its framework is near the end of its life,
   - it still misses the standard after two rounds of fixes, or
   - its plans need features the platform already has.

   Leave brands that meet the standard where they are.
5. **Rules and money.**
   - The **group digital design authority**, led by the CDO (chief digital officer), owns the standard and the exceptions.
   - In year one the platform is paid from a share taken from brand budgets. After that, each brand is charged.
   - Each brand's managing director approves its ROI (return on investment) case.
   - Measure success each quarter: brands passing on real-user data, and mobile conversion compared with the group kept on the old version.

**3. Key trade-offs**

| Path | Gain | Cost |
|---|---|---|
| Standards plus RUM only | Cheap, fast, brands stay independent | Depends on enforcement. Three technology stacks remain. |
| Shared capabilities | Large gains in images and tags | A central team to pay for |
| Full platform migration | Lowest long-term cost per brand | Large one-time cost, brands resist, migration risk |

**Where this stops working:** the slowness may come from each brand's content choices, such as large videos that play automatically and 20 tags. Then a shared platform only serves slow pages faster. The answer is the tag and media budget, enforced by the design authority, not technology.

**Edge cases and exceptions:**

- **Field data is slow to change.** A fix released today takes up to 28 days to show fully in CrUX. Judge releases by your RUM, and the scorecard by CrUX.
- **Sites too small for CrUX.** The smallest brands may have no CrUX data at all. Use RUM as the official data for them. Do not report them as "passing" by default.
- **Site averages hide templates.** A brand can pass for the whole site while its listing pages fail, because fast content pages get most of the traffic. Set and report budgets per template.

#### Follow-up question and quick answer

> **Follow-up:** A brand's managing director says the site is fast on their own phone, so the data must be wrong. What do you show them?
>
> **Quick answer:** Their real-user results by device type: p75 on mid-range Android compared with p75 on top phones. Then a session replay or a picture-by-picture view of the slow group. Managers' phones and office Wi-Fi are the fastest 5% (p5), not the p75.

> 🔗 **Go deeper:** [Real-user Core Web Vitals](#ng-ssr/h-real-user-core-web-vitals) · [Q83. Twenty-five brands and two CDNs purge at different speeds](#perf-m02/h-q83-twenty-five-brands-and-two-cdns-purge-at-different-speeds)

### Q293. Fourteen micro-frontends each bundle their framework

> **Scenario.** A social platform's web app is made of 14 micro-frontends (separately built page parts) owned by 14 teams. Each includes its own copy of the UI framework and design library. The home page now sends 3.2 MB of JavaScript, p75 INP is 410 ms, and no team's own budget looks wrong. How do you control shared libraries and runtime assembly across teams? How do you share one page speed budget between them? When do micro-frontends cost more than the team independence they give?

> **The idea:** Each team may meet its own budget while the page as a whole is too heavy. Share libraries and set one page budget.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the home page is built from 14 parts, each owned by a different team. Each team includes its own copy of the same heavy toolkit. So phones download and run the toolkit 14 times. Each team's own part looks fine. Only the whole page is slow, and nobody owns the whole page.

**The everyday analogy:** a food hall has 14 stalls. Each stall brings its own diesel generator, although the building has mains power. Each generator is a sensible size, so no stall manager sees a problem, but the noise and fumes fill the hall. The fix is a shared power supply with rules on who can use how much. Where the analogy breaks: stalls on mains power cannot each choose a different voltage. Micro-frontends (page parts built and released by separate teams) can each want a different framework version. Forcing one version has a real cost.

#### Architectural answer

**1. Root cause / core challenge**

Each team's budget is for its own bundle (code package), so a team cannot see the duplication. The browser pays for the total: download, read, compile and run. All of it is on the main thread, on the device with the least processor power.

**Worked example (illustrative):**

- Say the framework plus the design system library is 170 KB of JavaScript per copy.
- Fourteen copies are 14 × 170 = **2.4 MB** of the 3.2 MB home page.
- One shared copy makes the page about 3.2 − 2.4 + 0.17 = **about 1 MB**, before any other improvement.
- Fourteen framework runtimes also mean fourteen schedulers and fourteen copies of the same work at start-up. This adds to the 410 ms INP (response delay).

**How to prove it:** analyse the bundles of the complete page, not of each team, and group by package name. Then use Long Animation Frames data in real-user monitoring (RUM) to name the remote (team's part) whose script runs during slow interactions.

**2. Production architectural fix**

1. **Share the runtime.**
   - With Module Federation (a way to load code from separate builds), declare the framework and design system as `shared` with `singleton: true` and a `requiredVersion` range.
   - The webpack docs say a singleton allows only one version. If versions do not match, it warns and uses the copy already loaded.
   - Or use an import map (a browser list that says where each package comes from) to load the framework once for every remote. MDN lists import maps as Baseline (in all main browsers) since March 2023.
2. **Manage versions centrally.** The platform team owns one release timetable for the framework and design system. For example, one major version at a time, with 90 days to upgrade (illustrative). A remote on an unsupported version fails the page build.
3. **Set one page budget and divide it.**

| Slice | Share of an illustrative 1 MB page budget |
|---|---|
| Shell, framework, design system | 350 KB, owned by the platform team |
| Above-the-fold remotes (feed, composer) | 400 KB between them |
| Below-the-fold remotes | 250 KB, loaded when visible |

   ("Above the fold" means visible without scrolling. The shell is the outer page that loads the parts.)

   Enforce it with a CI job that builds the complete page and measures total JavaScript and test TBT (Total Blocking Time). A team that wants more budget must agree it with the page owner, not with the build.

4. **Load by visibility.** Remotes lower down the page load when they come into view or when the browser is idle. Remotes behind a tab load on first use.
5. **Name a page owner.** One product role owns home page speed and settles budget disputes, measured by INP and LCP at p75.
6. **Decide when micro-frontends cost too much.** Review them where:
   - teams release on the same day anyway, so their independence is not used
   - one page combines more than a few remotes
   - exceptions for shared packages keep increasing

   The other choice is a modular monolith: one application in separate modules, combined at build time, with module limits checked by tools. Teams still own their code. Combining at run time goes away.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Shared singletons | Removes duplication | Everyone moves versions together. Upgrades need planning. |
| Import maps | A web standard, works with any framework | All remotes must build against the same shared packages |
| Page budget per slice | Makes the cost visible | Time spent negotiating |
| Back to a modular monolith | Smallest bundle, one runtime | Teams can no longer release separately |

**Where this stops working:** one team may need to run a different major framework version for months. Then a singleton forces a choice: block that team, or ship two runtimes. Keep the exception to one remote lower down the page that loads only when needed, with an end date.

**Edge cases and exceptions:**

- **A version mismatch with no error at build.** A remote built with a newer minor version may call something the older loaded copy does not have. It fails only while running. Test each remote against the shell's fixed version (contract tests).
- **`eager` sharing.** Marking a shared module `eager` puts it in the first download, which can make the first load large again. Allow it only for the shell.
- **CSS is duplicated too.** Fourteen copies of the design system's styles cause extra style calculation and style conflicts. JavaScript bundle analysis will not show this. Load the stylesheet once from the shell.

#### Follow-up question and quick answer

> **Follow-up:** A team says the shared framework upgrade blocks their release for three weeks. What is your rule?
>
> **Quick answer:** The release timetable has a published time window and a range of compatible versions, so most releases do not need the upgrade. If one does, the team releases behind a feature flag (an on/off switch) on the old version and adds the upgrade inside the window. If teams are blocked again and again, they should share one deployable application, not only a page.

> 🔗 **Go deeper:** [The bill: what micro-frontends cost](#ng-micro-frontends/h-the-bill-what-micro-frontends-cost) · [Dependency and version policy](#ng-micro-frontends/h-dependency-and-version-policy) · [When NOT to use micro-frontends: the decision table](#ng-micro-frontends/h-when-not-to-use-micro-frontends-the-decision-table)

### Q294. Server rendering from Europe for Asian customers

> **Scenario.** A bank offers web banking in 11 countries from server-rendered pages in two European regions. Asia-Pacific customers see a p75 LCP of 5 seconds, and regulators in two markets limit where customer data may be processed and cached. The digital team suggests rendering at the CDN edge. How do you choose between a fixed page shell with data loaded by the browser, regional rendering stamps and edge rendering? Which rule keeps personal data out of shared edge caches?

> **The idea:** A personal page built far away pays the distance on every visit. Cache the common frame and keep personal data close.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** customers in Asia wait about five seconds for their online banking page to appear, because every page is built in Europe. It then travels half way round the world. The tempting fix is to build pages at the edge (servers near each customer). But regulators control where customer data may be processed and stored. The bank needs speed, without ever putting one customer's details where another customer could see them.

**The everyday analogy:** a bakery chain bakes everything in one European kitchen and flies the bread to its Asian shops each morning.

- Most bread can be half baked centrally and finished in a local oven.
- A birthday cake with a customer's name on it must be made where the customer's details are allowed to be. It must never be left on the shared shelf.

Where the analogy breaks: an edge server is not one shop. DNS sends each customer to whichever nearby point of presence (edge site) it chooses. So you cannot promise which "oven" handled the data.

#### Architectural answer

**1. Root cause / core challenge**

The page is personal, so it cannot be cached. Every request pays for the Europe to Asia round trip. That trip is often several times longer than a trip to a nearby edge; measure your own figure.

Server rendering adds its own cost. The server that builds the page calls account services one after another, each a few milliseconds away in Europe. Then the HTML arrives and the browser finds its CSS and JavaScript. The LCP element (the largest visible item) is often the balance text, which waits for all of this.

**Worked example (illustrative):**

- With a 250 ms round trip between continents, setting up the connection through the edge plus one HTML request costs about 0.5 s.
- Server rendering with six back-end calls one after another, at 150 ms each, adds 0.9 s.
- Fetching the CSS and JavaScript that block drawing from the origin server adds another 1 s.
- Client hydration (making the page interactive) on a mid-range phone takes about 1.5 s.
- That is about 3.9 s before the slow network cases. It is most of the 5 seconds.

The regulation limits the choices. In two markets, customer data must be processed, and cached, only in permitted places.

**2. Production architectural fix**

```mermaid
flowchart LR
  user["Customer in Asia-Pacific"] --> afd["Azure Front Door<br/>nearby point of presence"]
  afd -- "static shell, cached" --> blob["Storage Account<br/>static assets"]
  afd -- "personal data, no-store" --> stamp{"Market rule"}
  stamp -- "regulated market" --> local["In-market stamp<br/>API and rendering"]
  stamp -- "other markets" --> apac["Asia-Pacific regional stamp"]
```

1. **A fixed page frame (shell) everywhere.**
   - Serve the app shell, CSS, fonts and JavaScript from Front Door's cache.
   - The shell has no customer data, so it is safe in shared caches.
   - LCP can then be a placeholder or greeting that is the same for everyone.
   - Personal data comes from an API call made by the page.
2. **Regional stamps where data rules or distance require them.** (A stamp is a complete copy of the app's services in one region.)
   - For the two regulated markets, deploy rendering and API stamps in a region the regulator permits, with data copied or sourced locally.
   - For other Asia-Pacific markets, one Asia-Pacific stamp shortens the round trip for every API call.
   - Route by the customer's market at login, not by the edge they happened to reach.
3. **No edge rendering for signed-in pages.**
   - Front Door Standard and Premium provide caching, routing and a rules engine, not general code at the edge (check the current docs).
   - Edge rendering would mean another runtime processing personal data in whichever point of presence DNS picks.
   - That breaks the "processed only in permitted places" rule, and it is hard to prove to a regulator.
4. **The standard that keeps personal data out of shared caches.** Publish it as a platform rule with automatic tests:
   - Every response with customer data sets `Cache-Control: private, no-store`. Learn says Front Door obeys `private`, `no-cache` and `no-store` and will not cache those responses, even if a Rules Engine override says otherwise.
   - Fixed and personal content use separate routes, with caching turned off on personal routes, as Learn recommends.
   - Every response sets a clear `Cache-Control`. Without one, Front Door caches for one to three days by default.
   - An automatic test logs in, requests each signed-in route, and fails if `X-Cache` shows anything other than `PRIVATE_NOSTORE` or `CONFIG_NOCACHE`.
5. **Measure LCP by market** in real-user monitoring, split into its four parts. Prove that the shell, not the data, now decides LCP.

**3. Key trade-offs**

| Option | LCP effect | Data-locality fit | Cost |
|---|---|---|---|
| Static shell, data from Europe | Shell fast. Balance still slow. | Good | Low |
| Regional stamps | Shell and data fast | Best: processing stays in a known region | Extra stamps to run and replicate |
| Edge rendering | Fastest HTML | Poor: you cannot predict where processing happens | New runtime. Hard to prove. |

**Where this stops working:** the core ledger may have to stay in Europe, with every balance read live. Then a regional stamp still pays one round trip between continents for each balance. Cache reference data that is not sensitive in the region, and accept that the balance arrives a few hundred milliseconds after the shell.

**Edge cases and exceptions:**

- **Travellers.** A Singapore customer who logs in from Paris reaches a European point of presence. Route by the customer's home market, held in the token. Then their data goes to their permitted stamp wherever they are.
- **Authorisation headers and caching.** Learn says requests with an `Authorization` header are not cached unless the response says `public`, `s-maxage` or `must-revalidate`. A developer who adds `public` to "speed things up" removes that protection. Add an automatic check for it in code review.
- **Service workers are a cache too.** A service worker (a script that runs in the browser background) that caches API responses stores personal data on the device. This is outside the edge rules. Apply the same standard to it.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks you to prove that no customer data was ever cached at the edge. What evidence do you have?
>
> **Quick answer:** Front Door access logs record the cache status of every request. So you can show that signed-in routes were never served from cache. Add the route settings, which are under change control, and the daily automatic test results. Together they show the design, the control, and that it works over time.

> 🔗 **Go deeper:** [Q48. Local-processing rules break the fraud budget](#perf-m01/h-q48-local-processing-rules-break-the-fraud-budget) · [LCP: four parts, and what moves each](#ng-ssr/h-lcp-four-parts-and-what-moves-each)

### Q295. AV1 rollout versus low-end device decoding

> **Scenario.** A short-video app's CDN traffic is 41% of its infrastructure bill, and the average user streams 2.2 GB a month. The media team wants to re-encode all videos with AV1 and quality steps chosen per video, claiming a third less traffic at the same quality. Many devices in growing markets cannot decode AV1 in hardware, and software decoding drains batteries and drops frames. How do you decide which videos, quality levels and devices get which codec (video format), and prove the saving without more buffering or slower starts?

> **The idea:** A better video format saves data only on devices that can play it well. Work out the real saving first.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** sending video to viewers is the biggest line on the platform's cloud bill. A newer video format, AV1, could cut it by a third. But many cheaper phones in the fastest growing markets cannot play the new format well. Video stops and starts, batteries run down, and those users leave without saying anything.

**The everyday analogy:** a publisher can print small editions with tiny letters on thin paper, which cuts postage by a third.

- Readers with good eyes love it.
- Readers without reading glasses strain, get tired and stop reading.
- So the publisher keeps the normal edition and sends the small one only to readers it knows can read it.

Where the analogy breaks: a phone can report what it is able to decode (play) before it receives anything. So, unlike the publisher, you know each reader's eyesight before you post.

#### Architectural answer

**1. Root cause / core challenge**

The claimed saving applies only to bytes really sent as AV1. The real saving is four shares multiplied together.

**Worked example (illustrative):**

- AV1 saves 33% on the bytes it sends.
- Say 50% of watch time is on devices that decode AV1 in hardware (a special chip).
- You encode again the titles that carry 80% of watch time.
- Egress (data sent out) falls by 0.33 × 0.5 × 0.8 = **13%**.
- Egress is 41% of the bill, so the infrastructure bill falls by 0.41 × 13% = **about 5.4%**.
- That is before paying for AV1 encoding, which needs much more computing, and for storing extra renditions (versions of each video).
- At 2.2 GB per user a month, 13% is about 0.29 GB saved per user.

The device limit is the hidden cost. Android's media docs list the AV1 decoder from Android 10, and make the encoder and decoder mandatory from Android 14. "Mandatory" does not mean in hardware. A software decoder on a cheap processor drops frames and uses up the battery.

**How to prove the starting point:** measure egress bytes per watch hour. Then split watch time by the device's ability to decode, and by title.

**2. Production architectural fix**

1. **Decide per device, when the video list (manifest) is requested.**
   - The player reports whether it has a hardware decoder for each codec (video format) and resolution.
   - On Android, `MediaCodecInfo` shows whether a decoder is hardware accelerated; check which API level you can rely on.
   - The packager then offers AV1 versions only to capable devices, and H.264 or HEVC to the rest.
   - Keep a block list on the server for device models with faulty decoders.
2. **Decide per title by expected views.** AV1 encoding costs computing once, and saves bytes on every view.
   - Encode the most watched part of the catalogue, plus new uploads from accounts above a view limit.
   - Leave the many rarely watched videos on existing formats, where encoding never pays back.
   - Calculate the limit again every month: encode cost per minute against egress saved per view.
3. **Use a quality ladder per title, for all formats.** (A ladder is the set of quality levels offered.) Some content is simple, such as a person talking or a screen recording. It needs fewer and lower levels. That saves bytes even on H.264, on every device.
4. **Prove it without hurting the viewing experience.** Run a random test by device group: devices that can use AV1 are split between AV1 and the old ladder. Guardrail measures:
   - video start time, p50 and p90;
   - share of time spent buffering, and dropped frame rate;
   - session length and return after 7 days, as signs of battery use and satisfaction;
   - egress bytes per watch hour (the saving measure).

   Increase the rollout only if the guardrails hold. Report cost per thousand watch hours at equal quality.
5. **Govern it.** The media platform lead and FinOps own the decision. Report egress per watch hour and encode cost per title in the monthly cost review, by market.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| AV1 for capable devices only | Saving without harming devices | Two sets of formats to store and cache |
| Head-of-catalogue encoding | Encoding money goes where the views are | Rules and repeat calculations to keep up |
| Per-title ladders | Bytes saved on every device | Content analysis for each title |
| AV1 everywhere | Largest byte saving | Battery drain, dropped frames, lost users in growth markets |

**Where this stops working:** a second set of formats splits the CDN caches. For rarely watched titles, fewer cache hits can raise traffic from the origin server by more than AV1 saves at the edge. Below a view limit, one format is better.

**Edge cases and exceptions:**

- **Changing format during a video.** Many players cannot change codec within a session. Choose the codec when the manifest is requested. If a device then drops frames, use the other format next session, and remember that choice for the device.
- **Heat slows the phone.** A mid-range phone may decode AV1 in hardware at 720p but slow down during long sessions because it gets hot. Limit AV1 resolution per device group using real-user data, not the maker's specification.
- **Downloads for watching offline.** Downloaded files stay after the format decision. A user who downloads AV1 and moves the file to an older device cannot play it. So tie downloads to the device that requested them.

#### Follow-up question and quick answer

> **Follow-up:** Finance wants the full one third saving, not 5%. How do you answer?
>
> **Quick answer:** Show the multiplication: byte saving × share of watch time on capable devices × share encoded again × egress share of the bill. Each part has an owner and a way to raise it. The share of capable devices grows as people replace phones. So show the saving as a line over two years, not a one-time number.

> 🔗 **Go deeper:** [Deep dive 3 · The ABR ladder, codecs and packaging](#sd-case-video/h-deep-dive-3-the-abr-ladder-codecs-and-packaging) · [Q105. Long-tail video misses drag APAC first frame](#perf-m03/h-q105-long-tail-video-misses-drag-apac-first-frame)

> **Mini-challenge:** An online grocer's web shop is built from ten micro-frontends from ten teams. The design authority gives each team a 250 KB JavaScript budget, and every team passes. Yet the home page sends 2.3 MB and p75 INP is 380 ms. Before paying for a shared-runtime programme, the chief digital officer wants proof from the site's CrUX data only. Find the two faults in this management approach, and say what you would do instead.

<details><summary>Answer</summary>

Fault one: budgets per team cannot see duplication ([Q293](#perf-m06/h-q293-fourteen-micro-frontends-each-bundle-their-framework)).

- Say each remote includes a framework and design system of about 160 KB (illustrative). Ten copies are 1.6 MB of the 2.3 MB.
- One shared copy gives 2.3 − 1.6 + 0.16 ≈ **0.86 MB**, and nine fewer runtimes competing for the main thread.
- So set the budget for the **complete page**, by package name, with a 200 ms INP budget per route.

Fault two: CrUX alone cannot settle it ([Q292](#perf-m06/h-q292-nine-of-twenty-five-brand-sites-fail-core-web-vitals)).

- It is Chrome only (no Chrome on iOS, no Android WebView).
- It is a moving 28-day window, for the whole site, so it mixes checkout with recipe pages.
- It also shows only correlation, not the gain in sales.
- Use your own RUM with the `web-vitals` attribution build and Long Animation Frames to name the slow remote. Then test the sales gain on your own shoppers.

The standard: one shared runtime, page-level budgets owned by the design authority, and version exceptions that load only when needed, lower down the page, with an end date.

</details>

## API gateways, rate limiting and edge-of-application performance (Q296–Q304)

### Q296. Waiting room or 429s for a 50x sneaker drop

> **Scenario.** A sportswear shop expects 50 times normal traffic for a limited sneaker release: about 600,000 requests a second for ten minutes. Its checkout handles 12,000 a second. Last time, API gateway rate limits returned 429s, clients retried hard, and real buyers lost to bots. Do you use a virtual waiting room at the edge, entry tickets tied to checkout capacity, or stricter gateway limits? How do you keep the queue fair and checkout p99 within budget?

> **The idea:** Refused requests often come straight back as retries. A queue lets people in at the rate checkout can handle.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** for ten minutes, fifty times more people than the checkout can serve will try to buy the same shoes. Last time, the site refused most of them with errors, their apps kept retrying, and automated buyers (bots) won. The goal is to serve real customers fairly, keep checkout fast for those let in, and tell everyone else the truth quickly.

**The everyday analogy:** at a busy food counter, if everyone shouts at once, the loudest and quickest are served, and the noise slows the staff down. A ticket machine changes everything: you take a number, sit down, and the screen calls numbers as fast as staff can serve. Where the analogy breaks: food counter customers rarely copy tickets or send fifty friends to take numbers for them. Online, the ticket must be hard to copy, and joining the queue must be harder for bots than for people.

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic says most demand can never be served at once: 600,000 ÷ 12,000 = **50**. So 49 of every 50 requests must wait or be refused.

- A 429 ("too many requests") is a refusal with no promise attached.
- Apps retry at once, so each refused user sends several requests a second.
- The 429s create the very load that causes them.
- Bots retry fastest, so speed alone wins the "lottery".

Gateway rate limits are also the wrong tool for fairness:

- Learn says API Management's `rate-limit-by-key` counts separately at each gateway, is never completely accurate, and allows windows of up to 300 seconds. It limits clients. It does not put them in order.
- Front Door WAF (web application firewall) rate limits are kept separately at each edge location, and are not added together worldwide.

**Worked example (illustrative):**

- Say a checkout takes 8 API requests.
- Then 12,000 requests a second serve 1,500 buyers a second.
- Keep 20% spare for p99 and let in **1,200 buyers a second**.
- That is 720,000 buyers in ten minutes.
- With 40,000 pairs in stock, they sell out about 33 seconds after letting people in starts.
- Everyone else needs an honest "sold out" within seconds, not ten minutes of retries.

**2. Production architectural fix**

```mermaid
sequenceDiagram
  participant S as Shopper
  participant E as Edge
  participant Q as Queue service
  participant G as API Management
  participant C as Checkout
  S->>E: Open drop page
  E-->>S: Cached waiting-room page
  S->>Q: Join after bot check
  Q-->>S: Position and poll interval
  Q-->>S: Signed admission token when called
  S->>G: Checkout with token
  G->>C: Forward if token valid
  C-->>S: Order placed or sold out
```

1. **Put a virtual waiting room at the edge.**
   - The sale page and the waiting room page are fixed pages cached at Front Door. So 600,000 requests a second are answered by the cache, not by servers.
   - Joining the queue needs a bot check (Front Door WAF bot protection and a JavaScript challenge) and a rate limit per IP address.
   - Azure has no built-in waiting room product (check the current docs). Build a small queue service, or buy one.
2. **Make the queue fair.**
   - Open joining before the sale time.
   - At the sale time, **put everyone already waiting in random order**.
   - A race on arrival time helps bots. A random order does not.
   - After that, serve in order of arrival.
   - Allow one entry per checked account.
3. **Let people in with signed tokens, matched to capacity.**
   - The queue service gives short-lived signed tokens (JWTs) tied to the account and session, at the admission rate.
   - Checkout feeds back into that rate: if checkout p99 gets close to its limit or errors rise, admission slows.
   - API Management checks the token with `validate-jwt`.
   - A request without a valid token is sent to the queue, not given a 429.
4. **Control the apps.**
   - The queue service tells each client how often to ask, for example every 10 to 20 seconds with jitter (a random part).
   - It answers "what is my position" from a cheap read path.
   - Every refusal has `Retry-After`.
   - Release the app version with the queue client weeks before the sale.
5. **Stop when stock is gone.** When stock reaches zero, the queue service switches on a cached "sold out" page at the edge and stops giving tokens. Most of the 600,000 then stop within one polling interval.
6. **Keep the gateway limit as a backup.** Limits per account in API Management catch misuse of tokens. They are no longer the main control.

**3. Key trade-offs**

| Option | Fairness | Checkout p99 | Cost |
|---|---|---|---|
| Tighter gateway limits | Poor: retries and bots win | Protected, but the gateway takes the flood | Low |
| Waiting room, FIFO | Better, but the arrival race stays | Protected | Queue service and app work |
| Waiting room, randomised at the drop | Best | Protected | Same. People must join early. |
| Admission tokens without a waiting room | Fair only if callers wait politely | Protected | Apps still flood |

(FIFO means first in, first out.)

**Where this stops working:** stock may be tiny compared with demand, for example 5,000 pairs for 600,000 people. A live queue is then only for show. Run a draw with registration the day before, and sell only to winners, each with a time window to buy.

**Edge cases and exceptions:**

- **Selling tokens.** Tokens that can be copied between devices let a bot farm sell entry. Tie each token to the account and the session's key, allow one order per token, and expire it in minutes.
- **Lost position on refresh.** If reloading the page loses the queue position, worried shoppers reload and join again, which multiplies load. Keep the position in a signed cookie, and make reloading change nothing.
- **Clock differences.** If gateway clocks differ, token expiry checks refuse real shoppers near the limit. Allow a small margin, such as 30 seconds, in `validate-jwt` (shape only; check the current docs).

#### Follow-up question and quick answer

> **Follow-up:** Bots pass the JavaScript challenge with real browsers. What else do you have?
>
> **Quick answer:** Make each identity cost more, not each request. Use checked accounts with purchase history and one entry per payment card. Add a rate rule at the edge using the JA4 fingerprint (a signature of the client's connection settings). Then put people in random order at the sale time. The bot's only advantage, speed, then gains nothing.

> 🔗 **Go deeper:** [Deep dive 2: the virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery) · [Deep dive 5: bots, scalpers and fairness](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness) · [Q300. Global rate-limit counters become the hot path](#perf-m06/h-q300-global-rate-limit-counters-become-the-hot-path)

### Q297. Aggregator polling is 70 percent of open-banking traffic

> **Scenario.** A bank's open-banking APIs serve 300 outside providers. Account-gathering apps refresh automatically in the background. These refreshes now make up 70% of API calls. They put four times more load on the core than the bank's own app, although only 2% of checks find a new transaction. The regulator expects this interface to perform as well as the bank's own channels. How do you use limits per provider, cached account data and event notifications to cut load without breaking that expectation?

> **The idea:** Most repeated checks find nothing new. Answer them from a cache, or tell the caller when something changes.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** budgeting apps and other outside companies check customers' bank accounts in the background, again and again. Almost every check finds nothing new. These checks now cost the bank's core systems four times more than its own app does. The regulator also says the bank must not make these companies' access worse than what its own customers get.

**The everyday analogy:** children in the back seat ask "are we there yet?" every minute of a three-hour drive. The driver must answer each time, and it makes it harder to concentrate on driving. Agreeing that the children may ask four times a day, and that the driver will tell them when something changes, cuts the questions without hiding anything. Where the analogy breaks: unlike the children, these companies (aggregators) have a legal right to the answer. The rules set how often they may ask when the customer is not there, and the bank must answer as well as it answers its own app.

#### Architectural answer

**1. Root cause / core challenge**

Two facts set the limits. Both come from the EU PSD2 regulatory technical standards (RTS 2018/389), the rules for payment services. The UK kept a version; check the text in force for your market.

- **Article 36(5)(b).** When the customer is not actively asking for data, an account information service provider (a company that reads account data) has a limit. It may access the data **at most four times in a 24-hour period**, unless the provider and the bank agree more. A Q&A from the EBA (European Banking Authority) says this means four single requests in 24 hours, and each may cover several data types.
- **Article 32.** A dedicated interface (the API for outside companies) must have the same level of availability and performance as the interface the bank's own customers use.

So the question is not "how hard can we throttle?" It is this. "Are aggregators asking more often than they are allowed, and can we answer the allowed requests cheaply?"

**Worked example:**

- Call the core load from the bank's own app A.
- Unattended requests (no customer present) cause 4A, and only 2% of them find a new transaction.
- Say the other 98% are answered from a cache that is cleared when a transaction posts.
- Then the unattended core load becomes 4A × 0.02 = **0.08A**, plus the cost of clearing the cache.
- That cuts this load by 98%, with no throttling at all.

Also, if an aggregator checks each account 24 times a day, only 4 of those are allowed unattended, unless a higher number was agreed.

**How to prove it:** for each provider and account, count unattended requests a day. Use the standard's sign that the customer is present, such as a customer IP address header. Compare with the four a day allowed. Also calculate the share of requests whose answer differs from the previous one.

**2. Production architectural fix**

1. **Answer unchanged data from a cache.**
   - Keep a cache of balances and recent transactions for each account.
   - Clear it when the core system posts a transaction, using change data capture (reading changes as they happen), not a timer. Then the data is as fresh as in the bank's own app.
   - Answer from the cache when nothing has posted.
   - Where the API standard allows conditional requests, return 304 ("not modified") for unchanged data.
2. **Enforce the allowed number, openly.**
   - In API Management, set a quota per provider and account for **unattended** requests only. Use `rate-limit-by-key` or `quota-by-key`, with provider client ID plus account as the key.
   - Requests with the customer present are never limited below what the bank's own app gets.
   - Calls over the limit get a documented error and a `Retry-After`.
   - Publish the rule in the developer portal before you turn it on.
3. **Offer push instead of polling (asking again and again).** Several open banking standards, including the UK's, define event notification APIs, so providers learn about changes without asking. Check what your market's standard requires. Offer providers who use them a higher agreed number of requests as a reward.
4. **Prove equal performance.**
   - Measure availability and p95 and p99 latency for the dedicated interface and for the bank's own app, on the same dashboard, by endpoint.
   - Report them monthly to the person who deals with the regulator, and publish them wherever your rules require.
   - The cache should make the dedicated interface faster, which makes this easier.
5. **Govern it.** The open banking product owner sets quotas with compliance. Agreed higher numbers are written in contracts and recorded per provider. Track core load per provider every week.

**3. Key trade-offs**

| Lever | Core load cut | Risk |
|---|---|---|
| Change-invalidated cache | Largest, about 98% of unattended load | The cache must be correct: a missed clear shows old data |
| Unattended entitlement quota | Removes over-polling | Arguments with providers. Must never affect calls with the customer present. |
| Event notifications | Removes polling at source | Providers must adopt it. Needs delivery systems. |
| Blanket per-provider rate limit | Simple | Probably breaks the equal performance rule |

**Where this stops working:** the core system may be unable to send reliable posting events. Then the cache needs a timer (TTL). Data is then less fresh than in the bank's own app, which is itself a fairness problem. Fix the event feed first.

**Edge cases and exceptions:**

- **Customer present or not.** A provider that marks every call as "customer present" avoids the quota. Compare the marker with behaviour, such as calls at 03:00 from a server address. Raise it through the provider's regulator channel. Do not block without telling them.
- **Pending transactions.** Card approvals change the available balance before a transaction posts. Also clear the cache on approval events, or providers see balances that differ from the app.
- **Consent removed.** When a customer removes consent, cached data must stop going to that provider at once. Check the current consent in the cache lookup, not only the account.

#### Follow-up question and quick answer

> **Follow-up:** A large aggregator says four unattended updates a day is not enough for its product and says it will complain. What do you do?
>
> **Quick answer:** The RTS allows more by agreement. Offer more in return for using event notifications or conditional requests, which make extra checks cheap. Record the agreement, and size the cache, not the core system, for it.

> 🔗 **Go deeper:** [Q301. Three hundred apps use 55 percent of API capacity](#perf-m06/h-q301-three-hundred-apps-use-55-percent-of-api-capacity) · [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)

### Q298. One nested GraphQL query fans out 40,000 resolvers

> **Scenario.** A social network offers a GraphQL API (the caller chooses the fields) to its apps and partners. One partner query asks for followers, their recent posts and those posts' comments. It becomes 40,000 data-fetching (resolver) calls, takes nine seconds and pushes database CPU to 90%. API Management's GraphQL check limits depth, but this query is only four levels deep. How do you estimate and limit query cost, group resolver calls, and move clients to persisted queries (approved, saved queries) without breaking partners?

> **The idea:** A short query can still ask for a huge amount of data. Cost is the list sizes multiplied together.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** one partner's request asks for so much linked data that the server makes forty thousand separate lookups to answer it. It takes nine seconds and uses almost all the database's power, so everyone else suffers. The current safety check only counts how deeply a request is nested. This one is not deep but very wide.

**The everyday analogy:** a school office is asked for "every pupil of every teacher, with each pupil's homework marks and their parents' contact details". The clerk walks to the file room once per pupil, then once per homework sheet. The request sounds like one line, but it means thousands of trips. Where the analogy breaks: a good clerk would take all the files from one drawer in one trip. The server can learn to do that too, by batching. But it cannot learn to refuse requests that are simply too big unless you teach it to count first.

#### Architectural answer

**1. Root cause / core challenge**

Depth is not cost. Cost is the **list sizes at each level multiplied together**. A resolver is the function that fetches one field. Here is an illustrative split of the 40,000 resolver calls:

| Level | Calls |
|---|---|
| Followers list for the user | 1 |
| Recent posts, one call per follower (1,000) | 1,000 |
| Comments, one call per post (13 per follower) | 13,000 |
| Author and like count per post, two calls each | 26,000 |
| **Total** | **about 40,000** |

Two separate problems are hidden here:

- **N+1 resolvers** (one query for the list, then one more for each item). Each call is a separate database query. So 40,000 queries hit the database, which explains the 90% CPU.
- **No cost limit.** Nothing stops a client from asking for 1,000 followers at all.

API Management's `validate-graphql-request` policy limits **depth** (default 6) and **payload (request body) size** (up to 100 KB). It can also allow or remove fields by path. Learn does not document any cost or complexity analysis in it. So a four-level query passes.

**How to prove it:** trace one run of the query and count database queries and resolver timed spans at each level. Log the operation name and partner for every request, and rank operations by total database time.

**2. Production architectural fix**

1. **Limit the harm today.** Set a rate limit per partner in API Management. Add a temporary rule, matched on the operation name, that limits this partner's query until the fixes are live. Tell the partner why.
2. **Batch resolver calls.**
   - Use a DataLoader (a helper that collects lookups into one) per request for each level.
   - Posts for 1,000 followers become one `IN` query (or a few, in groups). The same for comments and authors.
   - Forty thousand database round trips become about four batched queries per level.
   - This alone often makes it ten times faster. But it does not limit the amount of work.
3. **Estimate and limit cost before running the query.**
   - Require page size arguments on every list field, such as `first`, with a maximum on the server, for example 50.
   - Calculate a fixed cost in advance: list sizes multiplied down the levels, with a weight per field.
   - Refuse queries over budget before any resolver runs.

   Hot Chocolate (a GraphQL server), for example, uses the IBM cost directive draft. It refuses operations over `MaxFieldCost` (default 1,000) or `MaxTypeCost` (default 10,000) before resolvers run, and cost analysis is on by default; check your server's version. With `first: 50` on followers, the same query shape costs about 50 × 13 × 3 = 1,950 instead of 39,000.
4. **Limit the rate by cost, not by number of calls.**
   - Return the calculated cost in a response header.
   - Count cost per partner per minute in API Management, for example with `rate-limit-by-key` and an `increment-count` read from that header.
   - Learn notes that such expressions delay counting to the end of the outbound pipeline. So the limit reacts one call late.
5. **Move partners to persisted queries (registered in advance) without breaking them.**
   - **Phase 1:** accept both. Log every one-off query with its partner and cost, and send each partner their top queries.
   - **Phase 2:** partners register their queries, which are cost-checked then, and send a hash (short ID). One-off queries still work but get a warning header.
   - **Phase 3:** after an announced date, one-off queries from live partner keys are refused. A test (sandbox) key keeps one-off access for development.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| DataLoader batching | Far fewer database calls | Larger single queries. Memory per request. |
| Cost limits | Limits the work per query | Partners must use pages. Weights need tuning. |
| Cost-based rate limits | Fair to heavy and light users | A new measure to explain to partners |
| Persisted queries | Known work with cost checked in advance | Migration effort. Less freedom for partners. |

**Where this stops working:** a partner may truly need the follower network with posts and comments every few minutes. No limit per query fits that need. Offer a bulk export or an event stream for that data instead of GraphQL.

**Edge cases and exceptions:**

- **Aliases multiply cost.** (An alias renames a field so it can be asked for again.) One query can ask for the same expensive field ten times under different aliases. Cost analysis must count each alias. Check that your library does.
- **Estimated list sizes are wrong.** If `first` is optional and means "all" by default, the estimator guesses. Make page size arguments required in the schema.
- **APIM's 250-field limit.** Learn says the validation policy handles requests with up to 250 query fields. Before Phase 3, test what happens with larger registered queries, so the gateway does not refuse valid partner traffic.

#### Follow-up question and quick answer

> **Follow-up:** A partner's registered query costs 900 when registered but 9,000 in production. How?
>
> **Quick answer:** Costs use estimated list sizes, and real lists are bigger: a celebrity has far more followers than the estimate. While running, use the real counts from the first level to limit later levels. Record the real cost of each operation so the estimates can be corrected.

> 🔗 **Go deeper:** [GraphQL: an alternative, not an upgrade](#dp-gateway-bff/h-graphql-an-alternative-not-an-upgrade) · [Q211. Feed page issues 151 queries per render](#perf-m05/h-q211-feed-page-issues-151-queries-per-render)

### Q299. Gateway policies add 38 ms to checkout

> **Scenario.** A grocer's checkout API has a 120 ms p99 budget, and API Management now adds 38 ms of it. Its rules check JWT tokens and turn XML from an old pricing service into JSON. They also log full requests and replies to Event Hubs and call an outside service to add headers. How do you measure the time each rule adds? Which work do you move off the request path or only sample? How do you set a gateway time budget that every new rule must fit?

> **The idea:** Every gateway rule runs while the user waits. Measure each one and move non-essential work off the path.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a third of the whole time budget for checkout is spent in the gateway in front of it, before the real work starts. The gateway checks tokens, changes data formats, records every message in full and calls another service, while the customer waits. Each step was added for a good reason, and nobody added up the total.

**The everyday analogy:** a courier centre weighs every parcel, which is quick and needed.

- It also packs each one into a different box and photocopies all the contents for its records. It calls another company to print an extra label. All this happens before the van can leave.
- The repacking could happen at the sender, the photocopying for one parcel in a hundred, and the label call once a day for the whole route.

Where the analogy breaks: in a gateway, the "photocopying" also holds the whole parcel in memory while it happens, which slows the next parcels too.

#### Architectural answer

**1. Root cause / core challenge**

A policy is a processing step in the gateway. Each one does work while the request waits. Some force the gateway to **buffer whole bodies** (hold the full message in memory) instead of passing them through as they arrive.

**Worked example (illustrative):** the 38 ms might split like this:

| Policy | p99 cost |
|---|---|
| External header enrichment (`send-request`), with its own network round trip and slow cases | 18 ms |
| XML-to-JSON change of the pricing response, body held and rewritten | 9 ms |
| Full request and response bodies to Event Hubs, both held and serialised | 7 ms |
| Pipeline base cost | 3 ms |
| JWT validation, signing keys cached | 1 ms |
| **Total** | **38 ms** |

(JWT is a signed token that proves who the caller is.)

p99 values do not add up exactly. So measure the total gateway overhead, not only the parts.

**How to prove it:**

- **Per request:** the `ApiManagementGatewayLogs` table has `TotalTime`, `BackendTime` and `ClientTime`. The gap between total and backend time is roughly the gateway overhead; check how client time is measured for your tier.
- **Per policy:** request tracing shows the time passed at each step since the gateway received the request. You turn it on with a debug token that expires after at most an hour.
- **By experiment:** in a test revision, turn off one policy at a time under a fixed load and record the change in p99.

```kusto
// shape only - check the current docs
ApiManagementGatewayLogs
| where TimeGenerated > ago(1d) and OperationId == "checkout"
| extend Overhead = TotalTime - BackendTime - ClientTime
| summarize p50 = percentile(Overhead, 50),
            p99 = percentile(Overhead, 99),
            backendP99 = percentile(BackendTime, 99)
          by bin(TimeGenerated, 1h)
```

**2. Production architectural fix**

```mermaid
flowchart LR
  req["Checkout request"] --> jwt["validate-jwt<br/>keep, about 1 ms"]
  jwt --> enrich["Header enrichment<br/>cache-lookup-value, then send-request"]
  enrich --> be["Pricing backend<br/>returns JSON"]
  be --> logp["Log metadata always<br/>bodies sampled"]
  logp --> resp["Response"]
```

1. **Remove the outside call from the main path.**
   - Cache the results by key with `cache-lookup-value` and `cache-store-value`, with a TTL that suits the data. Then the outside call happens only when the cache has nothing.
   - Even better, put stable values into token claims (fields inside the token) or into the back end.
   - If the header is only for information, send it with `send-one-way-request`, which Learn says does not wait for a response.
2. **Move the format change out of the gateway.** Have the pricing service return JSON. If you cannot change the old service, put a small adapter next to it that converts and caches its responses. Then the gateway passes the body through instead of holding and rewriting it.
3. **Sample the body logging.**
   - Log basic details for every request: IDs, status, timings and sizes.
   - Log full bodies for errors and for a 1% sample.
   - Learn notes `log-to-eventhub` ignores Application Insights sampling and logs every call. So the sampling must be a condition in the policy.
   - It also cuts messages larger than 200 KB, so full bodies may be incomplete anyway.
   - Hide card and personal data before anything is logged.
4. **Keep JWT validation.** It is cheap with cached keys, and doing this check is exactly what the gateway is for.
5. **Set a gateway time budget and enforce it.**
   - **The budget.** For example, gateway overhead of 8 ms or less at p99 for checkout (illustrative), written into the API's non-functional requirements.
   - **A policy cost list.** Each policy on the checkout path has an owner and a measured cost.
   - **CI gate.** A load test on a staging instance fails the build pipeline if gateway overhead at p99 is over budget.
   - **Rule for new policies.** A new policy must fit in the remaining budget or replace another. The API platform review board decides exceptions.
   - **Capacity watch.** Alert on gateway capacity, because a busy gateway adds delay to every policy.

**3. Key trade-offs**

| Change | Saves | Costs |
|---|---|---|
| Cached enrichment | Most of 18 ms | Header values can be old until the TTL ends |
| Transform moved out | About 9 ms | An adapter service to own |
| Sampled body logging | About 6 ms | Less detail about successful calls when you investigate |
| Overhead budget in CI | Stops it getting worse again | A load test environment and its upkeep |

**Where this stops working:** the gateway may be in a different region or zone from the back end. Then network distance is most of the time, and tuning policies cannot help. Put the gateway next to checkout, or use a workspace or self-hosted gateway next to the service.

**Edge cases and exceptions:**

- **Empty cache after scaling out.** The built-in cache may not be shared across units or regions (check the current docs for your tier). So the first minutes after adding units can pay the full enrichment cost. Use an outside cache shared by all units for busy keys.
- **Logging slows requests.** If Event Hubs throttles, logging can slow the request path. Give logging its own namespace capacity and alert on throttled requests there.
- **Tracing in production.** Request traces can show sensitive data. Use short-lived debug tokens on one API, and treat the trace output as sensitive.

#### Follow-up question and quick answer

> **Follow-up:** Security insists on logging the full body of every checkout call for fraud investigations. How do you do that inside the budget?
>
> **Quick answer:** Do the full recording outside the gateway. The checkout service already holds the read request, so after it replies it sends a masked event to Event Hubs in the background. The gateway logs basic details and a correlation ID (shared ID), and investigators join the two.

> 🔗 **Go deeper:** [What to offload, and what never to offload](#dp-gateway-bff/h-what-to-offload-and-what-never-to-offload) · [Q92. Nine sidecar hops eat half a payments budget](#perf-m02/h-q92-nine-sidecar-hops-eat-half-a-payments-budget) · [Q302. Payment calls cross three gateways in a row](#perf-m06/h-q302-payment-calls-cross-three-gateways-in-a-row)

### Q300. Global rate-limit counters become the hot path

> **Scenario.** A payment gateway limits each merchant with a token bucket, using exact shared counters in Azure Managed Redis. At 80,000 requests a second, the counter checks add 3 ms at p50 and 25 ms at p99, and one shard with the biggest merchants is overloaded. A colleague suggests a local bucket on each instance, synced every second. How far over the limit can a payments API accept? How do you choose between exact shared counting, local estimates and split counters?

> **The idea:** An exact shared counter adds a network call to every request. Giving each instance a share is faster but less exact.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before every payment, the gateway asks a central counter whether this merchant has used all its allowance. That question now takes real time, and the counter for the biggest merchants is overloaded. If you choose badly, you either slow every checkout or let a merchant go past a limit that was protecting someone.

**The everyday analogy:** a sweet shop at festival time has 40 billing counters and one storeroom keeper.

- If every counter walks to the storeroom for each box of sweets, the queue for the keeper slows everything.
- Instead, give each counter a tray of 25 boxes, and let it come back only for a refill.
- The keeper then gets far fewer visits, and the shop can never sell more boxes than the storeroom gave out.

Where the analogy breaks: boxes left on a counter's tray at closing time stay there and are not shared. So the shop sometimes turns a customer away while another counter has stock. That is the price of never selling too much.

#### Architectural answer

**1. Root cause / core challenge**

An exact global counter puts a network round trip in front of every request. By Little's law, 80,000 a second × 3 ms is about 240 requests waiting for Redis at any moment. The 25 ms p99 does not come from the network.

It comes from **queueing on one shard** (one part of the Redis database).

- **One merchant's counter is one key, and one key lives on one shard.** Adding shards never spreads one very busy key. If the largest merchants are, say, 30% of traffic (illustrative), one shard runs 24,000 read-and-update scripts a second while the others are idle.
- **Queues grow faster than load.** With one server, waiting grows with ρ ÷ (1 − ρ), where ρ is how busy it is. That is four service times at 80%, and nineteen at 95%.
- **Azure Managed Redis** runs several shards per node. Under the OSS cluster policy, all keys in a multi-key command must share a hash slot (key group). So a counter script for one merchant stays on one shard.

**How much over the limit can payments accept?** It depends on what the limit protects:

| Limit purpose | Tolerable overshoot | Where it belongs |
|---|---|---|
| Protect downstream capacity (acquirer, scheme links) | A few percent for a second or two | Gateway, approximate |
| Commercial plan tier | Within a contract margin, for example 5% | Gateway, approximate |
| Money limits (velocity, payout caps) | Zero | Ledger or authorisation, inside a transaction |

(An acquirer is the bank that processes a merchant's card payments.)

Once money limits are in the ledger, the gateway counter only protects capacity. Then exact global counting solves a problem you do not have. Learn says the same about API Management's limiter: it is "never completely accurate" and counts per gateway.

**Worked example:** a merchant is limited to 20,000 requests a second, spread over 40 gateway instances (both illustrative), so 500 a second per instance.

- **Exact global:** 20,000 scripts a second on one shard. Nothing goes over the limit.
- **Local counters updated from the global one each second:**
  - Each instance lets requests in based on the global count it saw last time. So all 40 can use the same remaining room.
  - After a quiet second, the worst case in theory is 40 times the limit, limited only by the traffic that arrives.
- **Leases of 50 ms:** a lease means each instance takes a block of tokens (permits) in advance, here 25 at a time.
  - That is 20,000 ÷ 25 = 800 calls a second, 25 times fewer.
  - It **cannot let in too many**, because every token came from the global counter.
  - The risk becomes letting in too few: at most 40 × 25 = 1,000 unused tokens, about 50 ms of the limit.

**How to prove it:** record a timed span around the limiter call and compare it with Redis server-side latency. Check CPU per shard, and run a load test with the real uneven merchant traffic.

**2. Production architectural fix**

```mermaid
flowchart LR
  R["Payment request"] --> L["Local token pocket<br/>per instance"]
  L -->|"pocket empty"| S["Lease script<br/>grant up to N tokens"]
  S --> H["Sub-bucket 1 to k<br/>for hot merchants"]
  S --> T["Single bucket<br/>for long-tail merchants"]
  L -->|"token available"| P["Process payment"]
  S -->|"timeout over 2 ms"| D["Degraded mode<br/>local share only"]
```

1. **Reduce the harm now:** split the five largest merchants into **sub-buckets** (smaller counters). Give them different hash tags (`rl:{m42:0}` to `rl:{m42:7}`), each holding L ÷ 8 (L is the limit). Each instance uses sub-bucket `instanceId mod 8`. So one merchant spreads across shards.
2. **Lasting fix: leasing in levels.**
   - Each instance keeps a local store of tokens.
   - It leases about 20–50 ms worth of its own observed rate, with a short expiry.
   - One script grants up to the number asked for, and refills using the server's clock (`TIME`), so instance clocks do not matter.
3. **Keep exact checks for small merchants.** A merchant at 20 requests a second is cheap to count exactly. A lease would leave most of its allowance unused.
4. **Give the limiter a 2 ms budget and a fallback mode.** If it times out, let requests in from a local counter set to L ÷ instances. Do this for up to 30 seconds, and alert. This fails open (lets traffic through) but with a limit, which suits a capacity limit.
5. **Guardrail:** set a limiter p99 SLO (for example 2 ms) and a CPU alert per shard. Add a weekly report of the busiest keys, so the next busy merchant is split early.

**3. Key trade-offs**

| Option | Latency | Accuracy | Cost and risk |
|---|---|---|---|
| Exact global | One round trip per request. Slow cases on the busy shard. | Exact | Simple. One key cannot scale. |
| Local, 1 s sync | None on the main path | Lets in too many when traffic moves | Cheapest. Wrong for contract limits. |
| Sharded sub-buckets | One round trip, spread out | Exact in total, uneven per instance | You must pick the number of sub-buckets and rebalance |
| Leasing | Shared over N requests | Never over. Slightly under. | More code. Lease size must be chosen. |

**Where this stops working:** a merchant's limit may be very small, or its traffic spread over very many instances. Then each lease lasts longer than the traffic it was sized for, and unused tokens are the main effect. Send that merchant to one instance with consistent hashing, or count it exactly.

**Edge cases and exceptions:**

- **A Redis failover forgets recent use.** Copying to the replica (backup) happens with a delay. So the new primary can hold a fuller counter and briefly let in up to one burst more. Set the burst size so one extra burst is safe for the systems behind.
- **Retries use tokens twice.** A client retry with the same idempotency key should not use a second token if the first try was let in. Check the idempotency store before the limiter, or give the token back when you detect a duplicate.

#### Follow-up question and quick answer

> **Follow-up:** The acquirer contract says "never more than 3,000 transactions a second on our link". Do you need exact global counting after all?
>
> **Quick answer:** No. Enforce it where the traffic is already in one place. Control the speed of outgoing calls through the connection pool to that acquirer, with a local limiter and a short queue. The link is a single narrow point, so its count is exact without a shared store on every request.

> 🔗 **Go deeper:** [Distributed rate limiting with Redis](#sd-resilience/h-distributed-rate-limiting-with-redis) · [Q196. Three regional gateways triple a partner's limit](#sa-m04/h-q196-three-regional-gateways-triple-a-partner-s-limit) · [Q296. Waiting room or 429s for a 50x sneaker drop](#perf-m06/h-q296-waiting-room-or-429s-for-a-50x-sneaker-drop)

### Q301. Three hundred apps use 55 percent of API capacity

> **Scenario.** A social network's developer platform serves 40,000 outside apps. Yet 300 of them use 55% of API capacity, mostly by repeatedly checking timelines that rarely change. Every app has the same per-minute limit, whatever its level or value to the platform. How do you redesign levels, limits and fair shares so capacity follows business value? How do you offer push or streaming instead of checking? What must the top level pay for the capacity it reserves?

> **The idea:** A request limit doesn't show how much capacity each call uses. Measure cost in one unit and share it fairly.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** a few hundred outside apps keep asking "anything new?" every few seconds, and the answer is almost always "no". Those questions use more than half the platform's capacity. So small developers and the platform's own features compete with them for spare room. Everyone has the same limit, so nobody pays for the capacity they really use.

**The everyday analogy:** a phone repair shop has 300 regular customers who phone every five minutes to ask if their phone is ready. Staff spend half the day saying "not yet". The shop could send each customer a text when the repair is done. It could also rent a separate fast workbench to business customers who need a promised repair time. Where the analogy breaks: a text costs the shop almost nothing. But keeping a push channel (a way to send updates) open to every subscriber costs connections and memory. So push is cheaper only when changes happen less often than the checks.

#### Architectural answer

**1. Root cause / core challenge**

The same limit per minute for everyone measures the wrong thing. It limits each app's **rate**, not its **share of something scarce**, and it puts no price on anything.

- **A few use most.** 300 apps use 55%, so each uses about 0.18% of capacity. The other 39,700 share 45%, about 0.0011% each. That is a gap of roughly 160 times.
- **Waste.** The cost of polling (asking again and again) grows with apps × timelines followed × how often they ask, not with how often things change.
  - Say a polled timeline changes once in 50 polls (illustrative). Then 98% of that 55% returns "nothing new".
  - That is about half the platform's API capacity used to say nothing happened.
- **No signal of value.** A free hobby app and a paying business partner have the same limit. So you can neither protect the partner nor charge for what the heavy users reserve.

**How to prove it:** from gateway logs, rank apps by capacity units used, not by calls (reading a timeline of 200 items costs more than reading a profile). Join this to the share of "changed since last poll" per endpoint. That one chart makes the business case.

**2. Production architectural fix**

1. **Define a capacity unit and measure everything in it.** Give each operation a weight from its measured back-end cost. For example, timeline read = 5 units and profile read = 1 (both illustrative). Express limits, quotas and prices in units. Then a cheap call and an expensive one are not treated as equal.
2. **Add levels with clear reservations.**

| Tier | Limit model | Guarantee |
|---|---|---|
| Free | Small per-app rate limit plus daily quota | Best effort. Dropped first. |
| Standard | Larger limits. Quota per month. | Shared pool, fair share |
| Partner | Rate agreed in contract, reserved units | Reserved capacity, SLO |

   - Enforce this with rate limits and quotas per subscription at the gateway.
   - In API Management that is `rate-limit-by-key` plus a quota policy per product (check which tiers support `quota-by-key`).
   - Learn notes the rate limit counts per gateway. So partners who use several regions need an allowance per region.
3. **Share fairly when busy, not only with fixed limits.**
   - Keep the partner level's units reserved.
   - Split the rest of the shared pool between active apps by weighted fair share (each gets a part matched to its weight).
   - When the pool is tight, every app slows in proportion. The first to arrive does not win.
   - On overload, drop free traffic first, with `Retry-After`.
4. **Make polling unnecessary.**
   - Offer webhooks (calls to the partner's own address) for "timeline changed" events.
   - Offer a streaming endpoint (server-sent events or WebSocket) with resume tokens (a saved position).
   - Support conditional requests (`ETag`, `If-None-Match` returning 304) and a `since_id` cursor (only items after this one), so the remaining polls are cheap.
   - Then **price polling honestly**: a 304 costs 1 unit, a full read costs 5.
5. **Put a price on reservation.** The top level pays for what it **holds**, not only what it uses:
   - reserved units × unit cost of capacity ÷ target utilisation (for example 60%, because reserved spare room must sit idle to be useful);
   - plus its share of the platform's fixed cost (gateway, edge, on-call);
   - use above the reservation is billed at a burst rate.

   **Worked example (all illustrative):**
   - A partner reserves 10,000 units a second.
   - At 60% target utilisation, the platform must provide 10,000 ÷ 0.6 ≈ 16,700 units of capacity for it.
   - If one unit for one second costs c, the lowest price is 16,700 c per second of the contract, before the share of fixed cost.
   - Below that price, the platform is paying part of the partner's cost.
6. **Govern it.** The developer platform product owner owns levels and prices. A quarterly capacity meeting with finance and the platform SRE lead compares reserved and used units. Success means polling is below 15% of capacity, free-level p99 stays inside its SLO during partner peaks, and income covers the reserved capacity.
7. **Do it in phases.**
   - Quarter 1: measure in units and show developers dashboards.
   - Quarter 2: launch webhooks and streaming, with migration help for the top 300 apps.
   - Quarter 3: new levels for new apps.
   - Quarter 4: existing apps move, with 90 days' notice (illustrative). Small apps keep their old limits.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Weighted units | Limits match real cost | Harder for developers to understand |
| Reserved partner capacity | Predictable SLO for those who pay | Idle spare room. It must be priced. |
| Push and streaming | Removes most polling | Long connections, delivery retries, ordering |
| Fair share | Slows everyone gently when busy | A more complex limiter than fixed limits |

**Where this stops working:** changes may happen more often than polls, for example for a consumer of the whole stream of posts. Push then carries every change anyway and saves little. Give such partners a bulk export or a partitioned stream instead.

**Edge cases and exceptions:**

- **Webhook receivers that fail.** A partner's endpoint goes down and the platform keeps retrying into a growing backlog. Limit retries with exponential backoff, keep undelivered events for a fixed time, and let the partner replay from a saved position.
- **One developer, many apps.** Heavy users split traffic across many free app keys. Add up limits by checked developer account or organisation, not only by app key.
- **The platform's own apps.** They often avoid the levels. Measure them in the same units, so the platform team sees its own share, even if nobody is billed.

#### Follow-up question and quick answer

> **Follow-up:** A large partner refuses webhooks because its security team will not open inbound endpoints. What now?
>
> **Quick answer:** Offer a streaming connection that the partner opens outwards, with resume tokens, so they receive changes. If they insist on polling, make it cheap with conditional requests and a change cursor. Price full reads above 304s, so they choose whether to pay.

> 🔗 **Go deeper:** [Q297. Aggregator polling is 70 percent of open-banking traffic](#perf-m06/h-q297-aggregator-polling-is-70-percent-of-open-banking-traffic) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) · [Q195. Top-of-minute bursts under a per-minute limit](#sa-m04/h-q195-top-of-minute-bursts-under-a-per-minute-limit)

### Q302. Payment calls cross three gateways in a row

> **Scenario.** After years of buying companies, a bank runs four API gateways. These are an old on-premises one, two API Management instances and another vendor's gateway before the card platform. A national payment request now passes through three of them. Each adds login checks, logging and throttling, 25 to 40 ms at p99 in total. Each has an owning team and a reason to exist. What target layout do you set, and which rules belong at which layer? How do you merge them in steps without one risky big change?

> **The idea:** Each extra gateway repeats the same checks and adds delay. Give each rule one place.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a payment now passes three separate checkpoints, each built by a different team after a merger. Each one repeats the same identity check, writes its own log and applies its own limit. Together they add up to 40 ms before any real work happens. No team will remove its own, because each has a reason to keep it.

**The everyday analogy:** an office park was formed from three companies that merged.

- The park gate checks a visitor's ID and writes it in a book.
- The building entrance checks it again, in its own book.
- The front desk on the floor checks it a third time.

The fix is not to remove guards at random. It is to agree that the park gate checks once and gives a badge that the inner doors just read. Where the analogy breaks: guards do not usually slow down together.

But gateways that call the same identity provider or logging system can slow down at the same moment, so their delays add up.

#### Architectural answer

**1. Root cause / core challenge**

The cost is **the same work done again, one step after another**, plus slow cases that add up. Each gateway ends the TLS connection, checks a token and checks a limit. It then writes a log and opens a new connection to the next step.

Checking a token sometimes means calling a token checking service (introspection).

- **Percentiles do not add, but linked slow cases do.**
  - Say each gateway's own p99 is 8–13 ms (illustrative). A payment through three then lands between about 15 ms and the full sum.
  - All three may call the same identity provider or wait on the same logging system. Then their slow moments happen together, and the journey is close to the sum: the 40 ms in the scenario.
- **Throttling three times is worse than once.** Three limiters with different keys and windows mean a payment can be refused by the one that knows the least. Retries then add load on the other two.
- **The real obstacle is ownership.** Each gateway's team owns a set of policies, a budget and an audit record. A design decision that ignores this gets stuck.

**How to prove it:** pass the W3C `traceparent` header (a shared trace ID) through all three gateways. At each step, log the time from request in to request sent on. Learn warns that logging every request through API Management can reduce throughput at high rates, so sample the logs and keep the trace.

One week of traces shows each gateway's own time at p50 and p99.

**2. Production architectural fix**

**Target design:** one **edge gateway layer** for traffic entering the bank. Between a channel and a system of record (the main data system), use at most **one internal domain gateway**.

```mermaid
flowchart LR
  C["Channels and partners"] --> E["Edge gateway layer<br/>TLS, token validation,<br/>client quotas, WAF"]
  E --> D["Domain gateway<br/>payments workspace"]
  D --> P["Payments services"]
  P --> V["Card platform<br/>vendor gateway as<br/>sidecar-like adapter"]
  P --> M["On-premises core<br/>via self-hosted gateway"]
```

**Rules for where each policy goes:**

| Concern | Layer | Rule |
|---|---|---|
| TLS, WAF, client authentication, client quota | Edge only | Once per request |
| Token validation | Edge validates. Inner layers check a signed, short-lived internal token locally. | No introspection calls after the edge |
| Domain authorisation, routing, backend protection limits | Domain gateway | Protects its own backends only |
| Logging | One layer writes the request log. Others add timed spans. | Sampled, in the background |
| Transformation | In services, not gateways | Except adapters for old systems |

1. **Set the standard first.** The architecture board publishes the table above as the gateway policy standard. It includes a total time budget: at most 8 ms of gateway time at p99 for a domestic payment (illustrative).
2. **Merge the two API Management instances first,** because they are the same product.
   - Use workspaces (separate areas inside one instance) for each team. Each keeps its APIs, products and policies while sharing the runtime.
   - Learn states that workspace gateways run the full chain, including the global policy. So a central team must review changes at global level.
3. **Turn the old on-premises gateway into a simple pass-through adapter** for the routes that still need it. Then remove it route by route. Where a self-hosted gateway sits next to the core system, it does only routing and back-end protection.
4. **Treat the supplier's gateway as part of the card platform.** Do not fight the supplier. Agree a contract change so it trusts the bank's internal token and stops the repeated logging. Measure its time separately.
5. **Move route by route, behind a switch.** For each payment route:
   - send a copy of traffic to the new path,
   - compare p99 and error rates,
   - move 1%, 10%, 50%, then 100%,
   - keep the old path ready for one release cycle.

   Do not change everything at once.
6. **Govern and measure.** The owner of the payments journey holds the total budget. Each gateway team owns its share. Success means gateway time per payment at p99, number of gateways crossed (target one, plus the supplier adapter), and amount of duplicate logs.

**3. Key trade-offs**

- **Fewer layers means a failure affects more.** One edge layer is a shared point of failure. Run it across availability zones, with all copies active, and roll out policy changes to one gateway first.
- **Internal tokens mean you must manage keys.** Short-lived tokens checked locally remove introspection calls. But you must design key changes and token cancellation.
- **Workspaces keep teams independent but share the global level.** Teams can no longer change platform-wide policy alone.
- **A supplier change takes a contract cycle.** So its step may stay longest.

**Where this stops working:** a regulator or card scheme may require an independent check by a separate system at a boundary, for example around card data. That step stays. Then make it faster (reuse connections, no introspection, sampled logs) and do not remove it.

**Edge cases and exceptions:**

- **Delay in cancelling internal tokens.** A token cancelled at the edge stays valid inside until it expires. Keep internal tokens to a few minutes, and check a cancelled list for high-value payment types.
- **Double rate limits during migration.** While both paths run, a client can be throttled by old and new limiters. Turn off the old limiter on a route as you move it, not at the end.

#### Follow-up question and quick answer

> **Follow-up:** The old gateway team says their logs are the bank's evidence for disputes. How do you remove it?
>
> **Quick answer:** Move the evidence need, not the gateway. Agree with the disputes and audit owners which fields they need. Write them once at the edge to a store that cannot be changed, with the trace ID. Run both logs together for a quarter to prove nothing is missing, before the old log stops.

> 🔗 **Go deeper:** [Q299. Gateway policies add 38 ms to checkout](#perf-m06/h-q299-gateway-policies-add-38-ms-to-checkout) · [Q186. One global policy edit takes down 30 teams](#sa-m04/h-q186-one-global-policy-edit-takes-down-30-teams) · [Q199. Balance check crosses six teams and mainframe](#perf-m04/h-q199-balance-check-crosses-six-teams-and-mainframe)

### Q303. Gateway capacity sized for one week a year

> **Scenario.** A retail group's shared API gateways are sized for Black Friday, when they serve 25,000 requests a second. But they average 2,000 for the other 51 weeks. Twelve brands share them, and each says it needs spare room for its own offers on different dates. How do you size, grow and divide the gateway capacity? How do you charge brands for what they reserve compared with what they use? Is scaling up only at peak safe enough?

> **The idea:** Capacity held all year for one week mostly sits unused. Plan peaks in a calendar and scale for them.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group pays all year for a gateway big enough for one week. Twelve brands each want spare room for their own sales. If you add up every wish, the group pays for far more than it ever uses. Cutting back is safe only if the extra capacity reliably arrives before the rush.

**The everyday analogy:** a car hire company in a holiday town keeps 300 cars all year because of the summer rush. Twelve hotels each want 30 cars held for their own festival weekends.

- The weekends are on different dates, so the company needs a few spare cars, not 360.
- It can rent extra cars for the summer if it books them early.

Where the analogy breaks: rented cars arrive on the booked date. Gateway units take time to set up, and the time is not guaranteed. So the booking must be made well ahead and practised.

#### Architectural answer

**1. Root cause / core challenge**

The gateways are sized for **everyone's worst day added together**, and held all year.

- **Use.** 2,000 ÷ 25,000 means the gateways run at 8% of peak capacity for 51 weeks. With 30% spare above peak, the average is nearer 6%.
- **Peaks happen at different times.** Each brand's sale peak is real, but brands run sales on different dates. Capacity for "the busiest moment of the group" is far smaller than "each brand's busiest moment added up".
- **The time needed to scale is the real risk.**
  - Learn says infrastructure changes to API Management, including scaling, "can take 15 minutes or longer", and longer with more units or regions.
  - Only one infrastructure change runs at a time.
  - Learn's own example autoscale rule averages the capacity measure over 30 minutes, with a 60-minute wait (cool-down) before the next change.
  - Autoscale that reacts to load cannot catch a sale that goes from normal to peak in five minutes.

**Worked example (brand peaks illustrative):** each brand's sale adds up to 3,000 requests a second above its normal share.

| Sizing rule | Capacity held |
|---|---|
| Sum of every brand's peak spare room | 2,000 + 12 × 3,000 = 38,000 |
| Calendar shows at most two sales at the same time | 2,000 + 2 × 3,000 = 8,000 |
| Black Friday, all brands at once | 25,000, booked for that week only |

The middle row is what the group needs for 51 weeks. That is roughly a third of what it holds today.

**How to prove it:** compare one year of gateway measures per brand with the sales calendar. Chart the group total and each brand's peak. The gap between "sum of peaks" and "peak of sum" is the saving.

**2. Production architectural fix**

1. **Split the running gateways by how critical the work is, not by brand.** Put checkout and payment APIs for all brands on their own capacity. Examples are workspace gateways (Premium tiers) or a separate instance. Then a catalogue traffic peak never takes capacity from checkout. Brands share the rest. Learn recommends a dedicated workspace gateway for mission-critical work, and spreading the rest over at least two gateways.
2. **Size the base from the calendar, not the worst case.** Base capacity = normal load + the largest realistic overlap of sales + spare room for one unannounced peak. An example of that spare room is 30% (illustrative).
3. **Run a sales booking process.** A brand books capacity for a date: expected peak, length and a load test result. The platform team confirms it or reports clashes. Sales that are not booked get shared spare room only, and are dropped first on overload.
4. **Scale for known peaks on a schedule, days ahead.**
   - Scale out (add units) the week before Black Friday, not on the morning, and keep it through the event.
   - Confirm capacity in the region with the cloud provider well ahead.
   - Use autoscale only as a safety net for slow changes, never as the main plan for a peak.
5. **Protect the gateway when the forecast is wrong.** Use edge caching for catalogue reads and a virtual waiting room for special sales. Set rate limits per brand that match booked capacity. Then one brand's surprise cannot use up the shared pool.
6. **Charge for reservation and use separately.**
   - **Reservation:** booked capacity × days × unit cost, at full rate, used or not. This makes brands book honestly.
   - **Use:** measured requests or share of the capacity measure, at a lower rate for the shared base.
   - **Unbooked surge:** charged at a higher rate.

   Start with showback (showing costs) for two quarters, then chargeback (billing), agreed by the group CFO and brand finance leads.
7. **Govern.** The platform owner runs a monthly capacity meeting with brand leads. Success means base use of 40–50% at normal peak (illustrative), no incidents caused by the gateway during sales, and scale-outs finished 48 hours before booked peaks.

**Is scaling out only for peaks safe enough?** Only when four things are true. It is **scheduled** well ahead. It has been **practised** at full size this year. Capacity in the region is **confirmed**. There is a **fallback plan** if it fails (drop catalogue, protect checkout). Without all four, keep a higher base.

**3. Key trade-offs**

| Choice | Saving | Risk |
|---|---|---|
| Calendar-based base | Large | Wrong if the calendar is incomplete |
| Scheduled peak scale-out | Pays for peak in one week only | Scaling may be slow or capacity not available |
| Dedicated checkout capacity | Protects the paths that earn money | Higher fixed cost per gateway |
| Reservation chargeback | Honest bookings | Brands play the system or resist |

**Where this stops working:** sales may become frequent, overlapping and unannounced, such as sudden sales driven by social media stars. The calendar then predicts little. A flexible, pay-per-use gateway tier or a larger permanent base is better than booking.

**Edge cases and exceptions:**

- **Scale-out blocked by another change.** Only one infrastructure change runs at a time. So a certificate update or network change started the same day delays the scale-out. Stop other infrastructure changes for 72 hours before a booked peak.
- **Limits on autoscale in several regions.** Learn notes that with multi-region classic deployments, Azure Monitor can autoscale only the units in the primary location. Scale the other regions on the schedule too.

#### Follow-up question and quick answer

> **Follow-up:** A brand books 8,000 requests a second for a launch and uses 1,500. Who pays?
>
> **Quick answer:** The brand pays the reservation, because the group held that capacity for them. Show them a chart of booked and used each month. After two bookings that were too high, require a load test result for the next booking above a set size.

> 🔗 **Go deeper:** [Q185. Standard v2 at its scale ceiling on Black Friday](#sa-m04/h-q185-standard-v2-at-its-scale-ceiling-on-black-friday) · [Q123. Goal spikes outrun reactive autoscaling](#perf-m03/h-q123-goal-spikes-outrun-reactive-autoscaling) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q304. Ninety APIs and three ways to count requests

> **Scenario.** A social media group's 90 public and partner APIs run in six regions behind three different gateway products, after two company purchases. Each counts requests differently: per region, per instance or globally in a shared store. So partners hit limits at different real rates, and support cannot explain why. A global counter would add delay between regions to every call. What company rate-limit standard do you set, how exact must each API type be, and how do you change the counting without breaking partner contracts?

> **The idea:** The same limit counted in different places gives different real limits. Agree one rule for how to count.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** a partner who buys "1,000 calls a minute" really gets 1,000, 6,000 or something in between. It depends on which gateway and region happen to serve them. Support cannot explain it, and partners do not trust the numbers. The fix that everyone suggests first, one global counter, would slow every call.

**The everyday analogy:** three bus companies merge. Each counts the monthly pass in its own way. One counts rides per depot, one per bus, and one at a central office that every ticket checker must phone. A passenger gets 40 rides on one route and 240 on another. The merged company does not need every checker to phone head office. It needs one published rule, and a check every night that settles the totals. Where the analogy breaks: a bus pass is checked afterwards. A rate limit also protects capacity right now. So some limits must still be enforced locally, on the spot.

#### Architectural answer

**1. Root cause / core challenge**

Three places to count give three different real limits for the same contract:

| Counting scope | Effective limit for a contracted L |
|---|---|
| Global shared store | About L |
| Per region | Up to 6 × L if the partner spreads across six regions |
| Per instance | Up to L × instances, often 20 to 60 × L under load |

Two jobs are mixed together:

- **Protection** (keep a back end alive now) must be local and fast.
- **Entitlement** (what the partner bought) needs to be roughly global, but does not need to be decided on every request in microseconds.

API Management shows this pattern. Learn says `rate-limit-by-key` counts calls separately at each gateway, including regional and workspace gateways, does not add them up across the instance, and "is never completely accurate". So any standard must openly accept that counts are approximate.

**Worked example (illustrative):**

- A partner's contract is 60,000 calls an hour (1,000 a minute), across six regions.
- The farthest regions are about 150 ms apart. So a global check that waits for an answer adds up to 150 ms to calls served far from the store. That is three quarters of a 200 ms budget.
- Instead, reconcile (compare and settle the counts) every 10 seconds. Then regions learn within 10 seconds that the allowance is used up.
- At the contract rate that is 1,000 × 10 ÷ 60 ≈ 167 calls per region.
- So at most about 6 × 167 ≈ 1,000 calls too many, or about 1.7% of the hourly allowance.

**How to prove it:** for 20 partners, compare the contract limit with the real rate at which they first see a 429, for each gateway product. Publish that table inside the company. It is the business case.

**2. Production architectural fix**

**The company standard: three API classes, three levels of accuracy.**

| Class | Examples | Mechanism | Accepted accuracy |
|---|---|---|---|
| A: entitlement and billing | Partner quotas, paid tiers | Enforced locally with regional allowances, reconciled to a global ledger every 10 s. Billing from logs. | Within 2% per hour. Billing exact afterwards. |
| B: protection | Timeline reads, search | Local token buckets per region, sized to that region's back end | Per region only. No global promise. |
| C: abuse and burst | Login, posting, follows | Limits per instance or at the edge, plus WAF rate rules | Approximate. Tuned for safety. |

(A token bucket allows a steady rate with short bursts.)

1. **Write the standard once.**
   - Every gateway product must apply the classes in the same way, return 429 with `Retry-After`, and show the remaining allowance in headers.
   - Use header names that match the IETF RateLimit header fields draft (`RateLimit`, `RateLimit-Policy`). It is still an Internet-Draft, so keep the names behind a versioned contract.
2. **Use regional allowances for Class A.** Each partner gets a home region with most of its allowance, and smaller shares elsewhere. The reconciler moves shares around based on real traffic. This removes the call across regions on each request.
3. **Bill from logs, not from counters.** Counters keep the system safe. Invoices come from a reconciled usage store. So approximate counts never affect money.
4. **Migrate in shadow mode (running without enforcing).**
   - Phase 1: run the new counting next to the old on all three gateways. Enforce the old, and log what the new one would have done.
   - Phase 2: compare for each partner. Where the new limit is lower than what they really got, either raise their contract free for a change period, or give 90 days' notice (illustrative).
   - Phase 3: switch enforcement in groups, smallest partners first, with a feature flag to switch back.
5. **Contract wording.** New contracts state the class, the time window, the allowed error ("within 2% per hour") and how regions behave. Existing contracts keep their real limit until renewal.
6. **Govern.** The API platform board owns the standard. Partner management owns contract changes. Success means one real limit per partner per class, fewer support tickets about limits (by an agreed share), and no billing disputes caused by counting.

**3. Key trade-offs**

- **Approximate entitlement** keeps latency low and steady. It needs a stated allowed error and a reconciler that you run.
- **Shadow mode** is slow. But it turns a contract risk into data before anyone is throttled.
- **One standard across three products** limits you to features that all of them have, until two products are removed.
- **Keeping generous old limits** costs capacity during the change, but builds trust.

**Where this stops working:** a limit may be a strict legal or safety limit, for example a regulator's limit on messages sent per account. Then approximate counting is not allowed. Enforce it in the system of record, once per action, not at the gateway.

**Edge cases and exceptions:**

- **A region failover doubles allowances.** When a region fails, its partners go to another one, which may give its own share as well. The reconciler should move the failed region's allowance, not add a new one.
- **Different clocks and windows.** Sliding windows (a moving time period) on one product and token buckets on another allow different burst shapes for the same average. Use a token bucket with a stated burst as the standard, and document it.
- **Partners fixed to one gateway.** Some partners write a regional address into their code. Track how each partner's traffic spreads across regions, and adjust home regions.

#### Follow-up question and quick answer

> **Follow-up:** A partner proves it was throttled at 700 calls a minute, against a 1,000 contract, during the migration. What do you do?
>
> **Quick answer:** Give them credit as the contract says, then check the reconciler. Letting in too few usually means allowances stayed unused in regions the partner did not use. Rebalance more often or increase the share that can spill over. Add the partner's real mix of regions to the shadow comparison.

> 🔗 **Go deeper:** [Q196. Three regional gateways triple a partner's limit](#sa-m04/h-q196-three-regional-gateways-triple-a-partner-s-limit) · [Q300. Global rate-limit counters become the hot path](#perf-m06/h-q300-global-rate-limit-counters-become-the-hot-path) · [Q29. Compare token bucket, leaky bucket, fixed window and sliding window rate limiting.](#sd-interview-tier2/h-q29-compare-token-bucket-leaky-bucket-fixed-window-and-sliding-window-rate-limiting)

> **Mini-challenge:** A social network sells tickets for a creator's live show. In the first minute 240,000 fans arrive (treat them as arriving together), and checkout can serve 2,000 buyers a second. The plan: each of 20 gateway instances lets in 100 buyers a second, counted locally, and returns 429s to everyone else. The app retries every 500 ms. Predict the request rate the gateway faces, and design something better.

<details><summary>Answer</summary>

The plan lets in 20 × 100 = 2,000 a second. So the last fan gets in after 240,000 ÷ 2,000 = 120 s.

- By Little's law, about 120,000 fans are waiting on average (2,000 a second × an average wait of 60 s).
- Retrying twice a second, they send about **240,000 requests a second**, nearer 480,000 at the start.
- That is over a hundred refusals for every buyer served, and the bots that retry fastest win ([Q296](#perf-m06/h-q296-waiting-room-or-429s-for-a-50x-sneaker-drop)).
- Local counts also put nobody in order, and checkout runs at 100% with no spare room.

Instead:

- Serve a cached waiting room at the edge.
- Put everyone waiting at the start in random order.
- A queue service gives signed entry tokens at, say, 1,600 a second (80% of capacity), and slows down when checkout's p99 rises.
- The gateway checks tokens locally, so no global counter is on the main path ([Q300](#perf-m06/h-q300-global-rate-limit-counters-become-the-hot-path)).
- With a check every 15 seconds, 120,000 waiting fans send 120,000 ÷ 15 = 8,000 requests a second. That is **30 times fewer**.

</details>

## Performance in the delivery pipeline: profiling, benchmarks and regression gates (Q305–Q312)

### Q305. Twelve percent benchmark noise hides pricing regressions

> **Scenario.** A derivatives desk's pricing library runs BenchmarkDotNet micro-benchmarks (tiny speed tests) on shared build servers for every pull request. Results vary by up to 12% between runs. So the check either fails at random or lets real 5% slowdowns through, and three such slowdowns reached production last quarter. How do you reduce noise with dedicated hardware, alternating old and new runs and more repeats? Which statistical test decides a slowdown, and would memory allocations be a steadier thing to check?

> **The idea:** A test that varies more than the change you want to find can't decide. Reduce the noise first.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the trading desk's speed tests run on busy shared machines. So the same code can look 12% faster or slower from one run to the next. A real 5% slowdown hides inside that variation. Three slowdowns (regressions) reached production, where slower pricing means old prices and lost trades.

**The everyday analogy:** a spice trader tries to see a 5% difference between two small packets on a kitchen scale on a rocking boat.

- Weighing a hundred times helps a little.
- Weighing both packets on a lab scale on dry land, one straight after the other, helps a lot.

Where the analogy breaks: a packet's weight never changes. Code really does run faster or slower with temperature, cache contents and the machine under it. So some of the "noise" is real behaviour that you choose to leave out.

#### Architectural answer

**1. Root cause / core challenge**

The gate asks a measuring system with 12% noise to find a 5% signal. Statistics alone cannot fix that cheaply.

**Worked example:**

- To tell a 5% change from noise with a two-sample comparison, use about 95% confidence and 80% power (chance of seeing a real change). Then the standard error of the difference must be about 5% ÷ 2.5 = 2%.
- The standard error of the difference between two averages of n runs is CV × √(2 ÷ n). (CV, coefficient of variation, is how much runs vary as a share of the average.)

| Run-to-run CV | Runs needed per side |
|---|---|
| 12% | 12 × √(2 ÷ n) ≤ 2, so n ≥ 72 |
| 2% | 2 × √(2 ÷ n) ≤ 2, so n ≥ 2 |

Seventy-two runs for each side on every pull request makes no sense. Cutting the noise six times makes a few runs enough. So **reduce noise first, then test**.

Where the 12% comes from, usually largest first:

- **Different machines for old and new code.** A result saved last week on another build machine (agent) is compared with today's run on this one. The other machine may have another processor type.
- **Noisy neighbours** on shared agents: other builds compete for processor cores, caches and memory speed.
- **Processor speed changes and heat,** which change how fast the same instructions run.
- **Too few repeats** for code whose time changes with JIT tiering (code compiled again for more speed) and GC (memory clean-up).

**How to prove it:** run an A/A test: the same code version as both old and new, 20 times, on the current agents. That spread is your noise floor. Repeat on a dedicated agent with runs taking turns. The difference is what the fix gains.

**2. Production architectural fix**

1. **Measure old and new code together, on one machine, taking turns.**
   - Build both versions in the same job.
   - Run them one after the other (A, B, A, B) in separate processes. Then slow changes in the machine affect both equally.
   - Never compare with a saved number from another machine.
2. **Dedicated, quiet hardware for the gate.** Keep a small set of dedicated benchmark agents (dedicated hosts or VM sizes close to real hardware). Run one job at a time per machine, with no other work. Fix the VM size and image. Pin benchmark processes to processor cores where the platform allows.
3. **Set up BenchmarkDotNet (a .NET speed test tool) to compare, not to give one number.** Use enough warm-up and repeats for how much the method varies. Mark the old version as the baseline, and let the built-in equivalence test decide:

```csharp
// shape only - check the current docs
[MemoryDiagnoser]
[StatisticalTestColumn("3%")]
public class PricerBench
{
    [Benchmark(Baseline = true)] public double Baseline() => _old.Price(_book);
    [Benchmark] public double Candidate() => _new.Price(_book);
}
```

   BenchmarkDotNet's statistical test column runs a TOST equivalence test against the baseline, with a limit such as 3%. This is a test of "close enough to the same", using Welch or Mann-Whitney. It reports Slower, Faster or Same with p-values.

4. **Decide with a two-step rule.** Fail when the test says "Slower" at the 3% limit **and** the median ratio is over 1.03. Run again if the result is unclear; do not count it as a pass. Mann-Whitney is the safer default, because benchmark times are uneven and often have two clusters.
5. **Block on memory use strictly, and judge time with statistics.**
   - `[MemoryDiagnoser]` reports bytes allocated (memory requested) per operation. For code that always does the same thing, this has almost no noise.
   - Fail any increase in bytes per operation on the busy pricing methods, unless the author gives a good reason.
   - Time is still the real target. But memory use is an early warning that is rarely wrong.
6. **Test in levels.** On each pull request, run only the benchmarks for changed busy code (minutes). Every night, run the full set with more repeats on the same machines, and search automatically for the change that caused any drift.
7. **Guardrail.** Track the A/A noise floor each week. If it goes above 2%, the gate only warns, without blocking, until the machines are fixed.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Dedicated agents | Several times less noise | A small set of machines to pay for all the time |
| Interleaved A/B in one job | Removes drift | Builds two versions. The job takes longer. |
| Allocation gate | Stable, cheap signal | Misses slowdowns that only use more processor. Can block harmless memory use. |
| Statistical test | Fewer false alarms | Needs enough runs. Unclear results mean running again. |

**Where this stops working:** the slowdown may come from how parts work together, not from one method. Examples are competition, total cache use of the whole pricer, or a change in how the risk engine calls the library.

Small benchmarks miss that. You need a large benchmark that replays a real set of trades, and production measures of processor time per pricing call.

**Edge cases and exceptions:**

- **Allocations can fall while time rises.** You may replace a memory request with a larger temporary buffer or a reused object. That can make memory look better and processor time worse. A better memory result must never excuse the timing test.
- **Two clusters from tiered JIT.** A method is sometimes measured before and sometimes after full compiling, giving two groups of times. Make warm-up longer until there is one group. Otherwise the test compares mixtures.
- **New hardware changes every number.** When the benchmark machines change VM size, measure the baseline again for both sides. Old results from the previous hardware cannot be compared.

#### Follow-up question and quick answer

> **Follow-up:** An analyst who builds pricing models says the 3% limit will block their model, which is 2% slower but far more accurate. What then?
>
> **Quick answer:** The gate finds changes; it does not make the decision. The desk's performance owner approves a known, planned slowdown, the measured cost is recorded, and the baseline moves. The gate is there to stop an unplanned 5% that nobody saw.

> 🔗 **Go deeper:** [Q170. Noisy pipeline gates miss a real regression](#perf-m04/h-q170-noisy-pipeline-gates-miss-a-real-regression) · [Q187. Four hundred small regressions slow the feed](#perf-m04/h-q187-four-hundred-small-regressions-slow-the-feed)

### Q306. Canary judge passes an 18 percent CPU regression

> **Scenario.** A marketplace releases search ranking changes to a 5% canary (small first group), and an automatic judge compares canary and production delay for 30 minutes. A release passed with the same p99. Then at full rollout it needed 18% more CPU per query and caused an emergency scale-out. The canary pods ran on newer nodes and were compared with week-old production pods. How do you design canary speed checks with a fair comparison, enough samples and cost measures such as CPU per request? What limit stops the rollout?

> **The idea:** Delay may not change while CPU use grows. Compare a new version with a fresh copy of the old one.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the release check compared the new search code on fast new machines with the old code on older ones, and looked only at response time. The new code used more processor power, but the faster machines hid it. When it reached everyone, they urgently needed almost a fifth more servers.

**The everyday analogy:** a milk company tests a new collection route plan with five new electric vans. It compares their round times with the old plan on its old diesel vans.

- Round times match, so the plan is used everywhere.
- Then the fuel bill jumps, because the new plan adds kilometres that the better new vans had hidden.
- A fair test runs old and new plans on identical vans on the same days, and reads the fuel meter as well as the clock.

Where the analogy breaks: fuel use shows on every round. Extra processor use becomes slower responses only when servers run short of spare room, and a 5% canary never does. (A canary is a release to a small share of users first.)

#### Architectural answer

**1. Root cause / core challenge**

Three design faults added up:

- **Response time is a late signal for efficiency.** A pod (server copy) may have spare processor power. Then 18% more work per query adds microseconds and almost no queueing. p99 moves only when the pod is nearly full. A 5% canary on a fleet that scales automatically never gets there.
- **The baseline (the old version used for comparison) was not the same.**
  - Newer servers can run the same code clearly faster per processor core.
  - Week-old production pods differ from new ones in cache contents, JIT state (compiled code) and memory layout.
  - The canary's better hardware hid its slowdown.
- **Thirty minutes is short.** Spinnaker's canary guidance recommends analyses several hours long and at least 50 data points per measure. It says to compare the canary with an equal baseline deployed at the same time, not with production.

**Worked example:**

- Say the fleet scales automatically to hold 60% CPU (illustrative).
- 18% more CPU per query raises it to 60 × 1.18 ≈ 71% at the same traffic.
- The autoscaler must add about 18% more pods to get back to 60%, during peak. That is exactly the emergency scale-out they saw.
- On the canary, the same 18% on 5% of traffic cannot be seen in response time.

**How to prove it:** compare CPU-seconds per request for canary pods and production pods, split by node SKU (server type). The gap for each type shows how much the hardware hid.

**2. Production architectural fix**

1. **Deploy a fresh baseline with every canary.**
   - Start a baseline deployment of the current version, the same size as the canary, at the same time.
   - Use the same node selector or node pool, so both run on identical server types.
   - Split traffic: 5% canary, 5% baseline, 90% production.
   - Compare canary only with baseline.
2. **Judge efficiency, not only response time.** For each one-minute period, calculate for canary and baseline:
   - CPU-seconds per request (container CPU use rate ÷ request rate);
   - memory in use per pod, and share of time in GC (garbage collection, memory clean-up);
   - calls to other services per request (index, feature store);
   - p50 and p99 response time, and error rate.

3. **Use enough samples and the right test.**
   - Run at least 60–90 minutes across a traffic peak. That gives 60 or more one-minute points per measure.
   - Compare canary and baseline for each measure with a Mann-Whitney U test (a test of whether two sets of values differ). Kayenta's default judge does this at a 98% confidence level. (Kayenta is Spinnaker's canary analysis tool.)
   - Allow a tolerance band for each measure.
4. **Set limits by cost, not by feeling.**

| Metric | Warn | Halt |
|---|---|---|
| CPU-seconds per request | Ratio above 1.02 | Ratio above 1.05, confident |
| p99 latency | Ratio above 1.05 | Ratio above 1.10, confident |
| Error rate | Any increase | Above SLO burn limit |

   On a large search fleet, a 5% CPU slowdown is real money and real spare room. The product owner can clearly approve a known, planned cost increase.

5. **Check again at the next stage.** After passing at 5%, run a second analysis at 25% against a 25% baseline before the full release. Effects of full servers start to show there.
6. **Guardrail.** Track CPU per request across the whole fleet by release version. After release, alert when a new version's figure is 3% higher than the previous one.

**3. Key trade-offs**

- **A baseline deployment doubles the canary's capacity** during the analysis.
- **Longer analysis slows releases.** Allow a fast path for urgent fixes with a short analysis, plus a required CPU review after release.
- **Efficiency limits give false alarms** for planned changes, such as a richer model. Each approved slowdown needs an owner and a recorded cost.
- **Requiring the same server type** may delay a canary if that node pool is short of capacity.

**Where this stops working:** some slowdowns appear only with the whole fleet. For example, a shared cache has fewer hits as more pods use the new key format, or a service behind reaches its limit at 100% of traffic.

A 5% canary cannot show this. You need a step-by-step increase with a check at each step, or a load test at full size.

**Edge cases and exceptions:**

- **Sticky users make the comparison unfair.** With session affinity, a user stays on one server. It may send heavy users to one side. Their heavier queries then raise that side's CPU per request. Assign traffic randomly per request, or compare per type of query.
- **Cold start on both sides.** Canary and baseline both start with empty caches. Leave the first 10 minutes out, or both look worse than production for reasons that go away.
- **Too little traffic at night.** With little traffic, CPU per request per minute is mostly fixed background work. Run analyses at peak hours, or weight by request count.

#### Follow-up question and quick answer

> **Follow-up:** The team says CPU per request varies a lot because the mix of queries changes every minute. How do you make it steady?
>
> **Quick answer:** Assigning each request randomly gives both sides the same mix every minute, which is why the paired baseline matters. If the mix still varies too much, split by type of query (for example short, long and filtered queries) and judge each type separately.

> 🔗 **Go deeper:** [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) · [Q129. Autoscaler quietly absorbs a search regression](#perf-m03/h-q129-autoscaler-quietly-absorbs-a-search-regression)

### Q307. Fleet CPU creeps nine percent with no culprit

> **Scenario.** A social network's feed service uses 9% more CPU per request than three months ago. But no single release showed a slowdown above 1% in its tests. Two hundred engineers release to the service every week. How do you use always-on continuous profiling and difference flame graphs (charts showing where extra CPU goes) to trace the creep to functions, libraries and changes? How much profiling cost and data can you afford, and how do the findings reach the teams that caused them?

> **The idea:** Many tiny slowdowns can't be seen one at a time. Profiling in production shows where the extra CPU goes.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the feed service now needs 9% more computing power for the same work than three months ago. Nobody noticed. No single change caused it. It is hundreds of very small changes, and each one looks harmless. Nobody owns the total, so the bill and the response time both slowly go up.

**The everyday analogy:** a long-distance train now arrives 9% late, although no station changed its timetable.

- Each of many stations quietly added a few seconds of stop time: a longer door warning here, a slower ticket check there.
- Record the train's position every few seconds for a month, and compare station by station with last season. That shows exactly where the minutes went.

Where the analogy breaks: a train stops at a few dozen stations. The feed service runs through thousands of functions that change every week. So you can only compare by sampling (checking now and then), never by timing every call.

#### Architectural answer

**1. Root cause / core challenge**

This is many very small cuts, each smaller than the noise of any test.

**Worked example:**

- 9% over 13 weeks is about 0.66% a week, growing on top of itself (1.0066 to the power 13 ≈ 1.09).
- With 200 engineers releasing, each week's 0.66% is the sum of dozens of changes of 0.01–0.1% each.
- A test before production has 2–5% variation between runs, so it cannot see any of them.
- Production can, because it runs billions of requests a day. The noise problem goes away when the sample is the whole fleet.

So the question is not "which release?". It is "which functions now cost more per request, and when did each start?" That needs:

- **Processor time per function in production,** per request, so more traffic does not look like a slowdown.
- **Time and version information,** so a function's cost can be matched to the releases that changed it.
- **A map of owners,** so findings go to a team, not to a shared dashboard that nobody reads.

**How to prove it:** compare CPU-seconds per 1,000 requests by service version over the quarter. Steps like stairs mean a few large causes. A smooth rise confirms many small changes, and sends you to profiling (measuring where code spends time).

**2. Production architectural fix**

1. **Run an always-on sampling profiler on part of the fleet.**
   - It records call stacks (which function called which) at a low fixed rate, on a random 10–20% of pods (illustrative). Tag each with service, version, region and pod.
   - eBPF-based profilers (which run inside the Linux kernel) are designed for continuous, low-cost use in production.
   - The OpenTelemetry profiles signal (with its eBPF profiler) is still in **public alpha** (very early). The project says not to use it for critical production work yet. So choose a mature profiler and back end today. Plan to move to OTLP profiles when the signal is stable.
   - Application Insights Profiler for .NET is another choice for .NET services. Learn says it samples about once an hour for short sessions, plus when CPU or memory passes a trigger, and adds 5–15% CPU and memory overhead **while active**. That suits occasional detailed study, not an always-on comparison of the fleet.
2. **Set an overhead (extra cost) budget and prove it.** Aim for under 1% CPU for the always-on profiler (illustrative). Measure it with an A/A canary: pods with and without the profiler, same version, same servers, compare CPU per request.
3. **Estimate the data size before you collect it.**

| Item | Illustrative figure |
|---|---|
| Profiled pods | 300 of 2,000 |
| One profile per pod every 10 s, about 20 KB | 300 × 8,640 × 20 KB ≈ 52 GB a day raw |
| Merged per service, version and minute | Well under 1 GB a day |

   Keep raw profiles for a week for detailed study, and per-minute summaries for 13 months to compare one quarter with another.

4. **Compare flame graphs (charts of where time goes), per request.**
   - Compare samples per 1,000 requests by function: this week against a quarter ago, and version N against N−1 during each release (same hours, same servers).
   - Rank by the increase in CPU-seconds per 1,000 requests, not by percentage. Then a small growth in a big function ranks above a tiny function that doubled.
5. **Link findings to owners and changes.**
   - Map each function in the stack to packages and files, then to owners through the repository's code owner rules.
   - For each function that grew most, list the commits (code changes) that touched it in the period.
   - Functions from outside libraries go to the team that owns the library upgrade.
6. **Make sure findings reach teams.**
   - An automatic weekly report per team: CPU per 1,000 requests of their functions, the trend, and the cost in processor cores.
   - Tickets created automatically for any function that grew more than an agreed amount (for example 0.2% of service CPU), with the flame graph comparison attached.
   - A CPU-per-request budget for each service, reviewed monthly by the service owner. Growth above budget needs a fix, or an approved reason with its cost.
7. **Close the loop in the pipeline.** At canary time, automatically compare the profile of the new version with the old one. Then the next slow rise is caught in the release that causes it.

**3. Key trade-offs**

- **Profiling only part of the fleet** reduces overhead and data. But you need enough pods to see rare code paths.
- **eBPF profilers** need high-level (privileged) access to the servers. Security teams must approve this and may limit it.
- **Ranking by total growth** finds the big gains. But it can ignore a small function that grows fast until it is large.
- **Automatic tickets** can become noise. Set limits so that each one is worth an hour of an engineer's time.

**Where this stops working:** the extra time may not be processor work in your code but waiting. This means locks, disk or network input and output, or slow services you call. A CPU profile then looks flat. For those, add wall-clock (total time) or off-CPU profiles and trace analysis.

**Edge cases and exceptions:**

- **Inlined and renamed functions** break comparisons. A function that was split, or inlined (merged into its caller), looks like one new busy spot and one that disappeared. Compare by file or package as well as by function name.
- **A change in traffic mix looks like a slowdown.** More video posts or a new feature can rightly raise CPU per request. Measure per type of request, not only per request.
- **Missing symbols** (name tables) in release builds turn stacks into bare addresses. Publish symbols for every release, or the comparison cannot name the code.

#### Follow-up question and quick answer

> **Follow-up:** The top finding is 2% of CPU in a shared JSON serialiser (code that turns data into text), which no feed team owns. Who fixes it?
>
> **Quick answer:** The team that owns the shared library owns the fix, and the feed service owner decides its priority. Show the cost against the library's owner in the CPU report. If that team has no time, the service owner pays for a fix from the feed's budget, because the feed pays the bill either way.

> 🔗 **Go deeper:** [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time) · [Q187. Four hundred small regressions slow the feed](#perf-m04/h-q187-four-hundred-small-regressions-slow-the-feed)

### Q308. CI latency tests miss coordinated omission

> **Scenario.** An exchange's order gateway must keep p99.9 at 80 microseconds, and its build speed tests always pass. Production shows stalls of 4 ms from time to time. The test tool sends each order only after the last reply, on shared virtual machines without fixed CPUs, and averages percentiles across runs. Why does this tool hide stalls? How do you fix the load generator and how delays are recorded, and what test system do you need before a speed check means anything?

> **The idea:** A test that waits for each reply slows down when the system stalls. So it misses the stall.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the test waits politely for each answer before it sends the next order. So when the gateway freezes, the test freezes with it, and records one slow order instead of hundreds. Real traders do not wait. In production, hundreds of orders queue behind every freeze (stall). A test that cannot see stalls cannot protect the promise made to the market.

**The everyday analogy:** a volunteer measures how long each car takes to cross a junction, but starts timing the next car only after the one before has passed.

- When a lorry breaks down for ten minutes, the volunteer records one very slow car.
- The two hundred cars queued behind it are missed.

Where the analogy breaks: on a road, anyone can see the queue. In a closed-loop test the "queue" is never created at all, because the test tool just stops sending.

#### Architectural answer

**1. Root cause / core challenge**

Three separate faults each hide the slowest cases. Together they make the gate useless.

**Coordinated omission.** A closed-loop load generator (send, wait, send) slows down exactly when the system does. So the stall stops its own measurement. The wrk2 documentation describes this and its fix: send at a fixed rate, and measure latency from the time each request **should** have been sent.

**Worked example:** say production sends 50,000 orders a second (illustrative), one every 20 µs, and the gateway stalls for 4 ms once a second.

| Harness | Orders affected per stall | Share of orders | p99.9 |
|---|---|---|---|
| Closed loop | 1 order records 4 ms | 1 in 50,000 = 0.002% | Not changed, looks fine |
| Open loop at 50,000/s | 4 ms ÷ 20 µs = 200 orders, delays from 4 ms down to 20 µs | 200 in 50,000 = 0.4% | Inside the stall: up to milliseconds |

(Open loop means sending at a fixed rate without waiting for replies.)

The p99.9 comes from the worst 0.1% of orders: the 50 orders nearest the start of each stall, delayed between about 3 and 4 ms. So the true p99.9 is about 3 ms, nearly 40 times the 80 µs target.

**Averaging percentiles.** The average of five runs' p99.9 values is not the p99.9 of all five runs together. One run with stalls and four without averages the stall away. Percentiles must come from merged histograms (counts by time range).

**The test environment.** Shared VMs without pinning (fixing work to processor cores) add:

- delay from the hypervisor (the software that shares the hardware),
- cache disturbance from noisy neighbours,
- processor speed changes,
- interrupts (hardware signals) on the same cores as the gateway.

With an 80 µs target, these effects are as large as what you are measuring. They also differ from production. So a pass or fail says nothing about the real gateway.

**How to prove it:** run the current test tool and an open-loop generator next to each other against the same build for ten minutes. If the open-loop p99.9 shows the 4 ms stalls and the closed-loop one does not, the test tool, not the code, explains the CI passes.

**2. Production architectural fix**

1. **Make the load generator open-loop.** Send at a fixed rate (and replay real bursts) from a timetable, whatever the replies do, with many orders in progress at once. Stamp each order with its **planned** send time. Then latency includes any time the generator was held back.
2. **Record into HDR histograms and merge them.**
   - Record every latency in an HDR (high dynamic range) histogram with enough precision for microseconds.
   - Where the generator cannot keep its timetable, HdrHistogram's `recordValueWithExpectedInterval()` adds the samples a stall would have caused. But fixing the generator is better than correcting afterwards.
   - Merge histograms across runs and generators, and calculate percentiles only from the merged one.
3. **Measure at the right place.** Take timestamps on the network with hardware timestamps from the network card (NIC), where orders enter and leave the gateway machine. Then the generator's own unevenness is not counted. Report p50, p99, p99.9, p99.99 and max, plus the number of stalls above 1 ms.
4. **Build a test environment like production.**
   - The same type of hardware, network card and operating system kernel as production, on dedicated hosts or bare metal (no virtualisation), never shared VMs.
   - Reserved processor cores for the gateway's critical threads, with interrupts sent elsewhere, and the same GC (memory clean-up) and runtime settings.
   - A separate machine for the load generator, also pinned.
   - A "hiccup" meter thread on the gateway machine that measures how late a sleeping thread wakes up. This separates platform stalls from code stalls.
5. **Gate on the right number.** Fail the build if merged p99.9 is over 80 µs. Also fail it if any stall above 1 ms appears in a 10-minute run at production rate. Run long enough to include several stall periods. One minute is not enough to show how a once-a-second event is spread.
6. **Find the 4 ms stall itself.** Match stall times with GC logs, page faults (waits for memory pages) and timer ticks. Also match them with log flushes (writes to disk) and hiccup meter readings. A stall that repeats regularly usually has a regular cause.

**3. Key trade-offs**

- **Dedicated, pinned hardware** is a fixed cost for a test environment. But at microsecond targets, nothing cheaper gives a useful answer.
- **Open-loop generators** can overload the system and cause a chain of failures when it is slower than the send rate. Limit orders in progress, and report "could not keep the rate" as its own failure.
- **Longer runs** slow CI. Run a short basic check on each commit, and the full latency gate every night and for each release candidate.
- **Hardware timestamps** need certain network cards and tools. This ties the test environment to production's hardware choices.

**Where this stops working:** production's stall may come from the shared trading venue environment (market data bursts, another process nearby, very short network bursts), not from the gateway. No isolated test will reproduce it. Then the gate covers only the gateway, and hiccup monitoring in production covers the rest.

**Edge cases and exceptions:**

- **The generator becomes the limit.** An open-loop generator that falls behind its own timetable records its lateness as gateway latency. Monitor how far it slips, and throw away runs where the slip is more than a small part of the target.
- **Warm-up hides or creates stalls.** Code compiling, filling caches and opening connections in the first seconds give slow orders that production rarely sees. Leave out a fixed warm-up period, but report it, so a slower warm-up is still noticed.
- **Coordinated omission in production too.** Clients that stop sending when they get no reply can hide stalls on production dashboards. Measure production from the times orders enter the gateway, not from client round trips.

#### Follow-up question and quick answer

> **Follow-up:** The team wants to correct the old closed-loop results with `recordValueWithExpectedInterval()` and not rewrite the generator. Is that acceptable?
>
> **Quick answer:** As a short-term step, yes: it fills in the missing samples by statistics. But it assumes a constant expected interval, and it cannot show bursts or how the gateway's queue behaves. So build the open-loop generator for the real gate.

> 🔗 **Go deeper:** [Q166. Closed-model test hides on-sale queueing](#perf-m04/h-q166-closed-model-test-hides-on-sale-queueing) · [Q173. Five tools and no comparable percentiles](#perf-m04/h-q173-five-tools-and-no-comparable-percentiles) · [Q185. Market data p99.99 jitter costs members fills](#perf-m04/h-q185-market-data-p99-99-jitter-costs-members-fills)

### Q309. Performance tests add 40 minutes to every pull request

> **Scenario.** A global shop's engineering platform runs a full load test on every pull request. With 1,200 pull requests a day, the tests add 40 minutes to each build and cost more than the test environment they run in. Teams have started to merge without them. Yet two big slowdowns still reached production this year. How do you set levels of speed checks for pull requests, nightly runs and release candidates? What must each level catch, and how do you compare the new cost with the incidents it should prevent?

> **The idea:** One large test on every change is slow and costly. Use quick checks early and bigger tests later.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every code change waits 40 minutes for a big speed test that costs a lot of money, so engineers have learned to skip it. It still missed the two slowdowns that mattered. The company pays for the slowest, most expensive check and gets the least protection.

**The everyday analogy:** a school marks every piece of homework by making the pupil sit a three-hour practice final exam.

- Pupils start handing in homework without telling anyone.
- The two who fell behind this year were missed anyway.
- A practice exam once a term would have shown it, and a five-minute quiz each week would have warned early.

Where the analogy breaks: a pupil's knowledge does not change while the paper waits to be marked. But code changes pile up behind a slow gate, so the delay itself creates bigger, riskier groups of changes.

#### Architectural answer

**1. Root cause / core challenge**

One expensive test tries to do three jobs, and does none of them well.

**Worked example:** 1,200 pull requests (PRs) × 40 minutes = 48,000 minutes, or **800 hours of load testing a day**, plus the environment it needs. That is the cost. Meanwhile:

- **A full load test per pull request is weak statistics.** One run of a shared, noisy environment varies a lot. It varies enough to hide a 10–20% slowdown (see the A/A method in Q170). Many runs for each PR cost too much.
- **Most pull requests cannot change speed in a way a load test sees.** Changes to documents, screen text and tests only still pay 40 minutes.
- **The slowdowns that got through were probably of other kinds:**
  - a change in how the database runs a query, visible only with data of production size,
  - a cache key change, visible only at full traffic, or
  - a slow rise across many PRs.

  A load test per PR on staging data catches none of these.
- **Skipping makes sense to people.** When a gate costs 40 minutes and fails on noise, teams go around it, and the platform loses control completely.

**How to prove it:** take last year's speed incidents and near misses. Sort them by what would have caught each one earliest. That could be a budget on a small unit of code or a nightly test with production-like data. It could also be a long test of a release candidate, or a canary. That table gives each level of testing its job.

**2. Production architectural fix**

```mermaid
flowchart LR
  PR["Every pull request<br/>under 5 minutes"] --> MG["Merge to main"]
  MG --> NT["Nightly on main<br/>repeated load tests"]
  NT --> RC["Release candidate<br/>peak shape and soak"]
  RC --> CN["Canary in production<br/>efficiency judge"]
  NT -->|"regression found"| BS["Automatic bisect<br/>to the commit range"]
```

1. **Tier 1, every pull request (minutes, cheap, same result each time):**
   - small benchmarks for changed busy code, with memory budgets;
   - checks on number of queries and response size in integration tests (an N+1 query, one extra query per item, fails here and not in production);
   - a short small load test only when the change touches a service on the critical path, chosen by file path rules.
   Must catch: large local slowdowns and known bad patterns.
2. **Tier 2, every night on the main branch (statistical):**
   - full load tests for each critical journey, repeated and taking turns with the last good build, on data shaped like production.
   - Fail on fixed maximum values, and do a separate comparison for slowdowns.
   - Must catch: 5–10% slowdowns in a journey and slow rises across many PRs. When one is found, search the day's merged changes automatically to find it (bisect).
3. **Tier 3, release candidate:** tests shaped like peaks (flash sale arrival patterns), long soak tests for memory leaks, and failover under load. Must catch: capacity and stability problems.
4. **Tier 4, production canary:** CPU per request and response time against a new baseline. Must catch: what only real traffic shows.
5. **Use what the managed tool really does.** Azure Load Testing supports fail rules on client-side measures in the pipeline YAML (response time percentiles, error percentage, request rate). But Learn says fail rules on **server-side** measures cannot be set from Azure Pipelines or GitHub Actions. So the nightly job reads CPU per request from Azure Monitor itself.
6. **Show the money.** Show one table to the engineering leadership meeting:

| Line | Old model | New model (illustrative) |
|---|---|---|
| Load-test hours a day | 800 | About 60 (nightly plus release candidates) |
| Median added PR time | 40 min | Under 5 min |
| Escapes caught by tier, from incident replay | 0 of 2 | Expected 2 of 2 |

   - Turn escapes (problems that got through) into incident cost (revenue at risk, engineer hours, scale-out spending), and compare with test spending.
   - Check the claim with **seeded slowdowns**: each month, add known 5%, 10% and 25% slowdowns on purpose and see which level catches them.
7. **Govern.** The platform engineering lead owns the standard. Each journey owner owns its nightly limits. Success means PR time under 5 minutes, fewer escapes per quarter, a high share of seeded slowdowns found, under 5% false failures, and lower test spending per month. Skipping a level needs a recorded exception.
8. **Introduce it in phases:** for one quarter, the per-PR load test only warns while the nightly level runs in parallel. Remove it once the nightly level has shown it finds seeded slowdowns.

**3. Key trade-offs**

- **Problems are found later.** A slowdown found at night is found up to a day later, among a group of commits. So an automatic search for the cause is essential.
- **Production-like data costs money and needs controls** (hiding personal data, keeping it fresh). But without it, Tier 2 misses database query slowdowns.
- **Choosing tests by file path** can skip a test that a "harmless" change needed. Review the rules after every escape.

**Where this stops working:** one service may get changes merged so often that a night holds too many commits, and finding the cause takes more than a day. Then run Tier 2 every few hours, or use merge queues that test small groups.

**Edge cases and exceptions:**

- **Competition on a shared environment at night.** If every team's nightly tests run at 02:00 on the same environment, they disturb each other. Give time slots, or separate windows for critical journeys.
- **Urgent fix path.** An urgent fix cannot wait for the nightly run. Allow a fast lane with Tier 1 plus one targeted load test, and require a Tier 2 result within 24 hours.

#### Follow-up question and quick answer

> **Follow-up:** A team lead asks why their pull request should wait even five minutes when it only changes CSS (page styling). Is that fair?
>
> **Quick answer:** Yes. Path rules should skip speed checks completely for changes that cannot affect speed. But CSS can still affect page size and drawing. So send it to a front-end budget check (bundle size, Core Web Vitals in a test) instead of an API load test.

> 🔗 **Go deeper:** [Q170. Noisy pipeline gates miss a real regression](#perf-m04/h-q170-noisy-pipeline-gates-miss-a-real-regression) · [Q172. Year-round performance environment the CFO wants gone](#perf-m04/h-q172-year-round-performance-environment-the-cfo-wants-gone) · [7. Load testing with Azure Load Testing](#services-scale/h-7-load-testing-with-azure-load-testing)

### Q310. Profiling production under banking data controls

> **Scenario.** A bank wants always-on profiling across 400 production services to find CPU and delay slowdowns that earlier tests miss. The security team blocks it, because profilers might capture memory contents, values passed to functions or customer data, and data rules limit where diagnostic data may be stored. How do you decide which profile types may run all the time and which need special emergency approval? What extra cost is acceptable on payment paths, and what rules on storage time, place and access would you take to the risk committee?

> **The idea:** Profilers differ in what data they can see. Allow the safe kinds always, and control the risky ones.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** engineers want a constant, cheap record of where the bank's software spends its time, to catch slowdowns that testing misses. The security team worries that the same tools could copy customer data out of memory. Both are right about some tools. So the job is to separate the safe kind from the risky kind, and prove the difference to the risk committee.

**The everyday analogy:** someone studies how time is used in a bank's back office.

- An observer notes every few seconds which desk each clerk is at, and never reads the papers in their hands. This shows where the hours go without showing any customer's details.
- Photocopying a clerk's desk in the middle of a task is different, and needs a manager's signature.

Where the analogy breaks: the observer's notes stay in the office. Profile data is sent to a storage account. So where it is stored and who can open it matter as much as what it records.

#### Architectural answer

**1. Root cause / core challenge**

"Profiling" (measuring where code spends time and memory) covers tools that expose very different amounts of data. The security team is reacting to the worst of them. The engineers mostly need the safest.

| Profile type | What it records | Customer-data exposure | Proposed class |
|---|---|---|---|
| CPU stack sampling | Function names and call stacks, counts | None by design. Risk only through labels or symbols. | Always on |
| Wall-clock and off-CPU sampling | Stacks while waiting | Same as CPU | Always on |
| Allocation sampling | Stacks that request memory, object types, sizes | Types and sizes only | Always on, reviewed |
| Lock contention | Stacks and wait times | None by design | Always on |
| Exception snapshots | Local variables and parameters | High | Break-glass |
| Heap dumps and core dumps | Whole process memory | Highest: card numbers, tokens, keys | Break-glass, isolated |

("Break-glass" means used only in an emergency, with approval.)

Learn says clearly what the risky tools can hold: Snapshot Debugger snapshots "might contain personal data or other sensitive information in variable and parameter values". Stack samplers do not read variable values at all.

Two risks remain in the safe class:

- **Labels.** Teams add tags to profiles (endpoint, tenant). A URL path with an account number, or a customer ID used as a label, leaks data. Labels must come from an allow list.
- **Privilege.** eBPF-based profilers for the whole fleet (they run inside the Linux kernel) need high-level access to the servers. That is a platform security question of its own, even if the data is harmless.

**Overhead on payment paths.** Learn says Application Insights Profiler for .NET adds 5–15% CPU and memory **while active**, in short sessions about once an hour. On a payment path close to its time budget, 15% for even two minutes is too much.

Low-rate stack sampling is designed for continuous production use. Set the payment path budget at under 1% CPU and no measurable change in p99 (illustrative). Prove it before rollout with an A/A canary (same version with and without the profiler).

**Worked example (illustrative):**

- Sampling 600 of 3,000 pods, one 20 KB profile every 10 seconds, is 600 × 8,640 × 20 KB ≈ 104 GB a day raw.
- Merged per service, version and minute, it is around a gigabyte a day.
- That is small enough to store in the region.

**2. Production architectural fix**

1. **Write a profiling data standard** with the classes above, and get approval from the CISO (chief information security officer) and the data protection officer. It treats stack profiles as operational metadata, confirmed by reviewing a sample of real profiles.
2. **Technical controls for the always-on class:**
   - a list of allowed profile types per runtime, with memory dump and snapshot features turned off by settings and policy;
   - a list of allowed label keys, enforced at the collector, which drops anything else;
   - symbol files (name tables) kept inside the company;
   - an A/A overhead test before each service joins, and automatic switch-off if overhead goes over budget.
3. **Location and storage.**
   - Keep profile data in the bank's approved region.
   - If you use Application Insights Profiler or Snapshot Debugger, set up **bring your own storage** (BYOS: your own storage account). Learn says the storage account must be in the same location as the Application Insights resource.
   - BYOS is required when you use Private Link or customer-managed keys.
   - You then control encryption, network access and deletion.
   - Note that Learn says Code Optimizations does not work with BYOS.
4. **Retention (how long to keep).** Raw profiles 7–14 days. Per-minute summaries 13 months (illustrative), enough to compare one quarter with another. By default, Learn says Profiler data is deleted after 15 days and debug snapshots are stored for 15 days.
5. **Access.** Role-based access, with higher access for raw profiles given only when needed and for a short time. Engineering can see summaries. Every access is logged and reviewed monthly.
6. **Break-glass for the risky class.** Snapshots, heap dumps and core dumps need:
   - a ticket,
   - approval from the service owner and security,
   - a time limit (for example 4 hours),
   - storage in a separate encrypted store with automatic deletion after the investigation, and
   - a review afterwards.
7. **Introduce it in phases.**
   - Phase 1: 20 services that do not handle payments. Measure overhead and review sample profiles with security.
   - Phase 2: payment services in canary only, then the whole fleet.
   - Phase 3: connect findings to release gates.
8. **What the risk committee sees:** the standard, the sample review evidence, overhead results, a data flow diagram and the break-glass log. Success means slowdowns found per quarter, no data incidents, and overhead within budget.

**3. Key trade-offs**

- **Leaving out snapshots and dumps** means some bugs stay harder to find. Break-glass makes them available, with extra steps.
- **eBPF profilers** cover every runtime without code changes, but need privileged agents on the servers. Profilers made for one runtime avoid that, but need work for each programming language.
- **BYOS** gives the bank control. It also gives the bank the storage, network and deletion costs and work.

**Where this stops working:** a regulator or data location rule may forbid any operational data from leaving a certain zone in the bank's own buildings. Then managed profiling services cannot be used. You run your own profiling back end inside the zone. This is more work, but the same classes apply.

**Edge cases and exceptions:**

- **Function names can contain data.** Generated code, dynamic SQL or method names built while running may include identifiers. Scan a sample of collected names for patterns such as card numbers before you call the class safe.
- **Crash dumps on by default.** Many runtimes and container platforms write core dumps when they crash. Check, and turn them off or send them elsewhere. Otherwise the "break-glass only" rule is broken without anyone deciding it.

#### Follow-up question and quick answer

> **Follow-up:** Security asks for proof that no customer data ever reaches the profile store. What do you show?
>
> **Quick answer:** The settings (profile types and label allow list enforced at the collector). A scheduled scan of stored profiles for sensitive data patterns, with its results. And a regular test that tries to send a label that is not allowed, and shows it was dropped. Evidence from tested controls is stronger than a design document.

> 🔗 **Go deeper:** [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time) · [Q307. Fleet CPU creeps nine percent with no culprit](#perf-m06/h-q307-fleet-cpu-creeps-nine-percent-with-no-culprit)

### Q311. Weekly app release regresses start time for millions

> **Scenario.** A social app releases every week, built by 40 feature teams. Twice this quarter, a release made cold start 600 ms slower and increased frozen screens by 30%. It was noticed only after it reached 100 million users. Device-lab tests cover twelve phone models, but users have thousands. How do you combine lab checks, a step-by-step rollout with speed data and automatic stops? Who owns the budget that makes a team fix a slowdown before the next release leaves?

> **The idea:** A test lab can't copy every user's phone. Release in steps and measure speed on real devices.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** twice this quarter, a weekly update made the app clearly slower to open and less smooth to scroll. Nobody noticed until it was on 100 million phones. Slow starts lose sessions (visits), and sessions are the business. Forty teams add code to each release. With no clear owner, everyone thinks someone else will fix it.

**The everyday analogy:** a seed company tests a new seed type on twelve test farms, then sends it to every farmer in the country at once.

- Twice, the crop failed on types of soil that no test farm had.
- A careful company releases district by district.
- Experts compare the harvest with last year's seed on the same soil, and stop shipments as soon as a district does worse.

Where the analogy breaks: a bad harvest takes months to show. App data from the first 1% of users arrives within hours. So the "district" check can be automatic and fast.

#### Architectural answer

**1. Root cause / core challenge**

The release process has no speed signal between the test lab and full release.

- **The lab cannot copy all users' phones.** Twelve models cannot cover thousands. But they can cover the **types** that matter: slow processor, little memory, old operating system, certain graphics chips (GPU families). If the twelve are mostly new top phones, a 600 ms slowdown on cheap phones cannot be seen.
- **Release is fast and blind.** A staged release reaches more users step by step. If it moves forward by the calendar and not by evidence, there is a risk. It reaches 100 million users before anyone compares speed with the previous version.
- **No owner for shared costs.** Cold start (opening when the app is not in memory) is a shared time budget. 40 teams each add a little start-up work. A slowdown has no natural owner unless start time is split by team.

**Worked example (illustrative):**

- At 1% rollout of 100 million users, about 1 million users run the new version.
- If 30% open the app cold on a given day, that is 300,000 cold starts.
- That is enough to see a 5% change in p75 cold start for each device type within hours, when you compare with the previous version. Use the same day and device types.
- Waiting for 100% makes the statistics no better. It only does more harm.

**How to prove it:** for the two bad releases, chart cold start p75 by version and device type against rollout percentage. The slowdown was visible at 1% on cheap device types. The process just did not look.

**2. Production architectural fix**

```mermaid
flowchart LR
  LB["Device lab gate<br/>12 models by class"] --> S1["Staged rollout 1 percent"]
  S1 --> J["Version comparison<br/>same day, same device class"]
  J -->|"within budget"| S2["Advance to 5, 20, 50, 100"]
  J -->|"regression"| H["Halt rollout<br/>flag off or fix"]
  H --> O["Owning team<br/>from start-up spans"]
```

1. **Choose the test phones again, by type.**
   - Choose the twelve models to cover users' device types, weighted by number of users. Include at least four cheap phones, the oldest supported operating system, and the most common graphics chips.
   - Run start-up and scrolling speed tests (Android Macrobenchmark and the iOS equivalent) many times on each build, compared with the previous release on the same phones.
   - Block on the median and p90 of repeated runs per type.
2. **Measure start-up and screen frames inside the app.**
   - On Android, record time to initial display and time to full display (call `reportFullyDrawn` when content can be used).
   - Record frozen frames. Android defines these as frames that take longer than 700 ms.
   - Use the matching measures on iOS.
   - Tag each sample with app version, device type and operating system.
3. **Move the release forward on evidence, not on the calendar.**
   - Google Play staged rollouts do not increase by themselves. Halting (stopping) means new users do not get the version. Users who already have it keep it.
   - Apple's phased release runs over seven days (1%, 2%, 5%, 10%, 20%, 50%, 100%) and can be paused for up to 30 days in total. But note: anyone can still download the update by hand from the App Store during a phased release.
   - Each step goes ahead only when the version comparison passes for every device type.
4. **Automatic stop rules (illustrative):** stop when cold start p75 for any major device type is more than 5% worse than the previous version, with statistical confidence. Also stop when frozen frames per session are more than 10% worse. A stop calls the release captain (the person in charge of the release).
5. **Fix with feature flags (remote on/off switches).** New features ship behind remote flags. A slowdown traced to one feature is then switched off without a new app version. That makes stopping cheap.
6. **Ownership and budget.**
   - **Start-up budget:** for example, 1,500 ms cold start p75 on the standard cheap phone type. The app platform team splits it with feature teams that run code at start-up.
   - **Tracing:** timed spans per module at start-up show each team's share, so a slowdown is linked to a named team.
   - **Rule:** a team whose code causes a stop fixes it or turns it off before the next release leaves. If not, its feature stays turned off. The release captain enforces this. The mobile platform lead owns the budget.
7. **Measure success:** slowdowns caught before 5% rollout, number of releases that reach 100% with a slowdown (target zero), and the trend of cold start p75 per device type.

**3. Key trade-offs**

- **Slower rollouts** delay features by a day or two. Steps based on evidence can still be fast when the comparison passes.
- **More measurement** adds a small cost to the app, and the data needs a privacy review.
- **Splitting the budget by team** can cause arguments about shared libraries. The platform team owns those parts.
- **Flags everywhere** make code more complex and need clean-up.

**Where this stops working:** iOS users can update by hand during a phased release. Some slowdowns also appear only after days (a growing cache, database changes on the phone). Short comparisons will not catch slow-growing problems. Keep a 30-day trend per version as a second check.

**Edge cases and exceptions:**

- **The first launch after an update is different.** It often compiles code again or moves data, so it is slower for everyone. Compare "first start after update" separately from normal cold starts, or every release looks slower.
- **Early users are not average.** If the choice of the first 1% is not random, they may have newer phones. Always compare within device types, never with averages over all users.
- **Stopping does not remove the version.** Users who already updated keep the slow version. So the fix must be a new version or a flag change.

#### Follow-up question and quick answer

> **Follow-up:** A product director wants to ignore a stop because a marketing campaign depends on the feature. Who decides?
>
> **Quick answer:** The release captain decides with the mobile platform lead, using the cost. They compare the measured effect of the slowdown on sessions with the value of the campaign. If the feature is behind a flag, release with the feature off on the affected device types. Then the campaign runs where speed is fine.

> 🔗 **Go deeper:** [Q290. Twenty-two SDKs delay app start to 4.8 seconds](#perf-m06/h-q290-twenty-two-sdks-delay-app-start-to-4-8-seconds) · [Q188. Fast servers and slow first frames](#perf-m04/h-q188-fast-servers-and-slow-first-frames)

### Q312. Shared logging library upgrade raises fleet CPU 15 percent

> **Scenario.** A large group's platform team upgraded a shared logging and monitoring library used by 300 services across banking, retail and media. The change passed every functional test. But total CPU rose 15%, autoscalers added capacity worth a large part of the monthly cloud bill, and two speed-critical services missed their p99 targets. Who should have caught this, how do you speed-test shared libraries before rollout, and what step-by-step adoption rule do you set for platform libraries?

> **The idea:** A shared library's cost is paid by every service that uses it. Test its speed and roll it out in steps.

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** one small upgrade to a library that almost every service uses made all the systems work harder. Nothing broke, so every test passed. But the group now pays for more servers, and two important services became slower. No rule said a shared building block must prove its cost before it goes everywhere at once.

**The everyday analogy:** a company's vehicle manager changes every vehicle in three divisions to a new engine oil.

- It meets the oil standard, so every inspection passes.
- But fuel use across all vehicles rises 15%, and two delivery vans with tight timetables start missing their times.
- A careful manager tries a new oil on a few vans of each type. They read the fuel records for a month. Then they roll it out division by division.

Where the analogy breaks: an oil change is slow to undo. A library can be set back to the earlier version in one deployment. So a step-by-step rollout with fast rollback is cheap.

#### Architectural answer

**1. Root cause / core challenge**

A shared library is a **multiplier**: its cost per call is paid on every log line, in every service. Functional tests check what it does, not what it costs. And the upgrade went to all 300 services at once.

**Worked example (illustrative):**

- Say logging and telemetry (monitoring data) used 3% of fleet CPU before the upgrade.
- A 15% rise across the fleet means it now uses about 18%. So the library became six times more expensive per call.
- On services that scale automatically, CPU decides the number of instances. So compute for those services rises by up to 15% at the same traffic.
- For the two services where speed matters most, more CPU per request means more processing time. Near their scaling limit it also means queueing, which shows first at p99.

Common causes in a logging upgrade, which a profile (a measure of where time goes) can tell apart:

- message text is built or converted **before** the log level check, so turned-off debug lines still cost;
- a new default records stack traces, scopes or extra context on every event;
- logs are sent while the caller waits, or in smaller batches, so threads wait for input and output;
- each event is cleaned of sensitive data (for example with regular expressions, text patterns) without compiled or saved patterns.

**Who should have caught it?** The **platform team**, as the producer. It is the only group that sees the change before 300 users of the library do. Asking every user to test the speed of a dependency does not work at that size.

But this is a gap in the system, not one person's failure. There was no speed contract for platform libraries, no benchmark gate and no rule for step-by-step adoption.

**How to prove it:** compare CPU profiles of one affected service before and after the upgrade, per request. The library's functions will show growth. Confirm by setting one service back to the old version and comparing CPU per request.

**2. Production architectural fix**

1. **Reduce the harm now.** Roll back the two speed-sensitive services first, then the rest. Or release a patch that brings back the old defaults. Let autoscalers shrink again, and confirm the bill falls.
2. **Give every platform library a performance contract.** Publish budgets for the busy functions, for example:
   - a log call below the turned-on level costs almost nothing and requests no memory;
   - a turned-on structured log call costs less than a stated number of microseconds and bytes of memory;
   - the cost of sending logs out at a standard event rate.
3. **Benchmark the contract on every library release.**
   - Use BenchmarkDotNet test sets (or the matching tool in another language) for the busy functions.
   - Compare with the previous release on dedicated build machines.
   - Memory budgets block the release. Time is judged with statistics.
   - For .NET, the advice is to use the `LoggerMessage` source-generated pattern, so text is built only when the level is turned on. The library's own benchmarks prove that it does.
4. **Add a large benchmark with example services.** Choose three to five typical users of the library (a high-volume API, a speed-sensitive service, a batch job). Run each with old and new versions under replayed load and compare CPU per request and p99. Fail the release if CPU per request rises more than 2% (illustrative) without an approved reason.
5. **Set a step-by-step adoption standard for platform libraries.** (A ring is one group in the order of rollout.)

| Ring | Who | Duration | Exit criterion |
|---|---|---|---|
| 0 | Platform team's own services | 3 days | CPU per request rise no more than 1% |
| 1 | Volunteer services, about 10%, from each division | 1 week | Same, plus no SLO burn |
| 2 | About 50%, without speed-critical ones | 1 week | Same |
| 3 | Speed-critical and remaining services | After ring 2 | Service owner approval |

   - Dependency update bots open pull requests ring by ring, not all at once.
   - New behaviour ships behind settings that keep the old behaviour by default for one release.
6. **Govern across divisions.**
   - Platform libraries are classed as tier 1 (most critical) dependencies.
   - The group platform architecture meeting owns the standard. The platform team owns the contract and benchmarks. Each division's lead approves ring 3 for its critical services.
   - Success means CPU per request tracked by library version across the fleet, slowdowns caught before ring 2, and rollback in under one day.

**3. Key trade-offs**

- **Step-by-step adoption slows security fixes.** Allow a fast path for urgent security patches with a shorter ring 0. But never skip measurement.
- **Example services are only a sample.** A user with an unusual logging pattern can still get slower. Tracking CPU per request by library version across the fleet is the backup.
- **Users fixing their version** avoids surprises but leads to many versions in use. Set a maximum delay, for example two minor versions.

**Where this stops working:** the cost may depend on how each service logs: amount, size of each entry, number of different field values. A library can be efficient per call while a service logs ten times too much. That needs a log budget and sampling per service, not only library benchmarks.

**Edge cases and exceptions:**

- **Indirect upgrades.** A service can get the new library through another package without anyone choosing it. Lock files (fixed version lists) and a bill of materials (a list of everything in a build) make this visible. The ring rules apply to indirect versions too.
- **Monitoring back-end costs change too.** A library that sends more spans or fields raises the bills for receiving and storing data, even if CPU stays the same. Include events per request and bytes per event in the contract.

#### Follow-up question and quick answer

> **Follow-up:** A division head says the platform team should not be allowed to touch their services' dependencies at all. How do you reply?
>
> **Quick answer:** Agree that they have control, but not that they stand apart. The division approves ring 3 for its critical services, and can stay on a version within the agreed delay. In return, it stays on supported versions. Different logging libraries cost more in security patches and missing monitoring data than one well managed shared library.

> 🔗 **Go deeper:** [Q307. Fleet CPU creeps nine percent with no culprit](#perf-m06/h-q307-fleet-cpu-creeps-nine-percent-with-no-culprit) · [Q305. Twelve percent benchmark noise hides pricing regressions](#perf-m06/h-q305-twelve-percent-benchmark-noise-hides-pricing-regressions) · [Q129. Autoscaler quietly absorbs a search regression](#perf-m03/h-q129-autoscaler-quietly-absorbs-a-search-regression)

> **Mini-challenge:** A banking group's platform team proposes one rule for all 400 services. It fails any pull request whose benchmark is more than 2% slower than the saved baseline, judged on one run each. The benchmarks run on shared CI machines where runs vary by 8%. Last quarter there was a looser 10% gate. Under it, fleet CPU per request slowly rose by 6% with no failed build. Predict what the new rule does, and what you would make the standard instead.

<details><summary>Answer</summary>

With 8% noise per run, the difference between two single runs spreads by 8 × √2 ≈ 11.3%.

- A 2% limit is only 0.18 standard deviations (the usual size of spread) away.
- So about **43% of builds with no change fail** at random (if the noise is roughly normal).
- Teams will find ways around the gate within weeks ([Q309](#perf-m06/h-q309-performance-tests-add-40-minutes-to-every-pull-request)).

To find 2% honestly you need a standard error of 2% ÷ 2.5 = 0.8%. 8 × √(2 ÷ n) ≤ 0.8 gives n ≥ 200 runs on each side ([Q305](#perf-m06/h-q305-twelve-percent-benchmark-noise-hides-pricing-regressions)). Even then, a 6% slow rise made of many tiny changes cannot be seen in each PR ([Q307](#perf-m06/h-q307-fleet-cpu-creeps-nine-percent-with-no-culprit)).

Make this the standard instead:

- quiet dedicated machines running old and new code in turns on the same machine (at 2% noise, about 13 runs on each side can find 2%);
- memory allocation gates on busy code;
- strict gates at the producer for shared libraries, whose cost is multiplied across every service ([Q312](#perf-m06/h-q312-shared-logging-library-upgrade-raises-fleet-cpu-15-percent));
- always-on profiling that tracks CPU per request by version.

</details>

## Check your understanding

1. **A Standard-tier event hub receives a flood of tiny 100-byte "like" events. Which throughput-unit limit is reached first, and how would you see it?**

<details><summary>Answer</summary>

The event count.

- Each throughput unit allows 1 MB/s or 1,000 events a second, whichever comes first.
- So 20 units stop at 20,000 events a second, while carrying only 2 MB/s of 100-byte likes.
- Above that, Event Hubs throttles with `ServiceBusy`.
- You see `IncomingMessages` flat at the limit, while `ThrottledRequests` and client retries rise ([Q269](#perf-m06/h-q269-auto-inflate-ceiling-throttles-viral-event-ingress)).

</details>

2. **What fills up first when a payment gateway enforces exact global rate limits per merchant in Redis at 80,000 requests a second?**

<details><summary>Answer</summary>

One shard.

- Each merchant's counter is one key, and one key lives on one shard. So adding shards never spreads the biggest merchants' traffic.
- Little's law shows the size: 80,000 requests a second × 3 ms is about 240 requests waiting on Redis at any moment.
- On the busy shard, queueing with one server grows as ρ ÷ (1 − ρ): four service times at 80% busy, nineteen at 95% ([Q300](#perf-m06/h-q300-global-rate-limit-counters-become-the-hot-path)).

</details>

3. **What happens if a Fabric capacity's smoothed usage has already filled the next 24 hours when the 06:00 feature refresh starts?**

<details><summary>Answer</summary>

The refresh is refused.

- Fabric spreads background operations, including almost all Warehouse operations, Spark jobs and pipelines, over 24 hours.
- Past 10 minutes of future capacity used, new interactive jobs are delayed.
- Past 60 minutes, they are refused.
- Past 24 hours, all new requests are refused, including background.
- Running jobs continue. So an evening of analyst queries can block the morning refresh, and the models use features up to eight hours old ([Q277](#perf-m06/h-q277-analysts-and-feature-pipelines-on-one-capacity)).

</details>

4. **What happens to the measured p99.9 if a closed-loop load generator meets a 4 ms stall once a second, on a gateway taking 50,000 orders a second?**

<details><summary>Answer</summary>

The stall almost disappears.

- A closed loop waits for each reply before it sends. So only one order per stall records 4 ms: 1 in 50,000, far inside the slowest 0.1%.
- An open-loop generator sends at a fixed rate, and measures from when each order should have been sent.
- 4 ms ÷ 20 µs = 200 delayed orders, 0.4% of each second's traffic.
- The true p99.9 is about 3 ms ([Q308](#perf-m06/h-q308-ci-latency-tests-miss-coordinated-omission)).

</details>

5. **A marketplace must generate 3 million product descriptions before peak, while a live shopping assistant runs. Would you run them on the Standard deployment or on global batch, and why?**

<details><summary>Answer</summary>

Global batch. The job is not too slow; it is in the wrong lane.

- On Standard it uses the same quota as the live assistant, so every 429 it causes hits shoppers.
- Global batch uses a separate enqueued-token quota, at 50% less cost than Global Standard.
- It has a 24-hour target that is not guaranteed.
- With up to 100,000 requests a file, that is at least 30 files.
- Keep a rate-limited Standard lane for new listings that cannot wait ([Q280](#perf-m06/h-q280-three-million-product-descriptions-before-peak)).

</details>

6. **Category listing pages look the same to every visitor and reach 20 times normal traffic at peak. Would you keep building pages in the browser, or move to server rendering with edge caching?**

<details><summary>Answer</summary>

Server rendering with edge caching.

- Render cost grows with cache misses, not with traffic. At a 95% hit ratio, a 20R peak sends 20R × 0.05 = R renders to the origin server, a normal day's load.
- With the main image in the HTML, resource load delay falls from about 2.6 s to 0.1 s.
- LCP falls from 4.1 s to about 1.2 s in this page's illustrative budget.
- Watch the hit ratio: at 80%, the origin renders 4R ([Q288](#perf-m06/h-q288-client-rendered-listing-pages-miss-lcp-at-4-1-seconds)).

</details>

7. **A vLLM replica limited to 8 requests at once serves each in 120 ms, and peak arrivals are 80 a second per replica. What happens, and what does raising concurrency to 64 at 200 ms a request do?**

<details><summary>Answer</summary>

Use Little's law: throughput = requests in service ÷ time in service.

- At 8 requests and 0.12 s, that is 8 ÷ 0.12 ≈ 67 a second. This is below the 80 arriving.
- So the queue grows by about 13 a second until traffic falls, and p99 is mostly waiting.
- At 64 and 0.2 s, it is 64 ÷ 0.2 = 320 a second, four times the arrivals.
- So the replica runs at about 25% and the queue disappears, even though each request takes longer ([Q281](#perf-m06/h-q281-moderation-gpus-idle-at-35-percent)).

</details>

8. **Using the simple one-server rule, how much queueing do brokers at 80% CPU add compared with brokers at 40%, in service times?**

<details><summary>Answer</summary>

Waiting is about ρ ÷ (1 − ρ) service times.

- At 80%: 0.8 ÷ 0.2 = 4.
- At 40%: 0.4 ÷ 0.6 ≈ 0.67.

So halving the load makes queueing six times smaller. A 5 ms producer linger halved broker load in the test. Apply it only to flows that can accept it. Then the queueing for latency-critical flows could fall by more than the 5 ms that was never added to them ([Q264](#perf-m06/h-q264-unbatched-tick-publishing-saturates-the-brokers)).

</details>

> **Module 6 is complete.** The answers continue in [Module 7 answers](#perf-m07).

## Summary

- In pipelines, find the partition, step or chain that decides the finish time.
- AI delay comes from reading, writing and waiting for capacity. Measure each part.
- Test what users feel on real devices and networks, not only server time.
- Limit work by its true cost, and let people in at the rate the system can serve.
- Catch slowdowns early with fair comparisons, step-by-step rollouts and profiling.

## Next steps

- [Module 7 · Performance fundamentals](#perf-m07)
- [Module 5 · Runtime, data access and platform](#perf-m05)

## Sources

- [Event Hubs scalability: throughput units, processing units, partitions](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability)
- [Event Hubs quotas and limits](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas)
- [Event Hubs auto-inflate](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-auto-inflate)
- [Event Hubs .NET exceptions](https://learn.microsoft.com/en-us/azure/event-hubs/exceptions-dotnet)
- [Event Hubs: transactions for Apache Kafka](https://learn.microsoft.com/en-us/azure/event-hubs/apache-kafka-transactions)
- [Event Hubs: Kafka MirrorMaker 2](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-kafka-mirrormaker-2-tutorial)
- [Stream Analytics time handling](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-time-handling)
- [Stream Analytics streaming units](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-streaming-unit-consumption)
- [Kafka producer configs (linger.ms default 5 since 4.0)](https://kafka.apache.org/41/configuration/producer-configs/)
- [KIP-1030: default value changes](https://cwiki.apache.org/confluence/display/KAFKA/KIP-1030:+Change+constraints+and+default+values+for+various+configurations)
- [Flink large state tuning](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/state/large_state_tuning/)
- [Flink state backends (incremental checkpoints, changelog)](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/state/state_backends/)
- [Flink table performance tuning (local-global aggregation)](https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/table/tuning/)
- [FLINK-21054 window slicing](https://issues.apache.org/jira/browse/FLINK-21054)
- [FLINK-21305 late events for cleaned slices](https://issues.apache.org/jira/browse/FLINK-21305)
- [HDInsight on AKS overview (retired 31 January 2025)](https://learn.microsoft.com/azure/hdinsight-aks/overview)
- [Spark SQL performance tuning (broadcast threshold, hints, SPJ)](https://spark.apache.org/docs/latest/sql-performance-tuning.html)
- [Azure Databricks adaptive query execution](https://learn.microsoft.com/en-us/azure/databricks/optimizations/aqe)
- [SPARK-50349 8 GB broadcast limit](https://issues.apache.org/jira/browse/SPARK-50349)
- [Synapse workload isolation](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-workload-isolation)
- [Synapse workload importance](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-workload-importance)
- [CREATE WORKLOAD CLASSIFIER](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-workload-classifier-transact-sql?view=azure-sqldw-latest)
- [Synapse result set caching](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/performance-tuning-result-set-caching)
- [Synapse materialized views](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/performance-tuning-materialized-views)
- [Synapse memory and concurrency limits](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/memory-concurrency-limits)
- [Fabric capacity throttling and smoothing](https://learn.microsoft.com/en-us/fabric/enterprise/throttling)
- [Fabric Warehouse and SQL analytics endpoint smoothing](https://learn.microsoft.com/en-us/fabric/data-warehouse/compute-capacity-smoothing-throttling)
- [Fabric materialized lake views: refresh](https://learn.microsoft.com/en-us/fabric/data-engineering/materialized-lake-views/refresh-materialized-lake-view)
- [Azure OpenAI global batch: separate enqueued-token quota, 24-hour target, limits](https://learn.microsoft.com/azure/foundry/openai/how-to/batch)
- [Provisioned throughput: hourly billing, reservations, quota vs capacity, spillover](https://learn.microsoft.com/azure/foundry/openai/concepts/provisioned-throughput)
- [Content streaming: default buffered vs Asynchronous Filter](https://learn.microsoft.com/azure/foundry/openai/concepts/content-streaming)
- [APIM llm-semantic-cache-lookup policy (score-threshold, vary-by)](https://learn.microsoft.com/azure/api-management/llm-semantic-cache-lookup-policy)
- [APIM llm-token-limit policy](https://learn.microsoft.com/azure/api-management/llm-token-limit-policy)
- [APIM backends: load-balanced pools, priority groups, circuit breaker](https://learn.microsoft.com/azure/api-management/backends)
- [Azure AI Search semantic ranking overview (top 50 results)](https://learn.microsoft.com/azure/search/semantic-search-overview)
- [vLLM metrics design (Prometheus metric names)](https://docs.vllm.ai/en/latest/design/metrics.html)
- [vLLM optimization and tuning (chunked prefill, max_num_batched_tokens)](https://docs.vllm.ai/en/latest/configuration/optimization.html)
- [NVIDIA DCGM profiling metrics](https://docs.nvidia.com/datacenter/dcgm/latest/learn/modules/profiling.html)
- [AKS multi-instance GPU node pools](https://learn.microsoft.com/azure/aks/gpu-multi-instance)
- [Azure Batch Spot VMs](https://learn.microsoft.com/azure/batch/batch-spot-vms)
- [Fabric surge protection (capacity and workspace level)](https://learn.microsoft.com/fabric/enterprise/surge-protection)
- [Fabric Chargeback app (preview)](https://learn.microsoft.com/fabric/enterprise/chargeback-app)
- [Azure Databricks change data feed (automatic and legacy)](https://learn.microsoft.com/azure/databricks/tables/features/change-data-feed)
- [Azure Databricks query history system table](https://learn.microsoft.com/azure/databricks/admin/system-tables/query-history)
- [Snowflake QUERY_ATTRIBUTION_HISTORY view](https://docs.snowflake.com/en/sql-reference/account-usage/query_attribution_history)
- [Foundry Models deployment types](https://learn.microsoft.com/en-us/azure/ai-foundry/foundry-models/concepts/deployment-types)
- [Spillover traffic management for provisioned deployments](https://learn.microsoft.com/en-us/azure/ai-foundry/openai/how-to/spillover-traffic-management)
- [Priority processing for Foundry Models](https://learn.microsoft.com/en-us/azure/ai-foundry/openai/concepts/priority-processing)
- [Azure OpenAI quotas and limits, usage tiers](https://learn.microsoft.com/en-us/azure/ai-foundry/openai/quotas-limits)
- [API Management AI gateway capabilities](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities)
- [Web Vitals thresholds](https://web.dev/articles/vitals)
- [Interaction to Next Paint](https://web.dev/articles/inp)
- [Optimize Largest Contentful Paint](https://web.dev/articles/optimize-lcp)
- [MDN scheduler.yield()](https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield)
- [Android app startup time](https://developer.android.com/topic/performance/vitals/launch-time)
- [Android vitals startup thresholds](https://developer.android.com/google/play/vitals/launch-time)
- [Baseline Profiles overview](https://developer.android.com/topic/performance/baselineprofiles/overview)
- [CrUX methodology](https://developer.chrome.com/docs/crux/methodology)
- [CrUX API](https://developer.chrome.com/docs/crux/api)
- [webpack Module Federation plugin](https://webpack.js.org/plugins/module-federation-plugin/)
- [MDN import maps](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap)
- [Azure Front Door caching](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [Android supported media formats](https://developer.android.com/media/platform/supported-formats)
- [Front Door WAF rate limiting](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-rate-limit)
- [API Management rate-limit-by-key](https://learn.microsoft.com/en-us/azure/api-management/rate-limit-by-key-policy)
- [PSD2 RTS 2018/389 Article 36](https://www.legislation.gov.uk/eur/2018/389/article/36)
- [EBA Q&A 2018_4210 on four AISP requests a day](https://www.eba.europa.eu/single-rule-book-qa/qna/view/publicId/2018_4210)
- [RTS 2018/389 consolidated text, Article 32](https://eur-lex.europa.eu/eli/reg_del/2018/389/2023-07-25/eng)
- [API Management validate-graphql-request](https://learn.microsoft.com/en-us/azure/api-management/validate-graphql-request-policy)
- [Hot Chocolate cost analysis](https://chillicream.com/docs/hotchocolate/v15/security/cost-analysis)
- [API Management log-to-eventhub](https://learn.microsoft.com/en-us/azure/api-management/log-to-eventhub-policy)
- [API Management request tracing](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-api-inspector)
- [ApiManagementGatewayLogs table](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/apimanagementgatewaylogs)
- [API Management send-one-way-request](https://learn.microsoft.com/en-us/azure/api-management/send-one-way-request-policy)
- [Upgrade and scale an API Management instance](https://learn.microsoft.com/en-us/azure/api-management/upgrade-and-scale)
- [Configure autoscale of an API Management instance](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-autoscale)
- [Workspaces in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/workspaces-overview)
- [Azure Managed Redis architecture](https://learn.microsoft.com/en-us/azure/redis/architecture)
- [BenchmarkDotNet statistical testing sample](https://benchmarkdotnet.org/articles/samples/IntroStatisticalTesting.html)
- [Spinnaker canary best practices](https://spinnaker.io/docs/guides/user/canary/best-practices/)
- [Spinnaker: how canary judgment works](https://spinnaker.io/docs/guides/user/canary/judge)
- [Code Optimizations and Application Insights Profiler for .NET](https://learn.microsoft.com/en-us/azure/azure-monitor/optimization-insights/code-optimizations-profiler-overview)
- [Snapshot Debugger for .NET](https://learn.microsoft.com/en-us/azure/azure-monitor/snapshot-debugger/snapshot-debugger)
- [BYOS for Profiler and Snapshot Debugger](https://learn.microsoft.com/en-us/azure/azure-monitor/profiler/profiler-bring-your-own-storage)
- [OpenTelemetry profiles signal](https://opentelemetry.io/docs/concepts/signals/profiles/)
- [OpenTelemetry Profiles enters public alpha](https://opentelemetry.io/blog/2026/profiles-alpha)
- [HdrHistogram](https://github.com/HdrHistogram/HdrHistogram)
- [wrk2: constant-throughput load generator](https://github.com/giltene/wrk2)
- [Azure Load Testing fail criteria](https://learn.microsoft.com/en-us/azure/app-testing/load-testing/how-to-define-test-criteria)
- [App Store Connect: release a version update in phases](https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases/)
- [Google Play: staged rollouts](https://support.google.com/googleplay/android-developer/answer/6346149)
- [Android: slow rendering and frozen frames](https://developer.android.com/topic/performance/vitals/render)
- [IETF draft: RateLimit header fields for HTTP](https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/)
- [API Management and Application Insights: performance implications and sampling](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-app-insights)
