---
title: Chapter 5 · Messaging, events, APIs and workflows
track: Azure Services Field Guide
date: 2026-12-02
summary: How HorizonCloud chooses, sets up and secures Azure Service Bus, Event Grid, Event Hubs, API Management, Logic Apps and Data Factory. It has production checklists, reference designs, CLI and Bicep, and two decision tables for messaging and workflows.
---

A customer presses "Pay". A small circle turns, and nothing happens. So they press it again. After this chapter you can say what kind of message stands behind such a button, and choose the Azure service that carries it. You also know what happens to the message when nobody is there to take it.

## Learning objectives

After reading this page, you'll be able to:

- Tell a command, a notice, a stream and a simple job apart.
- Choose between Service Bus, Event Grid, Event Hubs and Queue Storage.
- Handle messages that fail.
- Choose between API Management, Logic Apps and Data Factory.

## In short

Six Azure services carry almost every message, event, API call and timed job that moves between systems in a modern Azure setup. They look similar in the portal. They behave very differently in production.

Think of a city's post and transport system:

- **Azure Service Bus** is **registered post**. Every letter is signed for, tracked and kept until someone takes charge of it. Use it for commands and business actions: "charge this card", "ship this order".
- **Azure Event Grid** is the **doorbell**. Something happened, a small notice goes out, and anyone interested can react. It does not carry the parcel, only the news that the parcel arrived.
- **Azure Event Hubs** is the **moving belt** in a sorting office. Millions of small items pass by, in order within each lane, and you can rewind the belt to see them again. It is for telemetry (measurement data) and streams, not for jobs.
- **Azure API Management (APIM)** is the **front desk** of the building. Nobody enters an office without passing it. It checks identity, limits usage, changes request formats and now counts the tokens your AI models use.
- **Azure Logic Apps** is the **office manager with a very thick phone book**: hundreds of ready-made connectors. It links SaaS (online software) systems, approvals and now AI agents, with little or no code.
- **Azure Data Factory (ADF)** is the **moving van** for data. It moves tables and files on a schedule between databases, data lakes and warehouses. It is still supported, but Microsoft now points new data work to **Fabric Data Factory**.

The chapter explains each service in the same six parts:

- what it is;
- when to use it;
- a production checklist;
- a reference design;
- how to set it up;
- field notes from real failures.

It ends with two decision tables that you can paste into a design review: one for messaging and one for workflows.

> **Aha!** The most common integration mistake on Azure is not a wrong setting. It is the wrong service. These all work in a demo and all cause trouble in production. A command sent through an event service. A job queue built on a stream. A data pipeline built in a workflow tool. Most of this chapter is about choosing the right kind of service before you choose the SKU (size and price level).

> 🔗 **Deep dive:** this chapter is the list of services and their settings. For the theory of delivery promises, order and safe repeats (idempotency), read [Delivery, ordering and idempotency](#messaging-delivery). For a plain English tour of the four messaging services, read [The four Azure messaging services at a glance](#services-messaging/h-the-four-azure-messaging-services-at-a-glance).

## Words you need

| Word | Simple meaning |
|---|---|
| Message | A piece of data one system sends to another |
| Command | A message that says "do this" |
| Event | A message that says "this happened" |
| Queue | A line of messages; one receiver takes each one |
| Topic and subscription | One message copied to several receivers |
| Dead-letter queue (DLQ) | A side queue for messages that could not be processed |
| Idempotent | Safe to run twice; the result is the same |
| Partition | One lane of a stream; order is kept inside it |
| Checkpoint | A bookmark of how far a reader has got |
| API gateway | One front door that checks and limits API calls |
| Policy (APIM) | A rule the gateway applies to a request or reply |
| Managed identity | An identity Azure manages for your app, with no password |
| Private Endpoint | A private network address for an Azure service |
| Workflow | A set of steps that run in order |

## The business problem

It is month 6 at HorizonCloud. Horizon Shop is live in the UK and the EU. Horizon Learn has its first paying customers. Horizon Insights has a test (beta) AI assistant. Then, in one week, five things go wrong.

It starts at 12:00 on Monday, when the flash sale (a short, big discount sale) banner goes live. By 12:04, the checkout p95 (95 out of 100 requests are faster) on Ritu's screen has gone from 300 ms to 9 seconds.

By 12:06, the support team keeps getting the same sentence: "I pressed Pay and nothing happened, so I pressed it again."

Amit is looking at the warehouse service's dashboard. It looks healthy, just slow. "It isn't down," he says. "It's just... thinking." That is the whole problem: one slow service, which the shop waits for directly, has frozen a busy shop.

**Monday.** A flash sale brings ten times the normal traffic to Horizon Shop. The checkout service calls the warehouse service directly over HTTP to reserve stock. The warehouse slows down, checkout requests queue up behind it, and customers see loading circles. Some customers press "Pay" twice. Finance later finds 214 double charges.

**Tuesday.** Months earlier, **Amit** had connected order delivery through an Event Grid custom topic. It was the first thing in the portal that said "events", and it worked the first time. Nobody had told him the difference between an event and a command, because nobody had written it down.

The warehouse webhook (its web address for receiving events) was down for a long weekend of maintenance. Event Grid stopped retrying, and no dead-letter destination (place for failed events) was set up. Forty-one orders disappeared without any record.

**Wednesday.** A marketplace partner wants to sell Horizon Learn courses through its own app. They need an API with keys, usage limits and a test area (sandbox). Today the only "API" is the internal Horizon Learn back end. It is open to the internet with no request limit.

**Thursday.** **Nisha**, the data and AI lead, shows that Horizon Insights writes click data into Azure SQL one row at a time. It costs a lot, it is slow, and it cannot be replayed.

In the same meeting, **Ashok** from FinOps (cloud cost) shows a chart. The AI assistant's token bill doubled in two weeks, and nobody can say which team or customer caused it.

**Friday.** The finance team asks for the nightly ERP (business system) data export to arrive in the data lake by 06:00. Today, someone runs a script on a laptop.

**Vikram**, the CTO, asks you to suggest an integration standard before the next sale. **Ritu**, the cloud platform lead, will own it. **Shweta** from security wants every service private and without passwords. **Sunita**, the CEO, asks one question: "Will the next sale lose orders?"

The answer is the integration layer below. Every arrow you draw in this chapter fixes one of the week's failures.

```mermaid
flowchart LR
  subgraph edge["Edge and partners"]
    PART["Partner app"]
    WEB["Horizon Shop web"]
  end
  APIM["API Management<br/>apim-horizon-prod-uks"]
  subgraph core["Commands and events"]
    SB["Service Bus<br/>orders and payments"]
    EG["Event Grid<br/>notifications"]
  end
  subgraph stream["Streams and data"]
    EH["Event Hubs<br/>clickstream"]
    ADF["Data Factory<br/>nightly ERP"]
  end
  LA["Logic Apps<br/>partner onboarding"]
  AOAI["Azure OpenAI<br/>assistant"]
  PART --> APIM
  WEB --> APIM
  APIM --> SB
  APIM --> AOAI
  SB --> LA
  EG --> SB
  WEB --> EH
  ADF --> LAKE["Azure Data Lake Storage"]
  EH --> LAKE
```

The six services, one job each:

| Week's failure | Root cause | Service that fixes it |
|---|---|---|
| Checkout blocked by the warehouse | A chain of calls that wait for each other | Service Bus queue between checkout and warehouse |
| Double charges | No safe repeat (idempotency), no removal of duplicates | Service Bus duplicate detection, plus a receiver that is safe to repeat |
| 41 lost orders | Commands sent as events, no dead-letter | Service Bus for commands; Event Grid only for notices, with dead-lettering |
| Partner API with no limits | No gateway | API Management with subscriptions, `validate-jwt` (check the sign-in token) and rate limits |
| Click data in SQL | A stream written as rows | Event Hubs with Capture to the lake |
| Token bill doubled | No counting per customer | APIM AI gateway policies |
| ERP script on a laptop | No tool to run and watch jobs | Data Factory today; Fabric Data Factory as the target |
| Partner sign-up by email | A manual process | Logic Apps workflow with an approval step |

## Messaging and events

Say one sentence about your message before you open the portal. Is it "do this", "this happened", or "here is one more fact"?

> [!IMPORTANT]
> Pick the kind of service before the tier. Most failures here are a message in the wrong place.

**In plain English:** each of the three makes a different promise.

- Service Bus promises: *this job will be given to someone and not forgotten*.
- Event Grid promises: *interested systems will hear about this soon*.
- Event Hubs promises: *this fact will be kept, in order within its lane, for anyone who wants to read it during the keeping period*.

Most integration bugs come from relying on a promise that the chosen service never made.

"They're all messages," says Amit. "Why do I need three services?"

"Ask what happens when nobody is there," says Ritu. "Service Bus waits. Event Grid tries again for a while, and then it stops. Event Hubs writes it down and doesn't ask who reads it."

### Azure Service Bus

#### What it is and the problem it solves

**In plain English:** Service Bus is a safe waiting area for work. One part of your system drops off a job. Another part picks it up when it is ready. The job is not thrown away until someone confirms it is done.

Azure Service Bus is a fully managed **message broker** (a service that holds and passes on messages). A sender puts a message in a **queue** (one receiver takes each message) or a **topic** (each **subscription** gets its own copy).

The broker keeps the message safely until a receiver takes it, does the work and **settles** it (tells the broker the result).

**The everyday analogy:** a hospital pharmacy. A doctor writes a prescription and puts it in a tray. The doctor does not wait at the counter while the pharmacist works. If the pharmacist is busy, prescriptions queue up. If one cannot be read, it goes into a separate "question" tray and does not block the others. If the same prescription is dropped in twice within ten minutes, the clerk notices. That is Service Bus: a queue, a **dead-letter queue (DLQ)** and **duplicate detection**.

Where this comparison stops working: a clerk can remember a duplicate for as long as they like. Service Bus remembers `MessageId` values only inside the time window you set (up to seven days). And the second copy must have the *same* ID. A rewritten prescription with a new number gets straight through.

Service Bus solves Monday's and Tuesday's problems:

- **The sender does not wait.** Checkout no longer waits for the warehouse. It sends `ReserveStock` and returns.
- **Peaks are smoothed.** The sale's sudden traffic waits in the queue, and the warehouse works through it at its own speed.
- **Reliability.** A message is removed only after a receiver settles it. So if the receiver crashes during the work, the message comes back for another try.
- **Many broker features.** Sessions for order, scheduled delivery, deferral (set aside for later), transactions, filters on subscriptions, auto-forwarding and a DLQ for each queue or subscription.

##### Tiers and the numbers that matter

Service Bus has three tiers (levels): **Basic**, **Standard** and **Premium**.

| Tier | What you get | Maximum message size | Use it for |
|---|---|---|---|
| Basic | Queues only, on shared servers | Check the current quotas page | Short experiments; almost never production |
| Standard | Queues, topics and subscriptions, sessions, duplicate detection, transactions; shared, pay per operation | **256 KB** | Dev/test, small production loads without network isolation |
| Premium | Your own **messaging units** (capacity), steady delay, network isolation, bigger messages | **1 MB by default, up to 100 MB per entity over AMQP** (1 MB over HTTP) | Production that needs isolation, steady delay or large data |

Remember these three facts:

1. **Standard limits messages to 256 KB.** This includes headers and application properties.
2. **Premium raises the limit for each queue or topic, but only over AMQP** (the main messaging protocol). The default is 1 MB. You can raise it up to 100 MB, but HTTP clients stay at 1 MB. Large messages still slow things down. It is usually better to put the data in Blob Storage and send a pointer (the claim-check pattern).
3. **SBMP retired on 2026-09-30.** SBMP (the Service Bus Messaging Protocol) was Microsoft's own protocol, used by the very old `WindowsAzure.ServiceBus` .NET library. If anything still uses that package, it uses a protocol with no support. Move to `Azure.Messaging.ServiceBus`, which uses AMQP 1.0.

> **Watch out!** The features in each tier change over time. Basic has no topics, sessions or duplicate detection. Private endpoints and IP firewall rules have been Premium-only features. Check the current tier comparison page before you promise a feature to a team.

##### Sessions, DLQ and duplicate detection in one picture

These three features are why teams choose Service Bus and not a simple queue.

- **Sessions** give you **processing in order, one at a time, for each key**. Set `SessionId` to the order number. The broker locks that session to one receiver. So all messages for order 1042 are handled in order by one receiver, while another handles order 1043 at the same time. It is "first in, first out, per customer" without one single slow point.
- **The dead-letter queue** is a side queue that every queue and subscription has. A message goes there when:
  - it has been tried more than the **max delivery count** (each failed try adds one);
  - it expires, and dead-lettering on expiry is on;
  - a subscription filter fails to run;
  - your code puts it there on purpose, with a reason.

  Nothing reads the DLQ for you. You must watch it and send messages again from it.
- **Duplicate detection** remembers every `MessageId` it has seen inside a **history window** you set (for example 10 minutes), and silently drops repeats. It catches the case "the sender timed out and sent again". It does **not** make your receiver safe to repeat. A receiver can still process the same message twice after its lock expires.

For example, follow order 1042 in the picture. Its product code is wrong, so every try fails. In the end it lies in the side queue, until a person corrects the code.

```mermaid
sequenceDiagram
  participant CO as Checkout API
  participant SB as Service Bus queue
  participant WH as Warehouse worker
  participant DLQ as Dead-letter queue
  CO->>SB: Send ReserveStock, MessageId order-1042, SessionId order-1042
  CO->>SB: Retry after timeout, same MessageId
  SB-->>CO: Duplicate dropped inside the history window
  WH->>SB: Accept session order-1042
  SB->>WH: Deliver message, lock held
  WH->>WH: Process, fails on bad SKU
  WH->>SB: Abandon, delivery count rises
  SB->>WH: Redeliver until max delivery count
  SB->>DLQ: Move with reason MaxDeliveryCountExceeded
  Note over DLQ: Alert fires, an operator fixes the SKU and replays
```

> 🔗 **Deep dive:** for PeekLock (lock a message while you work), prefetch, lock renewal and settlement, see [PeekLock: a library loan with a due date](#messaging-service-bus/h-peeklock-a-library-loan-with-a-due-date). Also see [Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer). The limits of duplicate detection are in [Duplicate detection: a bouncer with a short memory](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory).

#### When to use it and when not

**Use Service Bus when:**

- A message is a **command** or a **business action**: something that must take effect exactly once, such as "take payment" or "reserve stock".
- You need **order per key** (sessions), **later delivery** (scheduled messages), **deferral**, or **receive and send as one step** (transactions inside one namespace).
- You need **publish/subscribe with filters**: one `OrderPlaced` topic, where the email service subscribes only to `country = 'UK'`.
- You connect with systems that use **AMQP 1.0**, or Java apps that use **JMS** (a Java messaging standard). JMS 2.0 support has been a Premium feature, so check the current docs.

**Do not use Service Bus when:**

- You need to **replay history**, or let many separate readers read the same stream at their own speed. A message is gone after it is settled. Use Event Hubs or Kafka.
- You move **millions of measurement points per second**. The work the broker does for each message gives Service Bus its promises, but also limits its speed per unit.
- You only need to **react to a change in a resource**, such as "a blob was created". Event Grid does that with much less code.
- You need a **simple, cheap work queue** with no ordering, no DLQ beyond a count of tries, and messages small enough for Queue Storage. Queue Storage costs less and is good enough.

| Compared with | Choose Service Bus if | Choose the other if |
|---|---|---|
| Queue Storage | You need sessions, DLQ, duplicate detection, topics, transactions | You need a cheap, very large waiting list of simple jobs |
| Event Grid | The message is a command that must be processed | The message is a notice that something happened |
| Event Hubs | Each message is a task that one receiver owns | Each event is a data point that many readers replay |
| RabbitMQ on AKS | You want a managed broker | You need AMQP 0-9-1 exchanges and run your own cluster |

"Queue Storage costs less," says Ashok. "Why don't we take it for orders too?"

"One order fails five times," says Ritu. "Where do I find it?"

Ashok looks at the first row again. With Queue Storage, somebody has to build that side queue.

**Worked example: the flash sale as queue maths.** The numbers are illustrative, close to the real ones for the next sale:

| Minute | Checkout sends | Warehouse clears | Queue length |
|---|---|---|---|
| 0 to 10 | 6,000 a minute | 2,500 a minute, rising as KEDA (an auto-scaler) adds copies | Grows to about 35,000 |
| 10 to 11 | Sale traffic falls | 6,000 a minute with all copies running | Peaks near 38,000 |
| 11 to 22 | 500 a minute | 6,000 a minute | Empties to zero |

Three settings come directly from that table:

- The **message time to live** must be much longer than the longest time to empty the queue. Otherwise orders expire while waiting. (They would be dead-lettered, but a customer is still waiting.)
- The **duplicate detection window** must cover all the sender's retries. Checkout tries three times with a 30-second timeout, so 10 minutes is plenty.
- The **lock duration** must be longer than the time to process one message, not the time to empty the queue.

> **Boundary check:** Service Bus gives you a safe hand-over, order per session and a place for failed messages. It does not make work happen exactly once. A receiver can still see a message twice, so your code must be safe to repeat. It is not a database either: you cannot search messages by order number. And one namespace (the container for your queues) is in one region. Geo-disaster recovery without geo-replication moves the namespace's setup, not the messages waiting in it.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | Standard | **Premium**, sized in messaging units. Start with 1, test under load, then set autoscale on CPU or memory |
| Networking | Public endpoint, IP rules if available | `publicNetworkAccess: Disabled`, a **Private Endpoint** in the spoke (branch network), private DNS zone `privatelink.servicebus.windows.net` linked to the hub |
| Identity | Entra ID for developers | **`disableLocalAuth: true`** (no SAS keys), a managed identity for each app, roles **Azure Service Bus Data Sender** and **Azure Service Bus Data Receiver** on the queue or topic, never on the namespace |
| TLS | TLS 1.2 minimum | `minimumTlsVersion: '1.2'` |
| Encryption | Microsoft-managed keys | Your own keys in Key Vault only if a regulator or contract requires it (Premium) |
| Entities | Defaults | Choose `maxDeliveryCount` on purpose (5–10). `deadLetteringOnMessageExpiration: true`. `requiresDuplicateDetection: true` with a window that covers your sender's retries. `requiresSession: true` where order matters. `lockDuration` longer than your p99 processing time (99 of 100 are faster) |
| HA | One region | Zone redundancy (Premium in regions with zones; check the current docs to see if it is automatic). Plus a plan for regions: **Geo-disaster recovery** (copies setup only, with an alias, a fixed name you switch over) or **geo-replication** (copies setup and data; check its current status before you design with it) |
| RPO/RTO | n/a | Decide in writing. With setup-only geo-DR, messages still in the main region are not in the second region |
| Monitoring | Portal metrics | Alerts on **dead-lettered message count > 0**, **age of waiting messages**, **server errors**, **throttled (slowed) requests**, and Premium **CPU and memory per messaging unit**. Diagnostic logs to Log Analytics |
| Cost traps | Standard base charge per namespace | Premium bills every messaging unit **every hour, busy or idle**. A forgotten Premium namespace in a dev subscription costs money every month. Large messages and receivers that ask too often also add operations on Standard |

**Edge cases and exceptions:**

- **Work that takes longer than the lock.** A lock lasts at most five minutes. A handler that takes longer loses the lock. Another worker gets the message, and both process it. Let the processor renew locks automatically. Move really long work behind a claim check or into a workflow.
- **The DLQ does not expire.** Time to live does not apply to dead-lettered messages. So a DLQ that nobody empties grows until it fills the queue's size limit, and sending starts to fail. Alert on it and empty it.
- **One busy session runs one at a time.** A session processes one key at a time. An order that creates hundreds of messages, or a session ID that is really always the same ("UK"), turns a parallel queue into a single line. Use the smallest key that needs order.
- **Scheduled messages are already sent.** A message scheduled for tomorrow is in the queue now. It counts towards limits, and to cancel it you need its sequence number. Save the sequence number.

> **Interview tip:** someone asks, "How do you secure Service Bus?" Say three things in this order:
>
> 1. Turn off SAS keys with `disableLocalAuth`.
> 2. Give each app a managed identity with a data role on its one queue or topic.
> 3. Put the namespace behind a Private Endpoint with public access off.
>
> Candidates who stop at "keep the connection string in Key Vault" are giving a 2019 answer.

#### Reference architecture

HorizonCloud's checkout now sends commands to Service Bus and returns at once. The warehouse, payment and email workers scale with the queue length.

```mermaid
flowchart LR
  subgraph spoke["Shop spoke VNet"]
    CO["Azure Container Apps<br/>checkout API"]
    WH["Azure Container Apps<br/>warehouse worker"]
    PAY["Azure Functions<br/>payment worker"]
    PE["Private Endpoint"]
  end
  subgraph sbns["sb-horizon-shop-prod-uks, Premium"]
    Q1["Service Bus queue<br/>reserve-stock, sessions on"]
    T1["Service Bus topic<br/>order-events"]
    DLQ["Dead-letter queue"]
  end
  KV["Key Vault"]
  ENTRA["Microsoft Entra ID"]
  LAW["Log Analytics"]
  CO -->|"AMQP over private link"| PE
  PE --> Q1
  PE --> T1
  Q1 --> WH
  T1 --> PAY
  Q1 -.-> DLQ
  CO -.->|"managed identity token"| ENTRA
  sbns -.->|"diagnostics"| LAW
  KV -.->|"CMK if required"| sbns
```

Look for the arrow that isn't there. Checkout never calls the warehouse:

- **Checkout** sends `ReserveStock` to a queue with sessions, keyed by order number. Then it publishes `OrderPlaced` to a topic.
- **Warehouse** reads the queue, and KEDA scales it in Container Apps.
- **Payment** reads the topic through a filtered subscription.
- **There are no connection strings** anywhere. Every app signs in with a managed identity.

#### Configure it

This Azure CLI creates a private Premium namespace with no passwords, and a queue with sessions and duplicate detection:

```bash
# Flag names are shape only: confirm with `az servicebus namespace create --help`
RG=rg-horizon-shop-prod-uks
NS=sb-horizon-shop-prod-uks

az servicebus namespace create \
  --resource-group $RG --name $NS --location uksouth \
  --sku Premium --capacity 1 \
  --disable-local-auth true \
  --minimum-tls-version 1.2 \
  --public-network-access Disabled

az servicebus queue create \
  --resource-group $RG --namespace-name $NS --name reserve-stock \
  --enable-session true \
  --requires-duplicate-detection true \
  --duplicate-detection-history-time-window PT10M \
  --max-delivery-count 8 \
  --lock-duration PT1M \
  --enable-dead-lettering-on-message-expiration true \
  --max-message-size-in-kilobytes 1024

# Give the checkout app's managed identity send rights on this queue only
QUEUE_ID=$(az servicebus queue show -g $RG --namespace-name $NS -n reserve-stock --query id -o tsv)
az role assignment create \
  --assignee-object-id "$CHECKOUT_MI_PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
  --role "Azure Service Bus Data Sender" --scope "$QUEUE_ID"
```

The same in Bicep (shape only — check the current API version):

```bicep
param location string = resourceGroup().location
param checkoutPrincipalId string

resource sb 'Microsoft.ServiceBus/namespaces@2024-01-01' = {
  name: 'sb-horizon-shop-prod-uks'
  location: location
  sku: { name: 'Premium', tier: 'Premium', capacity: 1 }
  properties: {
    disableLocalAuth: true
    minimumTlsVersion: '1.2'
    publicNetworkAccess: 'Disabled'
  }
}

resource q 'Microsoft.ServiceBus/namespaces/queues@2024-01-01' = {
  parent: sb
  name: 'reserve-stock'
  properties: {
    requiresSession: true
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    maxDeliveryCount: 8
    lockDuration: 'PT1M'
    deadLetteringOnMessageExpiration: true
    maxMessageSizeInKilobytes: 1024
  }
}

// Azure Service Bus Data Sender (built-in role ID; verify it in your tenant)
resource send 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(q.id, checkoutPrincipalId, 'sb-sender')
  scope: q
  properties: {
    principalId: checkoutPrincipalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '69a216fc-b8fb-44d8-bc22-1f3c2cd27a39')
  }
}
```

Connect the namespace to a Private Endpoint (group ID `namespace`) and a DNS zone group, as in [Chapter 2](#azs-networking). Then the sender code in C# is short, because the SDK (code library) handles AMQP, retries and token renewal:

```csharp
await using var client = new ServiceBusClient(
    "sb-horizon-shop-prod-uks.servicebus.windows.net",
    new DefaultAzureCredential());

ServiceBusSender sender = client.CreateSender("reserve-stock");
var msg = new ServiceBusMessage(BinaryData.FromObjectAsJson(cmd))
{
    MessageId = $"reserve-{cmd.OrderId}",   // deterministic, so duplicate detection works
    SessionId = cmd.OrderId,                // ordered per order
    Subject = "ReserveStock"
};
await sender.SendMessageAsync(msg);
```

> **Try this yourself:** create a Standard namespace in a test area, send a 300 KB message, and read the error. Then create a Premium namespace, raise one queue's maximum message size, and send the same message over AMQP and over the REST (HTTP) endpoint. You will see the HTTP limit yourself.

#### Field notes

> **War story:** in the week of the flash sale, the 214 double charges did not come only from customers double-clicking. The checkout API sent again after a 30-second timeout. Each retry made a new message with a new random `MessageId`. Duplicate detection was on, but it compares `MessageId`, so it found no match. The fix was one line: build `MessageId` from the business key (`reserve-{orderId}`). Amit had copied the SDK sample, which used a GUID (random ID). The platform standard did not yet say otherwise. Ritu added the rule to the standard the same afternoon.

The second most common failure is a DLQ that fills for weeks while nobody looks. For every production queue, make "DLQ count above zero for 15 minutes" an alert that calls the on-call engineer. Ship a tool to resend messages with the first release, not after the first incident.

> 🔗 **Deep dive:** some topics are in [Poison messages, DLQs and sagas](#messaging-failures). These are the job that empties and resends the DLQ, the three-level retry method and sagas (long steps with undo) with Durable Functions. See especially [The Service Bus DLQ drain and replay job](#messaging-failures/h-4-the-service-bus-dlq-drain-and-replay-job). Sizing, throttling and cost are in [Throughput, throttling and the bill](#messaging-service-bus/h-10-throughput-throttling-and-the-bill).

**Interview check:** *"Duplicate detection is on. Why did we still process an order twice?"* In one line: duplicate detection only stops repeated sends with the same `MessageId` inside the window. A receiver whose lock expired during the work gets the message again, so the receiver must also be safe to repeat.

> **Mini-challenge:** during a sale, the warehouse worker's p99 processing time is 75 seconds, because the stock service is slow. The queue has `lockDuration: PT1M` and `maxDeliveryCount: 8`, and the worker does not renew locks. What happens to a message that takes 75 seconds, and what do you change?
>
> <details><summary>Answer</summary>
>
> At 60 seconds the lock expires, and the message shows again. Another worker takes it and starts reserving the same stock while the first is still finishing. Then the first worker's `Complete` fails, because it no longer has the lock. That counts as a failed delivery. So a message can be processed successfully eight times and still end up in the DLQ.
>
> Fix it in three ways:
>
> - turn on automatic lock renewal in the processor, with a maximum renewal time above your worst case;
> - make the reservation safe to repeat, using the order number;
> - alert on "lock lost" errors, so you notice the next slow dependency before the DLQ fills.
>
> </details>

### Azure Event Grid

#### What it is and the problem it solves

**In plain English:** Event Grid tells interested systems that something happened, seconds after it happened. So they do not have to keep checking. It passes on the news, not the thing itself.

Azure Event Grid is a managed **event router** (it sends events to the right places). A **publisher** (an Azure service, your app or a device) says "this happened". Event Grid compares the event with **subscriptions** and **filters**.

Then it delivers it to each **handler**: a webhook, an Azure Function, a Service Bus queue, an Event Hub, a storage queue and so on.

**The everyday analogy:** the doorbell. When it rings, you learn that someone is at the door. The doorbell does not bring the parcel inside. It does not remember who rang yesterday, and it does not wait for you to finish your dinner. If you need the parcel, you go and get it.

In Event Grid, an event is a small JSON notice ("blob `invoice-77.pdf` was created in container `invoices`"). The handler gets the blob if it needs it.

Where this comparison stops working: a doorbell rings once. Event Grid delivers **at least once**. So the same notice can arrive twice, and two notices can arrive in the opposite order to the events. Handlers must cope with both.

The problem it solves is **reacting without checking again and again** (polling). Before Event Grid, a function that processed new files had to list the container every minute. With Event Grid, Blob Storage tells you within seconds, and you pay only for events that happen.

##### Two tiers: Basic and Standard

Event Grid now has two tiers, and they are almost two different products.

| | **Basic tier** | **Standard tier (namespaces)** |
|---|---|---|
| Resources | **Custom topics**, **system topics** (events from Azure services), domains and partner topics | **Namespaces**, which hold **namespace topics** and an **MQTT broker** (MQTT is a light messaging protocol for devices) |
| Delivery | **Push** to handlers (Event Grid sends) | **Pull** delivery (receivers ask, then accept, release or reject, like a light queue) and push to some handlers (check the current docs for the list) |
| Protocols | Publish over HTTPS | Publish over HTTPS, plus **MQTT v3.1.1 and v5.0** for devices and apps |
| Typical use | React to changes in Azure resources; send app notices to many webhooks and functions | IoT (connected devices) and app messages over MQTT; receivers that cannot open a public webhook and want to pull |
| Capacity model | Pay per operation, serverless | Throughput units on the namespace (check the current docs for sizing) |

The Basic tier is a doorbell. The Standard tier adds a **mailbox**. With pull delivery, receivers ask for events when they are ready and confirm them when done. Then they need no public HTTPS address. That address was the biggest problem security teams had with push delivery.

The **MQTT broker** lets devices and apps publish and subscribe over MQTT. You use **topic spaces**, **clients**, **client groups** and **permission bindings** to say who may publish or subscribe to which topic pattern. MQTT messages can be sent into a namespace topic, and from there to Azure services.

**Worked example: the recording kits.** Horizon Learn has 300 recording kits in its studios (illustrative). Each sends a status message every 10 seconds on a topic such as `kits/studio-12/status`.

- One topic space, `kits/+/status`, covers them all.
- A permission binding lets the `kits` client group *publish* there and nothing else. So a stolen kit certificate cannot listen to other kits or send commands.
- Routing sends every status message into the `kit-status` namespace topic.
- The status worker, inside the Learn VNet, *pulls* a group of messages, updates the studio dashboard and confirms them.

If the worker restarts, unconfirmed messages are released and delivered again. So nothing is lost, and no public webhook is needed. That is 30 messages a second, all the time: small for the broker, but far too many to check by hand.

```mermaid
flowchart TB
  subgraph basic["Basic tier"]
    SYS["System topic<br/>Storage account events"]
    CUS["Custom topic<br/>app notifications"]
    SUB1["Event subscription<br/>with filters"]
    SYS --> SUB1
    CUS --> SUB1
    SUB1 -->|"push"| FN["Azure Functions"]
    SUB1 -->|"push"| SBQ["Service Bus queue"]
  end
  subgraph standard["Standard tier namespace"]
    MQTT["MQTT broker<br/>topic spaces"]
    NT["Namespace topic"]
    MQTT -->|"routing"| NT
    NT -->|"pull, acknowledge"| PULL["Worker in a private network"]
    NT -->|"push"| EHB["Event Hubs"]
  end
  DEV["Devices and apps<br/>MQTT v3.1.1 or v5.0"] --> MQTT
```

> 🔗 **Deep dive:** for events compared with messages in plain English, and when Event Grid is the right doorbell, read [Event Grid: the doorbell](#services-messaging/h-event-grid-the-doorbell).

#### When to use it and when not

**Use Event Grid when:**

- You want to **react to changes in Azure resources**: a blob created, a resource deleted, a Key Vault secret close to expiry, a container image pushed. System topics give you these with no code on the publisher side.
- You want **light delivery of notices to many handlers**, with filtering by event type or subject.
- You have **devices or apps that use MQTT** and need a managed broker with detailed publish and subscribe rights (Standard tier).
- You want a receiver to **pull events from a private network** without opening a webhook (Standard tier).

**Do not use Event Grid when:**

- The message is a **command that must not be lost**, and must be processed in order or take effect exactly once. Push delivery retries for a limited time, then drops or dead-letters the event. Use Service Bus.
- You need **high-volume streaming** with replay. Use Event Hubs.
- You need to **keep events a long time**. Event Grid routes; it does not store.
- You want **order**. Event Grid does not promise delivery order.

| Compared with | Choose Event Grid if | Choose the other if |
|---|---|---|
| Service Bus | The message means "something happened", and you can check and fix a missed event | The message means "do this", and it must be done |
| Event Hubs | Separate events, low to medium volume, that start actions | Non-stop, high-volume streams that you analyse or replay |
| IoT Hub | You need a standard MQTT broker for publish/subscribe between devices and apps | You need device twins (a cloud copy of device state), device management and commands to each device (check the current IoT Hub docs) |
| Checking on a timer | Always, if the source sends events | Only if the source has no events |

**Worked example: Tuesday's lost orders, against the retry policy.** The order flow's push subscription used Event Grid's default retry policy. These are the same values the CLI below sets: up to 30 delivery tries and an event time to live of 1,440 minutes (24 hours).

| Time | What happened |
|---|---|
| Friday 18:00 | The warehouse webhook goes down for its maintenance weekend |
| Friday 18:00 onwards | Event Grid tries each new order event again, waiting longer each time |
| Saturday 18:00 | The first events reach their 24-hour time to live and are no longer retried |
| Saturday to Monday | No dead-letter destination exists, so each expired event is dropped |
| Monday 09:00 | The webhook comes back. 41 orders never arrive, and nothing shows that they existed |

"So the bell rang for 24 hours, and nobody opened," says Sunita. "And then?"

"Then it stopped," says Ritu. "It isn't broken. That's the setting. We never chose a place for the events that nobody took."

With a dead-letter container, the same weekend ends with 41 JSON files in Blob Storage and a resend job. With Service Bus as the destination, it ends with 41 messages waiting in a queue. HorizonCloud chose that design.

> **Boundary check:** Event Grid promises to try to deliver, not to deliver. Push retries stop after a number of tries and a time limit. Order is not promised. The Basic tier does not keep events for later reading. For example, a lost "photo uploaded" notice means one missing small picture. A lost order means a customer who paid and waits. If losing one event would hurt a customer, use Event Grid only to trigger, and make the work land somewhere safe.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | Basic for Azure resource events | Basic for system and custom topics. **Standard namespaces** where you need MQTT or pull delivery |
| Networking | Public publishing address | Custom topics and namespaces: **public network access off**, **Private Endpoint** for publishing. To reach private handlers, deliver to Service Bus, Event Hubs or Storage queues with a **managed identity**, not to a webhook on the internet |
| Identity | Access keys for quick tests | **Turn off key sign-in** on custom topics and namespaces. Publishers use Entra ID with the **EventGrid Data Sender** role. Give the topic a **managed identity** and give it the sender role on the destination (for example Service Bus Data Sender) |
| Webhook security | Validation handshake (a first check message) | Protect webhooks with Entra ID, check the token in the handler, and prefer Azure destinations over public webhooks |
| Schema (event format) | Event Grid schema | **CloudEvents 1.0** (an open standard format) for new work. It works across clouds and is the format namespace topics use (check the current docs) |
| Reliability | Defaults | **Dead-lettering to a Blob container** on every subscription. A **retry policy** with a sensible maximum of tries and time to live. Alerts on **dead-lettered events** and **dropped events** |
| Filtering | None | Filter on event type and subject, so handlers do not receive and throw away most events (you pay for each delivery) |
| HA | n/a | The Basic tier has some failover to another region for some resources; check the current docs. For critical flows, put events into Service Bus. Event Grid is then the trigger, not the record |
| Cost traps | Very small | Subscriptions with no filter that send every event to a handler that ignores most. Retries to a dead webhook also cost operations. On Standard, you pay for throughput units even if you do not use them |

**Edge cases and exceptions:**

- **The same event twice.** Delivery is at least once. So the invoice reader may see `invoice-77.pdf` created twice. Use the blob's name and ETag (version stamp) as the key, so the second run does nothing.
- **A slow webhook looks like a dead one.** Event Grid waits a limited time for a success reply (about 30 seconds; check the current docs). Then it counts the try as failed and tries again, while the slow handler carries on. Reply quickly and put the work in a queue.
- **Overwrites send events again.** Uploading a blob again with the same name creates a new blob-created event. If suppliers send files again, the handler must decide if a newer version means "process again" or "ignore".
- **Validation fails behind sign-in.** A new webhook must answer Event Grid's validation handshake. A handler that asks for a token before it reads the request never completes it, and the subscription is never created. Prefer managed identity delivery to Azure destinations.

> **Watch out!** Push delivery to a dead webhook does not keep events forever. When the retry policy is used up, an event is dead-lettered (if you set a destination) or dropped. Tuesday's 41 lost orders happened exactly this way. HorizonCloud's new rule: **no subscription without a dead-letter destination**, enforced by Azure Policy.

#### Reference architecture

HorizonCloud uses both tiers. Basic system topics react to new invoices in Blob Storage. A Standard namespace with MQTT carries status messages from the recording kits in Horizon Learn's studios.

```mermaid
flowchart LR
  ST["Storage Account<br/>sthorizoninvoicesprod"]
  SYS["Event Grid system topic<br/>blob created"]
  SBQ["Service Bus queue<br/>invoice-ingest"]
  FN["Azure Functions<br/>invoice parser"]
  DL["Blob Storage<br/>dead-letter container"]
  KIT["Recording kits<br/>MQTT v5"]
  NS["Event Grid namespace<br/>egns-horizon-learn-prod-uks"]
  WK["Azure Container Apps<br/>kit status worker"]
  PE["Private Endpoint"]
  ST --> SYS
  SYS -->|"push with managed identity"| SBQ
  SYS -.->|"after retries"| DL
  SBQ --> FN
  KIT -->|"MQTT over TLS"| NS
  WK -->|"pull over private link"| PE
  PE --> NS
```

Look at the pattern on the left: **Event Grid triggers, Service Bus holds**. The system topic puts the "blob created" notice into a Service Bus queue, using the topic's managed identity. The function reads the queue, with full DLQ and retry support.

If the function is down for a weekend, nothing is lost: the notices wait in the queue.

#### Configure it

This sets up a system topic on a storage account. It delivers CloudEvents to a Service Bus queue and has a dead-letter container. The option names show the shape only, so check with `--help`:

```bash
RG=rg-horizon-shop-prod-uks
ST_ID=$(az storage account show -g $RG -n sthorizoninvoicesprod --query id -o tsv)
SBQ_ID=$(az servicebus queue show -g $RG --namespace-name sb-horizon-shop-prod-uks -n invoice-ingest --query id -o tsv)

az eventgrid system-topic create \
  --resource-group $RG --name egst-horizon-invoices-prod-uks \
  --location uksouth --topic-type Microsoft.Storage.StorageAccounts \
  --source "$ST_ID" --mi-system-assigned

# Grant the system topic's identity "Azure Service Bus Data Sender" on the queue, then:
az eventgrid system-topic event-subscription create \
  --resource-group $RG --system-topic-name egst-horizon-invoices-prod-uks \
  --name invoices-to-sb \
  --delivery-identity systemassigned \
  --delivery-identity-endpoint-type servicebusqueue \
  --delivery-identity-endpoint "$SBQ_ID" \
  --included-event-types Microsoft.Storage.BlobCreated \
  --subject-begins-with /blobServices/default/containers/invoices/ \
  --event-delivery-schema cloudeventschemav1_0 \
  --deadletter-identity systemassigned \
  --deadletter-identity-endpoint "$DL_CONTAINER_ID" \
  --max-delivery-attempts 30 --event-ttl 1440
```

This is a Standard namespace with MQTT turned on, in Bicep (shape only — check the current API version and property names):

```bicep
resource egns 'Microsoft.EventGrid/namespaces@2025-02-15' = {
  name: 'egns-horizon-learn-prod-uks'
  location: 'uksouth'
  sku: { name: 'Standard', capacity: 1 }
  identity: { type: 'SystemAssigned' }
  properties: {
    publicNetworkAccess: 'Disabled'
    minimumTlsVersionAllowed: '1.2'
    topicSpacesConfiguration: {
      state: 'Enabled'
    }
  }
}

resource kitTopic 'Microsoft.EventGrid/namespaces/topics@2025-02-15' = {
  parent: egns
  name: 'kit-status'
  properties: {
    inputSchema: 'CloudEventSchemaV1_0'
    eventRetentionInDays: 1
  }
}

resource kitSub 'Microsoft.EventGrid/namespaces/topics/eventSubscriptions@2025-02-15' = {
  parent: kitTopic
  name: 'status-worker'
  properties: {
    deliveryConfiguration: {
      deliveryMode: 'Queue'          // pull delivery
      queue: {
        receiveLockDurationInSeconds: 60
        maxDeliveryCount: 10
      }
    }
  }
}
```

#### Field notes

> **War story:** Tuesday's lost orders did not happen because of careless work. Amit chose Event Grid because the portal called it "events". The order flow worked in testing, and the platform had no rule that said "commands go to Service Bus". Event Grid did what it is designed to do. The fix had three parts: move commands to Service Bus, add dead-letter destinations to all other subscriptions, and add an Azure Policy that blocks subscriptions without one.

A second common failure is a handler that does slow work inside the webhook call. Event Grid expects a quick success reply. Slow handlers cause timeouts, retries and double processing. Reply fast and queue the work.

> 🔗 **Deep dive:** for how Event Grid, Service Bus and Event Hubs work together in one design, see [The rest of the Azure family](#messaging-choosing/h-the-rest-of-the-azure-family).

**Interview check:** *"Why would you put Service Bus behind Event Grid, instead of sending Event Grid straight to a Function?"* In one line: Event Grid retries only for a limited time and does not store events. Service Bus keeps them safely and has a DLQ. It also controls how many run at once when the receiver is slow or down.

> **Mini-challenge:** six weeks after launch, the finance team finds three invoices that were read twice. Each made a double line in the pricing database. Is Event Grid broken, and where should the fix go?
>
> <details><summary>Answer</summary>
>
> Event Grid is not broken. It delivers at least once, and the Service Bus queue behind it can also deliver again after a lock expires. The fix goes into the invoice reader. It should be safe to repeat: record each processed blob by name and ETag, or use a database upsert (insert or update) keyed on the invoice number. Then a second delivery finds the work already done. Duplicate detection on the queue helps only if the event's ID is used as the `MessageId`, and even then only inside its window.
>
> </details>

### Azure Event Hubs

#### What it is and the problem it solves

**In plain English:** Event Hubs is a very fast diary for huge numbers of small events, where you can only add to the end. Many readers can read the same diary at their own speed, and read old pages again. Old pages are removed when the keeping period ends.

Azure Event Hubs is a managed **event streaming** service split into partitions.

- Producers add events to an **event hub**, which is split into **partitions**.
- Each partition is an ordered log that you can only add to.
- **Consumer groups** (teams of readers) each read the log on their own. Each keeps its own position (a **checkpoint** or **offset**).
- Events stay for the keeping period, whether or not anyone has read them.

**The everyday analogy:** the moving belt in a sorting office. Parcels move along several belts (partitions). Each team (consumer group) has its own camera on the belts and its own bookmark. The fraud team can rewind its camera to last Tuesday without disturbing the data team. Nothing is "taken" off the belt. Items just fall off the end when the keeping period ends.

Where this comparison stops working: on a real belt, a team can lift one broken parcel off and continue. A reader's bookmark on an Event Hubs partition can only move forward. So one event it cannot handle stops that whole lane until the code skips it on purpose.

Event Hubs solves Thursday's problem. Horizon Insights' click data is a very large flow of small, separate facts. Writing each one as a row in Azure SQL meant one transaction per click. With Event Hubs:

- the website sends events in groups to the hub;
- **Capture** writes them to the data lake as files every few minutes;
- a streaming job calculates live dashboards.

Analysts can replay a day of clicks into a new model without asking anyone to send anything again. For example, on Monday you find a mistake in the code that counts visits. You correct it, put the bookmark back to Saturday, and read the whole weekend again.

##### Tiers

| Tier | Capacity unit | What it adds | Kafka endpoint |
|---|---|---|---|
| **Basic** | Throughput units (TUs, blocks of capacity) | Entry level, few consumer groups and a short keeping period | **No** |
| **Standard** | Throughput units, **auto-inflate** (grows automatically) | Kafka endpoint, Capture, more consumer groups | **Yes** |
| **Premium** | **Processing units (PUs)** | Your own separate resources, longer keeping period, more partitions, **geo-replication**, Kafka compression, and preview Kafka transactions and Kafka Streams | **Yes** |
| **Dedicated** | **Capacity units (CUs)** | A cluster only for you, the highest scale and keeping period, geo-replication | **Yes** |

Numbers from the current tier comparison:

- Basic and Standard allow **up to 20 TUs that you set yourself**. Standard can go to **40 TUs if you ask support**.
- The exact limits for keeping period, partitions and consumer groups change for each tier. Check the current quotas page before you choose a size.

##### The Kafka endpoint

Standard, Premium and Dedicated namespaces have an **Apache Kafka endpoint** (an address that speaks the Kafka protocol). Existing Kafka clients (Kafka 1.0 and later) connect on **port 9093 with SASL_SSL**. You change only settings, not code. The ideas match one to one:

| Kafka | Event Hubs |
|---|---|
| Cluster | Namespace |
| Topic | Event hub |
| Partition | Partition |
| Consumer group | Consumer group |
| Offset | Offset |

You sign in with **OAuth 2.0 through Microsoft Entra ID** (SASL `OAUTHBEARER`, the recommended way) or a SAS connection string (SASL `PLAIN`).

- **Kafka Streams** and **Kafka transactions** are still public preview, only on Premium and Dedicated.
- **Compression** on the Kafka endpoint is Premium and Dedicated only, and only gzip.
- Delivery is **at-least-once**. Producers that are safe to repeat (idempotent) are supported, and consumers must also be safe to repeat.

> **Boundary check:** the Kafka endpoint speaks the Kafka protocol; it is not a Kafka cluster. There are no brokers (Kafka servers) to tune and no ZooKeeper or KRaft. Features such as Kafka Streams and transactions are preview, on the upper tiers only. Before a team connects an existing Kafka application to it, list every Kafka feature the app and its tools use (compaction, Connect, admin APIs, compression types). Check each one against the current Event Hubs docs.

> **Aha!** "We use Kafka" and "we need to run Kafka" mean different things. If your teams want the Kafka client API and tools, the Event Hubs Kafka endpoint gives that, with no brokers to patch. If they need Kafka Connect clusters, compacted topics used as a database, or detailed broker tuning, you need Confluent Cloud or Kafka that you run on AKS.

##### Capture

**Capture** writes the stream to **Azure Blob Storage or Azure Data Lake Storage Gen2** automatically. You choose the window by time or size (for example every 5 minutes or every 300 MB, whichever comes first).

Files are written in Avro format. You can get other formats through the no-code editor and Stream Analytics (check the current docs).

Capture also works with events sent over the Kafka endpoint. It is the cheapest way to get a stream into the data lake for batch processing. It turns the hub's short keeping period into an archive with no limit.

But watch the number of files. Capture writes one file for each partition in each window. 16 partitions with a five-minute window is 16 times 288, about 4,600 files a day. Many are small on a quiet night.

Spark reads thousands of small files slowly. So the bronze-to-silver job (raw data to cleaned data) should join them, or use a longer window where you can wait. Capture can also skip empty files; check the current option name before you depend on it.

```mermaid
flowchart LR
  P1["Web front end<br/>AMQP producer"] --> EH
  P2["Kafka producer<br/>port 9093"] --> EH
  subgraph EH["Event Hubs namespace, event hub clickstream"]
    PA["Partition 0"]
    PB["Partition 1"]
    PC["Partition N"]
  end
  EH -->|"consumer group live"| SA["Stream Analytics<br/>live dashboard"]
  EH -->|"consumer group features"| DBX["Azure Databricks<br/>feature pipeline"]
  EH -->|"Capture, every 5 min"| ADLS["Azure Data Lake Storage<br/>bronze"]
```

> 🔗 **Deep dive:** for partitions, consumer groups, checkpoints and the Kafka endpoint with Entra ID, see [Kafka and Azure Event Hubs](#messaging-kafka). Read especially [Event Hubs: Kafka-shaped, Azure-managed](#messaging-kafka/h-event-hubs-kafka-shaped-azure-managed) and [Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id).

#### When to use it and when not

**Use Event Hubs when:**

- You take in **telemetry, click data, logs or IoT data** in large amounts.
- **Many separate readers** need the same data, each at its own speed.
- You need **replay**: rebuild a model, fill a table with past data, or process again after a bug.
- Your teams use **Kafka clients** and you want a managed endpoint.
- You need **change data capture** events from databases (a record of each change, for example Debezium over the Kafka endpoint) to flow into a lakehouse.

**Do not use Event Hubs when:**

- Each message is a **job** that one worker must own, with retry and dead-lettering per message. Event Hubs has no confirm per message and no DLQ. One bad event stops a partition's checkpoint until your code skips it or sets it aside. Use Service Bus.
- You need **TTL, scheduling or deferral for each message**. Those are broker features.
- There is little traffic and you only need notices. Event Grid is simpler.
- You want a database. A compacted log cannot answer queries. Put the data into a lakehouse or Eventhouse (a fast store for event data).

| Compared with | Choose Event Hubs if | Choose the other if |
|---|---|---|
| Service Bus | A stream of facts, many readers, replay | Jobs that are confirmed one by one, with a DLQ |
| Event Grid | Large volume, in order per partition, kept for a time | Separate reactions, pushed to handlers |
| Self-managed Kafka on AKS | You want a managed way to receive data with the Kafka protocol | You need all Kafka features, Connect clusters and broker tuning |
| Fabric Eventstreams | You need an Azure data entry point for many readers outside Fabric | Your readers are in Fabric and you want to send data to Eventhouse or a Lakehouse with no code (each eventstream uses an Event Hubs namespace anyway) |

**Worked example: sizing the click data hub.** The illustrative peak from the sale weekend is 8,000 events a second, about 0.5 KB each.

1. **Bandwidth:** 8,000 times 0.5 KB is about 4 MB a second coming in.
2. **Throughput units:** one TU handles about 1 MB a second or 1,000 events a second coming in, whichever fills first (check the current quotas). Bandwidth needs 4 TUs; the number of events needs 8. The event count is the limit: 8 TUs at peak.
3. **Auto-inflate:** start at 2 and allow up to 10, so the peak fits with a little spare. Ashok's weekly check lowers it again afterwards.
4. **Partitions:** the Stream Analytics job and the Databricks data pipeline each want up to 16 readers working at once at peak. So use 16 partitions, keyed by browser session.
5. **Keeping period and Capture:** 72 hours covers a long weekend when a reader is down. Capture writes every five minutes, so the data lake has everything forever.

> **Boundary check:** Event Hubs keeps order inside one partition, not across the whole hub. It does not know if each event was processed. You manage checkpoints, per consumer group. You can replay only inside the keeping period (or from Capture files). The number of partitions is hard to change, so your first choice is almost permanent.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | Standard, 1 TU | **Standard with auto-inflate** for medium traffic with peaks. **Premium** when you need separation, a longer keeping period, geo-replication or Kafka compression. **Dedicated** for very large, steady traffic |
| Partitions | 2–4 | Choose for the **most readers that will work at the same time**, not today's load. Later it is hard or impossible to reduce the number, and on lower tiers hard to change at all. Check the current docs |
| Networking | Public | `publicNetworkAccess: Disabled`, a **Private Endpoint** (`privatelink.servicebus.windows.net`, the same zone Service Bus uses). Allow trusted Microsoft services only if Capture or another Azure service needs it |
| Identity | Entra ID | **`disableLocalAuth: true`**. Producers get **Azure Event Hubs Data Sender** on the hub; readers get **Azure Event Hubs Data Receiver**. Kafka clients use `OAUTHBEARER` with a managed identity |
| TLS | 1.2 | `minimumTlsVersion: '1.2'` |
| Capture | Off | On for any stream that must reach the data lake. Give the namespace a managed identity with **Storage Blob Data Contributor** on the target container |
| Consumers | One group | **One consumer group for each separate application**. Never share a group between two apps |
| Checkpointing | In memory | In Blob Storage with `EventProcessorClient`, or Kafka offsets. Save the checkpoint after processing, not before |
| HA and DR | One zone | Zone redundancy where supported. **Geo-replication** (Premium and Dedicated): either synchronous with RPO 0 (no data loss) or asynchronous with a set maximum delay; you decide when to switch; one namespace address. Kafka clients need Kafka 2.1.0+ or librdkafka 2.1.0+ for geo-replication. The older **Geo-disaster recovery** feature also exists. It is often described as copying setup only, so check the current docs |
| Monitoring | Portal | Alerts on **throttled requests**, **bytes in and bytes out**, **how far behind readers are on each partition**, **Capture backlog** and **server errors** |
| Cost traps | n/a | **Auto-inflate raises TUs but does not lower them by itself** (check the current docs). You keep paying the highest level until you lower it. Capture costs extra on Standard. Too many partitions on Premium hubs waste PUs. A consumer group that keeps reading from the start costs data transfer |

**Edge cases and exceptions:**

- **A hot partition key.** A bot with one session ID sends 2,000 events a second, all to one partition. Its reader falls behind while the others do nothing. Watch the incoming rate per partition, and limit or redirect bad keys where events are received.
- **No partition key means no order.** Events without a key are spread one by one across partitions. So one visitor's clicks arrive on different partitions in any order. Send the session ID as the key whenever order matters.
- **When you save the checkpoint decides what goes wrong.** Save before processing, and a crash loses events. Save after, and a crash processes them again. Choose after, and make readers safe to repeat.
- **A reader down for longer than the keeping period.** Say the data pipeline is broken for four days with 72 hours kept. Then the oldest day is gone from the hub. Capture is the safety net: replay from the data lake files.

> **Interview tip:** if asked "how many partitions?", do not just give a number. Say: "Partitions limit how many readers can work at once, and keep order per key. I size for the peak number of readers with some spare. I choose a partition key that spreads load evenly. And the number is hard to change later." Then give a number for the workload in the question.

#### Reference architecture

This is Horizon Insights' click data flow after Thursday:

```mermaid
flowchart LR
  subgraph web["Shop and Learn front ends"]
    FE["Azure Container Apps<br/>collector API"]
  end
  APIM["API Management<br/>public collector route"]
  subgraph ehns["evhns-horizon-insights-prod-uks, Standard"]
    EH["Event Hubs<br/>clickstream, 16 partitions"]
  end
  PE["Private Endpoint"]
  ADLS["Azure Data Lake Storage<br/>bronze/clickstream"]
  ASA["Stream Analytics<br/>sessions per minute"]
  DBX["Azure Databricks<br/>silver and gold"]
  LAW["Log Analytics"]
  APIM --> FE
  FE -->|"batched AMQP, managed identity"| PE
  PE --> EH
  EH -->|"Capture, Avro"| ADLS
  EH -->|"consumer group dashboards"| ASA
  ADLS --> DBX
  ehns -.->|"diagnostics"| LAW
```

The collector API groups events by browser session and sends them with the session ID as the **partition key**. So each visitor's clicks stay in order. Capture puts the raw files in the bronze (raw) area. Databricks builds silver (cleaned) and gold (ready to use) tables from them.

#### Configure it

This is a Standard namespace with auto-inflate, a hub with Capture, and sign-in with Entra only (the option names show the shape only, so check with `--help`):

```bash
RG=rg-horizon-insights-prod-uks
NS=evhns-horizon-insights-prod-uks

az eventhubs namespace create \
  --resource-group $RG --name $NS --location uksouth \
  --sku Standard --capacity 2 \
  --enable-auto-inflate true --maximum-throughput-units 10 \
  --disable-local-auth true \
  --minimum-tls-version 1.2 \
  --public-network-access Disabled

az eventhubs eventhub create \
  --resource-group $RG --namespace-name $NS --name clickstream \
  --partition-count 16 \
  --cleanup-policy Delete --retention-time-in-hours 72 \
  --enable-capture true --capture-interval 300 --capture-size-limit 314572800 \
  --destination-name EventHubArchive.AzureBlockBlob \
  --storage-account sthorizoninsightsprod --blob-container bronze \
  --archive-name-format "{Namespace}/{EventHub}/{PartitionId}/{Year}/{Month}/{Day}/{Hour}/{Minute}/{Second}"
```

The same in Bicep (shape only — check the current API version):

```bicep
resource ehns 'Microsoft.EventHub/namespaces@2024-01-01' = {
  name: 'evhns-horizon-insights-prod-uks'
  location: 'uksouth'
  sku: { name: 'Standard', tier: 'Standard', capacity: 2 }
  identity: { type: 'SystemAssigned' }
  properties: {
    isAutoInflateEnabled: true
    maximumThroughputUnits: 10
    disableLocalAuth: true
    minimumTlsVersion: '1.2'
    publicNetworkAccess: 'Disabled'
    kafkaEnabled: true
  }
}

resource hub 'Microsoft.EventHub/namespaces/eventhubs@2024-01-01' = {
  parent: ehns
  name: 'clickstream'
  properties: {
    partitionCount: 16
    retentionDescription: { cleanupPolicy: 'Delete', retentionTimeInHours: 72 }
    captureDescription: {
      enabled: true
      encoding: 'Avro'
      intervalInSeconds: 300
      sizeLimitInBytes: 314572800
      destination: {
        name: 'EventHubArchive.AzureBlockBlob'
        identity: { type: 'SystemAssigned' }
        properties: {
          storageAccountResourceId: lake.id
          blobContainer: 'bronze'
          archiveNameFormat: '{Namespace}/{EventHub}/{PartitionId}/{Year}/{Month}/{Day}/{Hour}/{Minute}/{Second}'
        }
      }
    }
  }
}
```

This is a Kafka client connecting to the namespace with Entra ID (the properties are shown; how you get the token depends on your client library):

```properties
bootstrap.servers=evhns-horizon-insights-prod-uks.servicebus.windows.net:9093
security.protocol=SASL_SSL
sasl.mechanism=OAUTHBEARER
# Supply a token for https://evhns-horizon-insights-prod-uks.servicebus.windows.net/.default
# through your client's OAuth callback using a managed identity
```

#### Field notes

> **War story:** six weeks after launch, Nisha's data pipeline stopped moving on one partition while the others kept going. One broken event, made by an old mobile app version, caused an error every time it was read. The reader never saved a checkpoint past it, so it read the same event again and again. Event Hubs has no DLQ to save you.
>
> The fix was a "set aside and skip" rule. After three failures on the same position, write the raw event and the error to a `clickstream-parked` container, move the checkpoint past it, and alert. Nobody had built this, because the system never told them they needed it.

"The peak was on Monday," says Ashok. "Why do we still pay for it on Friday?"

"Auto-inflate only goes up," says Nisha. "Somebody has to turn it down again."

Now Ashok runs a weekly check. It compares the current TU count with last week's peak use.

> 🔗 **Deep dive:** for sending database changes with Debezium into Event Hubs using the Kafka protocol, see [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol). For the streaming side, from Event Hubs to raw Delta tables with Structured Streaming, see [POS events: Event Hubs to bronze, then a watermarked aggregate with restatement](#de-delta-streaming/h-4-pos-events-event-hubs-to-bronze-then-a-watermarked-aggregate-with-restatement). For useful monitoring of reader delay, see [Monitoring lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps).

**Interview check:** *"A team wants to use Event Hubs as a job queue for processing orders. What do you tell them?"* In one line: Event Hubs has no confirm per message and no DLQ. Checkpoints move in order on each partition, so one bad event blocks a partition. Use Service Bus for jobs and Event Hubs for streams.

> **Mini-challenge:** the live dashboard and a new fraud-scoring job both read the click data through the `$Default` consumer group. The fraud team says it sees only about half the events, and the dashboard's numbers drop whenever the fraud job restarts. Why?
>
> <details><summary>Answer</summary>
>
> For Event Hubs, both applications are one group of readers. The processor clients share the partitions through the same checkpoint store. So each app takes some partitions and reads only those, and they overwrite each other's checkpoints.
>
> Give each separate application its own consumer group (and its own checkpoint container), as the production checklist says. Then each one reads every partition from its own position.
>
> </details>

## APIs and workflows

The next three services sit above the messaging layer. API Management controls who may call what. Logic Apps joins business steps together. Data Factory moves large amounts of data.

### Azure API Management

#### What it is and the problem it solves

**In plain English:** API Management is one front door for your APIs. Every call passes through it. So you can check who is calling and limit how often. You can change the request on the way in and the response on the way out. And you can see it all in one place.

Azure API Management (APIM) is a managed **API gateway** with a **developer portal** (a website for API users) and a **management layer**. Every API call passes through the gateway. It runs a chain of **policies** (small XML rules) on the way in and on the way out. They can:

- check the token;
- limit the request rate;
- rewrite the URL;
- call the back end;
- remove internal headers;
- cache the response;
- log the call.

**The everyday analogy:** the front desk in a big office building. Visitors do not walk around the corridors. They sign in, show ID and get a badge that opens only some floors. They are told "you can visit at most ten times a day". The desk knows which room each department moved to this month, so visitors never need to. When the building opens a new wing for a partner company, the desk gives out new badges, and nobody changes the offices.

Where this comparison stops working: a front desk is one desk. APIM with several units is several desks. Each counts visitors on its own and they compare notes now and then. So with a limit of ten, an eleventh visitor sometimes gets in.

APIM solves Wednesday's and Thursday's problems:

- **The partner API.** It is a product called "Horizon Learn Partner API". It has subscription keys, an Entra ID token check, and a rate limit and quota for each partner. It also has a test area and a self-service developer portal.
- **The token bill.** An **AI gateway** in front of Azure OpenAI. It enforces a token budget for each customer, records token numbers per customer, caches similar questions and applies Prompt Shields (a check for attack prompts).

##### Classic tiers and v2 tiers

APIM now has two families of tiers. Both are current.

| Family | Tiers | Notes |
|---|---|---|
| **Classic** | **Consumption**, **Developer**, **Basic**, **Standard**, **Premium** | Consumption is serverless and billed per call. Developer is only for non-production and has no SLA. Classic Premium is the older top tier for running fully inside your VNet, several regions and self-hosted gateways (check the current docs for the exact features) |
| **v2** | **Basic v2**, **Standard v2**, **Premium v2**, all **GA** | A newer platform that sets up and scales faster. **Premium v2 went GA in November 2025** and is in **35 regions as of November 2026**. **Basic v2 and Standard v2 scale to 10 units; Premium v2 scales to 30 units** |

How to read the choice in late 2026:

- **New production work:** start with **Standard v2**. Move to **Premium v2** when you need full network isolation (VNet injection, the gateway runs inside your network) or more than 10 units. Check the current v2 feature table for VNet integration (outgoing only) or injection (incoming and outgoing) in each tier.
- **Classic Premium:** keep it where you already use features that v2 does not yet match for you, such as gateways in several regions or self-hosted gateways. Check the current comparison before you migrate.
- **Consumption:** good for APIs with little or uneven traffic, and for experiments. It is missing several features this chapter uses, including the back-end circuit breaker and `llm-token-limit`.
- **Developer:** never in production. It has no SLA.

"With Consumption, we pay per call," says Ashok. "Let's put the assistant behind that one."

"Then we can't limit its tokens," says Nisha. "And the tokens are the bill that you're angry about."

> **Watch out!** You cannot always change the APIM tier in place. In the past, moving between classic and v2 has meant a new instance or a written migration process, not a simple setting. Choose the family carefully on day one, and check the current migration docs before you plan a later change.

##### Policies you will write every week

Policies run in four sections: `inbound`, `backend`, `outbound` and `on-error`. Each section can call `<base />` to include the policy from a wider level (global, product, API, operation).

| Need | Policy | What it does |
|---|---|---|
| Reject calls without a valid token from any OpenID Connect provider (a standard sign-in service) | `validate-jwt` | Checks signature, issuer, audience, expiry and required claims (facts inside the token), using an OpenID setup URL |
| Reject calls without a valid Microsoft Entra token | `validate-azure-ad-token` | A simpler check made for Entra: tenant ID, allowed client application IDs, audiences and required claims, with no OpenID URL to manage |
| Short-term limit per subscription | `rate-limit` | For example 100 calls per 60 seconds. Returns 429 (too many requests) when passed |
| Short-term limit by any key | `rate-limit-by-key` | Key by client IP, a token claim or a customer header. Returns 429 |
| Long-term allowance | `quota` / `quota-by-key` | For example 100,000 calls per month per partner. Returns 403 (forbidden) when used up |
| Call the back end with an Azure identity | `authentication-managed-identity` | Gets a token for the back end with APIM's managed identity, so no keys are stored |
| Send to a back end or pool | `set-backend-service` | Points at a named **backend** entry, which can be a **load-balanced pool** with priorities, weights and a **circuit breaker** (stops calls to a failing service for a while) |

Don't mix up limit and quota. For example, a partner's program sends 250 calls in one minute: that's the rate limit. The same partner is busy all month and passes 100,000 calls: that's the quota.

Two details that come up in reviews:

- **Rate limits are counted per gateway, so the total can be a little higher or lower.** With several units or regions, each gateway keeps its own count and they sync roughly. Use limits for protection, not billing (check the current docs for how each policy counts).
- **Some "by-key" policies are not available on Consumption.** Check the list of tiers in the policy reference before you design with Consumption.

##### The AI gateway policies

APIM's **AI gateway** features sit in front of Azure OpenAI in Foundry Models and other model APIs.

- Supported model APIs: **OpenAI Chat Completions and Responses**, **Anthropic Messages (v2 tiers only)** and **Google Vertex AI**.
- A **unified model API** (one format for all models) is in preview.
- APIM can also sit in front of **MCP servers** (tool servers for AI) and **A2A** (agent-to-agent) APIs.

| Policy | What it does | Key facts |
|---|---|---|
| `llm-token-limit` | Limits tokens per minute and total tokens per **counter key** (subscription, customer, user). A token is a small piece of text | Going over `tokens-per-minute` returns **429**; going over `token-quota` returns **403**. `token-quota-period` runs from Hourly to Yearly. `estimate-prompt-tokens` is required; streaming always estimates. Counts are **per gateway**. v2 tiers use a token bucket, classic tiers a sliding window. **Not on Consumption** |
| `llm-emit-token-metric` | Sends prompt, completion and total token counts to Application Insights | Up to **5 custom labels**, for example customer, product and model |
| `llm-semantic-cache-lookup` / `llm-semantic-cache-store` | Returns a saved answer for a question with a similar meaning | All tiers. Needs an **embeddings back end** (turns text into numbers; `embeddings-backend-id`, `embeddings-backend-auth="system-assigned"`) and an outside cache: **Azure Managed Redis** or another cache with RediSearch. `score-threshold` runs from 0.0 to 1.0; lower is stricter. Start around **0.05**; above **0.2** you risk wrong answers. Use `vary-by` to keep each customer or user separate |
| `llm-content-safety` | Sends prompts to Azure AI Content Safety, including **Prompt Shields** | Returns **403** when it finds a problem |

Use these together with two more things:

- **backend pools** of several model deployments, ordered by priority (for example a reserved "provisioned" deployment first, then a Standard one);
- a **circuit breaker** rule on each back end. It opens on 429 and follows the `Retry-After` header (`acceptRetryAfter: true`).

When a breaker opens, APIM stops sending to that back end and moves to the next priority group. If every back end is closed off, APIM returns 503 (unavailable). Circuit breakers are not available on Consumption.

> **Watch out!** Azure OpenAI 429 responses can give a very large `Retry-After` value. If your circuit breaker simply follows it, one slowed deployment can leave the pool for much longer than you expect. Decide how long it stays out, and test it.

**Worked example: one customer's minute of tokens.** The policy below gives each customer 20,000 tokens a minute and 5,000,000 a month. A normal assistant request uses about 1,500 prompt tokens and 500 answer tokens (illustrative), so 2,000 in all.

- **Per minute:** about 10 full requests, then the eleventh gets a **429**. A burst of 15 questions from one company's training session is slowed for a minute, not blocked for the day.
- **Per month:** about 2,500 full requests before the quota returns **403**. Ashok can now set this number for each customer from what the contract pays for.
- **Cache hits:** a question with a similar meaning is answered from Azure Managed Redis without calling the model. It costs only one embeddings call, so the model bill drops, even if the request still counts against the customer's limit. Here `llm-token-limit` runs before the cache lookup. Whether a cache hit uses estimated tokens depends on that order, so check the policy reference and test it.
- **Fallback:** when the provisioned deployment returns 429, the breaker moves traffic to the Standard deployment. The customer still gets an answer, just billed at a higher rate.

Every request also records token counts with the customer's label. This finally answers Ashok's question about who doubled the bill.

```mermaid
sequenceDiagram
  participant APP as Insights assistant
  participant GW as APIM gateway
  participant CS as Content Safety
  participant RC as Azure Managed Redis
  participant PTU as Provisioned deployment
  participant STD as Standard deployment
  APP->>GW: POST chat completions, Entra token
  GW->>GW: validate-azure-ad-token, then llm-token-limit for tenant
  GW->>CS: llm-content-safety with Prompt Shields
  CS-->>GW: Clean
  GW->>RC: llm-semantic-cache-lookup
  RC-->>GW: Miss
  GW->>PTU: Forward with managed identity
  PTU-->>GW: 429 with Retry-After
  GW->>GW: Circuit breaker trips for the PTU backend
  GW->>STD: Retry on next priority group
  STD-->>GW: 200 with usage
  GW->>RC: llm-semantic-cache-store
  GW->>GW: llm-emit-token-metric with tenant dimension
  GW-->>APP: 200
```

> 🔗 **Deep dive:** for the gateway pattern, BFFs (a back end made for one kind of app) and moving common work to the gateway, see [Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk). Also see [The JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root). For AI cost control with APIM, see [APIM as the cost referee](#llmops-finops/h-apim-as-the-cost-referee) and [Semantic caching: answering the same question once](#llmops-finops/h-semantic-caching-answering-the-same-question-once). For the content safety policy, see [The APIM llm-content-safety policy](#llmops-guardrails/h-the-apim-llm-content-safety-policy).

#### When to use it and when not

**Use APIM when:**

- You **offer APIs to partners or customers** and need keys, products, quotas, a developer portal and versions.
- You need **one place to enforce shared rules** on many internal APIs: token checks, rate limits, cleaning headers, logging.
- You sit in front of **AI models** and need token budgets, cost numbers per team, semantic caching, switching between deployments and a basic content safety check.
- You want to **offer MCP servers or A2A agents** under the same rules as your other APIs.

**Do not use APIM when:**

- You only need **global load balancing, TLS handling, caching of static content and a WAF** (web application firewall) at the edge. Use Azure Front Door. Many designs put Front Door in front of APIM, not instead of it.
- You need a **layer that combines data for one kind of client, with business logic** (a BFF). Build that as a service. APIM can do light combining but should not hold business rules.
- **Calls between services inside one cluster** need retries, mTLS (both sides prove identity) and traffic splitting. That is a job for a service mesh or the platform's built-in ingress, not APIM on every step.
- You need **very high traffic with less than a millisecond of extra delay** on a busy internal path. Measure first; a gateway adds one more step.

| Compared with | Choose APIM if | Choose the other if |
|---|---|---|
| Azure Front Door | You need API products, keys, quotas, token checks and request changes | You need global routing at the edge, WAF and CDN |
| Application Gateway | You need API rules and a developer portal | You need a regional layer-7 (HTTP) load balancer with WAF for web apps |
| YARP or a BFF service | The rules are general and shared | The logic is special to one client and needs code |
| Calling Azure OpenAI directly | Several teams or customers share model capacity | One app with its own deployment and no need to charge teams |

**Worked example: a partner's busy month.** The partner API's policy allows 100 calls per 60 seconds and 100,000 calls a month per subscription. This is what the marketplace partner sees in its launch month, with illustrative traffic:

| Day | What the partner does | What APIM returns |
|---|---|---|
| 1 | A nightly sync sends 250 calls in one minute | The first 100 succeed. The rest get **429** with a `Retry-After` header, so the partner's client waits and finishes in three minutes |
| 2 to 19 | Steady use, about 5,000 calls a day | 200 (success). The quota counter rises to about 95,000 |
| 20 | A bug in the partner app calls one endpoint in a loop | The quota is used up by mid-afternoon. Every call gets **403** until the period starts again |
| 20, 16:00 | The partner calls support | The support worker sees the loop in the APIM logs for that subscription, and the product manager approves a short quota increase |

The back ends never saw the loop. That is why the limits are at the front door.

> **Boundary check:** APIM controls only the calls that go through it. A back end that can still be reached directly is not protected. Its counts are only rough across units and regions, so do not use them for billing. It also adds a network step and a little delay to every call. So a busy internal path between two services in one cluster usually does not need it.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | **Developer** (classic) or **Basic v2** for non-production | **Standard v2** by default. **Premium v2** for network isolation and up to 30 units. Classic **Premium** where you depend on its several-region or self-hosted gateway features |
| Networking | Public gateway | Front Door with WAF in front. APIM reachable only from Front Door (Private Link origin or access restrictions, depending on tier). **Outbound VNet integration** (Standard v2) or **VNet injection** (Premium v2, classic Premium), so back ends can stay on Private Endpoints. Check the current networking table for each tier |
| Identity | Subscription keys | Clients use **Entra ID tokens** checked by `validate-azure-ad-token` or `validate-jwt`. Subscription keys identify the product and partner, not the user. APIM uses a **managed identity** to call back ends and to read **named values from Key Vault** |
| TLS | Defaults | TLS 1.2 minimum on both the client side and the back-end side. Turn off older protocols and weak ciphers (encryption methods) in the protocol settings |
| Policies | Made as needed | A global policy, with `<base />` used consistently. `rate-limit-by-key` and `quota-by-key` for each partner. Remove `X-Powered-By` and internal headers on the way out. `on-error` returns a safe error body |
| AI gateway | Direct calls | `llm-token-limit` per customer, `llm-emit-token-metric` with customer and product labels, semantic cache with `vary-by`, `llm-content-safety`, and backend pools with circuit breakers that follow `Retry-After` |
| Scaling and HA | 1 unit | At least 2 units in production, in regions with zones (check zone support per tier). Autoscale by capacity for v2 where supported |
| DevOps | Changes in the portal | APIs, products and policies in source control, deployed with Bicep or the APIOps toolkit. In production, people can only read in the portal |
| Monitoring | Basic | Diagnostic logs to Log Analytics. Application Insights for each API, with sampling. Alerts on **capacity**, **4xx/5xx error rate**, **back-end time** and token numbers |
| Cost traps | n/a | A classic Premium unit left running in a test subscription. Adding units for traffic that should have been cached. Logging full request and response bodies for every call into Log Analytics. Semantic cache embedding calls that cost more than the answers they save, when questions rarely repeat |

**Edge cases and exceptions:**

- **A missing header becomes a shared customer.** In the AI policy below, a request with no `x-tenant-id` goes to the `unknown` key. So all such callers share one token budget and one cache section. Reject requests that you cannot link to a customer, instead of putting them together.
- **Streaming answers are estimated.** With streaming (the answer arrives in pieces), token limits use estimates. So the counted number and the model's real use can differ. Compare the token numbers with the model's own usage numbers before you charge customers.
- **Surprises from policy levels.** An operation-level policy without `<base />` silently drops the API and product policies above it, including the rate limit. Check policies in the pipeline for a missing `<base />`.
- **Back ends that are slower than APIM's timeout.** A back end may take longer than the gateway's forward timeout. Then the client gets an error while the back end keeps working. Set timeouts so the back end gives up first, and make writes safe to repeat.

#### Reference architecture

```mermaid
flowchart LR
  PARTNER["Partner app"]
  ASSIST["Horizon Insights assistant"]
  AFD["Azure Front Door<br/>WAF"]
  subgraph apimvnet["APIM, Premium v2, VNet injected"]
    APIM["API Management<br/>apim-horizon-prod-uks"]
  end
  ENTRA["Microsoft Entra ID"]
  KV["Key Vault<br/>named values"]
  subgraph backends["Private backends"]
    LEARN["Azure Container Apps<br/>Learn partner API"]
    AOAI1["Azure OpenAI<br/>provisioned deployment"]
    AOAI2["Azure OpenAI<br/>standard deployment"]
    REDIS["Azure Managed Redis<br/>semantic cache"]
  end
  AI["Application Insights"]
  PARTNER --> AFD
  ASSIST --> APIM
  AFD --> APIM
  APIM -.->|"validate token"| ENTRA
  APIM -.-> KV
  APIM --> LEARN
  APIM -->|"priority 1"| AOAI1
  APIM -->|"priority 2"| AOAI2
  APIM --> REDIS
  APIM -.->|"token metrics"| AI
```

#### Configure it

HorizonCloud uses **Premium v2**, placed inside its own APIM subnet, because every back end behind it is private and Shweta's standard is private by default. Create the instance with a managed identity. Setting up a v2 tier is much faster than classic, but still not instant.

The option and property names for v2 VNet injection show the shape only, so check the current docs:

```bash
az apim create \
  --resource-group rg-horizon-platform-prod-uks \
  --name apim-horizon-prod-uks --location uksouth \
  --sku-name PremiumV2 --sku-capacity 2 \
  --virtual-network Internal \
  --publisher-name "HorizonCloud Platform" --publisher-email platform@example.com \
  --enable-managed-identity true

# Inject into the dedicated APIM subnet (shape only — check how the current CLI sets the v2 subnet)
az apim update -g rg-horizon-platform-prod-uks -n apim-horizon-prod-uks \
  --set properties.virtualNetworkConfiguration.subnetResourceId="$APIM_SUBNET_ID"
```

This is Bicep for the instance and an AI back-end pool with circuit breakers (shape only — check the current API version and property names):

```bicep
resource apim 'Microsoft.ApiManagement/service@2024-05-01' = {
  name: 'apim-horizon-prod-uks'
  location: 'uksouth'
  sku: { name: 'PremiumV2', capacity: 2 }
  identity: { type: 'SystemAssigned' }
  properties: {
    publisherName: 'HorizonCloud Platform'
    publisherEmail: 'platform@example.com'
    virtualNetworkType: 'Internal'                                   // VNet injection: shape only
    virtualNetworkConfiguration: { subnetResourceId: apimSubnetId }  // dedicated, delegated APIM subnet
  }
}

resource ptu 'Microsoft.ApiManagement/service/backends@2024-05-01' = {
  parent: apim
  name: 'aoai-ptu'
  properties: {
    url: 'https://aif-horizon-prod-weu.openai.azure.com/openai'   // the Foundry resource from Chapter 8
    protocol: 'http'
    circuitBreaker: {
      rules: [
        {
          name: 'throttle'
          failureCondition: {
            count: 1
            interval: 'PT10S'
            statusCodeRanges: [ { min: 429, max: 429 } ]
          }
          tripDuration: 'PT30S'
          acceptRetryAfter: true
        }
      ]
    }
  }
}

resource pool 'Microsoft.ApiManagement/service/backends@2024-05-01' = {
  parent: apim
  name: 'aoai-pool'
  properties: {
    type: 'Pool'
    pool: {
      services: [
        { id: '/backends/aoai-ptu', priority: 1 }
        { id: '/backends/aoai-standard', priority: 2 }
      ]
    }
  }
}
```

This is the partner API's incoming policy (shape only; check attribute names in the policy reference):

```xml
<policies>
  <inbound>
    <base />
    <validate-azure-ad-token tenant-id="{{entra-tenant-id}}" failed-validation-httpcode="401">
      <client-application-ids>
        <application-id>{{partner-acme-app-id}}</application-id>
      </client-application-ids>
      <audiences>
        <audience>api://horizon-learn-partner</audience>
      </audiences>
    </validate-azure-ad-token>
    <rate-limit-by-key calls="100" renewal-period="60"
        counter-key="@(context.Subscription.Id)" />
    <quota-by-key calls="100000" renewal-period="2592000"
        counter-key="@(context.Subscription.Id)" />
    <set-backend-service backend-id="learn-partner-api" />
  </inbound>
  <outbound>
    <base />
    <set-header name="X-Powered-By" exists-action="delete" />
  </outbound>
</policies>
```

This is the assistant's AI gateway policy (shape only; check attribute names in the policy reference):

```xml
<policies>
  <inbound>
    <base />
    <validate-azure-ad-token tenant-id="{{entra-tenant-id}}" />
    <authentication-managed-identity resource="https://cognitiveservices.azure.com" />
    <set-backend-service backend-id="aoai-pool" />
    <llm-token-limit counter-key="@(context.Request.Headers.GetValueOrDefault("x-tenant-id","unknown"))"
        tokens-per-minute="20000" token-quota="5000000" token-quota-period="Monthly"
        estimate-prompt-tokens="true" />
    <llm-content-safety backend-id="content-safety" shield-prompt="true" />
    <llm-semantic-cache-lookup score-threshold="0.05"
        embeddings-backend-id="aoai-embeddings" embeddings-backend-auth="system-assigned"
        ignore-system-messages="true">
      <vary-by>@(context.Request.Headers.GetValueOrDefault("x-tenant-id","unknown"))</vary-by>
    </llm-semantic-cache-lookup>
    <llm-emit-token-metric namespace="horizon-ai">
      <dimension name="Tenant" value="@(context.Request.Headers.GetValueOrDefault("x-tenant-id","unknown"))" />
      <dimension name="API ID" />
    </llm-emit-token-metric>
  </inbound>
  <outbound>
    <base />
    <llm-semantic-cache-store duration="3600" />
  </outbound>
</policies>
```

> **Mini-challenge:** the assistant's customer ID comes from an `x-tenant-id` header. What is wrong with using it as the counter key, and what would you use?
>
> <details><summary>Answer</summary>
>
> The caller sets the header. So a client can change it to spread its use over other customers' budgets, or to read another customer's saved answers. Take the customer from a checked token claim instead (for example `tid` or a custom claim, read from the token that `validate-azure-ad-token` checked). Use it for both the counter key and the cache `vary-by`.
>
> </details>

#### Field notes

> **War story:** Ashok's doubled token bill came from one internal team's test script. Every night it sent 40,000 questions to the production assistant, "because it was the only URL they had". There was no gateway, so no limit, no customer label and no way to know.
>
> After APIM was added, the same script got 429 within minutes. The token measurements showed the team by name, and they moved to their own deployment with its own budget. Nobody did anything wrong. The platform simply had no meter.

The other common failure: APIM with a public gateway and back ends that are still public "for now". Attackers go around the gateway and call the back end directly. Back ends behind APIM must accept traffic only from APIM.

Use Private Endpoints and access restrictions, and also check the token audience (who the token is for) in the back end.

**Interview check:** *"`validate-jwt` or `validate-azure-ad-token`?"* In one line: use `validate-azure-ad-token` when every caller sends a Microsoft Entra token, because it is simpler and understands Entra. Use `validate-jwt` for other OpenID Connect providers, or when you need its extra options.

> **Mini-challenge:** a partner complains: "Your limit is 100 calls a minute, but sometimes we get 429 at 80, and sometimes we get through 130." HorizonCloud runs two APIM units. Is this a bug?
>
> <details><summary>Answer</summary>
>
> No. Each gateway keeps its own count, and they sync only roughly. So a partner whose calls are split over two units can get a little more or less than the limit in one window.
>
> Change what people expect, not the policy. Document the limit as a protection level. Tell partners to follow `Retry-After`. Enforce anything in a contract (billing, firm monthly limits) from measurements and the quota, not from per-minute counters.
>
> </details>

### Azure Logic Apps

#### What it is and the problem it solves

**In plain English:** Logic Apps lets you describe a business process as steps: "when this happens, do that, then wait for this". It runs those steps reliably and records every one.

Azure Logic Apps is a managed **workflow engine** (a service that runs steps) with a visual designer and many **connectors** (ready-made links to other systems).

- A workflow starts with a **trigger**: a new Service Bus message, an HTTP request, a schedule, or a new row in an online system.
- Then it runs **actions**: call an API, change JSON, wait for approval, choose a path, loop, retry.

Every run is recorded step by step, with inputs and outputs that you can read.

**The everyday analogy:** the office manager with the thick phone book. You do not write code to call the CRM (customer system), then the e-signature service, then the finance system. You tell the office manager the steps. They know every number, how to ask, how long to wait, and what to do if nobody answers. Every call is written in a log book. So when something goes wrong, you see exactly which call failed and what was said.

Where this comparison stops working: a good office manager quietly fixes a wrong number. A workflow does exactly what it was told, every time, and you pay for every step. Ask it to check an empty mailbox every 15 seconds, and it will, all year.

Logic Apps solves Wednesday's partner sign-up problem. Today, a partner fills in a form. Someone emails legal, legal emails finance, and in the end someone creates an APIM subscription by hand. With Logic Apps, the form starts a workflow that:

1. creates a record in the CRM;
2. sends the contract for signature;
3. waits for the signature event;
4. asks a product manager for approval in Microsoft Teams;
5. calls the APIM management API to create the partner's subscription.

Each step retries on its own, and each run can be checked later.

##### Consumption vs Standard

| | **Consumption** | **Standard** |
|---|---|---|
| Hosting | **Multitenant** (shared with other customers), serverless | **Single-tenant** (only yours): runs on its own plan, on an **App Service Environment v3**, or on **hybrid** servers that you manage |
| Shape | **One workflow per Logic App resource** | **Many workflows per Logic App resource**, deployed together like one app |
| Workflow types | Stateful (keeps state) | **Stateful** (run history saved) and **stateless** (in memory, faster, for short request and reply flows) |
| Networking | Limited; outgoing IPs are shared ranges | **VNet integration** for outgoing and **Private Endpoints** for incoming (check the current docs) |
| Connectors | Managed (shared) connectors | Managed connectors plus **built-in connectors** that run inside your app, such as Service Bus, Event Hubs, SQL and Blob. They are faster and can reach private endpoints through the VNet (check the current list) |
| Developer experience | Portal designer, ARM templates | Portal and **VS Code**, runs on your machine, a project you keep in Git and deploy through CI/CD |
| Billing | Per action and connector run | Per hosting plan (reserved compute), with managed connector calls billed separately |
| Best for | Low-volume, event-driven links between online services; quick results | Production integration that must be private, versioned and predictable |

##### Agent workflows

Logic Apps now supports **agent workflows**. An agent workflow has an **agent** action. You give it **instructions**, a **model**, and a set of **tools**.

Each tool is a group of normal workflow actions (for example "find partner in CRM" or "create APIM subscription"). The model decides which tools to call, in what order, until the task is done. The run history still records every tool call.

Where you can run them:

- **Consumption:** agent workflows are in **preview**, using **Foundry models**.
- **Standard:** agent workflows use **Azure OpenAI** or a **Foundry project**. The **Foundry project option is preview**.

Check the current docs for the workflow types (for example autonomous and conversational agents), the regions and the list of models.

```mermaid
sequenceDiagram
  participant TR as Trigger, new partner form
  participant AG as Agent action
  participant LLM as Azure OpenAI model
  participant T1 as Tool, CRM lookup
  participant T2 as Tool, create APIM subscription
  participant HU as Human approver
  TR->>AG: Partner details and instructions
  AG->>LLM: Plan with tool list
  LLM-->>AG: Call CRM lookup
  AG->>T1: Run actions
  T1-->>AG: Partner record, risk tier medium
  AG->>LLM: Result
  LLM-->>AG: Request approval, then create subscription
  AG->>HU: Approval request in Teams
  HU-->>AG: Approved
  AG->>T2: Run actions
  T2-->>AG: Subscription created
  AG-->>TR: Summary written to run history
```

> **Aha!** An agent workflow is still a workflow. The tools are the same fixed actions you would connect by hand, with the same connections, identities and retry rules. What changes is who decides the order. So the **list of tools** is your control point:
>
> - give the agent only the tools it needs;
> - put an approval step before any tool that writes data;
> - treat the model's choices as input you do not trust.

> **Boundary check:** use an agent workflow only when the order of steps really differs from case to case. If the steps are always the same, build a normal workflow. It is cheaper, faster, predictable and easier to test. An agent is only as safe as its tools. You cannot trust it to follow a rule that its tools do not enforce.

"Can the agent also do the approval?" asks Amit. "Then nobody has to wait."

"It may ask for a subscription," says Shweta. "It may not say yes to itself."

> 🔗 **Deep dive:** some controls protect you: lists of allowed tools, approval for write tools and protection against prompt injection (tricking the model with text). See [Layer 3: tools, permissions and human approval](#llmops-guardrails/h-layer-3-tools-permissions-and-human-approval). For choices to run sagas, including Logic Apps and Durable Functions, see [Other orchestration options on Azure](#messaging-failures/h-8-other-orchestration-options-on-azure).

#### When to use it and when not

**Use Logic Apps when:**

- The work is **joining systems**: one online service to another, approvals, notifications, passing files, business-to-business (B2B) messages.
- **Connectors exist** for most systems involved, so you set up instead of writing code.
- **Business analysts or integration specialists** look after the flow and like the visual run history.
- The process **runs long and waits**: wait for a signature, wait three days, wait for a person.
- You want an **agent** to choose from a fixed set of well-controlled actions, with every step recorded.

**Do not use Logic Apps when:**

- The work is **heavy calculation**: reading large files, complex data changes, tight loops. Use Azure Functions or a container.
- You need **very fast, high-volume** message processing (thousands per second). The extra work per action adds both delay and cost.
- You are **moving large amounts of data** between databases and data lakes. Use Data Factory or Fabric Data Factory.
- Your team prefers **code with unit tests** for complex flows. Durable Functions gives you the same kind of long-running flows in C#, Python, JavaScript or Java.

| Compared with | Choose Logic Apps if | Choose the other if |
|---|---|---|
| Azure Functions | Mostly connector calls, waits and approvals | Mostly code and calculation |
| Durable Functions | You design visually, use many connectors, and integration staff look after it | You write the flow in code, with unit tests and complex logic |
| Data Factory | Business processes and events | Moving large amounts of data on a schedule |
| Power Automate | You need developer controls, CI/CD, VNet and Azure identity | Staff without developer skills automating inside Microsoft 365 |

**Worked example: one partner's sign-up run.** This is one run of the sign-up workflow from start to end:

1. **Day 0, 10:02.** The partner's sign-up comes in through APIM and lands in the `partner-onboarding` queue.
2. **10:02.** The built-in Service Bus trigger starts the run. The agent looks up the partner in the CRM: new, medium risk level.
3. **10:03.** The contract is sent for e-signature, and the run **waits**, using no compute while it waits.
4. **Day 3, 16:40.** The signature event arrives through the CRM webhook, and the run continues.
5. **16:41.** A product manager gets an approval card in Teams. They approve at 17:15.
6. **17:16.** The workflow calls the APIM management API to create the partner's subscription, and emails a link to the keys.

Forty partners a month, with about 25 actions each, is about 1,000 actions. That is tiny on Consumption.

"1,000 actions," says Ashok. "And for that we pay a whole Standard plan?"

"We pay for the private door," says Ritu. "The workflow must reach Service Bus and Key Vault over private endpoints. Consumption can't."

> **Boundary check:** Logic Apps is very good at waiting and connecting, and poor at calculating. Every action has extra cost, so tight loops, reading big files and thousands of messages a second belong in code. Long waits have limits too (a Consumption run has a maximum length; check the current limits). Run history is kept only for a set time. So it is a record for daily operations, not an audit archive.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Plan | Consumption for prototypes | **Standard** on a Workflow Standard plan for anything that touches private data or needs steady delay. **ASEv3** only where full isolation is required |
| Networking | Public | **VNet integration** for outgoing calls to Private Endpoints (Service Bus, SQL, Key Vault). **Private Endpoint** for incoming HTTP triggers, or expose them only through APIM. The storage account the runtime uses is on Private Endpoints |
| Identity | Connection keys | **Managed identity** on the Logic App. Built-in connectors sign in with it. Managed connections use managed identity where the connector supports it. No secrets in workflow definitions. App settings point to **Key Vault** |
| HTTP triggers | SAS URL (a secret link) | Require Entra ID (OAuth) on request triggers, or put APIM in front. Change the SAS regularly if you must keep it |
| Secure data | Run history is visible | Mark sensitive inputs and outputs as **secure**, so run history hides them |
| Reliability | Defaults | Set retry rules for each action on purpose. Use scopes with run-after for error handling. Put a Service Bus queue in front when the trigger source cannot retry |
| Agent workflows | Any model, all tools | The smallest set of tools, approval before write tools, prompt instructions in source control, the model behind APIM for token limits |
| HA | One region | Zone redundancy for Standard where supported (check the current docs). A standby copy in a second region, deployed from the same pipeline |
| DevOps | Changes in the portal | Standard projects in Git, deployed by pipeline. Parameters for each environment. Connections created by IaC |
| Monitoring | Run history | Diagnostics to Log Analytics. Alerts on **failed runs** and **run time**. Application Insights for Standard |
| Cost traps | n/a | Consumption **polling triggers** (checking again and again) bill each check, even when nothing is found. So a 30-second check on a quiet mailbox costs money all day. Also: loops with many actions per item; Standard plans left running in dev; managed connector calls on Standard billed on top of the plan |

**Edge cases and exceptions:**

- **For each runs in parallel.** By default, a loop over 500 partners runs many items at the same time. So order is not kept, and a downstream API can be overloaded. Set the number at the same time on purpose, or run one at a time when order matters.
- **Secrets in run history.** A connector's reply may include a token or personal data. Anyone who can read run history sees it, unless you mark the action's inputs and outputs as secure.
- **Agents choose different paths.** Two runs with the same input can call tools in a different order. Make every tool safe to call twice. Put the approval before every write tool, not only the first one.
- **Managed connector limits.** Online services have their own rate limits. Many runs at once can hit them and fail with 429. Set retry rules with longer waits each time, and queue the trigger so runs are spread out.

#### Reference architecture

```mermaid
flowchart LR
  FORM["Partner sign-up<br/>through APIM"]
  APIM["API Management"]
  SBQ["Service Bus queue<br/>partner-onboarding"]
  subgraph la["logic-horizon-integration-prod-uks, Standard"]
    WF1["Workflow<br/>partner onboarding agent"]
    WF2["Workflow<br/>contract signed handler"]
  end
  AOAI["Azure OpenAI<br/>via APIM AI gateway"]
  CRM["CRM SaaS<br/>managed connector"]
  KV["Key Vault"]
  PE["Private Endpoint"]
  LAW["Log Analytics"]
  FORM --> APIM
  APIM --> SBQ
  SBQ -->|"built-in trigger over VNet"| WF1
  WF1 --> AOAI
  WF1 --> CRM
  WF1 -->|"create subscription"| APIM
  la -.-> KV
  la -.-> PE
  la -.->|"diagnostics"| LAW
  CRM -.->|"webhook"| WF2
```

The sign-up request goes into a Service Bus queue first. So a slow CRM or a paused workflow never loses a partner's application. The workflow's model calls go through the APIM AI gateway, so they count against the integration team's token budget.

#### Configure it

This creates a Standard Logic App on a Workflow Standard plan (the option names show the shape only, so check with `--help`):

```bash
RG=rg-horizon-integration-prod-uks

az appservice plan create \
  --resource-group $RG --name asp-horizon-integration-prod-uks \
  --location uksouth --sku WS1

az logicapp create \
  --resource-group $RG --name logic-horizon-integration-prod-uks \
  --plan asp-horizon-integration-prod-uks \
  --storage-account sthorizonlogicprod

az logicapp identity assign --resource-group $RG --name logic-horizon-integration-prod-uks
# vnet-horizon-integration-prod-uks is 10.45.1.0/24 in the address plan (Chapter 2); snet-logic-outbound is a delegated 10.45.1.0/26
az logicapp vnet-integration add --resource-group $RG --name logic-horizon-integration-prod-uks \
  --vnet vnet-horizon-integration-prod-uks --subnet snet-logic-outbound
```

The same in Bicep (shape only — check the current API version and app settings for storage that uses identity):

```bicep
resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: 'asp-horizon-integration-prod-uks'
  location: 'uksouth'
  sku: { name: 'WS1', tier: 'WorkflowStandard' }
  kind: 'elastic'
}

resource logic 'Microsoft.Web/sites@2024-04-01' = {
  name: 'logic-horizon-integration-prod-uks'
  location: 'uksouth'
  kind: 'functionapp,workflowapp'
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    publicNetworkAccess: 'Disabled'
    virtualNetworkSubnetId: outboundSubnetId
    siteConfig: {
      minTlsVersion: '1.2'
      vnetRouteAllEnabled: true
      appSettings: [
        { name: 'FUNCTIONS_EXTENSION_VERSION', value: '~4' }
        { name: 'FUNCTIONS_WORKER_RUNTIME', value: 'dotnet' }
        { name: 'APP_KIND', value: 'workflowApp' }
        { name: 'AzureWebJobsStorage__accountName', value: 'sthorizonlogicprod' }
        { name: 'serviceBus_fullyQualifiedNamespace', value: 'sb-horizon-shop-prod-uks.servicebus.windows.net' }
      ]
    }
  }
}
```

This is part of the workflow definition. It has a built-in Service Bus trigger that uses the managed identity (shape only; the designer writes the exact JSON):

```json
{
  "triggers": {
    "When_messages_are_available_in_a_queue": {
      "type": "ServiceProvider",
      "inputs": {
        "parameters": { "queueName": "partner-onboarding", "isSessionsEnabled": false },
        "serviceProviderConfiguration": {
          "connectionName": "serviceBus",
          "operationId": "receiveQueueMessages",
          "serviceProviderId": "/serviceProviders/serviceBus"
        }
      }
    }
  }
}
```

#### Field notes

> **War story:** before the standard, Amit had built a Consumption Logic App. It checked a shared mailbox every 15 seconds for supplier price files. It worked well. Months later, Ashok found it was one of the bigger costs in the integration subscription: tens of thousands of checks a week, almost all finding nothing. The fix was to give suppliers an upload address that writes to Blob Storage, and to start the workflow on the blob-created event. When it was built, checking again and again was the only option the template offered.

Another common failure: a Consumption workflow calls a back end on a Private Endpoint and fails with a timeout, because shared (multitenant) Consumption cannot reach into your VNet. If the target is private, the workflow belongs on Standard with VNet integration.

**Interview check:** *"When would you choose Logic Apps Standard instead of Consumption?"* In one line: choose Standard when the workflow must reach private endpoints or needs steady delay. Also choose it for many related workflows released together through CI/CD, or for built-in connectors for speed. Consumption is for low-volume links between public online services.

> **Mini-challenge:** a team wants to process every click event through a Logic App, "so analysts can see each step in the run history". The stream peaks at 8,000 events a second. What do you tell them?
>
> <details><summary>Answer</summary>
>
> That is a stream, not a business process. At 8,000 events a second, the delay and cost per action would be far bigger than the work, and so much run history is just noise.
>
> Keep the stream in Event Hubs. Process it with Stream Analytics, Functions or Databricks. Give analysts what they need through measurements and the data lake.
>
> If a *business* step follows from the stream (for example, a person must check a suspicious account), the stream processor can put a message on a queue. A Logic App then handles that one case, with full run history.
>
> </details>

### Azure Data Factory

#### What it is and the problem it solves

**In plain English:** Data Factory moves and changes large amounts of data on a schedule. It takes these tables or files from there and puts them here, every night, and tells you if it failed.

Azure Data Factory (ADF) is a managed **data integration and orchestration** service (it moves data and runs the steps in order). You define:

- **linked services** (connections);
- **datasets** (the shapes of data);
- **activities** (copy, data flow, stored procedure, notebook, web call);
- **pipelines** (activities in order, with dependencies).

**Triggers** start pipelines on a schedule, in fixed time windows (tumbling windows) or when a file arrives. **Integration runtimes (IRs)** are the machines that do the work:

- the **Azure IR** in Microsoft's cloud;
- a **self-hosted IR** on a machine inside your network;
- a **Managed VNet IR** that can reach private endpoints;
- the **Azure-SSIS IR** for moved SSIS packages.

**The everyday analogy:** the moving van. ADF does not live in your house or own your furniture. It arrives on schedule, loads from one address, maybe repacks on the way, unloads at another and leaves a delivery note. The self-hosted IR is a van parked inside your gated housing area, because the gate will not open for outside vans.

Where this comparison stops working: a moving van makes one trip. ADF makes the same trip every night. If last night's trip failed halfway, tonight's trip must not leave two sofas in the new house. So pipelines must be safe to run again.

##### Status in late 2026: supported, but not where new work starts

"Is Data Factory being switched off?" asks Vikram.

"No," you say. "But the new things are built in Fabric. So we keep the pipelines that work, and start new ones there."

- **ADF is still supported.** Microsoft has announced no end date for ADF itself.
- **Microsoft recommends Fabric Data Factory for new work.** The ADF introduction page now calls Fabric Data Factory "the next generation of Azure Data Factory". New users should start in Fabric. Existing work can be upgraded.
- **There are ways to upgrade.** You can **mount an existing ADF in Fabric** (show it inside Fabric). You can run an **assessment tool (preview)** and use a **PowerShell migration module**. **Global parameters become variable libraries** in Fabric. Suitable Mapping Data Flows upgrade to **MDF transforms** in Dataflow Gen2, which run on Spark and are GA.
- **Parts of ADF are being retired:**
  - **Workflow Orchestration Manager** (Managed Airflow in ADF) has accepted no new instances since 2026-01-01. It is replaced by the **Apache Airflow job** in Fabric.
  - **Memory Optimized data flows retire on 2027-04-01**; use General Purpose. Compute Optimized data flows retired in 2024.
- **Fabric does not yet do everything ADF does.**
  - About **90% of ADF activities** are available in Fabric.
  - **SSIS has no Fabric replacement** yet ("to be determined").
  - The **self-hosted IR** is replaced by the **on-premises data gateway** (Windows only, no containers, up to 10 nodes).
  - The closest match to the **Managed VNet IR** is the **VNet data gateway**, which you set up in your own VNet.
  - **Managed VNets and private endpoints in Fabric Data Factory** are listed as "to be determined".

```mermaid
flowchart TB
  START["New data movement need"] --> Q1{"Already on Fabric capacity,<br/>or planning to be?"}
  Q1 -->|"Yes"| FDF["Fabric Data Factory<br/>pipelines, Copy job, Dataflow Gen2"]
  Q1 -->|"No"| Q2{"Hard need Fabric cannot meet today?<br/>SSIS, managed private endpoints"}
  Q2 -->|"Yes"| ADF1["Azure Data Factory<br/>record the reason and a review date"]
  Q2 -->|"No"| FDF
  EXIST["Existing ADF factory"] --> Q3{"Works, and no driver to move?"}
  Q3 -->|"Yes"| KEEP["Keep on ADF, avoid retiring features,<br/>run the assessment tool yearly"]
  Q3 -->|"No"| MIG["Mount in Fabric, assess,<br/>migrate pipeline by pipeline"]
```

> 🔗 **Deep dive:** for how ADF works inside, see [Azure Data Factory and choosing an orchestrator](#de-adf-orchestration). This covers the framework driven by configuration data, triggers and floods of backfill runs. Read especially [ADF's status in 2026, and the Fabric path](#de-adf-orchestration/h-adf-s-status-in-2026-and-the-fabric-path) and [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet). Fabric is covered in [Chapter 8](#azs-ai-data).

#### When to use it and when not

**Use ADF when:**

- You already run ADF pipelines that work, and nothing forces you to move. Keep them healthy and away from features being retired.
- You need to **move SSIS packages without changes**, through the Azure-SSIS IR.
- Your security rules **require managed private endpoints** from a Microsoft-run integration runtime, and Fabric does not yet offer this for your case.
- Your company has **no Fabric capacity** and no plan to buy it, and the work is normal scheduled copying and step control across Azure data services.

**Use Fabric Data Factory instead when:**

- The work is **new**, especially if the data goes into OneLake (Fabric's data lake), a Lakehouse or a Fabric Warehouse.
- You want one of these in the same platform. **Copy job** copies only new or changed data (incremental or CDC) without building a pipeline. **Mirroring** keeps a copy in step with no ETL (data loading code). You can also use **dbt jobs** or **Apache Airflow jobs**.

**Use neither when:**

- The work is **joining business processes**, with approvals and events from online services. That is Logic Apps.
- The work is **processing one event at a time** with delays of milliseconds. That is Functions or a streaming engine.
- The data is already in Databricks and you run the steps with Databricks tools. **Lakeflow Jobs** may be the simpler tool.

| Compared with | Choose ADF if | Choose the other if |
|---|---|---|
| Fabric Data Factory | You already use it, need SSIS, or have a strict private network rule | New work, data going to OneLake, Copy job, mirroring |
| Logic Apps | Moving large amounts of data on a schedule | Business events, approvals, linking online services |
| Databricks Lakeflow Jobs | Many different sources and targets across Azure | The pipeline is mostly notebooks and tables inside Databricks |
| Apache Airflow | Low-code steps that are native to Azure | Flows written as code (DAGs) that can move between clouds |

**Worked example: a safe backfill** (loading past data again). In month 8, the supplier prices pipeline must load a year of history again after a fix. It runs on a daily tumbling-window trigger, and each window takes about six minutes (illustrative).

| Setting | Without a limit | With max concurrency 4 |
|---|---|---|
| Windows to run | 365 | 365 |
| Runs at the same time | Up to 365 | 4 |
| Load on the SQL pricing database | Hundreds of connections in the first minute | Four steady copies |
| Time to finish | Fails partway because the database slows requests | About nine hours, overnight |

Each window writes with an upsert (update or insert) keyed on supplier, product and date. So a window that fails and runs again replaces its own rows and adds no duplicates.

> **Boundary check:** ADF runs steps and copies data. It is not the right tool for every data change. Heavy data changes are better in Spark, SQL or dbt, with ADF calling them. It does not make your pipelines safe to rerun for you. And Microsoft does not add new features to it. New work should start in Fabric Data Factory, unless one of the listed gaps applies.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Factories | One shared factory | **One factory for each environment**. Git connected to the **dev factory only**. Test and production are deployed by pipeline from the published ARM templates or Bicep |
| Networking | Azure IR, public endpoints | **Managed VNet IR** with **managed private endpoints** to SQL, storage and Key Vault. **Public network access off** on the factory, with a Private Endpoint for editing (check the current docs for the factory's private link options). **Self-hosted IR** on at least two machines for on-premises sources |
| Identity | Keys in linked services | **System-assigned managed identity** for every Azure linked service. Secrets for outside sources in **Key Vault**, through a Key Vault linked service. Data roles on the target (for example **Storage Blob Data Contributor** on one container) |
| Encryption | Default | Your own key only where required |
| Data flows | Any compute | **General Purpose** compute; no Memory Optimized (retires 2027-04-01). Set a **time to live** on the data flow IR, so runs close together reuse a warm cluster |
| Triggers | Manual | Schedule or tumbling-window triggers with **max concurrency** (most runs at once) set, so a backfill does not start hundreds of runs together |
| Monitoring | Monitor tab | Diagnostics to Log Analytics (a table per resource type). Alerts on **failed pipeline runs** and **activities that run long**. Your own run log table |
| HA and DR | n/a | The factory definitions in Git are your disaster recovery; deploy again to the paired region. Self-hosted IR with several machines. Pipelines must be **safe to rerun** (idempotent) |
| Cost traps | n/a | Copy **DIUs** (units of copy power) left on Auto for tiny tables. **Data flow clusters** started for every run with no TTL. Managed VNet IR adds start time and cost per activity. Charges per activity when you use thousands of tiny Lookup and Set Variable runs. Pipelines that check again and again with Until loops |

**Edge cases and exceptions:**

- **Time zones and the 06:00 deadline.** A schedule trigger set in UTC runs at 07:00 UK time all summer. Set the trigger's time zone clearly, so British Summer Time does not move the finance deadline.
- **Self-hosted IR on one machine.** With one machine, every on-premises copy stops when it is patched or restarted. Run at least two, and patch them on different nights.
- **Insert after a partial failure.** A copy that inserts rows and fails at 80% leaves 80% of the rows. The next run inserts them again. Use upserts, staging (temporary) tables, or delete then load for each section.
- **Managed VNet start time.** The Managed VNet IR starts compute for each activity unless a time to live keeps it warm. So a pipeline with many tiny activities spends more time starting than copying.

#### Reference architecture

HorizonCloud's existing factory runs the supplier price feeds that Amit built in month 3. The platform team keeps them healthy while new work goes to Fabric:

```mermaid
flowchart LR
  subgraph onprem["Supplier SFTP and on-premises ERP"]
    SFTP["SFTP server"]
    SHIR["Self-hosted IR<br/>2 nodes"]
  end
  subgraph adf["adf-horizon-supply-prod-uks"]
    PIPE["Data Factory pipeline<br/>supplier-prices"]
    MVNET["Managed VNet IR"]
  end
  KV["Key Vault"]
  ADLS["Azure Data Lake Storage<br/>bronze/suppliers"]
  SQL["Azure SQL Database<br/>pricing"]
  LAW["Log Analytics"]
  SFTP --> SHIR
  SHIR --> PIPE
  PIPE --> MVNET
  MVNET -->|"managed private endpoint"| ADLS
  MVNET -->|"managed private endpoint"| SQL
  MVNET -->|"managed private endpoint"| KV
  adf -.->|"diagnostics"| LAW
```

Friday's nightly ERP export is new work. So, following Microsoft's advice and Ritu's new standard, it is built as a Fabric **Copy job** in incremental mode (only new data). It runs through an **on-premises data gateway** next to the ERP. [Chapter 8](#azs-ai-data) describes this design.

#### Configure it

This creates a factory with a managed identity and a Managed VNet IR (you need the `datafactory` CLI extension; the option names show the shape only):

```bash
RG=rg-horizon-supply-prod-uks
az extension add --name datafactory

az datafactory create \
  --resource-group $RG --name adf-horizon-supply-prod-uks --location uksouth \
  --public-network-access Disabled

az datafactory managed-virtual-network create \
  --resource-group $RG --factory-name adf-horizon-supply-prod-uks --name default

az datafactory integration-runtime managed create \
  --resource-group $RG --factory-name adf-horizon-supply-prod-uks \
  --name ir-managed-vnet --managed-virtual-network reference-name=default type=ManagedVirtualNetworkReference
```

The same in Bicep (shape only — check the current API version):

```bicep
resource adf 'Microsoft.DataFactory/factories@2018-06-01' = {
  name: 'adf-horizon-supply-prod-uks'
  location: 'uksouth'
  identity: { type: 'SystemAssigned' }
  properties: {
    publicNetworkAccess: 'Disabled'
  }
}

resource mvnet 'Microsoft.DataFactory/factories/managedVirtualNetworks@2018-06-01' = {
  parent: adf
  name: 'default'
  properties: {}
}

resource lakePe 'Microsoft.DataFactory/factories/managedVirtualNetworks/managedPrivateEndpoints@2018-06-01' = {
  parent: mvnet
  name: 'mpe-lake'
  properties: {
    privateLinkResourceId: lake.id
    groupId: 'dfs'
  }
}

resource ir 'Microsoft.DataFactory/factories/integrationRuntimes@2018-06-01' = {
  parent: adf
  name: 'ir-managed-vnet'
  properties: {
    type: 'Managed'
    managedVirtualNetwork: { referenceName: 'default', type: 'ManagedVirtualNetworkReference' }
    typeProperties: {
      computeProperties: { location: 'AutoResolve' }
    }
  }
  dependsOn: [ mvnet ]
}
```

The target resource must **approve** managed private endpoints (the storage account owner sees a waiting connection). Build that approval into the pipeline that deploys the factory. Otherwise the first run fails with a connection error.

This linked service uses the factory's managed identity instead of a key (shape only):

```json
{
  "name": "ls_lake",
  "properties": {
    "type": "AzureBlobFS",
    "typeProperties": { "url": "https://sthorizonlakeprod.dfs.core.windows.net" },
    "connectVia": { "referenceName": "ir-managed-vnet", "type": "IntegrationRuntimeReference" }
  }
}
```

With no credential in `typeProperties`, ADF uses its system-assigned managed identity. Give that identity **Storage Blob Data Contributor** on the target container.

#### Field notes

> **War story:** in month 7, the supplier feeds failed every night for a week with a general connection error. As part of Shweta's private-by-default work, the factory had moved to a Managed VNet IR. The managed private endpoint to the SQL pricing database was still waiting for approval. The deployment had created the endpoint, but nobody owned the approval step on the database side. Now the deployment pipeline approves the connection with the CLI, and fails clearly if the approval does not happen.

A second common failure is a flood of backfill runs. Someone sets a tumbling-window trigger's start date a year back with no limit on runs at once. ADF starts hundreds of runs together against the source database. Always set max concurrency on tumbling windows.

> 🔗 **Deep dive:** for the backfill flood in numbers, and the fix, see [The backfill storm, in numbers](#de-adf-orchestration/h-the-backfill-storm-in-numbers). For the same framework rebuilt on Fabric, see [The same framework on Fabric Data Factory](#de-adf-orchestration/h-11-the-same-framework-on-fabric-data-factory).

**Interview check:** *"Is ADF being retired?"* In one line: no. ADF is supported with no end date, but Microsoft recommends Fabric Data Factory for new work. Managed Airflow in ADF takes no new instances, and Memory Optimized data flows retire on 2027-04-01.

> **Mini-challenge:** an ADF pipeline replaces Finance's laptop script. Every night it copies the ERP's `invoices` table into the data lake with a simple insert into a folder named by date. One night the copy fails at 70%, and the operator runs it again. What do the analysts find the next morning, and how should the pipeline have been built?
>
> <details><summary>Answer</summary>
>
> They find 170% of that night's invoices: the 70% from the failed run plus the full second run, all in the same dated folder. So every total for that day is too high.
>
> Build each run to own its output. Either write to a temporary path and switch it in only on success, or delete the night's folder before the copy starts. Then a rerun replaces data instead of adding it.
>
> That is what "pipelines must be idempotent" means in the production checklist. For this new work, the same rule applies to the Fabric Copy job that replaces it.
>
> </details>

### Sending email, SMS and push messages

Service Bus moves messages between your programs. It can't reach a shopper's inbox or phone. For that you need a sending service, and in Azure this changed in 2026.

**An everyday example:** you write the letter, but you don't deliver it yourself. You hand it to a postal company, and you may change companies later.

The options are shown in this table.

| Message | Where to send it from | Note |
|---|---|---|
| Push to a phone app | **Azure Notification Hubs** | One call reaches Apple, Google and Windows devices |
| Email to staff | Microsoft 365 (Exchange Online) | Needs Microsoft 365 licences |
| Email or SMS to customers | A third-party provider | This is where new work should go |
| Existing Azure Communication Services email or SMS | Keep it for now, and plan the move | Retires on 30 September 2028 |

Microsoft announced in September 2026 that **Azure Communication Services** is retiring as a standalone service. Email and SMS end on 30 September 2028. New use has been limited step by step since October 2026, and this can change at any time. So don't design new work on them. Check the retirement guide for current rules.

A safe design has these steps:

1. The business service publishes an event, such as `OrderPlaced`, to Service Bus.
2. A notification worker checks the customer's choices and picks a channel.
3. It calls the provider through one small interface of your own, so you can swap providers.
4. It records each message ID and skips repeats, because queues can deliver twice.
5. Delivery reports come back and update the record.

This C# shape shows that interface.

```csharp
public sealed record Message(string Id, string To, string Template);

public interface IEmailSender
{
    Task SendAsync(Message message, CancellationToken ct);
}
```

**Worked example:** HorizonCloud's checkout returns to the shopper at once. A worker sends the order email a moment later. If the provider is down, the message waits in the queue and is retried, and no order is lost.

**When to use it, and when not.** Use a queue and a worker for anything a customer waits for. Don't send your own mail from a virtual machine: Azure blocks outgoing port 25 for many subscription types, and new mail servers are often marked as spam. Don't use Notification Hubs for email or SMS.

**The mistake people make:** calling the provider's SDK from inside checkout. A slow provider then slows every order, and changing provider means changing many services.

### Keys and client IDs that pin you during faults

An identifier that decides where something goes can also decide what fails.

**A partition key ties a message to one partition.** A partition is one of the separate lanes inside a queue or an event stream. With a key, all messages with that key go to the same lane. That keeps their order. But when that lane is unavailable, sends with that key fail, while other keys work. Without a key, the service can choose a healthy lane. So set a key only when order or grouping really needs it. In Service Bus, a session ID also acts as the key, and so does the message ID when duplicate detection is on. Keep failed messages, for example in an outbox table, and send them again later. Don't drop the key on the retry, because order or duplicate checks may break.

**An MQTT client ID allows one live connection.** MQTT is a light messaging protocol for devices. A broker (the server in the middle) tells devices apart by client ID. If a second connection uses the same ID, the broker closes the first. The first one reconnects and closes the second, and this can repeat for hours. So give each program on a device its own ID, and add a growing, random wait before reconnecting. Watch for disconnect events whose reason says the session was taken over.

### Where a reader starts, and when it may checkpoint

A checkpoint is a bookmark that says how far a reader has got in each partition. After a restart, the reader carries on from there.

**With no checkpoint, a default decides.** A new or deleted checkpoint store means the client has no bookmark. It then starts from its default position, without an error. Some clients start at the oldest kept event, which gives repeats. Others start at the newest, which silently skips everything sent while they were down. Lag (how far behind you are) then looks like zero. So set the starting position in code, don't rely on the default, and protect the checkpoint store from being recreated by a deployment. To check, compare the number of events sent with the number processed for the same period.

**Checkpoint only what is finished.** A checkpoint means that everything up to this point is done. If HorizonCloud's consumer starts ten tasks and saves the bookmark at once, a crash loses the unfinished ones. So save it only after all earlier events have finished. With parallel work, run events with the same key in order, and different keys side by side. Track the highest point with no gaps before it. A crash then repeats some events, so make each action safe to repeat, for example with a unique event ID in the database. Test by killing the consumer during load and counting what is missing.

### One gateway for many teams and many regions

A shared API gateway saves work, but it shares risk. Two things surprise teams: who a policy change touches, and where limits are counted.

A building has one front door and many offices. Changing the front door lock affects everyone, not only the person who asked.

**Scope of a policy.** In API Management, a policy (a small rule run on each call) can apply globally, to a workspace, a product, an API or one operation. A global policy runs for every API, so one bad edit can break all teams.

1. Keep the global policy very small, and let few people change it.
2. Give teams rights only to their own APIs, for example with **workspaces** (not in every tier, so check the docs).
3. Keep policies in Git, review them, and test in a copy before production.
4. Release the change with a way back ready.

**Where limits count.** With gateways in several regions, `rate-limit` and `rate-limit-by-key` count separately in each regional gateway. A caller who reaches three regions can get three times the allowance. A self-hosted gateway also has its own counts.

So if a partner's total must hold, you have choices:

- Divide the limit between regions, and accept that it isn't exact.
- Send that partner to one region.
- Keep one central count in your own store, and accept extra delay and one more thing that can fail.

For illustration, a limit of 300 a minute in each of three regions can let through 900. Test by calling from more than one region and counting what reaches the back end.

The mistake is to read a number in a policy as a promise for the whole world.

### When two saved read positions disagree

A pipeline often remembers its progress in two places. The reader saves a **checkpoint** (how far it has read). The destination may save an **offset token** (the last event it really accepted).

You tick a list when you post each letter. The receiver ticks a list when each one arrives, and only their list shows what got there.

The two can differ after a crash:

| Situation | Restart from checkpoint | Result |
|---|---|---|
| Checkpoint is ahead of the destination | Skips events | Data is lost |
| Checkpoint is behind the destination | Sends events again | Duplicates, unless rejected |

So treat the destination's position as the truth, because it says what really arrived. On restart:

1. Ask the destination for its last accepted position, for each partition.
2. Start reading from the next event.
3. Save your checkpoint only after the destination confirms.
4. Make writes safe to repeat, for example with a unique event ID.

This only works while the source still keeps those events. So make its retention longer than your longest likely outage, and alert when lag gets close.

Keep the two positions comparable. Use one channel per partition, so one token means one place in one stream. If a channel is renamed or recreated, its saved position may be lost, so check before you resume.

To test, kill the reader during load. Then compare the event numbers sent with those stored, and look for gaps and repeats.


## Decision matrix for this chapter

The order flow worked in every test. One question at the start would have given it another home.

> [!WARNING]
> Never set up an Event Grid push subscription without a dead-letter destination. Undelivered events can be lost.

Two decision tables close the chapter. Paste them into a design review, and make every team name its choice and its reason.

### Messaging: Service Bus vs Event Grid vs Event Hubs vs Queue Storage

Start with one question: **what is the message?**

- A **command** or business action ("do this, with effect exactly once") points to **Service Bus**.
- A **notice** ("this happened, react if you care") points to **Event Grid**.
- A **data point in a stream** ("here is another fact, keep it for replay") points to **Event Hubs**.
- A **simple background job**, where cost and scale matter more than broker features, points to **Queue Storage**.

| Question | Service Bus | Event Grid | Event Hubs | Queue Storage |
|---|---|---|---|---|
| Message is a | Command or business action | Notice of a change | Fact in a stream | Simple job |
| How it is delivered | Receiver pulls, with PeekLock and settlement | Pushed to handlers (Basic); pull or push from namespace topics (Standard) | Consumer groups pull, with checkpoints | Pulled, with a visibility timeout |
| Order | Per session (FIFO per key) | Not promised | Per partition | Not promised |
| Replay | No; finished messages are gone | No | **Yes**, within the keeping period, and forever with Capture | No |
| Dead-lettering | **Built-in DLQ** on each queue or subscription | Dead-letter to a Blob container, if you set it up | None; you build "set aside and skip" | None built in; use the count of tries and a poison queue you code |
| Duplicate detection | **Yes**, by `MessageId` inside a window | No | No; idempotent producers on the Kafka endpoint | No |
| Max message size | 256 KB Standard; up to 100 MB Premium over AMQP | Small events (check the current docs) | Check the current quotas page | Small; check the current docs |
| Protocols | AMQP 1.0, HTTPS, JMS on Premium (check the current docs) | HTTPS; **MQTT v3.1.1 and v5.0** on Standard | AMQP, HTTPS, **Kafka** (Standard and above) | HTTPS |
| Best traffic level | Thousands of messages per second per namespace, depending on units | Reactions to events | Millions of events per second, depending on units | Very large waiting lists, medium rate per queue |
| Network isolation | Premium (Private Endpoint) | Private Endpoint for custom topics and namespaces | Private Endpoint | Storage account Private Endpoint |
| Typical HorizonCloud use | Orders, payments, partner sign-up | Blob-created, resource events, device status over MQTT | Click data, CDC, logs | Making thumbnails for Horizon Learn videos |
| Common misuse | Using it for very large telemetry streams | Using it for commands with no dead-letter | Using it as a job queue | Using it where order or a DLQ matters |

"My clicks are important too," says Nisha. "Can they go to Service Bus?"

"If one click gets lost, do you call somebody?" asks Ritu.

"No. But I want to read yesterday's clicks again."

"Then it's a stream. Event Hubs."

```mermaid
flowchart TB
  START["What is the message?"] --> Q1{"A command that must<br/>be processed?"}
  Q1 -->|"Yes"| Q2{"Need sessions, DLQ,<br/>de-duplication or topics?"}
  Q2 -->|"Yes"| SB["Service Bus"]
  Q2 -->|"No, cheap and simple"| SQ["Queue Storage"]
  Q1 -->|"No"| Q3{"A stream of facts,<br/>high volume or replay?"}
  Q3 -->|"Yes"| EH["Event Hubs"]
  Q3 -->|"No"| Q4{"A notification that<br/>something changed?"}
  Q4 -->|"Yes"| Q5{"Devices on MQTT,<br/>or consumers must pull?"}
  Q5 -->|"Yes"| EGS["Event Grid Standard<br/>namespace"]
  Q5 -->|"No"| EGB["Event Grid Basic<br/>system or custom topic"]
  Q4 -->|"No"| RETHINK["Rethink: maybe a<br/>synchronous API call"]
```

> **Aha!** Real systems use two or three of these together, on purpose. The most common healthy mix is **Event Grid triggers, Service Bus holds, Event Hubs records**. Event Grid notices a change. Service Bus carries the work that must happen because of it. Event Hubs keeps the stream for analysis and replay. Avoid a mix that nobody designed, where each team chose whatever was in the portal.

> **Mini-challenge:** Horizon Learn's thumbnail jobs run on Queue Storage today, which is fine. Name two new requirements that would make you move them to Service Bus, and one that would not.
>
> <details><summary>Answer</summary>
>
> Move if thumbnails must be processed **in order for each course** (sessions). Or if failed jobs need a real **dead-letter queue** with reasons and resend, not a poison queue you built yourself. A need for duplicate detection, or topics to reach several receivers, would also be a reason.
>
> This change would *not* be a reason: "the waiting list can reach a million jobs after a large upload". Queue Storage handles very large waiting lists cheaply. That is what it is good at.
>
> </details>

> 🔗 **Deep dive:** for the full comparison of brokers, including Kafka and RabbitMQ, see [Choosing a broker](#messaging-choosing), with [The side-by-side table](#messaging-choosing/h-the-side-by-side-table) and [The decision tree](#messaging-choosing/h-the-decision-tree). For a plain English decision tree, see [How to choose: the decision tree](#services-messaging/h-how-to-choose-the-decision-tree). Queue Storage has its own section in [Storage Queues: the in-tray](#services-messaging/h-storage-queues-the-in-tray).

### Workflows: Logic Apps vs Functions vs Data Factory vs Fabric Data Factory

Start with a different question: **what kind of work are you running?**

- **Business processes** across online and Azure services, with approvals and waits, point to **Logic Apps**.
- **Code** (event handlers, calculation, and flows written in code with **Durable Functions**) points to **Azure Functions**.
- **Moving large amounts of data** on schedules, in an existing Azure system, points to **Azure Data Factory**.
- **New data integration** that goes into OneLake, or uses Copy job, mirroring, dbt jobs or Airflow jobs, points to **Fabric Data Factory**.

| Question | Logic Apps | Azure Functions | Azure Data Factory | Fabric Data Factory |
|---|---|---|---|---|
| Unit of work | A business process with steps | One function call; Durable Functions for long flows | A pipeline of data activities | A pipeline, Copy job, Dataflow Gen2, Airflow job or dbt job |
| How you build it | Visual designer first; VS Code for Standard | Code first (C#, Python, JavaScript, Java and more) | Low-code designer, JSON | Low-code designer in the Fabric workspace, connected to Git |
| Strength | Connectors, approvals, long waits, run history, agent workflows | Flexibility, calculation, unit tests, event triggers | Copying at large scale, integration runtimes, SSIS, managed private endpoints | Built for OneLake, Copy job with CDC and SCD Type 2 (keeps history of changes), mirroring, one capacity bill |
| Weakness | Cost and delay per action at high volume; heavy logic is awkward | You write and maintain the connectors and retries | No new features from Microsoft; parts being retired | About 90% of ADF activities; no SSIS yet; managed private endpoints "to be determined" |
| Hosting choices | Consumption (multitenant) or Standard (single-tenant, ASEv3, hybrid) | **Flex Consumption** (GA, Linux only), Premium, Dedicated, Container Apps. Linux Consumption gets no new features and retires after 2028-09-30 | Azure IR, self-hosted IR, Managed VNet IR, Azure-SSIS IR | Fabric capacity (F SKUs); on-premises and VNet data gateways |
| Private networking | Standard with VNet integration and Private Endpoints | Flex Consumption and Premium with VNet integration | Managed VNet IR and managed private endpoints | VNet data gateway; check current docs for private endpoint support |
| Typical HorizonCloud use | Partner sign-up with an agent and approval | Payment worker, resizing images, the checkout saga | Supplier price feeds (existing) | Nightly ERP export (new) |
| Common misuse | Reading large files inside actions | Writing your own connectors to ten online services | Business approval flows | Low-delay processing of one event at a time |

```mermaid
flowchart TB
  START["What is being orchestrated?"] --> Q1{"Moving or transforming<br/>bulk data?"}
  Q1 -->|"Yes"| Q2{"New work, or data<br/>landing in OneLake?"}
  Q2 -->|"Yes"| FDF["Fabric Data Factory"]
  Q2 -->|"No, existing estate<br/>or SSIS"| ADF["Azure Data Factory"]
  Q1 -->|"No"| Q3{"Mostly connectors,<br/>approvals and waits?"}
  Q3 -->|"Yes"| LA["Logic Apps"]
  Q3 -->|"No"| Q4{"Mostly code, or a<br/>code-first saga?"}
  Q4 -->|"Yes"| FN["Azure Functions<br/>Durable Functions"]
  Q4 -->|"No"| Q5{"Pipeline lives inside<br/>Databricks?"}
  Q5 -->|"Yes"| LFJ["Databricks Lakeflow Jobs"]
  Q5 -->|"No"| REVIEW["Architecture review"]
```

> **Mini-challenge:** Finance wants refunds above a set amount to need a manager's approval. The refund request comes from the Shop. A manager approves or rejects it in Teams within two days. Then the payment partner's refund API is called. Developers own the Shop, but the finance operations team will own this flow. Logic Apps, Durable Functions or Data Factory?
>
> <details><summary>Answer</summary>
>
> Logic Apps. It is a business process with a human approval and a long wait. The people who look after it are not the Shop's developers. The Teams approval and HTTP calls are connector steps. Put a Service Bus queue in front, so the Shop only sends a command. Make the refund call safe to repeat using the refund ID, because a retried action must not refund twice.
>
> Durable Functions would also work, but it puts a finance process into developers' code. Data Factory moves data; it does not approve refunds.
>
> </details>

> **Interview tip:** an interviewer asks, "Logic Apps or Durable Functions?" Answer with **who maintains it** and **what the work is**, not a list of features. "Do integration specialists maintain a flow with many connectors and approvals? Use Logic Apps. Do developers maintain a code-heavy flow that needs unit tests? Use Durable Functions." Then say that both can use a Service Bus queue as the front door. So you can change the choice for each process.

> 🔗 **Deep dive:** for choosing between ADF, Fabric Data Factory, Lakeflow Jobs, Airflow and Dagster, see [Choosing an orchestrator](#de-adf-orchestration/h-choosing-an-orchestrator). Functions hosting plans are in [Chapter 1](#azs-compute). The checkout saga with Durable Functions is in [The checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions).

### Production checklist

Ritu puts sixteen rules on one page of HorizonCloud's integration standard. Rule 5 is Tuesday, and rule 10 is Wednesday:

| # | Rule | Applies to |
|---|---|---|
| 1 | Commands go to Service Bus, notices to Event Grid, streams to Event Hubs. Write the choice in the design document | All messaging |
| 2 | No SAS keys or access keys: `disableLocalAuth` on, a managed identity for each app, data roles on one item only | Service Bus, Event Hubs, Event Grid |
| 3 | Public network access off, Private Endpoints in the spoke, private DNS zones linked from the hub | All six services, using a tier that supports it |
| 4 | TLS 1.2 minimum everywhere | All six services |
| 5 | Every Service Bus queue and topic has a `maxDeliveryCount` chosen on purpose, dead-lettering on expiry and a DLQ alert. Every Event Grid subscription has a dead-letter destination (enforced by Azure Policy) | Service Bus, Event Grid |
| 6 | `MessageId` comes from the business key, so duplicate detection works. Receivers are safe to repeat anyway | Service Bus |
| 7 | Nothing still uses SBMP or the old `WindowsAzure.ServiceBus` library (SBMP retired 2026-09-30) | Service Bus clients |
| 8 | Partition counts are sized for the most readers at once. One consumer group per application. "Set aside and skip" for bad events. Capture on for streams that go to the data lake | Event Hubs |
| 9 | Auto-inflate maximums checked every week against real peaks | Event Hubs |
| 10 | Partner and AI traffic only through APIM. Back ends accept traffic only from APIM | APIM |
| 11 | Tokens checked with `validate-azure-ad-token` or `validate-jwt`. Rate limits and quotas per partner use a checked identity, never a header the caller sets | APIM |
| 12 | AI calls use `llm-token-limit`, `llm-emit-token-metric`, `llm-content-safety` and a semantic cache with `vary-by`. Backend pools have circuit breakers that follow `Retry-After` | APIM AI gateway |
| 13 | APIs, products and policies are in Git and deployed by pipeline. No changes in the portal in production | APIM, Logic Apps, ADF |
| 14 | Workflows that touch private resources run on Logic Apps Standard with VNet integration. Agent workflows get the smallest set of tools, with approval before writes | Logic Apps |
| 15 | New data integration starts in Fabric Data Factory. ADF only with a written reason and a review date | ADF and Fabric |
| 16 | No Memory Optimized data flows (they retire 2027-04-01). No new Managed Airflow in ADF. Tumbling windows have max concurrency | ADF |

"So, will the next sale lose orders?" asks Sunita.

"Some orders will still fail," you say. "But each one then lies in a place where we can see it and send it again."

## Check your understanding

1. A message says "capture payment for order 1042". Service Bus, Event Grid or Event Hubs, and why?

<details><summary>Answer</summary>

Service Bus. It is a command that must happen. Service Bus gives a safe hand-over, settlement, a DLQ and duplicate detection. Event Grid retries only for a limited time, and Event Hubs cannot confirm single messages.

</details>

2. Duplicate detection is on, but the same `ReserveStock` command was processed twice. Name two ways this can happen.

<details><summary>Answer</summary>

The sender used a new random `MessageId` on each retry, so nothing matched. Or the receiver's lock expired during the work, and the message was delivered again. Fixed IDs built from the data solve the first. Safe-to-repeat receivers and lock renewal solve the second.

</details>

3. The handler is down for longer than the event time to live. What happens to Event Grid push deliveries, with and without a dead-letter destination?

<details><summary>Answer</summary>

With one, expired events are written to the Blob container, ready to resend. Without one, they are dropped and nothing records them. That is how 41 orders disappeared.

</details>

4. One broken click event stops a reader moving forward on one partition. Why does Event Hubs not dead-letter it, and what do you build?

<details><summary>Answer</summary>

Event Hubs has no confirm per message and no DLQ. The reader's checkpoint can only move past an event. Build "set aside and skip": after a few failures, write the event somewhere with the error, move the checkpoint past it and alert.

</details>

5. The assistant's token budget uses an `x-tenant-id` header that the caller sets. What is the risk, and what is the fix?

<details><summary>Answer</summary>

A caller can change the header to spend other customers' budgets or read their saved answers. Use a claim from the checked token for both the limit and the semantic cache's `vary-by`.

</details>

6. A new nightly export must land in OneLake by 06:00. Logic Apps, ADF or Fabric Data Factory?

<details><summary>Answer</summary>

Fabric Data Factory: it is new work moving large data into OneLake. Logic Apps is for business processes. ADF is for existing systems or a written gap such as SSIS. Also set the trigger's time zone.

</details>

## Key takeaways

- **Choose the kind of service before the SKU.** Commands, notices, streams and simple jobs each have a natural home. These are Service Bus, Event Grid, Event Hubs and Queue Storage. Most integration failures are a message in the wrong home.
- **Service Bus:** Standard limits messages to 256 KB. Premium defaults to 1 MB and goes up to 100 MB per queue or topic, over AMQP only. SBMP retired on 2026-09-30. Sessions give order per key. The DLQ needs an owner and an alert. Duplicate detection works only with `MessageId` values built from the data.
- **Event Grid:** the Basic tier pushes system and custom topic events to handlers. The Standard tier adds namespaces with an MQTT broker (v3.1.1 and v5.0) and pull delivery. Never set up a push subscription without a dead-letter destination.
- **Event Hubs:** Basic, Standard (TUs, auto-inflate), Premium (PUs) and Dedicated (CUs). The Kafka endpoint is on Standard and above. Kafka Streams and transactions are preview on Premium and Dedicated. Capture is the cheapest way into the data lake. There is no DLQ, so build "set aside and skip".
- **API Management:** the v2 tiers are GA (Premium v2 since November 2025; Basic v2 and Standard v2 up to 10 units, Premium v2 up to 30). Use `validate-azure-ad-token` or `validate-jwt`, `rate-limit-by-key` and quotas that use a checked identity. Use the AI gateway policies for token limits, measurements, caching and content safety.
- **Logic Apps:** Consumption is shared (multitenant), with one workflow per resource. Standard is only yours (single-tenant), with many workflows and private networking. Agent workflows are preview on Consumption, and use Azure OpenAI or a Foundry project (preview) on Standard.
- **Data Factory:** supported, with no end date, but Microsoft recommends Fabric Data Factory for new work. Know the gaps (SSIS, managed private endpoints) and the parts being retired (Managed Airflow, Memory Optimized data flows).
- **Security is the same six times:** managed identity, no keys, Private Endpoints, TLS 1.2, and the smallest role at the smallest level.

On the Monday of the next sale, Sunita's question has an answer. The orders queue grew to 38,000 messages at peak and emptied in eleven minutes. No order was lost and no customer was charged twice. The DLQ held nine messages, each with a reason, and all nine were sent again before lunch.

> 🔗 **Deep dive:** for the identity, Key Vault and Private Endpoint patterns used in this chapter, see [Chapter 6](#azs-security). For monitoring these services, see [Chapter 7](#azs-observability-devops). To look up any scenario in the whole track, use [Which Azure service should I pick?](#azs-chooser).

## Next steps

- [Chapter 6: Identity, secrets, security posture and governance](#azs-security)
- [Which Azure service should I pick?](#azs-chooser)
- [Interview bank, Tier 2](#azs-interview-tier2)

## Sources

- Service Bus quotas and message size limits: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-quotas
- Service Bus premium and standard tiers: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-premium-messaging
- Service Bus sessions: https://learn.microsoft.com/azure/service-bus-messaging/message-sessions
- Service Bus dead-letter queues: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-dead-letter-queues
- Service Bus duplicate detection: https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection
- Event Grid, choose the right tier: https://learn.microsoft.com/azure/event-grid/choose-right-tier
- Event Grid MQTT broker overview: https://learn.microsoft.com/azure/event-grid/mqtt-overview
- Event Grid pull delivery: https://learn.microsoft.com/azure/event-grid/pull-delivery-overview
- Event Grid dead-letter and retry: https://learn.microsoft.com/azure/event-grid/delivery-and-retry
- Event Hubs tiers: https://learn.microsoft.com/azure/event-hubs/compare-tiers
- Event Hubs for Apache Kafka: https://learn.microsoft.com/azure/event-hubs/azure-event-hubs-apache-kafka-overview
- Event Hubs Kafka Streams: https://learn.microsoft.com/azure/event-hubs/apache-kafka-streams
- Event Hubs Capture: https://learn.microsoft.com/azure/event-hubs/event-hubs-capture-overview
- Event Hubs geo-replication: https://learn.microsoft.com/azure/event-hubs/geo-replication
- API Management v2 tiers: https://learn.microsoft.com/azure/api-management/v2-service-tiers-overview
- API Management AI gateway capabilities: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- `llm-token-limit` policy: https://learn.microsoft.com/azure/api-management/llm-token-limit-policy
- `llm-semantic-cache-lookup` policy: https://learn.microsoft.com/azure/api-management/llm-semantic-cache-lookup-policy
- `validate-azure-ad-token` policy: https://learn.microsoft.com/azure/api-management/validate-azure-ad-token-policy
- `validate-jwt` policy: https://learn.microsoft.com/azure/api-management/validate-jwt-policy
- `rate-limit-by-key` policy: https://learn.microsoft.com/azure/api-management/rate-limit-by-key-policy
- API Management throttling, counters by region and gateway: https://learn.microsoft.com/azure/api-management/api-management-sample-flexible-throttling
- API Management workspaces: https://learn.microsoft.com/azure/api-management/workspaces-overview
- API Management backends, load balancing and circuit breaker: https://learn.microsoft.com/azure/api-management/backends
- Logic Apps single-tenant vs multitenant: https://learn.microsoft.com/azure/logic-apps/single-tenant-overview-compare
- Logic Apps agent workflows: https://learn.microsoft.com/azure/logic-apps/agent-workflows-concepts
- Azure Data Factory introduction: https://learn.microsoft.com/azure/data-factory/introduction
- Fabric Data Factory upgrade paths: https://learn.microsoft.com/fabric/data-factory/upgrade-paths
- Compare Fabric Data Factory and Azure Data Factory: https://learn.microsoft.com/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory
- Fabric Copy job: https://learn.microsoft.com/fabric/data-factory/what-is-copy-job
- ADF Workflow Orchestration Manager (archived): https://learn.microsoft.com/previous-versions/azure/data-factory/concepts-workflow-orchestration-manager
- Azure Functions hosting options: https://learn.microsoft.com/azure/azure-functions/functions-scale
- Azure Communication Services retirement guide: https://learn.microsoft.com/azure/communication-services/acs-retirement-and-breaking-changes-guide
- Azure Notification Hubs overview: https://learn.microsoft.com/azure/notification-hubs/notification-hubs-push-notification-overview
- Outbound SMTP in Azure: https://learn.microsoft.com/troubleshoot/azure/virtual-network/troubleshoot-outbound-smtp-connectivity
