---
title: Chapter 5 · Messaging, events, APIs and workflows
track: Azure Services Field Guide
date: 2026-12-02
summary: How HorizonCloud chooses, configures and hardens Azure Service Bus, Event Grid, Event Hubs, API Management, Logic Apps and Data Factory, with production checklists, reference architectures, CLI and Bicep, and two decision matrices for messaging and workflows.
---

## In short

Six Azure services carry almost every message, event, API call and scheduled job that crosses a boundary in a modern Azure estate. They look alike in the portal. They are not alike in production.

Think of a city's post and transport system:

- **Azure Service Bus** is **registered post**. Every letter is signed for, tracked and kept until someone takes responsibility for it. It is the home for commands and business transactions: "charge this card", "ship this order".
- **Azure Event Grid** is the **doorbell**. Something happened, a small notice goes out, and whoever cares can react. It does not carry the parcel, only the news that the parcel arrived.
- **Azure Event Hubs** is the **conveyor belt** in a sorting office. Millions of small items flow past, in order within each lane, and you can rewind the belt to watch them again. It is for telemetry and streams, not for jobs.
- **Azure API Management (APIM)** is the **reception desk** of the building. Nobody walks into an office without passing it. It checks identity, enforces quotas, translates requests and, now, meters the tokens your AI models eat.
- **Azure Logic Apps** is the **office manager with a very thick phonebook**: hundreds of ready-made connectors. It strings together SaaS systems, approvals and, now, AI agents, with little or no code.
- **Azure Data Factory (ADF)** is the **removal van** for data. It moves tables and files on a schedule between databases, lakes and warehouses. It is still supported, but Microsoft now points new data work at **Fabric Data Factory**.

The chapter gives each service the same six-point treatment: what it is, when to use it, a production checklist, a reference architecture, how to configure it, and field notes from real failures. It ends with two decision matrices you can paste into an architecture review: one for messaging and one for workflows.

> **Aha!** The single most common integration mistake on Azure is not a wrong setting. It is the wrong service. A command sent through an event service, a job queue built on a stream, or a data pipeline built in a workflow tool will all work in a demo and all hurt in production. Most of this chapter is about picking the right shape before you pick the right SKU.

> 🔗 **Deep dive:** This chapter is the catalogue and the configuration reference. For the theory of delivery guarantees, ordering and idempotency, read [Delivery, ordering and idempotency](#messaging-delivery). For the plain-English tour of the four messaging services, read [The four Azure messaging services at a glance](#services-messaging/h-the-four-azure-messaging-services-at-a-glance).

## The business problem

It is month 6 at HorizonCloud. Horizon Shop is live in the UK and the EU, Horizon Learn has its first paying customers, and Horizon Insights has a beta AI assistant. Then, in one week, five things go wrong at once.

**Monday.** A flash sale brings ten times the usual traffic to Horizon Shop. The checkout service calls the warehouse service directly over HTTP to reserve stock. The warehouse slows down, checkout requests pile up behind it, and customers see spinning wheels. Some customers press "Pay" twice. Finance later finds 214 duplicate charges.

**Tuesday.** **Mangesh Ingle** had wired order fulfilment through an Event Grid custom topic months earlier, because it was the first thing in the portal that said "events" and it worked first time. Nobody had told him the difference between an event and a command, because nobody had written it down. The warehouse webhook was down for a long weekend of maintenance, Event Grid's retries ran out, and no dead-letter destination had been configured. Forty-one orders vanished without trace.

**Wednesday.** A marketplace partner wants to sell Horizon Learn courses through its own app. They need an API with keys, quotas and a sandbox. Today the only "API" is the internal Horizon Learn backend, reachable from the internet with no rate limit.

**Thursday.** **Manasi Gore**, the data and AI lead, shows that Horizon Insights' clickstream is being written row by row into Azure SQL. It costs a fortune, it is slow, and it cannot be replayed. In the same meeting, **Jeevan Pawaskar** from FinOps shows a chart: the AI assistant's token bill doubled in a fortnight, and nobody can say which team or tenant caused it.

**Friday.** The finance team asks for the nightly ERP extract to land in the lake by 06:00. Today, someone runs a script on a laptop.

**Kaustubh Dhavale**, the CTO, asks you to propose an integration standard before the next sale. **Rasika Patwardhan**, the cloud platform lead, will own it. **Sanika Barve** from security wants every service private and passwordless. **Pushpa Hardikar**, the CEO, asks one question: "Will the next sale lose orders?"

The answer is the integration layer below. Every arrow you draw in this chapter replaces one of the week's failures.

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
| Checkout blocked by the warehouse | Synchronous call chain | Service Bus queue between checkout and warehouse |
| Duplicate charges | No idempotency, no de-duplication | Service Bus duplicate detection plus an idempotent consumer |
| 41 lost orders | Commands sent as events, no dead-letter | Service Bus for commands; Event Grid only for notifications, with dead-lettering |
| Partner API with no limits | No gateway | API Management with subscriptions, `validate-jwt` and rate limits |
| Clickstream in SQL | Stream written as rows | Event Hubs with Capture to the lake |
| Token bill doubled | No metering per tenant | APIM AI gateway policies |
| Laptop ERP script | No orchestrator | Data Factory today, Fabric Data Factory as the target |
| Partner onboarding by email | Manual process | Logic Apps workflow with an approval step |

## Messaging and events

Three services move messages and events between HorizonCloud's systems. They overlap in the portal and differ sharply in what they promise, so read them as a set.

### Azure Service Bus

#### What it is and the problem it solves

Azure Service Bus is a fully managed **message broker**. A sender puts a message in a **queue** (one receiver takes each message) or a **topic** (each **subscription** gets its own copy). The broker holds the message durably until a receiver takes it, finishes the work and **settles** it.

Picture a hospital pharmacy. A doctor writes a prescription and drops it in the tray. The doctor does not wait at the counter while the pharmacist works. If the pharmacist is busy, prescriptions queue up. If one prescription is unreadable, it goes into a separate "query" tray instead of blocking everyone else. If the same prescription is dropped twice within ten minutes, the clerk spots it. That is Service Bus: a queue, a **dead-letter queue (DLQ)** and **duplicate detection**.

Service Bus solves Monday's and Tuesday's problems:

- **Temporal decoupling.** Checkout no longer waits for the warehouse. It sends `ReserveStock` and returns.
- **Load levelling.** The flash sale's spike sits in the queue; the warehouse drains it at its own pace.
- **Reliability.** A message is only removed after a receiver settles it, so a crash mid-processing returns the message for another try.
- **Rich broker features.** Sessions for ordering, scheduled delivery, deferral, transactions, filters on subscriptions, auto-forwarding and a DLQ per entity.

##### Tiers and the numbers that matter

Service Bus has three tiers: **Basic**, **Standard** and **Premium**.

| Tier | What you get | Maximum message size | Use it for |
|---|---|---|---|
| Basic | Queues only, shared infrastructure | Check the current quotas page | Throwaway experiments; almost never production |
| Standard | Queues, topics and subscriptions, sessions, duplicate detection, transactions; shared, pay-per-operation | **256 KB** | Dev/test, low-volume production without network isolation |
| Premium | Dedicated **messaging units**, predictable latency, network isolation, larger messages | **1 MB by default, up to 100 MB per entity over AMQP** (1 MB over HTTP) | Production that needs isolation, steady latency or big payloads |

Three facts worth memorising:

1. **Standard caps messages at 256 KB.** That includes headers and application properties.
2. **Premium raises the cap per entity, but only over AMQP.** The default is 1 MB. You can raise a queue or topic up to 100 MB, but HTTP clients stay at 1 MB. Large messages still hurt throughput; the claim-check pattern (put the payload in Blob Storage, send a pointer) is usually better.
3. **SBMP retired on 2026-09-30.** SBMP (the Service Bus Messaging Protocol) was the proprietary protocol behind the very old `WindowsAzure.ServiceBus` .NET library. If anything in your estate still uses that package, it is talking a protocol that no longer has support. Move to `Azure.Messaging.ServiceBus`, which uses AMQP 1.0.

> **Watch out!** Feature availability by tier changes over time. Basic has no topics, sessions or duplicate detection; private endpoints and IP firewall rules have been Premium-only features. Check the current tier comparison page before you promise a feature to a team.

##### Sessions, DLQ and duplicate detection in one picture

These three features are why teams choose Service Bus over a plain queue.

- **Sessions** give you **ordered, one-at-a-time processing per key**. Set `SessionId` to the order number. The broker locks that session to one receiver, so all messages for order 1042 are handled in order by one consumer, while order 1043 is handled in parallel by another. It is "first in, first out, per customer" without a single bottleneck.
- **The dead-letter queue** is a sub-queue every queue and subscription has. A message lands there when it exceeds **max delivery count** (each failed attempt increments it), when it expires and dead-lettering on expiry is on, when a subscription filter evaluation fails, or when your code dead-letters it on purpose with a reason. Nothing reads the DLQ for you. You must monitor it and replay from it.
- **Duplicate detection** remembers every `MessageId` it has seen within a **history window** you set (for example 10 minutes) and silently drops repeats. It catches the "sender timed out and sent again" case. It does **not** make your consumer idempotent: a consumer can still process the same message twice after a lock expiry.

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

> 🔗 **Deep dive:** PeekLock, prefetch, lock renewal and settlement are covered properly in [PeekLock: a library loan with a due date](#messaging-service-bus/h-peeklock-a-library-loan-with-a-due-date) and [Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer). Duplicate detection's limits are in [Duplicate detection: a bouncer with a short memory](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory).

#### When to use it and when not

**Use Service Bus when:**

- A message is a **command** or a **business transaction**: something that must happen exactly once in effect, such as "capture payment" or "reserve stock".
- You need **per-key ordering** (sessions), **delayed delivery** (scheduled messages), **deferral**, or **atomic receive-and-send** (transactions within one namespace).
- You need **publish/subscribe with filtering**: one `OrderPlaced` topic, with the email service subscribing only to `country = 'UK'`.
- You are integrating with systems that speak **AMQP 1.0**, or Java apps that use **JMS** (JMS 2.0 support has been a Premium feature; check the current docs).

**Do not use Service Bus when:**

- You need to **replay history** or let many independent readers consume the same stream at their own pace. A message is gone once settled. That is Event Hubs or Kafka.
- You are moving **millions of telemetry points per second**. The per-message broker work that gives Service Bus its guarantees also limits its throughput per unit.
- You only need to **react to a resource change** such as "a blob was created". Event Grid does that natively with far less code.
- You need a **simple, cheap work queue** with no ordering, no DLQ semantics beyond a dequeue count, and messages small enough to fit Queue Storage's limit. Queue Storage costs less and is good enough.

| Compared with | Choose Service Bus if | Choose the other if |
|---|---|---|
| Queue Storage | You need sessions, DLQ, duplicate detection, topics, transactions | You need a cheap, very large backlog of simple jobs |
| Event Grid | The message is a command that must be processed | The message is a notification that something happened |
| Event Hubs | Each message is a unit of work that one consumer owns | Each event is a data point many readers replay |
| RabbitMQ on AKS | You want a managed PaaS broker | You need AMQP 0-9-1 exchanges and run your own cluster |

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | Standard | **Premium**, sized in messaging units (start with 1, load-test, then set autoscale on CPU or memory) |
| Networking | Public endpoint, IP rules if available | `publicNetworkAccess: Disabled`, **Private Endpoint** in the spoke, private DNS zone `privatelink.servicebus.windows.net` linked to the hub |
| Identity | Entra ID for developers | **`disableLocalAuth: true`** (no SAS keys), managed identity per app, roles **Azure Service Bus Data Sender** and **Azure Service Bus Data Receiver** scoped to the queue or topic, never the namespace |
| TLS | TLS 1.2 minimum | `minimumTlsVersion: '1.2'` |
| Encryption | Microsoft-managed keys | Customer-managed keys in Key Vault only if a regulator or contract requires it (Premium) |
| Entities | Defaults | `maxDeliveryCount` set deliberately (5–10), `deadLetteringOnMessageExpiration: true`, `requiresDuplicateDetection: true` with a window that covers your sender's retry horizon, `requiresSession: true` where order matters, `lockDuration` longer than your p99 processing time |
| HA | Single region | Zone redundancy (Premium in regions with zones; check the current docs for whether it is automatic), plus a geo strategy: **Geo-disaster recovery** (metadata only, an alias you fail over) or **geo-replication** (metadata and data; check its current status before you design on it) |
| RPO/RTO | n/a | Decide in writing. Metadata-only geo-DR means in-flight messages in the primary are not in the secondary |
| Monitoring | Portal metrics | Alerts on **dead-lettered message count > 0**, **active message count age**, **server errors**, **throttled requests**, and Premium **CPU and memory per messaging unit**; diagnostic logs to Log Analytics |
| Cost traps | Standard base charge per namespace | Premium bills every messaging unit **every hour, busy or idle**. A forgotten Premium namespace in a dev subscription is a quiet monthly cost. Large messages and chatty polling receivers also inflate operations on Standard |

> **Interview tip:** When asked "how do you secure Service Bus?", say three things in order: disable SAS keys with `disableLocalAuth`, give each app a managed identity with a data-plane role scoped to its one entity, and put the namespace behind a Private Endpoint with public access off. Candidates who stop at "use Key Vault for the connection string" are describing 2019.

#### Reference architecture

HorizonCloud's checkout now sends commands to Service Bus and returns immediately. The warehouse, payment and email workers scale on queue length.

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

What the diagram shows:

- **Checkout** sends `ReserveStock` to a session-enabled queue, keyed by order number, then publishes `OrderPlaced` to a topic.
- **Warehouse** consumes the queue with KEDA-based scaling in Container Apps.
- **Payment** subscribes to the topic through a filtered subscription.
- **No connection strings** exist anywhere. Every app authenticates with a managed identity.

#### Configure it

Create a private, passwordless Premium namespace and a session-enabled, de-duplicated queue with the Azure CLI:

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

Pair the namespace with a Private Endpoint (group ID `namespace`) and a DNS zone group, exactly as in [Chapter 2](#azs-networking). Then the sender code, in C#, is short because the SDK handles AMQP, retries and token refresh:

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

> **Try this yourself:** Create a Standard namespace in a sandbox, send a 300 KB message, and read the error. Then create a Premium namespace, raise one queue's maximum message size, and send the same message over AMQP and over the REST endpoint. You will see the HTTP limit for yourself.

#### Field notes

> **War story:** On the week of the flash sale, the 214 duplicate charges did not come from the customer double-clicking alone. The checkout API retried its send after a 30-second timeout, and each retry created a new message with a new random `MessageId`. Duplicate detection was on, but it compares `MessageId`, so it had nothing to match. The fix was one line: derive `MessageId` from the business key (`reserve-{orderId}`). Mangesh had followed the SDK sample, which used a GUID; the platform standard had not yet said otherwise. Rasika added the rule to the service standard the same afternoon.

The second most common failure is a DLQ that fills for weeks while nobody looks. Make "DLQ count above zero for 15 minutes" a paging alert for every production entity, and ship a replay tool with the first release, not after the first incident.

> 🔗 **Deep dive:** The DLQ drain-and-replay job, the three-tier retry pattern and sagas with Durable Functions are in [Poison messages, DLQs and sagas](#messaging-failures), especially [The Service Bus DLQ drain and replay job](#messaging-failures/h-4-the-service-bus-dlq-drain-and-replay-job). Sizing, throttling and the bill are in [Throughput, throttling and the bill](#messaging-service-bus/h-10-throughput-throttling-and-the-bill).

**Interview check:** *"Duplicate detection is on. Why did we still process an order twice?"* One-line answer: duplicate detection only stops repeated sends with the same `MessageId` inside the window; a consumer whose lock expired mid-work will get the message again, so the consumer must be idempotent too.

### Azure Event Grid

#### What it is and the problem it solves

Azure Event Grid is a managed **event router**. A **publisher** (an Azure service, your app, or an IoT device) says "this happened". Event Grid matches the event against **subscriptions** and **filters**, then delivers it to each **handler**: a webhook, an Azure Function, a Service Bus queue, an Event Hub, a storage queue and so on.

The doorbell analogy holds. When the doorbell rings, you learn that someone is at the door. The doorbell does not carry the parcel inside, does not remember who rang yesterday and does not wait for you to finish your dinner. If you need the parcel itself, you go and get it. In Event Grid terms, an event is a small JSON notice ("blob `invoice-77.pdf` was created in container `invoices`"), and the handler fetches the blob if it needs it.

The problem it solves is **reaction without polling**. Before Event Grid, a function that processed new files had to list the container every minute. With Event Grid, Blob Storage tells you within seconds, and you pay only for events that happen.

##### Two tiers: Basic and Standard

Event Grid now has two tiers, and they are almost two products.

| | **Basic tier** | **Standard tier (namespaces)** |
|---|---|---|
| Resources | **Custom topics**, **system topics** (events from Azure services), domains and partner topics | **Namespaces**, which hold **namespace topics** and an **MQTT broker** |
| Delivery | **Push** to handlers | **Pull** delivery (consumers receive, then acknowledge, release or reject, like a light queue) and push to selected handlers (check the current docs for the list) |
| Protocols | HTTPS publishing | HTTPS publishing plus **MQTT v3.1.1 and v5.0** for devices and apps |
| Typical use | React to Azure resource events; fan out app notifications to webhooks and functions | IoT and app messaging over MQTT; consumers that cannot expose a public webhook and want to pull |
| Capacity model | Per-operation, serverless | Throughput units on the namespace (check the current docs for sizing) |

Where the Basic tier is a doorbell, the Standard tier adds a **pigeonhole**. With pull delivery, consumers ask for events when they are ready and acknowledge them when done. That removes the need for a public HTTPS endpoint, which was the single biggest objection security teams had to push delivery.

The **MQTT broker** lets devices and apps publish and subscribe over MQTT, using **topic spaces**, **clients**, **client groups** and **permission bindings** to say who may publish or subscribe to which topic pattern. MQTT messages can be routed into a namespace topic, and from there to Azure services.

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

> 🔗 **Deep dive:** For the plain-English case for events vs messages, and when Event Grid is the right doorbell, read [Event Grid: the doorbell](#services-messaging/h-event-grid-the-doorbell).

#### When to use it and when not

**Use Event Grid when:**

- You want to **react to Azure resource events**: a blob created, a resource deleted, a Key Vault secret near expiry, a container image pushed. System topics give you these with no code on the publisher side.
- You want **lightweight fan-out of notifications** to many handlers, with filtering by event type or subject.
- You have **devices or apps that speak MQTT** and need a managed broker with fine-grained publish and subscribe permissions (Standard tier).
- You want a consumer to **pull events from a private network** without exposing a webhook (Standard tier).

**Do not use Event Grid when:**

- The message is a **command that must not be lost** and must be processed in order or exactly once in effect. Push delivery retries for a limited time, then drops or dead-letters. Use Service Bus.
- You need **high-volume streaming** with replay. Use Event Hubs.
- You need **long retention**. Event Grid is a router, not a store.
- You want **ordering**. Event Grid does not promise delivery order.

| Compared with | Choose Event Grid if | Choose the other if |
|---|---|---|
| Service Bus | The payload is "something happened" and a missed event can be reconciled | The payload is "do this" and must be done |
| Event Hubs | Discrete, low to medium volume events that trigger actions | Continuous, high-volume streams you analyse or replay |
| IoT Hub | You need a standards-based MQTT broker for pub/sub between devices and apps | You need device twins, device management and cloud-to-device commands per device (check the current IoT Hub docs) |
| Polling with a timer | Always, if the source emits events | Only if the source has no events |

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | Basic for Azure resource events | Basic for system and custom topics; **Standard namespaces** where you need MQTT or pull delivery |
| Networking | Public publishing endpoint | Custom topics and namespaces: **public network access disabled**, **Private Endpoint** for publishing. For push to private handlers, deliver to Service Bus, Event Hubs or Storage queues using **managed identity** rather than to a webhook on the internet |
| Identity | Access keys for quick tests | **Disable local (key) auth** on custom topics and namespaces; publishers use Entra ID with the **EventGrid Data Sender** role. Give the topic a **managed identity** and grant it the data-sender role on the destination (for example Service Bus Data Sender) |
| Webhook security | Validation handshake | Use Entra ID-protected webhooks, validate the token in the handler, and prefer Azure-native destinations over public webhooks |
| Schema | Event Grid schema | **CloudEvents 1.0** for new work; it is portable and is the schema namespace topics use (check the current docs) |
| Reliability | Defaults | **Dead-lettering to a Blob container** on every subscription; a **retry policy** with a sensible maximum attempts and event time-to-live; alerts on **dead-lettered events** and **dropped events** |
| Filtering | None | Filter on event type and subject so handlers do not receive and discard most events (you pay for each delivery) |
| HA | n/a | Basic tier offers regional failover behaviour for some resources; check the current docs. For critical flows, land events in Service Bus and treat Event Grid as the trigger, not the record |
| Cost traps | Negligible | Unfiltered subscriptions that deliver every event to a handler that ignores most of them. Retries to a dead webhook also cost operations. On Standard, throughput units are billed whether you use them or not |

> **Watch out!** Push delivery to a webhook that is down does not hold events for ever. After the retry policy is exhausted, an event is either dead-lettered, if you configured a dead-letter destination, or dropped. Tuesday's 41 lost orders were exactly this. The rule HorizonCloud adopted: **no subscription without a dead-letter destination**, enforced by Azure Policy.

#### Reference architecture

HorizonCloud uses both tiers. Basic system topics react to new invoices in Blob Storage. A Standard namespace with MQTT carries status messages from Horizon Learn's in-studio recording kits.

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

Notice the pattern on the left: **Event Grid triggers, Service Bus holds**. The system topic delivers the "blob created" notice into a Service Bus queue using the topic's managed identity. The function reads from the queue with full DLQ and retry semantics. If the function is down for a weekend, nothing is lost: the notices wait in the queue.

#### Configure it

A system topic on a storage account, delivering CloudEvents to a Service Bus queue with a dead-letter container (flag names are shape only; confirm with `--help`):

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

A Standard namespace with MQTT enabled, in Bicep (shape only — check the current API version and property names):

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

> **War story:** Tuesday's lost orders were not careless engineering. Mangesh picked Event Grid because the portal labelled it "events", the order flow worked in testing, and the platform had no rule that said "commands go to Service Bus". When the warehouse webhook went down for a long maintenance weekend, Event Grid did what it is designed to do: it retried with back-off, gave up, and, with no dead-letter destination configured, dropped the events. The fix had three parts: move commands to Service Bus, add dead-letter destinations to every remaining subscription, and add an Azure Policy that denies subscriptions without one.

A second common failure: a handler that does slow work inside the webhook call. Event Grid expects a quick success response; slow handlers cause timeouts, retries and duplicate processing. Acknowledge fast and queue the work.

> 🔗 **Deep dive:** How Event Grid, Service Bus and Event Hubs fit together in one design is in [The rest of the Azure family](#messaging-choosing/h-the-rest-of-the-azure-family).

**Interview check:** *"Why would you put Service Bus behind Event Grid instead of pointing Event Grid at a Function directly?"* One-line answer: Event Grid's retries are time-bound and it is not a store, so landing events in Service Bus gives you durable buffering, a DLQ and controlled concurrency when the consumer is slow or down.

### Azure Event Hubs

#### What it is and the problem it solves

Azure Event Hubs is a managed, partitioned **event streaming** service. Producers append events to an **event hub**, which is split into **partitions**. Each partition is an ordered, append-only log. **Consumer groups** read the log independently, each keeping its own position (a **checkpoint** or **offset**). Events stay for the retention period whether or not anyone has read them.

The conveyor belt in a sorting office is the right picture. Parcels flow along several belts (partitions). Each team (consumer group) has its own camera watching the belts and its own bookmark of where it got to. The fraud team can rewind its camera to last Tuesday without disturbing the analytics team. Nothing is "taken" off the belt; it simply falls off the end when retention expires.

Event Hubs solves Thursday's problem. Horizon Insights' clickstream is a firehose of small, independent facts. Writing each one as a row in Azure SQL meant one transaction per click. With Event Hubs, the web front end batches events into the hub, **Capture** writes them to the lake as files every few minutes, and a streaming job computes live dashboards. Analysts can replay a day of clicks into a new model without asking anyone to resend anything.

##### Tiers

| Tier | Capacity unit | What it adds | Kafka endpoint |
|---|---|---|---|
| **Basic** | Throughput units (TUs) | Entry level, limited consumer groups and short retention | **No** |
| **Standard** | Throughput units, **auto-inflate** | Kafka endpoint, Capture, more consumer groups | **Yes** |
| **Premium** | **Processing units (PUs)** | Isolated resources, longer retention, larger partition counts, **geo-replication**, Kafka compression and preview Kafka transactions and Kafka Streams | **Yes** |
| **Dedicated** | **Capacity units (CUs)** | Single-tenant cluster, highest scale and retention, geo-replication | **Yes** |

Numbers from the current tier comparison:

- Basic and Standard allow **up to 20 TUs self-serve**; Standard can go to **40 TUs by support request**.
- Exact retention, partition and consumer-group limits per tier change; check the current quotas page before you size.

##### The Kafka endpoint

Standard, Premium and Dedicated namespaces expose an **Apache Kafka endpoint**. Existing Kafka clients (Kafka 1.0 and later) connect on **port 9093 with SASL_SSL**, without code changes beyond configuration. The concepts map one to one:

| Kafka | Event Hubs |
|---|---|
| Cluster | Namespace |
| Topic | Event hub |
| Partition | Partition |
| Consumer group | Consumer group |
| Offset | Offset |

Authentication is **OAuth 2.0 through Microsoft Entra ID** (SASL `OAUTHBEARER`, the recommended route) or a SAS connection string (SASL `PLAIN`). **Kafka Streams** and **Kafka transactions** are still public preview and only on Premium and Dedicated. **Compression** on the Kafka endpoint is Premium and Dedicated only, and gzip only. Delivery is **at-least-once**; idempotent producers are supported, and consumers must be idempotent.

> **Aha!** "We use Kafka" and "we need to run Kafka" are different sentences. If your teams want the Kafka client API and ecosystem, the Event Hubs Kafka endpoint gives you that with no brokers to patch. If they need Kafka Connect clusters, compacted topics as a database, or exact broker-level tuning, you are in the territory of Confluent Cloud or self-managed Kafka on AKS.

##### Capture

**Capture** writes the stream to **Azure Blob Storage or Azure Data Lake Storage Gen2** automatically, in time or size windows you choose (for example every 5 minutes or every 300 MB, whichever comes first). Files are written in Avro; other formats are available through the no-code editor and Stream Analytics (check the current docs). Capture works with events sent over the Kafka endpoint too. It is the cheapest way to get a stream into the lake for batch processing, and it turns the hub's short retention into an unlimited archive.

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

> 🔗 **Deep dive:** Partitions, consumer groups, checkpoints, and the Kafka endpoint with Entra ID are covered in [Kafka and Azure Event Hubs](#messaging-kafka), especially [Event Hubs: Kafka-shaped, Azure-managed](#messaging-kafka/h-event-hubs-kafka-shaped-azure-managed) and [Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id).

#### When to use it and when not

**Use Event Hubs when:**

- You ingest **telemetry, clickstream, logs or IoT data** at high volume.
- **Many independent readers** need the same data, each at its own pace.
- You need **replay**: rebuild a model, backfill a table, or reprocess after a bug.
- Your teams use **Kafka clients** and you want a managed endpoint.
- You need **change data capture** events from databases (for example Debezium over the Kafka endpoint) to flow into a lakehouse.

**Do not use Event Hubs when:**

- Each message is a **job** that one worker must own, with per-message retry and dead-lettering. Event Hubs has no per-message acknowledgement and no DLQ. A single bad event blocks a partition's checkpoint until your code skips or parks it. Use Service Bus.
- You need **per-message TTL, scheduling or deferral**. Those are broker features.
- Volume is low and you only need notifications. Event Grid is simpler.
- You want a database. A compacted log is not a query engine; land the data in a lakehouse or Eventhouse.

| Compared with | Choose Event Hubs if | Choose the other if |
|---|---|---|
| Service Bus | Stream of facts, many readers, replay | Jobs with per-message settlement and DLQ |
| Event Grid | High volume, ordered per partition, retained | Discrete reactions, push to handlers |
| Self-managed Kafka on AKS | You want managed Kafka-protocol ingestion | You need full Kafka features, Connect clusters and broker tuning |
| Fabric Eventstreams | You need an Azure-native ingestion hub for many consumers outside Fabric | Your consumers live in Fabric and you want no-code routing into Eventhouse or a Lakehouse (each eventstream is backed by an Event Hubs namespace anyway) |

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | Standard, 1 TU | **Standard with auto-inflate** for moderate, spiky volume; **Premium** when you need isolation, longer retention, geo-replication or Kafka compression; **Dedicated** for very large, steady volume |
| Partitions | 2–4 | Size for **peak consumer parallelism**, not today's load. Partition count is hard or impossible to reduce later and, on lower tiers, hard to change at all; check the current docs |
| Networking | Public | `publicNetworkAccess: Disabled`, **Private Endpoint** (`privatelink.servicebus.windows.net`, the same zone Service Bus uses), trusted Microsoft services allowed only if Capture or another Azure service needs it |
| Identity | Entra ID | **`disableLocalAuth: true`**; producers get **Azure Event Hubs Data Sender** on the hub, consumers get **Azure Event Hubs Data Receiver**; Kafka clients use `OAUTHBEARER` with a managed identity |
| TLS | 1.2 | `minimumTlsVersion: '1.2'` |
| Capture | Off | On for any stream that must land in the lake; give the namespace a managed identity with **Storage Blob Data Contributor** on the target container |
| Consumers | One group | **One consumer group per independent application**; never share a group between two apps |
| Checkpointing | In memory | In Blob Storage via `EventProcessorClient`, or Kafka offsets; checkpoint after processing, not before |
| HA and DR | Single zone | Zone redundancy where supported; **geo-replication** (Premium and Dedicated, synchronous with RPO 0 or asynchronous with a set maximum lag, customer-initiated promotion, one namespace hostname). Kafka clients need Kafka 2.1.0+ or librdkafka 2.1.0+ for geo-replication. The older **Geo-disaster recovery** feature also exists; it is commonly described as metadata-only, so check the current docs |
| Monitoring | Portal | Alerts on **throttled requests**, **incoming vs outgoing bytes**, **consumer lag per partition**, **Capture backlog** and **server errors** |
| Cost traps | n/a | **Auto-inflate scales TUs up but does not scale them back down by itself** (check the current docs); you keep paying the high-water mark until you lower it. Capture adds a charge on Standard. Over-partitioned Premium hubs waste PUs. A chatty consumer group re-reading from the start costs egress |

> **Interview tip:** If asked "how many partitions?", do not give a number. Say: "Partitions cap consumer parallelism and preserve order per key. I size for peak parallel consumers with headroom, choose a partition key that spreads load evenly, and remember the count is hard to change later." Then give a number for the stated workload.

#### Reference architecture

Horizon Insights' clickstream, after Thursday:

```mermaid
flowchart LR
  subgraph web["Shop and Learn front ends"]
    FE["Azure Container Apps<br/>collector API"]
  end
  APIM["API Management<br/>public collector route"]
  subgraph ehns["evhns-horizon-insights-prod-uks, Premium"]
    EH["Event Hubs<br/>clickstream, 32 partitions"]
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

The collector API batches events per browser session and sends them with the session ID as the **partition key**, so each visitor's clicks stay in order. Capture lands raw files in the bronze zone; Databricks builds silver and gold tables from them.

#### Configure it

A Standard namespace with auto-inflate, a hub with Capture, and Entra-only auth (flag names are shape only; confirm with `--help`):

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

A Kafka client pointing at the namespace, with Entra ID (properties shown; the token callback depends on your client library):

```properties
bootstrap.servers=evhns-horizon-insights-prod-uks.servicebus.windows.net:9093
security.protocol=SASL_SSL
sasl.mechanism=OAUTHBEARER
# Supply a token for https://evhns-horizon-insights-prod-uks.servicebus.windows.net/.default
# through your client's OAuth callback using a managed identity
```

#### Field notes

> **War story:** Six weeks after launch, Manasi's feature pipeline stopped advancing on one partition while the others raced ahead. One malformed event, produced by an old mobile app build, threw an exception every time it was read. The consumer never checkpointed past it, so it re-read the same event in a loop. Event Hubs has no DLQ to save you. The fix was a "park and skip" rule: after three failures on the same offset, write the raw event to a `clickstream-parked` container with the error, checkpoint past it, and alert. Nobody had built this because the system never told them they needed it.

Another frequent surprise is a bill that does not come down after a traffic spike, because auto-inflate raised TUs and nobody lowered them. Jeevan now runs a weekly check that compares the current TU count with the past week's peak usage.

> 🔗 **Deep dive:** Debezium CDC into Event Hubs over the Kafka protocol is in [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol). The streaming side, Event Hubs to bronze Delta with Structured Streaming, is in [POS events: Event Hubs to bronze, then a watermarked aggregate with restatement](#de-delta-streaming/h-4-pos-events-event-hubs-to-bronze-then-a-watermarked-aggregate-with-restatement). Lag monitoring that helps is in [Monitoring lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps).

**Interview check:** *"A team wants to use Event Hubs as a job queue for order processing. What do you tell them?"* One-line answer: Event Hubs has no per-message settlement, no DLQ and ordered checkpoints per partition, so one poison event blocks a partition; use Service Bus for jobs and Event Hubs for streams.

## APIs and workflows

The next three services sit above the messaging layer. API Management governs who may call what, Logic Apps strings business steps together, and Data Factory moves data in bulk.

### Azure API Management

#### What it is and the problem it solves

Azure API Management (APIM) is a managed **API gateway** with a **developer portal** and a **management plane**. Every API call from a client passes through the gateway, which runs a pipeline of **policies** (small XML instructions) on the way in and on the way out: check the token, enforce the rate limit, rewrite the URL, call the backend, strip internal headers, cache the response, log the call.

Think of the reception desk in a large office building. Visitors do not wander the corridors. They sign in, show ID, get a badge that opens only certain floors, and are told "you can visit at most ten times a day". The receptionist knows which room each department has moved to this month, so visitors never need to. When the building opens a new wing for a partner company, the desk issues new badges without anyone changing the offices.

APIM solves Wednesday's and Thursday's problems:

- **The partner API.** A product called "Horizon Learn Partner API" with subscription keys, an Entra ID token check, a per-partner rate limit and quota, a sandbox and a self-service developer portal.
- **The token bill.** An **AI gateway** in front of Azure OpenAI that enforces a token budget per tenant, emits token metrics with tenant dimensions, caches similar prompts and applies Prompt Shields.

##### Classic tiers and v2 tiers

APIM now has two families. Both are current.

| Family | Tiers | Notes |
|---|---|---|
| **Classic** | **Consumption**, **Developer**, **Basic**, **Standard**, **Premium** | Consumption is serverless and per-call. Developer is for non-production only, with no SLA. Classic Premium is the long-standing enterprise tier for full VNet injection, multi-region deployment and self-hosted gateways (check the current docs for the exact feature list) |
| **v2** | **Basic v2**, **Standard v2**, **Premium v2**, all **GA** | Faster provisioning and scaling on a newer platform. **Premium v2 went GA in November 2025** and is in **35 regions as of November 2026**. **Basic v2 and Standard v2 scale to 10 units; Premium v2 scales to 30 units** |

How to read the choice in late 2026:

- **New production workloads:** start with **Standard v2**. Move to **Premium v2** when you need full network isolation (VNet injection) or more than 10 units. Check the current v2 feature matrix for VNet integration (outbound) vs injection (inbound and outbound) per tier.
- **Classic Premium:** keep it where you already rely on features v2 does not yet match for you, such as multi-region gateways or self-hosted gateways. Check the current comparison before migrating.
- **Consumption:** good for low-volume or spiky APIs, and for experiments. It lacks several features this chapter relies on, including the backend circuit breaker and `llm-token-limit`.
- **Developer:** never in production. It has no SLA.

> **Watch out!** APIM tier changes are not always in-place. Moving between the classic and v2 families has historically meant a new instance or a documented migration path, not a slider. Pick the family deliberately on day one, and check the current migration docs before you plan to change it later.

##### Policies you will write every week

Policies run in four sections: `inbound`, `backend`, `outbound` and `on-error`. Each section can call `<base />` to inherit the policy from the wider scope (global, product, API, operation).

| Need | Policy | What it does |
|---|---|---|
| Reject calls without a valid token from any OpenID Connect provider | `validate-jwt` | Checks signature, issuer, audience, expiry and required claims against an OpenID configuration URL |
| Reject calls without a valid Microsoft Entra token | `validate-azure-ad-token` | A simpler, Entra-specific check: tenant ID, allowed client application IDs, audiences and required claims, with no OpenID URL to manage |
| Short-term throttling per subscription | `rate-limit` | For example 100 calls per 60 seconds; returns 429 when exceeded |
| Short-term throttling by any key | `rate-limit-by-key` | Key by client IP, a JWT claim, a tenant header; returns 429 |
| Long-term allowance | `quota` / `quota-by-key` | For example 100,000 calls per month per partner; returns 403 when exhausted |
| Call the backend with Azure identity | `authentication-managed-identity` | Gets a token for the backend using APIM's managed identity, so no keys are stored |
| Route to a backend or pool | `set-backend-service` | Points at a named **backend** entity, which can be a **load-balanced pool** with priorities, weights and a **circuit breaker** |

Two subtleties that come up in reviews:

- **Rate limits are per gateway, not globally exact.** In multi-unit or multi-region deployments, counters are kept per gateway and synchronised approximately. Treat limits as protection, not billing (check the current docs for each policy's counter behaviour).
- **Some by-key policies are not available on Consumption.** Check the policy reference's tier list before you design on Consumption.

##### The AI gateway policies

APIM's **AI gateway** capabilities sit in front of Azure OpenAI in Foundry Models and other model APIs. Supported model APIs are **OpenAI Chat Completions and Responses**, **Anthropic Messages (v2 tiers only)** and **Google Vertex AI**. A **unified model API** is in preview. APIM can also front **MCP servers** and **A2A** (agent-to-agent) APIs.

| Policy | What it does | Key facts |
|---|---|---|
| `llm-token-limit` | Token-per-minute limits and token quotas per **counter key** (subscription, tenant, user) | Exceeding `tokens-per-minute` returns **429**; exceeding `token-quota` returns **403**. `token-quota-period` runs from Hourly to Yearly. `estimate-prompt-tokens` is required; streaming always estimates. Counters are **per gateway**. v2 tiers use a token bucket, classic tiers a sliding window. **Not on Consumption** |
| `llm-emit-token-metric` | Emits prompt, completion and total token counts to Application Insights | Up to **5 custom dimensions**, for example tenant, product and model |
| `llm-semantic-cache-lookup` / `llm-semantic-cache-store` | Returns a cached completion for a semantically similar prompt | All tiers. Needs an **embeddings backend** (`embeddings-backend-id`, `embeddings-backend-auth="system-assigned"`) and an external cache: **Azure Managed Redis** or another RediSearch-compatible cache. `score-threshold` runs 0.0–1.0, lower is stricter; start around **0.05**, and above **0.2** risks wrong answers. Use `vary-by` to partition per tenant or user |
| `llm-content-safety` | Sends prompts to Azure AI Content Safety, including **Prompt Shields** | Returns **403** on detection |

Pair these with **backend pools** of several model deployments, ordered by priority (for example a provisioned deployment first, then a Standard deployment), and a **circuit breaker** rule per backend that trips on 429 and honours `Retry-After` (`acceptRetryAfter: true`). When a breaker trips, APIM stops sending to that backend and moves to the next priority group; if every backend is tripped, APIM returns 503. Circuit breakers are not available on Consumption.

> **Watch out!** Azure OpenAI 429 responses can carry a very large `Retry-After` value. If your circuit breaker honours it without thinking, one throttled deployment can be taken out of the pool for far longer than you expect. Decide the trip duration and test it.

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

> 🔗 **Deep dive:** The gateway pattern, BFFs and offloading are in [Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk) and [The JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root). AI cost control with APIM is in [APIM as the cost referee](#llmops-finops/h-apim-as-the-cost-referee) and [Semantic caching: answering the same question once](#llmops-finops/h-semantic-caching-answering-the-same-question-once). The content safety policy is in [The APIM llm-content-safety policy](#llmops-guardrails/h-the-apim-llm-content-safety-policy).

#### When to use it and when not

**Use APIM when:**

- You **publish APIs to partners or customers** and need keys, products, quotas, a developer portal and versioning.
- You need **one place to enforce cross-cutting policy** across many internal APIs: token validation, rate limits, header hygiene, logging.
- You front **AI models** and need token budgets, chargeback metrics, semantic caching, failover between deployments and a content safety floor.
- You want to **expose MCP servers or A2A agents** behind the same governance as your other APIs.

**Do not use APIM when:**

- You only need **global load balancing, TLS offload, caching of static content and a WAF** at the edge. That is Azure Front Door. Many designs put Front Door in front of APIM, not instead of it.
- You need a **per-client aggregation layer with business logic** (a BFF). Build that as a service; APIM can host light aggregation but should not hold business rules.
- **Service-to-service calls inside one cluster** need retries, mTLS and traffic splitting. That is a service mesh or the platform's built-in ingress, not APIM on every hop.
- You need **very high throughput with sub-millisecond overhead** on an internal hot path. Measure first; a gateway adds a hop.

| Compared with | Choose APIM if | Choose the other if |
|---|---|---|
| Azure Front Door | You need API products, keys, quotas, token checks, transformations | You need global edge routing, WAF and CDN |
| Application Gateway | You need API governance and a developer portal | You need a regional layer-7 load balancer with WAF for web apps |
| YARP or a BFF service | Policy is generic and shared | Logic is client-specific and needs code |
| Calling Azure OpenAI directly | Several teams or tenants share model capacity | A single app with its own deployment and no chargeback need |

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | **Developer** (classic) or **Basic v2** for non-production | **Standard v2** by default; **Premium v2** for network isolation and up to 30 units; classic **Premium** where you depend on its multi-region or self-hosted gateway features |
| Networking | Public gateway | Front Door with WAF in front; APIM reachable only from Front Door (Private Link origin or access restrictions, depending on tier); **outbound VNet integration** (Standard v2) or **VNet injection** (Premium v2, classic Premium) so backends can stay on Private Endpoints. Check the current per-tier networking matrix |
| Identity | Subscription keys | Clients use **Entra ID tokens** checked by `validate-azure-ad-token` or `validate-jwt`; subscription keys identify the product and partner, not the user. APIM uses a **managed identity** to call backends and to read **named values from Key Vault** |
| TLS | Defaults | TLS 1.2 minimum on client and backend sides; disable older protocols and weak ciphers in the protocol settings |
| Policies | Ad hoc | Global policy with `<base />` discipline; `rate-limit-by-key` and `quota-by-key` per partner; strip `X-Powered-By` and internal headers on outbound; `on-error` returns a safe problem body |
| AI gateway | Direct calls | `llm-token-limit` per tenant, `llm-emit-token-metric` with tenant and product dimensions, semantic cache with `vary-by`, `llm-content-safety`, and backend pools with circuit breakers that honour `Retry-After` |
| Scaling and HA | 1 unit | At least 2 units for production in zone-capable regions (check zone support per tier); autoscale on capacity for v2 where supported |
| DevOps | Portal edits | APIs, products and policies in source control, deployed with Bicep or the APIOps toolkit; the portal is read-only for humans in production |
| Monitoring | Basic | Diagnostic logs to Log Analytics, Application Insights per API with sampling; alerts on **capacity**, **4xx/5xx rate**, **backend duration** and token metrics |
| Cost traps | n/a | Leaving a classic Premium unit running in a test subscription; scaling units to absorb traffic that should have been cached; logging full request and response bodies for every call into Log Analytics; semantic cache embeddings calls that cost more than the completions they save on low-repeat traffic |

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

HorizonCloud runs **Premium v2**, injected into a dedicated APIM subnet, because every backend behind it is private and Sanika's standard is private by default. Create the instance with a managed identity (provisioning a v2 tier is much faster than classic, but still not instant; flag and property names for v2 VNet injection are shape only — check the current docs):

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

Bicep for the instance and an AI backend pool with circuit breakers (shape only — check the current API version and property names):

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

The partner API's inbound policy (shape only; check attribute names in the policy reference):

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

The assistant's AI gateway policy (shape only; check attribute names in the policy reference):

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

> **Mini-challenge:** The assistant's tenant ID comes from an `x-tenant-id` header. What is wrong with using it as the counter key, and what would you use instead?
>
> <details><summary>Answer</summary>
>
> A header is set by the caller, so a client can change it to spread its usage across other tenants' budgets or to read another tenant's cached answers. Take the tenant from a validated token claim instead (for example a `tid` or custom claim, read through the token that `validate-azure-ad-token` checked), and use that for both the counter key and the cache `vary-by`.
>
> </details>

#### Field notes

> **War story:** Jeevan's doubled token bill came from one internal team's evaluation script, which replayed 40,000 prompts against the production assistant endpoint every night "because it was the only URL they had". There was no gateway, so there was no limit, no tenant dimension and no way to tell. After APIM went in, the same script hit its 429 within minutes, the token metric showed the team by name, and they moved to their own deployment with its own budget. Nobody had done anything wrong; the platform simply had no meter.

The other classic failure: APIM deployed with a public gateway and backends that are still public "for now". Attackers skip the gateway and call the backend directly. Backends behind APIM must accept traffic only from APIM: Private Endpoints and access restrictions, plus a check of the token audience in the backend itself.

**Interview check:** *"`validate-jwt` or `validate-azure-ad-token`?"* One-line answer: use `validate-azure-ad-token` when every caller presents a Microsoft Entra token, because it is simpler and Entra-aware; use `validate-jwt` for other OpenID Connect providers, or when you need its extra options.

### Azure Logic Apps

#### What it is and the problem it solves

Azure Logic Apps is a managed **workflow engine** with a visual designer and a large catalogue of **connectors**. A workflow starts with a **trigger** (a new Service Bus message, an HTTP request, a schedule, a new row in a SaaS system) and runs a sequence of **actions**: call an API, transform JSON, wait for an approval, branch, loop, retry. Every run is recorded step by step, with inputs and outputs you can inspect.

The office manager with the thick phonebook is the picture. You do not write code to phone the CRM, then the e-signature service, then the finance system. You tell the office manager the steps, and they know everyone's number, how to ask nicely, how long to wait, and what to do if nobody answers. Every call is written in the day book, so when something goes wrong you can see exactly which call failed and what was said.

Logic Apps solves the partner onboarding problem from Wednesday. Today, a partner fills in a form, someone emails legal, legal emails finance, and eventually someone creates an APIM subscription by hand. With Logic Apps, the form triggers a workflow that creates a record in the CRM, sends the contract for signature, waits for the signature event, asks a product manager for approval in Microsoft Teams, then calls the APIM management API to create the partner's subscription. Each step retries on its own, and each run is auditable.

##### Consumption vs Standard

| | **Consumption** | **Standard** |
|---|---|---|
| Hosting | **Multitenant**, serverless | **Single-tenant**: runs on its own plan, on an **App Service Environment v3**, or on **hybrid** infrastructure you manage |
| Shape | **One workflow per Logic App resource** | **Many workflows per Logic App resource**, deployed together like an app |
| Workflow types | Stateful | **Stateful** (run history persisted) and **stateless** (in memory, faster, for short request-response flows) |
| Networking | Limited; outbound IPs are shared ranges | **VNet integration** for outbound and **Private Endpoints** for inbound (check the current docs) |
| Connectors | Managed (shared) connectors | Managed connectors plus **built-in connectors** that run in-process, such as Service Bus, Event Hubs, SQL and Blob, which are faster and can reach private endpoints through the VNet (check the current list) |
| Dev experience | Portal designer, ARM templates | Portal and **VS Code**, local runs, a project you put in Git and deploy through CI/CD |
| Billing | Per action and connector execution | Per hosting plan (compute reserved), with managed connector calls billed separately |
| Best for | Low-volume, event-driven SaaS glue, quick wins | Production integration that must be private, versioned and predictable |

##### Agent workflows

Logic Apps now supports **agent workflows**. An agent workflow contains an **agent** action that is given **instructions**, a **model**, and a set of **tools**, where each tool is a group of ordinary workflow actions (for example "look up partner in CRM" or "create APIM subscription"). The model decides which tools to call, in what order, until the task is done. The workflow still records every tool call in the run history.

Where you can run them:

- **Consumption:** agent workflows are in **preview**, using **Foundry models**.
- **Standard:** agent workflows use **Azure OpenAI** or a **Foundry project**; the **Foundry project option is preview**.

Check the current docs for the workflow types on offer (for example autonomous and conversational agents), the regions and the model list.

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

> **Aha!** An agent workflow is still a workflow. The tools are the same deterministic actions you would have wired by hand, with the same connections, identities and retry policies. What changes is who decides the order. That makes the **tool boundary** your control point: give the agent only the tools it needs, keep write tools behind an approval step, and treat the model's choices as untrusted input.

> 🔗 **Deep dive:** Tool allow-lists, approval for write tools and prompt-injection defences are in [Layer 3: tools, permissions and human approval](#llmops-guardrails/h-layer-3-tools-permissions-and-human-approval). Orchestration choices for sagas, including Logic Apps and Durable Functions, are in [Other orchestration options on Azure](#messaging-failures/h-8-other-orchestration-options-on-azure).

#### When to use it and when not

**Use Logic Apps when:**

- The work is **integration glue**: SaaS to SaaS, approvals, notifications, file handoffs, B2B messages.
- **Connectors exist** for most of the systems involved, so you configure rather than code.
- **Business analysts or integration specialists** maintain the flow and value the visual run history.
- The process is **long-running with waits**: wait for a signature, wait three days, wait for a human.
- You want an **agent** to choose among a fixed set of well-governed actions, with every step recorded.

**Do not use Logic Apps when:**

- The work is **compute-heavy or algorithmic**: parsing large files, complex transformations, tight loops. Use Azure Functions or a container.
- You need **high-throughput, low-latency** message processing (thousands of messages per second). Per-action overhead adds up in both latency and cost.
- You are **moving bulk data** between databases and lakes. Use Data Factory or Fabric Data Factory.
- Your team is happier in **code with unit tests** for complex orchestration. Durable Functions gives you the same durable-orchestration model in C#, Python, JavaScript or Java.

| Compared with | Choose Logic Apps if | Choose the other if |
|---|---|---|
| Azure Functions | Mostly connector calls, waits and approvals | Mostly code and computation |
| Durable Functions | Designer-first, connector-heavy, maintained by integration staff | Code-first orchestration with unit tests and complex logic |
| Data Factory | Business process and events | Bulk data movement on a schedule |
| Power Automate | Pro-developer governance, CI/CD, VNet and Azure-native identity | Citizen automation inside Microsoft 365 |

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Plan | Consumption for prototypes | **Standard** on a Workflow Standard plan for anything that touches private data or needs predictable latency; **ASEv3** only where full isolation is mandated |
| Networking | Public | **VNet integration** for outbound calls to Private Endpoints (Service Bus, SQL, Key Vault); **Private Endpoint** for inbound HTTP triggers, or expose them only through APIM; storage account for the runtime on Private Endpoints |
| Identity | Connection keys | **Managed identity** on the Logic App; built-in connectors authenticate with it; managed connections use managed identity where the connector supports it; no secrets in workflow definitions; app settings reference **Key Vault** |
| HTTP triggers | SAS URL | Require Entra ID (OAuth) on request triggers or front them with APIM; rotate SAS if you must keep it |
| Secure data | Visible run history | Mark sensitive inputs and outputs as **secure** so they are hidden from run history |
| Reliability | Defaults | Retry policies per action set deliberately; scopes with run-after for try/catch; a Service Bus queue in front of the workflow when the trigger source cannot retry |
| Agent workflows | Any model, all tools | Smallest tool set, approval before write tools, prompt instructions in source control, model deployment behind APIM for token limits |
| HA | Single region | Zone redundancy for Standard where supported (check the current docs); a passive copy in a second region deployed from the same pipeline |
| DevOps | Portal edits | Standard projects in Git, deployed by pipeline; parameters per environment; connections created by IaC |
| Monitoring | Run history | Diagnostics to Log Analytics; alerts on **failed runs** and **run latency**; Application Insights integration for Standard |
| Cost traps | n/a | Consumption **polling triggers** bill each check even when nothing is found, so a 30-second poll on a quiet mailbox costs money all day; loops with many actions per item; Standard plans left running in dev; managed connector calls on Standard are billed on top of the plan |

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

The sign-up request lands in a Service Bus queue first, so a slow CRM or a paused workflow never loses a partner's application. The workflow's model calls go through the APIM AI gateway, so they count against the integration team's token budget.

#### Configure it

Create a Standard Logic App on a Workflow Standard plan (flag names are shape only; confirm with `--help`):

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

The same in Bicep (shape only — check the current API version and app settings for identity-based storage):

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

A fragment of the workflow definition: a built-in Service Bus trigger using the managed identity (shape only; the designer generates the exact JSON):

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

> **War story:** Before the standard, Mangesh had built a Consumption Logic App that polled a shared mailbox every 15 seconds for supplier price files. It worked well. Six months later Jeevan found it was one of the larger line items in the integration subscription: tens of thousands of trigger checks a week, almost all of them finding nothing. The fix was to move suppliers to an upload endpoint that wrote to Blob Storage and to trigger on the blob-created event instead. Polling had been the only option the template offered when it was built.

Another frequent failure: a Consumption workflow that calls a backend on a Private Endpoint and fails with a timeout, because multitenant Consumption cannot reach into your VNet. If the target is private, the workflow belongs on Standard with VNet integration.

**Interview check:** *"When would you choose Logic Apps Standard over Consumption?"* One-line answer: when the workflow must reach private endpoints, needs predictable latency, holds many related workflows that ship together through CI/CD, or uses built-in connectors for throughput; Consumption is for low-volume public SaaS glue.

### Azure Data Factory

#### What it is and the problem it solves

Azure Data Factory (ADF) is a managed **data integration and orchestration** service. You define **linked services** (connections), **datasets** (shapes of data), **activities** (copy, data flow, stored procedure, notebook, web call) and **pipelines** (sequences of activities with dependencies). **Triggers** start pipelines on a schedule, in tumbling windows or when a file lands. **Integration runtimes (IRs)** are the compute that does the work: the Azure IR in Microsoft's cloud, a **self-hosted IR** on a machine inside your network, a **Managed VNet IR** that reaches private endpoints, and the **Azure-SSIS IR** for lifted SSIS packages.

The removal van is the right picture. ADF does not live in your house or own your furniture. It turns up on schedule, loads from one address, maybe repacks on the way, unloads at another, and leaves a delivery note. The self-hosted IR is the van parked inside your gated estate because the gate will not open for outside vans.

##### Status in late 2026: supported, but not where new work starts

- **ADF is still supported.** No retirement date has been announced for ADF itself.
- **Microsoft recommends Fabric Data Factory for new work.** The ADF introduction page now calls Fabric Data Factory "the next generation of Azure Data Factory". New users should start in Fabric; existing workloads can upgrade.
- **Upgrade paths exist:** you can **mount an existing ADF in Fabric**, run an **assessment tool (preview)**, and use a **PowerShell migration module**. **Global parameters become variable libraries** in Fabric. Eligible Mapping Data Flows upgrade to **MDF transforms** in Dataflow Gen2, which run on Spark and are GA.
- **Pieces of ADF are retiring:**
  - **Workflow Orchestration Manager** (Managed Airflow in ADF) accepts no new instances since 2026-01-01; its successor is the **Apache Airflow job** in Fabric.
  - **Memory Optimized data flows retire on 2027-04-01**; use General Purpose. Compute Optimized data flows retired in 2024.
- **Fabric is not a perfect superset yet.** About **90% of ADF activities** are available in Fabric. **SSIS has no Fabric equivalent** yet ("to be determined"). The **self-hosted IR** is replaced by the **on-premises data gateway** (Windows only, no container support, up to 10 nodes). The **Managed VNet IR's** closest match is the **VNet data gateway**, which you deploy in your own VNet, and **managed VNets and private endpoints in Fabric Data Factory** are listed as "to be determined".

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

> 🔗 **Deep dive:** How ADF works inside, the metadata-driven framework, triggers and backfill storms are in [Azure Data Factory and choosing an orchestrator](#de-adf-orchestration), especially [ADF's status in 2026, and the Fabric path](#de-adf-orchestration/h-adf-s-status-in-2026-and-the-fabric-path) and [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet). Fabric itself is covered in [Chapter 8](#azs-ai-data).

#### When to use it and when not

**Use ADF when:**

- You already run ADF pipelines that work, and nothing forces a move. Keep them healthy and off retiring features.
- You need **SSIS lift-and-shift** through the Azure-SSIS IR.
- Your security model **requires managed private endpoints** from a Microsoft-managed integration runtime, and Fabric's equivalent is not yet available for your case.
- Your organisation has **no Fabric capacity** and no plan to buy it, and the work is classic scheduled copy and orchestration across Azure data services.

**Use Fabric Data Factory instead when:**

- The work is **new**, especially if the data lands in OneLake, a Lakehouse or a Fabric Warehouse.
- You want **Copy job** for incremental or CDC copies without building a pipeline, **mirroring** for zero-ETL replication, **dbt jobs** or **Apache Airflow jobs** in the same platform.

**Use neither when:**

- The work is **business process integration** with approvals and SaaS events. That is Logic Apps.
- The work is **event-by-event processing** with millisecond latency. That is Functions or a streaming engine.
- The data already lives in Databricks and your orchestration is Databricks-native. **Lakeflow Jobs** may be the simpler orchestrator.

| Compared with | Choose ADF if | Choose the other if |
|---|---|---|
| Fabric Data Factory | Existing estate, SSIS, or a hard private-networking requirement | New work, OneLake destinations, Copy job, mirroring |
| Logic Apps | Bulk data movement on a schedule | Business events, approvals, SaaS glue |
| Databricks Lakeflow Jobs | Many heterogeneous sources and sinks across Azure | The pipeline is mostly notebooks and tables inside Databricks |
| Apache Airflow | Low-code, Azure-native orchestration | Code-first DAGs and portability across clouds |

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Factories | One shared factory | **One factory per environment**; Git integration on the **dev factory only**; test and prod deployed by pipeline from the published ARM templates or Bicep |
| Networking | Azure IR, public endpoints | **Managed VNet IR** with **managed private endpoints** to SQL, storage and Key Vault; **public network access disabled** on the factory with a Private Endpoint for authoring (check the current docs for the factory's private link options); **self-hosted IR** on at least two nodes for on-premises sources |
| Identity | Keys in linked services | **System-assigned managed identity** for every Azure linked service; secrets for third-party sources in **Key Vault** through a Key Vault linked service; data-plane roles on the target (for example **Storage Blob Data Contributor** on one container) |
| Encryption | Default | Customer-managed key only where required |
| Data flows | Any compute | **General Purpose** compute; no Memory Optimized (retires 2027-04-01); set a **time-to-live** on the data flow IR so back-to-back runs reuse a warm cluster |
| Triggers | Manual | Schedule or tumbling-window triggers with **max concurrency** set, so a backfill does not launch hundreds of runs at once |
| Monitoring | Monitor tab | Diagnostics to Log Analytics (resource-specific tables); alerts on **failed pipeline runs** and **long-running activities**; a run log table you control |
| HA and DR | n/a | Factory definitions in Git are your DR; redeploy to the paired region. Self-hosted IR with multiple nodes. Pipelines must be **idempotent** so a rerun is safe |
| Cost traps | n/a | Copy **DIUs** left on Auto for tiny tables; **data flow clusters** spun up per run without a TTL; Managed VNet IR adds start-up time and cost per activity; per-activity charges on chatty orchestration (thousands of tiny Lookup and Set Variable runs); pipelines that poll with Until loops |

#### Reference architecture

HorizonCloud's existing factory runs the supplier price feeds Mangesh built in month 3, and the platform team keeps them healthy while new work goes to Fabric:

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

Friday's nightly ERP extract, by contrast, is new work. Following Microsoft's recommendation and Rasika's new standard, it is built as a Fabric **Copy job** in incremental mode, running through an **on-premises data gateway** next to the ERP. That design is described in [Chapter 8](#azs-ai-data).

#### Configure it

Create a factory with a managed identity and a Managed VNet IR (the `datafactory` CLI extension is required; flag names are shape only):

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

Managed private endpoints must be **approved** on the target resource (the storage account owner sees a pending connection). Build that approval into the pipeline that deploys the factory, or the first run fails with a connection error.

A linked service that uses the factory's managed identity instead of a key (shape only):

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

With no credential in `typeProperties`, ADF uses its system-assigned managed identity. Grant that identity **Storage Blob Data Contributor** on the target container.

#### Field notes

> **War story:** In month 7 the supplier feeds failed every night for a week with a generic connection error. The factory had been moved to a Managed VNet IR as part of Sanika's private-by-default work, and the managed private endpoint to the SQL pricing database was still waiting for approval. The pipeline deployment had created the endpoint, but nobody owned the approval step on the database side. Now the deployment pipeline approves the connection with the CLI and fails loudly if the approval does not happen.

A second common failure is a backfill storm: someone sets a tumbling-window trigger's start date a year back with no concurrency limit, and ADF launches hundreds of runs at once against the source database. Always set max concurrency on tumbling windows.

> 🔗 **Deep dive:** The backfill storm in numbers, and the fix, are in [The backfill storm, in numbers](#de-adf-orchestration/h-the-backfill-storm-in-numbers). The same framework rebuilt on Fabric is in [The same framework on Fabric Data Factory](#de-adf-orchestration/h-11-the-same-framework-on-fabric-data-factory).

**Interview check:** *"Is ADF being retired?"* One-line answer: no; ADF is supported with no retirement date, but Microsoft recommends Fabric Data Factory for new work, Managed Airflow in ADF takes no new instances, and Memory Optimized data flows retire on 2027-04-01.

## Decision matrix for this chapter

Two matrices close the chapter. Paste them into an architecture review, and make every team name its choice and its reason.

### Messaging: Service Bus vs Event Grid vs Event Hubs vs Queue Storage

Start with one question: **what is the message?**

- A **command** or business transaction ("do this, exactly once in effect") points to **Service Bus**.
- A **notification** ("this happened, react if you care") points to **Event Grid**.
- A **data point in a stream** ("here is another fact, keep it for replay") points to **Event Hubs**.
- A **simple background job** where cost and scale matter more than broker features points to **Queue Storage**.

| Question | Service Bus | Event Grid | Event Hubs | Queue Storage |
|---|---|---|---|---|
| Message is a | Command or transaction | Notification of a change | Fact in a stream | Simple job |
| Delivery model | Pull with PeekLock and settlement | Push to handlers (Basic); pull or push from namespace topics (Standard) | Pull by consumer groups with checkpoints | Pull with visibility timeout |
| Ordering | Per session (FIFO per key) | Not guaranteed | Per partition | Not guaranteed |
| Replay | No; settled messages are gone | No | **Yes**, within retention, and for ever with Capture | No |
| Dead-lettering | **Built-in DLQ** per entity | Dead-letter to a Blob container, if you configure it | None; you build park-and-skip | None built in; use the dequeue count and a poison queue you code |
| Duplicate detection | **Yes**, by `MessageId` in a window | No | No; idempotent producers on the Kafka endpoint | No |
| Max message size | 256 KB Standard; up to 100 MB Premium over AMQP | Small events (check the current docs) | Check the current quotas page | Small; check the current docs |
| Protocols | AMQP 1.0, HTTPS, JMS on Premium (check the current docs) | HTTPS; **MQTT v3.1.1 and v5.0** on Standard | AMQP, HTTPS, **Kafka** (Standard and above) | HTTPS |
| Throughput sweet spot | Thousands of messages per second per namespace, depending on units | Event-driven reactions | Millions of events per second, depending on units | Very large backlogs, modest rate per queue |
| Network isolation | Premium (Private Endpoint) | Private Endpoint for custom topics and namespaces | Private Endpoint | Storage account Private Endpoint |
| Typical HorizonCloud use | Orders, payments, partner onboarding | Blob-created, resource events, device status over MQTT | Clickstream, CDC, logs | Thumbnail generation for Horizon Learn videos |
| Classic misuse | Using it for telemetry firehoses | Using it for commands without a dead-letter | Using it as a job queue | Using it where ordering or DLQ matters |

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

> **Aha!** Real systems use two or three of these together, on purpose. The most common healthy combination is **Event Grid triggers, Service Bus holds, Event Hubs records**: Event Grid notices a change, Service Bus carries the work that must happen because of it, and Event Hubs keeps the stream for analytics and replay. What you want to avoid is the hybrid nobody designed, where each team picked whatever was in the portal.

> 🔗 **Deep dive:** The full broker comparison, including Kafka and RabbitMQ, is in [Choosing a broker](#messaging-choosing), with the side-by-side table in [The side-by-side table](#messaging-choosing/h-the-side-by-side-table) and the decision tree in [The decision tree](#messaging-choosing/h-the-decision-tree). The plain-English decision tree is in [How to choose: the decision tree](#services-messaging/h-how-to-choose-the-decision-tree), and Queue Storage gets its own section in [Storage Queues: the in-tray](#services-messaging/h-storage-queues-the-in-tray).

### Workflows: Logic Apps vs Functions vs Data Factory vs Fabric Data Factory

Start with a different question: **what kind of work is being orchestrated?**

- **Business processes** across SaaS and Azure services, with approvals and waits, point to **Logic Apps**.
- **Code**: event handlers, computation, and code-first orchestration with **Durable Functions**, point to **Azure Functions**.
- **Bulk data movement** on schedules, in an existing Azure estate, points to **Azure Data Factory**.
- **New data integration** that lands in OneLake, or uses Copy job, mirroring, dbt jobs or Airflow jobs, points to **Fabric Data Factory**.

| Question | Logic Apps | Azure Functions | Azure Data Factory | Fabric Data Factory |
|---|---|---|---|---|
| Unit of work | A business process with steps | A function invocation; Durable Functions for orchestrations | A pipeline of data activities | A pipeline, Copy job, Dataflow Gen2, Airflow job or dbt job |
| Authoring | Designer first; VS Code for Standard | Code first (C#, Python, JavaScript, Java and more) | Low-code designer, JSON | Low-code designer in the Fabric workspace, Git-integrated |
| Strength | Connectors, approvals, long waits, run history, agent workflows | Flexibility, computation, unit tests, event triggers | Copy at scale, integration runtimes, SSIS, managed private endpoints | OneLake-native, Copy job with CDC and SCD Type 2, mirroring, one capacity bill |
| Weakness | Per-action cost and latency at high volume; heavy logic is awkward | You write and maintain the connectors and retries | Not where Microsoft invests new features; retiring pieces | About 90% of ADF activities; no SSIS yet; managed private endpoints "to be determined" |
| Hosting choices | Consumption (multitenant) or Standard (single-tenant, ASEv3, hybrid) | **Flex Consumption** (GA, Linux-only), Premium, Dedicated, Container Apps. Linux Consumption gets no new features and retires after 2028-09-30 | Azure IR, self-hosted IR, Managed VNet IR, Azure-SSIS IR | Fabric capacity (F SKUs); on-premises and VNet data gateways |
| Private networking | Standard with VNet integration and Private Endpoints | Flex Consumption and Premium with VNet integration | Managed VNet IR and managed private endpoints | VNet data gateway; check current docs for private endpoint support |
| Typical HorizonCloud use | Partner onboarding with an agent and approval | Payment worker, image resizing, the checkout saga | Supplier price feeds (existing) | Nightly ERP extract (new) |
| Classic misuse | Parsing large files inside actions | Hand-rolled connectors to ten SaaS systems | Business approval flows | Event-by-event, low-latency processing |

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

> **Interview tip:** When an interviewer asks "Logic Apps or Durable Functions?", answer with the **maintainer** and the **work**, not the feature list. "If integration specialists maintain a connector-heavy flow with approvals, Logic Apps. If developers maintain a code-heavy orchestration that needs unit tests, Durable Functions." Then mention that both can share a Service Bus queue as the front door, so the choice is reversible per process.

> 🔗 **Deep dive:** Choosing between ADF, Fabric Data Factory, Lakeflow Jobs, Airflow and Dagster is in [Choosing an orchestrator](#de-adf-orchestration/h-choosing-an-orchestrator). Functions hosting plans are in [Chapter 1](#azs-compute). The checkout saga with Durable Functions is in [The checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions).

### Production checklist

The one-page summary Rasika added to HorizonCloud's integration standard:

| # | Rule | Applies to |
|---|---|---|
| 1 | Commands go to Service Bus; notifications go to Event Grid; streams go to Event Hubs. Write the choice in the design doc | All messaging |
| 2 | No SAS keys or access keys: `disableLocalAuth` on, managed identity per app, data-plane roles scoped to one entity | Service Bus, Event Hubs, Event Grid |
| 3 | Public network access off and Private Endpoints in the spoke, with private DNS zones linked from the hub | All six services, using the tier that supports it |
| 4 | TLS 1.2 minimum everywhere | All six services |
| 5 | Every Service Bus entity has a deliberate `maxDeliveryCount`, dead-lettering on expiry, and a DLQ alert; every Event Grid subscription has a dead-letter destination (enforced by Azure Policy) | Service Bus, Event Grid |
| 6 | `MessageId` comes from the business key so duplicate detection works; consumers are idempotent anyway | Service Bus |
| 7 | Nothing still uses SBMP or the old `WindowsAzure.ServiceBus` library (SBMP retired 2026-09-30) | Service Bus clients |
| 8 | Partition counts are sized for peak consumer parallelism; one consumer group per application; park-and-skip for poison events; Capture on for lake-bound streams | Event Hubs |
| 9 | Auto-inflate maximums reviewed weekly against real peaks | Event Hubs |
| 10 | Partner and AI traffic only through APIM; backends accept traffic only from APIM | APIM |
| 11 | Tokens checked with `validate-azure-ad-token` or `validate-jwt`; rate limits and quotas per partner keyed on validated identity, never on a caller-set header | APIM |
| 12 | AI calls carry `llm-token-limit`, `llm-emit-token-metric`, `llm-content-safety` and a semantic cache with `vary-by`; backend pools with circuit breakers that honour `Retry-After` | APIM AI gateway |
| 13 | APIs, products and policies in Git and deployed by pipeline; no portal edits in production | APIM, Logic Apps, ADF |
| 14 | Workflows that touch private resources run on Logic Apps Standard with VNet integration; agent workflows get the smallest tool set and approval before writes | Logic Apps |
| 15 | New data integration starts in Fabric Data Factory; ADF only with a recorded reason and a review date | ADF and Fabric |
| 16 | No Memory Optimized data flows (retire 2027-04-01); no new Managed Airflow in ADF; tumbling windows have max concurrency | ADF |

## Key takeaways

- **Pick the shape before the SKU.** Commands, notifications, streams and simple jobs each have a natural home: Service Bus, Event Grid, Event Hubs and Queue Storage. Most integration failures are a message in the wrong home.
- **Service Bus:** Standard caps messages at 256 KB; Premium defaults to 1 MB and goes up to 100 MB per entity over AMQP only. SBMP retired on 2026-09-30. Sessions give per-key order, the DLQ needs an owner and an alert, and duplicate detection only works with deterministic `MessageId` values.
- **Event Grid:** the Basic tier pushes system and custom topic events to handlers; the Standard tier adds namespaces with an MQTT broker (v3.1.1 and v5.0) and pull delivery. Never deploy a push subscription without a dead-letter destination.
- **Event Hubs:** Basic, Standard (TUs, auto-inflate), Premium (PUs) and Dedicated (CUs). The Kafka endpoint is on Standard and above; Kafka Streams and transactions are preview on Premium and Dedicated. Capture is the cheapest path to the lake. There is no DLQ, so build park-and-skip.
- **API Management:** the v2 tiers are GA (Premium v2 since November 2025; Basic v2 and Standard v2 up to 10 units, Premium v2 up to 30). Use `validate-azure-ad-token` or `validate-jwt`, `rate-limit-by-key` and quotas keyed on validated identity, and the AI gateway policies for token limits, metrics, caching and content safety.
- **Logic Apps:** Consumption is multitenant with one workflow per resource; Standard is single-tenant with many workflows and private networking. Agent workflows are preview on Consumption and use Azure OpenAI or a Foundry project (preview) on Standard.
- **Data Factory:** supported, with no retirement date, but Microsoft recommends Fabric Data Factory for new work. Know the gaps (SSIS, managed private endpoints) and the retiring pieces (Managed Airflow, Memory Optimized data flows).
- **Security is the same story six times:** managed identity, no keys, Private Endpoints, TLS 1.2, and the smallest role at the smallest scope.

On the Monday of the next sale, Pushpa's question has an answer. The orders queue grew to 38,000 messages at peak and drained in eleven minutes. No order was lost and no customer was charged twice. The DLQ held nine messages, each with a reason, and all nine were replayed before lunch.

> 🔗 **Deep dive:** Identity, Key Vault and Private Endpoint patterns used throughout this chapter are in [Chapter 6](#azs-security). Monitoring these services is in [Chapter 7](#azs-observability-devops). For a scenario-by-scenario lookup across the whole track, use [Which Azure service should I pick?](#azs-chooser).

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
- API Management backends, load balancing and circuit breaker: https://learn.microsoft.com/azure/api-management/backends
- Logic Apps single-tenant vs multitenant: https://learn.microsoft.com/azure/logic-apps/single-tenant-overview-compare
- Logic Apps agent workflows: https://learn.microsoft.com/azure/logic-apps/agent-workflows-concepts
- Azure Data Factory introduction: https://learn.microsoft.com/azure/data-factory/introduction
- Fabric Data Factory upgrade paths: https://learn.microsoft.com/fabric/data-factory/upgrade-paths
- Compare Fabric Data Factory and Azure Data Factory: https://learn.microsoft.com/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory
- Fabric Copy job: https://learn.microsoft.com/fabric/data-factory/what-is-copy-job
- ADF Workflow Orchestration Manager (archived): https://learn.microsoft.com/previous-versions/azure/data-factory/concepts-workflow-orchestration-manager
- Azure Functions hosting options: https://learn.microsoft.com/azure/azure-functions/functions-scale
