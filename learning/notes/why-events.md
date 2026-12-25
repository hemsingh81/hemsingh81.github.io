---
title: Ch 8 · Event Grid, Event Hubs and Kafka
track: Why This Service?
date: 2026-12-25
summary: A new photo, a new order and the position of a rider are three different kinds of messages. When Event Grid, when Event Hubs, when Service Bus, when a real Kafka, and why the combination of them is often the best answer.
---

Three Azure services have names that sound the same: Event Grid, Event Hubs and Service Bus. Interviewers love this. This page gives you one question that separates them, and the numbers behind each choice. [Service Bus](#why-messaging) has its own chapter, so here it only plays the rival.

## Learning objectives

After reading this page, you'll be able to:

- Tell news, a job and a stream apart, and pick the right service in ten seconds
- Explain why Event Hubs is so fast: partitions, a log, consumer groups and offsets
- Make Event Grid safe against a service that's down, duplicates and wrong order
- Calculate throughput units and partitions for 1,800 or for 5 million events a second
- Defend Event Hubs against your own Kafka, Service Bus and IoT Hub
- Combine all three services in one design, and say why each one is there

## In short

**The choice:** ask what the message is.

- **News** ("a photo has arrived"): **Event Grid**. It pushes the news to all who want it.
- **A stream** ("rider 7 is here, now here, now here"): **Event Hubs**, or Kafka. It stores the stream, and many can read it again.
- **A job** ("pack order 4711"): **Service Bus**. It keeps the job until somebody has done it.

**Not when:** none of them fits a question that needs an answer now. That's a normal call.

All three deliver **at least once**. So each receiver must accept the same event twice.

## The story

Wednesday, 11:15. Ritu, the platform engineer, looks at a bill and then at Rohan.

"You have a function that asks Blob Storage each minute: are there new photos? It lists 60,000 files, 1,440 times a day."

"It works," says Rohan.

"It works, and it's late, and most of the time it finds nothing," says Ritu. "Storage can tell us when a photo arrives. That's Event Grid."

"Great! Then I'll use Event Grid for the riders too. 9,000 phones send their position every 5 seconds."

Kavita looks up. "How many events is that?"

Rohan calculates. "9,000 divided by 5. That's 1,800 a second."

"And who needs them?"

"The map of the customer. The team that plans the routes. And Rahul wants all of them for analysis. For last month too."

"For last month," says Kavita slowly. "So Event Grid pushes 1,800 calls a second to each of the three. If Rahul's program is down on Sunday, what does it read on Monday?"

"Event Grid tries again. For some time."

"For 24 hours. And last month?"

Rohan is quiet for a moment. "Then we need something that keeps the events. Service Bus keeps messages. So why not Service Bus?"

"Good question," says Kavita. "Why not? And why not Kafka, the real one?"

## What it is

**Azure Event Grid** is a delivery service for news. A source says "this happened", and Event Grid calls each subscriber. That's called **push**.

**Azure Event Hubs** is a store for streams. Programs write events at the end of a long **log** (a list where you only add). Readers come and read at their own speed. That's called **pull**. Event Hubs also speaks the protocol of **Apache Kafka**, the best-known open-source system of this kind.

Think of a newspaper office. Event Grid is the news alert on your phone: short, at once, and gone if you don't look. Event Hubs is the archive with all pages in order. Each reader has their own bookmark. Service Bus is the task list of the editors: each task is done by one person and then crossed out.

The comparison stops fitting at the size. An archive for people has some hundred readers. Here, thousands of new pages come in each second. So the archive is split into parallel shelves, the **partitions**.

```mermaid
flowchart TB
  P["9,000 rider phones"] -->|"key = rider number"| H["Event Hubs: positions"]
  H --> P0["Partition 0<br/>oldest to newest"]
  H --> P1["Partition 1<br/>oldest to newest"]
  H --> P2["Partition 2<br/>oldest to newest"]
  P0 --> G1["Consumer group map<br/>reads near the end"]
  P1 --> G1
  P2 --> G1
  P0 --> G2["Consumer group analysis<br/>two hours behind"]
  P1 --> G2
  P2 --> G2
```

Both groups read the same events, and neither disturbs the other. All events of one rider are in one partition, so they stay in order.

## Words you need

| Word | Simple meaning |
|---|---|
| Event | A short fact about something that happened |
| Topic (Event Grid) | The address where a source sends its events. Azure services have a ready one, called a system topic |
| Event subscription | A rule: which events I want, and where they go |
| Handler | The receiver: a function, a web address, a queue, an event hub |
| Push and pull | The service calls you, or you fetch when you're ready |
| Partition | One of several parallel logs. Order is kept only inside one |
| Partition key | A value that decides the partition, for example the rider number |
| Offset | The place of an event in a partition |
| Checkpoint | "I have read up to here", saved by the reader |
| Consumer group | One independent view of the stream, for one application |
| Throughput unit (TU) | The size of Event Hubs Standard: in 1 MB or 1,000 events a second, out 2 MB or 4,096 events a second |
| Retention | How long events are kept |
| Broker | One server of a Kafka cluster |
| Load shedding | Refuse unimportant work on purpose, so that important work survives |

## The parts and settings

Limits are as of December 2026. They change, so check them before you decide. First the settings of Event Grid:

| Setting | What it does | What I'd choose for Mango Basket and why |
|---|---|---|
| Filter | By event type, beginning or end of the subject, or values | Only "blob created", only the container `photos`, only `.jpg` |
| Handler | Where the event goes | A Service Bus queue for photos, because the work takes seconds |
| Retry policy | Up to 30 attempts and 24 hours. Both are default and maximum | Keep it. Shorter only if old news is useless |
| Dead-letter location | A blob container for events that couldn't be delivered. Off at first | On, always, with an alert on new files |
| Tier | Basic pushes, up to 5,000 events a second for a custom topic. Standard (namespaces) can also pull and speaks MQTT, a protocol for devices | Basic is enough for photos |
| Batch | Several events in one call | Off for photos, on for many small events |

And the settings of Event Hubs:

| Setting | What it does | What I'd choose for Mango Basket and why |
|---|---|---|
| Tier | Standard shares machines. Premium has its own part. Dedicated is a whole cluster | Standard: 1,800 small events a second are little |
| Throughput units | Speed limit on Standard, up to 40 | Start with 3, auto-inflate up to 10. It only goes up by itself, never down |
| Partitions | How many readers of one group can work in parallel. Up to 32 on Standard | 16. On Standard you can't change it later, and more partitions cost nothing extra |
| Partition key | What stays in order | Rider number. Never the city: Mumbai would fill one partition |
| Consumer groups | One for each application, up to 20 on Standard | `map`, `routes`, `analysis` |
| Retention | Up to 7 days on Standard, 90 on Premium and Dedicated | 3 days. That covers a weekend with a broken reader |
| Capture | Writes the stream as files to Blob Storage or Data Lake | On. This is Rahul's "last month" |

Capture costs extra on Standard and is included in Premium. It works from the moment you switch it on. Older events aren't added.

## The screens you should know

On these pages you'll see where to add a subscription, and how partitions, units and consumer groups are set.
<!-- shots:start -->

**Event Grid.** Basics tab of a new event subscription.

<img src="shots/eventgrid-create-subscription.webp" width="1400" height="1417" loading="lazy" alt="Event Grid: Basics tab of a new event subscription.">

- **Filter to Event Types**: deliver only the events you need.
- **Endpoint Type**: the handler, here a Web Hook.
- **Managed identity type**: deliver events without stored keys.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-grid/media/blob-event-quickstart-portal/create-subscription.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Event Grid.** Filters tab with subject filtering on an event subscription.

<img src="shots/eventgrid-subject-filter.webp" width="900" height="640" loading="lazy" alt="Event Grid: Filters tab with subject filtering on an event subscription.">

- **Subject Begins With**: only events from this container or path.
- **Subject Ends With**: only files with this ending.
- **Event Schema**: format of the events that are sent.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-grid/media/how-to-filter-events/subject-filter-example.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Event Grid.** Retry policy settings of an event subscription.

<img src="shots/eventgrid-retry.webp" width="1400" height="1520" loading="lazy" alt="Event Grid: Retry policy settings of an event subscription.">

- **Max Event Delivery Attempts**: stops retrying after this many tries.
- **Event Time to Live**: stops retrying when the event is too old.
- **Enable dead-lettering**: without it, failed events are lost.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-grid/media/manage-event-delivery/retry-policy-settings.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**Event Grid.** Dead-letter settings of an event subscription.

<img src="shots/eventgrid-dead-letter.webp" width="1400" height="1497" loading="lazy" alt="Event Grid: Dead-letter settings of an event subscription.">

- **Enable dead-lettering**: keeps events that could not be delivered.
- **Storage Blob Container**: where the undelivered events are saved.
- **MANAGED IDENTITY FOR DEAD-LETTER**: write to storage without a key.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-grid/media/manage-event-delivery/dead-letter-configuration.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**Event Hubs.** Basics tab of the Create Event Hub form.

<img src="shots/eventhubs-create-hub.webp" width="754" height="550" loading="lazy" alt="Event Hubs: Basics tab of the Create Event Hub form.">

- **Partition count**: sets how many consumers can read in parallel.
- **Cleanup policy**: Delete removes old events after the retention time.
- **Retention time (hrs)**: how long events can be read again.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-hubs/media/event-hubs-quickstart-portal/create-event-hub-basics-settings.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Event Hubs.** Capture tab that saves the event stream to storage.

<img src="shots/eventhubs-capture.webp" width="758" height="838" loading="lazy" alt="Event Hubs: Capture tab that saves the event stream to storage.">

- **Capture**: writes events to storage automatically.
- **Time window (minutes)**: a file is written at least this often.
- **Size window (MB)**: a file is written when it reaches this size.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-hubs/media/event-hubs-capture-enable-through-portal/capture-basic-settings.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Event Hubs.** Scale page of an Event Hubs namespace.

<img src="shots/eventhubs-throughput.webp" width="982" height="493" loading="lazy" alt="Event Hubs: Scale page of an Event Hubs namespace.">

- **THROUGHPUT UNITS**: capacity you pay for, shared by all hubs.
- **AUTO-INFLATE**: raises throughput units by itself when traffic grows.
- **Networking**: limit access to your own network.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-hubs/media/event-hubs-auto-inflate/scale-settings.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Amazon EventBridge.** This form sends matching events from an event bus to a target.

<img src="shots/aws-eventbridge-rule.svg" width="760" height="1018" loading="lazy" alt="Amazon EventBridge: This form sends matching events from an event bus to a target.">

- **Event pattern**: only matching events reach the target.
- **Retry attempts**: how many times delivery is tried again.
- **Dead-letter queue**: events that fail delivery are not lost.
- **Execution role**: gives the rule permission to call the target.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-create-rule-wizard.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## Why Event Hubs is so fast

Interviewers like this question, because the answer shows if you understand a log. There are four reasons:

1. **Only adding.** New events go to the end. Nothing is searched, changed or deleted one by one.
2. **Partitions.** Each partition works alone. With enough units, twice the partitions can take about twice the load.
3. **The reader keeps its place.** Event Hubs doesn't remember for each message who has finished it. A queue must do that.
4. **Batches.** Writers and readers move hundreds of events in one call.

The price is on the reader's side. There's no lock for a single event, no delivery count and no DLQ. If event 500 is broken, your code must decide what to do with it.

The next code shows a safe reader for the map. It answers duplicates and wrong order with one condition.

```csharp
processor.ProcessEventAsync += async args =>
{
    var pos = args.Data.EventBody.ToObjectFromJson<RiderPosition>()!;
    // SQL: UPDATE Rider SET Lat = @lat, Lon = @lon, SeenAt = @seenAt
    //      WHERE RiderId = @id AND SeenAt < @seenAt
    await riders.MoveIfNewerAsync(pos, args.CancellationToken);

    if (args.Data.SequenceNumber % 200 == 0)
        await args.UpdateCheckpointAsync();     // save the place, but not for each event
};
```

After a crash, the next reader starts at the last checkpoint. So up to about 200 events of a partition come again. That's fine: an older or equal time changes nothing.

> **Mini-challenge:** 1,800 events a second come in. Each has 300 bytes. Five applications read the whole stream. How many throughput units do you need?

<details><summary>Answer</summary>

In: 1,800 events need 2 units (1,000 each). The size is only 0.54 MB a second. Out: 5 × 1,800 = 9,000 events a second. Two units give 2 × 4,096 = 8,192. That's not enough, so you need 3. Many people forget the reading side.

</details>

## Make Event Grid safe

Event Grid is easy to start, and that's the danger. This is what happens when your service is down:

```mermaid
sequenceDiagram
  participant S as Blob Storage
  participant E as Event Grid
  participant F as Photo service
  participant D as Dead-letter container
  S->>E: photo created
  E->>F: try 1
  Note over F: down, no answer in 30 seconds
  E->>F: again after 10 s, 30 s, 1 min, 5 min
  E->>F: later after hours, up to 24 hours
  E->>D: last try failed, event saved as a file
  Note over D: alert, repair, send again
```

Without the dead-letter container, the last step is "event dropped". And some answers stop the retries at once: 400 (bad request), 413 (too large) and 403 (forbidden). So a wrong permission can lose events in seconds, not in 24 hours.

These six points make the design strong:

- **Dead-lettering on**, with an alert.
- **A queue behind it** for all work longer than a few seconds. Event Grid delivers to Service Bus at once, and the queue waits for the worker.
- **Safe to repeat.** The small photo gets a name made from the original and its version. Doing it twice writes the same file.
- **Don't trust the order.** "Deleted" can arrive before "created". So look at the real state: does the photo exist? For the same blob, compare the `sequencer` value in the event.
- **Test the way** with one small file every few minutes.
- **Compare once a day**: photos without a small version. This finds what everything else has missed.

**Security** has two directions. Senders get the role Event Grid Data Sender, not a key. For delivery, Event Grid uses its own managed identity to write to a queue, an event hub or storage. A web address must be HTTPS, must prove that it wants the events, and should check an Entra token. Event Grid can't push to a private endpoint, so a queue is also the safer way into a closed network.

## Two are better than one

Many good answers use two services. This is the reason for each pair.

| Pair | What happens | Why not one alone? |
|---|---|---|
| Event Grid + Service Bus | A new photo becomes a job in a queue | Event Grid knows about the photo. Only the queue gives a lock, slow and steady work and a DLQ for each job |
| Event Hubs + Event Grid | Capture has written a file, and Event Grid starts the import | Without the news, the import must look for files again and again |
| Event Grid + Event Hubs | Events of many Azure services go into one stream | Event Grid collects, Event Hubs keeps the history for analysis |
| Event Hubs + Service Bus | A program reads the positions and finds "rider has stopped for 10 minutes" | 1,800 positions a second are a stream. The one alarm is a job for a person |

This is the whole of Mango Basket in one picture. Each arrow has a reason that you can say in one sentence.

```mermaid
flowchart TB
  A["Seller uploads a photo"] --> B["Blob Storage"]
  B -->|"news"| EG["Event Grid"]
  EG -->|"job"| Q["Service Bus queue"]
  Q --> W["Workers make small photos"]
  C["Customer orders"] --> OS["Order service<br/>with outbox"]
  OS -->|"job for each service"| T["Service Bus topic"]
  T --> X["Stock, picking, invoice"]
  R["Rider phones"] -->|"stream"| EH["Event Hubs"]
  EH --> M["Live map"]
  EH -->|"Capture"| L["Data Lake for analysis"]
```

"Why three services?" asks the interviewer. "Isn't that too much?" For a small shop, it is. Then say it: start with Service Bus for orders, and add the others when photos and riders really need them.

## Big numbers: millions of events

**Five million devices, one event a second each.** Ask two questions first. How large is an event? And do we need each one? With 500 bytes, 5 million a second are 2.5 GB a second.

- Event Hubs Standard ends at 40 units, so 40 MB a second.
- Microsoft recommends Premium up to about 160 MB a second for one namespace.
- In a Dedicated cluster, one capacity unit takes about 100 to 200 MB a second, and you can scale to 10 yourself.

So 2.5 GB a second needs several large clusters. Make the stream smaller first. Let the device send a change, or ten values in one event. Let a small computer near the machines make averages. This can save more than any setting in the cloud.

And devices need more than a pipe. **Azure IoT Hub** gives each device its own identity, and it can send commands back. Microsoft recommends it for devices, even if the data only goes one way. Event Hubs is the right door when your own servers or apps send the data.

**After the door**, the steps are always the same: read in batches, keep the last value in a fast store, write raw data to the lake, and send only alarms to people.

**From 1,000 to 100,000 events a second.** A custom topic of Event Grid takes 5,000 a second, and a namespace up to 40,000. So 100,000 is a case for Event Hubs Premium or for smaller streams. If a sender gets "server busy", it must wait, retry and keep the events for a moment. For events that may get lost, drop some on purpose: every second position is enough for a map. That's **load shedding**. Orders are never in this group.

**How do you scale Kafka?** The three words are partition, consumer and broker:

- A **topic** is split into partitions, and the partitions are spread over the **brokers** (servers).
- In a normal consumer group, one partition has one reader at a time. With 12 partitions, the 13th reader has nothing to do.
- So: more readers up to the number of partitions. Then more partitions. Then more brokers, if the disks or the network are full.
- But first look for a **hot partition**. If one key has half of all events, new partitions don't help. Then you need a better key.

New partitions have a price: a key can move to another partition. Around this moment, the order of a key isn't safe. The step-by-step plan for ten times the traffic is in [the design chapter](#why-architecture).

> **Mini-challenge:** the map is 5 minutes behind. The event hub has 8 partitions, and 8 readers are running. A colleague starts 8 more. What happens?

<details><summary>Answer</summary>

Nothing gets better. In one consumer group, 8 partitions give work to 8 readers, and the others wait. Look at how long one event takes. Writing 200 positions in one database call helps much more. Then check if one partition is slower than the others, because of its key.

</details>

## Why this one, and not that one

The table shows all rivals. Each one is the best for something.

| Service | The message is | Order | Read again later | Who keeps the place | Speed limit | If a reader fails | You pay for |
|---|---|---|---|---|---|---|---|
| **Event Grid** (Basic, push) | News | No | No | The service pushes | Custom topic 5,000 events a second | Retry up to 24 hours, then dead letters if you set them up | Each event |
| **Event Hubs** | A stream | In a partition | Yes, up to 7 or 90 days | The reader | 1,000 events a second for each unit on Standard | Reads on from its checkpoint | Capacity by the hour |
| Own Kafka | A stream | In a partition | Yes, as long as you have disks | The reader | Your cluster | The same | Servers and people |
| Service Bus | A job | In a session | No | The service, for each message | About 330 small messages a second in a queue on Standard, fewer in a topic, more with Premium | Comes again, then DLQ | Operations, or units by the hour |
| IoT Hub | Data of devices | In a partition | Up to 7 days | The reader | Depends on tier and units | The same | Units by the day |
| Blob list by a timer | Nothing, you look yourself | No | Yes | You | Slower with each file | Next run | Each list operation |

### Event Grid or Service Bus?

**Choose Event Grid when many may be interested, and the sender doesn't care who.** Choose Service Bus when the work must be done.

"Both can send to many. Why not always Event Grid?" These facts decide:

- **Who sets the speed?** Event Grid pushes. In a peak, it calls your service as fast as events come. With Service Bus, the worker takes the next message when it's free.
- **How long is it safe?** Pushing in the Basic tier stops after 24 hours at most. A message in Service Bus waits until its time to live ends, and you choose that time.
- **What can it do with one message?** Service Bus has a lock, sessions, transactions and duplicate detection. A pushed event has none of these. With pull delivery in a namespace, Event Grid also has a lock for each event, and keeps events up to 7 days. Orders still need sessions and transactions, so they stay in Service Bus.

You pay for Service Bus with more setup and a base price. Event Grid costs only when something happens.

**I'd change my mind when** the event is small news, the reaction takes a second, and a daily check can find lost ones. Then a queue is one part too many.

### Event Hubs or Service Bus?

**Choose Event Hubs for telemetry**, which means measurements that arrive all the time. "Service Bus can take messages too. Why not for the riders?" Look at the numbers:

- **Cost for each message.** Service Bus works on each message several times: send, lock, complete. 1,800 positions a second for three readers are 1,800 + 3 × 2 × 1,800 = 12,600 operations a second. Event Hubs takes the stream with 2 or 3 units.
- **Copies.** In a topic, each subscription gets its own copy of each message. In Event Hubs, five readers read the same stored event.
- **History.** Service Bus deletes after "complete". Rahul can't ask for last month.

And one lost position isn't a problem, because the next one comes in 5 seconds. So nobody needs a lock and a DLQ for it.

**I'd change my mind when** each single message has its own result: done, failed, try again. That's a job, also if there are many of them.

### Event Hubs or Event Grid?

**Choose by the question "one event, or a line of events?"** One new photo has a meaning alone. One position of a rider has little meaning, the line has.

- Event Hubs keeps the events, up to 7 days on Standard. Event Grid forgets them after delivery.
- Event Grid can filter for each subscriber. A reader of Event Hubs gets everything in its partition and throws away what it doesn't need.

**I'd change my mind when** a stream has only a few events a minute and the readers are functions or web addresses. Then Event Grid is simpler and there's no hourly price.

### Event Hubs or your own Kafka?

**On Azure with a small team, choose Event Hubs with the Kafka endpoint.** Kafka clients from version 1.0 can connect. Usually only the address and the sign-in change. The facts:

- **Work.** Own Kafka means servers, disks, upgrades, and somebody who wakes up at night. Mango Basket has two platform engineers and no night shift.
- **Features.** Kafka Streams and Kafka transactions are only in preview on Event Hubs, and only on Premium and Dedicated. Own Kafka has them fully.
- **Limits.** On Event Hubs Standard, a namespace has up to 40 units, and the number of partitions is fixed after creation.

A third way is Kafka as a service, for example from Confluent. You get the full Kafka without the servers, but also one more contract.

**I'd change my mind when** the team already uses Kafka Streams, needs topics that keep the last value for ever, or must run the same system in three clouds. More in [Kafka in depth](#messaging-kafka).

### Event Hubs or IoT Hub?

**For real devices, choose IoT Hub.** It has an identity for each device, it can send commands back, and it speaks MQTT. Event Hubs has none of these. If one device is stolen, you switch off that device, not all.

For the rider app, the phone signs in like any other app, and our API writes to Event Hubs. So we don't need device management.

**I'd change my mind when** Mango Basket puts its own sensors into 300 cold rooms. Then I'd put IoT Hub in front.

## The same job on AWS

The pairs are close, but the limits differ. All numbers are defaults, and AWS can raise many of them.

| Azure | AWS twin | The same | What's different |
|---|---|---|---|
| Event Grid | Amazon EventBridge | Rules choose events and send them to targets, 24 hours of retries | EventBridge can archive and replay events. The classic bus has 300 rules and 5 targets for each rule |
| Event Grid with very many receivers | Amazon SNS | Push to many | SNS is simpler and very fast. EventBridge has richer rules |
| Blob events | S3 Event Notifications | A new file starts work | S3 sends to SQS, SNS, Lambda or EventBridge |
| Event Hubs | Amazon Kinesis Data Streams | Partitions are called shards, 1 MB or 1,000 records a second each | Shards can be split and merged. Events stay up to 365 days |
| Event Hubs with Kafka endpoint | Amazon MSK | Kafka clients work | MSK runs the real Kafka software |
| Capture | Amazon Data Firehose | Stream to files | A service of its own |

"SNS or EventBridge?" For a simple fan-out to queues, take SNS. For events of many services and partners with rules on the content, take EventBridge. In both cases, put an SQS queue between the event and slow work. The full comparison is in [Azure and AWS](#why-aws).

## When it breaks

| What happens | First look | First action | Lasting repair |
|---|---|---|---|
| The photo service is down for two days | Failed deliveries, files in the dead-letter container | Bring it back, send the dead letters again | A queue behind Event Grid, a daily check |
| The same photo is processed twice | Event ID in the log | Nothing, if the result is the same | Fixed file names, unique key |
| Events of the riders come late | Distance between the last event and the checkpoint, for each partition | Restart a stuck reader | Batches, more readers up to the partitions |
| "Server busy" when sending | Throttled requests | Raise the units | Auto-inflate, larger batches, Premium |
| One partition is far behind | Events for each partition | Give this reader more power | Another key |
| A broken event stops the reader | The same offset again and again | Save the event elsewhere and go on | An error store and a limit of tries in the code |
| A reader was off longer than the retention | Oldest event against the checkpoint | Load the gap from the Capture files | Longer retention, alert at half of it |
| Too many calls hit a small service | Requests a second from Event Grid | Send the events to a queue | Queue with a maximum of workers |

**When a stream reader falls behind,** there's one number that matters: the **lag**, which means how many events, or how much time, it's behind. A lag that's stable is fine. A lag that grows will hit the end of the retention. Then events are lost, and no error message comes.

**When a business event must not get lost,** the weak place is often before the broker. The program saves the order and dies before it sends the event. No broker can repair that. Use an [outbox](#messaging-outbox).

## Questions they really ask

### Which service?

**A new picture in Blob Storage must start a job. Which Azure service do you use?**
<details><summary>Answer</summary>

Event Grid. Blob Storage tells it about each new file, and Event Grid calls the program that should do the work.

For a small job, that's an Azure Function with the Event Grid based blob trigger. It makes the preview pictures and writes them to another container. If it wrote to the same container, each new picture would start the job again.

For long work or a big peak, I put a queue between them. Event Grid writes to the queue, and the workers take one picture after the other. An event can come twice, so the result has a fixed name and is simply written again.

*Also asked as: "A file is uploaded to Blob Storage and image processing must start. Which Azure service would you use?" · "When an image is uploaded to Blob Storage, automatically start image processing. Which service?"*

</details>

**Why shouldn't I always use Event Grid and not Service Bus?**
<details><summary>Answer</summary>

Because Event Grid brings news, and Service Bus keeps work until it's done. An order is work.

Event Grid pushes at the speed of the events, so a peak hits my service at full force. In the Basic tier, it stops trying after 24 hours at most. It gives no order, and a pushed event has no lock.

With Service Bus, the worker takes the next message when it's free. The message waits, and a bad one goes to the dead-letter queue. Sessions keep the order for one customer. So I take Event Grid for "a file is there", and Service Bus for "ship this order".

*Also asked as: "Why shouldn't I always use Event Grid?"*

</details>

**When would you use Event Grid?**
<details><summary>Answer</summary>

I use Event Grid when something has happened and other programs should hear about it at once. A typical case is a new file in Blob Storage that starts a function.

The events are small, and each one stands alone. Azure services such as Blob Storage send them by themselves, so nobody has to ask again and again. Event Grid filters them and pushes them to a function, a web address or a queue.

I don't use it alone for heavy work. Then a Service Bus queue stands behind it, and the workers choose the speed. I also don't use it for a stream that I want to read again, because it doesn't keep delivered events.

*Also asked as: "In which scenario do you use Event Grid?"*

</details>

**When would you use Event Hubs?**
<details><summary>Answer</summary>

I use Event Hubs for a stream: very many small events that come all the time, such as sensor values, clicks or positions. It keeps them for some days, and several applications can read them at their own speed.

It's fast because the stream is split into partitions, and readers work in parallel. Each application has its own consumer group and its own bookmark. So a report can be two hours behind, and the live map doesn't notice.

I don't use it for single jobs, such as an order. Event Hubs has no lock and no dead-letter queue for one event, but Service Bus has both. For devices, IoT Hub is usually the better choice.

*Also asked as: "In which scenario do you use Event Hubs?"*

</details>

**Event Hubs or Service Bus: when would you choose each?**
<details><summary>Answer</summary>

I choose Event Hubs for a large stream that several applications read, maybe more than once. I choose Service Bus for business messages such as orders, where each one is a job that must be finished.

In Service Bus, each message has its own state: locked, completed or dead-lettered. When the job is done, the message is gone. In Event Hubs, the events stay for a set time, and a reader only moves its bookmark. So I must build the place for bad events myself.

One question decides: is it a measurement or a job? 1,800 rider positions a second go to Event Hubs. "This rider has stopped for 10 minutes" is a job for Service Bus.

*Also asked as: "Event Hubs vs Service Bus"*

</details>

**Millions of log lines a minute. Where do you send them?**

<details><summary>Answer</summary>

Usually to Azure Monitor with Application Insights, through OpenTelemetry, because the team wants to search them. I put Event Hubs in between when several systems need the logs, for example security and a data lake. 3 million lines a minute with 1 KB are about 50 MB a second. That's above the 40 units of Standard, so I'd take Premium. And I ask first which logs nobody reads, and take samples of them.

</details>

**One event, five independent applications. What do you use?**

<details><summary>Answer</summary>

It depends on what they do with it. For jobs that must be done: a Service Bus topic with five subscriptions, each with its own DLQ. For small news: Event Grid with five event subscriptions. For a stream that they read again: Event Hubs with five consumer groups. For "order placed" at Mango Basket I take the topic, because each of the five must finish its work.

</details>

**Orders must be processed reliably. Which service, and why not Event Grid?**

<details><summary>Answer</summary>

Service Bus. An order is a job, and I need a lock, retries at the speed of the worker, and a DLQ for each service. Event Grid stops after 24 hours at most, and it pushes, so a slow service gets even more calls. It's possible to make Event Grid safe with dead letters. But then I build a queue around something that isn't one.

*Also asked as: "Why not Event Grid?" · "Why not Event Grid for orders?"*

</details>

**A file arrives in Blob Storage and an image must be processed. What do you use?**

<details><summary>Answer</summary>

Event Grid tells me about the file, so nobody has to search. If the work takes a second, a function can take the event directly. For heavy work, Event Grid writes into a Service Bus queue, and workers in Container Apps take one after the other. So 10,000 photos from one seller become a longer queue, not a crash.

</details>

**Payments "exactly once". Which service gives you that?**

<details><summary>Answer</summary>

None of them, for the whole way. Each broker can deliver twice, and my worker can crash after calling the bank. So I say "at least once, with one effect". I take Service Bus, save a key for each payment, and send the same key to the bank with each try. The unique key in the database makes the second run harmless.

*Also asked as: "You design a payment system, and for the business perspective each payment is processed exactly once. Which service do you choose?" · "Which service do you use when payment requests must be processed exactly once?"*

</details>

**Queue or stream: what's the difference?**

<details><summary>Answer</summary>

A queue holds work. When it's done, the message goes away, and each message has its own state. A stream holds history. Events stay for a set time, and each reader has a bookmark. For "send this invoice" I use a queue. For "what did all riders do today?" I use a stream. A new reader can start at the beginning of a stream, but not of a queue.

*Also asked as: "Queue vs stream?" · "What is the difference between a queue and a stream?"*

</details>

**Can I use Event Grid and Event Hubs together?**
<details><summary>Answer</summary>

Yes. Event Hubs Capture writes the stream as files to storage, and Event Grid reports each new file.

So the import starts at once. Without Event Grid, it must look for new files again and again. The other direction works too. Event Grid can send the events of many Azure services into one event hub. There, the history stays, and an analysis tool can read it later.

So each service has its own job: Event Hubs stores the stream, and Event Grid tells others that something is new. The limit: two services need more care than one. For a few events a day, Event Grid with a function is enough.

*Also asked as: "Are Event Grid and Event Hubs used together?"*

</details>

### How it works

**What is an event subscription in Event Grid?**

<details><summary>Answer</summary>

It's a rule on a topic. It says which events I want and where they go. For photos: only "blob created", only paths that begin with the container `photos`, to a Service Bus queue. Each subscription has its own retries and its own dead-letter setting. So a new team can add its own rule, and the sender doesn't notice.

*Also asked as: "How do I say which events I want, and where Event Grid should send them?"*

</details>

**The subscriber is down. What happens?**

<details><summary>Answer</summary>

Event Grid waits 30 seconds for an answer and tries again: after 10 seconds, 30 seconds, a minute, and then in longer steps, up to 24 hours or 30 attempts. If the address looks unhealthy, it waits even longer, to protect it. After that, the event goes to a blob container if I've set one, or it's dropped. With a queue as the target, my service can be down for days.

</details>

**Does Event Grid keep the order, or deliver exactly once?**

<details><summary>Answer</summary>

Neither. It delivers at least once and in any order. So my handler asks for the current state and doesn't trust the sequence. For blobs, the event has a `sequencer` value to compare events of the same blob. If I really need order for each customer, I use Service Bus sessions or a partition key in Event Hubs.

</details>

**How do you handle the order of events in general?**

<details><summary>Answer</summary>

First I ask: order of what? Usually only inside one order or one rider. Then I choose this as the session ID or partition key, and everything else runs in parallel. Second, I make the handler strong: each event has a version, and an older version never overwrites a newer one. A total order over everything means one single line, and that's slow.

</details>

**How do you find duplicates?**

<details><summary>Answer</summary>

Often I don't need to. If the work is "set the position to X", twice is the same as once. If the work adds something, for example money, I save the event ID with a unique key in the same transaction. The ID must come from the sender and stay the same in each try. A new ID for each send doesn't help.

*Also asked as: "How do you handle duplicate events?"*

</details>

**Push or pull: when is pull better?**

<details><summary>Answer</summary>

Pull is better when my service decides about the speed, or when it lives in a closed network and nobody may call in. Push is better when events are rare, because nothing runs while nothing happens. Event Grid pushes in the Basic tier and can do both with namespaces. Event Hubs and Service Bus are pull, even if a function makes it look like push.

</details>

### Design

**How do you design an event-driven shop, and why like this?**

<details><summary>Answer</summary>

The order service saves the order and an outbox row, and then sends `OrderPlaced` to a Service Bus topic. Payment, stock and message have their own subscription and their own database.

Why? A slow service doesn't stop the sale, each team can release alone, and a new service can listen without a change. I pay with data that's some seconds old and with harder error search. So each event carries a correlation ID, and I'd start with few services.

</details>

**How do you process millions of IoT events?**

<details><summary>Answer</summary>

Four steps. The door: IoT Hub for devices, with one partition key for each device. The fast way: a reader takes batches, finds alarms, and keeps only the last value. The slow way: all raw events go to a data lake for reports. The action: an alarm becomes a job in Service Bus. The two ways are separate, so a big report can't delay an alarm.

</details>

**Why Event Grid and Service Bus together for photos?**

<details><summary>Answer</summary>

Each does what the other can't. Blob Storage talks to Event Grid by itself, so I don't write code for the news. But making photos smaller takes seconds and can fail. The queue holds the job, gives it to one worker, repeats it and puts broken photos aside. Without the queue, 10,000 uploads at once would become 10,000 calls at once.

</details>

**How do you combine Event Grid, Service Bus and Event Hubs in one architecture?**
<details><summary>Answer</summary>

Event Hubs takes the stream, Event Grid reports the news, and Service Bus holds the jobs. In a shop, these are the positions of the riders, the new product photos, and the paid orders.

The services meet where one kind becomes another. Blob Storage tells Event Grid about a new photo, and Event Grid puts a job into a Service Bus queue. A program reads the positions from Event Hubs. If a rider has stopped for too long, it sends one job to Service Bus.

The limit is the effort. Three services need three kinds of monitoring and knowledge. For a small shop, I start with Service Bus for the orders and add the others when I need them.

*Also asked as: "One design with Event Grid + Service Bus + Event Hubs"*

</details>

**How do you design retries and dead letters?**

<details><summary>Answer</summary>

I sort the errors. A timeout gets some tries with longer and longer pauses. Wrong data gets none and goes aside at once, with the reason. Each service has its own place for dead letters, an owner and an alert at the first one. And a small tool sends them back slowly. In Event Hubs I must build this place myself, because a partition has no DLQ.

</details>

**How do you make an Event Grid architecture resilient?**
<details><summary>Answer</summary>

I put a Service Bus queue behind Event Grid, and I switch on dead-lettering to a storage container. So my service can be down for days, and the events wait for it.

By itself, Event Grid tries for up to 24 hours or 30 times. After that, it drops the event if there's no dead-letter container. Some answers, such as 400, end the tries at once. So I set an alert on new dead-letter files.

The handlers must accept the same event twice and in the wrong order. Once a day, a job looks for gaps, for example photos without a small version. The limit: Event Grid can't save an event that was never sent.

*Also asked as: "How does Event Grid survive a failure?"*

</details>

**How do you guarantee that no business event is lost?**
<details><summary>Answer</summary>

I save the event in an outbox table, in the same transaction as the business data. A relay sends it to Service Bus. The consumer completes the message only after its own work is saved.

This closes the two dangerous gaps: a crash before the send, and a crash during the work. A message that fails too often goes to the dead-letter queue, and an alert calls a person. I also watch the age of the oldest unsent row.

A daily check finds the rest, for example paid orders without an invoice. The price is duplicates, because each step can repeat. So each consumer saves the event ID with a unique key.

*Also asked as: "What do you do so that business events aren't lost?"*

</details>

**How do you secure Event Grid?**
<details><summary>Answer</summary>

Senders sign in with Microsoft Entra ID, and Event Grid delivers to a queue with its own managed identity, so no keys are needed. Each identity gets only the role it needs, for example Event Grid Data Sender on one topic.

A web address that receives events must use HTTPS. It must prove once that it wants the events, and it should check an Entra token. A private endpoint or an IP firewall limits who can send to my topic.

The limit: Event Grid can't push into a private endpoint. For a closed network, I let it deliver to a Service Bus queue, and my service fetches the events there. And the event holds only an ID, no personal data.

*Also asked as: "Which security does Event Grid need?"*

</details>

**How do you scale Kafka, and what is a broker?**

<details><summary>Answer</summary>

A broker is one server of the cluster. A topic is split into partitions that lie on the brokers. I add consumers up to the number of partitions. If that isn't enough, I add partitions, and I accept that keys can move. If the servers are full, I add brokers and spread the partitions. Before all this I look at the key and at the work for one event.

</details>

## Say it in an interview

**1. "Event Grid, Event Hubs or Service Bus?"**

> "I ask what the message means. If it's news, like a new file, I take Event Grid. It pushes to everybody who has a subscription, and I pay for each event. If it's a stream, like positions of riders, I take Event Hubs. It keeps the events for days, and several teams read them at their own speed. If it's a job, like packing an order, I take Service Bus, because I need a lock, retries and a dead-letter queue. In real systems I combine them. For photos, Event Grid brings the news, and a Service Bus queue holds the work, so a big upload can't break the workers."

**2. "Why not Service Bus for telemetry? It's reliable."**

> "Because I'd pay for a promise that I don't need. Service Bus tracks each message: who has it, how often, is it done. With 1,800 positions a second and three readers, that's more than 12,000 operations a second. And after 'complete', the message is gone, so the analysts can't read last week. Event Hubs only adds to a log, and each reader keeps its own place. That's why two or three throughput units are enough. If one position gets lost, the next one comes in five seconds. I'd change the answer if each message had its own result."

**3. "Why Event Hubs and not real Kafka?"**

> "The question is who runs it. We have two platform engineers and no night shift. Event Hubs speaks the Kafka protocol, so our clients and our knowledge still work, but nobody has to patch brokers. I give something up: on the standard tier the number of partitions is fixed, and Kafka Streams is only in preview on the higher tiers. If the team built its logic on Kafka Streams, or if we had to run on three clouds, I'd choose a Kafka service from a specialist. I'd run my own cluster only with a team that wants to do that every day."

## Check your understanding

**1. A partner wants to hear when a delivery is finished. They have a web address and no Azure. What do you use?**

<details><summary>Answer</summary>

Event Grid with their HTTPS address as a subscriber. It handles the retries, and the partner needs no Azure account. The address must first prove that it wants the events. Turn on dead letters, and give the partner a way to ask for missed deliveries, because 24 hours can be too short.

</details>

**2. The analysis reader was broken for 9 days. The retention is 3 days. What now?**

<details><summary>Answer</summary>

Six days are gone from the event hub. But Capture has written all of them as files, so load the gap from there. Then set an alert on the lag: more than one day means that somebody must look. Without Capture, these days are lost.

</details>

**3. For the map, somebody chose the city as partition key. What goes wrong?**

<details><summary>Answer</summary>

There are only 11 cities, so at most 11 partitions get events. Mumbai has the most riders, so its partition is full while others are nearly empty. The reader of Mumbai falls behind. With the rider number as key, 9,000 values spread well, and the order of each rider is still kept.

</details>

**4. A function gets events from Event Grid and answers 400 for photos that are too large. The dead-letter container is off. What is the result?**

<details><summary>Answer</summary>

Event Grid doesn't retry after a 400. The event is dropped, and nobody hears about it. The function should accept the event, save "photo too large" for the seller and answer with success. An error answer is only for problems that a retry can solve.

</details>

**5. The team wants one event hub for orders, "because it's faster". What do you ask?**

<details><summary>Answer</summary>

What happens to one order that fails? In a partition, it blocks the next ones, or the code must put it aside. Do we need a later delivery, a lock or a priority? At 40 orders a second, speed isn't the problem. So Service Bus fits better. An extra stream for the analysts is fine, next to the queue.

</details>

## Key takeaways

- **News, stream or job:** Event Grid, Event Hubs, Service Bus.
- **Event Hubs is fast** because it only adds, works in partitions and lets the reader keep the place.
- **Event Grid gives up after 24 hours.** Turn on dead letters, and put a queue in front of slow work.
- **Partitions limit the readers.** Choose the number and the key with care, because both are hard to change.
- **At least once, everywhere.** The receiver makes it "one effect".
- **Count the reading side too** when you calculate units.

## What next?

- Jobs, locks and sessions: [Service Bus and queues](#why-messaging)
- Where files live and who may read them: [Storage](#why-storage)
- Duplicates and wrong order in SQL: [The money dashboard](#why-scenarios)
- Whole systems with events: [Design questions](#why-architecture) and [event-driven design in depth](#arch-event-driven)

## Sources

- Microsoft Learn, [Compare messaging services](https://learn.microsoft.com/en-us/azure/service-bus-messaging/compare-messaging-services): purpose of the three services, combinations
- Microsoft Learn, [Event Grid delivery and retry](https://learn.microsoft.com/en-us/azure/event-grid/delivery-and-retry): 30 seconds, retry times, 24 hours, codes without retry, no order
- Microsoft Learn, [Event Grid quotas](https://learn.microsoft.com/en-us/azure/event-grid/quotas-limits): 5,000 events a second, namespaces
- Microsoft Learn, [Event Grid pull delivery](https://learn.microsoft.com/en-us/azure/event-grid/pull-delivery-overview): lock tokens, acknowledge, release, reject
- Microsoft Learn, [Authenticate event delivery](https://learn.microsoft.com/en-us/azure/event-grid/security-authentication): managed identity, webhooks, HTTPS
- Microsoft Learn, [Managed identities for Event Grid](https://learn.microsoft.com/en-us/azure/event-grid/managed-service-identity): no delivery to private endpoints
- Microsoft Learn, [Blob Storage events](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-blob-event-overview): filters, sequencer
- Microsoft Learn, [Event Hubs quotas](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas): units, partitions, consumer groups, retention
- Microsoft Learn, [Event Hubs scalability](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability): partitions fixed on Standard, readers and partitions
- Microsoft Learn, [Auto-inflate](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-auto-inflate): only upwards
- Microsoft Learn, [Event Hubs features](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-features): log, checkpoints, consumer groups
- Microsoft Learn, [Event Hubs Capture](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-capture-overview): files, only new events
- Microsoft Learn, [Event Hubs Premium](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-premium-overview): up to about 160 MB a second for a namespace
- Microsoft Learn, [Event Hubs Dedicated](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-dedicated-overview): 100 to 200 MB a second for a capacity unit, 10 units
- Microsoft Learn, [Event Hubs and Kafka](https://learn.microsoft.com/en-us/azure/event-hubs/azure-event-hubs-apache-kafka-overview): client versions, features in preview
- Microsoft Learn, [IoT Hub and Event Hubs](https://learn.microsoft.com/en-us/azure/iot-hub/iot-hub-compare-event-hubs): device identity, commands, recommendation
- Microsoft Learn, [Service Bus throttling](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-throttling): credits for each operation
- AWS, [EventBridge quotas](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-quota.html): rules and targets
- AWS, [EventBridge retry policy](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-rule-retry-policy.html): 24 hours
- AWS, [Kinesis quotas](https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html): shards, 365 days
