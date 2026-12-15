---
title: Module 6 answers · Data pipelines, AI inference and end-user performance (Q261–Q312)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 6 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering stream processing and consumer lag, batch and warehouse workloads, AI and LLM inference, web and mobile front-end performance, API gateways and rate limiting, and performance regression gates in the delivery pipeline, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 6 of the performance engineering interview bank. The scenarios cover stream processing and consumer lag, batch and warehouse workloads, AI and LLM inference, web and mobile front-end performance, API gateways and rate limiting, and performance regression gates in the delivery pipeline, drawn from banking, e-commerce and social networks.

**All 52 answers are here: Q261–Q312.** 30 are pitched at Solution Architect level and 22 at Enterprise Architect level; each answer says which. The previous module is [Module 5 answers](#perf-m05). The next module continues in [Module 7 answers](#perf-m07). The titles are also listed in the [master index](#perf-index/h-module-6-data-pipelines-ai-inference-and-end-user-performance-q261-q312).

Product behaviour, defaults, limits, versions and dates were checked against Microsoft Learn and other official documentation in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and snippets marked "shape only" show the idea rather than a tested script. Timings, volumes and ratios not in a scenario are illustrative. No prices are given apart from the scenarios' own figures. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon, then an everyday scene that works the same way, and where that comparison breaks. |
| **1. Root cause / core challenge** | The resource that saturates first, the hidden limit or coupling, and how to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail. Enterprise Architect answers add the standard, funding model or governance that makes it stick across teams. |
| **3. Key trade-offs** | What the fix costs, ending with where it stops working. |
| **Edge cases and exceptions** | The odd inputs, races and platform exceptions that bend the answer, and what to do about each. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example** that puts the scenario's numbers through the sums. Each section ends with a **mini-challenge**, and the page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read. Spend 30 seconds naming the resource that saturates first and putting a number on it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Stream processing throughput and consumer lag (Q261–Q269)

### Q261. Per-card ordering caps fraud stream parallelism

> **Scenario.** A card issuer streams 22,000 authorisations a second through Event Hubs, keyed by card number so that velocity features see each card's events in order. Each partition's consumer processes events one at a time, the busiest consumers run at 85% CPU, and event-to-score p99 has reached 1.8 s against a 250 ms target, while adding consumers beyond the partition count does nothing. How do you get parallelism inside a partition without breaking per-card ordering, and what does that do to checkpointing and replay?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a card issuer checks every card payment for fraud as it streams in, and each card's payments must be checked in the order they happened. The checking is now so backed up at busy moments that a fraud score can arrive almost two seconds after the payment, when the bank wanted it in a quarter of a second. Late scores mean fraud gets approved, or good customers wait at the till.

**The everyday analogy:** picture a passport office with 32 counters, where each counter serves applicants whose surnames hash to it, one applicant at a time, because each family's forms must be stamped in order. Opening a 33rd counter does nothing: nobody is routed to it. The fix is to put several clerks behind each counter and give each clerk a fixed slice of surnames, so a family always meets the same clerk and stays in order. Where the analogy breaks: a passport office can tell you which forms are finished, but a stream remembers only one bookmark per counter, so you must work out which bookmark is safe when clerks finish out of order.

#### Architectural answer

**1. Root cause / core challenge**

On Event Hubs a partition is the unit of ordering **and** the ceiling on parallelism. Learn says plainly that the number of partitions equals the maximum number of parallel consumers per consumer group; extra processor instances sit idle. Keying by card number is right for ordering, but the code then processes one event at a time per partition, so each partition's throughput is 1 / service time.

The arithmetic (partition count illustrative, as the scenario doesn't give it):

- 22,000 events/s across 32 partitions is about 690 events/s per partition; with normal key skew the busiest carry about 900/s.
- At 85% busy, the service time is about 0.85 / 900, roughly **0.94 ms** per event.
- A single-server queue at 85% utilisation waits on average about ρ / (1 − ρ) ≈ 5.7 service times, about 5 ms. That doesn't explain a 1.8 s p99.
- **Bursts do.** If a partition's arrivals run 10% above its capacity for 20 s, it builds 90 × 20 = 1,800 events of backlog, which takes 1,800 × 0.94 ms ≈ **1.7 s** to drain. At 85% there is no headroom to absorb a lunchtime spike.

Also check what the 85% is: a single-threaded handler can use only one core, so a pod may show spare CPU while the partition is saturated. If the handler mostly waits on a feature-store read, the fix is the same: more work in flight per partition.

**How to prove it:** plot per-partition event age (`now − EnqueuedTime`) next to per-partition arrival rate. The age should climb exactly when a partition's rate exceeds about 1,000/s and fall at the drain rate.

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

1. **Key-hashed lanes inside each partition.** The dispatcher receives events in order and sends each to lane `hash(card) mod N` (N = 8, illustrative). Each lane is a bounded single-reader channel processed sequentially, so one card's events still run in order, while eight different cards run at once. Bounded channels give backpressure: when lanes fill, the dispatcher stops pulling.
2. **Receive in batches.** Read events in batches rather than one callback per event, so the dispatcher isn't the new bottleneck (for example the batch-processing hooks of the `EventProcessor<TPartition>` primitive; shape only - check the current docs).
3. **Checkpoint the low-water mark.** Lanes finish out of order, but Event Hubs keeps one checkpoint per partition per consumer group. Track completed offsets and checkpoint only the **highest offset below which every event is done**. Checkpoint every second or every few thousand events, not per event, to avoid hammering the checkpoint store.
4. **Make replay harmless.** After a crash or ownership move, the new owner replays from the low-water mark, so events that already finished run again. With 900 events/s and a one-second checkpoint, expect up to about 900 replays per partition per failover, plus whatever was in flight. Velocity counters must therefore be keyed by authorisation ID (add only if unseen, with a TTL longer than the longest feature window), and the decision store must accept the first score per authorisation and ignore repeats.
5. **Size for headroom.** Target lanes so that each partition runs at no more than about 60% of its new capacity at peak, which turns the 1.7 s burst drain into tens of milliseconds.
6. **Durable capacity.** Standard allows 32 partitions per event hub, fixed at creation. Premium allows up to 100 per event hub and can increase but never decrease, and Learn warns the key-to-partition mapping changes when you do. So treat more partitions as a new hub with a planned cutover, not an in-place edit.
7. **Guardrail.** Alert on per-partition p99 event age and lane queue depth, not on consumer CPU.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Lanes in a partition | N-fold parallelism, order kept per card | Low-water-mark tracking; replays must be idempotent |
| More partitions | Simple scaling of consumers | Tier change; remapping breaks order during cutover |
| Faster handler | Helps everything | Limited by feature-store latency |

**Where this stops working:** when one feature needs order across cards, such as merchant velocity, a card-keyed lane can't provide it. That feature needs its own stream keyed by merchant, and a hot merchant becomes the new single lane.

**Edge cases and exceptions:**

- **Changing N on redeploy.** If lane count changes while events are in flight, a card can be processed by two lanes at once and lose order. Drain the partition, checkpoint, then restart with the new N.
- **A slow external call blocks one lane.** One card waiting on a 2 s timeout holds up every card hashed to that lane. Set a timeout below the scoring budget and fall back to a default score, marked as such.
- **Ownership moves mid-batch.** When a partition is rebalanced, the old owner must stop dispatching and abandon in-flight work rather than checkpoint past it, or the new owner skips events.

#### Follow-up question and quick answer

> **Follow-up:** Why not store a separate checkpoint per lane and avoid replaying finished work?
>
> **Quick answer:** The service holds one offset per partition per consumer group, so per-lane checkpoints mean your own offset store and a custom restart path. The low-water mark replays at most a second of events, and idempotent features make those replays free. Build the custom store only if replay cost becomes measurable.

> 🔗 **Go deeper:** [Q67. Event Hubs consumers capped by 32 partitions](#sa-m02/h-q67-event-hubs-consumers-capped-by-32-partitions) · [Q65. Fraud workers at 92 percent utilisation and a 2-second queue](#perf-m02/h-q65-fraud-workers-at-92-percent-utilisation-and-a-2-second-queue) · [Consumers, consumer groups and offsets](#messaging-kafka/h-consumers-consumer-groups-and-offsets)

### Q262. Late mobile events stall flash-sale price windows

> **Scenario.** A marketplace computes per-SKU sales velocity for dynamic pricing in Azure Stream Analytics with one-minute windows. During flash sales, events from mobile apps arrive up to 90 seconds late. With a five-minute late-arrival tolerance, every price update trails demand by five minutes; with five seconds, 12% of events are dropped or re-stamped and velocity is understated. Which timestamp do you window on, how do you choose the tolerance, and would you emit early results and correct them later?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** during a flash sale, the marketplace sets prices from how fast each product is selling minute by minute. Some phone apps send their "someone bought this" events up to a minute and a half late. If the system waits for stragglers, prices react five minutes late; if it doesn't, it undercounts sales and prices too low.

**The everyday analogy:** a cricket scorer has to post the score at the end of each over, but some runs arrive later, after a third-umpire review. Post at once and the board is briefly wrong; wait until every review is done and the crowd stares at a frozen board. Good scorers post at once and amend when the review lands. Where the analogy breaks: a scorer knows exactly which balls are under review, while a stream processor never knows whether more late events are still on their way; it has to guess with a watermark.

#### Architectural answer

**1. Root cause / core challenge**

Two clocks are in play: **event time** (when the shopper tapped buy, in the payload) and **arrival time** (`EventEnqueuedUtcTime` on Event Hubs). Velocity must be windowed on event time, using `TIMESTAMP BY`, otherwise a phone that uploads a batch after reconnecting dumps 90 seconds of purchases into one minute and creates a fake spike.

The surprise is how Stream Analytics turns tolerances into delay. Learn describes the rules:

- While events flow, the watermark is the largest event time seen minus the **out-of-order** tolerance.
- When an input partition has no events, the watermark is the estimated arrival time minus the **late-arrival** tolerance, so output waits by that much. With many partitions, one is often quiet, so a five-minute tolerance becomes a five-minute lag.
- An event older than its arrival time minus the late-arrival tolerance is **dropped or adjusted** (re-stamped, so its `System.Timestamp` changes but the payload time doesn't).
- Stream Analytics emits windowed results **only at window end** and doesn't support partial aggregates, so "emit early, correct later" isn't available inside one job.

The arithmetic with five seconds: 12% of events are late. If they are adjusted, they move into a later one-minute window: the true window is undercounted by 12% and the next one is inflated. A product selling 1,000 units a minute shows 880, then a phantom jump. Dropping loses them altogether.

**How to prove it:** chart the **Late Input Events**, **Out-of-Order Events** and **Watermark Delay** metrics, and a histogram of `arrival − event time` by app version and network type.

**2. Production architectural fix**

1. **Choose the tolerance from data, not guesswork.** Build the lateness distribution. If, say, 97% of events arrive within 20 s (illustrative) and the tail stretches to 90 s, a 20 s tolerance captures nearly everything that matters while adding 20 s of delay, not five minutes.
2. **Split into two outputs, provisional and final.** Run a fast job on event time with the tight tolerance, writing `velocity_provisional` each minute. Run a second job with a wide tolerance (two minutes, above the 90 s tail), writing `velocity_final`. The pricing engine prices on the provisional figure and applies the final figure as a correction, with a bounded step so prices don't twitch.
3. **Or move this stage to an engine with update semantics.** Spark Structured Streaming or Flink can emit a window early and re-emit corrected results until a watermark expires. That is cleaner when corrections are frequent, at the cost of running a second engine.
4. **Fix the clocks you can.** Phones' clocks drift. Have the app send its own clock at upload time, and correct each event by `server receive time − client send time`.
5. **Partition by SKU** so each window's state sits in one partition and `PARTITION BY PartitionId` keeps the job parallel.
6. **Guardrail.** Alert if the late fraction beyond the tolerance exceeds an agreed share (for example 2%, illustrative), which catches a bad app release that batches uploads.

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
| Arrival time | Seconds | Fake spikes on reconnect | Lowest |
| Event time, 5 s | About 5 s | 12% shifted or lost | Low |
| Event time, 5 min | About 5 min | Near complete | Prices trail demand |
| Provisional plus final | Seconds, corrected in about 2 min | Converges | Two jobs, correction logic |

**Where this stops working:** if prices must be final the moment they are shown, for example in a regulated price display, provisional figures can't drive them, and you must accept the wait or price on a slower, smoothed signal.

**Edge cases and exceptions:**

- **Events from the future.** Learn fixes the early-arrival window at five minutes, so a phone with a fast clock has its events dropped. Correct clock skew on the client side, or such events vanish silently.
- **A sparse SKU.** A product that sells once an hour produces no window until something arrives, so its velocity looks like zero rather than unknown. Treat "no window" as missing data in the pricing engine.
- **Replays after a failure.** Corrections can arrive twice. Key the final output by SKU and window end, and upsert.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't substreams with `TIMESTAMP BY ... OVER` solve the slow phones?
>
> **Quick answer:** Substreams give each key its own watermark, which helps when senders' clocks differ. But Learn says the late-arrival tolerance then caps how far substreams may drift apart, so very late uploads are still adjusted. It helps clock skew, not network delay, so you still need the provisional and final split.

> 🔗 **Go deeper:** [Q289. Kafka Streams windows on append time](#sa-m06/h-q289-kafka-streams-windows-on-append-time) · [4. POS events: Event Hubs to bronze, then a watermarked aggregate with restatement](#de-delta-streaming/h-4-pos-events-event-hubs-to-bronze-then-a-watermarked-aggregate-with-restatement)

### Q263. Trending hashtag state grows to 1.4 TB

> **Scenario.** A social network computes trending hashtags in Apache Flink with ten-minute sliding windows that advance every ten seconds, so each event belongs to 60 windows. RocksDB state has grown to 1.4 TB, checkpoints take four minutes and cause backpressure each time, and on New Year's Eve the job falls seven minutes behind. How do you cut the state and checkpoint cost, through pre-aggregated panes, incremental checkpoints or approximate counting, and what accuracy are you willing to trade?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a social network works out which hashtags are trending, recounting the last ten minutes every ten seconds. The way it stores those counts has grown to 1.4 TB, every safety snapshot takes four minutes and slows the job, and on New Year's Eve it fell seven minutes behind. "Trending" that is seven minutes old is not trending.

**The everyday analogy:** imagine a vote-counting hall where every ballot is copied onto 60 overlapping tally sheets, one for each ten-minute period it falls in. The clerks spend all night copying. A smarter hall writes each ballot on one ten-second sheet and adds 60 small sheets together when a result is needed. Where the analogy breaks: real ballots must be counted exactly, but trending only needs the top of the list right, so you can also round off the long tail of hashtags nobody will ever see.

#### Architectural answer

**1. Root cause / core challenge**

A ten-minute window that slides every ten seconds gives 600 / 10 = **60 overlapping windows**. How the job is written decides what that costs:

- **A sliding `DataStream` window with a full window function** keeps every event in each window it belongs to: 60 copies.
- **With an incremental aggregate** it keeps one accumulator per hashtag per window, but every event still updates 60 accumulators: 60 state writes.
- **Slicing (panes)** stores one partial count per hashtag per ten-second slice, so each event updates **one** slice and a window is the merge of 60 slices. Flink SQL's window table-valued functions implement hopping windows this way (the slicing design in FLINK-21054).

So at, say, 1 million events a second on New Year's Eve (illustrative), the naive design does 60 million state updates a second, and the sliced design does 1 million.

The second cost is **hashtag cardinality**. Most hashtags appear once or twice, yet each holds state for ten minutes. That long tail, not the top 100, is most of the 1.4 TB.

The third is **checkpointing**. The Flink docs note that incremental RocksDB checkpoints record only changes since the last checkpoint, but they are **off by default**. A full 1.4 TB snapshot each time explains four minutes. Aligned barriers then block channels during the checkpoint, which shows up as backpressure. Unaligned checkpoints speed barriers through, but the Flink docs warn they don't fix the cause of backpressure.

**How to prove it:** the Flink UI's checkpoint history (full size against checkpointed data size), RocksDB state size per operator, and a count of distinct hashtags per ten-minute window split into those seen once and the rest.

**2. Production architectural fix**

1. **Turn on incremental checkpoints now** (`execution.checkpointing.incremental: true`). Each checkpoint then uploads only new SST files, typically a small fraction of 1.4 TB. Consider unaligned checkpoints for the barrier delay, and the changelog state backend, which Flink describes as reducing checkpoint time in exactly-once mode.
2. **Rewrite as pre-aggregated slices.** Move to a Flink SQL `HOP` window aggregation, or hand-build it: a ten-second tumbling count per hashtag, then a second operator that keeps the last 60 slices per hashtag and sums them. Each event touches one slice.
3. **Split hot keys.** On New Year's Eve one hashtag can carry a large share of traffic on one subtask. Use two-phase (local-global) aggregation: pre-count per subtask, then combine. Flink's table tuning docs describe this local-global pattern for skew.
4. **Cut the tail with approximate counting.** Per slice, keep a Count-Min sketch for all hashtags plus a top-K list (for example the top 1,000, illustrative). A hashtag outside the top-K that suddenly grows is caught by the sketch and promoted. State becomes fixed-size per slice instead of growing with cardinality.
5. **Shorten state lifetime.** Use state TTL or window cleanup so slices older than the window plus allowed lateness are deleted promptly.
6. **Guardrail.** Alert on checkpoint duration over a fraction of the interval and on event-time lag.

**What accuracy to trade:** a Count-Min sketch never undercounts; it can only overcount, by an amount set by its width (illustrative: within 0.1% of total traffic). For trending, that error matters only for hashtags near the cut-off. Agree with the product owner that the top 50 must match an exact offline count, say, 98% of the time, and measure it nightly against a batch job.

**3. Key trade-offs**

| Fix | Gain | Cost |
|---|---|---|
| Incremental checkpoints | Checkpoint time drops sharply | Recovery reads many files; shared-file housekeeping |
| Slicing | 60× fewer state writes | Rewrite; late events for cleaned slices need care |
| Sketch plus top-K | Fixed-size state | Overcounts near the threshold |
| Local-global | Survives hot hashtags | Extra operator and network hop |

**Where this stops working:** if the product needs exact counts per hashtag, for example to pay creators, approximate counting is unacceptable and you are back to sizing exact state, ideally on a disaggregated backend such as ForSt that keeps state in remote storage.

**Edge cases and exceptions:**

- **Late events for a cleaned slice.** Once a slice is merged and removed, a late event can't be added. A Flink issue (FLINK-21305) reported this for cumulative windows. Set allowed lateness slightly above your real tail and count dropped events.
- **Spam bursts.** Bot accounts can push a hashtag into the top-K. Filter known bots before counting, or the sketch will faithfully trend spam.
- **Restoring after a rewrite.** A new operator layout can't restore the old state. Plan a cutover: run both jobs, start the new one from fresh state, and switch after one full window.

#### Follow-up question and quick answer

> **Follow-up:** Why not simply make the slide 60 seconds instead of 10?
>
> **Quick answer:** That gives 10 windows per event instead of 60, which is a sixfold saving for one config line. But trending freshness falls from 10 s steps to 60 s steps, which the product may reject. Slicing keeps the 10 s step at nearly the cost of a tumbling window, so do that first.

> 🔗 **Go deeper:** [Q29. Celebrity post stalls one projector partition](#perf-m01/h-q29-celebrity-post-stalls-one-projector-partition) · [Structured Streaming: a table that never stops growing](#de-delta-streaming/h-structured-streaming-a-table-that-never-stops-growing)

### Q264. Unbatched tick publishing saturates the brokers

> **Scenario.** A trading firm publishes 1.2 million market-data messages a second to a Kafka cluster with producer batching effectively off and the strongest acknowledgement setting, to keep publish latency low. Broker CPU sits at 80%, publish p99 is 45 ms, and a test with a 5 ms linger halves broker load but adds latency that the execution algorithms will not accept. Do you split latency-critical and analytical flows into different topics or clusters, and how do you tune batching, compression and acknowledgements for each?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a trading firm pushes over a million price updates a second through its message system, and it has told the system to send each one immediately and wait until it is safely copied. The servers are now so busy that sending takes up to 45 ms at the slow end, which hurts the trading programs that need prices fast. Waiting a few milliseconds to send in bundles halves the load, but the trading programs won't accept that delay.

**The everyday analogy:** a city courier hub sends every parcel out on its own motorbike the moment it arrives, so the gates jam with bikes and even urgent parcels queue to get out. The sensible hub keeps a few express bikes for the urgent parcels and sends everything else by van every few minutes. Where the analogy breaks: a van saves fuel per parcel, but a Kafka batch also compresses better, so the saving is in both trips and bytes.

#### Architectural answer

**1. Root cause / core challenge**

Broker CPU is driven by **requests**, not bytes. With batching off (`linger.ms=0` and small `batch.size`), each produce request carries only a few records, so 1.2 million messages a second becomes hundreds of thousands of requests a second. Each request costs network handling, a log append and, with `acks=all`, waiting for followers to fetch before the leader replies.

Kafka itself moved away from this: since 4.0 the producer default for `linger.ms` is 5 ms, not 0, with `acks=all` and idempotence on by default.

Then the queueing maths. At 80% broker CPU, a single-server queue waits about ρ / (1 − ρ) = **4** service times; at 40% it waits about 0.67. Publish p99 of 45 ms is mostly request queueing, not replication. That leads to the key insight:

- The 5 ms linger test **halved broker load**. If you applied it only to the flows that don't need it, the latency-critical flows would run on brokers at about 40%, and their queueing delay could fall by more than the 5 ms you didn't add to them.

The second insight: `acks=all` waits for every in-sync replica. For **market data**, a lost tick is superseded by the next one a few microseconds later. Durability matters for orders and fills, not for every tick.

**How to prove it:** broker request-rate and request-queue-time metrics, records per request (`records-per-request-avg` on the producer), and publish latency split by topic.

**2. Production architectural fix**

1. **Classify flows by who reads them.** Execution algorithms need a small set of instruments within milliseconds. Analytics, surveillance and storage need everything, complete, but can wait 50 ms.
2. **Separate topics, and probably a separate cluster for the hot path.** A shared cluster means analytical bursts still raise the hot path's queueing. Give the latency-critical topic its own brokers (or its own small cluster) sized to run below 40% at peak.
3. **Tune each class differently:**

| Setting | Latency-critical topic | Analytical topic |
|---|---|---|
| `linger.ms` | 0 | 10-20 (illustrative) |
| `batch.size` | Default | Larger, for example 256 KB |
| `compression.type` | none or lz4 | zstd or lz4 |
| `acks` | 1, after a risk decision | all |
| Partitions | Enough to spread load, no more | Sized for consumers |

   With `acks=1`, the leader replies once its own log has the record. If the leader dies before followers catch up, the last few ticks are lost. Agree that in writing with the trading desk and risk team; the next tick restores the state.
4. **Remember natural batching.** Even with `linger.ms=0`, records that arrive while a request is in flight join the next batch. Keep `max.in.flight.requests.per.connection` at the default of 5 with idempotence on, so order holds per partition.
5. **Question the transport for the fastest path.** If the algorithms need sub-millisecond ticks, Kafka on a shared network may be the wrong tool; a direct feed handler or multicast, with Kafka as the recorder, is common. Measure before deciding.
6. **Guardrail.** Load-test at 1.5 times peak (illustrative) and alert on broker request-queue time, not just CPU.

**3. Key trade-offs**

- **Separate cluster:** isolates the hot path; costs more brokers, more operations and a second upgrade calendar.
- **Batching analytical flows:** halves broker load; adds 10-20 ms to data nobody trades on.
- **`acks=1` on ticks:** lower publish latency; can lose a handful of ticks on leader failover.
- **zstd:** best compression ratio; more producer CPU than lz4, so test at peak.

**Where this stops working:** if regulators require a complete, gap-free record of every tick as published, `acks=1` on the only copy fails; you then publish ticks fast with `acks=1` and record them separately with `acks=all`, paying twice.

**Edge cases and exceptions:**

- **Hot instruments.** At the open, a few instruments can carry most ticks. If they share one partition, that partition's leader saturates while the cluster looks idle. Key by instrument and spread the top instruments across brokers.
- **Compression with tiny records.** Compressing a batch of two ticks costs CPU and saves almost nothing. Compression only pays on the analytical topic, where batches are large.
- **Upgrading to Kafka 4.x clients.** Producers that never set `linger.ms` silently gain 5 ms of linger. Set it explicitly on the latency-critical producers before upgrading.

#### Follow-up question and quick answer

> **Follow-up:** The trading desk asks for one cluster with "priority lanes". Can you do that?
>
> **Quick answer:** Kafka has client quotas, which cap noisy producers, but no request priority, so the hot path still queues behind analytical requests on the same broker threads. Quotas help, but a separate broker pool is the only reliable lane. Show the desk the per-topic p99 before and after the split.

> 🔗 **Go deeper:** [Producers: keys, idempotence, batching and compression](#messaging-kafka/h-producers-keys-idempotence-batching-and-compression) · [acks and min.insync.replicas — the durability contract](#messaging-kafka/h-acks-and-min-insync-replicas-the-durability-contract) · [Q28. Day-trader streams of 400,000 events](#perf-m01/h-q28-day-trader-streams-of-400-000-events)

### Q265. Exactly-once mode halves clickstream throughput

> **Scenario.** A fashion retailer's recommendation pipeline reads 300,000 clickstream events a second, enriches them and writes to a feature store. Turning on transactional exactly-once processing in its Kafka-compatible pipeline cut throughput by half and raised end-to-end latency from 2 to 9 seconds during sale peaks. The data team insists duplicates would distort recommendations. Is exactly-once worth that cost here, or do you move idempotency into the sink, and how do you prove the duplicate rate is harmless?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a fashion retailer feeds every click into the system that recommends clothes. When the data team switched on a strict "process every click exactly once" mode, the pipeline handled half as many clicks and fell from two seconds behind to nine during sales. The team fears that without it, duplicate clicks would skew what shoppers are shown.

**The everyday analogy:** think of a wedding gift registry where every envelope must be countersigned by a supervisor before the next is opened. Nothing is ever logged twice, but the queue of guests stretches out of the hall. A better desk logs envelopes quickly and checks at the end that no envelope number appears twice. Where the analogy breaks: the guests' envelopes have numbers on them; clicks only have an ID if the app puts one there, so the cheap check depends on a unique event ID you may not have yet.

#### Architectural answer

**1. Root cause / core challenge**

Kafka transactions buy exactly-once **inside Kafka**: reading input, writing output topics and committing offsets atomically. They cost:

- A transaction start and commit per batch, with commit markers written to every partition touched.
- Consumers with `isolation.level=read_committed` can't read past the oldest open transaction, so end-to-end latency includes the whole transaction duration.
- To get throughput back, teams lengthen transactions, which raises latency. That is the 2 to 9 s jump.

The overlooked point: the sink is a **feature store**, not a Kafka topic. Kafka transactions don't cover writes to an external store. If the pipeline writes features and then commits, a crash between the two still replays and rewrites. So the team may be paying half its throughput for a guarantee that **stops one hop short** of the place duplicates would hurt.

The numbers on at-least-once: 300,000 events/s is about 26 billion a day. Duplicates arise only on failure or rebalance, roughly the events since the last commit. With a 5 s commit interval (illustrative), one crash replays about 1.5 million events, **about 0.006%** of a day. Ten incidents a day would still be well under 0.1%.

Also check the platform: on Event Hubs' Kafka endpoint, Learn lists Kafka transactions as **public preview** in Premium and Dedicated only.

**How to prove it:** count distinct event IDs against total events in the sink per hour, and correlate any surplus with consumer-group rebalances.

**2. Production architectural fix**

1. **Give every event a stable ID at source.** The app or edge collector stamps a unique ID once. Without it nothing downstream can deduplicate.
2. **Move idempotency into the sink.** Write features as upserts keyed by entity and feature (for example `user:123/viewed_last_hour`). For counts, use event-time windowed aggregates computed from deduplicated events, so a replay recomputes the same value instead of adding to it.
3. **Deduplicate cheaply in the stream.** Keep a set of event IDs seen within a bounded window (for example ten minutes, illustrative) in operator state, and drop repeats. Replays after a crash fall within that window.
4. **Turn transactions off on the hot path.** Use the idempotent producer (default on) and at-least-once commits. Throughput returns to about 600,000 events/s of capacity and latency to about 2 s.
5. **Keep exactly-once where money is.** If a branch of the same pipeline writes orders or credits to Kafka topics, transactions are worth it there.
6. **Prove the duplicate rate is harmless.**
   - Measure: the distinct-ID ratio, daily, per feature.
   - Stress-test: replay a day of clicks offline with duplicates injected at 10 times the measured rate, and compare offline ranking metrics (for example NDCG or predicted click-through) against the clean run.
   - Set a threshold with the data team, for example "no measurable change at 10 times the normal duplicate rate" (illustrative). If it holds, the argument is over.

**3. Key trade-offs**

| Approach | Throughput | Latency | Guarantee |
|---|---|---|---|
| Kafka transactions | About half | 9 s at peak | Exactly-once into Kafka topics only |
| Idempotent sink | Full | About 2 s | Effectively once, if IDs are stable |
| Plain at-least-once | Full | About 2 s | Small, measurable duplicates |

**Where this stops working:** if the feature store only supports blind increments, with no upsert or conditional write, replays add to counters and sink idempotency is impossible. Then you either keep transactions with a transactional outbox into Kafka or change the store.

**Edge cases and exceptions:**

- **Retries that change the ID.** If the mobile SDK generates a new ID on every resend, the dedupe set sees two different events. Generate the ID when the click happens, not when it is sent.
- **Dedupe state lost on redeploy.** A job restarted from scratch forgets the IDs it saw and lets replays through. Restore the dedupe state from a savepoint, or widen the replay window it covers.
- **Bots.** Duplicate-looking clicks may be real repeated clicks by a bot. Dedupe on ID, not on content, and filter bots separately.

#### Follow-up question and quick answer

> **Follow-up:** The data team says "even 0.01% duplicates is wrong data". How do you respond?
>
> **Quick answer:** Agree that it is wrong, then show it is smaller than the noise they already accept: bot traffic, ad blockers and dropped mobile events typically shift counts by far more. Put the measured duplicate rate on the same chart as those sources. Then fix it properly with IDs and upserts, which removes duplicates without the throughput tax.

> 🔗 **Go deeper:** [Transactions — exactly-once, but only inside Kafka](#messaging-kafka/h-transactions-exactly-once-but-only-inside-kafka) · [Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version)

### Q266. No freshness SLO across 140 streaming teams

> **Scenario.** A banking group's 140 teams share an Event Hubs estate for payments, fraud and customer notifications. Lag is measured differently by every team, in messages, offsets or nothing at all, and the last three stale-data incidents were reported by customers before any alert fired. The regulator now asks for evidence that fraud signals reach decisions within agreed times. Which freshness measure becomes the enterprise SLI, how do you instrument end-to-end event age, and who owns lag on a shared stream?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a banking group has 140 teams sharing one event-streaming platform for payments, fraud checks and customer messages. Every team measures "how far behind" differently, or not at all, so the last three times data went stale, customers noticed before any alarm did. The regulator now wants proof that fraud signals reach decisions within agreed times, and today nobody can produce it.

**The everyday analogy:** a railway station that reports "four trains waiting outside the platform" tells passengers almost nothing; four trains on a busy commuter line is two minutes, on a rural branch line it is two hours. Passengers care about minutes late, so punctuality is measured in minutes against the timetable. Where the analogy breaks: trains have a printed timetable, but events only have a "when it happened" time if the producer stamps one, so the first job is getting every producer to stamp it.

#### Architectural answer

**1. Root cause / core challenge**

Lag counted in messages or offsets is a **rate-dependent** number. 10,000 messages behind is half a second on a stream doing 20,000 events/s, and ten minutes on one doing 16/s. A single threshold can't be right for both, so teams either set none or set alerts that fire constantly and get muted. Worse, a consumer that has **stopped** on a quiet stream shows almost no lag at all, which is how customers beat the alerts.

The business promise is about **age**: how old is the event when a decision uses it? So the enterprise SLI is:

> Proportion of events whose age at the point of use, `decision time − event time`, is within the stream's agreed threshold.

For the fraud flow that might be "99.5% of authorisation events scored within 2 s of the card tap" (illustrative). Three supporting signals make it diagnosable:

- **Publish delay:** `EnqueuedTime − event time`, owned by the producer.
- **Backlog age:** the newest event enqueued on a partition against the one being processed, owned by the consumer.
- **Heartbeat age:** for quiet streams, the age of the newest synthetic heartbeat each consumer group has seen.

**How to prove the gap today:** replay the three incident timelines against these signals. If backlog age would have crossed threshold minutes before the first customer complaint, the SLI is the right one.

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

1. **Standardise the clock.** Every producer stamps an event time, using the CloudEvents `time` attribute as the header convention, plus trace context. The platform's producer library does this by default, so teams opt out only through an exception.
2. **Instrument in one library, not 140.** The consumer library records histograms (not per-event logs) of age at decision and backlog age per stream, consumer group and partition. In .NET, `EventProcessorClient` can track the last enqueued event's properties per partition, which gives backlog age without extra calls (shape only - check the current docs). At, say, 50,000 events/s, per-event logs would be over 4 billion rows a day; histograms are a few hundred time series.
3. **Publish heartbeats.** The platform writes a synthetic event to every partition every 10 s (illustrative). A stalled consumer of a quiet stream shows heartbeat age rising even with zero business traffic.
4. **Assign ownership on a shared stream:**
   - The **producer team** owns publish delay and the event contract.
   - The **platform team** owns namespace capacity (throughput or processing units, throttling) and the measurement library.
   - Each **consumer group belongs to one team**, and that team owns its backlog and age SLO. No consumer group is created without an owner tag and a declared threshold; the onboarding pipeline rejects it.
5. **Alert on burn rate,** not on single breaches: page when the fraud SLO's error budget burns fast over 5 minutes and 1 hour together.
6. **Give the regulator evidence.** A monthly report per regulated flow: SLI against threshold, every breach with its incident reference and duration, and the method statement. Retain the aggregated series for the period your record-keeping policy sets.

**The enterprise lever:**

- **Decision forum:** the operational resilience committee approves thresholds for regulated flows; the architecture board owns the standard; the platform team builds the paved road.
- **Rollout:** phase 1, fraud and payments (about 20 teams, one quarter); phase 2, customer notifications; phase 3, the rest. Teams that adopt the library get onboarding and alerting free; teams that don't must show equivalent evidence.
- **Success measures:** share of consumer groups with an SLI (target 100% of regulated flows in phase 1), share of stale-data incidents detected by alert before any customer report (target 90%, illustrative), and time to detect.
- **Cost:** the platform funds the library and dashboards; the telemetry cost is shown back per team as cost per monitored stream.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Age-based SLI | One meaning across all streams | Needs trustworthy producer clocks |
| Shared library | Same maths everywhere | Platform owns a critical dependency |
| Heartbeats | Catches silent stalls | Extra events; consumers must ignore them |
| Consumer-owned lag | Clear accountability | Producer-caused lag must be told apart |

**Where this stops working:** for events with no trustworthy origin time, such as files dropped by a legacy batch system or partner feeds, age can only start at enqueue. For those, the SLO must say "from receipt", and the regulator must be told which flows are measured that way.

**Edge cases and exceptions:**

- **Negative ages.** A producer with a fast clock makes events look younger than zero. Clamp at zero, count clamped events, and alert the producer team when the count rises.
- **Replays and backfills.** Reprocessing last week's data makes every event days old and burns the budget. Mark replayed events as backfill and exclude them from the valid-event count.
- **One consumer group, two purposes.** If a team uses one consumer group for both fraud scoring and reporting, its SLO is ambiguous. Split it into two consumer groups, within the tier's per-hub limit.

#### Follow-up question and quick answer

> **Follow-up:** Why not use the namespace metrics in Azure Monitor and save building a library?
>
> **Quick answer:** Namespace metrics describe the broker: incoming and outgoing messages, throttled requests, errors. They don't tell you how old an event is when a given team's decision uses it, which is what the regulator asks. Use them for the platform team's own SLO and the library for consumers.

> 🔗 **Go deeper:** [SLI design: good events over valid events](#sre-slos/h-sli-design-good-events-over-valid-events) · [Q67. Eleven minutes of consumer lag nobody pushed back on](#perf-m02/h-q67-eleven-minutes-of-consumer-lag-nobody-pushed-back-on) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

### Q267. Cross-cloud topic mirroring lags 40 seconds

> **Scenario.** After a merger, a social media group runs a 600-broker self-managed Kafka estate on another cloud and Event Hubs on Azure. Topics are mirrored both ways so that feed ranking on each side sees all engagement events, but mirroring adds 40 seconds of lag at peak and doubles inter-cloud egress. Ranking needs events within ten seconds. Do you consolidate onto one platform, mirror only the topics each side truly consumes, or move consumers to the data, and how do you build the business case?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** after two social media businesses merged, one runs a huge self-managed event platform on another cloud and the other runs Event Hubs on Azure. Every engagement event is copied both ways so both feed-ranking systems see everything, but the copy arrives 40 seconds late at peak and doubles the bill for data leaving each cloud. Ranking needs events within ten seconds, so feeds are ranked on stale signals.

**The everyday analogy:** two newspaper offices in different cities each fax every page they write to the other, all day, so both can write the front page. The fax line is jammed by sports results nobody in the other city reads, and the front-page story arrives late. Smarter offices send only the pages the other desk asked for, or send a one-page summary instead of the raw notes. Where the analogy breaks: fax lines cost the same both ways, but cloud egress is billed by the side the data leaves, so each direction has its own price and its own owner.

#### Architectural answer

**1. Root cause / core challenge**

Mirroring with MirrorMaker 2 (Learn documents MM2 between Kafka and Event Hubs, including both directions) is a consumer on one side and a producer on the other. Its lag is:

- **Volume:** every byte of every mirrored topic leaves one cloud, and mirroring both ways means each side's whole stream does. If engagement traffic is 2 GB/s per side (illustrative), that is about 170 TB a day in each direction.
- **Parallelism:** MM2 runs a fixed number of tasks. At peak, too few tasks over a link with tens of milliseconds of round trip can't keep up, so lag builds and drains after peak: the 40 s.
- **Compression lost:** Learn's Kafka notes for Event Hubs say compression is supported only in Premium and Dedicated, and only gzip, so records mirrored into a Standard namespace travel and land uncompressed (check the current docs).

The design question is not "how do we mirror faster" but **"which bytes does each side actually need?"**. Ranking on each side needs engagement **signals** per post and per user, not every raw event.

**How to prove it:** per-topic MM2 replication latency and bytes, joined to a consumer inventory: which consumer groups on the far side read each mirrored topic. Topics with no remote reader are pure cost.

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

1. **Mirror only what is consumed (weeks).** From the consumer inventory, mirror only topics with a reader on the far side. Typical estates find a large share have none; assume 30% are needed (illustrative), which cuts mirrored bytes by about 70%. Raise MM2 task count, enable producer compression where the target supports it, and run MM2 near the target cluster so the producer side, which is latency-sensitive, stays local.
2. **Move computation to the data (one quarter).** Run an engagement aggregator next to each source that turns raw likes, views and shares into per-post and per-user counters every second. Ship those features across, not raw events. If a post's 1,000 events a second become one feature update a second, bytes fall by orders of magnitude, and lag falls to the aggregation interval plus one link round trip: comfortably under ten seconds.
3. **Decide consolidation on its own business case (a year or more).** Consolidating 600 brokers is a migration programme with its own risk. If the target is Event Hubs, check fit first: Dedicated allows 1,024 partitions per event hub and 2,000 per capacity unit, Kafka transactions there are preview, and compression is gzip-only. Don't let a 10 s ranking requirement force a multi-year move that steps 1 and 2 already meet.

**Building the business case** (for the CFO and the group architecture board):

| Line | Today | Filtered mirror | Features, not events | Consolidate |
|---|---|---|---|---|
| Inter-cloud egress | 2× baseline | About 0.6× | Small | Near zero |
| Freshness | 40 s | Under 10 s, if tuned | Seconds | Seconds |
| One-off cost | None | Low | Medium | High |
| Risk | Status quo | Low | Medium | High |

Express it as **cost per million engagement events delivered to ranking**, and value freshness with an A/B test: rank one cohort on 40 s signals and another on 5 s, and measure engagement. That number turns "faster is nicer" into a revenue line.

**3. Key trade-offs**

- **Filtering:** cheap and quick, but every new cross-side consumer needs a request to add a topic, or it silently gets nothing.
- **Features, not events:** the biggest saving, but the far side loses raw events for ad-hoc analysis; ship raw data in hourly compressed files for that.
- **Consolidation:** ends the problem, but freezes feature work for the migration and concentrates risk on one platform.

**Where this stops working:** if ranking models on each side need per-event sequences, such as the exact order of a user's last 50 interactions, aggregated features lose information. Then you mirror per-user event streams for active users only, or move ranking for those users to the side where their events land.

**Edge cases and exceptions:**

- **Topic loops.** Two-way mirroring can copy a mirrored topic back again. MM2 prefixes remote topics with the source alias by default; never configure "mirror everything" with renaming switched off.
- **Consumer offsets after failover.** Offsets differ between clusters. MM2's checkpoint connector translates consumer group offsets, but test a failover drill before relying on it for anything but ranking.
- **Viral peaks on one side.** A celebrity post can make one side's feature stream spike. Cap feature updates per post per second, since the far side only needs the latest count.

#### Follow-up question and quick answer

> **Follow-up:** Who pays for the egress, and how do you stop each side optimising only its own bill?
>
> **Quick answer:** Charge egress to the consuming domain, not the cloud it leaves, through the FinOps showback. Then the team that asks for a mirrored topic sees its cost per month and has a reason to ask for features instead. Review the mirrored-topic list quarterly in the architecture forum.

> 🔗 **Go deeper:** [Q8. Shard directory bottleneck after a cross-cloud merger](#perf-m01/h-q8-shard-directory-bottleneck-after-a-cross-cloud-merger) · [Q294. Event Hubs, Confluent Cloud or AKS for 400 MB/s](#sa-m06/h-q294-event-hubs-confluent-cloud-or-aks-for-400-mb-s) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q268. Four stream engines with ninefold cost spread

> **Scenario.** A retail group's 30 brands process order, stock and clickstream events on four different engines: Stream Analytics, Flink on AKS, Spark Structured Streaming and Functions triggered by Event Hubs. Cost per million events varies ninefold between brands, and two brands missed real-time stock updates last Black Friday. The platform team wants one standard engine. How do you compare the engines fairly on throughput, latency and cost at peak, and how do you migrate without risking the next peak?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** a retail group's 30 brands each picked their own tool for processing live orders, stock and clicks, and they ended up with four different ones. Some brands pay nine times more per million events than others, and two of them failed to update stock in real time on Black Friday, so shoppers saw items that had sold out. The platform team wants one standard tool, without breaking the next peak.

**The everyday analogy:** a hotel chain whose 30 hotels run four different laundry systems: some send everything out, some own industrial machines that sit idle most of the week, and two ran out of clean towels on the busiest weekend. Comparing them by monthly bill alone is unfair; the fair test is cost per clean towel on the busiest weekend, with the same towels. Where the analogy breaks: laundry machines don't care what's in the load, but stream engines behave very differently on stateless filtering versus windowed joins, so you test each kind of load separately.

#### Architectural answer

**1. Root cause / core challenge**

A ninefold cost spread is rarely the engine. The usual causes are:

- **Utilisation:** a brand sized for Black Friday and left running all year at 5% average pays for peak every hour.
- **Per-event pricing at high volume:** a Functions app triggered per small batch pays an execution cost per invocation that a long-running engine doesn't.
- **Over-provisioned self-managed clusters:** Flink on AKS with node pools nobody scales down. Note that Flink on HDInsight on AKS retired on 31 January 2025, so Flink on AKS today means operating it yourself with an operator.

The two missed stock updates are also probably not the engine: check partition count against consumers, sink throttling and per-key hot spots first.

So a fair comparison holds **workload, data and sink constant** and measures at **peak**, not on a quiet Tuesday.

**How to prove it:** for each brand, cost per million events split into compute at peak, compute off-peak, and operations hours. The spread usually collapses once off-peak idle is separated out.

**2. Production architectural fix**

1. **Define three reference workloads** that cover the estate: (a) stateless enrich-and-route (clickstream), (b) keyed windowed aggregation (stock levels per SKU per store), (c) stream-to-table join with late data (orders against reservations).
2. **Benchmark each engine on each workload** with the same Event Hubs input, partition count, payload and sink, at last Black Friday's peak times 1.5 (illustrative), for two hours. Record:
   - maximum sustained events/s with p99 end-to-end latency under target (for example 5 s for stock, illustrative);
   - **catch-up rate** after a 10-minute backlog, which decides whether a hiccup becomes a missed update;
   - recovery time after losing a node;
   - cost per million events at peak and amortised over a month, including idle and operations time.
3. **Standardise on a small menu, not one engine.** A typical outcome:
   - one **default** for stateful pipelines (whichever wins workloads b and c at your scale);
   - **Stream Analytics** allowed for simple SQL alerting, where it is cheap to run and needs no cluster (Learn suggests about 7 MB/s of input per streaming unit as a sizing start);
   - **Functions** allowed only for stateless per-event actions at modest rates.
4. **Fix utilisation at the same time:** autoscale or schedule capacity down off-peak, and pre-scale before known peaks. Much of the ninefold gap closes here, whatever the engine.
5. **Migrate without risking the peak:**
   - Change freeze for streaming from about six weeks before Black Friday (illustrative).
   - Migrate brand by brand between January and August. The new pipeline reads from its **own consumer group** on the same hub (mind the tier's per-hub consumer-group limit) and writes to a shadow sink.
   - Compare outputs for two weeks: per-SKU stock counts per minute must match within an agreed tolerance.
   - Cut over, keep the old job stopped but deployable until after the peak.
   - Rehearse the peak on the new engine with synthetic load before the freeze.

**The enterprise lever:** the platform engineering board owns the menu; FinOps publishes cost per million events per brand monthly. Success means the cost spread under 2× (illustrative), zero missed real-time stock updates at peak, and fewer engines to staff on-call.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One engine | Single skill set, single on-call | Wrong fit for some workloads; one engine's outage hits all brands |
| Small menu | Fit per workload | Two or three skill sets to maintain |
| Managed (Stream Analytics) | No cluster to run | Less control over state and lateness |
| Self-managed Flink | Most control, lowest latency | You own upgrades, checkpoints and the operator |

**Where this stops working:** if brands share almost nothing (different event schemas, different latency needs, separate P&Ls), a central standard costs more in migration than it saves. Then standardise the **contracts** (event format, freshness SLI, cost reporting) and let brands choose within them.

**Edge cases and exceptions:**

- **Benchmark on warm state.** A windowed job's first hour has empty state and looks fast. Run long enough for state to reach steady size before measuring.
- **Shadow consumers double read egress.** A second consumer group reads every event again, which on Standard counts against egress throughput units. Size capacity for the dual-run period.
- **Different semantics, same numbers.** Engines differ in late-event handling, so a "mismatch" may be the old engine's error. Agree the reference answer from a batch recount before blaming the new engine.

#### Follow-up question and quick answer

> **Follow-up:** A brand on Functions says its cost is lowest, so why move it?
>
> **Quick answer:** Don't, if its workload is stateless and its peak latency met target. The menu allows Functions for exactly that. Move it only if it does windowed state by hand in a database, which usually shows up as the sink being the hot spot at peak.

> 🔗 **Go deeper:** [Q17. Event Hubs lag with a flat instance count](#sa-m01/h-q17-event-hubs-lag-with-a-flat-instance-count) · [How the bake-off was run](#de-warehouse-showdown/h-how-the-bake-off-was-run)

### Q269. Auto-inflate ceiling throttles viral event ingress

> **Scenario.** A social app sends likes, views and shares to a Standard-tier Event Hubs namespace with auto-inflate capped at 20 throughput units. During a viral live event, ingress reaches the ceiling, producers receive server-busy errors and their retries add another 30% of traffic, so engagement counters fall 12 minutes behind. Auto-inflate also never scaled back down after last month's spike. How do you plan ingress capacity, choose between raising the ceiling, moving tier or sampling at the edge, and stop retries amplifying the overload?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a social app sends every like, view and share to a streaming service that has a capacity cap. During a viral live event the traffic hit the cap, the service started refusing events, and the apps retried, adding even more traffic, so like counts fell 12 minutes behind. The capacity also stayed at its peak size for a month afterwards, which the bank account noticed.

**The everyday analogy:** a concert venue has 20 turnstiles. When the crowd exceeds what they can pass, fans who are turned away rejoin the back of the queue immediately, so the queue grows faster than the crowd. The venue could open more gates, let in groups on one ticket, or turn away people without tickets. Where the analogy breaks: turned-away fans eventually go home, but retrying apps never get tired unless you tell them to stop, so you must design the giving up.

#### Architectural answer

**1. Root cause / core challenge**

On the Standard tier, one throughput unit allows ingress of **1 MB/s or 1,000 events/s, whichever comes first**. Twenty TUs give 20 MB/s or **20,000 events/s**. Likes and views are tiny, so the **event count** cap binds long before bytes do. Beyond it, Learn says ingress is throttled with a `ServiceBusy` failure.

Three things then made it worse:

- **Retries amplify.** Throttled requests are retried by the SDK's retry policy; if the app also retries, the two multiply. With 30% extra traffic, the offered load is 1.3 times demand, all of it fighting for the same 20,000 events/s.
- **The backlog maths.** If demand ran at 24,000 events/s for 40 minutes (illustrative), the deficit is 4,000 × 2,400 = 9.6 million events waiting in app buffers. When demand falls to 12,000/s, the spare 8,000/s drains that in 20 minutes. Counters stay behind long after the peak.
- **No scale-down.** Learn states auto-inflate **doesn't automatically scale down**. You have paid for 20 TUs every hour since last month's spike.

**How to prove it:** the namespace's `ThrottledRequests`, `IncomingMessages` and `IncomingBytes` per minute, plus client-side retry counts. Messages per second flat at about 20,000 with throttles climbing is the ceiling; retries rising faster than users is the amplification.

**2. Production architectural fix**

1. **Today:** raise the auto-inflate ceiling to **40 TUs**, the Standard maximum, giving 40,000 events/s. That is the last easy step on this tier.
2. **Aggregate at the edge, don't sample likes.** Views and likes are counters. The collector API buffers for one second and sends "post 123: +412 views, +37 likes" instead of 449 events. For a viral post, that is several hundred times fewer events, and nothing is lost. Sample only analytics-grade signals (for example view-duration pings), never actions a user expects to see counted.
3. **Fix retries:**
   - One retry layer: the SDK's, with exponential backoff and jitter; remove app-level loops.
   - A **retry budget**: retries capped at, say, 10% of requests per client (illustrative); beyond that, drop or park.
   - **Priority shedding** in the producer's bounded buffer: shares, then likes, kept; view pings shed first.
4. **Plan ingress capacity:** baseline events/s after edge aggregation, times the largest observed viral peak factor, times 1.5 headroom (illustrative). If that exceeds 40,000 events/s, Standard can't hold it.
5. **Then move tier, if needed.** Premium is sized in processing units (1 to 16), with no per-unit event-rate cap; Learn's rough guide is about 5-10 MB/s ingress per PU. Auto-inflate is Standard-only, so on Premium you set PUs yourself or script the change.
6. **Scale down on purpose.** A scheduled job (Azure Automation or a pipeline) resets TUs to baseline overnight when ingress has been low for some hours, and pre-scales before **known** live events.
7. **Don't key views by post ID.** A viral post on one partition caps at about 1 MB/s; spread raw events and aggregate downstream.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Ceiling to 40 TUs | Twice the headroom, today | Pay for what you use; hard stop at 40 |
| Edge aggregation | Hundreds of times fewer events | Collector state; up to 1 s more latency |
| Sampling | Cuts volume | Wrong numbers for users; analytics only |
| Premium | Higher ceiling, isolation | No auto-inflate; higher base cost |

**Where this stops working:** if the product needs every individual engagement event downstream, for example per-view fraud detection on ad impressions, aggregation at the edge removes what fraud needs. Then the raw stream must be provisioned for peak on Premium or Dedicated, and aggregation happens after the hub.

**Edge cases and exceptions:**

- **Scale-down during a surprise peak.** A nightly scale-down script can fire just as a new viral event starts. Make it check the last 15 minutes of ingress before reducing.
- **Edge collector restarts.** One second of buffered counts is lost on a crash. That is acceptable for views; for likes, write the user's action to the database first and count from there.
- **Clients that ignore backoff.** Old app versions with aggressive retries keep hammering. Return a hint from the collector to slow down, and deprecate versions that ignore it.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set auto-inflate to 40 and leave it?
>
> **Quick answer:** It buys one doubling, which one more viral event will use up, and it never scales back down, so the bill ratchets. Edge aggregation removes most of the events for good, and the retry budget stops overload multiplying. Then 40 TUs becomes headroom instead of the plan.

> 🔗 **Go deeper:** [Q76. Hidden SDK retries turn throttling into 28-second checkouts](#perf-m02/h-q76-hidden-sdk-retries-turn-throttling-into-28-second-checkouts) · [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions)

> **Mini-challenge:** A social app sends "view" events of about 150 bytes each to a Standard-tier event hub with 32 partitions, with auto-inflate capped at 12 throughput units (TUs). During a live final, views reach 16,000 a second for 30 minutes, counts fall behind and producers log `ServiceBusy` errors. The on-call engineer proposes doubling the consumers from 32 instances to 64. Predict what that changes, how long the counts stay behind once views drop to 8,000 a second, and what you'd do instead.

<details><summary>Answer</summary>

Almost nothing changes. Check both TU limits: 16,000 × 150 bytes is 2.4 MB/s, far below the 12 MB/s ceiling, but 12 TUs admit only 12,000 events a second. The **event count** binds, so 4,000 events a second are throttled ([Q269](#perf-m06/h-q269-auto-inflate-ceiling-throttles-viral-event-ingress)). The bottleneck is ingress, not consumers, and in any case a consumer group can't use more instances than partitions, so the extra 32 sit idle ([Q261](#perf-m06/h-q261-per-card-ordering-caps-fraud-stream-parallelism)).

The backlog: 4,000 × 1,800 s = 7.2 million events waiting in producers' buffers and retries. When views fall to 8,000 a second, the spare 4,000 a second drains them in 7.2 million ÷ 4,000 = 1,800 s: **another 30 minutes**, longer if app-level retries pile on.

The fix: raise the ceiling before known events (Standard tops out at 40 TUs, and auto-inflate never scales down by itself), aggregate views at the edge into per-post counts each second, and keep one retry layer with backoff.

</details>

## Batch, analytics and warehouse performance (Q270–Q278)

### Q270. Month-end accrual breaks a 3.5-hour window

> **Scenario.** A retail bank's end-of-day run posts interest accrual and general-ledger entries for 40 million accounts on Azure Databricks inside a 3.5-hour window. Normal days take three hours, but month-end volumes are three times higher and the run took five hours, delaying statements. The run is a chain of 14 sequential steps, four of which share no inputs, and one reconciliation step rereads the full ledger history every night. Where is the critical path, and what do you change so that the year-end run fits?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every night a bank works out the interest on 40 million accounts and posts it to its books, and the job must finish in three and a half hours so statements go out on time. Normal nights take three hours, but at month-end, when three times as much happens, it took five, and statements were late. Year-end will be heavier still.

**The everyday analogy:** a wedding caterer's kitchen runs 14 jobs strictly one after another: chop, then marinate, then fry the starters, then bake the bread, then plate. Four of those jobs don't need each other at all, yet the bread waits for the starters. And every night one cook re-counts every plate the business has ever served before signing off. Where the analogy breaks: a kitchen can hire more cooks for the big night, but some bank steps can't be split because each account's balance depends on the step before, so extra hands only help the steps that are truly independent.

#### Architectural answer

**1. Root cause / core challenge**

Fit a simple model to the two runs: run time = fixed part F + volume part V × load.

- Normal night: F + V = 3 h. Month-end: F + 3V = 5 h.
- So V = **1 h** and F = **2 h**. Only a third of a normal night scales with volume; two hours are fixed.

That fixed part is the real story. It comes from three places:

- **Serial chaining.** Fourteen steps run one after another, so the run time is their sum. Four steps share no inputs, so they are off the critical path in principle but on it in practice.
- **The reconciliation reread.** Rereading the full ledger history grows every night with **history**, not with the day's volume. It is a slow-growing fixed cost that will keep eating the window even on quiet days.
- **Per-step overhead:** cluster start-up, writing intermediate tables, small files.

Year-end, with, say, four times normal volume plus annual capitalisation (illustrative): 2 + 4 × 1 = **6 h**, 2.5 h over. Adding nodes shrinks only V; it barely touches F.

**How to prove it:** draw the last month-end run as a Gantt chart from the job's run history, with start, end and rows processed per step. Mark which steps scaled by about 3× and which didn't. The steps that didn't scale, and the gaps between steps, are F.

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

1. **Turn the chain into a DAG.** In Lakeflow Jobs (Databricks Jobs), declare real dependencies so the four independent steps run in parallel. If they took 15, 10, 8 and 7 minutes in series (illustrative), they now take 15. Give each task its own job cluster sized for its month-end volume.
2. **Make reconciliation incremental.** Reconcile tonight's postings plus carried-forward control totals (count and sum per account range) instead of rereading history. Read only changed rows with the Delta **change data feed** on the ledger table. Run the full historical reconciliation weekly, outside the window and after statements, as a detective control.
3. **Shorten the volume part.** Cluster the account and ledger tables on account ID (liquid clustering) so each step reads only what it needs; enable Photon for the SQL-heavy steps; check for skew on large corporate accounts with the Spark UI.
4. **Move work out of the night.** Accrue interest daily as part of the day's posting stream, so month-end only capitalises; precompute month-end staging during the day before.
5. **Start earlier where inputs allow.** If upstream files land in stages, start the steps that depend only on early files.
6. **Guardrail.** Each night, compute the critical-path length and the projected year-end time from the F and V fit. Alert when projected year-end exceeds 80% of the window (illustrative), months before it breaks.

**3. Key trade-offs**

| Change | Saves | Costs |
|---|---|---|
| Parallel DAG | Sum of the shorter independent steps | More concurrent clusters at peak |
| Incremental reconciliation | Most of the growing fixed cost | Control-owner sign-off; a weekly full run |
| Daily accrual | Moves month-end work into the day | Change to posting logic; more testing |
| More nodes | Only the volume part | Money, with diminishing returns |

**Where this stops working:** once the remaining critical path is steps that depend on each other account by account (accrual, then posting, then reconciliation), parallelism is exhausted. Then the levers are a faster engine per step, fewer rows per step (daily accrual), or a later deadline negotiated with the statements team.

**Edge cases and exceptions:**

- **Backdated corrections.** A correction to last quarter changes old rows. The change data feed captures them, so incremental reconciliation must include changed historical partitions, not just today's.
- **A failed task mid-DAG.** Rerunning the whole job wastes the window. Make each task idempotent (overwrite its own output partition) and use the job's repair-and-rerun to restart only failed tasks.
- **Year-end day counts.** Leap years and day-count conventions change accrual for one night. Run the year-end calculation on a copy a week early to catch both time and correctness.

#### Follow-up question and quick answer

> **Follow-up:** The control owner says the full reconciliation is a key control and must run every night. What now?
>
> **Quick answer:** Keep it every night, but take it off the critical path: statements go out after the incremental reconciliation passes, and the full run finishes later, triggering the exceptions process if it finds anything. The control objective, completeness, is still evidenced nightly. Get that change approved in writing by the control owner.

> 🔗 **Go deeper:** [Q61. Overnight post-trade batch meets a T+1 cutoff](#perf-m02/h-q61-overnight-post-trade-batch-meets-a-t-1-cutoff) · [Q275. Six hundred jobs and a vanishing batch window](#perf-m06/h-q275-six-hundred-jobs-and-a-vanishing-batch-window) · [Jobs, stages and tasks](#de-spark-internals/h-jobs-stages-and-tasks)

### Q271. Shuffling 9 TB to join a 1.8 GB catalogue

> **Scenario.** A marketplace joins 12 TB of daily clickstream to a 1.8 GB product catalogue in Spark to build conversion reports. The catalogue is above the broadcast threshold, so both sides are shuffled: 9 TB of shuffle, a 2.5-hour run and the largest line on the data platform bill. A colleague wants to raise the broadcast threshold to 2 GB. What happens to executor and driver memory if you do, and how do you compare that with pre-bucketing, pruning the catalogue or a different join strategy?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a marketplace joins a day's worth of shopper clicks, 12 TB, to its product list to see which products convert. Because the product list is a bit too big to copy everywhere, Spark reshuffles both sides across the network: 9 TB moved, two and a half hours, and the biggest line on the data bill. A colleague wants to just raise the size limit so the product list gets copied to every machine instead.

**The everyday analogy:** an exam board has 1,800 invigilators and a thick register of candidates. Option one: re-sort every answer sheet by candidate number and courier each pile to the right desk. Option two: photocopy the whole register for every invigilator. Copying is quick if the register is thin; at 1,800 pages per copy the photocopier and the invigilators' desks overflow. The smart move is to copy only the three columns anyone needs. Where the analogy breaks: paper doesn't grow when you pick it up, but a table read into memory takes up several times its compressed size on disk.

#### Architectural answer

**1. Root cause / core challenge**

Spark's `spark.sql.autoBroadcastJoinThreshold` defaults to **10 MB** (Azure Databricks' AQE switches to broadcast at runtime below **30 MB**). At 1.8 GB the catalogue is far above both, so Spark uses a sort-merge join and shuffles both sides.

What raising the threshold to 2 GB actually does:

- **Size estimates are on-disk sizes.** The 1.8 GB is compressed columnar files. Built into an in-memory hash relation it can be several times larger; at 3-5× (illustrative) that is **5-9 GB**.
- **Spark has a hard 8 GB broadcast limit.** Above it, the query fails with "Cannot broadcast the table that is larger than 8GB". You could be on the edge of failure on a busy day.
- **The driver builds it.** The broadcast exchange collects the build side to the driver, builds the relation, then ships it. The driver needs memory for both the collected rows and the built relation, so a driver sized for planning will run out of memory or spend minutes in garbage collection. The default `spark.sql.broadcastTimeout` is 300 s.
- **Every executor holds a full copy.** With 200 executors (illustrative), that is 200 copies of 5-9 GB, taken from memory that other stages need, so they spill.

The shuffle cost itself: 9 TB written to local disk and read back across the network is most of the 2.5 hours.

**How to prove it:** in the Spark UI, the join stage's shuffle write and read, and spill; then check the catalogue's columns actually used by the report and the number of products that appear in a day's clicks.

**2. Production architectural fix**

1. **Prune the catalogue first.** The report needs perhaps product ID, category, brand and a price band. Selecting four columns from a wide catalogue, and only products that are live or appear in today's clicks, can take 1.8 GB to tens of MB (illustrative). Now a `BROADCAST` hint is safe; Spark's docs say the hint overrides the threshold.
2. **Aggregate clicks before the join.** A conversion report needs counts per product per day per funnel stage, not 12 TB of raw rows. Group the clickstream by product ID and stage first. Spark computes partial aggregates on each executor before its shuffle, so what moves is one row per product per executor, not every click.
3. **Then join the small aggregate to the pruned catalogue,** broadcast or even a plain shuffle: both sides are now small.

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

4. **Pre-bucketing, only if the join must be on raw rows.** Bucketing both sides by product ID into the same bucket count lets Spark join without a shuffle, but you pay to write 12 TB bucketed every day, and Delta tables reject Hive-style bucketing (check the current docs). Liquid clustering on product ID helps file skipping, not shuffle avoidance.
5. **Guardrail.** Alert when any job's shuffle bytes exceed, say, half its input bytes (illustrative), and review its plan.

**3. Key trade-offs**

| Option | Shuffle | Memory risk | Cost |
|---|---|---|---|
| Threshold to 2 GB | Clickstream side none | High: driver, executors, 8 GB cap | Fragile; fails as the catalogue grows |
| Prune plus hint | None on clicks | Low | A slim catalogue view to maintain |
| Aggregate first | Tiny | Low | Report must work from aggregates |
| Bucketing | None at join | Low | Daily write cost; not on Delta |

**Where this stops working:** if the report needs row-level detail, for example per-session paths joined to product attributes, you can't aggregate first. Then pruning plus broadcast still works while the slim catalogue stays small; if it grows past a few hundred MB, a one-off bucketed or co-partitioned layout pays back.

**Edge cases and exceptions:**

- **Stale statistics.** If the optimiser thinks a table is tiny when it isn't, it broadcasts by accident and the driver fails. Collect statistics after big loads, and never set the threshold so high that a wrong estimate is dangerous.
- **Left outer joins.** Databricks' AQE can't broadcast the left side of a left outer join. Put the catalogue on the right, or rewrite.
- **Skewed best-sellers.** AQE splits skewed partitions in sort-merge and shuffle hash joins but never in broadcast joins; after aggregation this skew mostly disappears anyway.

#### Follow-up question and quick answer

> **Follow-up:** Why not just cache the catalogue on every executor once a day?
>
> **Quick answer:** That is a broadcast by another name: every executor still holds the full in-memory copy, with the same memory pressure. Pruning makes the copy small enough not to matter, which is the real fix.

> 🔗 **Go deeper:** [Join strategies and broadcast thresholds](#de-spark-internals/h-join-strategies-and-broadcast-thresholds) · [Executor memory: why tasks spill](#de-spark-internals/h-executor-memory-why-tasks-spill)

### Q272. Creator dashboards scan raw events at 9 am

> **Scenario.** A video platform's creator analytics dashboard queries raw engagement events in its lakehouse SQL endpoint. At 9 am, 3,000 creators open it at once, each query scans 40 to 200 GB, p95 load time is 48 seconds and the capacity throttles other workloads. What do you pre-aggregate, at which grain and how often, how do you fold in late-arriving events, and which questions should still go to raw data?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a video platform's creators open their analytics dashboard each morning, and at 9 am 3,000 of them do it at once. Each dashboard recounts raw viewing events from scratch, so pages take nearly a minute to load and the shared analytics capacity gets throttled for everyone else. Creators wait; other teams' reports fail.

**The everyday analogy:** a shop owner who, every morning, tips every till receipt since the shop opened onto the counter and adds them up, instead of reading yesterday's line in the daily ledger. When 3,000 shop owners do it in the same back office at 9 am, nobody gets a seat. Where the analogy breaks: a shop's receipts don't arrive late, but viewing events do, so the ledger must allow for yesterday's line being corrected this morning.

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic: 3,000 dashboards × 40-200 GB = **120-600 TB scanned** within the 9 am hour, to produce charts that need a few thousand rows each. Almost all of that work repeats yesterday's work.

On Microsoft Fabric, the lakehouse SQL analytics endpoint bills that work to a capacity. Learn says most Warehouse and SQL analytics endpoint operations are classed as background and smoothed over 24 hours. Smoothing spreads the bill, not the scan: the burst still burns future capacity, and once the capacity has used its next 10 minutes, interactive work across the capacity (reports, notebooks) is delayed, and after an hour rejected. That is the "throttles other workloads".

The design error is serving a **read-heavy, predictable** workload from raw events. Creator dashboards ask the same questions daily: views, watch time, likes and subscribers per video over time, split by a few dimensions.

**How to prove it:** the Fabric Capacity Metrics app for CU by operation at 9 am, and query history grouped by query shape. Typically a handful of query shapes account for nearly all scans.

**2. Production architectural fix**

1. **Pre-aggregate at the grain the dashboard shows:**
   - `video_hourly`: creator, video, hour, country (top 20 plus "other"), device class: views, watch seconds, likes, shares, new subscribers. Kept for 14 days.
   - `video_daily`: the same at day grain, kept for the life of the video.
   - `creator_daily_summary`: one row per creator per day for the landing page.
   A creator with 500 videos (illustrative) produces about 500 × 24 × 30 = 360,000 hourly rows a day, megabytes, not gigabytes.
2. **Refresh incrementally every 15 minutes.** Fabric's materialized lake views can refresh incrementally when the change data feed is enabled on sources; Learn says `SUM`, `COUNT`, `MIN` and `MAX` refresh incrementally without a partitioning requirement, while other aggregates need partitioned sources. Or use a scheduled Spark job with `MERGE`. Check the current feature status for your tenant.
3. **Fold in late events by event time.** Aggregate on when the view happened, not when it arrived. Each refresh recomputes every hour touched by new events within a restatement window of, say, 72 hours (illustrative), and merges by video and hour. Show the last two hours as "provisional" in the UI. Events later than 72 hours go to a nightly correction of the daily table.
4. **Handle unique viewers properly.** Distinct counts don't add across hours. Store a mergeable sketch per row (Spark's `hll_sketch_agg` family, from Spark 3.5; check your runtime) and merge sketches for any range.
5. **Point the dashboard at the aggregates** through a semantic model or an API backed by them, and pre-warm the landing page at 08:45.
6. **Keep raw for the right questions:** viewer-level investigations (fraudulent views), brand-new metrics not yet modelled, arbitrary filters on rare dimensions, and audits. Route them through a separate workspace on its own capacity, with query timeouts.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hourly plus daily tables | Scans fall by orders of magnitude | Pipelines to run and test |
| 15-minute refresh | Near-live numbers | Refresh compute every 15 minutes |
| 72 h restatement | Late events counted | Numbers change after first view |
| Sketches for uniques | Correct ranges | About 2% error, illustrative |

**Where this stops working:** if creators get free-form exploration (any filter, any dimension, any range), pre-aggregation can't anticipate every query. Then you need an engine built for interactive slicing over large data, such as Real-Time Intelligence's Eventhouse, sized as a separate product.

**Edge cases and exceptions:**

- **Time zones.** "Yesterday" for a creator in Sydney isn't UTC yesterday. Store hourly in UTC and roll up to days in the creator's zone at query time; a precomputed UTC daily table will be wrong for half the world.
- **Viral videos.** One video with 50 million views an hour skews a partition of the refresh. Partition the refresh by creator bucket, not by video, so one hit doesn't stall the rest.
- **Deleted or private videos.** Aggregates still show them. Filter on current video status at query time, or creators will see numbers for videos they removed.

#### Follow-up question and quick answer

> **Follow-up:** Why not just buy a bigger capacity for the 9 am hour?
>
> **Quick answer:** You'd pay to scan the same 120-600 TB every morning, and the scan grows with history, so the bigger capacity is outgrown too. Pre-aggregation removes the repeated work for good. Keep scaling as a stopgap for a launch week, not as the design.

> 🔗 **Go deeper:** [Fabric capacity: F SKUs, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [Q816. Spark bursts throttling a shared F128](#sa-m17/h-q816-spark-bursts-throttling-a-shared-f128) · [Q276. Unopened dashboards burn 70 percent of warehouse compute](#perf-m06/h-q276-unopened-dashboards-burn-70-percent-of-warehouse-compute)

### Q273. Late loads collide with morning merchandising reports

> **Scenario.** A grocery retailer's nightly loads into its Synapse dedicated SQL pool used to finish by 05:00. Volumes have grown, the loads now run to 08:30, and from 08:00 the 400 merchandisers' reports queue for up to six minutes behind them. Finance has rejected scaling the pool to three times its size. How do you use workload isolation, importance and scheduling, result-set caching or materialised views to protect morning reports, and what would make you move the loads to separate compute?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a grocery retailer loads yesterday's sales into its data warehouse every night. The loads used to finish by 5 am, but now run until 8:30, and from 8 am the 400 buyers who plan the shelves wait up to six minutes for each report. Finance has refused to triple the warehouse size, so the answer has to come from sharing it better.

**The everyday analogy:** a hospital has one goods lift. At night the laundry trolleys use it, and that's fine. But the laundry has grown, and now trolleys are still riding at 8 am when outpatients arrive, so patients queue at the lift doors. You can reserve the lift for patients after 8, send the urgent laundry first so it finishes earlier, or build a separate service lift. Where the analogy breaks: a lift serves one load at a time, but a warehouse shares memory and CPU among many queries, so you can carve it into reserved slices rather than taking turns.

#### Architectural answer

**1. Root cause / core challenge**

In a Synapse dedicated SQL pool, every query needs a **memory grant** before it starts. Loads usually run with big grants, so when they overlap the morning, reports wait in the queue. With equal importance the pool schedules **first in, first out**, and optimises for throughput: Learn's example shows a small query can jump ahead of a larger one that doesn't fit, but nothing jumps ahead of what is already running. Load steps such as partition switches also need exclusive locks on the tables reports read.

Little's law makes the queue concrete. If 400 merchandisers open a dashboard at about 08:00 and each fires a few queries, the arrival rate might be about 1 query/s (illustrative). A 6-minute wait means about 1 × 360 = **360 queries queued**. If reports were guaranteed, say, 20 concurrent slots and take about 10 s each, capacity would be 2 queries/s, double the demand, and the queue would vanish.

Then the load side: loads overran because volumes grew, and nothing orders them by who needs the data first.

**How to prove it:** `sys.dm_pdw_exec_requests` for status `Suspended` and wait times by label, and `sys.dm_pdw_resource_waits` for which requests hold the resources reports wait on, from 07:30 to 09:00.

**2. Production architectural fix**

1. **Isolate reports with workload groups.** Reserve resources for a reports group; guaranteed concurrency is `MIN_PERCENTAGE_RESOURCE` divided by `REQUEST_MIN_RESOURCE_GRANT_PERCENT`. The minimum grant depends on service level (for example 1.5% at DW3000c), so 30% / 1.5% gives **20 guaranteed** report queries (illustrative values).
2. **Contain loads during business hours.** Cap the loads group with `CAP_PERCENTAGE_RESOURCE`, and use a classifier with `START_TIME` and `END_TIME` to give loads `BELOW_NORMAL` importance after 07:30. Reports run at `HIGH`, so queued reports go first when resources free up, and take locks ahead of lower-importance loads.

```sql
-- shape only - check the current docs; times are UTC
CREATE WORKLOAD GROUP wgReports WITH (
  MIN_PERCENTAGE_RESOURCE = 30, CAP_PERCENTAGE_RESOURCE = 60,
  REQUEST_MIN_RESOURCE_GRANT_PERCENT = 1.5);
CREATE WORKLOAD CLASSIFIER wcLoadsDaytime WITH (
  WORKLOAD_GROUP = 'wgLoads', MEMBERNAME = 'etl_role',
  START_TIME = '07:30', END_TIME = '10:00', IMPORTANCE = BELOW_NORMAL);
```

3. **Schedule loads by who reads them.** Load the merchandising mart tables first, so they finish by 06:00, and the large history or finance tables last. The reports' critical path no longer waits for data they never read.
4. **Turn on result-set caching.** Identical dashboard queries return from cache and, per Learn, use no concurrency slots. But cached results are invalidated when underlying data changes, so caching only works once the mart has stopped loading: another reason to load it first.
5. **Use materialized views carefully.** They are maintained synchronously in the same transaction as base-table loads, so each one slows loading. Add them only on tables loaded early, and watch the overhead ratio with `DBCC PDW_SHOWMATERIALIZEDVIEWOVERHEAD`.
6. **Make loads cheaper:** `COPY INTO` staging tables, CTAS and partition switching, and statistics updated only on changed partitions.

**When to move loads to separate compute:** when, after all this, loads still overrun past 07:30 on normal days, when the reservation for reports leaves loads starved overnight, or when the growth trend closes the window within two quarters. Then transform in Spark on its own compute and land only finished tables into the pool, or plan the move to Fabric Data Warehouse, which Learn now points dedicated SQL pool customers towards.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Report isolation | Guaranteed concurrency | Reserved memory idles overnight |
| Importance and time classifier | Reports first after 07:30 | Loads run slower in the morning |
| Load ordering | Mart ready early | Pipeline redesign |
| Result-set cache | Repeat queries free | Useless while tables still change |
| Separate compute | Ends contention | Another platform and pipeline |

**Where this stops working:** if the loads alone need more than the night to finish at the current size, no amount of isolation helps; you are just choosing who waits. Then loads must move to separate compute, or the pool must grow for the load window only.

**Edge cases and exceptions:**

- **Classifier times are UTC.** A UK retailer's 08:00 is 07:00 UTC in summer. Set classifier windows to cover both, or the protection starts an hour late half the year.
- **Label weighting.** Learn weights a `WLM_LABEL` match above a time window. A load step labelled for another classifier escapes the daytime rule; test classification with real labels.
- **Scaling cancels work.** Scaling a dedicated pool cancels running queries, so a "scale up for the load window" plan must finish scaling before loads start, never during.

#### Follow-up question and quick answer

> **Follow-up:** Merchandisers say even 20 concurrent slots will queue on Monday mornings. What then?
>
> **Quick answer:** Measure the Monday arrival rate and service time, and size `MIN_PERCENTAGE_RESOURCE` from Little's law, not from the average day. Most Monday queries are the same dashboards, so result-set caching on a finished mart removes much of the load before you reserve more.

> 🔗 **Go deeper:** [Q276. Unopened dashboards burn 70 percent of warehouse compute](#perf-m06/h-q276-unopened-dashboards-burn-70-percent-of-warehouse-compute) · [Caches: why the second query is cheaper](#de-warehouse-showdown/h-caches-why-the-second-query-is-cheaper)

### Q274. Tripling VaR nodes buys only 1.6 times

> **Scenario.** An investment bank's intraday value-at-risk run revalues 2 million positions across 10,000 Monte Carlo scenarios on an Azure Batch pool in 40 minutes. The trading desk wants a refresh every 15 minutes, but tripling the node count only made the run 1.6 times faster. What does that tell you about the serial fraction of the job, where is that serial time likely to be, and how do you reach 15 minutes without tripling cost again?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the bank's risk number takes 40 minutes to calculate, and traders want a fresh one every 15. The team bought three times as many machines and the job only got a little faster, so most of the money bought idle machines. Until the part that can't be shared out is fixed, no amount of hardware gets the run under 15 minutes.

**The everyday analogy:** a wedding kitchen hires 60 extra cooks to chop vegetables, but one head cook still tastes and plates every dish, and the gas supply is switched on by one caretaker at the start. Chopping finishes in no time; the queue at the head cook's station does not move. Where the analogy breaks: in the risk run, some of the "head cook" work can be split into a tree of smaller tasters, which a kitchen can't do with one person's palate.

#### Architectural answer

**1. Root cause / core challenge**

Amdahl's law gives the speed-up on N times the nodes as 1 ÷ (s + (1 − s) ÷ N), where s is the serial fraction. Solve it for N = 3 and a speed-up of 1.6:

- 1 ÷ 1.6 = 0.625 = s + (1 − s) ÷ 3, so s = 0.4375.
- Of the 40 minutes, about **17.5 minutes are serial** and 22.5 minutes parallel.
- On three times the nodes: 17.5 + 22.5 ÷ 3 = 25 minutes. That is the observed 1.6 times.
- On **infinite** nodes the run still takes 17.5 minutes. **No node count reaches 15 minutes.**

"Serial" here means anything that doesn't shrink as nodes are added, including contention that grows with them. Measure at 1x, 2x and 3x: if time flattens, it's Amdahl; if it gets worse at 3x, a shared resource is pushing back.

Where the 17.5 minutes usually hides in a Monte Carlo VaR run:

- **Pool start.** Nodes allocated per run, a start task installing pricing libraries, and images pulled on every node.
- **Market-data snapshot and curve calibration** on one node before any task starts.
- **Staging.** Every node pulls the same multi-gigabyte positions and market files from one storage account, so the download gets slower as N grows.
- **The reduce.** A full P&L matrix is 2 million × 10,000 = 20 billion values; at 8 bytes that is 160 GB, shipped to one aggregator to take the quantile.
- **The straggler tail.** Coarse tasks or one slow pricer leave most nodes idle while the last few finish.

**How to prove it:** export each task's start and end times from the Batch job and plot busy nodes over time. Efficiency is the area under that curve divided by nodes × wall-clock. Spans for calibration, staging and reduce turn the 17.5 minutes into named phases.

```mermaid
flowchart LR
  A["Pool start<br/>and start task"] --> B["Snapshot and<br/>curve calibration"]
  B --> C["Stage positions<br/>and market data"]
  C --> D["Parallel revaluation<br/>tasks on Batch"]
  D --> E["Single aggregator<br/>160 GB P and L matrix"]
  E --> F["VaR quantile<br/>and publish"]
```

*Only the middle box shrinks when you add nodes. Everything else is the 17.5 minutes.*

**2. Production architectural fix**

1. **Keep a warm pool through the trading day.** A dedicated baseline with an autoscale formula, application packages or a custom image with the pricers baked in, and no per-run start task. Pool start leaves the critical path.
2. **Calibrate continuously, not per run.** Build curves per currency and surface in parallel as market data ticks, and version each snapshot. The VaR run picks up the latest validated version in seconds.
3. **Shard the inputs.** Each task reads only its slice of positions from a partitioned store, and reference data is cached on the node once a day. Spread hot files across storage accounts or use a cache tier, so staging stops growing with N.
4. **Aggregate on the map side.** P&L is additive across positions within a scenario. Each task sums its positions into one vector per book (illustrative: 500 books × 10,000 scenarios × 8 bytes = 40 MB) instead of shipping 20 billion values. A tree reduce combines vectors in a few seconds, and the quantile on the top-level vector is trivial.
5. **Cut the work itself.** Between full revaluations, revalue only new or amended trades and positions whose risk factors moved beyond a threshold, and add their P&L vectors to the stored book vectors. Run a full revaluation every hour (illustrative). This is a methodology change: it needs model-validation sign-off before the desk relies on it.
6. **Fill cheap capacity last.** Learn says Batch requeues tasks interrupted by Spot eviction. Use Spot above a dedicated baseline for revaluation tasks, never for the aggregator.

Illustrative result: serial work falls to about 3 minutes; incremental revaluation touches 30% of positions, so parallel work is 22.5 × 0.3 = 6.75 minutes. That is **about 10 minutes on the current node count**, inside the 15-minute target with room for a slow run.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Warm pool | Removes start-up from every run | Pays for idle nodes through trading hours |
| Map-side aggregation | Removes a 160 GB funnel | Fixes the reporting hierarchy into task code |
| Incremental revaluation | Shrinks the parallel work | Model change, validation effort, drift to watch |
| Spot nodes | Cheaper burst capacity | Requeued tasks lengthen the tail |

**Where this stops working:** if turnover is so high that most positions change every 15 minutes, or the regulator requires full revaluation for every published figure, incremental revaluation saves little. Then the parallel part must get faster per node: vectorised or GPU pricers, or approved proxy models.

**Edge cases and exceptions:**

- **Different random draws break the sum.** Incremental vectors only add up if every run uses the same scenario set and seeds for the day. A reseeded run mixes two samples, and VaR jumps for no market reason. Freeze the scenarios at the start of day.
- **A tail estimate from 100 numbers.** At 99% over 10,000 scenarios, VaR is about the 100th worst outcome, so sampling noise is real. Compare incremental and full results on the hourly run, and alert when the gap exceeds an agreed tolerance.
- **The last task lands on an evicted Spot node.** The whole run waits for the requeue. Put the final wave and the aggregator on dedicated nodes.

#### Follow-up question and quick answer

> **Follow-up:** Why not move the revaluation to GPUs and skip all this?
>
> **Quick answer:** GPUs shrink only the parallel 22.5 minutes; the 17.5 serial minutes stay, so the floor is still above 15. Fix the serial phases first. Then GPUs become a cost question about the remaining revaluation, not a rescue.

> 🔗 **Go deeper:** [Q43. Spot eviction wave sinks a Monte Carlo deadline](#sa-m01/h-q43-spot-eviction-wave-sinks-a-monte-carlo-deadline) · [Q46. Batch pool cold start eats the first hour](#sa-m01/h-q46-batch-pool-cold-start-eats-the-first-hour)

### Q275. Six hundred jobs and a vanishing batch window

> **Scenario.** A bank's overnight batch spans 600 jobs across a mainframe, an on-premises ETL platform and Azure, owned by nine teams with dependencies held in two schedulers. Statements and regulatory files must be ready by 06:00, but digital channels now need the core open 24 hours a day, so the window shrinks every year and has overrun four times this quarter. How do you map and own the enterprise critical path, and which flows do you move to intraday or event-driven processing first?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** every night the bank runs 600 linked jobs to produce statements and regulatory files by 6 in the morning. Each year customers need the systems open for longer, so the night gets shorter, and four times this quarter the files were late. Nobody owns the whole chain, so every team optimises its own jobs and the overall deadline still slips.

**The everyday analogy:** an aircraft turnaround at the gate: cleaning, catering, fuelling, baggage and boarding, run by five different contractors. Making the caterers twice as fast saves nothing if fuelling is what holds the pushback, and only the turnaround coordinator can see that. Where the analogy breaks: an aircraft's turnaround is the same every day, while a bank's batch path moves with volumes, month-end and whichever upstream feed was late.

#### Architectural answer

**1. Root cause / core challenge**

This isn't 600 slow jobs. It's one **critical path** that nobody can see, because the dependencies are split across two schedulers and nine teams. Only jobs on the longest dependency chain set the finish time; speeding up the others buys nothing.

Three mechanisms make it overrun:

- **Averages hide the tail.** Teams plan on mean run times. The path's finish is set by the p90 of each job on it, plus how they stack.
- **Cross-scheduler handoffs** are usually file-arrival polls or fixed start times, so each handoff adds dead time as padding.
- **The window shrinks from the front.** Each hour of 24-hour channel availability gives the batch a later start or a smaller quiesced period.

**Worked example (illustrative):** suppose the critical path holds 31 jobs. Their p50 run times sum to 5 h 10 min and their p90 run times to 6 h 40 min. A start at 23:00 gives seven hours: comfortable at p50, about 20 minutes to spare at p90, and late whenever two slow jobs coincide. Four overruns a quarter is exactly that pattern.

**How to prove it:** export job definitions, dependencies and 90 days of actual start and end times from both schedulers and the mainframe's job logs into one graph. Compute the longest path using p50 and p90 run times, and each job's **slack**: how late it can finish without moving 06:00. Typically fewer than 10% of jobs (illustrative) carry zero slack.

**2. Production architectural fix**

1. **One graph, one owner.** Create a batch service owner role accountable for the 06:00 outcome across all nine teams, with a weekly critical-path review. Job owners stay accountable for their jobs. The service owner can reorder, re-prioritise and veto changes that add minutes to the path.
2. **Make dependencies explicit.** Replace time-based starts and file polls with event triggers between schedulers, such as a completion message on a shared bus. Each one removes padding. Federate the two schedulers through one dependency catalogue before you consider replacing either.
3. **Quick wins on the path only.** Re-sequence for parallelism, split the longest jobs, and retire jobs whose outputs nobody reads. Owners must confirm before anything is switched off.
4. **Move work out of the night, ranked by minutes on the path times ease of moving:**
   - **First: extracts and feeds.** Use change data capture from the core into the event platform through the day, instead of night-time full extracts. Downstream loads then process the day's last delta only.
   - **Second: statements.** Build statement data incrementally as transactions post. The night run then closes and renders, rather than assembles.
   - **Third: regulatory files.** Pre-compute intraday and reconcile against the end-of-day cut-off at night.
   - **Last: interest accrual and ledger close.** These need a consistent business-date cut-off. Use a logical cut-off (a business-date roll with a snapshot) rather than a quiesced core, so channels stay open.
5. **Guardrail.** Every new job is registered with an owner, an SLO and its dependencies. A pull request that adds minutes to the critical path needs the service owner's approval.

**Who decides and how you measure:** the architecture board approves the target pattern, and the batch service owner runs the backlog. Funding follows minutes reclaimed from the path. Success means p90 slack at 06:00 above an agreed buffer (illustrative: 60 minutes), zero overruns in a quarter, and night-time mainframe consumption falling quarter on quarter.

**3. Key trade-offs**

- **Event-driven feeds** remove night work but add an always-on pipeline to run, monitor and reconcile. Late or duplicated events need idempotent loads.
- **Incremental statements** move compute into the day, when the mainframe is busiest and most expensive. Check the cost profile before you move it.
- **A single service owner** cuts across nine teams' autonomy. Without executive sponsorship the role becomes a reporter, not an owner.
- **Regulators care about the cut-off.** Intraday assembly must still produce files that reconcile exactly to the end-of-day ledger, with an audit trail.

**Where this stops working:** if the core can't produce a consistent snapshot without quiescing, the ledger close stays a hard night-time block. Then the durable fix is core modernisation, and batch work only buys time.

**Edge cases and exceptions:**

- **Month-end and year-end paths differ.** The longest path on 31 December isn't the one on a Tuesday. Compute the path per calendar type and hold separate buffers.
- **A rerun after a failure doubles a job.** The critical path must budget for one rerun of its longest job, or the first abend after midnight guarantees an overrun. Make the top 10 path jobs restartable from checkpoints.
- **A daylight-saving night has 23 or 25 hours.** Schedulers handle it differently. Test the spring-forward night explicitly.

#### Follow-up question and quick answer

> **Follow-up:** A team says their job can't move intraday because the source table is only consistent at end of day. What do you do?
>
> **Quick answer:** Ask what "consistent" means: usually a balanced ledger at a cut-off. Capture changes all day into a staging copy, and at the cut-off apply only the final delta plus a reconciliation check. If even that's impossible, the job stays on the path, but its p90 gets a named owner and a funded speed-up.

> 🔗 **Go deeper:** [Q61. Overnight post-trade batch meets a T+1 cutoff](#perf-m02/h-q61-overnight-post-trade-batch-meets-a-t-1-cutoff) · [Q149. Rehosted COBOL batch overruns the night](#perf-m03/h-q149-rehosted-cobol-batch-overruns-the-night) · [Q270. Month-end accrual breaks a 3.5-hour window](#perf-m06/h-q270-month-end-accrual-breaks-a-3-5-hour-window)

### Q276. Unopened dashboards burn 70 percent of warehouse compute

> **Scenario.** A global retailer's warehouse bill has tripled in two years. A review finds that 70% of query compute comes from 5% of dashboards, which refresh every 15 minutes across 40 brands, and most of them have not been opened in a month. Teams say they need near-real-time data for trading days. How do you attribute warehouse cost to dashboards and owners, set refresh standards by business need, and stop the bill creeping back?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** a handful of reports re-run their queries every 15 minutes, day and night, for 40 brands, and almost nobody looks at them. They account for most of the data warehouse bill. Teams defend them because on busy trading days they want fresh numbers, but nobody has asked which decisions need data that fresh.

**The everyday analogy:** a hotel that restocks every minibar every 15 minutes, including rooms nobody has checked into for a month, because the manager once heard a guest complain about warm drinks. Restock on check-in and daily for occupied rooms, and the complaint never returns. Where the analogy breaks: a warehouse can sometimes serve the "restock" from a cache for almost nothing, so not every refresh costs the same.

#### Architectural answer

**1. Root cause / core challenge**

Refresh frequency has been set by fear, not by decision need, and nobody sees the cost per dashboard. A 15-minute refresh is **96 runs a day**, every day, per dashboard, per brand. Most run against data that changes far less often: if the source tables load hourly, three of every four refreshes re-read unchanged data.

**Worked example (illustrative):** take the heavy 5% of dashboards (70% of compute).

- Half are unopened in 30 days: suspend them. Their share falls to zero.
- The other half need trading-day freshness: 15-minute refresh during 12 trading hours only is 48 runs a day, half of today's 96.
- The heavy group's compute falls to 0.5 × 0 + 0.5 × 0.5 = 25% of today. That is 70% × 0.25 = 17.5% of the bill, a **saving of about 52% of total query compute** before any query tuning.

**How to prove it:** attribute compute per dashboard, not per warehouse.

- **Snowflake:** `QUERY_ATTRIBUTION_HISTORY` gives credits per query, excluding warehouse idle time; the docs note latency of up to eight hours and that very short queries (about 100 ms or less) are left out. Join `QUERY_TAG` values set by the BI connection.
- **Databricks:** `system.query.history` records `query_source.dashboard_id`, `client_application` and `query_tags`, with records typically within an hour. Join to `system.billing.usage` for cost.
- **BI usage logs:** last opened, distinct viewers per week.

Idle warehouse time isn't attributed per query, so spread it pro rata. Otherwise the dashboards look cheaper than they are.

**2. Production architectural fix**

1. **Publish showback in 30 days.** One table per brand and owner: dashboard, compute cost per month, refreshes per day, views per week, and cost per view. Sort by cost per view. That one column ends most arguments.
2. **Set refresh tiers by decision, not by preference:**

| Tier | Who qualifies | Refresh |
|---|---|---|
| Live trading | A named decision made within the hour, such as markdowns or stock-outs | 15 minutes, trading hours only, or event-driven after each load |
| Operational | Daily management | Hourly in business hours |
| Standard (default) | Everything else | Daily after the overnight load |
| Dormant | Not opened in 30 days | Refresh on open only |

3. **Refresh after data arrives, not on a clock.** Trigger the refresh from the load-complete event, so a 15-minute schedule never re-reads unchanged tables. Use result caches where the platform offers them.
4. **Build once for 40 brands.** The same dashboard template across 40 brands runs 40 near-identical queries. Build one shared aggregate, partitioned by brand, maintained incrementally, and point every brand's dashboard at it.
5. **Serve real-time decisions from a real-time path.** If trading needs minute-level stock or sales, a streaming aggregate or operational store answers it more cheaply than hammering the warehouse.
6. **Guardrails that stop the creep:**
   - The default tier for any new dashboard is Standard. Higher tiers need an owner, a named decision and a 90-day expiry.
   - Refresh is automatically paused after 30 days unopened, with notice to the owner.
   - Each brand gets a warehouse budget with anomaly alerts, and moves from showback to chargeback after two quarters.

**Who decides and how you measure:** a data FinOps forum (data platform lead, brand analytics heads and finance) approves tiers and exceptions monthly. Measure compute per active dashboard view, the share of compute from dormant dashboards (target close to zero), and warehouse cost per unit of brand revenue.

**3. Key trade-offs**

- **Event-driven refresh** needs reliable load-complete signals; a missed event leaves a dashboard stale silently. Add a freshness timestamp on every page.
- **Shared aggregates** couple 40 brands to one model, so a change for one brand needs a release for all.
- **Chargeback** drives behaviour but invites disputes over idle-time allocation. Agree the formula before the first invoice.
- **Pausing dashboards** will hit someone's quarterly review. The refresh-on-open fallback limits the pain.

**Where this stops working:** if the cost sits in a few genuinely heavy, frequently used dashboards, tiering saves little. Then the lever is query and model design: pruning, clustering and pre-aggregation.

**Edge cases and exceptions:**

- **Embedded or exported dashboards look unopened.** A dashboard feeding an email digest or a store screen shows no views in BI logs. Check subscriptions and API consumers before pausing, and pause rather than delete.
- **Peak-day exceptions become permanent.** Black Friday justifies 15 minutes for a week, not a year. Give event exceptions a hard end date.
- **Cached results hide a broken load.** A refresh served from cache after a failed load shows yesterday's numbers as fresh. Display the data's load time, not the refresh time.

#### Follow-up question and quick answer

> **Follow-up:** A brand director insists their 15-minute dashboard is essential, but it averages two views a week. What do you say?
>
> **Quick answer:** Show the cost per view and ask which decision it drives within 15 minutes. If there is one, keep it live in trading hours, trigger it from data arrival and charge it to the brand. If there isn't, move it to hourly with refresh on open, and review it in a month.

> 🔗 **Go deeper:** [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) · [Data FinOps on the warehouse bill](#de-quality-governance/h-data-finops-where-the-60k-goes) · [Caches: why the second query is cheaper](#de-warehouse-showdown/h-caches-why-the-second-query-is-cheaper)

### Q277. Analysts and feature pipelines on one capacity

> **Scenario.** A social media group's 40 data domains share one large Fabric capacity. Ad hoc queries from 3,000 analysts regularly throttle the 06:00 feature refresh that feeds the ranking models, which then serve features up to eight hours stale. Splitting into one capacity per domain would leave average utilisation near 18%. How do you design the enterprise capacity model, with tiers, isolation for critical pipelines and chargeback, and what utilisation and freshness targets decide it?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** thousands of analysts and the pipeline that feeds the feed-ranking models all draw on one shared pot of compute. When analysts run heavy queries, the morning pipeline gets refused and the ranking models work from data that is up to eight hours old. Giving every team its own pot would fix that but leave most of the compute idle.

**The everyday analogy:** a community swimming pool where the swim club's 06:00 training slot keeps getting cancelled because the public sessions the night before ran over and the lifeguards' rota is used up. Building 40 private pools would end the clashes and leave 40 pools mostly empty. The answer is a reserved lane for the club, shared lanes for everyone else, and a cap on how long any one group can hog the water. Where the analogy breaks: Fabric's "rota" is borrowed against the next 24 hours, so a busy evening can cancel a session that starts many hours later.

#### Architectural answer

**1. Root cause / core challenge**

Fabric smooths usage, and that is what turns analyst activity into a morning outage. Learn's throttling rules:

- Interactive operations are smoothed over 5 to 64 minutes; **background** operations over **24 hours**. Fabric reports almost all **Warehouse** operations as background, as are Spark jobs and pipelines.
- Throttling depends on how much future capacity is already used. Over 10 minutes: new interactive jobs are delayed 20 seconds. Over 60 minutes: new interactive jobs are rejected. Over 24 hours: **all** new requests are rejected, background included.
- Jobs already running aren't throttled; only new requests are.

So an evening of heavy analyst warehouse queries and notebooks fills the next 24 hours with smoothed background usage. At 06:00 the feature refresh is a **new** request, and it is rejected or starts late. The ranking models then fall back to yesterday's features: up to eight hours stale.

**Worked example (illustrative):** let total demand be D capacity units. Forty domain capacities at 18% average need 1 ÷ 0.18 = **5.6D** of capacity. One shared capacity run hot at about 95% needs about 1.05D, but it throttles. The target model sits in between.

**How to prove it:** in the Capacity Metrics app, the throttling charts and System events show background rejection around 06:00. The timepoint drill-through shows which workspaces' operations filled the carryforward, and the refresh's rejected operation appears with `CapacityLimitExceeded`.

**2. Production architectural fix**

1. **Isolate the critical pipeline on its own capacity.** Learn's surge protection guidance says it plainly: to fully protect critical solutions, isolate them in a designated capacity. Marking a workspace **Mission critical** exempts it from workspace-level surge protection, but **not** from capacity-level throttling. Size the critical capacity for the feature refresh's own peak plus headroom.
2. **Run three tiers:**

| Tier | Holds | Target average utilisation | Protection |
|---|---|---|---|
| Critical | Feature refresh, ranking feeds | 40 to 50% | Own capacity, sized for its peak |
| Engineering | Domains' scheduled pipelines | 60 to 70% | Capacity-level surge protection |
| Analyst | Ad hoc queries, notebooks | 60 to 70% | Workspace-level surge protection per domain |

   Percentages are illustrative; set them from your Metrics app history.
3. **Cap each domain on the analyst tier.** Workspace-level surge protection sets a per-workspace CU limit over a rolling 24 hours and can block a workspace that exceeds it. Learn notes the check runs every five minutes, so treat it as a soft limit.
4. **Turn on capacity-level surge protection** on the shared tiers. It rejects new background operations when the 24-hour background percentage passes your threshold, well before the capacity reaches deep throttling.
5. **Share data, not compute.** Analysts read the features through OneLake shortcuts. Learn says the **consuming** capacity's throttling state decides whether calls are throttled, so analysts' reads load the analyst tier, not the critical one.
6. **Charge back by domain.** The Fabric Chargeback app (preview, refreshed daily) breaks usage down by workspace, item and user. Run showback for a quarter, then charge each domain its share of the shared tiers. The critical tier is a platform cost, funded centrally.

Illustrative capacity: critical 15% of demand at 45% utilisation is 0.33D; the other 85% at 65% is 1.31D. The total is about **1.64D**, against 5.6D for 40 separate capacities.

**Who decides and how you measure:** a data platform council (platform owner, domain leads and finance) sets the tier rules and approves moves into the critical tier. The decision metrics:

- **Freshness:** features ready by 06:30 on 99% of days (illustrative), and maximum staleness of one hour.
- **Utilisation:** shared tiers at 60 to 70% average, with background rejection events near zero.
- **Analyst experience:** p95 interactive query time.

**3. Key trade-offs**

- **A dedicated critical capacity** idles between runs. That idle is the price of a freshness guarantee, so fund it centrally.
- **Workspace blocks** stop a whole domain's analysts mid-quarter. Pair them with notifications and a fast unblock path.
- **Three tiers** mean more capacities to size and watch than one.

**Where this stops working:** if the analyst tier stays above 70% after caps, or demand swings weekly, fixed capacity is the wrong tool. Consider pay-per-use billing for the spiky part. Check the current status and terms of Fabric's on-demand and Spark autoscale billing first.

**Edge cases and exceptions:**

- **An interactive query starts a background chain.** Learn says Fabric can then throttle the background operation as interactive, so an analyst's report can trigger work that fails differently from what you expect. Test the analyst tier with real report paths.
- **Pausing to clear throttling bills the debt.** Pausing and resuming a capacity ends throttling at once but bills the accumulated carryforward immediately. Use it as an emergency lever with finance's agreement, not a routine fix.
- **A blocked workspace can be blocked again at once.** Workspace rules use a rolling 24-hour window that doesn't reset after a block. Unblock with forgiveness, or raise the limit first.

#### Follow-up question and quick answer

> **Follow-up:** Why not just schedule the feature refresh at 02:00 so it finishes before analysts start?
>
> **Quick answer:** Smoothing spreads yesterday's background usage over the next 24 hours, so 02:00 can be just as throttled as 06:00. A quiet clock time doesn't help; only isolation, caps on the other tenants, or earlier rejection of their work does.

> 🔗 **Go deeper:** [Fabric capacity: F SKUs, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [Q250. Twenty-five bank clusters at 28 percent utilisation](#perf-m05/h-q250-twenty-five-bank-clusters-at-28-percent-utilisation)

### Q278. Full graph feature rebuild takes seven hours

> **Scenario.** A social network recomputes follower-graph features such as mutual-follow counts and community scores for 900 million users from 200 TB of edges every night, in a seven-hour Spark run. Only 0.4% of edges change each day, and an incremental design using change feeds would take about 40 minutes. Unfollows, blocks and account deletions complicate it. How do you design the incremental path so that deletes are correct, and how often would you still run a full rebuild to catch drift?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every night the network recalculates facts about who follows whom for 900 million people, from scratch, even though almost nothing changed. It takes seven hours. Updating only what changed would take 40 minutes, but the tricky part is removals: when someone unfollows, blocks or deletes their account, the numbers must go down correctly, and a deleted person must truly vanish.

**The everyday analogy:** a city reprinting its entire phone directory every night because 0.4% of the numbers changed. Printing an errata sheet is far cheaper, but when a family moves out you must also remove them from the "neighbours on this street" lists. Where the analogy breaks: some graph features, such as community scores, are like the directory's neighbourhood map: one change can redraw boundaries far from the house that moved.

#### Architectural answer

**1. Root cause / core challenge**

The full rebuild reads 200 TB to process 0.4% of it: 0.8 TB of changed edges. The 7 hours against 40 minutes is a 10.5 times difference in daily compute. But features differ in how far a change spreads, and that decides the design:

| Feature | Blast radius of one edge change | Incremental approach |
|---|---|---|
| Follower and following counts | The two endpoints | Exact: add or subtract one |
| Mutual-follow count per user | The two endpoints | Exact: compare before and after for the pair |
| Common-neighbour counts between pairs | Every neighbour of both endpoints | Exact but explosive for high-degree users |
| Community scores | Potentially global | Approximate: warm-start, local iterations |

**Deletes are where incremental designs go wrong.** Applying events one at a time breaks when a user follows, unfollows and follows again in one day, or when both directions change together. Account deletion turns one event into the removal of every incident edge, which for a large account is millions of rows.

**How to prove it:** run the incremental path for two weeks alongside the full rebuild and diff the outputs per feature. The diff tells you which features are exact and how fast the approximate ones drift.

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

*Every feature reads the same net-change set, so ordering within the day doesn't matter.*

**2. Production architectural fix**

1. **Capture changes at the edge table.** On Azure Databricks, change data feed gives `_change_type` values `insert`, `update_preimage`, `update_postimage` and `delete`, with `_commit_version`. Learn now describes **automatic** change data feed (Databricks Runtime 19 or above, row tracking on Delta) alongside the legacy `delta.enableChangeDataFeed` property. Read it with Structured Streaming and a checkpoint, using `availableNow` as a daily batch.
2. **Model blocks and deletions as edge deletes.** A block removes edges in both directions and adds a block record that suppresses re-follow. An account deletion writes a tombstone; a job expands it to all incident edges, in and out, and deletes them in bounded batches.
3. **Compute from net state, not from events.** For each pair touched between versions V0 and V1, read the edge in both directions at V0 (time travel) and at V1. Then:
   - Follower delta = follows at V1 − follows at V0.
   - Mutual delta = mutual at V1 − mutual at V0, applied to both users.
   This is idempotent and immune to same-day churn.
4. **Apply with idempotent MERGE.** Feature rows store the last applied version. A rerun of V0 to V1 changes nothing.
5. **Bound the explosive features.** For common-neighbour counts, update exactly for normal users. For users above a degree threshold (illustrative: 1 million followers), recompute their rows in the full rebuild or use sketches such as HyperLogLog.
6. **Update communities locally.** Warm-start label propagation from yesterday's labels and iterate only over a two-hop frontier around changed edges.
7. **Make erasure real.** Change data feed and time travel keep deleted rows until retention expires, and deletion vectors mark rows deleted without rewriting files. Set log and file retention so a purge and `VACUUM` complete within your erasure deadline (`REORG TABLE ... APPLY (PURGE)` shape only; check the current docs). Delete the user's own feature rows directly; don't wait for the counters.
8. **Full rebuild weekly, plus a drift check daily.** Each night, recompute a random 0.1% of users exactly and compare. Alert if exact features differ at all, or community scores drift past a tolerance. Run the 7-hour rebuild weekly, and immediately if drift fires.

Daily average compute: (6 × 0.67 h + 7 h) ÷ 7 = about **1.6 hours**, against 7.

**3. Key trade-offs**

- **Time travel for "before" state** needs version retention of at least one day plus reprocessing slack; longer retention costs storage and delays erasure.
- **Approximate community scores** may move ranking quality. Gate releases on an offline ranking metric, not just feature diffs.
- **Two code paths** (incremental and full) must stay in step. Share one feature definition library and test that both agree on a fixture graph.

**Where this stops working:** if daily churn rises far above 0.4%, or a feature's blast radius is global (a new PageRank-style score), incremental work approaches a full rebuild. Above roughly a third of the full cost (illustrative), run the full rebuild nightly and simplify.

**Edge cases and exceptions:**

- **A celebrity deletes their account.** One tombstone expands into tens of millions of edge deletes, and the day's incremental run balloons. Process large deletions as their own throttled job, and complete the user's own feature deletion first.
- **A schema change breaks the feed.** Learn says change data feed can't be read across non-additive schema changes such as a column rename. Plan edge-table changes as a full rebuild day.
- **Retention expires during an outage.** If the incremental job is down longer than the change data retention, the missing versions are gone. Alert on lag against retention, and fall back to a full rebuild.

#### Follow-up question and quick answer

> **Follow-up:** The privacy team asks how you prove a deleted account no longer influences anyone's features. What do you show?
>
> **Quick answer:** A deletion audit: the tombstone's time, the edge-delete job's completion, the feature rows removed, and the purge and `VACUUM` that physically removed the files. Then the next full rebuild's diff, which must show no feature computed from that user's edges.

> 🔗 **Go deeper:** [Deletion vectors: crossing out a line instead of reprinting the book](#de-delta-streaming/h-deletion-vectors-crossing-out-a-line-instead-of-reprinting-the-book) · [Structured Streaming: a table that never stops growing](#de-delta-streaming/h-structured-streaming-a-table-that-never-stops-growing)

> **Mini-challenge:** A retail group's warehouse runs 32 queries at once (illustrative). From 08:00 to 08:30, store managers send 1.25 report queries a second, each taking 20 s. All day, 120 dashboards refresh every 10 minutes, each refresh taking 50 s; half haven't been opened in a month, and their source tables load hourly. Reports queue for minutes. Finance offers to double the pool; the platform lead wants to change the refreshes instead. Who's right, and why?

<details><summary>Answer</summary>

The platform lead. Use Little's law: busy slots = arrival rate × time held. Reports hold 1.25 × 20 = 25 slots. Refreshes arrive at 120 ÷ 600 s = 0.2 a second and hold 0.2 × 50 = 10. Demand is 35 slots against 32, so reports get at most 22 and finish 22 ÷ 20 = 1.1 a second. The queue grows by 0.15 a second: 0.15 × 1,800 s = 270 queued by 08:30, a wait of about 270 ÷ 1.1 ≈ 245 s, roughly four minutes ([Q273](#perf-m06/h-q273-late-loads-collide-with-morning-merchandising-reports)).

Doubling works, but it pays for 64 slots all day to fix 30 minutes. Instead, suspend the 60 unopened dashboards and refresh the rest hourly to match the loads ([Q276](#perf-m06/h-q276-unopened-dashboards-burn-70-percent-of-warehouse-compute)): 60 ÷ 3,600 × 50 ≈ 0.8 slots. Reports then have about 31 slots for 25 of demand, about 80% busy. Make it stick: a refresh standard tied to usage and source freshness, plus workload groups reserving report capacity.

</details>

## AI and LLM inference performance (Q279–Q287)

### Q279. Compliance check holds back the first token

> **Scenario.** A bank's customer-service assistant runs a query rewrite, hybrid retrieval with semantic reranking, answer generation and a compliance check on the full answer before anything is shown. End-to-end p95 is 9.2 seconds and time to first visible token is six seconds, so 30% of users abandon the chat. Compliance insists nothing unreviewed reaches a customer. Which steps can run in parallel, be shortened or be streamed, and how do you keep the compliance control without holding back the whole answer?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when a customer asks the bank's chat assistant a question, they stare at a blank screen for six seconds, and almost a third give up. Most of that wait is steps running one after another, ending with a compliance review of the whole answer. The review must stay, but it doesn't have to wait for the last word before the first word is checked.

**The everyday analogy:** a newspaper where the lawyer reads each story only after the reporter has typed the last line, so the presses sit idle. If the lawyer reads paragraph by paragraph as they're filed, the first page goes to print while the reporter is still writing. Where the analogy breaks: some legal problems only show across paragraphs, such as a promise in paragraph one that paragraph four makes misleading, so a final whole-story read still has a job.

#### Architectural answer

**1. Root cause / core challenge**

Everything is serial, and the slowest step gates the first byte. An illustrative typical-request budget (replace it with your trace):

| Step | Time |
|---|---|
| Query rewrite (LLM call) | 0.7 s |
| Hybrid retrieval | 0.3 s |
| Semantic reranking | 0.5 s |
| Answer generation to the last token | 3.5 s |
| Compliance check on the full answer | 1.0 s |
| **First visible text** | **6.0 s** |

Long answers and a slow compliance call push p95 to 9.2 s. Generation's first token arrives after about 0.7 s, but the user sees nothing until the full answer and its check finish. The compliance design, not the model, sets the wait.

Two facts shape the fix:

- Semantic ranker reranks at most the **top 50** results, and Learn notes it is resource-intensive. Its cost depends on what you send it.
- With Azure OpenAI's **default** streaming, content is buffered and checked by the content filter before return, but Learn warns that the last segment may be returned before the filter applies to it. **Asynchronous Filter** mode returns tokens before filtering and signals violations later. Neither is your compliance control; both feed it.

**2. Production architectural fix**

1. **Parallelise the front.** Run retrieval on the raw query at the same time as the rewrite, and skip the rewrite for self-contained first-turn questions (a cheap classifier decides). Use a small, fast model for rewriting. Run input-side compliance checks on the question and retrieved passages in parallel with generation, not after it.
2. **Gate the stream, don't buffer the answer.** Generate with streaming into a server-side **release buffer**. Cut at sentence boundaries; send each sentence to a fast compliance classifier; release it to the customer only when it passes. While sentence *k* is checked, the model writes *k* + 1, so checking overlaps generation.
3. **Keep a final whole-answer check.** It covers cross-sentence rules, such as a rate quoted without its conditions. Agree with compliance what it may do: append a required disclosure, or, rarely, withdraw the answer and hand over to an agent. Every released sentence has still been reviewed, which meets "nothing unreviewed".
4. **Shorten what is generated.** Cap answer length, put the direct answer first, and ask for structure rather than essays.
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

*Checks overlap generation, and the customer reads sentence one while sentence two is reviewed.*

Illustrative result: retrieval and rerank 0.8 s, first token 0.7 s, first sentence about 0.3 s, check 0.3 s: **first visible text at about 2.1 s**, and the total falls because the 1.0 s full-answer check now overlaps the last sentences.

**How to prove it:** trace spans per stage, and a time-to-first-visible-text metric plotted against abandonment. A/B the gated stream against the current flow on real traffic with compliance's agreement.

**3. Key trade-offs**

- **Per-sentence checks** multiply compliance calls (illustrative: eight per answer). They need a fast classifier with its own capacity and SLO.
- **Withdrawing a shown answer** is jarring. Measure how often the final check fires; if it's not rare, tighten the sentence-level rules.
- **Skipping the rewrite** can lower retrieval quality for vague follow-ups. Route by question type and watch groundedness metrics.

**Where this stops working:** if most compliance rules need the whole answer (suitability advice, product recommendations), sentence gating can't decide early. Then use pre-approved answer templates for those intents, or a smaller model that drafts faster.

**Edge cases and exceptions:**

- **A number split across chunks.** Cutting on characters can release "4." before "5% APR" arrives, and each half passes alone. Cut only at sentence boundaries, and treat lists and tables as one unit.
- **The customer leaves mid-answer.** Generation and checks keep running and keep costing. Cancel the model call and pending checks when the client disconnects.
- **A retry after a failure regenerates differently.** The customer has seen half of one answer and then gets another. Retry only before the first release; after that, hand over or apologise.

#### Follow-up question and quick answer

> **Follow-up:** Could you switch on Asynchronous Filter to remove the filter's buffering latency?
>
> **Quick answer:** Only if your own release buffer still holds each sentence until your compliance check passes. Learn says asynchronous mode can display content before its violation signal arrives, so on its own it breaks "nothing unreviewed". Behind your gate it's fine.

> 🔗 **Go deeper:** [Latency anatomy: where the 15 seconds go](#rag-multimodal-latency/h-latency-anatomy-where-the-15-seconds-go) · [Q256. Semantic ranker queue rejects month-end help queries](#perf-m05/h-q256-semantic-ranker-queue-rejects-month-end-help-queries)

### Q280. Three million product descriptions before peak

> **Scenario.** A marketplace must generate descriptions for 3 million SKUs, about 1,800 tokens each, before peak season starts in three weeks. Running them through its Standard deployment of Azure OpenAI in Microsoft Foundry produces 429s that also hurt the live shopping assistant, and at the current rate the job needs eleven days. Do you use a global batch deployment, with its separate enqueued-token quota and 24-hour target turnaround, buy short-term provisioned throughput or throttle the job yourself, and what does the throughput arithmetic say?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the marketplace needs millions of product descriptions written by AI before the busy season. Running the job through the same channel as the live shopping assistant makes both slow and error-prone, and customers feel it. The job would finish in time anyway; the real problem is that it's stealing capacity from customers.

**The everyday analogy:** a bakery that takes a festival order for 3 million biscuits and bakes them in the shop oven during opening hours, so walk-in customers wait for bread. The fix isn't a bigger shop oven; it's sending the festival order to the wholesale bakery that works overnight at a cheaper rate. Where the analogy breaks: the wholesale "bakery" aims for 24 hours per order but doesn't promise it, so you still plan in waves and check each delivery.

#### Architectural answer

**1. Root cause / core challenge**

Do the arithmetic first:

- Total tokens: 3,000,000 × 1,800 = **5.4 billion**.
- Current rate: 5.4 billion ÷ (11 days × 1,440 minutes) = about **341,000 tokens a minute**.
- Eleven days fits inside three weeks, with ten days to spare for review. **The job isn't too slow. It is in the wrong lane.**

The job and the assistant draw on the same Standard capacity: either the same deployment, or deployment limits carved from the same per-subscription, per-region quota for that model. Every 429 the job causes also lands on shoppers, and retries make it worse.

Global batch changes the lane. Learn's batch page says:

- Requests run with a **separate enqueued-token quota**, "so your online workloads aren't disrupted", at **50% less cost** than Global Standard.
- The target is 24 hours, but completion isn't guaranteed; jobs that take longer keep running until done or cancelled.
- A file holds at most **100,000 requests** and 200 MB. Enqueued quota counts the tokens **in the file**, which are input tokens, until each job reaches a terminal state.

**Worked example (illustrative split):** say 300 input and 1,500 output tokens per SKU.

- Files: 3,000,000 ÷ 100,000 = at least **30 files**.
- Enqueued input: 3,000,000 × 300 = **0.9 billion tokens**.
- Learn lists `gpt-5.5` global batch quota at 5 billion enqueued tokens for Enterprise agreements and 200 million by default. Enterprise: everything can be queued at once. Default: about five waves of 180 million each.

**2. Production architectural fix**

1. **Stop the bleeding today.** Put the job behind a client-side token limiter at a fixed share of quota, and move it to its own deployment with a lower limit, so the assistant keeps its headroom.
2. **Cut the work before buying capacity.** Many SKUs are size or colour variants. Generate once per parent product and fill variant attributes from a template. If 3 million SKUs collapse to 600,000 parents (illustrative), tokens fall five times.
3. **Run the bulk on global batch.** Write JSONL files of up to 100,000 requests and enable dynamic quota, which Learn recommends. Submit a 100,000-request pilot first: measure turnaround, failures and quality, then release the rest in waves sized to your enqueued quota. Use the fail-fast queuing feature with exponential backoff where your region supports it.
4. **Keep a small Standard lane** for regenerating failures and rejected descriptions, under its own token limit.
5. **Quality gate every wave.** Use automatic checks (length, banned claims, attribute consistency with the catalogue) and human review of a sample before publishing.
6. **Measure:** the assistant's 429 rate and p95 latency (back to baseline), batch job states and error files, and descriptions published per day against the deadline.

```python
# shape only - check the current docs
job = client.batches.create(
    input_file_id=file_id,
    endpoint="/chat/completions",
    completion_window="24h",   # the only accepted value today
)
```

**Why not the other two options?**

- **Short-term provisioned throughput** is billed per PTU per hour, and Learn says reservations and quota don't guarantee capacity: it may not be there when you need it. Output-heavy work also counts heavily in PTU sizing. Provisioned throughput buys predictable latency, which a bulk job doesn't need.
- **Throttling the job yourself** protects shoppers but keeps paying Standard rates and stretches the job past 11 days.

**3. Key trade-offs**

| Option | Speed to finish | Effect on live assistant | Cost |
|---|---|---|---|
| Global batch | Waves, 24-hour target each, not guaranteed | None: separate quota | Batch rate, 50% below Global Standard |
| Hourly provisioned | Predictable once deployed | None if separate | Per PTU-hour, capacity not guaranteed |
| Self-throttled Standard | Slower than 11 days | Protected | Standard rate |

**Where this stops working:** if descriptions must appear within hours of a SKU being listed, batch's 24-hour target is too slow for the steady flow. Run new listings through a rate-limited Standard lane and keep batch for backfills.

**Edge cases and exceptions:**

- **A job runs past 24 hours near the deadline.** Learn says it keeps going rather than expiring, so a late wave can still land, but you can't plan on it. Keep the final week free and submit the largest waves first.
- **Errors arrive in a separate file.** Some requests fail with content filtering or malformed input while the job "completes". Reconcile request IDs and resubmit failures, or you'll publish 98% of the catalogue and not notice.
- **The model version changes between waves.** Descriptions shift in tone halfway through the catalogue. Pin the deployment's model version for the whole run.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks whether batch really saves money if you still need the Standard lane.
>
> **Quick answer:** The Standard lane carries only regenerations, a few per cent of tokens; the bulk runs at the batch rate, half Global Standard. Generating once per parent product saves more than either.

> 🔗 **Go deeper:** [Q310. Sizing a PTU baseline with Standard spillover](#sa-m07/h-q310-sizing-a-ptu-baseline-with-standard-spillover) · [PTU vs pay-as-you-go, honestly](#llmops-finops/h-ptu-vs-pay-as-you-go-honestly)

### Q281. Moderation GPUs idle at 35 percent

> **Scenario.** A short-video app runs an open-weight model on AKS GPU nodes to classify comments for moderation, served with vLLM. GPU utilisation averages 35%, yet p99 latency is 2.1 seconds at peak and the team wants more GPUs. Requests are short prompts with tiny outputs, and concurrency per replica is capped at eight. How do you tune batching, concurrency and replica count for throughput against a latency objective, and which measures, such as tokens per second per GPU and queue time, decide it?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the app checks every comment with an AI model running on expensive graphics cards. The cards are mostly idle, yet at peak a comment can wait two seconds to be checked, so the team wants to buy more cards. The waiting isn't caused by the cards being busy; it's caused by a rule that lets each card work on only eight comments at once.

**The everyday analogy:** a roadside dhaba with a tandoor that can bake 40 rotis at a time, but the waiter takes only eight orders per round trip to the kitchen. Customers queue at the door while the tandoor sits two-thirds empty, and the owner considers building a second tandoor. Where the analogy breaks: a tandoor bakes 40 rotis as fast as eight, but a GPU slows a little as the batch grows, so there is a sweet spot rather than "always fill it".

#### Architectural answer

**1. Root cause / core challenge**

vLLM uses **continuous batching**: on each step it combines every running request into one GPU pass. A cap of eight concurrent requests per replica limits that batch to eight. Short prompts with tiny outputs are mostly **prefill**, and eight short prefills leave most of the GPU unused. The rest wait in front of the cap, and that **queue time** is the 2.1 seconds.

**Little's law** makes it concrete (illustrative numbers):

- At a batch of eight, a request takes about 120 ms, so one replica serves 8 ÷ 0.12 = **67 requests a second**.
- If peak arrivals reach 80 a second per replica, the queue grows without limit until traffic falls. p99 becomes mostly waiting.
- At 64 concurrent, service time might rise to 200 ms, but throughput becomes 64 ÷ 0.2 = **320 a second**, and the queue disappears.

The 35% is also a misleading number. The classic utilisation metric (`DCGM_FI_DEV_GPU_UTIL`, the `nvidia-smi` figure) counts time when any kernel is running, not how much of the chip is busy. Profiling metrics such as `DCGM_FI_PROF_SM_ACTIVE` are closer (check the current DCGM docs and enable them in the exporter). Better still, measure the output you care about: **classifications a second per GPU at the latency objective**.

**How to prove it:** vLLM exposes `vllm:request_queue_time_seconds`, `vllm:num_requests_waiting` and `vllm:num_requests_running`. If requests wait outside vLLM (in a gateway semaphore), add a span for that queue too. At peak you'll see running pinned at eight, waiting climbing, and queue time making up most of p99.

**2. Production architectural fix**

1. **Find the knee with a load test, not a guess.** Replay production comments at stepped concurrency per replica: 8, 16, 32, 64, 128. Plot throughput against p99 end-to-end time, including queue. Pick the highest throughput where p99 stays under the objective with margin (illustrative: under 300 ms at 70% of the knee's throughput).
2. **Move the cap into the engine.** Remove the client-side limit of eight, and set vLLM's `--max-num-seqs` to the chosen concurrency. Keep a small admission queue in front with a timeout, so overload sheds load rather than building a queue.
3. **Tune for prefill.** vLLM's tuning guide says chunked prefill is on by default in V1, larger `--max-num-batched-tokens` values improve time to first token and throughput (it recommends above 8,192 for throughput), and smaller values favour inter-token latency. With tiny outputs, favour the larger setting. Watch `vllm:kv_cache_usage_perc` and preemptions; if preemptions appear, the batch is too big.
4. **Shrink the request.** Put the moderation policy prompt first and keep it identical, so prefix caching can reuse it. Constrain the output to a label with structured output, or switch to a fine-tuned classifier that returns one label in one pass.
5. **Size replicas from the knee.** Replicas = peak arrivals ÷ per-replica throughput at the chosen point × (1 + headroom). Illustrative: 2,000 a second ÷ 300 × 1.3 = 9 replicas.
6. **Scale on queue, not on GPU utilisation.** Use KEDA on `vllm:num_requests_waiting` or queue time, because GPU utilisation lags and misleads. Keep warm minimum replicas; GPU node start and model load take minutes.

| Measure | Why it decides |
|---|---|
| Classifications a second per GPU | The unit you buy |
| p99 queue time | Shows whether the cap or the GPU is the limit |
| p99 end-to-end time at peak | The objective |
| KV cache use and preemptions | The ceiling on batch size |

**3. Key trade-offs**

- **Bigger batches** raise throughput and each request's service time. Past the knee, p99 rises steeply.
- **Removing the cap** exposes the replica to bursts. The admission queue and timeout become your safety valve.
- **A dedicated classifier** is faster and cheaper but needs training data, evaluation and its own refresh cycle.

**Where this stops working:** if even the knee configuration can't meet the latency objective at a batch of one, the model is too big for the job. Then a smaller or distilled model, or a cheaper first-stage filter that sends only borderline comments to the large model, beats any batching.

**Edge cases and exceptions:**

- **A long-comment burst.** A few very long comments (pasted spam) inflate prefill and stall the batch for everyone. Truncate or route over-length inputs to a separate lane.
- **Averages hide the peak.** A 35% daily average can coexist with saturation for the 20 minutes after a viral post. Load-test at peak minute rates, not hourly averages.
- **Raising concurrency changes the error mix.** Out-of-memory or preemption shows up as latency spikes, not errors. Alert on preemption counts after each tuning change.

#### Follow-up question and quick answer

> **Follow-up:** Why not split each GPU into MIG slices and run more small replicas?
>
> **Quick answer:** Slicing helps when one replica can't use a whole GPU even at its best batch size. Here the problem is an artificial cap. Remove it first, find the knee, and consider MIG only if a full GPU still sits underused at the latency objective.

> 🔗 **Go deeper:** [Q68. New Year upload backlog on a fixed GPU farm](#perf-m02/h-q68-new-year-upload-backlog-on-a-fixed-gpu-farm) · [Q121. Feed ranking GPUs take 12 minutes to join](#perf-m03/h-q121-feed-ranking-gpus-take-12-minutes-to-join)

### Q282. Fifteen-hundred-token dispute summaries take 30 seconds

> **Scenario.** A card issuer's dispute-handling assistant writes a 1,500-token case summary for each chargeback, and agents wait about 30 seconds for it. The team wants a faster, more expensive model. Input prompts are 6,000 tokens, time to first token is 900 ms, and generation runs at about 50 tokens a second. What does that arithmetic tell you about where the time goes, and how do output structure, length limits, streaming and model choice each change the wait?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** dispute agents wait half a minute for the AI to write each case summary, and the team assumes a pricier model will be quicker. But nearly all the wait is the model writing a long summary, word by word. Asking for a shorter, better-organised summary helps far more than paying more.

**The everyday analogy:** a manager dictates a four-page memo to a typist who types at a steady pace, and staff wait for the whole memo before reading. Hiring a more prestigious typist doesn't help if they type at the same speed. A one-page memo, handed over a paragraph at a time, does. Where the analogy breaks: a language model can be asked to write three short sections at once on three "typewriters", which a single typist can't.

#### Architectural answer

**1. Root cause / core challenge**

Split the wait into its two phases:

- **Prefill:** reading 6,000 input tokens, already inside the 900 ms time to first token.
- **Decode:** 1,500 output tokens ÷ 50 tokens a second = **30 seconds**.
- Total: 0.9 + 30 = **30.9 seconds**. Decode is 97% of the wait.

So the wait is set by **output length ÷ decode speed**. Input length barely matters, and "more expensive" isn't "faster": larger, more capable models often decode **more slowly**. If the candidate model is a reasoning model, it also generates hidden reasoning tokens before the visible summary, which can make the wait longer.

**How to prove it:** log time to first token, output tokens, total time and any reasoning tokens per call. Plot total time against output tokens; the points fall on a line with slope 1 ÷ 50 seconds per token. Then ask the agents which parts of the summary they read before deciding.

**2. Production architectural fix**

Each lever, with its effect (illustrative where marked):

| Lever | Change | Wait until a usable summary |
|---|---|---|
| Today | 1,500 tokens at 50 a second | about 31 s |
| Structured output | Fixed fields: reason code, timeline, evidence, recommendation, about 350 tokens | about 8 s |
| Streaming, decision first | Recommendation and reason code in the first 60 tokens | first useful line in about 2 s |
| Parallel sections | Three calls of about 120 tokens each | about 3.4 s |
| Faster small model | 350 tokens at 150 a second (illustrative) | about 3.2 s |
| Pre-generate on arrival | Summary built when the chargeback arrives | about 0 s |

1. **Pre-generate first.** A chargeback sits in a queue before an agent opens it. Generate the summary from the arrival event and store it; the agent's wait disappears, and the 30 seconds runs while nobody is waiting. Regenerate only when new evidence arrives.
2. **Shrink the output with a schema.** Define the fields agents use and a length limit per field. Structured output keeps the shape stable, and a hard output cap stops a runaway summary. Check the parameter name for your API and model (for example, `max_completion_tokens` on reasoning models, which also counts reasoning tokens).
3. **Stream in decision order.** Recommendation and reason code first, evidence after. The agent starts acting while the rest arrives.
4. **Parallelise independent sections.** Timeline, evidence and recommendation can be three calls on the same 6,000-token context. Keep the shared context as an identical prefix so prompt caching cuts the repeated input cost and prefill time.
5. **Choose the model last, on evidence.** Run the dispute evaluation set (correct reason code, no invented facts, regulator-relevant dates) across two or three models, and compare quality and decode speed. Set reasoning effort to the lowest level that passes.
6. **If you need a latency promise on live calls,** compare priority processing or provisioned throughput, which Learn lists with defined latency targets, against the cheaper fixes above.

**3. Key trade-offs**

- **Pre-generation** spends tokens on cases that may be withdrawn or never opened. It is usually cheap next to agent time, but measure it.
- **Parallel sections** multiply input tokens by three unless the prefix is cached, and they can contradict each other. Add a short consistency check.
- **Shorter summaries** can drop the one detail an auditor wants later. Keep full evidence links in the record, not in the summary.

**Where this stops working:** if agents genuinely need a long narrative, for example for a scheme arbitration filing, decode time can't be cut much. Then pre-generation and streaming are the only real levers.

**Edge cases and exceptions:**

- **The output cap cuts the recommendation off.** If the cap hits during reasoning or before the last field, the agent gets half a summary. Put the decision field first, and treat `finish_reason` "length" as a failure to retry, not a result.
- **New evidence arrives after pre-generation.** The stored summary is stale and still looks authoritative. Version summaries by evidence set, and regenerate on every new document.
- **Queues at month-end.** At peak, decode speed on shared capacity can fall below 50 tokens a second. Measure decode rate at peak before promising agents a number.

#### Follow-up question and quick answer

> **Follow-up:** The vendor's faster model decodes at 120 tokens a second but costs four times more per token. Is it worth it?
>
> **Quick answer:** Only after the cheaper levers. With pre-generation the agent waits zero seconds either way, so the faster model buys nothing. For live, unqueued cases, 350 tokens at 50 a second is about 8 seconds and at 120 about 4; price those 4 seconds against agent time and the eval results.

> 🔗 **Go deeper:** [Q302. Reasoning tokens consume the summary cap](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap) · [Latency engineering, briefly](#llmops-finops/h-latency-engineering-briefly)

### Q283. Semantic cache hits wrong product at 0.85

> **Scenario.** An electronics retailer's shopping assistant receives 400,000 product questions a day, most of them variations of about 2,000 questions. A semantic cache in front of the model returns almost no hits at a 0.95 similarity threshold. At 0.85 the hit rate is 38%, but some answers describe the wrong model of a similar product or quote yesterday's price. How do you design the cache key and scope, choose the threshold, and invalidate entries when price or stock changes?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the shopping assistant saves answers and reuses them for similar questions. If it only reuses near-identical questions, it hardly ever saves anything. If it is more relaxed, it starts answering questions about one laptop with facts about another, or quoting an old price. The fix is to decide which product a question is about before looking for a similar question.

**The everyday analogy:** a pharmacist who keeps laminated answer cards for common questions. Matching on how a question sounds, "is the 500 mg one safe with coffee?" gets the card for the 250 mg tablet, and a card with a price printed on it is wrong the day the price changes. A good pharmacist files cards by product and strength, and reads the price off today's till. Where the analogy breaks: the pharmacist understands that 250 and 500 differ; an embedding often doesn't, which is exactly the problem.

#### Architectural answer

**1. Root cause / core challenge**

Three separate faults are tangled together:

- **Embeddings blur entities.** "Battery life of the X200?" and "battery life of the X300?" are almost identical in meaning, so their similarity is very high. One threshold can't both group paraphrases and separate model numbers.
- **The cache stores volatile facts.** A cached answer that says "now 499" is wrong the moment the price changes, whatever the similarity.
- **The threshold is a single global number,** tuned on hit rate, not on wrong answers.

Know your tool's scale too. In API Management's `llm-semantic-cache-lookup`, `score-threshold` runs from 0.0 to 1.0 and **lower values require higher similarity**. Learn suggests starting around 0.05 and warns that values above 0.2 may cause mismatches. A "0.85" setting means very different things in different caches.

**Worked example:** 400,000 questions a day at a 38% hit rate is **152,000 cached answers a day**. If 1% of hits describe the wrong product, that is 1,520 wrong answers a day: wrong specifications, returns and complaints.

**How to prove it:** sample 1,000 hits, label each as correct or wrong, and break wrong ones down by cause: different entity, stale price or stock, or genuinely different intent.

**2. Production architectural fix**

1. **Resolve the entity before the cache.** Extract the SKU or model from the question and page context (the product page the user is on, a catalogue lookup on model numbers). Make it part of the cache's **partition key**, with locale and catalogue content version: in APIM, `vary-by` elements are concatenated into the partition. Similarity then searches only within one product's questions.
2. **Cache templates, not facts that change.** Store answers with placeholders for price, stock and delivery date, and fill them at response time from the live pricing and stock services. Price changes then need no invalidation at all.
3. **Version the stable content.** Put a hash of the product's specification content in the key. When specifications change, new questions miss and old entries age out by TTL. No delete job is needed.
4. **Map to canonical intents.** With about 2,000 recurring questions, classify each into a canonical intent (battery life, compatibility, warranty). Key on intent + SKU, and precompute answers for the top intents of the top SKUs before peak.
5. **Choose the threshold from labelled pairs.** Build a set of question pairs labelled same answer or different answer, within an entity partition. Pick the loosest threshold that keeps **precision** above your target (illustrative: 99.5%), then read off the hit rate. Add a margin rule: serve a hit only if the best match beats the second best by a set gap.
6. **Scope by user where answers are personal.** Anything involving the customer's orders or account is never shared across users.
7. **Guardrail.** Sample hits daily into a review queue, and alert when the wrong-answer rate passes the target.

Expected effect (illustrative): within entity partitions a looser threshold is safe, so the hit rate can rise above 38% while wrong-product answers fall towards zero.

**3. Key trade-offs**

- **Entity extraction** adds a step and can fail. When no product is resolved, skip the cache rather than guess.
- **Live placeholders** add a pricing and stock call to every cached answer, but those reads are cheap and must be fresh anyway.
- **Content-versioned keys** throw away valid entries on trivial specification edits. Hash only fields that answers use.

**Where this stops working:** if most questions compare products or are open-ended ("best laptop for video editing under 1,000"), no single entity key fits and hits fall. Then prompt caching and a cheaper model do more for cost than a semantic cache.

**Edge cases and exceptions:**

- **Two products in one question.** "Is the X200 charger compatible with the X300?" Key on the sorted pair of SKUs, or bypass the cache for multi-entity questions.
- **A recall or safety notice.** A cached "yes, safe to use" must die at once, not at TTL. Keep a per-SKU kill switch that bumps the key version immediately.
- **Locale changes the answer.** Warranty terms and plug types differ by country. Locale belongs in the partition key, not just in the prompt.

#### Follow-up question and quick answer

> **Follow-up:** Product managers want the cache to answer "is it in stock near me?" too. Should it?
>
> **Quick answer:** Cache the wording, never the fact. The template says "it's available at" and the store list comes from the live stock service at response time, scoped by location. Stock is the most volatile thing the assistant says.

> 🔗 **Go deeper:** [Semantic caching: reusing answers, carefully](#rag-multimodal-latency/h-semantic-caching-reusing-answers-carefully) · [Choosing the threshold from labelled pairs](#llmops-finops/h-choosing-the-threshold-from-labelled-pairs) · [Q329. Semantic cache outlives a rule change](#sa-m07/h-q329-semantic-cache-outlives-a-rule-change)

### Q284. Forty-six AI apps with stranded provisioned throughput

> **Scenario.** A banking group runs 46 generative AI use cases, each with its own Azure OpenAI deployments across nine subscriptions. Some provisioned deployments average 15% utilisation, while other teams' Standard deployments throttle at month-end. Each business line guards its own capacity. How do you pool capacity behind a shared AI gateway with priorities and chargeback, what latency and risk does that gateway add, and how do you show each business line it will not lose capacity at its own peak?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank has paid for reserved AI capacity that sits mostly idle in some teams, while other teams' apps fail at month-end for lack of capacity. Each business line holds on to what it bought, because it fears losing it when it matters. Sharing would fix both problems, but only if every team can trust that its own busy days are protected.

**The everyday analogy:** office meeting rooms permanently booked by departments. Finance's room is empty most days while sales queue in the corridor at quarter-end. A central booking desk that guarantees each department its room at its own busy times, and lends the room out otherwise, fixes both. Where the analogy breaks: a meeting room is either free or not, while AI capacity is shared token by token, so "my room" becomes "my guaranteed share per minute".

#### Architectural answer

**1. Root cause / core challenge**

Capacity is fragmented by ownership, not by need. Provisioned deployments bill per PTU per hour whether used or not, and Learn says spillover only reaches a Standard deployment of the same model **in the same resource**. So 15%-utilised PTUs in one subscription can't absorb another team's month-end overflow.

Pooling wins because peaks don't coincide. **Worked example (illustrative):** the sum of each business line's own peak is 10,000 normalised units, but the group's combined peak is 5,500, because payments peak at month-end, cards on Mondays and wealth at market open. Sizing the pool for 5,500 plus 15% headroom is 6,300: **37% less capacity** than today's sum, with no line below its own peak.

**How to prove it:** pull per-minute token metrics for every deployment for three months and build two curves: the sum of individual peaks, and the peak of the sum. The gap is the money. Add 429 counts by deployment to show who throttles and when.

**2. Production architectural fix**

1. **Put the gateway in front first, without pooling.** API Management as the AI gateway, one API per model family, one product or subscription per use case. Emit token metrics per use case with `llm-emit-token-metric`. Two months of telemetry builds trust before anyone gives anything up.
2. **Pool capacity in a platform subscription per data zone.** Move provisioned capacity to shared Foundry resources, with Standard deployments of the same model and version beside them for spillover.
3. **Route by priority with backend pools.** A pool holds up to 30 backends, with priority groups and weights inside each group. Learn: lower-priority groups get traffic only when every higher-priority backend's circuit breaker has tripped. Use a breaker rule on 429 and 5xx with `acceptRetryAfter`.
4. **Give each line a guaranteed floor.** Each business line has a token-per-minute entitlement equal to its measured month-end p95 demand (illustrative), enforced with `llm-token-limit` keyed by business line. Critical lines are routed to the provisioned pool first; best-effort and batch work goes to Standard-only pools or global batch.
5. **Charge back in two parts.** The floor is charged as a fixed share of pooled provisioned cost, whether used or not, as today. Use above the floor is charged at Standard-equivalent rates. Idle pool cost is shared pro rata to floors, so nobody pays for capacity they didn't reserve.
6. **Govern.** An AI platform board (platform owner, business-line technology leads, risk and finance) approves floors quarterly from telemetry. Reservations move to the pool as each line's existing term expires.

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

*Critical work drains the pool first; batch never shares the live lane.*

**What the gateway adds:**

- **Latency:** an extra hop and policy execution. Measure it with a canary (gateway versus direct) at p50 and p99; it should be small next to model time, but prove it.
- **Single point of failure:** use zone-redundant, multi-region gateways per data zone, and document a break-glass direct path for critical apps.
- **Approximate enforcement:** Learn says token limits are tracked per gateway instance and per region and not aggregated, and that load balancing and breakers are approximate across instances. Floors are soft at the edges.
- **Residency:** pools must stay within each data zone a contract allows.

**Showing a line it won't lose capacity:** replay last month-end's traffic for all lines through the pooled design in a test environment, and publish each line's served tokens, 429 rate and latency against its floor. Then run the first live month-end with a rollback switch to the old deployments.

**3. Key trade-offs**

- **Floors at p95** leave less to share than floors at average. Start generous and tighten with data.
- **A central platform team** becomes a dependency for every AI release. Give teams self-service onboarding and a published SLO.
- **Pooling across nine subscriptions** changes cost centres. Finance must agree the allocation model before the first invoice.

**Where this stops working:** if business lines peak together, the peak of the sum approaches the sum of peaks and pooling saves little. Then the levers are demand-side: caching, smaller models and moving work to batch.

**Edge cases and exceptions:**

- **A retry storm from one app.** A bug that retries every 429 can eat the shared pool. Per-line token limits contain it, but alert on retries per line too.
- **One line needs a different model version.** A pool must run one model and version, or answers vary by backend. Give that line its own small pool until it upgrades.
- **A large `Retry-After` value.** Learn warns Azure OpenAI can return a very long one; with `acceptRetryAfter`, a breaker can stay open that long. Cap the trip duration or alert when a backend stays out.

#### Follow-up question and quick answer

> **Follow-up:** The payments line says its regulator requires dedicated capacity it controls. What do you offer?
>
> **Quick answer:** A dedicated provisioned deployment in the platform subscription, reserved for payments and routed only to it, with the same gateway, telemetry and chargeback. It keeps control and isolation, and the bank still gets one inventory, one set of guardrails and the option to lend capacity later.

> 🔗 **Go deeper:** [APIM backend pools, circuit breakers and PTU spillover](#rag-multimodal-latency/h-apim-backend-pools-circuit-breakers-and-ptu-spillover) · [Q315. Retry-After keeps the PTU backend tripped](#sa-m07/h-q315-retry-after-keeps-the-ptu-backend-tripped)

### Q285. Three thousand GPUs at 31 percent utilisation

> **Scenario.** A social media group runs 3,000 GPUs for feed ranking, recommendation embeddings and generative features across its own data centres and two clouds. Average utilisation is 31%, each product team owns a dedicated pool, and the GPU bill now exceeds the rest of compute combined. How do you consolidate onto a shared inference platform, decide where GPU partitioning, spot capacity for batch embeddings or cheaper models fit, and which unit cost, such as cost per thousand inferences at the latency target, do you govern by?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the company owns 3,000 very expensive chips for its AI features, and on average they do useful work less than a third of the time. Every product team has its own private set sized for its busiest hour. Sharing them, filling the quiet hours with work that can wait, and using smaller models where they're good enough could cut the bill sharply.

**The everyday analogy:** a hospital where every ward owns its own MRI scanner. Each ward sized its scanner for its busiest day, so most scanners sit idle. A shared imaging department with emergency priority, booked outpatient slots and overnight routine scans uses half as many machines. Where the analogy breaks: patients can travel between wards, but some AI work can't move freely between data centres and clouds, because its data and latency budget pin it in place.

#### Architectural answer

**1. Root cause / core challenge**

Dedicated pools are each sized for their own peak plus headroom, so idle time is multiplied by the number of teams. At 31%, the fleet does **3,000 × 0.31 = 930 GPUs' worth** of work on average.

The workloads have different shapes, and that is the opportunity:

| Workload | Latency need | Shape | Interruptible |
|---|---|---|---|
| Feed ranking | Tight, tens of milliseconds | Diurnal, follows users | No |
| Generative features | Seconds | Diurnal, bursty | No |
| Batch embeddings | Hours | Movable | Yes, with checkpoints |

**Worked example (illustrative):** if the combined online peak needs 1,400 GPUs with 20% headroom (1,680), and batch embeddings fill the troughs instead of owning a pool, the fleet falls from 3,000 to about **1,700 to 1,900**, before any model change.

Also check how "utilisation" is measured. A time-based GPU-busy metric can read high while the chip does little work, and low when a fast model idles. Govern on delivered work, not on busy time.

**How to prove it:** per pool, collect hourly GPU busy time, requests or tokens served, and latency against target for three months. Stack the pools' demand curves; the gap between the sum of pool sizes and the peak of the combined curve is the consolidation prize.

**2. Production architectural fix**

1. **Build one inference platform per location type.** Kubernetes with a standard serving stack (such as vLLM or Triton), common autoscaling, model registry and telemetry. Run it in the data centres and both clouds, and have teams deploy models, not clusters.
2. **Three service classes with clear contracts:**
   - **Guaranteed:** ranking and live generative features. Reserved capacity, priority scheduling, never pre-empted.
   - **Burstable:** internal and experimental features. Shares the guaranteed pool's slack and can be squeezed.
   - **Pre-emptible:** batch embeddings and backfills. Run in troughs and on spot or Spot capacity, with checkpointing, and are evicted first.
3. **Partition GPUs where one model can't fill one.** On AKS, multi-instance GPU splits supported NVIDIA GPUs into up to seven isolated instances; on an A100 80 GB, `MIG1g` gives seven. Learn notes the profile can't be changed after the node pool is created, and the managed MIG profile path is in preview (Nov 2026). Use MIG for small embedding and classifier models, and whole GPUs for large ones.
4. **Make models cheaper before buying hardware.** Distil ranking models, quantise where quality holds, and route generative requests through a cascade (small model first, large model only when needed). Each change has to pass the product's offline and online quality gates.
5. **Place work by data gravity and latency.** Ranking runs next to the feature store and users. Batch embeddings go wherever capacity is cheapest that week, including the other cloud's spot market, if moving the data costs less than the saving.
6. **Govern by a unit cost.** Cost per 1,000 inferences **meeting the latency target**, per model class:
   - Numerator: fully loaded GPU cost (amortised hardware, power and space, or cloud rates, plus the platform team's share), including idle.
   - Denominator: inferences served within the SLO; misses don't count.
   - For generative models, also track cost per 1,000 output tokens.

**Who decides and how you measure:** a platform council of the inference platform owner, product engineering leads and finance. Product teams buy capacity in the guaranteed class through quarterly plans and pay pre-emptible work by use. Success means unit cost per class falling quarter on quarter, fleet-delivered work per GPU rising, and SLO attainment held or improved. A phased rollout goes batch embeddings first (lowest risk, biggest idle filler), then generative features, then ranking.

**3. Key trade-offs**

- **Shared pools** bring noisy neighbours. Priority classes and per-team quotas are mandatory, not optional.
- **Spot capacity** saves money but turns deadlines into probabilities. Keep a dedicated floor for embedding jobs that gate a product launch.
- **MIG layouts are fixed per node pool,** so a model mix change means new pools. Keep a few standard layouts, not one per team.
- **One platform across three environments** needs a team that can run it. Underfund it, and teams will rebuild private pools.

**Where this stops working:** if the ranking workload alone is most of the fleet and runs flat all day, pooling saves little. Then model efficiency and hardware generation decide cost, not scheduling.

**Edge cases and exceptions:**

- **Model load time defeats sharing.** A model that takes 10 minutes to load can't borrow capacity for a 5-minute burst. Keep hot models warm on reserved capacity, and share only what can start fast.
- **Spot evictions arrive together.** A regional capacity squeeze evicts many nodes at once, often when online demand is also high. Never let the guaranteed class depend on spot.
- **The unit cost improves while users suffer.** Squeezing more inferences per GPU can raise p99 just under the target everywhere. Track SLO margin, not just attainment.

#### Follow-up question and quick answer

> **Follow-up:** A product lead refuses to join the platform because their pool "is always available". What do you offer?
>
> **Quick answer:** The guaranteed class: reserved capacity at least equal to their measured peak, never pre-empted, with a published SLO and their unit cost shown beside today's. They lose nothing at peak and stop paying for their own idle; their troughs fund batch work instead.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Q250. Twenty-five bank clusters at 28 percent utilisation](#perf-m05/h-q250-twenty-five-bank-clusters-at-28-percent-utilisation)

### Q286. Self-host a small model or rent a large one

> **Scenario.** A retail group's shopping assistant handles 30 million conversations a month on a managed large model, with p95 response time of 4 seconds and a cost per conversation that finance calls unsustainable. A team proposes a fine-tuned small open-weight model on its own GPUs, which they claim is three times faster and a fifth of the cost. How do you build a fair total cost and latency comparison, including quality, peak capacity, operations and model refresh, and what result would make you keep the managed model?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the shopping assistant runs on a large AI model rented by usage, and finance says each conversation costs too much. A team says a small model on the group's own hardware would be three times quicker and five times cheaper. That claim may be true in a test lab and false on a busy Saturday, so the comparison has to include everything the real service needs.

**The everyday analogy:** a restaurant chain deciding whether to cook in its own central kitchen or keep ordering from a caterer. The kitchen looks cheaper per meal when you cost one busy lunch, but it also needs chefs on the quiet days, a backup kitchen, menu changes every season and someone to fix the ovens. Where the analogy breaks: the caterer's prices fall every year as models get cheaper, so the comparison has a shelf life.

#### Architectural answer

**1. Root cause / core challenge**

The team's claim was almost certainly measured at **benchmark saturation**: a full GPU, a steady load, one region and today's model. Production differs in four ways, and each moves the numbers:

- **Utilisation.** Self-hosted cost per conversation scales with 1 ÷ utilisation. Sized for peak, average utilisation is often 30 to 40% (illustrative).
- **Redundancy.** A second region or zone, plus N+1 headroom.
- **People and process.** On-call, platform upgrades, security patching, evaluation, safety filtering and observability.
- **Refresh.** Re-fine-tuning as catalogue, policies and base models change.

**Worked example (illustrative):**

- 30 million conversations a month is about 1 million a day. If the peak hour carries 10% of the day, that is 100,000 an hour, or **28 conversations a second**, and the fleet is sized for that.
- Claimed cost at saturation: 0.2 of managed. At 35% average utilisation: 0.2 ÷ 0.35 = **0.57**.
- Second region and N+1 (× 1.3): **0.74**.
- Platform team, evaluation and refresh add a fixed cost, which at this volume might add 0.1: about **0.85 of managed**.

At 0.85 the decision is no longer about cost. It is about quality, latency at peak and risk.

**2. Production architectural fix**

Build the comparison as a governed bake-off, not a debate.

1. **Compare a two-by-two, not one pair.** Model size × hosting: large managed, small managed, small self-hosted, and optionally large self-hosted. A small **managed** model often captures most of the saving without the operations burden, and that option usually goes unasked.
2. **Fix the quality bar first.** Use one evaluation set built from real conversations, scored on task success (correct product, correct policy answer), groundedness, safety and escalation to a human. Include the long tail, not just the top intents. A model that escalates 3% more conversations may cost more in agent time than it saves in tokens.
3. **Measure latency where it hurts.** Replay a peak-hour trace at peak concurrency against each option, with streaming. Report time to first token and p95 full response; "three times faster" at one user means nothing at 28 conversations a second.
4. **Cost the whole service for 12 months:**

| Cost line | Managed | Self-hosted |
|---|---|---|
| Inference | Tokens × rate, net of caching | GPUs sized for peak, at measured utilisation |
| Resilience | In the service | Second region, N+1 |
| People | Integration and evaluation | Plus on-call, upgrades, security |
| Model refresh | Version upgrades and re-evaluation | Re-fine-tuning, re-evaluation, rollout |
| Exit and risk | Price and version changes | Hardware lifecycle, stranded capacity |

5. **Run it live.** Shadow 5% of traffic to the best challenger for two weeks, then A/B on conversion, resolution and escalation.

**Who decides and how you measure:** an architecture and investment forum (product owner, platform lead, finance and risk) decides on cost per **resolved** conversation at the p95 latency target, with quality at or above parity.

**What keeps the managed model:**

- Total cost of self-hosting at or above about 0.8 of managed after risk adjustment (illustrative threshold).
- Quality below parity on the long tail, or escalation rate up.
- p95 at peak no better than managed once real concurrency is applied.
- Volume too spiky to keep owned GPUs busy.

Often the best answer is a **router**: the small model handles the top intents it passes at parity; the large managed model takes the rest.

**3. Key trade-offs**

- **Self-hosting** buys control of latency, data and model behaviour, and costs an always-on platform team.
- **Managed** follows price drops and model upgrades for free, but changes versions on the provider's schedule.
- **A router** captures savings from both but adds a classifier, two evaluation tracks and two failure modes.

**Where this stops working:** at much higher volume, or with steady traffic that keeps owned GPUs above about 70% busy, self-hosting's fixed costs spread thin and it can win clearly. Rerun the comparison when volume, model prices or traffic shape change materially.

**Edge cases and exceptions:**

- **The fine-tune overfits last season.** A model tuned on summer questions fails on holiday returns policy. Test on held-out recent traffic and budget a refresh before each peak season.
- **Peak arrives before capacity does.** GPU lead times can be months, and a launch can outgrow the fleet. Keep a managed fallback route configured and tested.
- **Price drops mid-project.** A managed price cut can erase the business case before go-live. Put a review point in the plan and re-price both options.

#### Follow-up question and quick answer

> **Follow-up:** The team says the small model's quality is "the same" based on 200 sample conversations they graded. Is that enough?
>
> **Quick answer:** No. Two hundred samples can't detect a two-point drop in resolution rate with confidence, and they're likely the easy top intents. Use a stratified evaluation set of thousands, including the long tail, plus a live A/B on resolution and escalation before deciding.

> 🔗 **Go deeper:** [Unit economics: cost per conversation and per resolved ticket](#llmops-finops/h-unit-economics-cost-per-conversation-and-per-resolved-ticket) · [Model routing and cascading](#llmops-finops/h-model-routing-and-cascading)

### Q287. EU data-zone deployments raise assistant latency

> **Scenario.** A European group with banking and retail divisions must keep customer prompts processed within the EU, so its assistants move from Global Standard to Data Zone Standard deployments. Afterwards p95 latency rises from 2.4 to 3.9 seconds and 429s appear at the 11:00 and 20:00 peaks. Twelve applications are affected, and the business wants the old performance back. How do you restore throughput within the data boundary, through provisioned capacity, regional spread or workload shaping, and how do you present the trade-off to the risk committee?

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** to keep customer prompts inside the EU, the group's AI assistants moved to a different deployment type. They now answer more slowly, and at the two busiest times of day some customers get an error instead of an answer. Twelve products feel it at once.

**The everyday analogy:** a hotel concierge used to book cars from any firm in the country. A new rule allows only firms licensed in this city, and at checkout time every concierge in the city calls the same few firms. The fix is to reserve cars in advance for the guests who matter most and move the airport runs to quieter hours. Where the analogy breaks: the "city" is the whole EU zone, so opening booking desks in more EU regions may not buy any more cars.

#### Architectural answer

**1. Root cause / core challenge**

The move shrank the pool, not the model. Learn says Global Standard routes to any Azure region with the model and has the highest default quota. Data Zone Standard routes only inside the Microsoft-defined zone, here the EU Data Boundary. Three effects follow:

- **Correlated peaks.** At 11:00 and 20:00 every EU workload is busy together. A global pool absorbed peaks in regions that were asleep; the zone pool can't.
- **Quota binds.** The 429s mean the apps hit tokens-per-minute (TPM) or requests-per-minute limits. Learn says Data Zone Standard quota is shared per model and version per data zone, and quota is moving to subscription-level pools, model by model, since May 2026 (check the current docs). Twelve apps draw on one pot.
- **Usage tiers.** Learn says that above a tenant's monthly usage tier, Standard-type latency "may be more than two times higher". The rise from 2.4 to 3.9 seconds is 1.6 times, which fits.

One lever is closed. Priority processing works on Data Zone Standard only in the US zone; Learn lists EU Data Zone Standard as unsupported.

**How to prove it:** split the Azure OpenAI request and latency metrics by deployment and status code, and plot TPM per app against quota at the two peaks. Compare latency at equal output length, so longer answers don't masquerade as a slower platform.

**2. Production architectural fix**

1. **Stop the self-inflicted part.** Put the twelve apps behind one API Management AI gateway with an `llm-token-limit` per app. Make clients honour `Retry-After` with jitter; synchronised retries turn a 5% overload into a 429 storm.
2. **Reserve the base, rent the burst.** Buy **Data Zone Provisioned** throughput (PTUs), which Learn says gives lower latency variance, for the steady customer-facing load. Enable **spillover** to a Data Zone Standard deployment in the same resource, as Learn recommends, so PTU 429s are retried on pay-as-you-go automatically. Size PTUs near the p90 of peak-minute TPM, not the absolute peak.
3. **Order the backends.** Use a priority-based API Management backend pool, PTU first, with a circuit breaker that honours `Retry-After`. Before adding resources in more EU regions for "regional spread", confirm they add quota; if quota is pooled per zone per subscription, they add resilience, not capacity.
4. **Shape the workload.** Move work no customer is waiting for, such as call summaries and evaluation runs, to **Data Zone Batch** (50% cheaper, 24-hour target). Shift internal jobs off the peaks, cap `max_tokens` per use case, and send classification prompts to a smaller model.
5. **Guardrail.** Deny the `GlobalStandard` SKU with Azure Policy in regulated subscriptions. Alert on 429 rate per app and on PTU utilisation above 90% at peak.

```mermaid
flowchart LR
  apps["Twelve assistant apps"] --> gw["API Management<br/>token limit per app"]
  gw --> ptu["Data Zone Provisioned<br/>base load"]
  ptu -- "429 spills over" --> dzs["Data Zone Standard<br/>burst"]
  gw --> batch["Data Zone Batch<br/>summaries, evaluations"]
```

**Presenting it to the risk committee.** Frame it as one boundary and three ways to pay for speed inside it, using the table below; none moves data out of the zone. The committee confirms the boundary. The AI platform owner decides capacity within it, and FinOps reports cost per thousand conversations next to each app's p95 monthly.

**3. Key trade-offs**

| Option | Latency and 429s | Cost | Risk |
|---|---|---|---|
| Data Zone Provisioned plus spillover | Lowest variance for the base load | Reserved PTUs, paid when idle | Wrong sizing strands money |
| More Data Zone Standard quota | Helps 429s; variance stays | Pay per token | Quota can tighten again |
| Workload shaping and Batch | Frees peak capacity | Cheaper | Some outputs arrive hours later |
| Back to Global Standard | Old performance | Cheapest | Breaches the data boundary; not an option |

**Where this stops working:** if the peak-to-base ratio is very high, for example four times the base for two hours a day, PTUs sized for the base leave most of the peak on spillover. The spillover lands in the same constrained zone pool. At that point the levers are smaller models and fewer tokens per answer, not more capacity.

**Edge cases and exceptions:**

- **The EU zone may include EFTA countries.** Learn says it follows the EU Data Boundary, which can include Norway and Switzerland, and regions can be added without notice. If a regulator means "EU member states only", have legal confirm the fit before you buy PTUs.
- **Spillover isn't free.** The service tries the provisioned deployment first, which can add latency to spilled requests, and long-context requests rejected with a 400 spill too.
- **A noisy neighbour in your own tenant.** Usage tiers count tokens across every subscription in the tenant. A batch experiment in another division can push the tenant over its tier and slow every assistant. Put batch work on Batch deployments; Learn says usage tiers don't apply to Global Batch (check the current docs for Data Zone Batch).

#### Follow-up question and quick answer

> **Follow-up:** Product asks to send prompts with no customer data to Global Standard to get the speed back. Do you agree?
>
> **Quick answer:** Only for system-generated content, such as synthetic test traffic. Free-text customer prompts can contain personal data whatever the app intends, and a classifier deciding "no customer data" becomes a control the risk committee must own and audit. Keep customer-facing traffic in the zone and fix capacity there.

> 🔗 **Go deeper:** [Q284. Forty-six AI apps with stranded provisioned throughput](#perf-m06/h-q284-forty-six-ai-apps-with-stranded-provisioned-throughput) · [Part 5: Provisioned vs pay-as-you-go, the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even) · [Unit economics: cost per conversation and per resolved ticket](#llmops-finops/h-unit-economics-cost-per-conversation-and-per-resolved-ticket)

> **Mini-challenge:** A bank's mortgage assistant takes 700 ms to its first token, then writes 600-token answers at 40 tokens a second. A policy check then runs on the whole answer for 1.2 s before anything is shown. A vendor pitches a model with a 350 ms time to first token, decoding at 35 tokens a second, and promises customers will "see answers twice as fast". Predict the real effect, and say what you would change instead.

<details><summary>Answer</summary>

Split the wait. Today: 0.7 s to the first token, plus 600 ÷ 40 = 15 s of decode, plus the 1.2 s check, so the customer sees nothing for **16.9 s**. Decode is 89% of it ([Q282](#perf-m06/h-q282-fifteen-hundred-token-dispute-summaries-take-30-seconds)). The new model: 0.35 + 600 ÷ 35 (about 17.1 s) + 1.2 ≈ **18.7 s**. Halving time to first token saves 0.35 s; the slower decode costs 2.1 s. The pitch is about 11% **slower**.

The real levers are output length and when text is released ([Q279](#perf-m06/h-q279-compliance-check-holds-back-the-first-token)). Cap answers with a structured format at, say, 250 tokens (illustrative): 0.7 + 6.25 + 1.2 ≈ 8.2 s. Then stream and check sentence by sentence: if the first 30-token sentence takes 0.75 s and a per-sentence check 0.3 s (both illustrative), the first words appear after about 1.8 s. Keep the whole-answer check only for intents, such as suitability advice, that genuinely need it.

</details>

## Web and mobile front-end performance (Q288–Q295)

### Q288. Client-rendered listing pages miss LCP at 4.1 seconds

> **Scenario.** A fashion retailer's product listing pages are a client-rendered single-page app. Field data shows a p75 Largest Contentful Paint of 4.1 seconds on mobile, against the 2.5-second "good" threshold, because the hero image is requested only after 1.4 MB of JavaScript has loaded and run. The team proposes server-side rendering, but peak traffic is 20 times normal and rendering servers would need to scale with it. What moves LCP below 2.5 seconds, and how do you weigh SSR, streaming, static generation and edge caching against server cost at peak?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** on phones, the main product image on the listing page takes about four seconds to appear. That is well past the point where shoppers start leaving. The image waits for a large bundle of code to download and run first, and the obvious fix, building pages on servers, looks expensive on sale days.

**The everyday analogy:** a museum keeps its star painting in the dark until each visitor has collected a thick audio-guide booklet at the door and finished reading it. Lighting the painting as soon as the visitor walks in costs nothing extra. Printing a fresh booklet for every visitor would be expensive, but nobody needs a personal booklet for a painting everyone sees the same way. Where the analogy breaks: a listing page isn't quite the same for everyone, because prices, stock and ranking change during the day, so the "printed" copy needs a short shelf life.

#### Architectural answer

**1. Root cause / core challenge**

web.dev splits LCP into four parts: time to first byte, **resource load delay**, resource load duration and element render delay. It says resource load delay should be close to zero. Here it is most of the 4.1 seconds, because the browser cannot discover the hero image until JavaScript builds the page.

An illustrative budget for a mid-range phone on a slow 4G link:

| Part | Today | After the fix |
|---|---|---|
| TTFB | 0.4 s | 0.3 s from the edge cache |
| Resource load delay | 2.6 s: download, parse and run 1.4 MB, then fetch data | about 0.1 s: image found in the HTML |
| Load duration | 0.8 s | 0.6 s with a right-sized image |
| Render delay | 0.3 s | 0.2 s |
| **LCP** | **4.1 s** | **about 1.2 s** |

The SSR worry assumes rendering cost scales with traffic. It scales with **cache misses**. Category listing pages are the same for every visitor, so they can be cached at the edge.

**Worked example:** normal render load is R pages a second, and the peak is 20R. With a 95% edge hit ratio, the origin renders 20R × 0.05 = **R**, the same as a normal day. At 80%, it renders 4R. The hit ratio, not SSR, sets the server bill.

**How to prove it:** use the `web-vitals` attribution build in real-user monitoring to report the four sub-parts at p75 by template. Confirm the order of requests with a lab waterfall.

**2. Production architectural fix**

1. **Make the image discoverable this week, without SSR.** Serve a static HTML shell per category that contains the hero `<img>` with `fetchpriority="high"`. Or preload it. web.dev warns against putting high priority on more than one or two images, and against lazy-loading the LCP image.
2. **Render above the fold on the server, cache it at the edge.** Pre-render the top categories at build or on first request, then serve them through Front Door with an explicit `Cache-Control: public, s-maxage=...` and a short TTL. Purge by path when prices change. Use streaming SSR only for cache misses, so the `<head>` and hero markup arrive before the slow data.
3. **Keep personal parts off the cached page.** Load "recommended for you", basket count and member prices on the client after LCP, through a separate uncached route. Learn recommends separate routes for static and dynamic content, with caching disabled on the dynamic ones.
4. **Shrink the JavaScript.** Split code by route, defer below-the-fold widgets, and hydrate the grid progressively. LCP won't need this once the HTML carries the image, but INP will.
5. **Right-size the image.** Use `srcset` and `sizes` with AVIF or WebP, served from the edge.
6. **Guardrail.** Set a per-template budget in CI: lab LCP and JavaScript bytes on a throttled mobile profile. Alert on field p75 LCP per template, and check the edge hit ratio on the sale-day dashboard.

**3. Key trade-offs**

| Choice | LCP gain | Cost at 20x peak | Catch |
|---|---|---|---|
| Static shell plus preload | Large | Almost none | Grid still client-rendered |
| Static generation | Largest | Build time only | Stale until rebuilt or purged |
| SSR cached at the edge | Large | Scales with misses | Purge discipline needed |
| Streaming SSR uncached | Moderate | Scales with traffic | Most expensive at peak |

**Where this stops working:** if the listing becomes personalised per shopper, for example ranking by each user's history, the edge hit ratio collapses. Render cost then scales with traffic again. Keep the shell and hero generic, and fetch the personalised order on the client.

**Edge cases and exceptions:**

- **A missing `Cache-Control` header.** Learn says that without one, Front Door caches for a random one to three days. One forgotten header on a price-bearing page serves old prices through a sale. Make an explicit header a release check.
- **Cookies on cacheable responses.** Front Door strips `Set-Cookie` from cacheable responses. If the server sets a session cookie on the listing HTML, shoppers silently lose it. Set cookies on API routes, not cached pages.
- **The LCP element moves.** On narrow screens a heading or promo banner can become the LCP element instead of the hero. Check the attributed element in field data before you tune the wrong thing.

#### Follow-up question and quick answer

> **Follow-up:** The team ships SSR and LCP drops to 2.1 seconds, but INP gets worse. Why?
>
> **Quick answer:** The page now looks ready before hydration finishes, so the first taps land on a busy main thread. Hydrate progressively, starting with the filters and grid that shoppers touch first, and cut the JavaScript that SSR made redundant.

> 🔗 **Go deeper:** [LCP: four parts, and what moves each](#ng-ssr/h-lcp-four-parts-and-what-moves-each) · [INP: the SSR trap](#ng-ssr/h-inp-the-ssr-trap) · [Q108. Personalised product pages defeat the edge at 60x](#perf-m03/h-q108-personalised-product-pages-defeat-the-edge-at-60x)

### Q289. Thirty-four tags push checkout INP to 480 ms

> **Scenario.** A homewares retailer's checkout has a p75 Interaction to Next Paint of 480 ms on mid-range Android phones, more than twice the 200 ms "good" threshold. Traces show long tasks from 34 marketing and analytics tags loaded through a tag manager, and a basket component that re-renders the whole page on every keystroke in the address form. How do you find and break up the long tasks, and what governance do you put on third-party tags so that marketing cannot quietly undo the fix?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** on ordinary Android phones, the checkout freezes for about half a second after a tap or keystroke. Shoppers typing their address feel the page fighting them. Some give up at the last step, which is the most expensive place to lose a sale.

**The everyday analogy:** a one-person tea stall at a station has a queue of customers, but the owner also stops to chat with each of 34 sales agents who wander up. And every time a customer says one letter of their order, the owner remakes the whole tray. Customers wait not because tea is slow, but because the owner is busy with other things when they speak. Where the analogy breaks: a browser can't ask a script to wait its turn once it starts running. A long task runs to the end, so the fix is to cut work into short pieces before it runs.

#### Architectural answer

**1. Root cause / core challenge**

web.dev defines INP as the latency of the slowest click, tap or key press on the page, ignoring one outlier per 50 interactions. Good is 200 ms or less; poor is above 500 ms. At 480 ms, the checkout is close to poor. Each interaction has three parts, and this page loses on two:

- **Input delay.** A keystroke arrives while a tag's long task is running, so its handler waits.
- **Processing time.** The basket component re-renders the whole page on every keystroke.
- **Presentation delay.** A big DOM update means a costly layout and paint.

**Worked example (illustrative):** 480 ms = 220 ms input delay behind a tag task + 190 ms re-rendering the page + 70 ms layout and paint. Fixing only the re-render leaves about 290 ms, still above the threshold. Fixing only the tags leaves about 260 ms. You need both.

**How to prove it:** ship the `web-vitals` attribution build. It reports the interaction target and splits each interaction into input delay, processing and presentation delay. Add the Long Animation Frames API (Chromium only; check current support), which names the script URL behind each long frame. Group by script origin: that is your tag bill, in milliseconds.

**2. Production architectural fix**

1. **Fix the re-render (engineering owns this).** Keep the address form's state local to the form. Recalculate basket totals only when an input that affects them changes, such as the postcode once it is complete. Memoise the basket view. A keystroke should touch one field, not the page.
2. **Break up remaining long tasks.** Split validation and analytics calls into chunks. Yield between them with `scheduler.yield()` where it exists. MDN lists it as not Baseline, so feature-detect it and fall back to `setTimeout`. Do the visual update first and the bookkeeping after.
3. **Cut the tags on checkout.** Audit all 34:
   - Remove tags with no owner or no report anyone reads.
   - Load the rest after the page is interactive, or only after consent.
   - Move conversion pixels to the order-confirmation page, where nothing is typed.
   - Where vendors support it, send events through a server-side tagging endpoint, so the page sends one beacon instead of running 34 scripts.
4. **Govern tags so the fix sticks.**
   - **A tag registry.** Every tag has an owner, a purpose, a page allowlist and an expiry date. Checkout allows only tags in a short essential list, such as payment fraud and core analytics.
   - **A main-thread budget.** Tags on checkout may use, say, 50 ms of main thread in a throttled lab run (illustrative). A synthetic checkout journey with the live tag-manager container runs nightly and fails the budget publicly.
   - **Technical enforcement.** A Content Security Policy `script-src` allowlist on checkout means a new vendor domain cannot load without an engineering change. The tag manager stays a marketing tool, but it can't add origins.
   - **Attribution in production.** RUM records the tag-manager container version, so an INP regression maps to the publish that caused it.

**3. Key trade-offs**

| Lever | INP gain | Cost |
|---|---|---|
| Local form state, memoised basket | Large; engineering owns it | Refactor and regression tests |
| Yielding | Moderate | Slightly longer total work |
| Fewer and later tags | Large on checkout | Marketing loses some attribution data |
| Server-side tagging | Large | New service to run; vendor support varies |
| CSP allowlist | Stops regressions | A slower path for adding new vendors |

**Where this stops working:** if the framework's own hydration and runtime fill the main thread on low-end phones, removing tags and memoising won't reach 200 ms. You then need less JavaScript on checkout overall: a lighter, server-rendered checkout with islands of interactivity.

**Edge cases and exceptions:**

- **Lab tools don't measure INP.** It needs a real interaction. Lab runs report Total Blocking Time as a proxy, so gate CI on TBT and confirm with field INP after release.
- **CrUX is Chrome-only.** It excludes Chrome on iOS and Android WebView. If many shoppers check out inside a social app's in-app browser, your RUM sees them and CrUX doesn't.
- **Consent banners count too.** A consent tool that injects every approved tag the moment the shopper clicks "accept" creates a long task on that very click. Stagger the injection over several idle callbacks.

#### Follow-up question and quick answer

> **Follow-up:** Marketing says server-side tagging loses data their tools need. How do you settle it?
>
> **Quick answer:** Run a two-week split: half the checkout traffic on client tags, half on server-side events. Compare attributed conversions against INP and checkout completion. If attribution loss is smaller than the completion gain, the data settles it. Keep client-side tags only for vendors that can't take server events, and only on the confirmation page.

> 🔗 **Go deeper:** [What this has to do with INP](#ng-change-detection/h-what-this-has-to-do-with-inp) · [Real-user Core Web Vitals](#ng-ssr/h-real-user-core-web-vitals)

### Q290. Twenty-two SDKs delay app start to 4.8 seconds

> **Scenario.** A social app's Android cold start has reached 4.8 seconds at p90, and analytics show users who wait more than three seconds are twice as likely to abandon the first session. Profiling shows 70% of start-up spent initialising 22 SDKs on the main thread and waiting for a blocking remote-config fetch before the first feed frame. How do you restructure start-up, using lazy initialisation, cached config, baseline profiles and a prefetched first feed page, and how do you stop the number creeping back?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the app takes almost five seconds to show its feed when opened from scratch. People who wait more than three seconds are twice as likely to give up on their first visit. For a social app, that first session decides whether a new user ever comes back.

**The everyday analogy:** a shopkeeper arrives to open up, but before serving anyone she unlocks 22 cupboards one by one, including the spare-parts store nobody visits before noon. Then she waits by the phone for head office to read out today's prices, though yesterday's list is pinned on the wall. Customers stand outside the shutter the whole time. Where the analogy breaks: some cupboards hold the fire extinguisher. A crash reporter must be ready before anything can go wrong, so "open later" doesn't apply to every SDK.

#### Architectural answer

**1. Root cause / core challenge**

Two things block the first frame, and neither is the feed:

- **SDK initialisation on the main thread.** 70% of 4.8 s is about **3.4 s** in `Application.onCreate` and content-provider initialisers, plus the remote-config wait.
- **A network call on the critical path.** A blocking remote-config fetch on a slow mobile network adds a round trip, plus its tail, to every cold start.

Android vitals treats a cold start of 5 seconds or more as excessive, and it measures time to initial display (TTID). A 4.8 s p90 is just under that line, so many users are already over it. The business metric is the first feed frame, which is closer to time to full display (TTFD). Report it with `reportFullyDrawn`, or `ReportDrawnWhen` in Compose.

**Worked example:** 4.8 s × 70% = 3.36 s of SDK and config work. Suppose only four SDKs truly need to start before the first frame, costing about 0.4 s together (illustrative), and config comes from cache. Start-up becomes 4.8 − 3.36 + 0.4 = **about 1.8 s**, before any compiler gains.

**How to prove it:** record a cold start in Perfetto, using the Android App Startups slice and the main thread. Add `Trace` sections around each SDK's initialiser. Use Macrobenchmark's startup test on a low-end physical device for repeatable numbers.

**2. Production architectural fix**

1. **Classify all 22 SDKs.** Use three groups:
   - *Before first frame:* crash reporting, and a minimal auth and session check.
   - *After first frame:* analytics, attribution, ads, chat and so on.
   - *On first use:* payments, maps, the camera editor.

   Move content-provider initialisers to the Jetpack App Startup library, so that "later" is explicit. Android's guidance is lazy initialisation, through singletons or dependency injection such as Hilt. Queue analytics events in memory until the SDK starts.
2. **Make remote config non-blocking.** At start, activate the last fetched values, or defaults shipped in the APK on first install. Fetch in the background and apply on the next launch, or at a safe screen change. Anything that truly needs a fresh value, such as a forced-upgrade check, runs in parallel and interrupts only if it fires.
3. **Prefetch the first feed page.**
   - Persist the last feed page on disk and render it immediately, marked as refreshing.
   - Fetch page one in parallel with the remaining start-up work, not after it.
   - Schedule an opportunistic background prefetch with WorkManager, on unmetered networks, so tomorrow's cold start has fresh content.
4. **Compile the start-up path ahead of time.** Ship Baseline Profiles and a Startup Profile, generated with the Baseline Profile Gradle plugin and Macrobenchmark. Android's docs say Baseline Profiles improve code execution by about 30% from the first launch. Startup profiles also optimise DEX layout, which requires R8 with full optimisation.
5. **Stop the creep.**
   - **A CI budget.** Run Macrobenchmark `StartupTimingMetric` on a pinned low-end device for every release candidate. Fail the build if median or p90 TTID regresses by more than, say, 5% (illustrative).
   - **SDK intake.** A new SDK needs an owner, a start-up class (before, after or on first use) and a measured start-up cost. The default is "on first use".
   - **Field watch.** Alert on Play vitals and your own TTFD at p90, by release and device class.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Deferred SDKs | Largest win | Early-session analytics arrive later; queued events can be lost if the app is killed |
| Cached config | Removes a network call | Users run one launch on old flags |
| Cached first feed | Instant content | Briefly stale; storage and privacy at rest |
| Baseline Profiles | Faster code from install | Build pipeline work; benefit varies by store |

**Where this stops working:** once the critical path is down to crash reporting and the first composition, the cost is the UI itself: a deep hierarchy and heavy first composition on low-end CPUs. The next lever is a simpler first screen, not more deferral.

**Edge cases and exceptions:**

- **Installs outside Google Play.** Android's docs note that some other distribution channels may not apply Baseline Profiles at install, so users see no gain until background dexopt runs, likely overnight. In growth markets with many such installs, measure by install source.
- **Deferred SDKs that crash later.** If an analytics SDK now starts on a background thread and crashes there, the crash lands mid-session. Run every deferred initialiser under a try-catch with a kill switch in config.
- **Warm starts hide the problem.** Developers relaunch an app that is already in memory and see one second. Test with the process killed first, as Macrobenchmark's cold start does.

#### Follow-up question and quick answer

> **Follow-up:** The ads team says deferring their SDK cuts first-session ad revenue. What do you do?
>
> **Quick answer:** Measure both sides with a holdout. Users who start faster and stay longer usually see more ads later in the session than they lose in the first five seconds. If the ads SDK must be ready early, initialise it off the main thread right after the first frame, which costs only milliseconds of revenue time.

> 🔗 **Go deeper:** [Q311. Weekly app release regresses start time for millions](#perf-m06/h-q311-weekly-app-release-regresses-start-time-for-millions) · [Q90. Six cold TLS connections per mobile checkout](#perf-m02/h-q90-six-cold-tls-connections-per-mobile-checkout)

### Q291. Offline-first balances on 2G networks

> **Scenario.** A mobile bank expanding into markets where many customers are on 2G and congested 3G finds that login to first balance takes nine seconds at p75, and 18% of sessions time out. Product wants an offline-first app that shows the last known balance instantly and syncs in the background. Risk worries about customers acting on a stale balance. How do you design caching, sync and payload size for poor networks, and how do you show staleness so that speed never misleads a customer?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** in the new markets, customers wait nine seconds to see their balance, and almost one session in five gives up with a timeout. Showing the last known balance instantly would feel fast. But a customer who sees an old balance may spend money they no longer have, so the speed must never hide its age.

**The everyday analogy:** you keep your bank balance pencilled in a pocket diary, with the date beside it. Glancing at the diary is instant and usually close enough for deciding whether to buy lunch. But you would ring the bank before paying rent, and if the date was last month you wouldn't trust the number at all. Where the analogy breaks: the diary can't tell you about a card payment still pending, but the app can show pending items it already knows about, and it must not pretend there are none.

#### Architectural answer

**1. Root cause / core challenge**

On 2G and congested 3G, the bandwidth is low but the **round-trip time (RTT)** does the damage. Login to first balance is probably a chain of serial round trips, each costing an RTT of hundreds of milliseconds.

**Worked example (illustrative):** say the RTT is 700 ms and the journey makes 8 serial round trips: DNS, TCP, a two-round-trip TLS 1.2 handshake, token exchange, then profile, accounts and balances calls. That is 5.6 s. Add 40 KB of JSON at an effective 100 kbps: 40 × 8 = 320 kb, or 3.2 s. The total is **about 8.8 s**, close to the nine-second p75. If the client times out at 10 seconds and the 82nd percentile session takes 10 seconds, **18%** of sessions time out, as observed.

So the timeout is a symptom. The cure is fewer round trips and fewer bytes.

**How to prove it:** split real-user timings by network type and phase (DNS, connect, TLS, each API call). Then reproduce the journey on a shaped 2G profile in the lab.

**2. Production architectural fix**

1. **Cut round trips.**
   - Use TLS 1.3 with session resumption, and one long-lived HTTP/2 or HTTP/3 connection.
   - Refresh tokens in the background before they expire, not on the login path.
   - Add a backend-for-frontend endpoint, "home summary", that returns the accounts and balances in one call.

   Eight round trips become two or three: about 2 s at a 700 ms RTT.
2. **Cut bytes.** Send only what the first screen shows: perhaps 1 to 2 KB compressed, with no transaction history. Use conditional requests (`ETag` with `If-None-Match`), so an unchanged balance costs a 304 response and no body. Load history later, page by page.
3. **Design offline-first, with honest staleness.**
   - Store the last balance encrypted on the device, using a key in the Android Keystore or iOS Keychain. Clear it on logout.
   - Stamp it with the **server's as-of time for the ledger**, not the time the phone received it.
   - Display rules, set with risk:

| Age | What the customer sees |
|---|---|
| Under 1 minute | Balance as normal |
| 1 minute to 24 hours | "Balance at 09:14, updating" with a spinner |
| Over 24 hours | Greyed out: "Last updated 3 days ago, may have changed" |

   - Show pending items the app knows about, and label "available" and "ledger" balances distinctly.
4. **Never let a cached balance authorise anything.** Payments and transfers always check the live balance on the server. The cached value is for reading only. If the customer starts a payment while offline, queue it with an idempotency key and show "not sent yet" until the server confirms.
5. **Sync in the background.** Schedule refreshes with WorkManager (or the iOS equivalent) when there is a network connection. A push message saying "balance changed" triggers a sync, without carrying the amount, so no balance appears on the lock screen unless the customer opts in.
6. **Make timeouts adaptive.** Use separate connect and read timeouts, longer on networks known to be slow. Make retries idempotent, and render cached data while they run, so a slow network becomes a spinner, not an error.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| One summary call | Fewer round trips | A BFF to own and version |
| Cached balance with labels | Instant screen | Stale-balance misreading; data at rest on the device |
| Delta and 304 responses | Fewer bytes | Server must produce stable ETags |
| Push-triggered sync | Fresh without polling | Push delivery is unreliable in some markets |

**Where this stops working:** customers who share devices, or use feature phones, gain little from on-device caching and may expose a balance to others. For them, a lightweight USSD or SMS channel or a minimal web page beats an offline-first app.

**Edge cases and exceptions:**

- **A wrong device clock.** Phones with a wrong date make "updated 2 minutes ago" a lie. Compute age from the server's as-of timestamp plus a monotonic timer since the fetch, never from the device's wall clock alone.
- **A balance before login.** Showing the cached balance before biometric unlock is fast, but it's a disclosure decision for risk, not engineering. Default to behind the unlock.
- **Two devices, one account.** A transfer made on a tablet doesn't reach the phone's cache until it next syncs. Show the as-of time, and invalidate on the "balance changed" push.

#### Follow-up question and quick answer

> **Follow-up:** Risk asks you to prove customers aren't acting on stale balances. What do you measure?
>
> **Quick answer:** Log the cached balance's age at each payment-start event, and how often the server's live check rejects a payment the cached balance would have allowed. Report both per market monthly. If rejections rise, tighten the age at which the balance greys out.

> 🔗 **Go deeper:** [Q91. Two-megabyte feed pages on 3G networks](#perf-m02/h-q91-two-megabyte-feed-pages-on-3g-networks) · [Deep dive 4 · Offline delivery and multi-device sync](#sd-case-chat/h-deep-dive-4-offline-delivery-and-multi-device-sync)

### Q292. Nine of twenty-five brand sites fail Core Web Vitals

> **Scenario.** A retail group runs 25 brand websites on three front-end frameworks, built by in-house teams and four agencies. Chrome field data shows nine sites failing Core Web Vitals on mobile, and the slowest also have the lowest mobile conversion. Every brand's marketing team adds its own tags and media. How do you decide whether to move brands onto a shared front-end platform, set group-wide performance standards with real-user monitoring, and build the return-on-investment case brand by brand?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** nine of the group's 25 shop websites are slow on phones by Google's own measure, and the slowest sell the least. Each brand built its site its own way, with different agencies, and each adds its own tracking and images. Leadership must decide whether to rebuild everyone on one shared platform or just set and enforce a group standard, and where the money pays back.

**The everyday analogy:** a shopping centre has 25 shopfronts built by different fitters. In nine, the door sticks, and those shops do the least trade. The landlord can rebuild every entrance to one design, or publish a door standard and inspect against it, rebuilding only for tenants whose door keeps sticking. Where the analogy breaks: shoppers can see a sticking door, but a slow site's lost customers are invisible unless you measure them in field data.

#### Architectural answer

**1. Root cause / core challenge**

Three separate problems hide in "nine sites fail":

- **Measurement.** CrUX is field data from Chrome only. It excludes Chrome on iOS, Android WebView and other Chromium browsers, and covers only pages and origins that are popular enough. The CrUX API reports a 28-day rolling window, and origin-level data mixes every template together. A brand with a mostly iPhone audience may be judged on a minority of its shoppers.
- **Causation.** Slow sites converting worst is a correlation. Brands with weak sites may also have weak ranges or pricing. Before spending, you need an estimate of conversion lift per second of LCP for *your* shoppers.
- **Ownership.** With four agencies and 25 marketing teams, performance belongs to nobody. Each new tag or video is locally reasonable, and the total is a slow site.

**Worked example (illustrative):** a brand has 2 million mobile sessions a month at 1.8% conversion. A test shows a 5% relative conversion lift when LCP falls below 2.5 seconds. That is 2,000,000 × 0.018 × 0.05 = **1,800 extra orders a month**. Multiply by the contribution margin per order and compare it with the fix's cost in team-weeks. Run this sum for each brand: a small brand with the same problem may never pay back a migration.

**2. Production architectural fix**

1. **Measure first (months 0 to 3).** Deploy one real-user monitoring (RUM) snippet across all 25 sites, reporting LCP, INP and CLS by template and device, with conversion events. Keep CrUX as the external scorecard. Run speed experiments on two or three brands, such as a holdout on an image or tag fix, to get a local estimate of conversion lift per second.
2. **Set a group standard.**
   - **Targets.** At p75 on mobile: LCP 2.5 seconds or less, INP 200 ms or less, CLS 0.1 or less (web.dev's "good" thresholds).
   - **Budgets.** A JavaScript and image budget per template, and a third-party tag budget per page.
   - **Contracts.** Agency statements of work include the standard as acceptance criteria. Releases that break it don't pass acceptance.
3. **Share capabilities before frameworks.** These cut the most work without a migration:
   - one image pipeline at the edge (resize, modern formats, caching);
   - one tag registry and consent tool, with per-brand allowlists;
   - shared design-system components with performance built in.
4. **Platform decision, brand by brand.** Move a brand onto the shared front-end platform when its framework is near end of life, it misses the standard after two remediation cycles, or its roadmap needs features the platform already has. Leave brands that meet the standard where they are.
5. **Governance and funding.**
   - The **group digital design authority**, chaired by the CDO, owns the standard and the exceptions.
   - The platform is top-sliced for year one, then charged per brand.
   - Each brand's managing director signs off its ROI case.
   - Success is measured quarterly: brands passing on field data, and mobile conversion against the holdout.

**3. Key trade-offs**

| Path | Gain | Cost |
|---|---|---|
| Standards plus RUM only | Cheap, fast, keeps brand autonomy | Relies on enforcement; three stacks stay |
| Shared capabilities | Large gains in images and tags | A central team to fund |
| Full platform migration | Lowest long-run cost per brand | Large one-off cost; brand resistance; migration risk |

**Where this stops working:** if the slowness comes from each brand's content choices, such as autoplay video heroes and 20 tags, a shared platform just hosts slow pages faster. Then the lever is the tag and media budget, enforced by the design authority, not technology.

**Edge cases and exceptions:**

- **Field data lags.** A fix shipped today takes up to 28 days to fully show in CrUX. Judge releases on your RUM, and the scorecard on CrUX.
- **Origins too small for CrUX.** The smallest brands may have no CrUX data at all. Make RUM the source of truth for them, and don't report them as "passing" by default.
- **Origin averages hide templates.** A brand can pass at origin level while its listing pages fail, because fast content pages dominate the traffic. Set and report budgets per template.

#### Follow-up question and quick answer

> **Follow-up:** A brand's managing director says their site is fast on their own phone, so the data must be wrong. What do you show them?
>
> **Quick answer:** Their RUM distribution by device class: p75 on mid-range Android against p75 on flagship phones. Then a session replay or filmstrip of the slow segment. Executives' phones and office Wi-Fi are the p5, not the p75.

> 🔗 **Go deeper:** [Real-user Core Web Vitals](#ng-ssr/h-real-user-core-web-vitals) · [Q83. Twenty-five brands and two CDNs purge at different speeds](#perf-m02/h-q83-twenty-five-brands-and-two-cdns-purge-at-different-speeds)

### Q293. Fourteen micro-frontends each bundle their framework

> **Scenario.** A social platform's web app is composed of 14 micro-frontends owned by 14 teams, and each bundles its own copy of the UI framework and design-system library. The home page now ships 3.2 MB of JavaScript, p75 INP is 410 ms, and no team's own budget looks wrong. How do you govern shared dependencies and runtime composition across teams, allocate one page-level performance budget between them, and decide when micro-frontends cost more than the team independence they buy?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the home page is built from 14 pieces, each owned by a different team. Each team packs its own copy of the same heavy toolkit, so phones download and run the toolkit 14 times. Every team's own piece looks fine; only the whole page is slow, and nobody owns the whole page.

**The everyday analogy:** a food court has 14 stalls, and each stall brings its own diesel generator, though the building has mains power. Each generator is reasonably sized, so no stall manager sees a problem, but the noise and fumes fill the hall. The fix is a shared supply with rules on who may draw how much. Where the analogy breaks: stalls on mains power can't each choose a different voltage, but micro-frontends can each want a different framework version, and forcing one version has a real cost.

#### Architectural answer

**1. Root cause / core challenge**

Each team's budget is per bundle, so duplication is invisible locally. The browser pays for the sum: download, parse, compile and run, all on the main thread, on the device that has the least CPU.

**Worked example (illustrative):** suppose the framework plus the design-system library is 170 KB of JavaScript per copy. Fourteen copies are 14 × 170 = **2.4 MB** of the 3.2 MB home page. One shared copy cuts the page to about 3.2 − 2.4 + 0.17 = **about 1 MB**, before any other optimisation. Fourteen framework runtimes also mean fourteen schedulers and fourteen copies of the same work during start-up, which feeds the 410 ms INP.

**How to prove it:** run bundle analysis on the composed page, not per team, and group by package name. Then use Long Animation Frames attribution in RUM to name the remote whose script runs during slow interactions.

**2. Production architectural fix**

1. **Share the runtime.** With Module Federation, declare the framework and design system as `shared` with `singleton: true` and a `requiredVersion` range. The webpack docs say a singleton allows only one version. On a mismatch it warns and uses the copy already loaded. Alternatively, use an import map to resolve the framework once for every remote; MDN lists import maps as Baseline since March 2023.
2. **Own the version policy centrally.** The platform team owns one release train for the framework and design system, for example one major version at a time with a 90-day upgrade window (illustrative). Remotes on an unsupported version fail the composition build.
3. **Set one page budget and allocate it.**

| Slice | Share of an illustrative 1 MB page budget |
|---|---|
| Shell, framework, design system | 350 KB, owned by the platform team |
| Above-the-fold remotes (feed, composer) | 400 KB between them |
| Below-the-fold remotes | 250 KB, loaded when visible |

   Enforce it in a CI job that builds the composed page and measures total JavaScript and lab TBT. A team that wants more budget negotiates with the page owner, not with CI.
4. **Load by visibility.** Remotes below the fold load on intersection or idle. Remotes behind a tab load on first use.
5. **Name a page owner.** One product role owns home-page performance and arbitrates the budget, with INP and LCP at p75 as their measures.
6. **Decide when micro-frontends cost too much.** Review them where:
   - teams deploy on the same day anyway, so independence isn't used;
   - one page composes more than a handful of remotes;
   - shared-dependency exceptions keep piling up.

   The alternative is a modular monolith with build-time composition and module boundaries enforced by tooling. It keeps team ownership of code and drops runtime composition.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Shared singletons | Removes duplication | Version lock-step; upgrades need coordinating |
| Import maps | Standard, framework-neutral | All remotes must build against the same externals |
| Page budget per slice | Makes the cost visible | Negotiation overhead |
| Back to a modular monolith | Smallest bundle, one runtime | Loses independent deploys |

**Where this stops working:** if one team must run a different major framework version for months, a singleton forces a choice: block them, or ship two runtimes. Contain the exception to a lazily loaded remote below the fold, with an expiry date.

**Edge cases and exceptions:**

- **Silent singleton mismatch.** A remote built against a newer minor version may call an API the loaded older copy lacks. It fails only at run time. Run contract tests of each remote against the shell's pinned version.
- **`eager` sharing.** Marking a shared module `eager` puts it in the initial chunk, which can bloat the first load again. Allow it only for the shell.
- **CSS duplicates too.** Fourteen copies of design-system CSS cause style recalculation costs and cascade conflicts that bundle analysis of JavaScript won't show. Share the stylesheet once from the shell.

#### Follow-up question and quick answer

> **Follow-up:** A team says the shared framework upgrade blocks their release for three weeks. What is your policy?
>
> **Quick answer:** The release train has a published window and a compatibility range, so most releases don't need the upgrade. If one does, the team ships behind a flag on the old version and lands the upgrade inside the window. Repeated blocking is the signal that these teams should share a deployable, not just a page.

> 🔗 **Go deeper:** [The bill: what micro-frontends cost](#ng-micro-frontends/h-the-bill-what-micro-frontends-cost) · [Dependency and version policy](#ng-micro-frontends/h-dependency-and-version-policy) · [When NOT to use micro-frontends: the decision table](#ng-micro-frontends/h-when-not-to-use-micro-frontends-the-decision-table)

### Q294. Server rendering from Europe for Asian customers

> **Scenario.** A bank serves its web banking in 11 countries from server-rendered pages hosted in two European regions. Asia-Pacific customers see a p75 LCP of 5 seconds, and local regulators in two markets restrict where customer data may be processed and cached. The digital team proposes rendering at the CDN edge. How do you decide between a static shell with client-side data, regional rendering stamps and edge rendering, and which standard keeps personal data out of shared edge caches?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** customers in Asia wait about five seconds for their online banking page to appear, because every page is built in Europe and travels halfway round the world. The tempting fix, building pages at the edge near each customer, runs into regulators who control where customer data may be handled and stored. The bank needs speed without putting one customer's details anywhere another customer could see them.

**The everyday analogy:** a bakery chain bakes everything in one European kitchen and flies loaves to its Asian shops each morning. Most bread can be par-baked centrally and finished in a local oven. A birthday cake with a customer's name on it must be made where the customer's details are allowed to be, and never left on the shared shelf. Where the analogy breaks: an edge server isn't one shop. DNS steers each customer to whichever nearby point of presence it picks, so you can't promise which "oven" handled the data.

#### Architectural answer

**1. Root cause / core challenge**

The page is personal, so it can't be cached, and every request pays the Europe-to-Asia round trip. That trip is often several times longer than the trip to a nearby edge; measure your own figure. Server rendering adds its own cost: the renderer calls account services serially, each a few milliseconds away in Europe. Then the HTML arrives, the browser finds its CSS and JavaScript, and the LCP element is often the balance text, which waits for all of it.

**Worked example (illustrative):** with a 250 ms intercontinental round trip, connection set-up through the edge plus one HTML request costs about 0.5 s. Server rendering with six serial back-end calls at 150 ms each adds 0.9 s. Fetching the render-blocking CSS and JavaScript from origin adds another 1 s. Client hydration on a mid-range phone takes about 1.5 s. That is about 3.9 s before the network tail: most of the 5 seconds.

The regulatory constraint narrows the options. In two markets, customer data must be processed, and cached, only in permitted places.

**2. Production architectural fix**

```mermaid
flowchart LR
  user["Customer in Asia-Pacific"] --> afd["Azure Front Door<br/>nearby point of presence"]
  afd -- "static shell, cached" --> blob["Storage Account<br/>static assets"]
  afd -- "personal data, no-store" --> stamp{"Market rule"}
  stamp -- "regulated market" --> local["In-market stamp<br/>API and rendering"]
  stamp -- "other markets" --> apac["Asia-Pacific regional stamp"]
```

1. **A static shell everywhere.** Serve the app shell, CSS, fonts and JavaScript from Front Door's cache. The shell contains no customer data, so it is safe in shared caches, and LCP can be a skeleton or greeting that is the same for everyone. Personal data comes from an API call made by the page.
2. **Regional stamps where data rules or distance demand them.** For the two regulated markets, deploy rendering and API stamps in a region the regulator permits, with data replicated or sourced locally. For other Asia-Pacific markets, one Asia-Pacific stamp cuts the round trip for every API call. Route by the customer's market at login, not by the edge they happened to reach.
3. **No edge rendering for authenticated pages.** Front Door Standard and Premium provide caching, routing and a rules engine, not general-purpose code at the edge (check the current docs). Edge rendering would mean another runtime processing personal data in whichever point of presence DNS picks. That breaks the "processed only in permitted places" rule, and it is hard to evidence to a regulator.
4. **The standard that keeps personal data out of shared caches.** Publish it as a platform rule with automated tests:
   - Every response carrying customer data sets `Cache-Control: private, no-store`. Learn says Front Door honours `private`, `no-cache` and `no-store` and won't cache those responses, even if a Rules Engine override says otherwise.
   - Static and personal content use separate routes, with caching disabled on personal routes, as Learn recommends.
   - Every response sets an explicit `Cache-Control`. Without one, Front Door caches for one to three days by default.
   - A synthetic test logs in, requests each authenticated route and fails if `X-Cache` shows anything other than `PRIVATE_NOSTORE` or `CONFIG_NOCACHE`.
5. **Measure LCP by market** in real-user monitoring, split into the four sub-parts. Prove that the shell, not the data, now sets LCP.

**3. Key trade-offs**

| Option | LCP effect | Data-locality fit | Cost |
|---|---|---|---|
| Static shell, data from Europe | Shell fast; balance still slow | Good | Low |
| Regional stamps | Shell and data fast | Best: processing stays in a known region | Extra stamps to run and replicate |
| Edge rendering | Fastest HTML | Poor: processing location unpredictable | New runtime; hard to evidence |

**Where this stops working:** if the core ledger must stay in Europe and every balance read must be live, a regional stamp still pays one intercontinental round trip per balance. Then cache non-sensitive reference data regionally, and accept that the balance arrives a few hundred milliseconds after the shell.

**Edge cases and exceptions:**

- **Travellers.** A Singapore customer logging in from Paris reaches a European point of presence. Route by the customer's home market, held in the token, so their data goes to their permitted stamp wherever they are.
- **Authorisation headers and caching.** Learn says requests with an `Authorization` header aren't cached unless the response says `public`, `s-maxage` or `must-revalidate`. A developer adding `public` to "speed things up" defeats that protection. Lint for it in code review.
- **Service workers are a cache too.** A service worker that caches API responses stores personal data on the device, outside the edge rules. Bring it under the same standard.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks you to prove that no customer data was ever cached at the edge. What evidence do you have?
>
> **Quick answer:** Front Door access logs record the cache status of every request, so you can show that authenticated routes were never served from cache. Add the route configuration under change control, and the daily synthetic test results. Together they show the design, the control and its operation over time.

> 🔗 **Go deeper:** [Q48. Local-processing rules break the fraud budget](#perf-m01/h-q48-local-processing-rules-break-the-fraud-budget) · [LCP: four parts, and what moves each](#ng-ssr/h-lcp-four-parts-and-what-moves-each)

### Q295. AV1 rollout versus low-end device decoding

> **Scenario.** A short-video app's CDN egress is 41% of its infrastructure bill, and average users stream 2.2 GB a month. The media team wants to re-encode its catalogue with AV1 and per-title bitrate ladders, claiming a third less egress at the same quality. A large share of devices in growth markets cannot decode AV1 in hardware, and software decoding drains batteries and drops frames. How do you decide which titles, renditions and devices get which codec, and how do you prove the saving without hurting rebuffering and start-up time?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** sending video to viewers is the biggest line on the platform's cloud bill. A newer video format could cut that by a third. But many cheaper phones in the fastest-growing markets can't play the new format efficiently: they stutter and drain their batteries, and those users quietly leave.

**The everyday analogy:** a publisher can print pocket editions in tiny type on thin paper, which cuts postage by a third. Readers with good eyesight love it. Readers without reading glasses squint, tire and stop reading. So the publisher keeps the normal edition and sends the pocket one only to readers it knows can read it. Where the analogy breaks: a phone can report what it can decode before it receives anything, so, unlike the publisher, you know each reader's eyesight before you post.

#### Architectural answer

**1. Root cause / core challenge**

The claimed saving applies only to bytes actually served as AV1. The real saving is a product of four shares.

**Worked example (illustrative):** AV1 saves 33% on the bytes it serves. Say 50% of watch time is on devices that decode AV1 in hardware, and you re-encode the titles that carry 80% of watch time. Egress falls by 0.33 × 0.5 × 0.8 = **13%**. Since egress is 41% of the bill, the infrastructure bill falls by 0.41 × 13% = **about 5.4%**, before paying for AV1 encoding, which is much more compute-intensive, and for storing extra renditions. At 2.2 GB a user a month, 13% is about 0.29 GB saved per user.

The device constraint is the hidden cost. Android's media docs list the AV1 decoder from Android 10 and make the encoder and decoder mandatory from Android 14. "Mandatory" doesn't mean hardware: a software decoder on a low-end CPU drops frames and drains the battery.

**How to prove the baseline:** measure egress bytes per watch-hour, then break watch time down by device decode capability and by title.

**2. Production architectural fix**

1. **Decide per device, at manifest time.** The player reports whether it has a hardware decoder for each codec and resolution. On Android, `MediaCodecInfo` exposes whether a decoder is hardware accelerated; check the API level you can rely on. The packager then offers AV1 renditions only to capable devices, with H.264 or HEVC for the rest. Keep a server-side denylist for device models with buggy decoders.
2. **Decide per title by expected views.** AV1 encoding costs compute once, and saves bytes on every view. Encode the head of the catalogue, plus new uploads from accounts above a view threshold. Leave the long tail on existing codecs, where encoding cost never pays back. Recompute the threshold monthly from encode cost per minute against egress saved per view.
3. **Use per-title ladders for all codecs.** Simple content, such as talking heads and screen recordings, needs fewer and lower rungs. That saves bytes even on H.264, for every device.
4. **Prove it without hurting quality of experience.** Run a randomised holdout by device cohort: AV1-eligible devices split between AV1 and the old ladder. Guardrail metrics:
   - video start-up time, p50 and p90;
   - rebuffering ratio and dropped-frame rate;
   - session length and day-7 return as a battery and satisfaction proxy;
   - egress bytes per watch-hour (the saving metric).

   Ramp only if the guardrails hold, and report cost per thousand watch-hours at equal quality.
5. **Govern it.** The media platform lead and FinOps own the decision. Report egress per watch-hour and encode cost per title in the monthly cost review, by market.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| AV1 for capable devices only | Saving without device harm | Two codec ladders to store and cache |
| Head-of-catalogue encoding | Encode spend goes where views are | Rules and recomputation to maintain |
| Per-title ladders | Bytes saved on every device | Content analysis per title |
| AV1 everywhere | Maximum byte saving | Battery drain, dropped frames, churn in growth markets |

**Where this stops working:** a second codec ladder splits CDN caches. For long-tail titles, the drop in cache hit ratio can raise origin egress by more than AV1 saves at the edge. Below a view threshold, one codec wins.

**Edge cases and exceptions:**

- **Codec switching mid-stream.** Many players can't switch codecs within a session. Choose the codec at manifest time. If a device then drops frames, fall back on the next session, and remember the choice for that device.
- **Thermal throttling.** A mid-range phone may decode AV1 in hardware at 720p but throttle during long sessions. Cap AV1 resolution per device class from field telemetry, not spec sheets.
- **Downloads for offline viewing.** Downloaded files outlive the codec decision. A user who downloads AV1 and moves the file to an older device can't play it, so tie downloads to the device that requested them.

#### Follow-up question and quick answer

> **Follow-up:** Finance wants the full one-third saving, not 5%. How do you answer?
>
> **Quick answer:** Show the multiplication: byte saving × capable watch-time share × re-encoded share × egress share of the bill. Each factor has an owner and a lever. Device mix grows over time as phones are replaced, so present the saving as a curve over two years, not a one-off.

> 🔗 **Go deeper:** [Deep dive 3 · The ABR ladder, codecs and packaging](#sd-case-video/h-deep-dive-3-the-abr-ladder-codecs-and-packaging) · [Q105. Long-tail video misses drag APAC first frame](#perf-m03/h-q105-long-tail-video-misses-drag-apac-first-frame)

> **Mini-challenge:** An online grocer's web shop is composed of ten micro-frontends from ten teams. The design authority gives each team a 250 KB JavaScript budget, and every team passes, yet the home page ships 2.3 MB and p75 INP is 380 ms. Before funding a shared-runtime programme, the chief digital officer wants proof from the origin's CrUX data alone. Spot the two flaws in this governance, and say what you'd put in its place.

<details><summary>Answer</summary>

Flaw one: per-team budgets can't see duplication ([Q293](#perf-m06/h-q293-fourteen-micro-frontends-each-bundle-their-framework)). If each remote bundles a framework and design system of about 160 KB (illustrative), ten copies are 1.6 MB of the 2.3 MB. One shared copy gives 2.3 − 1.6 + 0.16 ≈ **0.86 MB**, and nine fewer runtimes competing for the main thread. Budget the **composed page** by package name, with a 200 ms INP budget per route.

Flaw two: CrUX alone can't settle it ([Q292](#perf-m06/h-q292-nine-of-twenty-five-brand-sites-fail-core-web-vitals)). It is Chrome-only (no Chrome on iOS, no Android WebView), a 28-day rolling window and origin-level, so it mixes checkout with recipe pages. It also shows correlation, not lift. Use your own RUM with the `web-vitals` attribution build and Long Animation Frames to name the slow remote, then test the conversion lift on your own shoppers.

The standard: one shared runtime, page-level budgets owned by the design authority, and version exceptions lazily loaded below the fold with an expiry date.

</details>

## API gateways, rate limiting and edge-of-application performance (Q296–Q304)

### Q296. Waiting room or 429s for a 50x sneaker drop

> **Scenario.** A sportswear retailer expects 50 times normal traffic for a limited sneaker release, about 600,000 requests a second for ten minutes, against a checkout that handles 12,000 a second. Last time, API gateway rate limits returned 429s, clients retried aggressively, and real buyers lost out to bots. Do you put a virtual waiting room at the edge, admission tokens tied to checkout capacity or tighter gateway limits, and how do you keep the queue fair and the checkout p99 inside its budget?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** for ten minutes, fifty times more people than the checkout can serve will try to buy the same shoes. Last time, the site turned most of them away with errors, their apps kept hammering the retry button, and automated buyers won. The goal is to serve real customers fairly, keep checkout fast for those let in, and tell everyone else the truth quickly.

**The everyday analogy:** at a busy deli counter, everyone shouting at once means the loudest and quickest get served, and the staff slow down from the noise. A ticket machine changes everything: you take a number, sit down, and the screen calls numbers at the pace the staff can serve. Where the analogy breaks: deli customers rarely forge tickets or send fifty friends to take numbers for them. Online, the ticket itself must be hard to copy, and joining the queue must be harder for bots than for people.

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic says most demand can never be served in the moment: 600,000 ÷ 12,000 = **50**, so 49 of every 50 requests must wait or be refused. A 429 is a refusal with no promise attached. Clients retry immediately, so each refused user generates several requests a second. The 429s create the very load that causes them. Bots retry fastest, so pure speed wins the "lottery".

Gateway rate limits are also the wrong tool for fairness:

- Learn says API Management's `rate-limit-by-key` counts separately at each gateway, never completely accurately, and up to a 300-second window. It limits clients; it doesn't order them.
- Front Door WAF rate limits are kept separately at each edge location, and are not aggregated globally.

**Worked example (illustrative):** suppose a checkout journey makes 8 API requests. 12,000 requests a second then serve 1,500 buyers a second. Keep 20% headroom for p99 and admit **1,200 buyers a second**. That is 720,000 buyers in ten minutes. If stock is 40,000 pairs, it sells out about 33 seconds after admission starts. Everyone else needs an honest "sold out" within seconds, not ten minutes of retries.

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
   - The drop page and the waiting-room page are static and cached at Front Door, so 600,000 requests a second cost cache hits, not compute.
   - Joining the queue needs a bot check (Front Door WAF bot protection and a JavaScript challenge), plus a per-IP rate-limit rule.
   - Azure has no built-in waiting-room product (check the current docs). Build a small queue service, or buy one.
2. **Make the queue fair.** Open joining before the drop time, and at the drop, **randomise the order of everyone already queued**. Arrival-time races reward bots; a randomised order doesn't. After that, admit first come, first served. Cap one admission per verified account.
3. **Admit with signed tokens tied to capacity.** The queue service issues short-lived signed tokens (JWTs) bound to the account and session, at the admission rate. That rate is fed back from checkout: if checkout p99 approaches its budget or error rates rise, admission slows. API Management validates the token with `validate-jwt`. A request without a valid token gets a redirect to the queue, not a 429.
4. **Control the clients.** The queue service tells each client its poll interval, for example 10 to 20 seconds with jitter. It serves position from a cheap read path. Every refusal carries `Retry-After`. Ship the app release with the queue client weeks before the drop.
5. **Stop when stock is gone.** When stock reaches zero, the queue service flips a cached "sold out" page at the edge and stops issuing tokens. Most of the 600,000 then stop within one poll interval.
6. **Keep the gateway limit as a backstop.** Per-account limits in API Management catch token abuse. They are no longer the main control.

**3. Key trade-offs**

| Option | Fairness | Checkout p99 | Cost |
|---|---|---|---|
| Tighter gateway limits | Poor: retries and bots win | Protected, but the gateway absorbs the herd | Low |
| Waiting room, FIFO | Better, but arrival races remain | Protected | Queue service and app work |
| Waiting room, randomised at the drop | Best | Protected | Same; needs early joining |
| Admission tokens without a waiting room | Fair only if callers wait politely | Protected | Clients still storm |

**Where this stops working:** when stock is tiny relative to demand, for example 5,000 pairs for 600,000 people, a live queue is theatre. Run a pre-registration raffle the day before and sell only to winners, with timed purchase windows.

**Edge cases and exceptions:**

- **Token resale.** Tokens copied between devices let a bot farm sell admissions. Bind each token to the account and the session's key, make it single-use for order placement, and expire it in minutes.
- **Refresh resets.** If refreshing the page loses the queue position, anxious shoppers refresh and rejoin, multiplying load. Keep the position in a signed cookie and make refresh idempotent.
- **Clock skew.** Token expiry checks with skewed gateway clocks reject valid shoppers at the boundary. Allow a small clock-skew leeway, such as 30 seconds, in `validate-jwt` (shape only; check the current docs).

#### Follow-up question and quick answer

> **Follow-up:** Bots solve the JavaScript challenge with real browsers. What else do you have?
>
> **Quick answer:** Raise the cost per identity, not per request: verified accounts with purchase history, one admission per payment card, and a JA4 fingerprint rate rule at the edge. Then randomise the order at the drop, so a bot's only advantage, speed, buys nothing.

> 🔗 **Go deeper:** [Deep dive 2: the virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery) · [Deep dive 5: bots, scalpers and fairness](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness) · [Q300. Global rate-limit counters become the hot path](#perf-m06/h-q300-global-rate-limit-counters-become-the-hot-path)

### Q297. Aggregator polling is 70 percent of open-banking traffic

> **Scenario.** A bank's open-banking APIs serve 300 third-party providers. Unattended background refreshes from account aggregators now make up 70% of API calls and drive four times more load on the core than the bank's own app, although only 2% of polls find a new transaction. The regulator expects the dedicated interface to perform as well as the bank's own channels. How do you use per-provider quotas, caching of account data and event notifications to cut the load without breaching that expectation?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** budgeting apps and other third parties check customers' bank accounts in the background, over and over, and almost every check finds nothing new. That background checking now costs the bank's core systems four times more than its own app does. The regulator also says the bank may not make these third parties' access worse than its own customers' experience.

**The everyday analogy:** children in the back seat ask "are we there yet?" every minute of a three-hour drive. The driver must answer every time, and it wears down concentration for the actual driving. Agreeing that the children may ask four times a day, and that the driver will announce when something changes, cuts the questions without hiding anything. Where the analogy breaks: unlike the children, aggregators have a legal right to the answer. The rules set how often they may ask unattended, and the bank must answer as well as it answers its own app.

#### Architectural answer

**1. Root cause / core challenge**

Two facts set the frame, both from the EU PSD2 regulatory technical standards (RTS 2018/389). The UK retained a version; check the text in force for your market.

- **Article 36(5)(b).** When the customer is not actively requesting data, an account information service provider may access it **at most four times in a 24-hour period**, unless the provider and the bank agree a higher frequency. An EBA Q&A says that means four individual requests in 24 hours, each of which may cover several data types.
- **Article 32.** A dedicated interface must offer the same level of availability and performance as the interface the bank's own customers use.

So the question is not "how hard can we throttle?" It is "are aggregators polling beyond their entitlement, and can we serve the entitled polls cheaply?"

**Worked example:** call the bank's own app's core load A. Unattended polls drive 4A, and only 2% of them find a new transaction. If the other 98% are served from a cache that is invalidated when a transaction posts, the unattended core load becomes 4A × 0.02 = **0.08A**, plus the cost of invalidation. That is a 98% cut in that load, with no throttling at all. Separately, if an aggregator polls each account 24 times a day, only 4 of those are unattended entitlements, unless a higher frequency was agreed.

**How to prove it:** for each provider and account, count unattended requests a day, using the standard's indicator that the customer is present, such as a customer IP address header. Compare them with the four-a-day entitlement. Also compute the share of polls whose response differs from the previous one.

**2. Production architectural fix**

1. **Serve unchanged data from a cache.**
   - Keep an account-data cache of balances and recent transactions per account.
   - Invalidate it from the core's posting events through change data capture, not on a timer, so freshness matches the bank's own app.
   - Serve polls from the cache when nothing has posted.
   - Where the API standard allows conditional requests, return 304 for unchanged resources.
2. **Enforce the entitlement, transparently.**
   - In API Management, apply a per-provider, per-account quota for **unattended** requests only. Use `rate-limit-by-key` or `quota-by-key`, keyed on provider client ID plus account.
   - Customer-present requests are never limited below what the bank's own app gets.
   - Over-entitlement calls get a documented error and a `Retry-After`. Publish the rule in the developer portal before switching it on.
3. **Offer push instead of polling.** Several open-banking standards, the UK's among them, define event notification APIs so providers learn about changes without polling. Check what your market's standard mandates. Offer providers who adopt them a higher agreed frequency as the incentive.
4. **Prove equal performance.**
   - Measure availability and p95 and p99 latency for the dedicated interface and for the bank's own app, on the same dashboard, by endpoint.
   - Report them monthly to the regulatory liaison, plus wherever your regime requires publication.
   - The cache should make the dedicated interface faster, which makes the case easier.
5. **Govern it.** The open-banking product owner decides quotas with compliance. Agreed higher frequencies are contractual and recorded per provider. Track core load per provider weekly.

**3. Key trade-offs**

| Lever | Core load cut | Risk |
|---|---|---|
| Change-invalidated cache | Largest, about 98% of unattended load | Cache correctness: a missed invalidation shows stale data |
| Unattended entitlement quota | Removes over-polling | Disputes with providers; must never touch customer-present calls |
| Event notifications | Removes polling at source | Needs provider adoption; delivery infrastructure |
| Blanket per-provider rate limit | Simple | Likely breaches the equal-performance expectation |

**Where this stops working:** if the core can't emit reliable posting events, the cache needs a timer-based TTL. Then freshness falls below what the bank's own app shows, which is itself a parity problem. Fix the event feed first.

**Edge cases and exceptions:**

- **Present or not present.** A provider that marks every call as customer-present escapes the quota. Cross-check the presence indicator against session behaviour, such as calls at 03:00 from a server address, and raise it through the provider's regulator channel, not by silent blocking.
- **Pending transactions.** Card authorisations change the available balance without a posted transaction. Invalidate on authorisation events too, or providers will see balances that disagree with the app.
- **Consent revocation.** When a customer revokes consent, cached data must stop being served to that provider immediately. Key the cache check on live consent, not just on the account.

#### Follow-up question and quick answer

> **Follow-up:** A large aggregator says four unattended refreshes a day isn't enough for its product and threatens to complain. What do you do?
>
> **Quick answer:** The RTS allows a higher frequency by agreement. Offer one in exchange for event notifications or conditional requests, which make extra refreshes cheap. Record the agreement, and size the cache, not the core, for it.

> 🔗 **Go deeper:** [Q301. Three hundred apps use 55 percent of API capacity](#perf-m06/h-q301-three-hundred-apps-use-55-percent-of-api-capacity) · [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)

### Q298. One nested GraphQL query fans out 40,000 resolvers

> **Scenario.** A social network exposes a GraphQL API to its apps and partners. One partner query asks for followers, their recent posts and those posts' comments, which fans out into 40,000 resolver calls, takes nine seconds and pushes database CPU to 90%. API Management's GraphQL validation caps depth, but this query is only four levels deep. How do you estimate and limit query cost, batch resolver calls, and move clients to persisted queries without breaking partners?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** one partner's request asks for so much connected data that the server makes forty thousand separate lookups to answer it. It takes nine seconds and nearly maxes out the database for everyone else. The existing safety check only counts how deeply nested a request is, and this one is shallow but very wide.

**The everyday analogy:** a school office is asked for "every pupil of every teacher, with each pupil's homework marks and their parents' contact details". The clerk walks to the filing room once per pupil, then once per homework sheet. The request sounds like one line, but it means thousands of trips. Where the analogy breaks: a good clerk would fetch all the files from one drawer in one trip. The server can learn to do that too, through batching, but it can't learn to refuse requests that are simply too big unless you teach it to count first.

#### Architectural answer

**1. Root cause / core challenge**

Depth isn't cost. Cost is the **product of list sizes** at each level. An illustrative breakdown of the 40,000 resolver calls:

| Level | Calls |
|---|---|
| Followers list for the user | 1 |
| Recent posts, one call per follower (1,000) | 1,000 |
| Comments, one call per post (13 per follower) | 13,000 |
| Author and like count per post, two calls each | 26,000 |
| **Total** | **about 40,000** |

Two separate problems hide here:

- **N+1 resolvers.** Each call is a separate database query, so 40,000 queries hit the database, which explains the 90% CPU.
- **No cost limit.** Nothing stops a client asking for 1,000 followers in the first place.

API Management's `validate-graphql-request` policy limits **depth** (default 6) and **payload size** (up to 100 KB), and can authorise or remove fields by path. Learn documents no cost or complexity analysis in it. So a four-level query passes.

**How to prove it:** trace one execution of the query and count database queries and resolver spans per level. Log the operation name and partner for every request, and rank operations by total database time.

**2. Production architectural fix**

1. **Contain it today.** Apply a per-partner rate limit in API Management. Add a temporary rule, matched on the operation name, that caps this partner's query until the fixes land. Tell the partner why.
2. **Batch resolver calls.** Use a DataLoader per request for each level. Posts for 1,000 followers become one `IN` query (or a few, chunked), and the same goes for comments and authors. Forty thousand database round trips become roughly four batched queries per level. This often cuts latency by an order of magnitude on its own, but it doesn't bound the work.
3. **Estimate and limit cost before execution.**
   - Require pagination arguments on every list field, such as `first`, with a server maximum, for example 50.
   - Compute a static cost: list sizes multiplied down the tree, with weights per field.
   - Reject over-budget queries before any resolver runs.

   Hot Chocolate, for example, implements the IBM cost directive draft. It rejects operations over `MaxFieldCost` (default 1,000) or `MaxTypeCost` (default 10,000) before resolvers run, and has cost analysis on by default; check your server's version. With `first: 50` on followers, the same shape costs about 50 × 13 × 3 = 1,950 instead of 39,000.
4. **Rate-limit by cost, not by calls.** Return the computed cost in a response header. Count cost per partner per minute in API Management, for example with `rate-limit-by-key` and an `increment-count` taken from that header. Learn notes that expressions there postpone counting to the end of the outbound pipeline, so the limit reacts one call late.
5. **Move partners to persisted queries without breaking them.**
   - **Phase 1:** accept both. Log every ad hoc query with its partner and cost, and publish each partner's top queries back to them.
   - **Phase 2:** partners register their queries, which are cost-checked at registration, and send a hash. Ad hoc queries still work but get a warning header.
   - **Phase 3:** after an announced date, ad hoc queries from production partner keys are refused. A sandbox key keeps ad hoc access for development.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| DataLoader batching | Far fewer database calls | Bigger single queries; per-request memory |
| Cost limits | Bounds the work per query | Partners must paginate; tuning weights |
| Cost-based rate limits | Fair to heavy and light users | A custom metric to explain to partners |
| Persisted queries | Known, pre-costed workload | Migration effort; less flexibility for partners |

**Where this stops working:** if a partner genuinely needs a follower graph with posts and comments every few minutes, no per-query limit fits the use case. Offer a bulk export or an event stream for that data instead of GraphQL.

**Edge cases and exceptions:**

- **Aliases multiply cost.** One query can request the same expensive field ten times under different aliases. Cost analysis must count each alias. Check that your library does.
- **Estimated list sizes lie.** If `first` is optional and defaults to "all", the estimator uses a guess. Make pagination arguments mandatory in the schema.
- **APIM's 250-field limit.** Learn says the validation policy handles requests with up to 250 query fields. Test what happens with larger registered queries before Phase 3, so the gateway doesn't reject valid partner traffic.

#### Follow-up question and quick answer

> **Follow-up:** A partner's registered query costs 900 at registration but 9,000 in production. How?
>
> **Quick answer:** Costs use estimated list sizes, and real lists are bigger: a celebrity has far more followers than the estimate. Use actual counts from the first level to cap later levels at run time, and record actual cost per operation so the estimates can be corrected.

> 🔗 **Go deeper:** [GraphQL: an alternative, not an upgrade](#dp-gateway-bff/h-graphql-an-alternative-not-an-upgrade) · [Q211. Feed page issues 151 queries per render](#perf-m05/h-q211-feed-page-issues-151-queries-per-render)

### Q299. Gateway policies add 38 ms to checkout

> **Scenario.** A grocer's checkout API has a 120 ms p99 budget, and API Management now adds 38 ms of it. Policies validate JWTs, transform XML from a legacy pricing service into JSON, log full request and response bodies to Event Hubs and call an external service to enrich headers. How do you measure the latency each policy adds, which work do you move out of the request path or sample, and how do you set a gateway latency budget that every new policy must fit?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a third of the checkout's whole speed budget is spent in the gateway that sits in front of it, before the real work even starts. The gateway checks tokens, converts formats, records every message in full and phones another service, all while the customer waits. Each step was added for a good reason, and nobody added up the total.

**The everyday analogy:** a courier depot weighs every parcel, which is quick and necessary. It also repacks each one into a different box, photocopies the full contents for the records, and phones a third company to print an extra label, all before the van may leave. The repacking could happen at the sender, the photocopying for one parcel in a hundred, and the label call once a day for the whole route. Where the analogy breaks: in a gateway, the "photocopying" also holds the whole parcel in memory while it happens, which slows the next parcels too.

#### Architectural answer

**1. Root cause / core challenge**

Each policy does work on the request path, and some force the gateway to **buffer whole bodies** instead of streaming them.

**Worked example (illustrative):** the 38 ms might break down like this:

| Policy | p99 cost |
|---|---|
| External header enrichment (`send-request`), its own network round trip and tail | 18 ms |
| XML-to-JSON transform of the pricing response, body buffered and rewritten | 9 ms |
| Full request and response bodies to Event Hubs, both bodies buffered and serialised | 7 ms |
| Pipeline base cost | 3 ms |
| JWT validation, signing keys cached | 1 ms |
| **Total** | **38 ms** |

p99s don't add exactly, so measure the end-to-end gateway overhead, not just the parts.

**How to prove it:**

- **Per request:** the `ApiManagementGatewayLogs` table has `TotalTime`, `BackendTime` and `ClientTime`. The gap between total and backend time approximates gateway overhead; check how client time is measured for your tier.
- **Per policy:** request tracing shows each step's elapsed time since the gateway received the request. You enable it with a debug token that expires after at most an hour.
- **By experiment:** in a test revision, disable one policy at a time under a fixed load and record the change in p99.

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

1. **Take the external call off the hot path.** Cache enrichment results by key with `cache-lookup-value` and `cache-store-value` and a TTL that suits the data, so the external call happens on a miss only. Better still, move stable values into token claims or into the backend. If the header is only informational, send it asynchronously with `send-one-way-request`, which Learn says doesn't wait for a response.
2. **Move the transform out of the gateway.** Have the pricing service return JSON. If you can't change the legacy service, put a small adapter beside it that converts and caches its responses. Then the gateway streams the body instead of buffering and rewriting it.
3. **Sample the body logging.** Log metadata for every request: IDs, status, timings and sizes. Log full bodies for errors and for a 1% sample. Learn notes `log-to-eventhub` ignores Application Insights sampling and logs every invocation, so the sampling has to be a condition in the policy. It also truncates messages above 200 KB, so full bodies may be incomplete anyway. Mask card and personal data before anything is logged.
4. **Keep JWT validation.** It is cheap with cached keys, and offloading it is exactly what the gateway is for.
5. **Set a gateway budget and enforce it.**
   - **The budget.** For example, gateway overhead of 8 ms or less at p99 for checkout (illustrative), written into the API's non-functional requirements.
   - **A policy cost register.** Each policy in the checkout path has an owner and a measured cost.
   - **CI gate.** A load test on a staging instance fails the pipeline if gateway overhead at p99 exceeds the budget.
   - **Admission rule.** A new policy must fit the remaining budget or replace something. The API platform review board decides exceptions.
   - **Capacity watch.** Alert on gateway capacity, since a busy gateway adds latency to every policy.

**3. Key trade-offs**

| Change | Saves | Costs |
|---|---|---|
| Cached enrichment | Most of 18 ms | Stale header values within the TTL |
| Transform moved out | About 9 ms | An adapter service to own |
| Sampled body logging | About 6 ms | Less forensic detail on successful calls |
| Overhead budget in CI | Stops regressions | Load-test environment and upkeep |

**Where this stops working:** if the gateway sits in another region or zone from the backend, network distance dominates and policy tuning can't help. Co-locate the gateway with checkout, or use a workspace or self-hosted gateway next to the service.

**Edge cases and exceptions:**

- **Cache misses at scale-out.** The built-in cache may not be shared across units or regions (check the current docs for your tier), so the first minutes after scale-out can pay the full enrichment cost. Use an external cache shared across units for hot keys.
- **Logging back-pressure.** If Event Hubs throttles, logging can slow the request path. Give logging its own namespace capacity and alert on throttled requests there.
- **Trace in production.** Request tracing can expose sensitive data in traces. Use short-lived debug tokens on a single API, and treat trace output as sensitive.

#### Follow-up question and quick answer

> **Follow-up:** Security insists on full-body logging of every checkout call for fraud investigations. How do you meet that inside the budget?
>
> **Quick answer:** Move the full capture off the gateway: the checkout service already holds the parsed request, so it emits a masked event to Event Hubs asynchronously after responding. The gateway logs metadata and a correlation ID, and investigators join the two.

> 🔗 **Go deeper:** [What to offload, and what never to offload](#dp-gateway-bff/h-what-to-offload-and-what-never-to-offload) · [Q92. Nine sidecar hops eat half a payments budget](#perf-m02/h-q92-nine-sidecar-hops-eat-half-a-payments-budget) · [Q302. Payment calls cross three gateways in a row](#perf-m06/h-q302-payment-calls-cross-three-gateways-in-a-row)

### Q300. Global rate-limit counters become the hot path

> **Scenario.** A payment gateway enforces per-merchant token-bucket limits with exact global counters in Azure Managed Redis. At 80,000 requests a second the counter checks add 3 ms at p50 and 25 ms at p99, and one shard holding the largest merchants runs hot. A colleague proposes local per-instance buckets that sync every second. How much overshoot can a payments API tolerate, and how do you choose between exact global counting, local approximation and sharded counters?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before every payment, the gateway asks a central counter whether this merchant has used up its allowance. That question now costs real time, and the counter for the biggest merchants is overloaded. Get the trade wrong and you either slow every checkout or let a merchant blow through a limit that was protecting someone.

**The everyday analogy:** a sweet shop at Diwali with 40 billing counters and one storeroom keeper. If every counter walks to the storeroom for each box of laddoos, the keeper's queue becomes the bottleneck. Hand each counter a tray of 25 boxes and let it come back only for a refill, and the keeper sees a fortieth of the trips, while the shop can never sell more boxes than the storeroom released. Where the analogy breaks: boxes left on a counter's tray at closing are stranded, not shared, so the shop sometimes turns a customer away while stock sits on another counter, the price of never overselling.

#### Architectural answer

**1. Root cause / core challenge**

An exact global counter puts a network round trip in front of every request: by Little's law, 80,000 a second × 3 ms is about 240 requests waiting on Redis at any moment. The 25 ms p99 is not the network: it is **queueing on one shard**.

- **One merchant's bucket is one key, and one key lives on one shard.** Adding shards never spreads a single hot key. If the largest merchants are, say, 30% of traffic (illustrative), one shard runs 24,000 read-modify-write scripts a second while the rest idle.
- **Queueing is non-linear.** In a single-server model, waiting grows with ρ ÷ (1 − ρ): four service times at 80% utilisation, nineteen at 95%.
- **Azure Managed Redis** runs several shards per node, and under the OSS cluster policy a multi-key command's keys must share a hash slot, so a per-merchant bucket script is pinned to one shard.

**What overshoot can payments tolerate?** It depends on what the limit protects:

| Limit purpose | Tolerable overshoot | Where it belongs |
|---|---|---|
| Protect downstream capacity (acquirer, scheme links) | A few percent for a second or two | Gateway, approximate |
| Commercial plan tier | Within a contract tolerance, for example 5% | Gateway, approximate |
| Money limits (velocity, payout caps) | Zero | Ledger or authorisation, transactional |

Once money limits live in the ledger, the gateway counter only protects capacity, and exact global counting solves a problem you don't have. Learn says the same of API Management's limiter: it is "never completely accurate" and counts per gateway.

**Worked example:** a merchant limited to 20,000 requests a second, spread over 40 gateway instances (both illustrative), so 500 a second per instance.

- **Exact global:** 20,000 scripts a second on one shard; zero overshoot.
- **Local buckets synced each second:** every instance admits against the global count it saw at the last sync, so all 40 can spend the same remaining headroom. After a quiet second, the theoretical worst case is 40 times the limit, bounded only by the traffic that arrives.
- **Leases of 50 ms:** each instance takes 25 tokens at a time. That is 20,000 ÷ 25 = 800 calls a second, a 25-fold cut, and it **cannot over-admit**, because every token came from the global bucket. The risk flips to under-admission: at most 40 × 25 = 1,000 stranded tokens, about 50 ms of the limit.

**How to prove it:** a span around the limiter call against Redis server-side latency, per-shard CPU, and a load test replaying real merchant skew.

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

1. **Mitigate now:** split the five largest merchants into **sub-buckets** with distinct hash tags (`rl:{m42:0}` to `rl:{m42:7}`), each holding L ÷ 8. Each instance uses sub-bucket `instanceId mod 8`, so one merchant spreads across shards.
2. **Durable fix: hierarchical leasing.** Each instance keeps a local pocket and leases about 20–50 ms of its own observed rate, with a short expiry. One script grants up to the requested count, refilling on the server's clock (`TIME`) so instance clocks don't matter.
3. **Keep exact checks for the long tail.** A merchant at 20 requests a second is cheap to count exactly, and a lease would strand most of its allowance.
4. **Set a 2 ms limiter budget and a degraded mode.** On timeout, admit against a local bucket at L ÷ instances for up to 30 seconds and alert: fail-open but bounded, which suits a capacity limit.
5. **Guardrail:** a limiter p99 SLO (for example 2 ms), a per-shard CPU alert and a weekly top-keys report, so the next hot merchant is split early.

**3. Key trade-offs**

| Option | Latency | Accuracy | Cost and risk |
|---|---|---|---|
| Exact global | One round trip per request; hot-shard tail | Exact | Simple; does not scale per key |
| Local, 1 s sync | None on the hot path | Over-admits on shifts | Cheapest; wrong for contract limits |
| Sharded sub-buckets | One round trip, spread | Exact in total, uneven per instance | Must pick k and rebalance |
| Leasing | Amortised over N requests | Never over; slight under | More code; lease sizing |

**Where this stops working:** when a merchant's limit is so small, or its traffic so spread across instances, that each lease outlives the traffic it was sized for. Then stranded tokens dominate, and you route that merchant to one instance with consistent hashing, or count it exactly.

**Edge cases and exceptions:**

- **Redis failover forgets recent decrements.** Replication is asynchronous, so a promoted replica can hold a fuller bucket and briefly admit up to one burst more. Size the burst so one extra burst is safe downstream.
- **Retries spend tokens twice.** A client retry with the same idempotency key should not draw a second token if the first attempt was admitted. Check the idempotency store before the limiter, or refund on duplicate detection.

#### Follow-up question and quick answer

> **Follow-up:** The acquirer contract says "never more than 3,000 transactions a second on our link". Is that exact global counting after all?
>
> **Quick answer:** No: enforce it where the traffic is already in one place. Pace outbound calls through the connection pool to that acquirer with a local limiter and a short queue. The link is a single chokepoint, so its count is naturally exact without a shared store on every request.

> 🔗 **Go deeper:** [Distributed rate limiting with Redis](#sd-resilience/h-distributed-rate-limiting-with-redis) · [Q196. Three regional gateways triple a partner's limit](#sa-m04/h-q196-three-regional-gateways-triple-a-partner-s-limit) · [Q296. Waiting room or 429s for a 50x sneaker drop](#perf-m06/h-q296-waiting-room-or-429s-for-a-50x-sneaker-drop)

### Q301. Three hundred apps use 55 percent of API capacity

> **Scenario.** A social network's public developer platform serves 40,000 third-party apps, yet 300 of them consume 55% of API capacity, mostly by polling timelines that rarely change. Every app has the same per-minute rate limit, regardless of tier or value to the platform. How do you redesign tiers, quotas and fair-share limits so that capacity follows business value, offer push or streaming alternatives to polling, and decide what the top tier must pay to cover the capacity it reserves?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** a few hundred outside apps keep asking "anything new?" every few seconds, and the answer is almost always "no". Those questions take more than half the platform's capacity, so small developers and the platform's own features compete with them for headroom. Because everyone has the same limit, nobody pays for the capacity they really hold.

**The everyday analogy:** a phone repair shop where 300 regular customers ring every five minutes to ask whether their handset is ready, so the counter staff spend half the day saying "not yet". The shop could text each customer when the repair is done, and rent a dedicated express bench to the business customers who need guaranteed turnaround. Where the analogy breaks: a text costs the shop almost nothing, but keeping a push channel open to every subscriber costs connections and memory, so push is cheaper only when changes are rarer than polls.

#### Architectural answer

**1. Root cause / core challenge**

A flat per-minute limit measures the wrong thing. It caps each app's **rate**, not its **share of a scarce resource**, and it prices nothing.

- **Concentration.** 300 apps using 55% means each uses about 0.18% of capacity. The other 39,700 share 45%, about 0.0011% each: a gap of roughly 160 times.
- **Waste.** Polling cost scales with apps × followed timelines × poll frequency, not with change. If a polled timeline changes once in 50 polls (illustrative), 98% of that 55% returns "nothing new". That is about half the platform's API capacity spent confirming silence.
- **No value signal.** A free hobby app and a paying enterprise partner have the same limit, so you can neither protect the partner nor charge for what the heavy users reserve.

**How to prove it:** from gateway logs, rank apps by capacity units consumed, not calls (a timeline read with 200 items costs more than a profile read), and join to the "changed since last poll" ratio per endpoint. That one chart drives the business case.

**2. Production architectural fix**

1. **Define a capacity unit and meter everything in it.** Weight each operation by its measured backend cost (for example, timeline read = 5 units, profile read = 1, both illustrative). Limits, quotas and prices are all expressed in units, so a cheap call and an expensive one are not treated alike.
2. **Introduce tiers with explicit reservations.**

| Tier | Limit model | Guarantee |
|---|---|---|
| Free | Small per-app rate limit plus daily quota | Best effort; shed first |
| Standard | Larger limits; quota per month | Shared pool, fair share |
| Partner | Contracted rate, reserved units | Reserved capacity, SLO |

   Enforce with per-subscription rate limits and quotas at the gateway. In API Management that is `rate-limit-by-key` plus a quota policy per product (check which tiers support `quota-by-key`); Learn notes the rate limit counts per gateway, so multi-region partners need per-region allowances.
3. **Fair share under contention, not only fixed limits.** Reserve the partner tier's units. Split the remaining shared pool across active apps by weighted fair share, so when the pool is tight every app slows proportionally, instead of the first to arrive winning. Shed free-tier traffic first on overload, with `Retry-After`.
4. **Make polling unnecessary.** Offer webhooks for "timeline changed" events and a streaming endpoint (server-sent events or WebSocket) with resume tokens. Support conditional requests (`ETag`, `If-None-Match` returning 304) and a `since_id` cursor, so the polls that remain are cheap. Then **price polling honestly**: a 304 costs 1 unit, a full read costs 5.
5. **Price the reservation.** The top tier pays for what it **holds**, not only what it uses:
   - reserved units × unit cost of capacity ÷ target utilisation (for example 60%, because reserved headroom must sit idle to be useful);
   - plus its share of the platform's fixed cost (gateway, edge, on-call);
   - usage above the reservation billed at a burst rate.

   **Worked example (all illustrative):** a partner reserves 10,000 units a second. At 60% target utilisation, the platform must provision 10,000 ÷ 0.6 ≈ 16,700 units of capacity for it. If one unit-second of provisioned capacity costs c, the floor price is 16,700 c per second of the contract, before fixed-cost share. Below that floor the platform subsidises the partner.
6. **Govern it.** The developer-platform product owner owns tiers and prices. A quarterly capacity forum with finance and the platform SRE lead reviews reserved versus used units. Success means polling share below 15% of capacity, free-tier p99 kept inside its SLO during partner peaks, and reserved capacity covered by revenue.
7. **Phase it.** Quarter 1: meter in units and publish dashboards to developers. Quarter 2: launch webhooks and streaming, with migration help for the top 300 apps. Quarter 3: new tiers for new apps. Quarter 4: existing apps move, with 90 days' notice (illustrative) and grandfathered limits for small apps.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Weighted units | Limits match real cost | Harder for developers to reason about |
| Reserved partner capacity | Predictable SLO for those who pay | Idle headroom; must be priced |
| Push and streaming | Removes most polling | Long-lived connections, delivery retries, ordering |
| Fair share | Graceful contention | More complex limiter than fixed caps |

**Where this stops working:** when changes are more frequent than polls, for example a high-volume firehose consumer. Push then carries every change anyway and saves little; give such partners a bulk export or a partitioned stream instead.

**Edge cases and exceptions:**

- **Webhook receivers that fall over.** A partner's endpoint goes down and the platform retries into a growing backlog. Cap retries with exponential backoff, park undelivered events for a fixed period, and let the partner replay from a cursor.
- **One developer, many apps.** Heavy users split traffic across dozens of free app keys. Aggregate limits by verified developer account or organisation, not only by app key.
- **Platform's own first-party clients.** They often bypass tiers. Meter them in the same units so the platform team sees its own share, even if nobody bills it.

#### Follow-up question and quick answer

> **Follow-up:** A large partner refuses webhooks because its security team won't open inbound endpoints. What now?
>
> **Quick answer:** Offer an outbound-only streaming connection with resume tokens, so the partner connects out and receives changes. If they insist on polling, make it cheap with conditional requests and a change cursor, and price full reads above 304s so the choice is theirs to pay for.

> 🔗 **Go deeper:** [Q297. Aggregator polling is 70 percent of open-banking traffic](#perf-m06/h-q297-aggregator-polling-is-70-percent-of-open-banking-traffic) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) · [Q195. Top-of-minute bursts under a per-minute limit](#sa-m04/h-q195-top-of-minute-bursts-under-a-per-minute-limit)

### Q302. Payment calls cross three gateways in a row

> **Scenario.** After years of acquisitions, a bank runs four API gateways: a legacy on-premises gateway, two API Management instances and a vendor gateway in front of the card platform. A domestic payment request now crosses three of them, each adding authentication, logging and throttling, for 25 to 40 ms at p99 in total. Each gateway has an owning team and a reason to exist. What target topology do you set, which policies belong at which layer, and how do you sequence consolidation without a risky big-bang change?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a payment now passes three separate checkpoints, each built by a different team after a merger, and each repeats the same identity check, writes its own log and applies its own limit. Together they add up to 40 ms before any real work happens. Nobody can remove one alone, because each team has a reason to keep it.

**The everyday analogy:** a visitor to an office park assembled from three acquired companies: the park gate checks their ID and writes it in a register, the tower lobby checks it again in its own register, and the floor's front desk does it a third time. The fix is not to sack guards at random but to agree that the park gate checks once and issues a badge the inner doors simply read. Where the analogy breaks: guards don't usually stall together, but gateways that call the same identity provider or logging pipeline can slow down at the same moment, so their delays line up.

#### Architectural answer

**1. Root cause / core challenge**

The cost is **duplicated work in series**, plus tails that add. Each gateway terminates TLS, validates a token (sometimes by calling an introspection endpoint), checks a limit, writes a log and opens a new connection to the next hop.

- **Percentiles don't add, but correlated tails do.** If each gateway's own p99 is 8–13 ms (illustrative), a payment crossing three lands between about 15 ms and the full sum. Where all three call the same identity provider or block on the same logging pipeline, their slow moments coincide and the journey sees close to the sum: the scenario's 40 ms.
- **Throttling three times is worse than once.** Three limiters with different keys and windows mean a payment can be rejected by the one with the least context, and retries multiply load on the other two.
- **The real blocker is ownership.** Each gateway's team owns a policy set, a budget and an audit trail. A topology decision that ignores this stalls.

**How to prove it:** propagate W3C `traceparent` across all three gateways and log, per hop, time from request in to request forwarded. Learn warns that logging every request through API Management can cut throughput at high rates, so sample the logs and keep the trace. One week of traces gives each gateway's exclusive time at p50 and p99.

**2. Production architectural fix**

**Target topology:** one **edge gateway layer** for traffic entering the bank, and **one internal domain gateway** at most between a channel and a system of record.

```mermaid
flowchart LR
  C["Channels and partners"] --> E["Edge gateway layer<br/>TLS, token validation,<br/>client quotas, WAF"]
  E --> D["Domain gateway<br/>payments workspace"]
  D --> P["Payments services"]
  P --> V["Card platform<br/>vendor gateway as<br/>sidecar-like adapter"]
  P --> M["On-premises core<br/>via self-hosted gateway"]
```

**Policy placement standard:**

| Concern | Layer | Rule |
|---|---|---|
| TLS, WAF, client authentication, client quota | Edge only | Once per request |
| Token validation | Edge validates; inner layers verify a signed, short-lived internal token locally | No introspection calls past the edge |
| Domain authorisation, routing, backend protection limits | Domain gateway | Protects its backends only |
| Logging | One layer writes the request log; others add spans | Sampled, asynchronous |
| Transformation | In services, not gateways | Except legacy adapters |

1. **Set the standard first.** The architecture board publishes the table above as the gateway policy standard, with an end-to-end budget: at most 8 ms of gateway time at p99 for a domestic payment (illustrative).
2. **Consolidate the two API Management instances first,** because they share a product. Use workspaces for each team, so each keeps its APIs, products and policies while sharing the runtime. Learn states that workspace gateways execute the full chain, including the global policy, so a central team must review global-scope changes.
3. **Turn the legacy on-premises gateway into a pass-through adapter** for the routes that still need it, then retire it route by route. Where a self-hosted gateway sits beside the core, it carries only routing and backend protection.
4. **Treat the vendor gateway as part of the card platform.** Don't fight the vendor; agree a contract change so it trusts the bank's internal token and drops repeated logging, and measure its time separately.
5. **Migrate by route, behind a flag.** For each payment route, mirror traffic, compare p99 and error rates, shift 1%, 10%, 50%, 100%, and keep the old path warm for a release cycle. No big bang.
6. **Govern and measure.** The payments journey owner holds the end-to-end budget; each gateway team owns its share. Success means gateway time per payment at p99, number of gateways crossed (target one, plus the vendor adapter), and duplicate log volume.

**3. Key trade-offs**

- **Fewer layers, bigger blast radius.** A single edge layer is a shared failure point; run it zone-redundant, active-active, with policy changes canaried per gateway.
- **Internal tokens add a key-management duty.** Short-lived, locally verifiable tokens remove introspection calls but require rotation and revocation design.
- **Workspaces keep autonomy but share the global scope.** Teams lose the ability to change platform-wide policy alone.
- **Vendor change takes a contract cycle,** so its hop may stay longest.

**Where this stops working:** if a regulator or scheme mandates independent inspection by a separate system at a boundary, for example a card-data zone, that hop stays. Then optimise it (connection reuse, no introspection, sampled logs) rather than remove it.

**Edge cases and exceptions:**

- **Revocation lag with internal tokens.** A token revoked at the edge remains valid inside for its lifetime. Keep internal tokens to a few minutes and check a revocation list for high-value payment types.
- **Duplicate rate limits during migration.** While both paths run, a client can be throttled by old and new limiters. Disable the old limiter on a route as you shift it, not at the end.

#### Follow-up question and quick answer

> **Follow-up:** The legacy gateway team says their logs are the bank's evidence for disputes. How do you retire it?
>
> **Quick answer:** Move the evidence requirement, not the gateway. Agree with the disputes and audit owners which fields they need, write them once at the edge to an immutable store with the trace ID, and run both logs in parallel for a quarter to prove completeness before the legacy log stops.

> 🔗 **Go deeper:** [Q299. Gateway policies add 38 ms to checkout](#perf-m06/h-q299-gateway-policies-add-38-ms-to-checkout) · [Q186. One global policy edit takes down 30 teams](#sa-m04/h-q186-one-global-policy-edit-takes-down-30-teams) · [Q199. Balance check crosses six teams and mainframe](#perf-m04/h-q199-balance-check-crosses-six-teams-and-mainframe)

### Q303. Gateway capacity sized for one week a year

> **Scenario.** A retail group's shared API gateway estate is sized for Black Friday, when it serves 25,000 requests a second, but it averages 2,000 for the other 51 weeks. Twelve brands share it, and each argues it needs headroom for its own promotions on different dates. How do you size, scale and split the gateway capacity, charge brands for what they reserve against what they use, and decide whether a peak-only scale-out is safe enough to rely on?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group pays all year for a gateway big enough for one week. Twelve brands each want spare room for their own sales, and if everyone's wish is added up, the group pays for far more than it ever uses. Cutting it back is only safe if the extra capacity reliably arrives before the rush.

**The everyday analogy:** a hill-station car-hire firm keeps 300 cars all year because of the summer rush, while twelve hotels each insist on 30 cars held for their own festival weekends. The weekends fall on different dates, so the firm needs a few spare cars, not 360, and it can lease extra cars for the summer if it books them early. Where the analogy breaks: leased cars arrive on the booked date, but gateway units take time to provision and the time isn't guaranteed, so the booking must be made well ahead and rehearsed.

#### Architectural answer

**1. Root cause / core challenge**

The estate is sized to the **sum of everyone's worst day**, held all year.

- **Utilisation.** 2,000 ÷ 25,000 means the estate runs at 8% of its peak capacity for 51 weeks. If it is sized with 30% headroom above peak, the average is nearer 6%.
- **Peaks don't coincide.** Each brand's promotion peak is real, but brands promote on different dates. Capacity for "the busiest moment of the group" is far smaller than "the sum of each brand's busiest moment".
- **Scaling lead time is the real risk.** Learn says infrastructure changes to API Management, including scaling, "can take 15 minutes or longer", longer with more units or regions, and only one infrastructure change runs at a time. Learn's own example autoscale rule averages the capacity metric over 30 minutes with a 60-minute cool-down. Reactive autoscale cannot catch a promotion that goes from normal to peak in five minutes.

**Worked example (brand peaks illustrative):** each brand's promotion adds up to 3,000 requests a second above its normal share.

| Sizing rule | Capacity held |
|---|---|
| Sum of every brand's peak headroom | 2,000 + 12 × 3,000 = 38,000 |
| Calendar shows at most two promotions overlap | 2,000 + 2 × 3,000 = 8,000 |
| Black Friday, all brands at once | 25,000, booked for that week only |

The middle row is what the group needs for 51 weeks: roughly a third of what it holds today.

**How to prove it:** a year of per-brand gateway metrics against the promotions calendar. Plot the group's total and each brand's peak; the gap between "sum of peaks" and "peak of sum" is the saving.

**2. Production architectural fix**

1. **Split runtime by criticality, not by brand.** Put checkout and payment APIs for all brands on dedicated capacity, for example workspace gateways (Premium tiers) or a separate instance, so a catalogue spike never starves checkout. Brands share the rest. Learn recommends a dedicated workspace gateway for mission-critical workloads and spreading the others across at least two gateways.
2. **Size the base for the calendar, not the worst case.** Base capacity = normal load plus the largest realistic promotion overlap, plus headroom for one unannounced spike (for example 30%, illustrative).
3. **Run a promotions booking process.** A brand books capacity for a date: expected peak, duration and a load test result. The platform team confirms or flags clashes. Unbooked promotions get shared headroom only and are shed first on overload.
4. **Scale for known peaks on a schedule, days ahead.** Scale out the week before Black Friday, not on the morning, and hold it through the event. Confirm regional capacity with the cloud provider well in advance. Use autoscale only as a safety net for drift, never as the primary plan for a peak.
5. **Protect the gateway when the forecast is wrong.** Edge caching for catalogue reads, a virtual waiting room for drops, and per-brand rate limits sized to booked capacity, so one brand's surprise cannot exhaust the shared pool.
6. **Charge for reservation and use separately.**
   - **Reservation:** booked capacity × days × unit cost, at full rate, whether used or not. This is what makes brands book honestly.
   - **Use:** metered requests or capacity-metric share, at a lower rate for the shared base.
   - **Unbooked surge:** charged at a premium.
   Start with showback for two quarters, then chargeback, agreed by the group CFO and brand finance leads.
7. **Govern.** The platform owner runs a monthly capacity forum with brand leads. Success is base utilisation (target 40–50% at normal peak, illustrative), zero gateway-caused incidents in promotions, and scale-outs completed 48 hours before booked peaks.

**Is peak-only scale-out safe enough?** Only when four conditions hold: it is **scheduled** well ahead, it has been **rehearsed** at full size this year, the regional **capacity is confirmed**, and a **fallback** exists if it fails (shed catalogue, protect checkout). Without all four, keep a higher base.

**3. Key trade-offs**

| Choice | Saving | Risk |
|---|---|---|
| Calendar-based base | Large | Wrong if the calendar is incomplete |
| Scheduled peak scale-out | Pays for peak only one week | Scaling may be slow or capacity short |
| Dedicated checkout capacity | Protects revenue paths | Higher fixed cost per gateway |
| Reservation chargeback | Honest bookings | Brands game bookings or resist |

**Where this stops working:** when promotions become frequent, overlapping and unannounced, such as influencer-driven flash drops. The calendar then predicts little, and an elastic, consumption-style gateway tier or a larger permanent base beats booking.

**Edge cases and exceptions:**

- **Scale-out blocked by another change.** Only one infrastructure change runs at a time, so a certificate update or network change started the same day delays the scale-out. Freeze other infrastructure changes for 72 hours before a booked peak.
- **Multi-region autoscale limits.** Learn notes that with multi-region classic deployments, only units in the primary location can be autoscaled with Azure Monitor. Scale secondary regions on the schedule as well.

#### Follow-up question and quick answer

> **Follow-up:** A brand books 8,000 requests a second for a launch and uses 1,500. Who pays?
>
> **Quick answer:** The brand pays the reservation, because the group held that capacity for them. Show them the booked-versus-used chart each month; after two over-bookings, require a load-test result to support the next booking above a threshold.

> 🔗 **Go deeper:** [Q185. Standard v2 at its scale ceiling on Black Friday](#sa-m04/h-q185-standard-v2-at-its-scale-ceiling-on-black-friday) · [Q123. Goal spikes outrun reactive autoscaling](#perf-m03/h-q123-goal-spikes-outrun-reactive-autoscaling) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q304. Ninety APIs and three ways to count requests

> **Scenario.** A social media group's 90 public and partner APIs run in six regions behind three different gateway products after two acquisitions. Each counts requests differently: per region, per instance or globally through a shared store, so partners hit limits at different real rates and support cannot explain why. A global counter would add cross-region latency to every call. What enterprise rate-limiting standard do you set, which accuracy do you accept per API class, and how do you migrate the counting without breaking partner contracts?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** a partner who buys "1,000 calls a minute" really gets 1,000, 6,000 or something in between, depending on which gateway and region happen to serve them. Support can't explain it, partners distrust the numbers, and the fix everyone reaches for, one global counter, would slow every call.

**The everyday analogy:** three bus companies merge, and each honours the monthly pass differently: one counts rides per depot, one per bus, one at a central office that every conductor must phone. A commuter gets 40 rides on one route and 240 on another. The merged company doesn't need every conductor to phone head office; it needs one published rule, and a nightly reconciliation that settles the totals. Where the analogy breaks: a bus pass is checked after the fact, but a rate limit also protects capacity in real time, so some limits must still be enforced locally, on the spot.

#### Architectural answer

**1. Root cause / core challenge**

Three counting scopes produce three different effective limits for the same contract:

| Counting scope | Effective limit for a contracted L |
|---|---|
| Global shared store | About L |
| Per region | Up to 6 × L if the partner spreads across six regions |
| Per instance | Up to L × instances, often 20 to 60 × L under load |

Two jobs are tangled together:

- **Protection** (keep a backend alive now) must be local and fast.
- **Entitlement** (what the partner bought) needs to be roughly global but doesn't need to be decided on every request in microseconds.

API Management itself shows the pattern: Learn says `rate-limit-by-key` tracks calls separately at each gateway, including regional and workspace gateways, doesn't aggregate across the instance, and "is never completely accurate". So any standard has to accept approximation explicitly.

**Worked example (illustrative):** a partner contracted for 60,000 calls an hour (1,000 a minute) across six regions. The farthest regions are about 150 ms apart, so a synchronous global check adds up to 150 ms to calls served away from the store: three quarters of a 200 ms budget. Reconciling every 10 seconds instead means regions learn the allowance is spent within 10 seconds. At the contracted rate that is 1,000 × 10 ÷ 60 ≈ 167 calls per region, so at most about 6 × 167 ≈ 1,000 calls over, or about 1.7% of the hourly entitlement.

**How to prove it:** for 20 partners, compare contracted limit with the real rate at which they first see a 429, per gateway product. Publish that table internally; it is the business case.

**2. Production architectural fix**

**The enterprise standard: three API classes, three accuracies.**

| Class | Examples | Mechanism | Accepted accuracy |
|---|---|---|---|
| A: entitlement and billing | Partner quotas, paid tiers | Local enforcement with regional allowances, reconciled to a global ledger every 10 s; billing from logs | Within 2% per hour; billing exact after the fact |
| B: protection | Timeline reads, search | Local per-region token buckets sized to that region's backend | Per region only; no global promise |
| C: abuse and burst | Login, posting, follows | Per-instance or edge limits, plus WAF rate rules | Approximate; tuned for safety |

1. **Write the standard once.** Every gateway product must implement the classes the same way, return 429 with `Retry-After`, and expose remaining allowance in headers. Align header names with the IETF RateLimit header fields draft (`RateLimit`, `RateLimit-Policy`), still an Internet-Draft, so keep the names behind a versioned contract.
2. **Use regional allowances for Class A.** Each partner gets a home region with most of its allowance and a smaller share elsewhere, rebalanced by the reconciler from real traffic. This removes the per-request cross-region call.
3. **Bill from logs, not from counters.** Counters keep the system safe; invoices come from a reconciled usage store, so approximation never reaches the money.
4. **Migrate in shadow mode.**
   - Phase 1: deploy the new counting alongside the old on all three gateways, enforcing the old and logging what the new one would have done.
   - Phase 2: per partner, compare. Where the new limit is lower than what they really got, either raise their contract at no charge for a transition period or give 90 days' notice (illustrative).
   - Phase 3: switch enforcement by cohort, smallest partners first, with a feature flag to revert.
5. **Contract language.** New contracts state the class, the window, the tolerance ("within 2% per hour") and the regional behaviour. Existing contracts keep their effective limit until renewal.
6. **Govern.** The API platform board owns the standard; partner management owns contract changes. Success: one effective limit per partner per class, support tickets about limits down by an agreed share, and zero billing disputes from counting.

**3. Key trade-offs**

- **Approximate entitlement** keeps latency flat but needs a stated tolerance and a reconciler you run.
- **Shadow mode** is slow but turns a contract risk into data before anyone is throttled.
- **One standard across three products** forces lowest-common-denominator features until two products are retired.
- **Honouring generous historical limits** costs capacity during the transition but buys trust.

**Where this stops working:** if a limit is a hard legal or safety cap (for example a regulator-imposed cap on messages sent per account), approximation isn't allowed. Enforce it in the system of record, once per action, not at the gateway.

**Edge cases and exceptions:**

- **Region failover doubles allowances.** When a region fails, its partners land elsewhere, and the receiving region may grant its own share on top. The reconciler should transfer the failed region's allowance, not add to it.
- **Clock and window mismatch.** Sliding windows on one product and token buckets on another produce different burst shapes for the same average. Standardise on a token bucket with a stated burst, and document it.
- **Partners that pin to one gateway.** Some partners hard-code a regional hostname. Track per-partner region spread and adjust home regions accordingly.

#### Follow-up question and quick answer

> **Follow-up:** A partner proves it was throttled at 700 calls a minute against a 1,000 contract during the migration. What do you do?
>
> **Quick answer:** Credit them under the contract, then check the reconciler: under-admission usually means allowances were stranded in regions the partner didn't use. Shorten the rebalance interval or raise the spill-over share, and add the partner's real region mix to the shadow-mode comparison.

> 🔗 **Go deeper:** [Q196. Three regional gateways triple a partner's limit](#sa-m04/h-q196-three-regional-gateways-triple-a-partner-s-limit) · [Q300. Global rate-limit counters become the hot path](#perf-m06/h-q300-global-rate-limit-counters-become-the-hot-path) · [Q29. Compare token bucket, leaky bucket, fixed window and sliding window rate limiting.](#sd-interview-tier2/h-q29-compare-token-bucket-leaky-bucket-fixed-window-and-sliding-window-rate-limiting)

> **Mini-challenge:** A social network sells tickets for a creator's live show. In the first minute 240,000 fans arrive (treat them as arriving together), and checkout can serve 2,000 buyers a second. The plan: each of 20 gateway instances admits 100 buyers a second, counted locally, and returns 429s to everyone else; the app retries every 500 ms. Predict the request rate the gateway faces, and design something better.

<details><summary>Answer</summary>

The plan admits 20 × 100 = 2,000 a second, so the last fan gets in after 240,000 ÷ 2,000 = 120 s. By Little's law, about 120,000 fans are waiting on average (2,000 a second × an average wait of 60 s). Retrying twice a second, they send about **240,000 requests a second**, nearer 480,000 at the start: over a hundred refusals for every buyer served, and the bots that retry fastest win ([Q296](#perf-m06/h-q296-waiting-room-or-429s-for-a-50x-sneaker-drop)). Local counts also order nobody, and checkout runs at 100% with no headroom.

Instead, serve a cached waiting room at the edge, randomise everyone queued at the start, and have a queue service issue signed admission tokens at, say, 1,600 a second (80% of capacity), slowed when checkout's p99 rises. The gateway validates tokens locally, so no global counter sits on the hot path ([Q300](#perf-m06/h-q300-global-rate-limit-counters-become-the-hot-path)). With a 15-second poll, 120,000 waiting fans send 120,000 ÷ 15 = 8,000 polls a second: a **30-fold cut**.

</details>

## Performance in the delivery pipeline: profiling, benchmarks and regression gates (Q305–Q312)

### Q305. Twelve percent benchmark noise hides pricing regressions

> **Scenario.** A derivatives desk's pricing library runs BenchmarkDotNet micro-benchmarks on shared CI agents for every pull request. Run-to-run variation is up to 12%, so the gate either fails at random or lets real 5% slowdowns through, and three such slowdowns reached production last quarter. How do you reduce noise with dedicated hardware, interleaved baseline and candidate runs and more iterations, which statistical test decides a regression, and would allocations be a more stable signal to gate on?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the desk's speed tests are measured on busy shared machines, so the same code can look 12% faster or slower from one run to the next. A real 5% slowdown hides inside that wobble. Three slipped into production, where slower pricing means stale quotes and lost trades.

**The everyday analogy:** a saffron trader trying to see a 5% difference between two packets on a kitchen scale aboard a rocking houseboat. Weighing a hundred times helps a little; weighing both packets on a lab balance on dry land, one straight after the other, helps enormously. Where the analogy breaks: a packet's weight never changes, but code really does run faster or slower with temperature, cache state and the machine underneath, so some of the "noise" is real behaviour you choose to exclude.

#### Architectural answer

**1. Root cause / core challenge**

The gate is asking a measurement system with 12% noise to detect a 5% signal. Statistics alone can't rescue that cheaply.

**Worked example:** to tell a 5% shift from noise with a two-sample comparison at about 95% confidence and 80% power, the standard error of the difference must be roughly 5% ÷ 2.5 = 2%. The standard error of the difference between two means of n runs is CV × √(2 ÷ n).

| Run-to-run CV | Runs needed per side |
|---|---|
| 12% | 12 × √(2 ÷ n) ≤ 2, so n ≥ 72 |
| 2% | 2 × √(2 ÷ n) ≤ 2, so n ≥ 2 |

Seventy-two runs per side on every pull request is absurd; cutting the noise sixfold makes a handful enough. So **reduce noise first, then test**.

Where the 12% comes from, in usual order of size:

- **Different machines for baseline and candidate.** A baseline stored from last week on another agent, perhaps another CPU generation, is compared with today's run on this one.
- **Noisy neighbours** on shared agents: other builds competing for cores, caches and memory bandwidth.
- **Frequency scaling and thermal state,** which change how fast the same instructions run.
- **Too few iterations** for code whose time varies with JIT tiering and GC.

**How to prove it:** run an A/A test: the same commit as both baseline and candidate, 20 times, on the current agents. That spread is your noise floor. Repeat on a dedicated agent with interleaving; the difference is what the fix buys.

**2. Production architectural fix**

1. **Measure baseline and candidate together, on one machine, interleaved.** Build both commits in the same job. Run them alternately (A, B, A, B) in separate processes, so drift in machine state hits both equally. Never compare with a stored number from another machine.
2. **Dedicated, quiet hardware for the gate.** A small pool of dedicated benchmark agents (dedicated hosts or bare-metal-like VM sizes), one job at a time per machine, no other workloads. Fix the VM size and image, and pin benchmark processes to cores where the platform allows it.
3. **Configure BenchmarkDotNet for comparison, not for a single number.** Use enough warm-up and iterations for the method's variance, mark the baseline, and let the built-in equivalence test decide:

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

   BenchmarkDotNet's statistical test column runs a TOST equivalence test (Welch or Mann-Whitney) against the baseline with a threshold such as 3%, and reports Slower, Faster or Same with p-values.
4. **Decide with a two-step rule.** Fail when the test says "Slower" at the 3% threshold **and** the median ratio exceeds 1.03. Treat "inconclusive" as a re-run, not a pass. Mann-Whitney is the safer default, because benchmark timings are skewed and often bimodal.
5. **Gate allocations hard, time statistically.** `[MemoryDiagnoser]` reports bytes allocated per operation, which for a deterministic code path is nearly noise-free. Fail any increase in bytes per op on hot pricing methods unless the author justifies it. Time remains the real target, but allocation is the early-warning signal that rarely lies.
6. **Tier it.** On each pull request, run only benchmarks for changed hot paths (minutes). Nightly, run the full suite with more iterations on the same dedicated pool, and bisect any drift automatically.
7. **Guardrail.** Track the A/A noise floor weekly. If it rises above 2%, the gate warns instead of blocking until the pool is fixed.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Dedicated agents | Noise falls several-fold | Standing compute for a small pool |
| Interleaved A/B in one job | Cancels drift | Builds two commits; longer job |
| Allocation gate | Stable, cheap signal | Misses CPU-only regressions; can block harmless allocations |
| Statistical test | Fewer false alarms | Needs enough runs; inconclusive results cost re-runs |

**Where this stops working:** when the regression lives in interaction, not in one method: contention, cache footprint across the whole pricer, or a change in how the risk engine calls the library. Micro-benchmarks miss that; you need a macro-benchmark replaying a real book and production telemetry on CPU per pricing call.

**Edge cases and exceptions:**

- **Allocations can fall while time rises.** Replacing an allocation with a larger stack buffer or a pooled object can make allocations look better and CPU worse. Never let an allocation improvement waive the timing test.
- **Bimodal results from tiered JIT.** A method sometimes measured before and sometimes after full optimisation shows two clusters. Increase warm-up until the timings are unimodal, or the test compares mixtures.
- **Hardware refresh moves every number.** When the benchmark pool changes VM size, re-baseline both sides together; old results from the previous hardware are not comparable.

#### Follow-up question and quick answer

> **Follow-up:** A quant says the 3% threshold will block their 2% slower but far more accurate model. What then?
>
> **Quick answer:** The gate detects, it doesn't decide. A known, intended slowdown is approved by the desk's performance owner with the measured cost recorded, and the baseline moves. What the gate prevents is the unintended 5% that nobody saw.

> 🔗 **Go deeper:** [Q170. Noisy pipeline gates miss a real regression](#perf-m04/h-q170-noisy-pipeline-gates-miss-a-real-regression) · [Q187. Four hundred small regressions slow the feed](#perf-m04/h-q187-four-hundred-small-regressions-slow-the-feed)

### Q306. Canary judge passes an 18 percent CPU regression

> **Scenario.** A marketplace releases search ranking changes to a 5% canary, and an automated judge compares canary and production latency for 30 minutes. A release passed with identical p99, then needed 18% more CPU per query at full rollout and triggered an emergency scale-out. The canary pods ran on newer nodes and were compared with week-old production pods. How do you design canary performance analysis with a fair baseline, enough samples and efficiency metrics such as CPU per request, and what threshold stops the rollout?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the release check compared the new search code on fast new machines against the old code on older ones, and only looked at response time. The new code was hungrier, but the faster machines hid it. Once it reached everyone, the fleet needed nearly a fifth more servers in a hurry.

**The everyday analogy:** a dairy cooperative tests a new milk-collection route plan on five brand-new electric tempos and compares round times with the old plan on its ageing diesel fleet. Round times match, so the plan goes fleet-wide, and the fuel bill jumps, because the new plan adds kilometres that the new vehicles' efficiency had hidden. A fair trial runs old and new plans on identical vehicles on the same days, and reads the fuel meter as well as the clock. Where the analogy breaks: fuel use shows on every round, but extra CPU only turns into slower responses once servers run short of headroom, which a 5% canary never does.

#### Architectural answer

**1. Root cause / core challenge**

Three design flaws stacked up:

- **Latency is a lagging signal for efficiency.** While a pod has spare CPU, 18% more work per query adds microseconds of service time and almost no queueing. p99 only moves near saturation, which a 5% canary on an autoscaled fleet never reaches.
- **The baseline was not comparable.** Newer nodes can run the same code noticeably faster per core, and week-old production pods differ from fresh ones in cache warmth, JIT state and memory layout. The canary's hardware advantage absorbed its regression.
- **Thirty minutes is short.** Spinnaker's canary guidance recommends analyses several hours long and at least 50 data points per metric, and says to compare the canary with an equivalent baseline deployed at the same time, not with production.

**Worked example:** if the fleet autoscales to hold 60% CPU (illustrative), 18% more CPU per query raises it to 60 × 1.18 ≈ 71% at the same traffic. The autoscaler must add about 18% more pods to get back to 60%, during peak, exactly the emergency scale-out seen. On the canary, the same 18% at 5% of traffic is invisible in latency.

**How to prove it:** compare CPU-seconds per request for the canary pods and the production pods, split by node SKU. The gap per SKU shows how much the hardware hid.

**2. Production architectural fix**

1. **Deploy a fresh baseline with every canary.** Start a baseline deployment of the current version at the same size as the canary, at the same time, with the same node selector or node pool, so both run on identical node SKUs. Split traffic equally: 5% canary, 5% baseline, 90% production. Judge canary against baseline only.
2. **Judge efficiency, not just latency.** Per one-minute bucket, compute for canary and baseline:
   - CPU-seconds per request (container CPU usage rate ÷ request rate);
   - memory working set per pod and GC time share;
   - downstream calls per request (index, feature store);
   - p50, p99 latency and error rate.

3. **Use enough samples and the right test.** Run at least 60–90 minutes across a traffic peak, giving 60 or more one-minute points per metric. Compare canary and baseline per metric with a Mann-Whitney U test, as Kayenta's default judge does at a 98% confidence level, with a tolerance band per metric.
4. **Set thresholds by cost, not by feel.**

| Metric | Warn | Halt |
|---|---|---|
| CPU-seconds per request | Ratio above 1.02 | Ratio above 1.05, confident |
| p99 latency | Ratio above 1.05 | Ratio above 1.10, confident |
| Error rate | Any increase | Above SLO burn threshold |

   A 5% CPU regression on a large search fleet is real money and real headroom; the product owner can approve a known, intended cost increase explicitly.
5. **Re-check at the next stage.** After passing at 5%, run a second analysis at 25% against a 25% baseline before full rollout, where saturation effects start to show.
6. **Guardrail.** Track CPU per request for the whole fleet by release version, and alert when a new version's fleet-wide figure exceeds the previous one by 3% after rollout.

**3. Key trade-offs**

- **A baseline deployment doubles canary capacity** for the analysis window.
- **Longer analysis slows releases.** Allow a fast path for urgent fixes with a short window, plus mandatory post-rollout CPU review.
- **Efficiency thresholds create false positives** for intended changes, such as a richer model. Approved regressions need an owner and a recorded cost.
- **Same-SKU pinning** may delay a canary if that node pool is short of capacity.

**Where this stops working:** when the regression only appears with full-fleet state, for example a shared cache whose hit ratio falls as more pods run the new key format, or a downstream service that saturates at 100% traffic. A 5% canary can't show it; you need a staged ramp with judgement at each step or a load test at full scale.

**Edge cases and exceptions:**

- **Sticky users skew the comparison.** If session affinity sends heavy users to one arm, their heavier queries inflate that arm's CPU per request. Assign traffic randomly per request, or compare per query class.
- **Cold start on both arms.** Canary and baseline both start cold. Exclude the first 10 minutes from the judgement, or both will look worse than production for reasons that vanish.
- **Too little traffic at night.** At low traffic, per-minute CPU per request is dominated by fixed background work. Run analyses at peak hours, or weight by request count.

#### Follow-up question and quick answer

> **Follow-up:** The team says CPU per request is noisy because query mix changes minute to minute. How do you stabilise it?
>
> **Quick answer:** Random per-request assignment gives both arms the same mix in every minute, which is why the paired baseline matters. If the mix is still too varied, normalise by query class (for example short, long and faceted queries) and judge each class separately.

> 🔗 **Go deeper:** [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) · [Q129. Autoscaler quietly absorbs a search regression](#perf-m03/h-q129-autoscaler-quietly-absorbs-a-search-regression)

### Q307. Fleet CPU creeps nine percent with no culprit

> **Scenario.** A social network's feed service fleet uses 9% more CPU per request than a quarter ago, but no single release shows a regression larger than 1% in its tests. Two hundred engineers ship to the service every week. How do you use always-on continuous profiling and differential flame graphs to attribute the creep to functions, libraries and changes, what profiling overhead and data volume can you afford, and how do the findings reach the teams that caused them?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the feed service quietly needs 9% more computing power for the same work than three months ago. No single change is to blame; it's hundreds of tiny ones that each look harmless. Nobody owns the total, so the bill and the latency both drift upwards.

**The everyday analogy:** an intercity train that now arrives 9% late, although no station has changed its timetable. Each of dozens of stations has quietly added a few seconds of dwell time: a longer door warning here, a slower ticket check there. Logging the train's position every few seconds for a month and comparing station by station, against last season, shows exactly where the minutes went. Where the analogy breaks: a train calls at a few dozen stations, while the feed service passes through thousands of functions that change weekly, so you can only compare by sampling, never by timing every call.

#### Architectural answer

**1. Root cause / core challenge**

This is **death by a thousand cuts**, below every test's noise floor.

**Worked example:** 9% over 13 weeks is about 0.66% a week, compounded (1.0066 to the power 13 ≈ 1.09). With 200 engineers shipping, each week's 0.66% is the sum of dozens of changes at 0.01–0.1% each. A pre-production test with 2–5% run-to-run noise can't see any of them. Production can, because it executes billions of requests a day: the noise problem disappears when the sample is the whole fleet.

So the question isn't "which release?" but "which functions now cost more per request, and when did each start?". That needs:

- **CPU attribution by function in production,** normalised per request, so traffic growth doesn't look like regression.
- **A time dimension and a version dimension,** so a function's cost can be lined up with the releases that changed it.
- **An ownership map,** so findings land with a team rather than in a shared dashboard nobody reads.

**How to prove it:** compare CPU-seconds per 1,000 requests by service version over the quarter. A staircase points to a few large steps; a smooth ramp confirms the many small changes, and sends you to profiling.

**2. Production architectural fix**

1. **Run an always-on sampling profiler on a share of the fleet.** Sample stacks at a low fixed frequency on a random 10–20% of pods (illustrative), tagged with service, version, region and pod. eBPF-based profilers are designed for continuous, low-overhead production use; the OpenTelemetry profiles signal (with its eBPF profiler) is still in **public alpha**, and the project says not to use it for critical production workloads yet. So pick a mature profiler and back end today, and plan to move to OTLP profiles when the signal stabilises.
   - Application Insights Profiler for .NET is another option for .NET services. Learn says it samples about once an hour for short sessions, plus CPU and memory triggers, and adds 5–15% CPU and memory overhead **while active**. That suits periodic deep dives, not always-on fleet comparison.
2. **Set an overhead budget and prove it.** Target under 1% CPU for the always-on profiler (illustrative). Measure it with an A/A canary: profiled and unprofiled pods, same version, same nodes, CPU per request compared.
3. **Size the data before you collect it.**

| Item | Illustrative figure |
|---|---|
| Profiled pods | 300 of 2,000 |
| One profile per pod every 10 s, about 20 KB | 300 × 8,640 × 20 KB ≈ 52 GB a day raw |
| Merged per service, version and minute | Well under 1 GB a day |

   Keep raw profiles for a week for drill-down, and minute aggregates for 13 months for quarter-on-quarter diffs.
4. **Use differential flame graphs, normalised per request.** Compare samples per 1,000 requests by function between this week and a quarter ago, and between version N and N−1 during each rollout (same hours, same nodes). Rank by absolute growth in CPU-seconds per 1,000 requests, not by percentage, so a big function's small growth outranks a tiny function's doubling.
5. **Attribute to owners and changes.** Map frames to packages and files, then to owners through the repository's code-owner rules. For each top-growth function, list the commits that touched it in the window. Third-party library frames go to the team that owns the dependency upgrade.
6. **Make findings reach teams.**
   - A weekly automated report per team: their functions' CPU per 1,000 requests, trend and cost in cores.
   - Auto-filed issues for any function that grew more than an agreed amount (for example 0.2% of service CPU), with the flame-graph diff attached.
   - A per-service CPU-per-request budget reviewed monthly by the service owner; growth beyond budget needs either a fix or an approved, costed reason.
7. **Close the loop in the pipeline.** Run the version-on-version differential profile automatically at canary time, so the next creep is caught in the release that causes it.

**3. Key trade-offs**

- **Profiling a share of the fleet** cuts overhead and data but needs enough pods to see rare paths.
- **eBPF profilers** need privileged node access, which security teams must approve and may restrict.
- **Absolute-growth ranking** favours big wins but can ignore a fast-growing small function until it's large.
- **Auto-filed issues** can become noise; tune thresholds so each one is worth an engineer's hour.

**Where this stops working:** when the creep is not CPU in your code but waiting: lock contention, I/O or downstream latency. A CPU profile will look flat. Add wall-clock or off-CPU profiles and trace analysis for those.

**Edge cases and exceptions:**

- **Inlining and renamed functions** break diffs: a function that was split or inlined looks like a new hot spot and a vanished one. Diff by file or package as well as by function name.
- **Traffic mix changes masquerade as regressions.** More video posts or a new feature can raise CPU per request legitimately. Normalise per request type, not just per request.
- **Missing symbols** in release builds turn stacks into addresses. Publish symbols for every release, or the diff can't be attributed.

#### Follow-up question and quick answer

> **Follow-up:** The top finding is 2% of CPU in the shared JSON serialiser, which belongs to no feed team. Who fixes it?
>
> **Quick answer:** The team that owns the shared library owns the fix, and the feed service owner owns the priority call. Charge the cost to the library's owner in the CPU report, and if that team has no capacity, the service owner funds a fix from the feed's budget, because the feed pays the bill either way.

> 🔗 **Go deeper:** [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time) · [Q187. Four hundred small regressions slow the feed](#perf-m04/h-q187-four-hundred-small-regressions-slow-the-feed)

### Q308. CI latency tests miss coordinated omission

> **Scenario.** An exchange's order gateway must hold a p99.9 of 80 microseconds, and its CI latency tests always pass. Production shows periodic 4 ms stalls. The test harness sends each order only after the previous reply, on shared virtual machines without CPU pinning, and averages percentiles across runs. Why does this harness hide stalls, how do you fix the load generator and histogram recording, and what environment do you need before a latency gate means anything?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the test politely waits for each answer before sending the next order, so when the gateway freezes, the test freezes with it and records one slow order instead of hundreds. Real traders don't wait, so in production hundreds of orders queue behind every stall. A test that can't see stalls can't protect the market's promise.

**The everyday analogy:** a road survey volunteer who counts how long each car takes through a junction, but only starts timing the next car after the previous one has cleared. When a lorry breaks down for ten minutes, the volunteer logs one very slow car, and misses the two hundred cars that queued behind it. Where the analogy breaks: on a road the queue is visible to anyone, but in a closed-loop test the "queue" is never created at all, because the generator simply stops sending.

#### Architectural answer

**1. Root cause / core challenge**

Three separate flaws each hide the tail; together they make the gate meaningless.

**Coordinated omission.** A closed-loop generator (send, wait, send) slows down exactly when the system does, so the stall suppresses its own measurement. The wrk2 documentation describes this effect and its fix: send at a fixed rate and measure latency from the time each request **should** have been sent.

**Worked example:** suppose production sends 50,000 orders a second (illustrative), one every 20 µs, and the gateway stalls for 4 ms once a second.

| Harness | Orders affected per stall | Share of orders | p99.9 |
|---|---|---|---|
| Closed loop | 1 order records 4 ms | 1 in 50,000 = 0.002% | Untouched, looks fine |
| Open loop at 50,000/s | 4 ms ÷ 20 µs = 200 orders, delays 4 ms down to 20 µs | 200 in 50,000 = 0.4% | Inside the stall: up to milliseconds |

The p99.9 is the worst 0.1% of orders: the 50 orders nearest the start of each stall, delayed between about 3 and 4 ms. So the true p99.9 is about 3 ms, nearly 40 times the 80 µs target.

**Averaging percentiles.** The mean of five runs' p99.9 is not the p99.9 of all five runs. One run with stalls and four without averages the stall away. Percentiles must come from merged histograms.

**The environment.** Shared VMs without pinning add hypervisor scheduling delay, noisy-neighbour cache pollution, frequency changes and interrupts on the same cores as the gateway. At an 80 µs target these effects are the same size as the thing you're measuring, and they differ from production, so a pass or fail says nothing about the real gateway.

**How to prove it:** run the current harness and an open-loop generator side by side against the same build for ten minutes. If the open-loop p99.9 shows the 4 ms stalls and the closed-loop one doesn't, the harness, not the code, explains the CI passes.

**2. Production architectural fix**

1. **Make the load generator open-loop.** Schedule sends at a fixed rate (and replayed bursts) from a timeline, independent of replies, with many orders in flight. Timestamp each order at its **intended** send time, so latency includes any time the generator was held back.
2. **Record into HDR histograms and merge them.** Record every latency in an HDR histogram with enough significant digits for microseconds. Where the generator can't keep schedule, HdrHistogram's `recordValueWithExpectedInterval()` back-fills the samples a stall would have hit, though fixing the generator is better than correcting afterwards. Merge histograms across runs and generators, and compute percentiles from the merged histogram only.
3. **Measure where it matters.** Timestamp on the wire with NIC hardware timestamps at ingress and egress of the gateway host, so the generator's own jitter isn't counted. Report p50, p99, p99.9, p99.99 and max, plus a count of stalls above 1 ms.
4. **Build an environment that resembles production.**
   - The same hardware class, NIC and kernel as production, on dedicated hosts or bare metal, never shared VMs.
   - Isolated cores for the gateway's hot threads, with interrupts steered elsewhere, and the same GC and runtime settings.
   - A separate host for the load generator, also pinned.
   - A "hiccup" meter thread on the gateway host that measures how late a sleeping thread wakes, so platform stalls are separated from code stalls.
5. **Gate on the right statistic.** Fail the build if merged p99.9 exceeds 80 µs, or if any stall above 1 ms appears in a 10-minute run at production rate. Run long enough to contain several stall periods; one minute isn't enough for a once-a-second event to show its distribution.
6. **Find the 4 ms stall itself.** Line up stall timestamps with GC logs, page faults, timer ticks, log flushes and hiccup-meter readings. Periodic stalls usually have a periodic cause.

**3. Key trade-offs**

- **Dedicated, pinned hardware** costs standing money for a test environment, but at microsecond targets nothing cheaper gives a meaningful answer.
- **Open-loop generators** can overload the system and cascade into failure when it's slower than the rate; cap in-flight orders and report "could not sustain rate" as its own failure.
- **Longer runs** slow CI; run a short sanity check per commit and the full latency gate nightly and per release candidate.
- **Hardware timestamps** need specific NICs and tooling, which ties the environment to production's hardware choices.

**Where this stops working:** if production's stall comes from the shared venue environment (market data bursts, a neighbouring process, network microbursts) rather than the gateway, no isolated test will reproduce it. Then the gate covers the gateway only, and production hiccup monitoring covers the rest.

**Edge cases and exceptions:**

- **The generator becomes the bottleneck.** An open-loop generator that falls behind its own schedule records its lateness as gateway latency. Monitor the generator's schedule slip and discard runs where it exceeds a small fraction of the target.
- **Warm-up hides or creates stalls.** JIT compilation, cache warming and connection set-up in the first seconds produce slow orders that production rarely sees. Exclude a fixed warm-up window, but report it, so a slower warm-up is still noticed.
- **Coordinated omission in production too.** Clients that stop sending when they get no reply can hide stalls in production dashboards. Measure production from the gateway's ingress timestamps, not from client round trips.

#### Follow-up question and quick answer

> **Follow-up:** The team proposes correcting the old closed-loop results with `recordValueWithExpectedInterval()` instead of rewriting the generator. Is that acceptable?
>
> **Quick answer:** As a stopgap, yes: it back-fills the missing samples statistically. But it assumes a constant expected interval and can't model bursts or the gateway's queue behaviour, so build the open-loop generator for the real gate.

> 🔗 **Go deeper:** [Q166. Closed-model test hides on-sale queueing](#perf-m04/h-q166-closed-model-test-hides-on-sale-queueing) · [Q173. Five tools and no comparable percentiles](#perf-m04/h-q173-five-tools-and-no-comparable-percentiles) · [Q185. Market data p99.99 jitter costs members fills](#perf-m04/h-q185-market-data-p99-99-jitter-costs-members-fills)

### Q309. Performance tests add 40 minutes to every pull request

> **Scenario.** A global retailer's engineering platform runs a full load test on every pull request. With 1,200 pull requests a day, the tests add 40 minutes to each build, cost more than the staging environment they run in, and teams have started merging around them. Yet two major regressions still reached production this year. How do you tier performance checks across pull requests, nightly runs and release candidates, decide what each tier must catch, and show the cost of the new model against the incidents it should prevent?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every code change waits 40 minutes for a big speed test that costs a fortune, so engineers have learned to skip it. It still missed the two slowdowns that mattered. The company pays for the slowest, most expensive check and gets the least protection.

**The everyday analogy:** a school that marks every piece of homework by making the pupil sit a three-hour mock board exam. Pupils start handing homework in without telling anyone, and the two who fell behind this year were missed anyway, because a mock exam once a term would have shown it and a five-minute quiz each week would have flagged it early. Where the analogy breaks: a pupil's knowledge doesn't change while the paper waits to be marked, but code merges pile up behind a slow gate, so the delay itself creates bigger, riskier batches.

#### Architectural answer

**1. Root cause / core challenge**

One expensive test is doing three jobs, and doing none of them well.

**Worked example:** 1,200 pull requests × 40 minutes = 48,000 minutes, or **800 hours of load testing a day**, plus the environment it needs. That is the spend. Meanwhile:

- **A full load test per pull request is statistically weak.** One run of a shared, noisy environment has run-to-run variation large enough to hide a 10–20% regression (see the A/A method in Q170). Many runs per PR are unaffordable.
- **Most pull requests can't change performance in ways a load test sees.** Documentation, UI copy and test-only changes still pay 40 minutes.
- **The regressions that escaped were probably of other kinds:** a query plan change visible only with production-sized data, a cache key change visible only at full traffic, or a slow creep across many PRs. A per-PR load test on staging data catches none of those.
- **Bypassing is rational.** When a gate costs 40 minutes and fails on noise, teams route around it, and the platform loses control altogether.

**How to prove it:** classify last year's performance incidents and near-misses by what would have caught them earliest: a unit-level budget, a nightly test with production-shaped data, a release-candidate soak, or a canary. That table sets each tier's job.

**2. Production architectural fix**

```mermaid
flowchart LR
  PR["Every pull request<br/>under 5 minutes"] --> MG["Merge to main"]
  MG --> NT["Nightly on main<br/>repeated load tests"]
  NT --> RC["Release candidate<br/>peak shape and soak"]
  RC --> CN["Canary in production<br/>efficiency judge"]
  NT -->|"regression found"| BS["Automatic bisect<br/>to the commit range"]
```

1. **Tier 1, every pull request (minutes, cheap, deterministic):**
   - micro-benchmarks for changed hot paths, with allocation budgets;
   - query-count and payload-size assertions in integration tests (an N+1 query fails here, not in production);
   - a short smoke load only when the change touches a service on the critical path, selected by path rules.
   Must catch: large, local regressions and known anti-patterns.
2. **Tier 2, nightly on main (statistical):** full load tests per critical journey, repeated and interleaved with the previous good build, on a production-shaped data set. Use absolute ceilings as fail criteria and a separate relative comparison for regressions. Must catch: 5–10% journey regressions and creep across many PRs; on a hit, bisect automatically across the day's merges.
3. **Tier 3, release candidate:** peak-shape tests (flash-sale arrival curves), soak tests for leaks, and failover under load. Must catch: capacity and stability problems.
4. **Tier 4, production canary:** CPU per request and latency against a fresh baseline. Must catch: what only real traffic shows.
5. **Use the managed tooling's real capabilities.** Azure Load Testing supports client-side fail criteria in the pipeline YAML (response time percentiles, error percentage, request rate), but Learn says fail criteria on **server-side** metrics can't be configured from Azure Pipelines or GitHub Actions. So the nightly job queries Azure Monitor itself for CPU per request.
6. **Show the money.** Present one table to the engineering leadership forum:

| Line | Old model | New model (illustrative) |
|---|---|---|
| Load-test hours a day | 800 | About 60 (nightly plus release candidates) |
| Median added PR time | 40 min | Under 5 min |
| Escapes caught by tier, from incident replay | 0 of 2 | Expected 2 of 2 |

   Translate escapes into incident cost (revenue at risk, engineer-hours, scale-out spend), and compare with test spend. Check the claim with **seeded regressions**: inject known 5%, 10% and 25% slowdowns each month and measure which tier catches them.
7. **Govern.** The platform engineering lead owns the standard; each journey owner owns its nightly thresholds. Success: PR time under 5 minutes, escapes per quarter, seeded-regression detection rate, false-failure rate under 5%, and test spend per month. Bypassing a tier needs a recorded exception.
8. **Roll out in phases:** turn the per-PR load test into a warning for one quarter while the nightly tier runs in parallel, then remove it once nightly detection is proven on seeded regressions.

**3. Key trade-offs**

- **Later detection.** A regression found nightly is found up to a day later and lands in a batch of commits, so bisecting is essential.
- **Production-shaped data costs money and governance** (masking, refresh), but without it Tier 2 misses plan regressions.
- **Path-based selection** can skip a test that a "harmless" change needed; review the rules after every escape.

**Where this stops working:** with very high merge rates into one service, a nightly batch holds so many commits that bisecting takes longer than a day. Then run Tier 2 every few hours, or move the service to merge queues that test small batches.

**Edge cases and exceptions:**

- **Shared environment contention at night.** If every team's nightly tests run at 02:00 on the same environment, they disturb each other. Schedule slots, or give the critical journeys dedicated windows.
- **Hotfix path.** An urgent fix can't wait for a nightly run. Allow a fast lane with Tier 1 plus a targeted load test, and require a Tier 2 result within 24 hours.

#### Follow-up question and quick answer

> **Follow-up:** A team lead asks why their pull request should wait even five minutes when it only changes CSS. Fair?
>
> **Quick answer:** Yes: path rules should skip performance checks entirely for changes that can't affect them. CSS can still affect page weight and rendering, so route it to a front-end budget check (bundle size, Core Web Vitals in lab) instead of an API load test.

> 🔗 **Go deeper:** [Q170. Noisy pipeline gates miss a real regression](#perf-m04/h-q170-noisy-pipeline-gates-miss-a-real-regression) · [Q172. Year-round performance environment the CFO wants gone](#perf-m04/h-q172-year-round-performance-environment-the-cfo-wants-gone) · [7. Load testing with Azure Load Testing](#services-scale/h-7-load-testing-with-azure-load-testing)

### Q310. Profiling production under banking data controls

> **Scenario.** A bank wants always-on continuous profiling across 400 production services to find CPU and latency regressions that pre-production tests miss. The security team blocks it because profilers might capture memory contents, arguments or customer data, and data-protection rules restrict where diagnostic data may be stored. How do you decide which profile types are safe to run continuously and which need break-glass approval, what overhead is acceptable on payment paths, and what controls on retention, location and access would you put to the risk committee?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** engineers want a constant, low-cost record of where the bank's software spends its time, to catch slowdowns that testing misses. Security worries that the same tools could copy customer data out of memory. Both are right about some tools, so the job is to separate the safe kind from the risky kind and prove the difference to the risk committee.

**The everyday analogy:** a time-and-motion study in a bank's back office. An observer with a clipboard notes every few seconds which desk each clerk is standing at, and never reads the papers in their hands. That record shows where the hours go without exposing a single customer. Photocopying a clerk's desk mid-task is a different act, and needs a manager's signature. Where the analogy breaks: an observer's notes stay in the office, but profile data is shipped to a storage account, so where it lands and who can open it matter as much as what it records.

#### Architectural answer

**1. Root cause / core challenge**

"Profiling" covers tools with very different data exposure. The security team is reacting to the worst of them; the engineers mostly need the safest.

| Profile type | What it records | Customer-data exposure | Proposed class |
|---|---|---|---|
| CPU stack sampling | Function names and call stacks, counts | None by design; risk only via labels or symbols | Always on |
| Wall-clock and off-CPU sampling | Stacks while waiting | Same as CPU | Always on |
| Allocation sampling | Allocating stacks, object types, sizes | Types and sizes only | Always on, reviewed |
| Lock contention | Stacks and wait times | None by design | Always on |
| Exception snapshots | Local variables and parameters | High | Break-glass |
| Heap dumps and core dumps | Whole process memory | Highest: card numbers, tokens, keys | Break-glass, isolated |

Learn is explicit about the risky end: Snapshot Debugger snapshots "might contain personal data or other sensitive information in variable and parameter values". Stack samplers don't read variable values at all.

Two residual risks remain in the safe class:

- **Labels.** Teams attach tags to profiles (endpoint, tenant). A URL path with an account number or a customer ID as a label leaks data. Labels must come from an allow-list.
- **Privilege.** eBPF-based fleet profilers need privileged node access; that is a platform security question in its own right, even if the data is harmless.

**Overhead on payment paths.** Application Insights Profiler for .NET adds 5–15% CPU and memory **while active**, in short sessions about once an hour, per Learn. On a payment path near its latency budget, 15% for even two minutes is too much. Low-frequency stack sampling is designed for continuous production use; set the payment-path budget at under 1% CPU and no measurable p99 change (illustrative), proven by an A/A canary before rollout.

**Worked example (illustrative):** sampling 600 of 3,000 pods at one 20 KB profile every 10 seconds is 600 × 8,640 × 20 KB ≈ 104 GB a day raw; merged per service, version and minute, around a gigabyte a day, small enough for in-region storage.

**2. Production architectural fix**

1. **Write a profiling data standard** with the classes above and get it approved by the CISO and the data-protection officer. It treats stack profiles as operational metadata, confirmed by a sample review of real profiles.
2. **Technical controls for the always-on class:**
   - an allow-list of profile types per runtime; memory and snapshot features disabled by configuration and policy;
   - an allow-list of label keys, enforced at the collector, which drops anything else;
   - symbol files kept internal;
   - an A/A overhead test before each service joins, and automatic disable if overhead exceeds budget.
3. **Location and storage.** Keep profile data in the bank's approved region. If you use Application Insights Profiler or Snapshot Debugger, configure **bring your own storage**: Learn says the storage account must be in the same location as the Application Insights resource, and BYOS is required when you use Private Link or customer-managed keys. You then control encryption, network access and lifecycle. Note Learn says Code Optimizations doesn't work with BYOS.
4. **Retention.** Raw profiles 7–14 days; per-minute aggregates for 13 months (illustrative), enough for quarter-on-quarter comparison. By default, Learn says Profiler data is deleted after 15 days and debug snapshots are stored for 15 days.
5. **Access.** Read access via role-based access with just-in-time elevation for raw profiles; aggregates open to engineering. Every access logged and reviewed monthly.
6. **Break-glass for the risky class.** Snapshots, heap and core dumps need a ticket, approval from the service owner and security, a time limit (for example 4 hours), capture into an isolated, encrypted store with automatic deletion after the investigation, and a post-use review.
7. **Phased rollout.** Phase 1: 20 non-payment services, measuring overhead and reviewing sample profiles with security. Phase 2: payment services in canary only, then fleet-wide. Phase 3: integrate findings with release gates.
8. **What the risk committee sees:** the standard, sample-review evidence, overhead results, a data-flow diagram and the break-glass log. Success: regressions found per quarter, zero data incidents, overhead within budget.

**3. Key trade-offs**

- **Excluding snapshots and dumps** means some bugs stay harder to diagnose; break-glass restores them with friction.
- **eBPF profilers** cover every runtime without code changes but require privileged agents on nodes; runtime-specific profilers avoid that but need per-language work.
- **BYOS** gives the bank control but moves storage, network and lifecycle costs and operations onto it.

**Where this stops working:** if the regulator or a data-residency rule forbids any operational data leaving a specific on-premises zone, managed profiling back ends are out. You then run a self-hosted profiling back end inside the zone, which is more work but the same classification holds.

**Edge cases and exceptions:**

- **Function names can be data.** Generated code, dynamic SQL or reflection-built method names may embed identifiers. Scan a sample of collected frames for patterns such as card numbers before declaring the class safe.
- **Crash dumps on by default.** Many runtimes and container platforms write core dumps on crash. Check and disable or redirect them, or the "break-glass only" rule is broken without anyone deciding.

#### Follow-up question and quick answer

> **Follow-up:** Security asks for proof that no customer data ever reaches the profiling store. What do you show?
>
> **Quick answer:** The configuration evidence (profile types and label allow-list enforced at the collector), plus a scheduled scan of stored profiles for sensitive-data patterns with its results, plus a periodic test that tries to send a disallowed label and shows it was dropped. Evidence from controls that are tested beats a design document.

> 🔗 **Go deeper:** [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time) · [Q307. Fleet CPU creeps nine percent with no culprit](#perf-m06/h-q307-fleet-cpu-creeps-nine-percent-with-no-culprit)

### Q311. Weekly app release regresses start time for millions

> **Scenario.** A social app ships a weekly release built by 40 feature teams. Twice this quarter, a release increased cold start by 600 ms and frozen frames by 30%, which was only noticed after it reached 100 million users. Device-lab tests cover twelve phone models, while the user base runs on thousands. How do you combine device-lab gates, staged rollout with performance telemetry and automatic halts, and which owner and budget make a team fix a regression before the next train leaves?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** twice this quarter, a weekly update made the app noticeably slower to open and jerkier to scroll, and nobody noticed until it was on 100 million phones. Slow starts lose sessions, and sessions are the business. Forty teams contribute to each release, so without a clear owner, everyone assumes someone else will fix it.

**The everyday analogy:** a seed company tests a new variety on twelve trial farms, then ships it to every farmer in the country at once. Twice, the crop failed on soils none of the trial farms had. A careful company releases district by district, has agronomists compare yields with last year's variety on the same soil, and stops shipments the moment a district lags. Where the analogy breaks: a bad harvest takes months to show, but app telemetry from the first 1% of users arrives within hours, so the "district" check can be automatic and fast.

#### Architectural answer

**1. Root cause / core challenge**

The release process has no performance signal between the lab and full rollout.

- **The lab can't represent the fleet.** Twelve models can't cover thousands, but they can cover the **classes** that matter: low-end CPU, limited RAM, old OS, specific GPU families. If the twelve are mostly recent flagships, a 600 ms regression on low-end devices is invisible.
- **Rollout is fast and blind.** If the staged rollout is advanced on a schedule, not on evidence, it reaches 100 million users before anyone compares performance with the previous version.
- **No owner for shared costs.** Cold start is a shared budget: 40 teams each add a little initialisation. A regression has no natural owner unless start-up time is broken down by team.

**Worked example (illustrative):** at 1% rollout of 100 million users, about 1 million users run the new version. If 30% open the app cold on a given day, that is 300,000 cold starts, enough to detect a 5% change in p75 cold start per device class within hours, by comparing with the previous version on the same day and device classes. Waiting for 100% adds nothing to statistical power; it only adds damage.

**How to prove it:** for the two bad releases, plot the cold-start p75 by version and device class against rollout percentage. The regression was visible at 1% on low-end classes; the process simply didn't look.

**2. Production architectural fix**

```mermaid
flowchart LR
  LB["Device lab gate<br/>12 models by class"] --> S1["Staged rollout 1 percent"]
  S1 --> J["Version comparison<br/>same day, same device class"]
  J -->|"within budget"| S2["Advance to 5, 20, 50, 100"]
  J -->|"regression"| H["Halt rollout<br/>flag off or fix"]
  H --> O["Owning team<br/>from start-up spans"]
```

1. **Re-select the device lab by class.** Choose the twelve models to cover the user base's device classes weighted by users: at least four low-end devices, the oldest supported OS, and the top GPU families. Run start-up and scrolling benchmarks (Android Macrobenchmark and its iOS equivalent) repeatedly on each build, compared with the previous release on the same devices. Gate on median and p90 of repeated runs per class.
2. **Instrument start-up and frames in the app.** On Android, record time to initial display and time to full display (call `reportFullyDrawn` when content is usable), and frozen frames, which Android defines as frames taking longer than 700 ms. Use the platform equivalents on iOS. Tag each sample with app version, device class and OS.
3. **Advance rollout on evidence, not on the calendar.**
   - Google Play staged rollouts don't increase automatically, and halting stops new users getting the version; users who already have it stay on it.
   - Apple's phased release runs over seven days (1%, 2%, 5%, 10%, 20%, 50%, 100%) and can be paused for up to 30 days in total. Note the caveat: anyone can still download the update manually from the App Store during a phased release.
   - Each step advances only when the version comparison passes for every device class.
4. **Automatic halt rules (illustrative):** halt when cold-start p75 for any major device class is more than 5% worse than the previous version with confidence, or frozen frames per session more than 10% worse. A halt pages the release captain.
5. **Fix forward with flags.** New features ship behind remote flags, so a regression traced to one feature is switched off without a new binary. That makes the halt cheap.
6. **Ownership and budget.**
   - **Start-up budget:** for example 1,500 ms cold start p75 on the reference low-end class, split among the app platform team and feature teams that run code at start-up.
   - **Attribution:** start-up tracing spans per module show each team's share, so a regression lands on a named team.
   - **Rule:** a team whose code causes a halt fixes it or disables it before the next train leaves; if not, its feature stays flagged off. The release captain enforces this, and the mobile platform lead owns the budget.
7. **Measure success:** regressions caught before 5% rollout, number of releases reaching 100% with a regression (target zero), and cold-start p75 trend per device class.

**3. Key trade-offs**

- **Slower rollouts** delay features by a day or two; evidence-based steps can still be fast when the comparison passes.
- **More instrumentation** adds a small cost to the app and needs privacy review of the telemetry.
- **Budget splits by team** can cause arguments over shared libraries; the platform team owns those lines.
- **Flags everywhere** add code complexity and need clean-up.

**Where this stops working:** iOS users can manually update during a phased release, and some regressions appear only after days (cache growth, database migrations on device). Short staged comparisons won't catch slow-burn regressions; keep a 30-day per-version trend as a second check.

**Edge cases and exceptions:**

- **First launch after update is special.** The first cold start after an update often recompiles or migrates data, so it's slower for everyone. Compare "first start after update" separately from ordinary cold starts, or every release looks like a regression.
- **Early adopters aren't average.** Users who receive the first 1% may skew to newer devices if rollout targeting isn't random. Always compare within device classes, never fleet-wide averages.
- **A halt doesn't remove the version.** Users already updated keep the slow build, so the fix must ship as a new version or a flag change.

#### Follow-up question and quick answer

> **Follow-up:** A product director wants to override a halt because a marketing campaign depends on the feature. Who decides?
>
> **Quick answer:** The release captain decides with the mobile platform lead, using the cost: the regression's measured effect on sessions against the campaign's value. If the feature is behind a flag, ship the release with the feature off on affected device classes, so the campaign runs where performance is fine.

> 🔗 **Go deeper:** [Q290. Twenty-two SDKs delay app start to 4.8 seconds](#perf-m06/h-q290-twenty-two-sdks-delay-app-start-to-4-8-seconds) · [Q188. Fast servers and slow first frames](#perf-m04/h-q188-fast-servers-and-slow-first-frames)

### Q312. Shared logging library upgrade raises fleet CPU 15 percent

> **Scenario.** A conglomerate's platform team upgraded a shared logging and telemetry library used by 300 services across its banking, retail and media divisions. The change passed every functional test, but fleet CPU rose 15%, autoscalers added capacity worth a noticeable share of the monthly cloud bill, and two latency-sensitive services breached their p99 objectives. Who should have caught this, how do you benchmark shared dependencies before rollout, and what staged-adoption standard do you set for platform libraries?

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** one small upgrade to a library that almost every service uses made the whole estate work harder. Nothing broke, so every test passed, but the group now pays for more servers and two important services got slower. No rule said a shared building block must prove its cost before going everywhere at once.

**The everyday analogy:** a group fleet manager switches every vehicle in three divisions to a new engine oil. It meets the lubrication spec, so every inspection passes, but fuel use across the fleet rises 15%, and two delivery vans on tight schedules start missing slots. A careful manager trials a new oil on a few vans of each type, reads the fuel logs for a month, then rolls out division by division. Where the analogy breaks: an oil change is slow to reverse, but a library can be pinned back to the previous version in one deployment, so a staged rollout with fast rollback is cheap.

#### Architectural answer

**1. Root cause / core challenge**

A shared library is a **multiplier**: its per-call cost is paid on every log line, in every service. Functional tests check what it does, not what it costs, and the upgrade went to all 300 services at once.

**Worked example (illustrative):** suppose logging and telemetry used 3% of fleet CPU before the upgrade. A 15% fleet-wide rise means it now uses about 18%: the library became six times more expensive per call. On autoscaled services, CPU drives instance count, so compute for those services rises by up to 15% at the same traffic. For the two latency-sensitive services, extra CPU per request raises service time and, near their scaling threshold, queueing, which shows first at p99.

Typical culprits in a logging upgrade, which a profile will distinguish:

- message formatting or serialisation done **before** the level check, so disabled debug lines still cost;
- a new default that captures stack traces, scopes or extra context on every event;
- synchronous export, or a smaller batch, so threads wait on I/O;
- per-event scrubbing (for example regular expressions for sensitive data) without compiled or cached patterns.

**Who should have caught it?** The **platform team**, as the producer. It is the only party that sees the change before 300 consumers do, and asking each consumer to benchmark a dependency doesn't scale. But this is a system gap, not an individual failure: there was no performance contract for platform libraries, no benchmark gate and no staged adoption rule.

**How to prove it:** a differential CPU profile of one affected service before and after the upgrade, normalised per request, will show the library's frames growing. Confirm by pinning one service back to the old version and comparing CPU per request.

**2. Production architectural fix**

1. **Mitigate now.** Roll back the two latency-sensitive services first, then the rest, or ship a patch release that restores the old defaults. Let autoscalers shrink back, and confirm the bill falls.
2. **Give every platform library a performance contract.** Published budgets for the hot APIs, for example:
   - cost of a log call below the enabled level: near zero, no allocations;
   - cost of an enabled structured log call: under a stated number of microseconds and bytes allocated;
   - export overhead at a reference event rate.
3. **Benchmark the contract on every library release.** BenchmarkDotNet suites (or the language equivalent) for the hot APIs, compared with the previous release on dedicated agents, with allocation budgets as hard gates and timing judged statistically. For .NET, the guidance is to use the `LoggerMessage` source-generated pattern so formatting happens only when the level is enabled; the library's own benchmarks prove it does.
4. **Add a macro benchmark with reference services.** Pick three to five representative consumers (a high-throughput API, a latency-sensitive service, a batch job). Run each with old and new library versions under replayed load and compare CPU per request and p99. Fail the release if CPU per request rises more than 2% (illustrative) without an approved reason.
5. **Set the staged-adoption standard for platform libraries.**

| Ring | Who | Duration | Exit criterion |
|---|---|---|---|
| 0 | Platform team's own services | 3 days | No CPU per request rise above 1% |
| 1 | Volunteer services, about 10%, each division | 1 week | Same, plus no SLO burn |
| 2 | About 50%, excluding latency-critical | 1 week | Same |
| 3 | Latency-critical and remaining services | After ring 2 | Service owner sign-off |

   Dependency-update bots open pull requests ring by ring, not all at once. New behaviour ships behind configuration switches defaulting to the old behaviour for one release.
6. **Govern across divisions.** Platform libraries are classed as tier 1 dependencies. The group platform architecture forum owns the standard; the platform team owns the contract and benchmarks; each division's lead owns ring 3 sign-off for its critical services. Success: CPU per request by library version tracked fleet-wide, regressions caught before ring 2, and time to roll back under one day.

**3. Key trade-offs**

- **Staged adoption slows security fixes.** Allow a fast lane for urgent vulnerability patches with a shorter ring 0, but never skip measurement.
- **Reference services are a sample**; a consumer with an unusual log pattern can still regress. Fleet-wide CPU-per-request tracking by library version is the backstop.
- **Version pinning by consumers** prevents surprises but leads to version sprawl; set a maximum lag, for example two minor versions.

**Where this stops working:** when the cost depends on how each service logs: volume, payload size, cardinality of fields. A library can be efficient per call while a service logs ten times too much. That needs per-service log budgets and sampling, not only library benchmarks.

**Edge cases and exceptions:**

- **Transitive upgrades.** A service can pick up the new library through another package without anyone choosing it. Lock files and a bill of materials per build make that visible, and the ring rules apply to transitive versions too.
- **Telemetry back-end costs move too.** A library that emits more spans or fields raises ingestion and storage bills even if CPU is flat. Include events per request and bytes per event in the contract.

#### Follow-up question and quick answer

> **Follow-up:** A division head says the platform team shouldn't be allowed to touch their services' dependencies at all. How do you respond?
>
> **Quick answer:** Agree on control, not isolation: the division signs off ring 3 for its critical services and can pin a version within the agreed lag. In return, it stays on supported versions, because divergent logging libraries cost more in security patches and telemetry gaps than one well-governed shared one.

> 🔗 **Go deeper:** [Q307. Fleet CPU creeps nine percent with no culprit](#perf-m06/h-q307-fleet-cpu-creeps-nine-percent-with-no-culprit) · [Q305. Twelve percent benchmark noise hides pricing regressions](#perf-m06/h-q305-twelve-percent-benchmark-noise-hides-pricing-regressions) · [Q129. Autoscaler quietly absorbs a search regression](#perf-m03/h-q129-autoscaler-quietly-absorbs-a-search-regression)

> **Mini-challenge:** A banking group's platform team proposes one rule for all 400 services: fail any pull request whose benchmark is more than 2% slower than the stored baseline, judged on one run each. The benchmarks run on shared CI agents with 8% run-to-run variation. Last quarter, under a looser 10% gate, fleet CPU per request crept up 6% with no failing build. Predict what the new rule does, and what you'd standardise instead.

<details><summary>Answer</summary>

With 8% noise per run, the difference between two single runs spreads by 8 × √2 ≈ 11.3%. A 2% threshold sits only 0.18 standard deviations out, so about **43% of unchanged builds fail** at random (assuming roughly normal noise), and teams will route around the gate within weeks ([Q309](#perf-m06/h-q309-performance-tests-add-40-minutes-to-every-pull-request)). Detecting 2% honestly needs a standard error of 2% ÷ 2.5 = 0.8%: 8 × √(2 ÷ n) ≤ 0.8 gives n ≥ 200 runs a side ([Q305](#perf-m06/h-q305-twelve-percent-benchmark-noise-hides-pricing-regressions)). Even then, a 6% creep made of many tiny changes stays invisible per PR ([Q307](#perf-m06/h-q307-fleet-cpu-creeps-nine-percent-with-no-culprit)).

Standardise instead: quiet dedicated agents running baseline and candidate interleaved on the same machine (at 2% noise, about 13 runs a side detect 2%); allocation gates on hot paths; strict producer-side gates on shared libraries, whose cost multiplies across every service ([Q312](#perf-m06/h-q312-shared-logging-library-upgrade-raises-fleet-cpu-15-percent)); and always-on profiling that tracks CPU per request by version.

</details>

## Check your understanding

1. **A Standard-tier event hub receives a flood of tiny 100-byte "like" events. Which throughput-unit limit saturates first, and how would you see it?**

<details><summary>Answer</summary>

The event count. Each throughput unit admits 1 MB/s or 1,000 events a second, whichever comes first, so 20 units cap at 20,000 events a second while carrying only 2 MB/s of 100-byte likes. Beyond that, Event Hubs throttles with `ServiceBusy`. You see it as `IncomingMessages` flat at the ceiling while `ThrottledRequests` and client retries climb ([Q269](#perf-m06/h-q269-auto-inflate-ceiling-throttles-viral-event-ingress)).

</details>

2. **What saturates first when a payment gateway enforces exact global per-merchant rate limits in Redis at 80,000 requests a second?**

<details><summary>Answer</summary>

One shard. Each merchant's bucket is one key, and one key lives on one shard, so adding shards never spreads the biggest merchants' traffic. Little's law shows the scale: 80,000 requests a second × 3 ms is about 240 requests waiting on Redis at any moment. On the hot shard, single-server queueing grows as ρ ÷ (1 − ρ): four service times at 80% busy, nineteen at 95% ([Q300](#perf-m06/h-q300-global-rate-limit-counters-become-the-hot-path)).

</details>

3. **What happens if a Fabric capacity's smoothed usage has already filled the next 24 hours when the 06:00 feature refresh starts?**

<details><summary>Answer</summary>

The refresh is rejected. Fabric smooths background operations, including almost all Warehouse operations, Spark jobs and pipelines, over 24 hours. Past 10 minutes of future capacity used, new interactive jobs are delayed; past 60 minutes, they are rejected; past 24 hours, all new requests are rejected, background included. Running jobs carry on, so an evening of analyst queries can block the morning refresh, and the models serve features up to eight hours stale ([Q277](#perf-m06/h-q277-analysts-and-feature-pipelines-on-one-capacity)).

</details>

4. **What happens to the measured p99.9 if a closed-loop load generator meets a 4 ms stall once a second, on a gateway taking 50,000 orders a second?**

<details><summary>Answer</summary>

The stall almost vanishes. A closed loop waits for each reply before sending, so only one order per stall records 4 ms: 1 in 50,000, far inside the 0.1% tail. An open-loop generator sends at a fixed rate and measures from when each order should have been sent: 4 ms ÷ 20 µs = 200 delayed orders, 0.4% of each second's traffic. The true p99.9 is about 3 ms ([Q308](#perf-m06/h-q308-ci-latency-tests-miss-coordinated-omission)).

</details>

5. **A marketplace must generate 3 million product descriptions before peak, alongside a live shopping assistant. Would you run them on the Standard deployment or on global batch, and why?**

<details><summary>Answer</summary>

Global batch. The job isn't too slow; it's in the wrong lane. On Standard it draws on the same quota as the live assistant, so every 429 it causes lands on shoppers. Global batch uses a separate enqueued-token quota at 50% less cost than Global Standard, with a 24-hour target that isn't guaranteed. At up to 100,000 requests a file, that is at least 30 files. Keep a rate-limited Standard lane for new listings that can't wait ([Q280](#perf-m06/h-q280-three-million-product-descriptions-before-peak)).

</details>

6. **Category listing pages look the same to every visitor and peak at 20 times normal traffic. Would you keep client rendering or move to server rendering with edge caching?**

<details><summary>Answer</summary>

Server rendering with edge caching. Render cost scales with cache misses, not traffic: at a 95% hit ratio, a 20R peak sends 20R × 0.05 = R renders to the origin, a normal day's load. With the hero image in the HTML, resource load delay falls from about 2.6 s to 0.1 s, and LCP from 4.1 s to about 1.2 s in the page's illustrative budget. Watch the hit ratio: at 80%, the origin renders 4R ([Q288](#perf-m06/h-q288-client-rendered-listing-pages-miss-lcp-at-4-1-seconds)).

</details>

7. **A vLLM replica capped at 8 concurrent requests serves each in 120 ms, and peak arrivals are 80 a second per replica. What happens, and what does raising concurrency to 64 at 200 ms a request do?**

<details><summary>Answer</summary>

Little's law: throughput = requests in service ÷ time in service. At 8 and 0.12 s that is 8 ÷ 0.12 ≈ 67 a second, below the 80 arriving, so the queue grows by about 13 a second until traffic falls, and p99 becomes mostly waiting. At 64 and 0.2 s it is 64 ÷ 0.2 = 320 a second, four times the arrivals, so the replica runs at about 25% and the queue disappears, even though each request takes longer ([Q281](#perf-m06/h-q281-moderation-gpus-idle-at-35-percent)).

</details>

8. **Using the single-server rule of thumb, how much queueing do brokers at 80% CPU add compared with brokers at 40%, in service times?**

<details><summary>Answer</summary>

Waiting is about ρ ÷ (1 − ρ) service times. At 80%: 0.8 ÷ 0.2 = 4. At 40%: 0.4 ÷ 0.6 ≈ 0.67. Halving the load cuts queueing six-fold. That is why a 5 ms producer linger, which halved broker load in the test, applied only to flows that can tolerate it, could cut the latency-critical flows' queueing by more than the 5 ms they never had added ([Q264](#perf-m06/h-q264-unbatched-tick-publishing-saturates-the-brokers)).

</details>

> **Module 6 is complete.** The answers continue in [Module 7 answers](#perf-m07).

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
