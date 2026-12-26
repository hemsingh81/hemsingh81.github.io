---
title: Chapter 10 · Claim check, asynchronous request-reply and valet key
track: Design Patterns
date: 2026-12-02
summary: A 200 MB supplier catalogue breaks Service Bus, a 4-minute price list times out over HTTP, and every upload passes through the API servers. NexusCommerce learns claim check, asynchronous request-reply and valet key. It learns their limits and builds them on Azure with user delegation SAS, Event Grid, Service Bus, Durable Functions and Web PubSub.
---

At the theatre, you hand in a heavy winter coat and get a small paper ticket. You don't carry the coat to your seat, and nobody stands next to it for three hours. After this chapter, you can do the same with a file of 200 MB and a job of 4 minutes. You also know who may collect the coat, and when it's thrown away.

## Learning objectives

After reading this page, you'll be able to:

- Use a claim check to keep messages small
- Design a long-running request that replies later
- Give a client short, limited access to storage with a valet key
- Plan who owns a stored file and when it is deleted
- Check uploaded files before you trust them

## In short

Do not put big things or slow things inside messages or HTTP requests. This chapter has three patterns for that.

- **Claim check:** put the big payload (the data being sent) in Blob Storage. Send only a small ticket that points to it.
- **Asynchronous request-reply:** accept a slow job, give back a status address, and answer later.
- **Valet key:** give a client a small key to Storage that expires soon. The data never passes through your servers.

All three have one idea. Keep the fast paths small. Move heavy and slow work to services built for it.

> **Related tracks:** [Azure Services Field Guide: Ch 3 · Storage accounts and managed disks](#azs-storage); [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration).

## Words you need

| Word | Simple meaning |
|---|---|
| Payload | The actual data being sent, such as a file |
| Blob Storage | The Azure service that stores files |
| Broker | A service that passes messages between programs, such as Service Bus |
| TTL (time to live) | How long a message is kept before it expires |
| Dead-letter queue | A side queue for messages that could not be processed |
| Orphan | A stored file that no message points to |
| Lifecycle rule | A Storage rule that moves or deletes files by itself |
| Polling | The client asks again and again, "is it ready?" |
| Callback / webhook | The server calls the client when the job is done |
| Idempotency key | An ID sent with a request, so a repeat does not create a second job |
| SAS (shared access signature) | A signed web address that gives limited access to Storage |
| Managed identity | An Azure login for a service, with no password to store |
| CORS | A browser rule about which websites may call a server |

## The architectural crisis

The catalogue import has worked for two years. Then somebody sends a much bigger file. Follow it from door to door. At each one, somebody has to hold all of it at once.

### Year 3, supplier onboarding week

Divya has a big goal for this quarter: add **120 new suppliers**, including several national distributors. Every supplier starts the same way. They upload their full catalogue as a CSV file. It has SKUs (product codes), pack sizes, list prices, volume tiers (lower prices for bigger orders), barcodes and image links.

Rahul and Rohan built the catalogue import in year 2. It worked well for two years:

1. The supplier portal sends the CSV to `POST /suppliers/{id}/catalogue` on the **Catalogue API**. This API runs on Azure Container Apps. It also serves catalogue search for buyers.
2. The API reads the whole file into memory. It puts the file in a JSON envelope (a wrapper). The file is base64 encoded (written as text), so it gets about a third bigger. The API sends it as **one Service Bus message** to the `catalogue-imports` queue. The namespace is Premium, chosen in year 2 for private networking. The team had turned on large message support on that queue after a 1.4 MB catalogue once failed.
3. A worker (a background program) reads the message and upserts the rows (updates them, or inserts new ones).

Geeta's paint catalogue is 900 lines and 140 KB. It has never caused a problem.

"So, 120 more like Geeta?" Rohan asks.

"No," Divya says. "Bigger. That's the whole idea."

### Tuesday, 08:30: the 200 MB catalogue

**08:30.** A national tools distributor uploads its catalogue: **1.1 million rows, 200 MB**.

**08:31.** The upload is accepted. Kestrel (the .NET web server) has a default limit of about 30 MB for a request body, so it would have refused this file. But last quarter Rohan had raised the limit to 512 MB "temporarily", for a 40 MB file.

**08:33.** The API holds the upload in memory. Then it makes a base64 copy, and then the JSON envelope. Short-term memory use goes over **900 MB**.

The pod (one running copy of the app) has a limit of 1 GiB, and is killed. The supplier's browser tries the upload again twice. Two more pods die.

Buyers who are searching the catalogue on those pods see `502` errors.

**08:47.** As a temporary fix, Kiran raises the pod memory to 4 GiB. This time the API survives the upload. But now the send fails:

```text
Azure.Messaging.ServiceBus.ServiceBusException: The received message (size 279,620,412 bytes)
exceeds the limit allowed by the entity. (MessageSizeExceeded)
```

The envelope is about 267 MB. Even Premium's limit for large messages is far below that. (Check the current limits per tier: Standard allows far less than Premium.)

**09:15.** Rahul suggests splitting the file into 90 MB chunks (pieces). The pieces would go as a session (a group of messages kept in order). The other side would join them again.

"Then we would be building a file transfer system on top of a message broker," says Vikram, the CTO. "The broker is like a post office. It is for letters. We do not post the whole warehouse."

### 11:00: the 4-minute price list

**11:00.** Mary's procurement (buying) team needs their price list for the quarterly contract: **180,000 SKUs**. The pricing engine from [Chapter 1](#dp-layered-hexagonal-clean) prices each one, using Mary's contract tiers and current promotions. TaxCalc adds the tax lines.

The endpoint `GET /buyers/{id}/price-list.xlsx` builds the spreadsheet **synchronously** (the caller waits until it is finished). It takes about **4 minutes**.

**11:01.** Azure Front Door stops waiting and returns `504`. Its origin response timeout is how long it waits for the server. The team had left it at the default, 60 seconds (check the current default).

The Catalogue API does not notice. It keeps building a spreadsheet that nobody will receive. This is the **zombie work** (work for a caller who has gone) from [Chapter 9](#dp-resilience).

**11:04.** Mary's analyst clicks "Download" three more times. Now the system is building four copies of the same price list at once. The Catalogue API's CPU is at 95%.

**11:20.** Mary emails Divya: "We need the price list by Friday to plan our shelf layout again. The download keeps failing."

### 14:00: the bandwidth bill

Seema, the CFO (finance head), has a different question. All these go **through the API pods**: every catalogue upload, every batch of product images, and every price-list download. The data comes in from the internet, passes through TLS decryption and the app's memory, and goes out again to Storage or to the buyer.

The Catalogue API now runs 14 replicas (copies). Most of them only move data. They do not run business logic.

"Are we paying for servers just to use them as a very expensive network cable?" Seema asks. Nobody disagrees.

```mermaid
timeline
    title Year 3, supplier onboarding week, Tuesday
    08.30 : A tools distributor uploads a 200 MB catalogue
    08.33 : API pods run out of memory and buyers see 502s
    08.47 : Memory raised and Service Bus rejects the message as too large
    09.15 : Chunking the file over sessions is proposed and rejected
    11.00 : Mary's 4-minute price list starts
    11.01 : Front Door times out but the server keeps working
    11.04 : Repeated clicks run four identical price lists at once
    14.00 : Seema asks why compute is moving bytes
```

Here is the design that failed. Every heavy thing had to pass through the smallest parts of the system:

```mermaid
flowchart LR
    SUP["Supplier portal"] -->|"200 MB CSV upload"| API["Catalogue API<br/>Container Apps"]
    API -->|"267 MB message"| SB["Service Bus<br/>catalogue-imports"]
    SB --> WRK["Import worker"]
    WRK --> SQL["Azure SQL Database"]
    BUY["Mary's analyst"] -->|"wait 4 minutes"| FD["Azure Front Door<br/>60 s origin timeout"]
    FD --> API
    API -->|"price list bytes out"| FD
    API -.->|"memory, CPU and bandwidth"| BILL["14 replicas<br/>moving bytes"]
```

### Three questions on the whiteboard

Vikram wrote three questions, one for each failure:

| Question | Pattern |
|---|---|
| How do we move a 200 MB payload through a broker made for small messages? | **Claim Check** |
| How do we answer a request that takes 4 minutes, when every layer gives up after 60 seconds? | **Asynchronous Request-Reply** |
| How do we keep the data off our servers without giving away access to the whole storage account? | **Valet Key** |

"So the file gets smaller?" Seema asks.

"No," Vikram says. "It gets its own door."

> **Boundary check:** none of these patterns makes the work smaller. They move the data and the waiting to services designed for them. That only helps if you also manage what happens there: how long things live, who can access them, and cleanup.

## Pattern: Claim Check

You store the large data in storage and send only a reference in the message. The receiver uses the reference to fetch the data.

### The core mechanics

**In plain English:** do not send the big thing through the message channel. Store it in a place made for big things. Then send a small message. The message says where the thing is and how to check it is the right one. The receiver uses the message to get the payload itself.

**The everyday analogy:** a courier brings a sofa that is too big for your door. They do not try to force it. They leave a **collection card**: "Your parcel is at the depot, reference 4471. Bring photo ID."

- The card is the message.
- The depot is Blob Storage.
- "Bring photo ID" is the important part. The card does not contain the key to the depot. You prove who you are when you collect.

Gregor Hohpe and Bobby Woolf named it in the book *Enterprise Integration Patterns*. On Azure, Blob Storage holds the payload and Service Bus carries the ticket.

**The algorithm (the steps), in simple words:**

1. **Store** the payload in Blob Storage. The system chooses a name that is unique and never changes, such as `incoming/catalogues/{supplierId}/{uploadId}.csv`.
2. **Record** what you need to check it later. That is the size and the blob's **version ID** or ETag (a version stamp). If you want, add a SHA-256 hash (a fingerprint of the content).
3. **Send a small ticket.** It has: the blob's container and name (never a key), the version, size, content type and schema version. It also has a correlation ID (to trace the job) and a "claimable until" time.
4. The consumer (receiver) **checks the reference** before using it: the right storage account, the right container, and the right folder path for this supplier.
5. The consumer **gets the file with its own identity**. This is a managed identity with read access to that container. It reads exactly the announced version.
6. The consumer **streams** the payload (reads it piece by piece) and processes it. It settles the message (marks it as done) only after the work succeeds.
7. The consumer **marks** the payload with a blob index tag (a label on the file), such as `import-status=imported`.
8. **Lifecycle rules** delete or archive payloads by tag and age. They keep a payload longer than the message could ever live.

```mermaid
sequenceDiagram
    participant P as Producer
    participant BS as Blob Storage
    participant SB as Service Bus
    participant C as Consumer
    P->>BS: Write payload, immutable name
    BS-->>P: Version ID and ETag
    P->>SB: Ticket with container, name, version, size, schema
    SB->>C: Deliver ticket, a few hundred bytes
    C->>C: Validate the reference against the allowed prefix
    C->>BS: Read that exact version with the consumer's own identity
    BS-->>C: Stream the payload
    C->>C: Process in batches, checkpoint progress
    C->>BS: Tag the blob as imported
    C->>SB: Complete the ticket
```

> 🔗 **Deep dive:** The basic claim check on Service Bus, with a sender example, is already explained. See [Messaging · Ch 4 · Azure Service Bus — Big messages: the claim-check pattern](#messaging-service-bus/h-big-messages-the-claim-check-pattern) and [9. Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check). This chapter covers what that page does not. That is how long the payload lives, keeping the blob and the message consistent, and the security of the reference.

#### Three ways to decide when to use the claim check

| Variant | How it works | When it fits |
|---|---|---|
| **Always** | Every message of this type carries a reference | Catalogue imports: any file may be large |
| **Conditional** | Put the payload inside the message if it is under a limit (say 64 KB). Otherwise use a claim check. | Mixed sizes, where most messages are small and speed matters |
| **Library-provided** | A messaging library stores and gets payloads for you, without extra code | Many message types. First check the library's support and licence terms. |

NexusCommerce chose **always** for catalogues. With a conditional design, every consumer needs two code paths and two sets of tests. For example, a change of three prices comes inside the message, and the 200 MB file comes as a ticket. The saving is small, because the receiver usually needs the file anyway.

#### The payload has a lifecycle of its own

When the payload is no longer inside the message, it needs its own owner, lifetime and cleanup. The broker used to handle all three, through TTL and settlement. Now nobody does, unless you design it:

```mermaid
stateDiagram-v2
    state "Uploaded, no ticket yet" as Uploaded
    state "Announced, ticket on the queue" as Announced
    state "Claimed, being processed" as Claimed
    state "Imported" as Imported
    state "Rejected" as Rejected
    state "Orphaned, no ticket ever sent" as Orphaned
    state "Dead-lettered ticket" as DeadLettered
    state "Deleted or archived" as Gone
    [*] --> Uploaded
    Uploaded --> Announced: ticket sent
    Uploaded --> Orphaned: ticket send failed
    Announced --> Claimed: consumer receives
    Claimed --> Imported: rows merged, tag set
    Claimed --> Rejected: bad format, tag set
    Claimed --> DeadLettered: retries exhausted
    DeadLettered --> Claimed: replay after a fix
    Imported --> Gone: lifecycle rule, archive then delete
    Rejected --> Gone: lifecycle rule, 7 days
    Orphaned --> Gone: reconciliation sweep
```

**The most important retention (keep-time) rule:** an unprocessed payload must live longer than every copy of its ticket. That includes:

- the message's time to live;
- the time it may sit in the dead-letter queue before someone looks at it;
- the time when you may replay (resend) it after a fix.

```text
Ticket TTL on the queue              7 days
Dead-letter triage target           14 days
Replay window after a fix            7 days
Minimum retention for unprocessed   28 days  -> NexusCommerce uses 30
```

"When the worker is done or gives up, I delete the file," Rohan says. "Then it's tidy."

"And next Tuesday I repair the bug and send the old ticket again," Rahul says. "What does it open?"

Nothing. If the payload is deleted first, a replayed ticket points to nothing. A correct fix then fails with a `404`.

#### Consistency between the blob and the message

Two systems are involved, so there are two writes. Either one can fail. The order of the writes decides which problem you get:

```mermaid
flowchart TB
    S["Producer has a payload"] --> W1["Write the blob first"]
    W1 --> OK1{"Blob write succeeded?"}
    OK1 -->|"no"| R1["Nothing happened<br/>retry or report"]
    OK1 -->|"yes"| W2["Send the ticket"]
    W2 --> OK2{"Send succeeded?"}
    OK2 -->|"yes"| DONE["Consistent"]
    OK2 -->|"no"| ORPH["Orphan blob<br/>harmless, swept later"]
    BAD["Ticket first, then blob"] -.->|"never do this"| DANG["Dangling ticket<br/>consumer fails with 404"]
```

- **Blob first, ticket second.** The worst case is an **orphan**: a stored payload that nobody was told about. It does no harm, and a cleanup job removes it.
- **Ticket first** gives you a **dangling reference** (a pointer to nothing). The consumer fails because the payload does not exist yet, or never will. Never do this.
- Sometimes the ticket must be sent **atomically with a database change** (both happen or neither). An example is "upload accepted" in the supplier record. Then use the transactional outbox. Write the blob, then save the record and the outbox row together.
- Even better, **let the finished blob be the event.** When the supplier finishes the upload, Storage raises `BlobCreated` through Event Grid. The sender never writes to two places. The design below does exactly this.

> 🔗 **Deep dive:** Two writes cannot be made atomic, and the outbox fixes this. To learn why and how, see [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write).

#### The reference is an instruction: secure it

A claim-check ticket tells a trusted service, which has strong access rights, "go and read this". Treat it like any other instruction from a source you do not fully trust:

1. **No secrets in tickets.** For internal consumers, never put a SAS token in the message. A ticket can stay in a dead-letter queue for weeks. It can be copied into tools and support tickets. Anyone with peek rights (permission to look at messages) can read it. The consumer reads with its **own** managed identity.
2. **Check the reference.** The import worker can read every supplier's uploads. A faulty or fake ticket could point to another supplier's file. The worker would then be a **confused deputy**: a trusted component tricked into acting for someone who has no right. So the worker checks that the blob is in the expected account, container and `catalogues/{supplierId}/` path. It also checks that the supplier in the path matches the supplier in the ticket and in the upload record.
3. **Fix the content in place.** Read the **version** that the ticket announced (with blob versioning on), not whatever has that name now. If someone overwrites the blob before processing, you still import what was announced.
4. **Keep sensitive data out of the broker.** This is an extra benefit. Price lists and catalogues stay in Storage, with their own access rules, retention and encryption. They are not copied into message bodies, dead-letter queues and logs.
5. **For external consumers**, create a valet key that only allows reading and expires soon. Create it at the moment you deliver. Do not store one in a message.

> **Watch out!** "We will just put the SAS URL in the message, it is simpler" is the most common claim-check shortcut. The SAS then lives as long as the message, the dead-letter queue and every log that saved it. If a consumer can have a managed identity, give it one.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Payloads bigger than the broker allows. Payloads much bigger than normal messages (they slow down sends, locks and dead-lettering). Fan-out (one message to many subscribers) where only some need the payload. Payloads that need different access rules or retention from the message. Messages that pass through systems that log or inspect them. |
| **When NOT to use it** | Small payloads: under tens of kilobytes, just send them. A few megabytes now and then, with one consumer: Service Bus Premium's large-message support is simpler (check the current limits). Data already in a system of record (the main database): send the **ID** and let the consumer ask for it. That is event notification, not a claim check. Paths where speed is critical and one more call to storage matters. |
| **Hard boundaries** | Orphaned payloads. Retention times that do not match, so replays break. Every consumer now depends on Storage, so it needs the resilience pipeline (retries, timeouts) from [Chapter 9](#dp-resilience). Cleanup with many subscribers: no single consumer knows when "everyone" has finished. |

**Over-engineering traps (building more than you need):**

- **Using a claim check for everything**, including 2 KB events, "to be consistent". You double the moving parts and get nothing.
- **Deleting the blob in the consumer** as soon as it is processed. With a topic and three subscriptions, the first subscriber deletes the payload that the other two still need. Let lifecycle rules delete by tag and age.
- **Building your own splitting and joining** on the broker. That is a file transfer system, and Storage already is one.

**Trade-offs and costs:**

- One extra network trip, and two services to monitor instead of one.
- Costs for storage operations and space. Lifecycle rules and cheaper tiers keep them small.
- Two kinds of "missing": a missing message (orphan) and a missing payload (dangling). You must detect both.

> **Boundary check:** a claim check moves the payload, not the responsibility. The blob needs an owner, a lifetime and access rules, just as the message did.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **The "message"** | A method call or a job in memory, such as an item in a `Channel` | A Service Bus message |
| **The "payload"** | A `Stream` or a temporary file path | A blob reference |
| **Size limit** | Memory and disk | The broker's message limit |
| **Cleanup** | Delete the temporary file in a `finally` block | Lifecycle rules by tag and age, plus a cleanup job |
| **What breaks when you add servers** | A temporary file on one machine's disk cannot be seen by the others | Nothing: every copy reads the same storage |

```mermaid
flowchart LR
    subgraph MONO["Monolith"]
        U1["Upload handler"] --> F1["Temp file on local disk"]
        F1 --> J1["Background job<br/>same machine only"]
    end
    subgraph DIST["Distributed"]
        U2["Upload"] --> B2["Blob Storage"]
        B2 --> T2["Ticket on Service Bus"]
        T2 --> J2["Any worker replica"]
        J2 -.->|"reads by reference"| B2
    end
```

The year-1 monolith (one single application) did the left-hand version. It worked until a second replica appeared. Then an upload landed on one machine's disk, and the background job ran on the other machine. For example, Geeta's file lay on machine A, and machine B reported "file not found". A claim check is what that design becomes when there is more than one machine.

### Azure and C# implementation

**The plan, in simple words:**

1. The supplier uploads **directly** to an `incoming` container using a valet key (explained below). The data never touches the Catalogue API.
2. When the upload is committed (finished and saved), **Event Grid** raises `BlobCreated` for `incoming/catalogues/`. A filter allows only final commits.
3. An **Azure Function** (.NET 10 isolated worker) checks the event against the upload record and checks the size. It tags the blob `pending`. Then it sends a **claim-check ticket** to the `catalogue-imports` queue. The message ID is the upload ID, so **duplicate detection** removes repeated events.
4. An **import worker** on Container Apps receives the ticket and checks the reference. It streams the fixed version of the CSV. It inserts rows in large batches and saves a checkpoint (how far it got). Then it merges, tags the blob `imported`, and completes the message.
5. **Lifecycle rules** archive imported originals. They delete pending, rejected and orphaned files on a schedule. A nightly **reconciliation** job (a job that compares and fixes) catches anything the rules cannot see.

> **Why a Service Bus queue, and not only Event Grid?** Event Grid is right for the first step, because the news comes from Storage itself. But it pushes at its own speed and gives up after 24 hours at most. An import of 1.1 million rows needs a worker that takes the next ticket when it's free. Service Bus holds the ticket until then. **I'd change when** the reaction takes a second and a repeat does no harm. [Duel in detail](#why-events/h-event-grid-or-service-bus)

The ticket itself is only a few hundred bytes:

```csharp
// Contracts/CatalogueImportTicket.cs
public sealed record CatalogueImportTicket(
    Guid UploadId,
    Guid SupplierId,
    string Container,            // "incoming"
    string BlobName,             // "catalogues/{supplierId}/{uploadId}.csv"
    string VersionId,            // pins the exact content that was announced
    long SizeBytes,
    string ETag,
    string SchemaVersion,        // "catalogue-csv/v3"
    DateTimeOffset ClaimableUntil);
```

The Event Grid subscription sends only final commits under the catalogue path to the Function. Events that cannot be delivered are dead-lettered to a container, which the reconciliation job reads:

```bash
# Final commits under incoming/catalogues/ go to the Function; failed deliveries are kept, not lost.
az eventgrid system-topic event-subscription create \
  --name catalogue-blob-created \
  --resource-group rg-catalogue \
  --system-topic-name st-nexus-uploads-events \
  --endpoint-type azurefunction \
  --endpoint "$FUNCTION_APP_ID/functions/OnCatalogueBlobCreated" \
  --included-event-types Microsoft.Storage.BlobCreated \
  --subject-begins-with /blobServices/default/containers/incoming/blobs/catalogues/ \
  --advanced-filter data.api StringIn PutBlockList PutBlob \
  --deadletter-endpoint "$STORAGE_ACCOUNT_ID/blobServices/default/containers/eventgrid-deadletter"
```

> 🔗 **Deep dive:** For Event Grid as the service that announces new events, see [Services · Ch 6 · Messaging and events — Event Grid: the doorbell](#services-messaging/h-event-grid-the-doorbell). If you need no check in between, a lighter option is to send blob events straight to a queue. See [System Design · Ch 10 · Blobs, search and data pipelines — Routing blob events to a queue](#sd-data-pipelines/h-routing-blob-events-to-a-queue).

This Function turns a committed blob into a ticket:

```csharp
// Functions/OnCatalogueBlobCreated.cs (.NET 10 isolated worker)
public sealed class OnCatalogueBlobCreated(
    BlobServiceClient blobs,
    CatalogueUploads uploads,
    ServiceBusSender importsSender,            // registered as a singleton for "catalogue-imports"
    ILogger<OnCatalogueBlobCreated> log)
{
    [Function(nameof(OnCatalogueBlobCreated))]
    public async Task Run([EventGridTrigger] EventGridEvent evt, CancellationToken ct)
    {
        if (!evt.TryGetSystemEventData(out object data) || data is not StorageBlobCreatedEventData created)
            return;

        var location = new BlobUriBuilder(new Uri(created.Url));
        if (!CataloguePaths.TryParse(location.BlobName, out Guid supplierId, out Guid uploadId))
        {
            log.LogWarning("Ignoring an unexpected blob {Blob}", location.BlobName);
            return;
        }

        // Only uploads we issued a valet key for are announced. Anything else is stray or forged.
        CatalogueUpload? upload = await uploads.FindAsync(uploadId, ct);
        if (upload is null || upload.SupplierId != supplierId)
        {
            log.LogWarning("No upload record matches {Blob}", location.BlobName);
            return;
        }

        // A SAS can't cap the size, so check it here, before anything expensive happens.
        if (created.ContentLength > upload.DeclaredSizeBytes * 1.05)
        {
            await uploads.RejectAsync(uploadId, "Larger than declared", ct);
            return;
        }

        BlobClient blob = blobs.GetBlobContainerClient(location.BlobContainerName).GetBlobClient(location.BlobName);
        BlobProperties props = await blob.GetPropertiesAsync(cancellationToken: ct);
        await blob.SetTagsAsync(new Dictionary<string, string> { ["import-status"] = "pending" }, cancellationToken: ct);

        var ticket = new CatalogueImportTicket(
            uploadId, supplierId, location.BlobContainerName, location.BlobName,
            props.VersionId, props.ContentLength, props.ETag.ToString(),
            SchemaVersion: "catalogue-csv/v3",
            ClaimableUntil: DateTimeOffset.UtcNow.AddDays(28));

        await importsSender.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(ticket))
        {
            MessageId = uploadId.ToString(),         // a second BlobCreated delivery is dropped by duplicate detection
            Subject = "CatalogueImport",
            ContentType = "application/json",
            CorrelationId = upload.CorrelationId
        }, ct);

        await uploads.MarkAnnouncedAsync(uploadId, ct);
    }
}
```

> **Watch out!** Setting blob index tags needs the tags permission. Not every "data" role includes it. Check in the current docs which built-in role allows reading and writing tags. Give the Function exactly that on the `incoming` container. Event Grid delivers **at least once** (so it may repeat). That is why the message ID is the upload ID: the queue's duplicate detection removes the repeat.

> 🔗 **Deep dive:** For how duplicate detection works, and its time window, see [Messaging · Ch 4 · Azure Service Bus — Duplicate detection: a bouncer with a short memory](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory).

The queue that carries the tickets is now a normal queue. Messages are small, duplicate detection is on, and the blob retention is designed around the message TTL:

```bicep
// servicebus.bicep (excerpt): the claim-check queue
resource importsQueue 'Microsoft.ServiceBus/namespaces/queues@2022-10-01-preview' = {
  parent: serviceBus
  name: 'catalogue-imports'
  properties: {
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'P1D'
    lockDuration: 'PT5M'
    maxDeliveryCount: 5
    defaultMessageTimeToLive: 'P7D'           // blob retention for unprocessed payloads is 30 days
    deadLetteringOnMessageExpiration: true
  }
}
```

The import worker streams the file. Memory use stays the same whether the CSV is 140 KB or 2 GB:

```csharp
// Worker/CatalogueImportWorker.cs (Container Apps, scaled by KEDA on queue length)
public sealed class CatalogueImportWorker(
    ServiceBusClient bus,
    BlobServiceClient blobs,
    CatalogueStaging staging,
    ILogger<CatalogueImportWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await using ServiceBusProcessor processor = bus.CreateProcessor("catalogue-imports", new ServiceBusProcessorOptions
        {
            AutoCompleteMessages = false,                            // settle only after the import succeeds
            MaxConcurrentCalls = 2,                                  // two big imports per replica at most
            PrefetchCount = 0,                                       // don't hold locks on tickets we can't start
            MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(45)    // longer than the slowest import
        });
        processor.ProcessMessageAsync += HandleAsync;
        processor.ProcessErrorAsync += e =>
        {
            log.LogError(e.Exception, "Service Bus error on {Entity}", e.EntityPath);
            return Task.CompletedTask;
        };

        await processor.StartProcessingAsync(stoppingToken);
        try { await Task.Delay(Timeout.Infinite, stoppingToken); }
        catch (OperationCanceledException) { }
        await processor.StopProcessingAsync();
    }

    private async Task HandleAsync(ProcessMessageEventArgs args)
    {
        var ticket = args.Message.Body.ToObjectFromJson<CatalogueImportTicket>()!;
        BlobClient blob = ClaimCheck.Resolve(blobs, ticket);    // throws unless it's incoming/catalogues/{ticket.SupplierId}/

        try
        {
            // Read the version that was announced, and fail if it changes underneath us.
            await using Stream csv = await blob.WithVersion(ticket.VersionId)
                .OpenReadAsync(new BlobOpenReadOptions(allowModifications: false), args.CancellationToken);

            ImportSummary summary = await staging.ImportAsync(ticket, csv, args.CancellationToken);

            await blob.SetTagsAsync(new Dictionary<string, string> { ["import-status"] = "imported" },
                cancellationToken: args.CancellationToken);
            await args.CompleteMessageAsync(args.Message, args.CancellationToken);
            log.LogInformation("Imported {Rows} rows for supplier {Supplier}", summary.Rows, ticket.SupplierId);
        }
        catch (RequestFailedException ex) when (ex.Status == 404)
        {
            // The payload is gone: retrying can't bring it back.
            await args.DeadLetterMessageAsync(args.Message, "PayloadMissing", ex.Message, args.CancellationToken);
        }
        catch (CatalogueFormatException ex)
        {
            await blob.SetTagsAsync(new Dictionary<string, string> { ["import-status"] = "rejected" },
                cancellationToken: args.CancellationToken);
            await args.DeadLetterMessageAsync(args.Message, "InvalidCatalogue", ex.Message, args.CancellationToken);
        }
        // Anything else (Storage or SQL blips) escapes, the lock is released, and the broker redelivers.
    }
}
```

With the staging import (loading into a temporary table first), "200 MB" is no longer a problem. It reads rows one at a time and writes them in batches of 5,000. It saves a checkpoint with each batch. So if the ticket is delivered again, it continues from there instead of starting again:

```csharp
// Worker/CatalogueStaging.cs
public async Task<ImportSummary> ImportAsync(CatalogueImportTicket ticket, Stream csv, CancellationToken ct)
{
    const int BatchSize = 5_000;
    long resumeAfter = await _checkpoints.LastRowAsync(ticket.UploadId, ct);   // 0 on the first delivery
    var batch = new List<CatalogueRow>(BatchSize);
    long row = 0;

    await foreach (CatalogueRow line in CatalogueCsv.ReadAsync(csv, ct))       // a real CSV parser: quotes, commas, BOMs
    {
        if (++row <= resumeAfter) continue;                                     // imported on an earlier delivery
        batch.Add(line);
        if (batch.Count == BatchSize)
        {
            await WriteBatchAsync(ticket.UploadId, batch, row, ct);             // SqlBulkCopy and checkpoint, one transaction
            batch.Clear();
        }
    }
    if (batch.Count > 0) await WriteBatchAsync(ticket.UploadId, batch, row, ct);

    // One set-based merge from staging into the catalogue, plus a SupplierCatalogueImported event via the outbox.
    await _catalogue.MergeStagedAsync(ticket.SupplierId, ticket.UploadId, ct);
    return new ImportSummary(row);
}
```

> 🔗 **Deep dive:** Why lock renewal and prefetch matter for long-running handlers is explained in [Messaging · Ch 4 · Azure Service Bus — 5. Locks, renewal and prefetch: the sale-day fix](#messaging-service-bus/h-5-locks-renewal-and-prefetch-the-sale-day-fix). A message lock is the time a worker holds a message for itself. If one import ever takes longer than you want to keep renewing the lock, give it to a Durable Functions orchestration (a saved workflow). Complete the ticket as soon as the workflow is scheduled.

Last come the lifecycle rules. They use the index tags that the Function and worker set. Each rule matches exactly one tag value, so no blob matches two rules:

```json
{
  "rules": [
    {
      "name": "catalogues-imported",
      "enabled": true,
      "type": "Lifecycle",
      "definition": {
        "filters": {
          "blobTypes": ["blockBlob"],
          "prefixMatch": ["incoming/catalogues/"],
          "blobIndexMatch": [{ "name": "import-status", "op": "==", "value": "imported" }]
        },
        "actions": {
          "baseBlob": {
            "tierToCool": { "daysAfterCreationGreaterThan": 30 },
            "delete": { "daysAfterCreationGreaterThan": 400 }
          },
          "version": { "delete": { "daysAfterCreationGreaterThan": 30 } }
        }
      }
    },
    {
      "name": "catalogues-pending-too-long",
      "enabled": true,
      "type": "Lifecycle",
      "definition": {
        "filters": {
          "blobTypes": ["blockBlob"],
          "prefixMatch": ["incoming/catalogues/"],
          "blobIndexMatch": [{ "name": "import-status", "op": "==", "value": "pending" }]
        },
        "actions": { "baseBlob": { "delete": { "daysAfterCreationGreaterThan": 30 } } }
      }
    },
    {
      "name": "catalogues-rejected",
      "enabled": true,
      "type": "Lifecycle",
      "definition": {
        "filters": {
          "blobTypes": ["blockBlob"],
          "prefixMatch": ["incoming/catalogues/"],
          "blobIndexMatch": [{ "name": "import-status", "op": "==", "value": "rejected" }]
        },
        "actions": { "baseBlob": { "delete": { "daysAfterCreationGreaterThan": 7 } } }
      }
    }
  ]
}
```

Originals are kept for about 13 months. Seema wants to answer supplier price disputes using the file the supplier really sent. A blob with **no tag at all** matches none of the rules.

This happens when its Event Grid delivery was dead-lettered. So the nightly reconciliation job lists untagged blobs older than two days. It replays their events or deletes them, and raises an alert in both cases.

> **Watch out!** Lifecycle management runs in the background, about once a day, not at the moment a blob qualifies. Check the docs for what happens when rules overlap. If no two rules can match the same blob, as above, you never have this problem.

> 🔗 **Deep dive:** For storage tiers, minimum retention periods and a basic lifecycle rule, see [System Design · Ch 10 · Blobs, search and data pipelines — A lifecycle rule](#sd-data-pipelines/h-a-lifecycle-rule).

## Pattern: Asynchronous Request-Reply

The API accepts the request, says "I'm working on it", and gives an address to check. The client asks again later for the result.

> [!IMPORTANT]
> Polling the status is the source of truth. Push messages and webhooks are only extra hints.

### The core mechanics

**In plain English:** some requests take too long to keep a connection open. Split such a request in two.

- The first call says: "I have accepted your job. Here is where to check on it."
- Later calls ask: "Is it done yet?" In the end the answer is: "Yes, here is your result."

The work runs in the background, on services built for long jobs. No HTTP connection waits for it.

**The everyday analogy:** a busy food hall. You order a pizza that takes twelve minutes. You do not stand at the counter and make the cook wait with you. You get an order number and a **buzzer**. Now you have three ways to learn that it is ready:

- **Look at the screen** of ready numbers now and then (**polling**).
- **Wait for the buzzer** to shake (**push notification**).
- **Leave your phone number** for a text message (**callback** or **webhook**).

In all three cases, the counter only answers short questions. The oven does the slow part.

**The HTTP steps, in simple words:**

1. The client sends `POST /buyers/{buyerId}/price-lists`, with an `Idempotency-Key` header.
2. The API checks who the caller is, checks the request and checks permission. Then it **starts the job**. The job ID is made from the idempotency key. So a repeated `POST` finds the existing job and does not start a second one.
3. The API answers at once with **`202 Accepted`**. It adds a **`Location`** header that points to the status address (`/price-list-jobs/{jobId}`). It adds a **`Retry-After`** header (seconds to wait before asking). A small body holds the job ID.
4. The client waits as long as `Retry-After` says. Then it sends `GET /price-list-jobs/{jobId}`.
5. While the job runs, the status endpoint answers **`200 OK`** with the state and progress ("Applying promotions, 40%"), and a new `Retry-After`. It only reads a status record. It never does the work.
6. When the job succeeds, the status endpoint answers **`303 See Other`** (go to this other address). The `Location` header points to the result (`/price-lists/{jobId}`). Some APIs return `200` with a result link instead. Choose one and document it.
7. When the job fails, the status endpoint still answers **`200 OK`**, with `status: "Failed"` and a reason. The status request worked. The job did not.
8. The client may **cancel** (`DELETE /price-list-jobs/{jobId}`). After some time, status and results **expire**. The endpoint then answers `404` or `410 Gone`.

```mermaid
sequenceDiagram
    participant A as Analyst's browser
    participant API as Pricing API
    participant O as Durable orchestration
    participant BS as Blob Storage
    A->>API: POST price-lists with Idempotency-Key
    API->>O: Start job pl-mary-7f3a
    API-->>A: 202 Accepted, Location job URL, Retry-After 10
    Note over A: Waits 10 s
    A->>API: GET job status
    API-->>A: 200, Running, Pricing SKUs 40 percent, Retry-After 10
    O->>BS: Write the finished workbook
    O-->>API: Status record says Completed
    A->>API: GET job status
    API-->>A: 303 See Other, Location result URL
    A->>API: GET the result
    API-->>A: 200 with a 10-minute download link
    A->>BS: Download directly with the link
```

The job moves through a small, fixed set of states. Write them down early. This avoids later arguments about what "done" means:

```mermaid
stateDiagram-v2
    state "Accepted" as Accepted
    state "Running" as Running
    state "Succeeded" as Succeeded
    state "Failed" as Failed
    state "Cancelled" as Cancelled
    state "Expired" as Expired
    [*] --> Accepted: 202 returned
    Accepted --> Running: a worker picks it up
    Running --> Running: progress updated
    Running --> Succeeded: result written to Blob Storage
    Running --> Failed: retries exhausted or invalid data
    Accepted --> Cancelled: client cancels
    Running --> Cancelled: client cancels
    Succeeded --> Expired: retention ends, result deleted
    Failed --> Expired: retention ends
    Cancelled --> Expired: retention ends
    Expired --> [*]
```

#### Polling, callbacks or push?

| Option | How the client learns it's done | Good for | Costs and risks |
|---|---|---|---|
| **Polling** | `GET` the status URL, and wait as `Retry-After` says | Every client, including scripts and partners behind firewalls | Wasted requests. Too many polls if clients ignore `Retry-After`. |
| **Callback (webhook)** | The server `POST`s to a URL that the client registered | Server-to-server links, such as a buyer's ERP (business system) | The server now makes outgoing calls. It needs retries, signing and SSRF protection (stop attackers making your server call private addresses). Receivers must be idempotent (safe to repeat). |
| **Push (Web PubSub or SignalR)** | A message over an open WebSocket (a two-way connection) | Browser and mobile apps where a person is waiting | One connection per user. Delivery is not guaranteed. Needs a negotiate (connection setup) endpoint. |
| **Email or in-app notification** | A person gets a message | Jobs that take hours | Slow. A program cannot read it. |

NexusCommerce's rule: **polling is always available, and it is the source of truth.** Push and callbacks only make things faster. A push message only says "job X changed, go and look". It never carries the result or a download link. So a lost or repeated push cannot cause harm. For example, the laptop of Mary's analyst is closed when the push arrives. The next status check still finds the price list.

```mermaid
flowchart TB
    Q["Who is waiting for the result?"] --> H{"A human in our web or mobile app?"}
    H -->|"yes"| PUSH["Web PubSub push<br/>plus polling as a fallback"]
    H -->|"no"| S{"A partner system that can receive calls?"}
    S -->|"yes"| HOOK["Signed webhook<br/>plus polling as a fallback"]
    S -->|"no"| POLL["Polling only<br/>honour Retry-After"]
    PUSH --> TRUTH["The status endpoint<br/>is always the source of truth"]
    HOOK --> TRUTH
    POLL --> TRUTH
```

#### The Durable Functions HTTP API

Durable Functions has this pattern built in. A starter function, triggered by HTTP, schedules an orchestration and calls `CreateCheckStatusResponseAsync`. This returns `202 Accepted` with a `Location` header and a JSON body of management URLs: query status, raise an event, terminate, purge history.

The built-in status endpoint answers `202` while the orchestration is running. It answers `200` with the output when it completes. (Check the docs for the exact codes for failed and terminated instances in your version.)

It is a very good tool for internal callers and operators. But NexusCommerce does not give those URLs to buyers, for three reasons:

1. The management URLs carry the Durable extension's **system key** (a master secret) in the query string. Anyone who has them can query the orchestration, send it events, or **terminate** it.
2. The built-in status reply shows internal details (inputs, outputs, history options). These are not part of a public contract.
3. Buyers need a **permission check for each job**. Mary's staff can see Mary's price lists. Nobody else can.

So buyers get a thin **facade** (a simple front layer). It is three small functions that translate between the public contract (`202`, status, `303`, result) and the orchestration.

> 🔗 **Deep dive:** For Durable Functions orchestrations, activities and replay, see [Services · Ch 5 · Idempotency, retries and sagas — Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions). Here we only use it as the engine behind an asynchronous request-reply API.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Work that takes more than a few seconds, or an unknown long time. Any path through services with request timeouts (Front Door, API Management, ingress). Clients on poor networks. Results too large to return in the reply. Work you want to spread out through a queue. |
| **When NOT to use it** | Fast work: if p99 (99 out of 100 requests) is under a second or two, a normal waiting call is simpler and nicer to use. Steps that the caller needs at once to continue, such as a credit check during checkout: keep them synchronous with a short timeout, or make the whole flow a saga ([Chapter 3](#dp-saga)). Service-to-service work already on a broker: use a reply queue, not HTTP polling. Results that can arrive bit by bit: use streaming. |
| **Hard boundaries** | Status endpoints get **too many polls**. Job IDs are a security boundary (**IDOR**: insecure direct object reference, where changing an ID shows another person's data). A repeated `POST` creates duplicate jobs without an idempotency key. Status and results need keep-time rules and cleanup. Push is not guaranteed. Webhooks make your server call URLs that you do not trust. |

**The boundaries that cause real trouble, in detail:**

- **Too many status calls.** Two thousand buyers' browsers that poll every second make 2,000 requests per second. 99% of the time the answer is "still running". To defend: always send `Retry-After` and make your own clients follow it. Limit status calls per caller at the gateway. Make the status read cheap (read one record, no joins, no calculation). Send a push notification so clients do not need to poll quickly.
- **IDOR.** Suppose job IDs are numbers in order and the status endpoint does not check the owner. Then `GET /price-list-jobs/1042` shows someone else's job. Use IDs that cannot be guessed, **and** check on every request that the caller owns the job. Answer `404` for "not yours", so you do not confirm that the job exists.
- **Duplicates.** A double click or a repeated `POST` must not start a second 4-minute job. Make the job ID from the idempotency key. If the job exists, return `202` for it.
- **Jobs need their own deadlines.** A background job without a timeout can run forever. A Durable orchestration can run a timer against the work, and fail the job cleanly if the timer ends first.
- **Webhook safety.** Check callback URLs against an allow-list (a list of permitted addresses). Do not allow internal addresses, because that would be server-side request forgery (SSRF). Sign every callback (an HMAC over the body with a shared secret). Retry with growing waits. Expect that receivers will get duplicates.

"So the price list is fast now!" Divya says.

"It takes four minutes, like before," Amit says. "But Mary's analyst can get a coffee, and the page doesn't break."

> **Boundary check:** asynchronous request-reply changes **how long the caller waits**, not how long the work takes. If you can make the work fast, do that first. A 4-minute job that could be a 2-second query is a bug. A pattern only hides it.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **The queue** | A `Channel` and a `BackgroundService` | Service Bus, or Durable Functions' own task hub |
| **Status store** | A dictionary in memory | Durable orchestration state, or a jobs table |
| **What breaks** | A restart loses every job and its status. With two replicas, the status request can reach the copy that does not know the job. Sticky sessions (always send a user to the same copy) would only hide the bug. | Nothing basic: any replica can start, run or report any job |
| **Results** | A file on local disk | A blob, fetched with a valet key |

The year-1 monolith had a "background export" feature built in exactly the left-hand way. It worked on one server. On the day the second server was added, it failed in a strange way: half the status checks returned "unknown job". For example, a buyer clicked three times. The job was running, then unknown, then running again.

You need the distributed version if the job must survive a restart and any server must be able to answer.

### Azure and C# implementation

**The plan, in simple words:**

1. A **Durable Functions** app (.NET 10 isolated worker) runs the price-list orchestration. The **Durable Task Scheduler** stores its state as a managed service.
2. The orchestration plans pages (groups) of SKUs and prices them in parallel batches. It writes each page's output to Blob Storage and does not return it through history. It reports progress with a **custom status**, builds the workbook, and tells the buyer.
3. A thin HTTP **facade** (three functions behind API Management) returns `202` with `Location` and `Retry-After`. It answers status calls after checking the owner, and redirects to the result.
4. The result endpoint returns a **valet key** so the workbook is downloaded directly from Blob Storage.
5. **Web PubSub** sends a "your price list is ready" message to the analyst's browser.
6. API Management **limits the rate** of status calls per buyer. A timer function **deletes** old orchestration history.

The orchestration:

```csharp
// Pricing/PriceListOrchestration.cs (.NET 10 isolated worker, Durable Functions)
public static class PriceListOrchestration
{
    [Function(nameof(GeneratePriceList))]
    public static async Task<PriceListResult> GeneratePriceList(
        [OrchestrationTrigger] TaskOrchestrationContext context)
    {
        PriceListRequest request = context.GetInput<PriceListRequest>()!;
        TaskOptions retry = TaskOptions.FromRetryPolicy(new RetryPolicy(
            maxNumberOfAttempts: 3, firstRetryInterval: TimeSpan.FromSeconds(5), backoffCoefficient: 2));

        context.SetCustomStatus(new PriceListProgress("Planning", 0));
        IReadOnlyList<SkuPage> pages = await context.CallActivityAsync<IReadOnlyList<SkuPage>>(
            nameof(PriceListActivities.PlanPages), request, retry);            // 180,000 SKUs -> 36 pages of 5,000

        var parts = new List<string>(pages.Count);
        foreach (SkuPage[] batch in pages.Chunk(8))                             // 8 pages in parallel, then report
        {
            string[] done = await Task.WhenAll(batch.Select(page =>
                context.CallActivityAsync<string>(nameof(PriceListActivities.PricePage),
                    new PricePageInput(request, page), retry)));               // each returns a blob path, not rows
            parts.AddRange(done);
            context.SetCustomStatus(new PriceListProgress("Pricing SKUs", parts.Count * 90 / pages.Count));
        }

        context.SetCustomStatus(new PriceListProgress("Building the workbook", 95));
        string workbookPath = await context.CallActivityAsync<string>(
            nameof(PriceListActivities.AssembleWorkbook),
            new AssembleInput(request, context.InstanceId, parts), retry);

        await context.CallActivityAsync(nameof(PriceListActivities.NotifyBuyer),
            new NotifyInput(request.RequestedByUserId, context.InstanceId));     // a nudge, not the result

        return new PriceListResult(workbookPath, pages.Sum(p => p.Count));
    }
}
```

> **Aha!** Look at what `PricePage` returns: a **blob path**, not 5,000 priced rows. Durable Functions saves every activity's input and output into the orchestration's history. Large payloads there make storage grow and slow every replay (re-running the history to rebuild state). The fix is a claim check **inside** the orchestration: write the data to Blob Storage and return the reference.

Here are the activities (single steps of the workflow), in short:

- `PricePage` runs the pricing engine for one page and writes one CSV part.
- `AssembleWorkbook` streams the parts into one XLSX file in the `price-lists` container.
- `NotifyBuyer` sends the Web PubSub message.

> **Why Durable Functions, and not a Container Apps job?** The price list has 180,000 lines, but it can be cut into pages of 5,000. Many short steps in parallel fit Functions, and a failed page runs again alone. A job would make one long run, in any container you like. It has no memory of single steps, so you'd write that. **I'd change when** the work can't be cut, or needs a special tool. [Duel in detail](#why-functions/h-functions-or-a-container-apps-job)

```csharp
// Pricing/PriceListActivities.cs
public sealed class PriceListActivities(PricingEngine pricing, BlobServiceClient blobs, WebPubSubServiceClient pubsub)
{
    [Function(nameof(PlanPages))]
    public Task<IReadOnlyList<SkuPage>> PlanPages([ActivityTrigger] PriceListRequest request) =>
        pricing.PlanPagesAsync(request.ContractId, pageSize: 5_000);

    [Function(nameof(PricePage))]
    public async Task<string> PricePage([ActivityTrigger] PricePageInput input, CancellationToken ct)
    {
        string path = $"parts/{input.Request.BuyerId}/{input.Request.JobKey}/{input.Page.Number:D4}.csv";
        BlobClient part = blobs.GetBlobContainerClient("price-lists").GetBlobClient(path);
        await using Stream output = await part.OpenWriteAsync(overwrite: true, cancellationToken: ct);  // idempotent on retry
        await pricing.WritePricedPageAsync(input.Request, input.Page, output, ct);
        return path;
    }

    [Function(nameof(NotifyBuyer))]
    public async Task NotifyBuyer([ActivityTrigger] NotifyInput input)
    {
        string message = JsonSerializer.Serialize(new { type = "price-list-ready", jobId = input.JobId });
        await pubsub.SendToUserAsync(input.UserId, message, ContentType.ApplicationJson);   // check the overloads
    }

    // AssembleWorkbook omitted: it streams the parts into one XLSX and returns its blob path.
}
```

For **internal** callers, such as the account-management back office, the built-in HTTP API is enough. It takes three lines:

```csharp
// Pricing/InternalStart.cs: operators and internal tools only, never exposed to buyers
[Function("StartPriceListInternal")]
public static async Task<HttpResponseData> StartInternal(
    [HttpTrigger(AuthorizationLevel.Function, "post", Route = "internal/price-lists")] HttpRequestData req,
    [DurableClient] DurableTaskClient client)
{
    PriceListRequest request = (await req.ReadFromJsonAsync<PriceListRequest>())!;
    string instanceId = await client.ScheduleNewOrchestrationInstanceAsync(
        nameof(PriceListOrchestration.GeneratePriceList), request);
    return await client.CreateCheckStatusResponseAsync(req, instanceId);   // 202, Location and management URLs
}
```

For **buyers**, use the facade. API Management checks the buyer's token. It passes the buyer ID in a header. The Function app trusts this header only when it comes from the gateway:

```csharp
// Pricing/PriceListApi.cs: the public contract
public static class PriceListApi
{
    [Function("StartPriceList")]
    public static async Task<HttpResponseData> Start(
        [HttpTrigger(AuthorizationLevel.Function, "post", Route = "buyers/{buyerId}/price-lists")] HttpRequestData req,
        string buyerId,
        [DurableClient] DurableTaskClient client)
    {
        if (CallerBuyerId(req) != buyerId) return req.CreateResponse(HttpStatusCode.NotFound);
        if (!req.Headers.TryGetValues("Idempotency-Key", out var keys))
            return req.CreateResponse(HttpStatusCode.BadRequest);

        // Same buyer and same key -> same job. A double click finds the job that's already running.
        string jobId = $"pl-{buyerId}-{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(keys.First())))[..16]}";

        if (await client.GetInstanceAsync(jobId) is null)
        {
            PriceListRequest request = await PriceListRequest.FromHttpAsync(req, buyerId, jobId);
            await client.ScheduleNewOrchestrationInstanceAsync(
                nameof(PriceListOrchestration.GeneratePriceList), request,
                new StartOrchestrationOptions { InstanceId = jobId });
        }

        HttpResponseData accepted = req.CreateResponse(HttpStatusCode.Accepted);
        accepted.Headers.Add("Location", $"/price-list-jobs/{jobId}");
        accepted.Headers.Add("Retry-After", "10");
        await accepted.WriteStringAsync(JsonSerializer.Serialize(new { jobId, status = "Accepted" }));
        return accepted;
    }

    [Function("GetPriceListStatus")]
    public static async Task<HttpResponseData> Status(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "price-list-jobs/{jobId}")] HttpRequestData req,
        string jobId,
        [DurableClient] DurableTaskClient client)
    {
        OrchestrationMetadata? job = await client.GetInstanceAsync(jobId, getInputsAndOutputs: true);
        if (job is null || job.ReadInputAs<PriceListRequest>()?.BuyerId != CallerBuyerId(req))
            return req.CreateResponse(HttpStatusCode.NotFound);               // "not yours" looks like "not found"

        switch (job.RuntimeStatus)
        {
            case OrchestrationRuntimeStatus.Completed:
                HttpResponseData done = req.CreateResponse(HttpStatusCode.SeeOther);
                done.Headers.Add("Location", $"/price-lists/{jobId}");
                return done;

            case OrchestrationRuntimeStatus.Failed or OrchestrationRuntimeStatus.Terminated:
                return await JsonAsync(req, new JobStatus(jobId, "Failed", 100,
                    "We couldn't build this price list. Please request it again."), retryAfter: null);

            default:
                PriceListProgress progress = job.ReadCustomStatusAs<PriceListProgress>() ?? new("Queued", 0);
                return await JsonAsync(req, new JobStatus(jobId, progress.Stage, progress.Percent, null), retryAfter: 10);
        }
    }

    private static async Task<HttpResponseData> JsonAsync(HttpRequestData req, JobStatus body, int? retryAfter)
    {
        HttpResponseData response = req.CreateResponse(HttpStatusCode.OK);
        if (retryAfter is int seconds) response.Headers.Add("Retry-After", seconds.ToString());
        response.Headers.Add("Content-Type", "application/json");
        await response.WriteStringAsync(JsonSerializer.Serialize(body));
        return response;
    }

    private static string? CallerBuyerId(HttpRequestData req) =>
        req.Headers.TryGetValues("x-buyer-id", out var values) ? values.FirstOrDefault() : null;
}
```

The third function, `GET /price-lists/{jobId}`, does the same ownership check. It returns a **10-minute download link**, made by the valet-key issuer in the next pattern.

The host configuration connects Durable Functions to the Durable Task Scheduler, a managed service that stores orchestration state. (Check the current provider type and connection settings in the docs.)

```json
{
  "version": "2.0",
  "extensions": {
    "durableTask": {
      "hubName": "pricing",
      "storageProvider": {
        "type": "azureManaged",
        "connectionStringName": "DURABLE_TASK_SCHEDULER_CONNECTION"
      }
    }
  }
}
```

The gateway protects the status endpoint from too many polls. Each buyer may ask about job status 30 times a minute. That is three times what a client that follows `Retry-After` needs:

```xml
<!-- APIM policy on GET /price-list-jobs/{jobId} -->
<inbound>
    <base />
    <rate-limit-by-key calls="30" renewal-period="60"
        counter-key="@(context.Request.Headers.GetValueOrDefault("Authorization","").AsJwt()?.Claims.GetValueOrDefault("buyer_id", "anonymous"))" />
</inbound>
```

> 🔗 **Deep dive:** For `429` responses, `Retry-After` and telling callers they have been limited, see [System Design · Ch 8 · Rate limiting and fault tolerance — Telling callers they've been limited](#sd-resilience/h-telling-callers-they-ve-been-limited). For a rough estimate of status-check load, see [System Design · Case 2 · Flash-sale checkout — Status checks while waiting](#sd-case-flash-sale/h-status-checks-while-waiting).

**The client side.** Here is a polling loop. It:

- follows `Retry-After`;
- has its own overall deadline;
- adds a little jitter (a small random delay), so many clients do not all call at the same moment;
- treats `303` as "done".

Note `AllowAutoRedirect = false`. By default `HttpClient` follows the `303` without telling you, so the loop would never see it.

```csharp
// Clients/PriceListClient.cs (used by the supplier portal BFF and by buyers' integration samples)
public sealed class PriceListClient(HttpClient http)   // its handler is configured with AllowAutoRedirect = false
{
    public async Task<Uri> WaitForResultAsync(Uri statusUrl, CancellationToken ct)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromMinutes(15));                  // our own limit for the whole wait

        while (true)
        {
            using HttpResponseMessage response = await http.GetAsync(statusUrl, deadline.Token);

            if (response.StatusCode == HttpStatusCode.SeeOther)
                return new Uri(statusUrl, response.Headers.Location!);    // the result resource

            response.EnsureSuccessStatusCode();                           // 404 means expired or not ours
            JobStatus status = (await response.Content.ReadFromJsonAsync<JobStatus>(deadline.Token))!;
            if (status.State == "Failed") throw new PriceListFailedException(status.Message);

            await Task.Delay(NextDelay(response.Headers.RetryAfter), deadline.Token);
        }
    }

    private static TimeSpan NextDelay(RetryConditionHeaderValue? retryAfter)
    {
        TimeSpan server = retryAfter?.Delta
            ?? (retryAfter?.Date is { } at ? at - DateTimeOffset.UtcNow : TimeSpan.FromSeconds(5));
        TimeSpan clamped = TimeSpan.FromSeconds(Math.Clamp(server.TotalSeconds, 2, 60));   // never hammer, never stall
        return clamped + TimeSpan.FromMilliseconds(Random.Shared.Next(0, 500));            // a little jitter
    }
}
```

**The push message.** The analyst's browser first asks the API for a client URL that expires soon. Then it connects to **Azure Web PubSub**. When the `NotifyBuyer` activity runs, the browser receives `{ "type": "price-list-ready", "jobId": "…" }`. It then polls the status endpoint once, at once, and gets the `303`.

```csharp
// Pricing API (minimal API): hand the browser a short-lived Web PubSub URL for this user only
app.MapGet("/realtime/negotiate", async (ClaimsPrincipal user, WebPubSubServiceClient pubsub) =>
{
    string userId = user.FindFirst("oid")!.Value;
    Uri url = await pubsub.GetClientAccessUriAsync(expiresAfter: TimeSpan.FromMinutes(60), userId: userId);
    return Results.Ok(new { url });
}).RequireAuthorization();
```

The service client uses the API's managed identity (`new WebPubSubServiceClient(endpoint, "pricing", new DefaultAzureCredential())`). So there are no connection strings that could leak.

> 🔗 **Deep dive:** For managed and self-hosted WebSockets, and when Web PubSub fits, see [System Design · Case 4 · Chat and presence — Managed vs self-managed WebSockets](#sd-case-chat/h-managed-vs-self-managed-websockets). In the browser, polling at a fixed refetch interval fits well with server-state libraries. See [React · Ch 8 · Server state with TanStack Query](#react-server-state).

Last, the history does not clean itself. A timer function deletes completed, failed and terminated price-list jobs older than 30 days. This matches the lifecycle rule that deletes their workbooks:

```csharp
// Pricing/PurgeOldJobs.cs
[Function("PurgeOldPriceListJobs")]
public static async Task Purge([TimerTrigger("0 30 2 * * *")] TimerInfo timer, [DurableClient] DurableTaskClient client)
{
    await client.PurgeAllInstancesAsync(new PurgeInstancesFilter(
        CreatedFrom: DateTimeOffset.UtcNow.AddDays(-90),
        CreatedTo: DateTimeOffset.UtcNow.AddDays(-30),
        Statuses: [OrchestrationRuntimeStatus.Completed, OrchestrationRuntimeStatus.Failed, OrchestrationRuntimeStatus.Terminated]));
}
```

This is how the price-list orchestration fans out (splits into parallel work) and fans in (joins the results):

```mermaid
flowchart LR
    START["Facade starts job<br/>202 Accepted"] --> PLAN["Plan pages<br/>36 pages of 5,000 SKUs"]
    PLAN --> FAN["Price 8 pages at a time<br/>each writes a part to Blob Storage"]
    FAN --> STAT["Custom status updated<br/>after every batch"]
    STAT --> FAN
    FAN --> ASM["Assemble the workbook<br/>into the price-lists container"]
    ASM --> NOTE["Web PubSub nudge<br/>to the analyst"]
    NOTE --> DONE["Status endpoint<br/>returns 303"]
```

> **Mini-challenge:** after launch, Kiran sees that the status endpoint gets about 40 requests per second during the Friday price-list rush. Only 60 jobs are running. The official web client follows `Retry-After: 10`. Where do the extra requests come from, and what would you do?

<details><summary>Answer</summary>

Sixty jobs polled every 10 seconds make about 6 requests per second. So most of the traffic comes from clients that do **not** follow `Retry-After`. These may be buyers' own scripts polling with no delay, or old client versions in browser tabs left open.

Check the user agents and buyer IDs of status requests in Application Insights. Then:

- Keep the APIM rate limit per buyer. It turns bad loops into `429`s with `Retry-After`, and others are not affected.
- Publish a sample client that follows the header (like the one above).
- Make sure the status read is one cheap point read.
- Offer signed webhooks to buyers' systems, so they do not need to poll at all.

</details>

## Pattern: Valet Key

A **valet key** is a short-lived link with limited rights to one file. The client can upload or download directly from storage, so large files skip your API.

> [!WARNING]
> A leaked link works until it expires. Keep expiry to a few minutes and give the fewest permissions.

### The core mechanics

**In plain English:** do not move files through your servers. Give the client a key that lets it talk to Storage **directly**. The key works only for one file, one action, and a few minutes. Your API still decides who may do what. Storage moves the data and enforces the key.

**The everyday analogy:** many cars come with a **valet key**. It opens the driver's door and starts the engine. It does not open the boot or the glovebox. You give it to the parking attendant for the evening, not all your keys. If the attendant loses it, a stranger can drive your car a short way. But they cannot take your luggage. And the key is useless after you change the locks.

In Azure, the valet key is a **shared access signature (SAS)**. Applications should use a **user delegation SAS**. Your API gets a signing key from Storage using its Microsoft Entra ID managed identity. So no storage account keys exist anywhere in your code or settings.

**The algorithm, in simple words** (upload):

1. The supplier's browser asks the Catalogue API: "I want to upload `catalogue.csv`, 200 MB."
2. The API **authenticates** the user (checks who they are) and **authorises** the action (checks they are allowed). This user manages this supplier. The size is within the limit. The supplier does not already have ten uploads waiting.
3. The API creates an **upload record** (`Pending`) and chooses the blob name itself: `incoming/catalogues/{supplierId}/{uploadId}.csv`. Clients never choose paths.
4. The API gets a **user delegation key** with its managed identity. It caches (keeps) the key and uses it again until it is close to expiry.
5. The API signs a **SAS for exactly that blob**. It allows only create and write (no read, list or delete), only over HTTPS, and expires in 30 minutes. The upload ID is added as a correlation ID for audit.
6. The browser uploads **directly** to Blob Storage in blocks. So if the connection drops, the upload continues and does not restart.
7. Storage checks the signature, scope (what is allowed) and expiry on every request.
8. When the upload is committed, Event Grid tells the backend. The backend **checks** the size, scan result and upload record before it sends a claim-check ticket (the earlier pattern).

Downloads work the same way in reverse. The SAS allows only reading one blob, for ten minutes. A `Content-Disposition` setting makes the browser save it with a friendly file name.

```mermaid
sequenceDiagram
    participant SP as Supplier's browser
    participant API as Catalogue API
    participant ID as Entra ID
    participant BS as Blob Storage
    participant EG as Event Grid
    SP->>API: Start an upload, catalogue.csv, 200 MB
    API->>API: Authorise, create upload record, choose the blob name
    API->>ID: Managed identity token, cached
    API->>BS: Get a user delegation key, cached for 2 hours
    API-->>SP: SAS URL for one blob, create and write, 30 minutes
    SP->>BS: Put Block, 25 blocks of 8 MB, in parallel
    SP->>BS: Put Block List to commit
    BS->>EG: BlobCreated
    EG->>API: Validate and announce, see Claim Check
    Note over SP,BS: The Catalogue API never sees a single byte of the file
```

> 🔗 **Deep dive:** Some basics are already explained. These are a comparison of the SAS types (user delegation, service and account), the basic code to create one and resumable block uploads. See [System Design · Ch 10 · Blobs, search and data pipelines — Part A: big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api). Also see [Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c) and [A resumable block upload in C#](#sd-data-pipelines/h-a-resumable-block-upload-in-c). This chapter goes deeper on scope, expiry, leaks and revoking (cancelling access).

#### Designing the scope

Every SAS answers five questions. Make each answer as small as the job allows:

| Question | Upload of a catalogue | Download of a price list |
|---|---|---|
| **Which resource?** | One blob, with a name the API chose | One blob, the finished workbook |
| **Which permissions?** | Create and write | Read |
| **For how long?** | 30 minutes. Can be renewed while the upload is pending. | 10 minutes |
| **Over what protocol?** | HTTPS only | HTTPS only |
| **From where?** | If you want, an IP range, for partners with fixed outgoing addresses | Usually any address (buyers move around) |

"Give them a whole day," Divya says. "Then no supplier complains."

"And whoever finds the link won't complain either," you say.

**How long is "short"?** Long enough to finish the job on a slow line. Short enough that a leaked URL soon becomes useless.

- A 200 MB file over a 20 Mbps office upload line takes about 80 seconds.
- On a busy connection it may take 10 minutes.
- So 30 minutes covers the worst realistic case.

For anything longer, the client asks the API to **renew** the SAS for the **same** blob while the upload record is still `Pending`. The blocks already uploaded are kept, so nothing is lost. (Uncommitted blocks survive for about a week.)

**The expiry chain:** a user delegation SAS cannot live longer than the user delegation key that signed it. That key can live for at most 7 days. NexusCommerce caches a 2-hour key and gets a new one when less than 45 minutes are left. So every 30-minute SAS it signs expires before its key does.

#### How a valet key leaks, and how you take it back

A SAS is a **bearer token**: anyone who holds the URL can use it. It can leak through:

- **Logs and monitoring data** that save full URLs: gateway logs, Application Insights dependency calls, error reports from the client.
- **Browser history and the `Referer` header**, if a page with the link moves to another site.
- **People**: a support ticket, a screenshot, a chat message ("here is the file").
- **Long-lived messages**: a SAS put in a claim-check ticket or an email.

You cannot easily cancel just one SAS. Revoking is **broad**. So a short expiry is the main defence:

```mermaid
flowchart TB
    L["A download link leaked"] --> E{"Expires within minutes?"}
    E -->|"yes"| WAIT["Let it expire<br/>check the storage logs for use"]
    E -->|"no"| HOW{"How wide must the fix be?"}
    HOW -->|"one blob"| MOVE["Move or delete that blob<br/>the old URL now points at nothing"]
    HOW -->|"one signing identity"| ROLE["Remove that identity's data role<br/>its SAS stop working"]
    HOW -->|"everything on the account"| REV["Revoke all user delegation keys<br/>every outstanding user delegation SAS dies"]
    REV --> HURT["In-flight uploads fail too<br/>clients must ask for new links"]
```

- **Move or delete the blob.** This affects only that file: the URL now points to nothing.
- **Remove the signing identity's role.** A user delegation SAS can never allow more than the identity that asked for the key. Remove its data role, and its SAS stop working. (The role change takes some time to apply.) This is why NexusCommerce uses **separate signing identities** for uploads and downloads. You can stop one without touching the other.
- **Revoke all user delegation keys** on the storage account. It is instant and total. Every user delegation SAS on that account stops working, including every honest upload in progress.
- **Stored access policies** are the old way to revoke service SAS tokens one by one. They **do not apply** to user delegation SAS. Short expiry replaces them.

> **Watch out!** A SAS cannot limit the **size** of an upload or force a **content type**. It cannot tell an honest client from a stolen URL. The backend must check everything after the upload. Check the real size against the declared size, and the content against the expected format. Check the malware scan result before anything else touches the file.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Large or many uploads and downloads. Clients that need direct access to one resource for a short time. Taking bandwidth, memory and TLS work off application servers. File drops by partners. Serving private files (price lists, invoices) without passing the data through your app. |
| **When NOT to use it** | When content must be checked **before** it is stored anywhere (strict rules against data loss): receive it through a gateway that checks it, or into a separate quarantine account. When Storage may only be reached over private endpoints and clients are on the internet: a SAS does not open a network path. You would need a proxy, or an edge service with Private Link to the storage (check what Front Door supports for your case). When permissions change per request and access must be removed instantly: serve files through the app. |
| **Hard boundaries** | Leaked bearer tokens. Broad revocation only. No control of size or content type. Wrong clocks on client devices (a start time slightly in the past helps). Browsers need **CORS** rules on the storage account. Downloads still cost egress (data going out), just not compute. |

**Over-engineering traps (building more than you need):**

- **A SAS for each block** of a multi-block upload. One SAS for the blob, renewed if needed, is enough.
- **Building a file proxy service** "for security" that passes every byte through your API. It adds cost and delay. It rarely adds control beyond what a small, short SAS plus backend checks already give.
- **An account SAS** with wide permissions "because it is easier to create". It is a master key with a timer.

> **Boundary check:** a valet key gives **access**, never **trust**. Storage enforces who may write. Your backend still decides if what was written is acceptable. For example, a supplier with a perfect key can still upload the holiday photos.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **How data travels** | Client to app server, then to disk or a database column | Client straight to Blob Storage |
| **Who checks access** | The app, on every request | Storage, on every request, using the SAS the app signed |
| **What grows with traffic** | App servers: memory, CPU and bandwidth | Storage, which is made for it |
| **Revocation** | Instant: the app stops serving | Broad: expiry, roles, or revoking keys |

The year-1 monolith stored supplier files in a database column. That was fine with 40 suppliers. A valet key is not automatically "more secure" than that design.

It is **more scalable** (it handles growth better). It stays secure only if you design scope, expiry and checks with the same care the app used on every request.

### Azure and C# implementation

**The plan, in simple words:**

1. Use a separate **uploads storage account**. Turn shared-key access **off** and public access off. Turn versioning and soft delete on. Add a CORS rule for the supplier portal.
2. Give the Catalogue API a managed identity. It gets **Storage Blob Delegator** on the account, and a data role limited **only** to the containers it signs for.
3. Cache the **user delegation key**. Create upload and download SAS tokens in one small class.
4. Offer endpoints to **start**, **renew** and **complete** uploads, and to get a **download link** for a finished price list.
5. Turn on **Defender for Storage** malware scanning. Announce only files whose scan came back clean. ([Chapter 12](#dp-ops-security) builds the full quarantine.)
6. Keep SAS URLs **out of logs**. Write a runbook (step-by-step guide) for revoking before you need it.

The storage account, as Bicep:

```bicep
// storage-uploads.bicep (excerpt)
resource uploads 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'stnexusuploads'
  location: location
  sku: { name: 'Standard_ZRS' }
  kind: 'StorageV2'
  properties: {
    allowSharedKeyAccess: false          // no account keys: only Entra ID and user delegation SAS
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: uploads
  name: 'default'
  properties: {
    isVersioningEnabled: true            // lets claim-check tickets pin a version
    deleteRetentionPolicy: { enabled: true, days: 7 }
    cors: {
      corsRules: [
        {
          allowedOrigins: [ 'https://suppliers.nexuscommerce.example' ]
          allowedMethods: [ 'PUT', 'GET', 'HEAD', 'OPTIONS' ]
          allowedHeaders: [ '*' ]
          exposedHeaders: [ 'etag', 'x-ms-*' ]
          maxAgeInSeconds: 3600
        }
      ]
    }
  }
}
```

The roles are limited, so even a bug cannot sign a SAS for the wrong container:

| Identity | Role | Scope | Why |
|---|---|---|---|
| Catalogue API (upload signer) | Storage Blob Delegator | Storage account | Ask for user delegation keys |
| Catalogue API (upload signer) | Storage Blob Data Contributor | `incoming` container only | A SAS cannot give more than its signer has |
| Pricing API (download signer) | Storage Blob Delegator, plus Storage Blob Data Reader | Account, and `price-lists` container only | A separate identity: you can revoke it alone |
| Claim-check Function | A role that can read and write blob tags (check which built-in role) | `incoming` container | Tag and announce |
| Import worker | Storage Blob Data Reader, plus tag write | `incoming` container | Read by reference, mark as imported |

The cache for the user delegation key, and the class that creates SAS tokens:

```csharp
// Storage/UserDelegationKeyCache.cs
public sealed class UserDelegationKeyCache(BlobServiceClient blobs, TimeProvider clock)
{
    private static readonly TimeSpan KeyLifetime = TimeSpan.FromHours(2);
    private static readonly TimeSpan RefreshWhenLeft = TimeSpan.FromMinutes(45);   // longer than any SAS we sign
    private readonly SemaphoreSlim _gate = new(1, 1);
    private UserDelegationKey? _key;

    public async Task<UserDelegationKey> GetAsync(CancellationToken ct)
    {
        if (IsFresh(_key)) return _key!;
        await _gate.WaitAsync(ct);
        try
        {
            if (IsFresh(_key)) return _key!;
            DateTimeOffset now = clock.GetUtcNow();
            _key = (await blobs.GetUserDelegationKeyAsync(now.AddMinutes(-5), now + KeyLifetime, ct)).Value;
            return _key;
        }
        finally { _gate.Release(); }
    }

    private bool IsFresh(UserDelegationKey? key) =>
        key is not null && key.SignedExpiresOn - clock.GetUtcNow() > RefreshWhenLeft;
}
```

```csharp
// Storage/ValetKeys.cs
public sealed class ValetKeys(BlobServiceClient blobs, UserDelegationKeyCache keys, TimeProvider clock)
{
    public async Task<Uri> ForCatalogueUploadAsync(CatalogueUpload upload, CancellationToken ct)
    {
        BlobClient blob = blobs.GetBlobContainerClient("incoming")
            .GetBlobClient($"catalogues/{upload.SupplierId}/{upload.UploadId}.csv");   // the API chooses the name

        var sas = NewSas(blob, TimeSpan.FromMinutes(30), correlationId: upload.UploadId.ToString());
        sas.SetPermissions(BlobSasPermissions.Create | BlobSasPermissions.Write);      // no read, list or delete
        return await SignAsync(blob, sas, ct);
    }

    public async Task<Uri> ForPriceListDownloadAsync(string blobPath, string friendlyName, CancellationToken ct)
    {
        BlobClient blob = blobs.GetBlobContainerClient("price-lists").GetBlobClient(blobPath);

        var sas = NewSas(blob, TimeSpan.FromMinutes(10), correlationId: blobPath);
        sas.SetPermissions(BlobSasPermissions.Read);
        sas.ContentDisposition = $"attachment; filename=\"{friendlyName}\"";            // the browser saves, not displays
        return await SignAsync(blob, sas, ct);
    }

    private BlobSasBuilder NewSas(BlobClient blob, TimeSpan lifetime, string correlationId)
    {
        DateTimeOffset now = clock.GetUtcNow();
        return new BlobSasBuilder
        {
            BlobContainerName = blob.BlobContainerName,
            BlobName = blob.Name,
            Resource = "b",                                // one blob
            StartsOn = now.AddMinutes(-5),                 // tolerate clock skew on client devices
            ExpiresOn = now + lifetime,
            Protocol = SasProtocol.Https,
            CorrelationId = correlationId                  // ties storage logs back to the issuing request (check the docs)
        };
    }

    private async Task<Uri> SignAsync(BlobClient blob, BlobSasBuilder sas, CancellationToken ct)
    {
        UserDelegationKey key = await keys.GetAsync(ct);
        return new BlobUriBuilder(blob.Uri) { Sas = sas.ToSasQueryParameters(key, blobs.AccountName) }.ToUri();
    }
}
```

> **Watch out!** The `GetUserDelegationKeyAsync` overloads and some `BlobSasBuilder` properties have changed between `Azure.Storage.Blobs` versions. Check the signatures in the version you install. The rules stay the same: one blob, the fewest permissions, short expiry, HTTPS, and a key that lives longer than every SAS it signs.

These are the upload endpoints. The supplier portal starts an upload. It renews the link if a big upload takes longer than the link lasts. It never sends the file to this API:

```csharp
// Catalogue API (minimal API): start and renew an upload
app.MapPost("/suppliers/{supplierId:guid}/catalogue-uploads", async (
        Guid supplierId, StartUploadRequest body, ClaimsPrincipal user,
        CatalogueUploads uploads, ValetKeys valet, CancellationToken ct) =>
    {
        if (!user.ManagesSupplier(supplierId)) return Results.NotFound();
        if (body.SizeBytes is <= 0 or > 2L * 1024 * 1024 * 1024)
            return Results.Problem("Catalogues must be between 1 byte and 2 GB.", statusCode: 413);
        if (!body.FileName.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
            return Results.Problem("Please upload a CSV file.", statusCode: 415);
        if (await uploads.PendingCountAsync(supplierId, ct) >= 10)
            return Results.Problem("Too many uploads in progress.", statusCode: 429);

        CatalogueUpload upload = await uploads.CreatePendingAsync(supplierId, body.SizeBytes, ct);
        Uri uploadUrl = await valet.ForCatalogueUploadAsync(upload, ct);
        return Results.Ok(new { upload.UploadId, uploadUrl, expiresInSeconds = 1800 });
    })
    .RequireAuthorization("supplier");

app.MapPost("/suppliers/{supplierId:guid}/catalogue-uploads/{uploadId:guid}/renew", async (
        Guid supplierId, Guid uploadId, ClaimsPrincipal user,
        CatalogueUploads uploads, ValetKeys valet, CancellationToken ct) =>
    {
        CatalogueUpload? upload = await uploads.FindAsync(uploadId, ct);
        if (upload is null || upload.SupplierId != supplierId || !user.ManagesSupplier(supplierId))
            return Results.NotFound();
        if (upload.Status != UploadStatus.Pending) return Results.Conflict();   // finished uploads get no new keys
        return Results.Ok(new { uploadUrl = await valet.ForCatalogueUploadAsync(upload, ct), expiresInSeconds = 1800 });
    })
    .RequireAuthorization("supplier");
```

See what is gone: no `IFormFile`, no `MaxRequestBodySize` raised to 512 MB, no sudden memory jumps. The Catalogue API's request bodies are now a few hundred bytes. Its replica count went from 14 back to 4.

**Keeping SAS URLs out of logs:**

- In **API Management**, turn off logging of response bodies for the operations that return links.
- In the browser, set `Referrer-Policy: no-referrer` on pages that show download links. Do not send link URLs to analytics.
- In client error reporting, remove query strings from Storage URLs before sending.
- In the **runbook**, keep the emergency command that revokes everything on the account. It is one command, for the day you need it:

```bash
# Emergency only: invalidates EVERY outstanding user delegation SAS on the account,
# including honest uploads in progress. Clients must request new links afterwards.
az storage account revoke-delegation-keys --name stnexusuploads --resource-group rg-catalogue
```

**Scan for malware before anything trusts the file.** Defender for Storage can scan blobs when they are uploaded. It records the result on the blob (as an index tag) and as an event (check the current feature names and event options).

In year 3, the claim-check Function only checks the size and the upload record. After the security audit in [Chapter 12](#dp-ops-security), the trigger moves from `BlobCreated` to the **scan-result** event. So nothing unscanned is ever announced. The import worker also checks the scan tag again before it opens the file.

## How these patterns combine

"Which of the three do we take?" Vikram asks.

"All of them, one after the other," Rahul says. "The file comes in, the work is done, the answer goes out."

That makes one pipeline (a chain of steps):

- The valet key gets the big file into Storage.
- The claim check carries a reference to it through the broker.
- Asynchronous request-reply lets a slow job report back, while nobody holds a connection open.

```mermaid
flowchart LR
    SUP["Supplier portal"] -->|"1 ask for an upload link"| CAPI["Catalogue API<br/>Container Apps"]
    SUP -->|"2 upload directly"| BLOB["Blob Storage<br/>incoming"]
    BLOB -->|"3 BlobCreated"| EG["Event Grid"]
    EG --> FN["Azure Functions<br/>validate and announce"]
    FN -->|"4 claim-check ticket"| SB["Service Bus<br/>catalogue-imports"]
    SB --> WRK["Import worker<br/>Container Apps"]
    WRK -.->|"5 read by reference"| BLOB
    WRK --> SQL["Azure SQL Database"]
    BUY["Mary's analyst"] -->|"6 POST, 202, poll"| APIM["Azure API Management"]
    APIM --> DUR["Azure Functions<br/>Durable price lists"]
    DUR --> PL["Blob Storage<br/>price-lists"]
    DUR -.->|"7 ready nudge"| WPS["Web PubSub"]
    BUY -->|"8 download with a valet key"| PL
```

**Pairs of patterns, and what each pair gives you:**

| Combination | What it achieves |
|---|---|
| **Valet key + claim check** | Large inputs come in without touching app servers. Then they travel through the broker as a reference. |
| **Asynchronous request-reply + valet key** | Large outputs go out without touching app servers: the result endpoint gives a short download link |
| **Asynchronous request-reply + claim check** | Inside a Durable orchestration, activities return blob paths, so history stays small |
| **Claim check + transactional outbox** | For when the ticket must be saved together with a database change ([Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write)) |
| **All three + Chapter 9's resilience** | The worker's Storage and SQL calls, and the facade's calls to the orchestration client, have timeouts and limited retries. Durable activity retries and Polly retries must not both wrap the same call. |
| **Valet key + gatekeeper and quarantine** ([Chapter 12](#dp-ops-security)) | Untrusted files arrive in a separate account and are scanned. Only clean files are announced. |
| **Valet key + static content hosting** ([Chapter 5](#dp-sharding-index-static)) | **Public** product images go through Front Door's cache. **Private** price lists never do. Each user gets their own SAS link. |
| **Asynchronous request-reply + gateway** ([Chapter 7](#dp-gateway-bff)) | API Management checks tokens, limits how often status is polled and hides the Function app |
| **Durable orchestration + saga** ([Chapter 3](#dp-saga)) | The same engine can run compensations (undo steps) when a long job's steps change things |

The three patterns share a small set of data. It is worth drawing clearly:

```mermaid
erDiagram
    SUPPLIER ||--o{ CATALOGUE_UPLOAD : starts
    CATALOGUE_UPLOAD ||--|| PAYLOAD_BLOB : "points to"
    CATALOGUE_UPLOAD ||--o| IMPORT_TICKET : "announced by"
    BUYER ||--o{ PRICE_LIST_JOB : requests
    PRICE_LIST_JOB ||--o| RESULT_BLOB : produces
    CATALOGUE_UPLOAD {
        guid uploadId PK
        guid supplierId FK
        long declaredSizeBytes
        string status
        datetime createdAt
    }
    PAYLOAD_BLOB {
        string blobName PK
        string versionId
        string importStatusTag
    }
    IMPORT_TICKET {
        string messageId PK
        string blobName FK
        string versionId
        datetime claimableUntil
    }
    PRICE_LIST_JOB {
        string jobId PK
        string buyerId FK
        string runtimeStatus
        int percent
    }
    RESULT_BLOB {
        string blobPath PK
        datetime expiresAt
    }
```

Here is the Friday of Mary's analyst, before and after:

```mermaid
journey
    title Getting the quarterly contract price list
    section Before
      Click download price list: 3: Analyst
      Watch a spinner for 60 seconds: 1: Analyst
      See a gateway timeout and click again: 1: Analyst
      Email Divya for help: 1: Analyst
    section After
      Click request price list: 4: Analyst
      See progress, pricing SKUs 40 percent: 4: Analyst
      Get a ready notification in the browser: 5: Analyst
      Download the workbook directly: 5: Analyst
```

The next Friday, the price list took the same 4 minutes to build. Nobody noticed, because nobody was waiting on an open connection for it.

## Production guardrails

Before the next big supplier starts, Rahul opens this list. One question stands behind most of the boxes: what happens to the file when nobody looks?

- [ ] No endpoint accepts large request bodies. Uploads go straight to Blob Storage with a valet key, and `MaxRequestBodySize` stays at its default or lower.
- [ ] Every SAS is a **user delegation SAS** for **one blob**, with the fewest permissions and **HTTPS only**. It has a short expiry, and a key that lives longer than it. Shared-key access is **disabled** on the account.
- [ ] Signing identities have data roles only for the **containers they sign for**. Uploads and downloads use **separate** identities.
- [ ] SAS URLs never appear in logs, analytics, claim-check tickets or emails. A revocation runbook exists and the team has practised it.
- [ ] The backend checks every upload before any processing: size against the declared size, format, upload record, and **malware scan result**.
- [ ] Claim-check tickets carry a checked **reference** (container, name, version), never a secret. Consumers refuse references outside their expected path.
- [ ] Blobs are written **before** tickets are sent. Tickets use message IDs that are always the same for the same upload, with **duplicate detection** on.
- [ ] Unprocessed payloads are kept **longer** than ticket TTL + dead-letter review time + replay window. Lifecycle rules use tags and never overlap. A reconciliation job finds orphans with no tag.
- [ ] Long-running consumers stream payloads, save checkpoints, and keep renewing locks for longer than their slowest job.
- [ ] Every asynchronous job has an ID made from an **idempotency key**, its own deadline, and a keep-time with cleanup.
- [ ] Status endpoints check **ownership** on every request, are cheap point reads, send `Retry-After`, and are rate-limited per caller at the gateway.
- [ ] Polling is always available. Push messages and webhooks are only hints, never the only way to get a result. Webhooks are signed, retried, and sent only to allow-listed URLs.
- [ ] Durable activities pass **references**, not large payloads. Orchestration history is deleted on a schedule.

## War stories

A cellar full of files, a link that lived too long, and a very impatient script. Nobody in these stories was an attacker.

> **Production war story: the orphan farm (a pile of forgotten files).** In the first year of claim checks, nobody wrote lifecycle rules: "we will clean up later". Every catalogue import stayed forever. So did every new upload after a validation error, and every test upload from staging that pointed at production storage.
>
> Seema found it in a cost review: **38 TB** of CSV files. 90% of them were never read again after the import finished. Some were supplier price files that nobody had a reason to keep.
>
> **Fix:** add lifecycle rules based on tags (imported, pending, rejected) and a nightly reconciliation for blobs with no tag. Agree a keep-time with Seema (13 months for imported originals, because of price disputes). Each environment also got its own storage account.

> **Production war story: the link in the support ticket.** Price-list download links once lasted **7 days** "so buyers could come back to them". This was before the valet keys were made stricter. A buyer's analyst pasted one into a ticket on a public support forum. They asked why the file would not open in their spreadsheet tool. For the rest of the week, anyone reading the thread could see that buyer's contract prices.
>
> The only fast fix was to revoke every user delegation key on the account. That also broke every supplier upload in progress that afternoon.
>
> **Fix:** 10-minute download links, created on each click. A separate account and signing identity for downloads. The correlation ID on every SAS, so storage logs show exactly which link was used. A support process that never asks for links.

> **Production war story: the poll storm (a flood of status calls).** A buyer's integration team wrote a script. It asked for a price list and then polled the status URL **in a tight loop** with no delay, ignoring `Retry-After`. Forty of their scheduled jobs started at 06:00 on the same Monday.
>
> The status endpoint got about 3,000 requests per second for six minutes, all answering "Running". It survived only because each status call was one point read.
>
> **Fix:** the per-buyer `rate-limit-by-key` policy in API Management. Bad loops now get `429` with `Retry-After`, and other buyers are not affected. The team also published a sample client that follows the header. Buyers' systems got signed webhooks, so they do not need to poll at all.

## Interview corner

Practise these interview questions before you read the answers.

1. **What problem does the claim-check pattern solve, and what new problems does it create?** Some payloads are too large (or too sensitive) for the broker. The pattern moves them into Blob Storage and sends a small reference instead. There are new problems. Two systems must stay consistent (orphans and dangling references). The payload must be kept longer than every copy of the message. The reference must be checked (the confused deputy). No single consumer owns the cleanup. More in the [junior and mid-level bank](#dp-interview-junior).
2. **Design an API for a job that takes 4 minutes.** `POST` returns `202 Accepted` with `Location` and `Retry-After`. The job ID comes from an idempotency key. The status endpoint is a cheap read that checks the owner and returns progress, then `303 See Other` to the result. Failures are `200` with a failed state. Push or webhooks are optional hints. Results expire. Durable Functions can be the engine, behind a facade. See the [senior bank](#dp-interview-senior).
3. **How do you let users upload 200 MB files without them passing through your API?** Use a valet key. The API checks the user is allowed, chooses the blob name and signs a user delegation SAS for that one blob (create and write, HTTPS, 30 minutes). The client uploads blocks directly. Event Grid tells the backend on commit. The backend checks size, format and malware scan before processing.
4. **A SAS URL leaked. What can you do?** If it is short, let it expire (the main defence). Move or delete the blob. Remove the signing identity's data role. As a last resort, revoke all user delegation keys on the account, and accept that every current user delegation SAS stops working. Stored access policies do not help with user delegation SAS. The trade-offs are in the [principal bank](#dp-interview-principal).
5. **When would you not use a claim check?** When the payload is small. When you only sometimes have messages of a few megabytes, and Premium's large-message support easily covers them (check the limits). When the data is already in a system of record and an ID is enough. On paths where speed is critical and one more network trip matters.

## Key takeaways

- **Keep the fast paths small.** Messages carry references, HTTP requests carry what you want done, and Storage carries the data.
- **With a claim check, the responsibility moves with the payload.** The blob needs an owner, a lifetime longer than every copy of the ticket, and cleanup by tag and age.
- **Write the blob first, then the ticket** (or let the finished blob be the event). Use message IDs that are always the same for the same item, with duplicate detection.
- **References are instructions:** put no secrets inside, check them against the expected path, and fix the version.
- **Asynchronous request-reply is a contract.** Return `202` with `Location` and `Retry-After`. Offer a cheap status endpoint that checks the owner. Return `303` to the result and show failures as states. Make job creation safe to repeat, and add expiry.
- **Polling is the source of truth.** Push and webhooks are extra hints.
- **Put a facade in front of Durable Functions' built-in HTTP API** for external callers, and keep activity outputs small with claim checks.
- **A valet key is one blob, the fewest permissions, a few minutes, HTTPS.** A managed identity signs it. That identity's own roles limit what the SAS can do.
- **Short expiry is the real way to revoke.** Revoking keys for the whole account is a last resort, and it breaks honest clients too.
- **Storage enforces access. Your backend still has to check trust:** size, format and malware scanning happen after every upload.

## Check your knowledge

**1. Which should you write first, the blob or the message that points to it?**

<details><summary>Show answer</summary>

Write the blob first, then the message. Otherwise the receiver may look for data that isn't there yet.

</details>

**2. What should an API return when it accepts a long job?**

<details><summary>Show answer</summary>

`202` with `Location` and `Retry-After`. The client then checks the status endpoint.

</details>

**3. Storage allowed the upload. Is the file now safe to use?**

<details><summary>Show answer</summary>

No. Storage only enforces access. Your backend must still check size and format, and scan for malware.

</details>

## Next steps

- [Gatekeeper, federated identity, health endpoints and external configuration](#dp-ops-security)
- [Circuit breaker, bulkhead, timeout and retry with jitter](#dp-resilience)

## Sources

- Microsoft Azure Architecture Center, *Cloud design patterns*: [learn.microsoft.com/azure/architecture/patterns](https://learn.microsoft.com/azure/architecture/patterns/), including the *Claim Check*, *Asynchronous Request-Reply* and *Valet Key* pattern pages.
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns* (Addison-Wesley), the Claim Check pattern: [enterpriseintegrationpatterns.com](https://www.enterpriseintegrationpatterns.com/).
- Microsoft Learn, *Azure Service Bus quotas and limits* and *Service Bus Premium messaging* (large message support): [learn.microsoft.com/azure/service-bus-messaging](https://learn.microsoft.com/azure/service-bus-messaging/).
- Microsoft Learn, *Create a user delegation SAS* and *Grant limited access with shared access signatures*: [learn.microsoft.com/rest/api/storageservices](https://learn.microsoft.com/rest/api/storageservices/) and [learn.microsoft.com/azure/storage](https://learn.microsoft.com/azure/storage/).
- Microsoft Learn, *Blob Storage lifecycle management* and *Blob index tags*: [learn.microsoft.com/azure/storage/blobs](https://learn.microsoft.com/azure/storage/blobs/).
- Microsoft Learn, *Reacting to Blob Storage events* (Event Grid): [learn.microsoft.com/azure/event-grid](https://learn.microsoft.com/azure/event-grid/).
- Microsoft Learn, *Durable Functions HTTP features*, *Durable Functions overview* (isolated worker) and *Durable Task Scheduler*: [learn.microsoft.com/azure/azure-functions/durable](https://learn.microsoft.com/azure/durable-task/durable-functions/durable-functions-overview).
- Microsoft Learn, *Azure Web PubSub* documentation: [learn.microsoft.com/azure/azure-web-pubsub](https://learn.microsoft.com/azure/azure-web-pubsub/).
- Microsoft Learn, *Microsoft Defender for Storage* (malware scanning): [learn.microsoft.com/azure/defender-for-cloud](https://learn.microsoft.com/azure/defender-for-cloud/).
- Microsoft Learn, *API Management policy reference* (`rate-limit-by-key`): [learn.microsoft.com/azure/api-management](https://learn.microsoft.com/azure/api-management/).
- IETF, RFC 9110 *HTTP Semantics* (`202 Accepted`, `303 See Other`, `Retry-After`): [rfc-editor.org/rfc/rfc9110](https://www.rfc-editor.org/rfc/rfc9110).
- Chris Richardson, *Microservices Patterns* (Manning) and [microservices.io](https://microservices.io/).
