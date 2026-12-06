---
title: Chapter 10 · Claim check, asynchronous request-reply and valet key
track: Design Patterns
date: 2026-12-02
summary: When a 200 MB supplier catalogue breaks Service Bus, a 4-minute price list times out over HTTP and every upload squeezes through the API servers, NexusCommerce learns claim check, asynchronous request-reply and valet key, with their boundaries and an Azure build using user delegation SAS, Event Grid, Service Bus, Durable Functions and Web PubSub.
---

## In short

Big things and slow things don't belong inside messages or HTTP requests. **Claim check** puts the big payload in Blob Storage and sends a small ticket that points to it. **Asynchronous request-reply** accepts a slow job, hands back a status address, and answers later. **Valet key** gives a client a narrow, short-lived key to Storage, so the bytes never pass through your servers. Three patterns, one idea: keep the fast lanes small, and move the heavy and slow work to places built for it.

> **Related tracks:** [Azure Services Field Guide: Ch 3 · Storage accounts and managed disks](#azs-storage); [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration).

## The architectural crisis

### Year 3, supplier onboarding week

Lavanya Kamath's goal for the quarter is ambitious: onboard **120 new suppliers**, including several national distributors. Every supplier starts the same way: they upload their full catalogue as a CSV file with SKUs, pack sizes, list prices, volume tiers, barcodes and image links.

The catalogue import was built in year 2 by Nakul Sood and Ritesh Dutta, and it worked well for two years:

1. The supplier portal posts the CSV to `POST /suppliers/{id}/catalogue` on the **Catalogue API**, which runs on Azure Container Apps and also serves catalogue search for buyers.
2. The API reads the whole file into memory, wraps it in a JSON envelope (base64, so about a third bigger) and sends it as **one Service Bus message** to the `catalogue-imports` queue. The namespace is Premium (chosen in year 2 for private networking), and large message support had been raised on that queue after a 1.4 MB catalogue once failed.
3. A worker deserialises the message and upserts the rows.

Prerna's paint catalogue is 900 lines and 140 KB. It has never caused a problem.

### Tuesday, 08:30: the 200 MB catalogue

**08:30.** A national tools distributor uploads its catalogue: **1.1 million rows, 200 MB**.

**08:31.** The upload is accepted. Kestrel's default request-body limit (about 30 MB) would have refused it, but Ritesh had raised the limit to 512 MB last quarter "temporarily", for a 40 MB file.

**08:33.** The API holds the upload in memory, then a base64 copy, then the JSON envelope. Transient memory passes **900 MB**, and the pod's 1 GiB limit kills it. The supplier's browser retries the upload twice. Two more pods die. Buyers searching the catalogue on those pods see `502` errors.

**08:47.** Charu Bedi raises the pod memory to 4 GiB as a stopgap. This time the upload survives the API, and the send fails instead:

```text
Azure.Messaging.ServiceBus.ServiceBusException: The received message (size 279,620,412 bytes)
exceeds the limit allowed by the entity. (MessageSizeExceeded)
```

The envelope is about 267 MB. Even Premium's large-message ceiling is far below that (check the current limits per tier: Standard allows far less than Premium).

**09:15.** Nakul proposes splitting the file into 90 MB chunks, sending them as a session and reassembling them on the other side.

"We'd be building a file transfer protocol on top of a message broker," Vaibhav Kulshreshtha, the CTO, says. "The broker is the post office. We don't post the warehouse."

### 11:00: the 4-minute price list

**11:00.** Trisha's procurement team needs their quarterly contract price list: **180,000 SKUs**, each priced through Trisha's contract tiers and current promotions by the pricing engine from [Chapter 1](#dp-layered-hexagonal-clean), with tax lines from TaxCalc. The endpoint `GET /buyers/{id}/price-list.xlsx` builds the spreadsheet **synchronously**. It takes about **4 minutes**.

**11:01.** Azure Front Door's origin response timeout (the team had left it at the default, 60 seconds; check the current default) gives up and returns `504`. The Catalogue API doesn't notice and keeps building the spreadsheet for nobody: the **zombie work** from [Chapter 9](#dp-resilience).

**11:04.** Trisha's analyst clicks "Download" three more times. Four identical price lists are now being generated at once. Catalogue API CPU sits at 95%.

**11:20.** Trisha emails Lavanya: "We need the price list by Friday for our planogram reset. The download keeps failing."

### 14:00: the bandwidth bill

Himani Ranade, the CFO, has a different question. Every catalogue upload, every product image batch and every price-list download flows **through the API pods**: in from the internet, through TLS termination, through application memory, and out again to Storage or to the buyer. The Catalogue API has scaled to 14 replicas, and most of them are moving bytes, not running business logic.

"Are we paying compute prices to be a very expensive network cable?" Himani asks. Nobody argues.

```mermaid
timeline
    title Year 3, supplier onboarding week, Tuesday
    08.30 : A tools distributor uploads a 200 MB catalogue
    08.33 : API pods run out of memory and buyers see 502s
    08.47 : Memory raised and Service Bus rejects the message as too large
    09.15 : Chunking the file over sessions is proposed and rejected
    11.00 : Trisha's 4-minute price list starts
    11.01 : Front Door times out but the server keeps working
    11.04 : Repeated clicks run four identical price lists at once
    14.00 : Himani asks why compute is moving bytes
```

Here is the design that failed, with every heavy thing squeezed through the narrowest pipes:

```mermaid
flowchart LR
    SUP["Supplier portal"] -->|"200 MB CSV upload"| API["Catalogue API<br/>Container Apps"]
    API -->|"267 MB message"| SB["Service Bus<br/>catalogue-imports"]
    SB --> WRK["Import worker"]
    WRK --> SQL["Azure SQL Database"]
    BUY["Trisha's analyst"] -->|"wait 4 minutes"| FD["Azure Front Door<br/>60 s origin timeout"]
    FD --> API
    API -->|"price list bytes out"| FD
    API -.->|"memory, CPU and bandwidth"| BILL["14 replicas<br/>moving bytes"]
```

### Three questions on the whiteboard

Vaibhav wrote three questions, one per failure:

| Question | Pattern |
|---|---|
| How do we move a 200 MB payload through a broker built for small messages? | **Claim Check** |
| How do we answer a request that takes 4 minutes, when every layer times out in 60 seconds? | **Asynchronous Request-Reply** |
| How do we keep the bytes off our servers without handing out the storage account? | **Valet Key** |

> **Boundary check:** none of these patterns makes the work smaller. They move the bytes and the waiting to services designed for them, and that only helps if you also own what happens there: lifetimes, access and cleanup.

## Pattern: Claim Check

### The core mechanics

**In plain English:** don't send the big thing through the message channel. Store it somewhere built for big things, and send a small message that says where it is and how to check it's the right thing. The receiver uses the message to fetch the payload itself.

**The everyday analogy:** a courier arrives with a sofa that won't fit through your letterbox. They don't try. They leave a **collection card**: "Your parcel is at the depot, reference 4471. Bring photo ID." The card is the message. The depot is Blob Storage. "Bring photo ID" is the important part: the card doesn't contain the key to the depot, you prove who you are when you collect.

The pattern is older than the cloud: Gregor Hohpe and Bobby Woolf named it in *Enterprise Integration Patterns*. Azure's version uses Blob Storage for the payload and Service Bus for the ticket.

**The algorithm, in plain words:**

1. **Store** the payload in Blob Storage under a unique, immutable name that the system chooses, such as `incoming/catalogues/{supplierId}/{uploadId}.csv`.
2. **Record** what you'll need to verify it later: size, the blob's **version ID** or ETag, and optionally a SHA-256 hash.
3. **Send a small ticket**: the blob's container and name (never a key), the version, size, content type, schema version, a correlation ID, and a "claimable until" time.
4. The consumer **validates the reference** before using it: right storage account, right container, right prefix for this supplier.
5. The consumer **fetches with its own identity** (a managed identity with read access to that container), pinned to the announced version.
6. The consumer **streams** the payload and processes it, then settles the message only after the work succeeds.
7. The consumer **marks** the payload (a blob index tag such as `import-status=imported`).
8. **Lifecycle rules** delete or archive payloads by tag and age, with retention longer than the message could ever live.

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

> 🔗 **Deep dive:** The basic claim check on Service Bus, with a sender example, is already covered in [Messaging · Ch 4 · Azure Service Bus — Big messages: the claim-check pattern](#messaging-service-bus/h-big-messages-the-claim-check-pattern) and [9. Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check). This chapter focuses on what that page leaves open: the payload's lifecycle, consistency between blob and message, and the security of the reference.

#### Three ways to decide when to use the claim check

| Variant | How it works | When it fits |
|---|---|---|
| **Always** | Every message of this type carries a reference | Catalogue imports: every file is potentially large |
| **Conditional** | Inline the payload if it's under a threshold (say 64 KB); otherwise use a claim check | Mixed sizes, where most messages are small and latency matters |
| **Library-provided** | A messaging library stores and fetches payloads for you transparently | Many message types; check the library's support and licence terms first |

NexusCommerce chose **always** for catalogues. A conditional design means every consumer needs both code paths and both test suites, and the saving is small when the receiver usually needs the file anyway.

#### The payload has a lifecycle of its own

The moment a payload leaves the message, it needs its own owner, lifetime and cleanup. The message broker used to handle all three, through TTL and settlement. Now nobody does unless you design it:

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

**The retention rule that matters most:** an unprocessed payload must outlive every copy of its ticket. That includes the message's time to live, the time it might sit in the dead-letter queue before someone triages it, and the replay window after a fix.

```text
Ticket TTL on the queue              7 days
Dead-letter triage target           14 days
Replay window after a fix            7 days
Minimum retention for unprocessed   28 days  -> NexusCommerce uses 30
```

If the payload is deleted first, a replayed ticket points at nothing, and a perfectly good fix turns into a `404`.

#### Consistency between the blob and the message

Two systems are involved, so there are two writes, and either can fail. The order of the writes decides which failure you get:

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

- **Blob first, ticket second.** The worst case is an **orphan**: a stored payload nobody was told about. It's harmless and a sweep removes it.
- **Ticket first** gives you a **dangling reference**: a consumer that fails on a payload that doesn't exist yet, or never will. Never do it.
- If the ticket must be sent **atomically with a database change** (say, "upload accepted" in the supplier record), use the transactional outbox: write the blob, then commit the record and the outbox row together.
- Even better, **let the blob commit be the event.** When the supplier finishes uploading, Storage raises `BlobCreated` through Event Grid. There's no producer-side dual write at all, which is exactly the design below.

> 🔗 **Deep dive:** Why two writes can't be made atomic, and how the outbox fixes it, is covered in [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write).

#### The reference is an instruction: secure it

A claim-check ticket tells a privileged consumer "go and read this". Treat it like any other instruction from outside your trust boundary:

1. **No secrets in tickets.** For internal consumers, never put a SAS token in the message. A ticket can sit in a dead-letter queue for weeks, get copied into tooling and support tickets, and be read by anyone with peek rights. The consumer reads with its **own** managed identity.
2. **Validate the reference.** The import worker has read access to every supplier's uploads. A buggy or forged ticket pointing at another supplier's file would make it a **confused deputy**: a privileged component tricked into acting for someone who lacks the privilege. The worker checks that the blob is in the expected account, container and `catalogues/{supplierId}/` prefix, and that the supplier in the path matches the supplier in the ticket and the upload record.
3. **Pin the content.** Read the **version** the ticket announced (blob versioning on), not whatever is at that name now. If someone overwrites the blob between announcement and processing, you still import what was announced.
4. **Keep sensitive data out of the broker.** A side benefit: price lists and catalogues stay in Storage with their own access rules, retention and encryption, instead of being copied into message bodies, dead-letter queues and logs.
5. **For external consumers**, generate a short-lived read-only valet key at the moment you deliver, rather than storing one in a message.

> **Watch out!** "We'll just put the SAS URL in the message, it's simpler" is the most common claim-check shortcut. The SAS then lives as long as the message, the dead-letter queue and every log that captured it. If a consumer can have a managed identity, give it one.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Payloads larger than the broker allows, or large compared to the typical message (they slow sends, locks and dead-lettering). Fan-out where only some subscribers need the payload. Payloads that need different access rules or retention from the message. Messages that pass through systems that log or inspect them. |
| **When NOT to use it** | Small payloads: under tens of kilobytes, just send them. Occasional messages of a few megabytes with one consumer, where Service Bus Premium's large-message support is simpler (check the current limits). Data that already lives in a system of record: send the **ID** and let the consumer query it, which is event notification, not a claim check. Latency-critical paths where an extra storage round trip matters. |
| **Hard boundaries** | Orphaned payloads. Retention mismatches that break replays. Storage becomes a dependency of every consumer, so it needs the resilience pipeline from [Chapter 9](#dp-resilience). Cleanup with many subscribers: no single consumer knows when "everyone" has finished. |

**Over-engineering traps:**

- **Claim-checking everything**, including 2 KB events, "for consistency". You double the moving parts for no benefit.
- **Deleting the blob in the consumer** as soon as it's processed. With a topic and three subscriptions, the first subscriber deletes the payload the other two still need. Let lifecycle rules delete by tag and age.
- **Building chunking and reassembly** on the broker instead. That's a file-transfer protocol, and Storage already is one.

**Trade-offs and costs:**

- One extra round trip and two services to monitor instead of one.
- Storage transactions and capacity, which lifecycle rules and tiering keep small.
- Two kinds of "missing": a missing message (orphan) and a missing payload (dangling). Both need detection.

> **Boundary check:** a claim check moves the payload, not the responsibility. The blob needs an owner, a lifetime and access rules, exactly as the message did.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **The "message"** | A method call or an in-memory job, such as an item in a `Channel` | A Service Bus message |
| **The "payload"** | A `Stream` or a temporary file path | A blob reference |
| **Size limit** | Memory and disk | The broker's message limit |
| **Cleanup** | Delete the temp file in a `finally` block | Lifecycle rules by tag and age, plus a sweep |
| **What breaks on scale-out** | A temp file on one machine's disk is invisible to the other instances | Nothing: every instance reads the same storage |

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

The year-1 monolith did the left-hand version, and it worked until the second replica appeared. Then an upload landed on one machine's disk and the background job ran on the other. The claim check is what that design becomes once more than one machine is involved.

### Azure and C# implementation

**The plan, in plain words:**

1. The supplier uploads **directly** to an `incoming` container using a valet key (next patterns). The bytes never touch the Catalogue API.
2. When the upload commits, **Event Grid** raises `BlobCreated` for `incoming/catalogues/`, filtered to final commits.
3. An **Azure Function** (.NET 10 isolated worker) validates the event against the upload record, checks the size, tags the blob `pending`, and sends a **claim-check ticket** to the `catalogue-imports` queue, with the upload ID as the message ID so **duplicate detection** absorbs repeated events.
4. An **import worker** on Container Apps receives the ticket, validates the reference, streams the pinned version of the CSV, bulk-inserts in batches with a checkpoint, merges, tags the blob `imported`, and completes the message.
5. **Lifecycle rules** archive imported originals and delete pending, rejected and orphaned ones on schedule. A nightly **reconciliation** job catches anything the rules can't see.

The ticket itself is a few hundred bytes:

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

The Event Grid subscription sends only final commits under the catalogue prefix to the Function, and dead-letters undeliverable events to a container the reconciliation job reads:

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

> 🔗 **Deep dive:** Event Grid's role as "the doorbell" is covered in [Services · Ch 6 · Messaging and events — Event Grid: the doorbell](#services-messaging/h-event-grid-the-doorbell), and routing blob events straight to a queue (the lighter option, when you don't need validation in between) in [System Design · Ch 10 · Blobs, search and data pipelines — Routing blob events to a queue](#sd-data-pipelines/h-routing-blob-events-to-a-queue).

The Function that turns a committed blob into a ticket:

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

> **Watch out!** Setting blob index tags needs the tags permission, which not every "data" role includes. Check which built-in role grants tag read and write in the current docs, and give the Function exactly that on the `incoming` container. Event Grid delivers **at least once**, which is why the message ID is the upload ID: the queue's duplicate detection absorbs the repeat.

> 🔗 **Deep dive:** How duplicate detection works, and its time window, is covered in [Messaging · Ch 4 · Azure Service Bus — Duplicate detection: a bouncer with a short memory](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory).

The queue that carries the tickets is now ordinary: small messages, duplicate detection on, and a TTL that the blob retention is designed around:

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

The import worker streams the file. Memory use stays flat whether the CSV is 140 KB or 2 GB:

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

The staging import is where "200 MB" stops being scary. It reads rows one at a time, writes them in batches of 5,000, and saves a checkpoint with each batch, so a redelivered ticket resumes instead of starting again:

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

> 🔗 **Deep dive:** Why lock renewal and prefetch matter for long-running handlers is covered in [Messaging · Ch 4 · Azure Service Bus — 5. Locks, renewal and prefetch: the sale-day fix](#messaging-service-bus/h-5-locks-renewal-and-prefetch-the-sale-day-fix). If a single import ever takes longer than you're comfortable renewing a lock for, hand it to a Durable Functions orchestration instead and complete the ticket as soon as the orchestration is scheduled.

Finally, the lifecycle rules, driven by the index tags the Function and worker set. Each rule matches exactly one tag value, so no blob matches two rules:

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

Originals are kept for about 13 months because Himani wants supplier price disputes to be answerable from the file the supplier actually sent. A blob with **no tag at all** (a commit whose Event Grid delivery was dead-lettered) matches none of the rules, so the nightly reconciliation job lists untagged blobs older than two days, replays their events or deletes them, and raises an alert either way.

> **Watch out!** Lifecycle management runs in the background, roughly daily, not the moment a blob qualifies. Check the docs for how overlapping rules are resolved; making the rules mutually exclusive, as above, means you never have to find out the hard way.

> 🔗 **Deep dive:** Storage tiers, minimum retention periods and a basic lifecycle rule are covered in [System Design · Ch 10 · Blobs, search and data pipelines — A lifecycle rule](#sd-data-pipelines/h-a-lifecycle-rule).

## Pattern: Asynchronous Request-Reply

### The core mechanics

**In plain English:** when a request takes longer than anyone should hold a connection open, split it in two. The first exchange says "I've accepted your job; here's where to check on it." Later exchanges ask "is it done yet?" and eventually get "yes, here's your result." The work happens in the background, on infrastructure built for long jobs, and no HTTP connection waits for it.

**The everyday analogy:** a busy food hall. You order a stone-baked pizza that takes twelve minutes, and instead of standing at the counter holding the cook's attention, you get an order number and a **buzzer**. Now you have three ways to find out it's ready:

- **Look at the screen** of ready numbers every so often (**polling**).
- **Wait for the buzzer** to vibrate (**push notification**).
- **Leave your phone number** for a text (**callback** or **webhook**).

Whichever you choose, the counter only ever answers short questions, and the oven does the slow part.

**The HTTP algorithm, in plain words:**

1. The client sends `POST /buyers/{buyerId}/price-lists`, with an `Idempotency-Key` header.
2. The API authenticates, validates and authorises the request, then **starts the job** with an ID derived from the idempotency key, so a repeated `POST` finds the existing job instead of starting a second one.
3. The API answers at once with **`202 Accepted`**, a **`Location`** header pointing at the status resource (`/price-list-jobs/{jobId}`), a **`Retry-After`** header (seconds to wait before asking), and a small body with the job ID.
4. The client waits as long as `Retry-After` says, then sends `GET /price-list-jobs/{jobId}`.
5. While the job runs, the status endpoint answers **`200 OK`** with the state and progress ("Applying promotions, 40%"), plus a fresh `Retry-After`. It reads a status record; it never does the work.
6. When the job succeeds, the status endpoint answers **`303 See Other`** with a `Location` pointing at the result (`/price-lists/{jobId}`). Some APIs return `200` with a result link instead; pick one and document it.
7. When the job fails, the status endpoint still answers **`200 OK`**, with `status: "Failed"` and a reason. The status request succeeded; the job didn't.
8. The client may **cancel** (`DELETE /price-list-jobs/{jobId}`). After a retention period, status and results **expire** and the endpoint answers `404` or `410 Gone`.

```mermaid
sequenceDiagram
    participant A as Analyst's browser
    participant API as Pricing API
    participant O as Durable orchestration
    participant BS as Blob Storage
    A->>API: POST price-lists with Idempotency-Key
    API->>O: Start job pl-trisha-7f3a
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

The job moves through a small, explicit set of states. Writing them down early saves arguments later about what "done" means:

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
| **Polling** | `GET` the status URL, honouring `Retry-After` | Every client, including scripts and partners behind firewalls | Wasted requests; poll storms if clients ignore `Retry-After` |
| **Callback (webhook)** | The server `POST`s to a URL the client registered | Server-to-server integrations, such as a buyer's ERP | The server now makes outbound calls: retries, signing, SSRF protection, receivers that must be idempotent |
| **Push (Web PubSub or SignalR)** | A message over an open WebSocket | Browser and mobile apps where a human is waiting | A connection per user; best-effort delivery; needs a negotiate endpoint |
| **Email or in-app notification** | A human gets a message | Jobs that take hours | Slow; not machine-readable |

NexusCommerce's rule: **polling is always available and is the source of truth.** Push and callbacks are optimisations on top. A push message only says "job X changed, go and look"; it never carries the result or a download link, so a lost or duplicated push can't cause harm.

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

Durable Functions has this pattern built in. An HTTP-triggered starter schedules an orchestration and calls `CreateCheckStatusResponseAsync`, which returns `202 Accepted` with a `Location` header and a JSON body of management URLs: query status, raise an event, terminate, purge history. The built-in status endpoint answers `202` while the orchestration is running and `200` with the output when it completes (check the docs for the exact codes for failed and terminated instances in your version).

It's a superb tool for internal callers and operators. NexusCommerce doesn't hand those URLs to buyers, though, for three reasons:

1. The management URLs carry the Durable extension's **system key** in the query string. Anyone holding them can query, raise events on or **terminate** the orchestration.
2. The built-in status payload exposes internal details (inputs, outputs, history options) that aren't a public contract.
3. Buyers need **per-job authorisation**: Trisha's staff can see Trisha's price lists, and nobody else's.

So buyers get a thin **facade**: three small functions that translate between the public contract (`202`, status, `303`, result) and the orchestration.

> 🔗 **Deep dive:** Durable Functions orchestrations, activities and replay are covered in [Services · Ch 5 · Idempotency, retries and sagas — Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions). Here we only use it as the engine behind an asynchronous request-reply API.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Work that takes longer than a few seconds, or unpredictably long. Any path behind infrastructure with request timeouts (Front Door, API Management, ingress). Clients on unreliable networks. Results too large to return inline. Work you want to level through a queue. |
| **When NOT to use it** | Fast operations: if p99 is under a second or two, a synchronous call is simpler and a better experience. Steps the caller needs immediately to continue a transaction, such as a credit check during checkout: keep them synchronous with a tight timeout, or make the whole flow a saga ([Chapter 3](#dp-saga)). Service-to-service work that's already on a broker: use a reply queue, not HTTP polling. Results that stream naturally: use streaming. |
| **Hard boundaries** | Status endpoints attract **poll storms**. Job IDs are a security boundary (**IDOR**: insecure direct object reference). A retried `POST` creates duplicate jobs without an idempotency key. Status and results need retention and purging. Push is best-effort. Webhooks turn your server into an HTTP client of untrusted URLs. |

**The boundaries that bite, in detail:**

- **Status endpoint abuse.** Two thousand buyers' browsers polling every second is 2,000 requests per second against an endpoint that answers "still running" 99% of the time. Defences: always send `Retry-After` and make the official clients honour it; rate-limit status calls per caller at the gateway; make the status read cheap (one point read, no joins, no computation); push a notification so clients don't need to poll quickly.
- **IDOR.** If job IDs are sequential and the status endpoint doesn't check ownership, `GET /price-list-jobs/1042` shows someone else's job. Use unguessable IDs **and** check that the caller owns the job on every request. Answer `404` for "not yours", so you don't confirm that the job exists.
- **Duplicates.** A double click or a retried `POST` must not start a second 4-minute job. Derive the job ID from the idempotency key, and if the job exists, return `202` for it.
- **Jobs need their own deadlines.** An asynchronous job without a timeout can run forever. Durable orchestrations can race a durable timer against the work and fail the job cleanly.
- **Webhook safety.** Validate callback URLs against an allow-list (no internal addresses, which would be server-side request forgery, SSRF), sign every callback (an HMAC over the body with a shared secret), retry with backoff, and expect receivers to see duplicates.

> **Boundary check:** asynchronous request-reply changes **how long the caller waits**, not how long the work takes. If the work could be made fast, make it fast first; a 4-minute job that could be a 2-second query is a bug wearing a pattern.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **The queue** | A `Channel` and a `BackgroundService` | Service Bus, or Durable Functions' own task hub |
| **Status store** | An in-memory dictionary | Durable orchestration state, or a jobs table |
| **What breaks** | A restart loses every job and its status. With two replicas, the status request hits the instance that doesn't know the job, unless you add sticky sessions, which is the anti-pattern that hides the bug | Nothing structural: any replica can start, run or report any job |
| **Results** | A file on local disk | A blob, fetched with a valet key |

The year-1 monolith had a "background export" feature built exactly the left-hand way. It worked on one server and failed mysteriously the day the second server was added: half the status checks returned "unknown job". The distributed version isn't more complex for its own sake; it's what "the job survives a restart and any server can answer" requires.

### Azure and C# implementation

**The plan, in plain words:**

1. A **Durable Functions** app (.NET 10 isolated worker) hosts the price-list orchestration, backed by the **Durable Task Scheduler** as a managed state store.
2. The orchestration plans pages of SKUs, prices them in parallel batches (each page's output written to Blob Storage, not returned through history), reports progress with a **custom status**, assembles the workbook, and notifies the buyer.
3. A thin HTTP **facade** (three functions behind API Management) returns `202` with `Location` and `Retry-After`, answers status with ownership checks, and redirects to the result.
4. The result endpoint returns a **valet key** for downloading the workbook directly from Blob Storage.
5. **Web PubSub** pushes a "your price list is ready" nudge to the analyst's browser.
6. API Management **rate-limits** the status endpoint per buyer, and a timer function **purges** old orchestration history.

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

> **Aha!** Look at what `PricePage` returns: a **blob path**, not 5,000 priced rows. Durable Functions serialises every activity's input and output into the orchestration's history, so returning big payloads bloats storage and slows every replay. The fix is a claim check **inside** the orchestration: write the data to Blob Storage, return the reference.

The activities, briefly. `PricePage` runs the pricing engine for one page and writes a CSV part; `AssembleWorkbook` streams the parts into one XLSX in the `price-lists` container; `NotifyBuyer` sends the Web PubSub nudge:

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

For **internal** callers, such as the account-management back office, the built-in HTTP API is enough and takes three lines:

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

For **buyers**, the facade. API Management validates the buyer's token and forwards the buyer ID in a header the Function app trusts only from the gateway:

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

The third function, `GET /price-lists/{jobId}`, performs the same ownership check and returns a **10-minute download link** built by the valet-key issuer in the next pattern.

The host configuration points Durable Functions at the Durable Task Scheduler, a managed backend for orchestration state (check the current provider type and connection settings in the docs):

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

The gateway protects the status endpoint from poll storms. Each buyer may ask about job status 30 times a minute, which is three times what a client honouring `Retry-After` needs:

```xml
<!-- APIM policy on GET /price-list-jobs/{jobId} -->
<inbound>
    <base />
    <rate-limit-by-key calls="30" renewal-period="60"
        counter-key="@(context.Request.Headers.GetValueOrDefault("Authorization","").AsJwt()?.Claims.GetValueOrDefault("buyer_id", "anonymous"))" />
</inbound>
```

> 🔗 **Deep dive:** `429` responses, `Retry-After` and telling callers they've been limited are covered in [System Design · Ch 8 · Rate limiting and fault tolerance — Telling callers they've been limited](#sd-resilience/h-telling-callers-they-ve-been-limited), and a back-of-the-envelope for status-check load in [System Design · Case 2 · Flash-sale checkout — Status checks while waiting](#sd-case-flash-sale/h-status-checks-while-waiting).

**The client side.** Here's a polling loop that honours `Retry-After`, has its own overall deadline, adds a little jitter so a crowd of clients doesn't synchronise, and treats `303` as "done". Note `AllowAutoRedirect = false`: by default `HttpClient` follows the `303` silently, and the loop would never see it.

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

**The push nudge.** The analyst's browser connects to **Azure Web PubSub** after asking the API for a short-lived client URL. When the `NotifyBuyer` activity runs, the browser receives `{ "type": "price-list-ready", "jobId": "…" }` and immediately polls the status endpoint once, which returns the `303`.

```csharp
// Pricing API (minimal API): hand the browser a short-lived Web PubSub URL for this user only
app.MapGet("/realtime/negotiate", async (ClaimsPrincipal user, WebPubSubServiceClient pubsub) =>
{
    string userId = user.FindFirst("oid")!.Value;
    Uri url = await pubsub.GetClientAccessUriAsync(expiresAfter: TimeSpan.FromMinutes(60), userId: userId);
    return Results.Ok(new { url });
}).RequireAuthorization();
```

The service client uses the API's managed identity (`new WebPubSubServiceClient(endpoint, "pricing", new DefaultAzureCredential())`), so there are no connection strings to leak.

> 🔗 **Deep dive:** Managed versus self-hosted WebSockets, and when Web PubSub fits, are compared in [System Design · Case 4 · Chat and presence — Managed vs self-managed WebSockets](#sd-case-chat/h-managed-vs-self-managed-websockets). On the browser side, polling with a refetch interval is a natural fit for server-state libraries; see [React · Ch 8 · Server state with TanStack Query](#react-server-state).

Finally, history doesn't clean itself up. A timer function purges completed, failed and terminated price-list jobs older than 30 days, matching the lifecycle rule that deletes their workbooks:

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

Here's how the price-list orchestration fans out and back in:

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

> **Mini-challenge:** after launch, Charu notices the status endpoint receives about 40 requests per second during the Friday price-list rush, even though only 60 jobs are running. The official web client honours `Retry-After: 10`. Where are the extra requests coming from, and what would you do?

<details><summary>Answer</summary>

Sixty jobs polled every 10 seconds is about 6 requests per second, so most of the traffic is from clients that **don't** honour `Retry-After`: buyers' own integration scripts polling in tight loops, or browser tabs left open on an old client version. Check the user agents and buyer IDs on status requests in Application Insights. Then: keep the APIM rate limit per buyer (it turns abusive loops into `429`s with `Retry-After` without hurting anyone else), publish a client sample that honours the header (like the one above), make sure the status read is a single cheap point read, and offer signed webhooks to buyers' systems so they don't need to poll at all.

</details>

## Pattern: Valet Key

### The core mechanics

**In plain English:** instead of moving files through your servers, give the client a key that lets it talk to Storage **directly**, but only for one specific file, one specific action, and a few minutes. Your API still decides who may do what. Storage does the heavy lifting and enforces the key.

**The everyday analogy:** many cars come with a **valet key**. It opens the driver's door and starts the engine, but it won't open the boot or the glovebox. You hand it to the parking attendant for the evening, not your whole key ring. If the attendant loses it, a stranger can drive your car around the block, but they can't take your luggage, and the key is useless once you change the locks.

In Azure, the valet key is a **shared access signature (SAS)**, and the right kind for applications is a **user delegation SAS**: signed with a key that your API obtains from Storage using its Microsoft Entra ID managed identity, so no storage account keys exist anywhere in your code or configuration.

**The algorithm, in plain words** (upload):

1. The supplier's browser asks the Catalogue API: "I want to upload `catalogue.csv`, 200 MB."
2. The API **authenticates** the user and **authorises** the action: this user manages this supplier, the size is under the quota, and the supplier hasn't got ten uploads already pending.
3. The API creates an **upload record** (`Pending`) and chooses the blob name itself: `incoming/catalogues/{supplierId}/{uploadId}.csv`. Clients never choose paths.
4. The API gets a **user delegation key** with its managed identity, caching it and reusing it until close to its expiry.
5. The API signs a **SAS for exactly that blob**: create and write only (no read, list or delete), HTTPS only, expiring in 30 minutes, with the upload ID as a correlation ID for audit.
6. The browser uploads **directly** to Blob Storage in blocks, so a dropped connection resumes instead of restarting.
7. Storage checks the signature, scope and expiry on every request.
8. When the upload commits, Event Grid tells the backend, which **verifies** size, scan result and upload record before announcing a claim-check ticket (the previous pattern).

Downloads work the same way in reverse: a read-only SAS for one blob, ten minutes, with a `Content-Disposition` override so the browser saves it with a friendly file name.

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

> 🔗 **Deep dive:** The SAS types compared (user delegation, service and account), the basic issuing code and resumable block uploads are already covered in [System Design · Ch 10 · Blobs, search and data pipelines — Part A: big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api), [Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c) and [A resumable block upload in C#](#sd-data-pipelines/h-a-resumable-block-upload-in-c). This chapter goes deeper on scope, expiry, leakage and revocation.

#### Designing the scope

Every SAS answers five questions. Answer each one as narrowly as the job allows:

| Question | Upload of a catalogue | Download of a price list |
|---|---|---|
| **Which resource?** | One blob, a name the API chose | One blob, the finished workbook |
| **Which permissions?** | Create and write | Read |
| **For how long?** | 30 minutes, renewable while the upload is pending | 10 minutes |
| **Over what protocol?** | HTTPS only | HTTPS only |
| **From where?** | Optionally an IP range, for partners with fixed egress addresses | Usually unrestricted (buyers roam) |

**How long is "short"?** Long enough to finish the job on a slow line, short enough that a leaked URL is useless soon. A 200 MB file over a 20 Mbps office uplink takes about 80 seconds; over a congested connection, maybe 10 minutes. Thirty minutes covers the realistic worst case. For anything longer, the client asks the API to **renew** the SAS for the **same** blob while the upload record is still `Pending`, and the uploaded blocks are kept (uncommitted blocks survive for about a week), so nothing is lost.

**The expiry chain:** a user delegation SAS can't outlive the user delegation key that signed it, and a user delegation key can live for at most 7 days. NexusCommerce caches a 2-hour key and refreshes it when less than 45 minutes remain, so every 30-minute SAS it signs always expires before its key does.

#### How a valet key leaks, and how you take it back

A SAS is a **bearer token**: whoever holds the URL can use it. It leaks through:

- **Logs and telemetry** that capture full URLs: gateway logs, Application Insights dependency calls, client-side error reporting.
- **Browser history and the `Referer` header**, if a page containing the link navigates elsewhere.
- **Humans**: a support ticket, a screenshot, a chat message ("here's the file").
- **Long-lived messages**: a SAS placed in a claim-check ticket or an email.

Revoking a SAS is **coarse**, which is why short expiry is the main defence:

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

- **Move or delete the blob.** The surgical option: the URL now points at nothing.
- **Remove the signing identity's role.** A user delegation SAS grants at most what the identity that requested the key could do. Remove its data role and its SAS stop working (allow for role-assignment propagation time). This is why NexusCommerce uses **separate signing identities** for uploads and downloads: one can be cut off without touching the other.
- **Revoke all user delegation keys** on the storage account. Instant and total: every outstanding user delegation SAS on that account stops working, including every honest upload in progress.
- **Stored access policies**, the classic way to revoke service SAS tokens individually, **don't apply** to user delegation SAS. Short expiry is the substitute.

> **Watch out!** A SAS can't limit the **size** of an upload, can't enforce a **content type**, and can't tell an honest client from a stolen URL. Everything after the upload must be verified by the backend: size against the declared size, content against the expected format, and the malware scan result before anything else touches the file.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Large or numerous uploads and downloads. Clients that need direct access to one resource for a short time. Offloading bandwidth, memory and TLS work from application servers. Partner file drops. Serving private files (price lists, invoices) without proxying the bytes. |
| **When NOT to use it** | When content must be inspected **before** it's stored anywhere, for strict data-loss-prevention rules: receive through a gateway that inspects, or accept into an isolated quarantine account. When Storage must only be reachable over private endpoints and clients are on the internet: a SAS doesn't open a network path; you'd need a proxy or an edge with Private Link to the storage origin (check what Front Door supports for your case). When permissions change per request and revocation must be instant: serve through the app. |
| **Hard boundaries** | Bearer-token leakage. Coarse revocation. No size or content-type control. Clock skew on client devices (start times slightly in the past help). Browsers need **CORS** rules on the storage account. Downloads still cost egress, just not compute. |

**Over-engineering traps:**

- **A SAS per block** of a multi-block upload. One SAS for the blob, renewed if needed, is enough.
- **Building a file-proxy service** "for security" that streams every byte through your API. It adds cost and latency and rarely adds control a scoped, short SAS plus backend verification doesn't already give you.
- **Account SAS** with broad permissions "because it's easier to generate". It's a master key with a timer.

> **Boundary check:** a valet key delegates **access**, never **trust**. Storage enforces who may write; your backend still decides whether what was written is acceptable.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **How bytes travel** | Client to app server to disk or a database column | Client straight to Blob Storage |
| **Who enforces access** | The app, on every request | Storage, on every request, using the SAS the app signed |
| **What scales with traffic** | App servers: memory, CPU and bandwidth | Storage, which is built for it |
| **Revocation** | Instant: the app stops serving | Coarse: expiry, roles, or revoking keys |

The year-1 monolith stored supplier files in a database column, and it was fine at 40 suppliers. The valet key isn't "more secure" than that design by default; it's **more scalable**, and it stays secure only if the scope, expiry and verification are designed with the same care the app used to apply on every request.

### Azure and C# implementation

**The plan, in plain words:**

1. Use a dedicated **uploads storage account** with shared-key access **disabled**, public access off, versioning and soft delete on, and a CORS rule for the supplier portal.
2. Give the Catalogue API a managed identity with **Storage Blob Delegator** on the account and a data role scoped **only** to the containers it signs for.
3. Cache the **user delegation key**; issue upload and download SAS tokens through one small class.
4. Expose endpoints to **start**, **renew** and **complete** uploads, and to fetch a **download link** for a finished price list.
5. Turn on **Defender for Storage** malware scanning, and only announce files whose scan came back clean ([Chapter 12](#dp-ops-security) builds the full quarantine).
6. Keep SAS URLs **out of logs**, and write a revocation runbook before you need it.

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

The roles, scoped so that even a bug can't sign a SAS for the wrong container:

| Identity | Role | Scope | Why |
|---|---|---|---|
| Catalogue API (upload signer) | Storage Blob Delegator | Storage account | Request user delegation keys |
| Catalogue API (upload signer) | Storage Blob Data Contributor | `incoming` container only | A SAS can't grant more than its signer has |
| Pricing API (download signer) | Storage Blob Delegator, plus Storage Blob Data Reader | Account, and `price-lists` container only | Separate identity: revocable on its own |
| Claim-check Function | A role with blob tag read and write (check which built-in role) | `incoming` container | Tag and announce |
| Import worker | Storage Blob Data Reader, plus tag write | `incoming` container | Read by reference, mark as imported |

The user delegation key cache and the SAS issuer:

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

> **Watch out!** The `GetUserDelegationKeyAsync` overloads and some `BlobSasBuilder` properties have changed across `Azure.Storage.Blobs` versions. Check the signatures in the version you install. The rules don't change: one blob, minimum permissions, short expiry, HTTPS, and a key that outlives every SAS it signs.

The upload endpoints. The supplier portal starts an upload, renews the link if a big upload outlasts it, and never sends the file to this API:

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

Notice what's gone: no `IFormFile`, no `MaxRequestBodySize` raised to 512 MB, no memory spikes. The Catalogue API's request bodies are now a few hundred bytes, and its replica count went from 14 back to 4.

**Keeping SAS URLs out of logs:**

- In **API Management**, turn off response-body logging for the operations that return links.
- In the browser, set `Referrer-Policy: no-referrer` on pages that show download links, and don't send link URLs to analytics.
- In client-side error reporting, strip query strings from Storage URLs before sending.
- In the **runbook**, the account-wide emergency revocation is one command, kept for the day it's needed:

```bash
# Emergency only: invalidates EVERY outstanding user delegation SAS on the account,
# including honest uploads in progress. Clients must request new links afterwards.
az storage account revoke-delegation-keys --name stnexusuploads --resource-group rg-catalogue
```

**Malware scanning before anything trusts the file.** Defender for Storage can scan blobs on upload and record the verdict on the blob (as an index tag) and as an event (check the current feature names and event options). In year 3, the claim-check Function only checks size and the upload record. After the security audit in [Chapter 12](#dp-ops-security), the trigger moves from `BlobCreated` to the **scan-result** event, so nothing unscanned is ever announced, and the import worker double-checks the scan tag before it opens the stream.

## How these patterns combine

The three patterns form one pipeline: the valet key gets the big file into Storage, the claim check carries a reference to it through the broker, and asynchronous request-reply lets a slow job report back without anyone holding a connection open.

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
    BUY["Trisha's analyst"] -->|"6 POST, 202, poll"| APIM["Azure API Management"]
    APIM --> DUR["Azure Functions<br/>Durable price lists"]
    DUR --> PL["Blob Storage<br/>price-lists"]
    DUR -.->|"7 ready nudge"| WPS["Web PubSub"]
    BUY -->|"8 download with a valet key"| PL
```

**Pattern pairs, and what each pair gives you:**

| Combination | What it achieves |
|---|---|
| **Valet key + claim check** | Large inputs enter without touching app servers, then travel through the broker as a reference |
| **Asynchronous request-reply + valet key** | Large outputs leave without touching app servers: the result endpoint hands out a short download link |
| **Asynchronous request-reply + claim check** | Inside a Durable orchestration, activities return blob paths, keeping history small |
| **Claim check + transactional outbox** | When the ticket must be atomic with a database change ([Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write)) |
| **All three + Chapter 9's resilience** | The worker's Storage and SQL calls, and the facade's calls to the orchestration client, sit behind timeouts and budgeted retries. Durable activity retries and Polly retries must not both wrap the same call |
| **Valet key + gatekeeper and quarantine** ([Chapter 12](#dp-ops-security)) | Untrusted bytes land in an isolated account, are scanned, and only clean files are announced |
| **Valet key + static content hosting** ([Chapter 5](#dp-sharding-index-static)) | **Public** product images go through Front Door's cache; **private** price lists never do, they get per-user SAS links instead |
| **Asynchronous request-reply + gateway** ([Chapter 7](#dp-gateway-bff)) | API Management validates tokens, rate-limits status polling and hides the Function app |
| **Durable orchestration + saga** ([Chapter 3](#dp-saga)) | The same engine can coordinate compensations when a long job's steps have side effects |

The data the three patterns share is small and worth modelling explicitly:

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

And here's Trisha's analyst's Friday, before and after:

```mermaid
journey
    title Getting the quarterly contract price list
    section Before
      Click download price list: 3: Analyst
      Watch a spinner for 60 seconds: 1: Analyst
      See a gateway timeout and click again: 1: Analyst
      Email Lavanya for help: 1: Analyst
    section After
      Click request price list: 4: Analyst
      See progress, pricing SKUs 40 percent: 4: Analyst
      Get a ready notification in the browser: 5: Analyst
      Download the workbook directly: 5: Analyst
```

The next Friday, the price list took the same 4 minutes to build. Nobody noticed, because nobody was waiting on a connection for it.

## Production guardrails

- [ ] No endpoint accepts large request bodies: uploads go direct to Blob Storage with a valet key, and `MaxRequestBodySize` stays at its default or lower.
- [ ] Every SAS is a **user delegation SAS** for **one blob**, with minimum permissions, **HTTPS only**, a short expiry, and a key that outlives it. Shared-key access is **disabled** on the account.
- [ ] Signing identities have data roles scoped to the **containers they sign for**, and uploads and downloads use **separate** identities.
- [ ] SAS URLs never appear in logs, analytics, claim-check tickets or emails. A revocation runbook exists and has been rehearsed.
- [ ] The backend verifies every upload: size against the declared size, format, upload record, and **malware scan verdict** before any processing.
- [ ] Claim-check tickets carry a validated **reference** (container, name, version), never a secret, and consumers refuse references outside their expected prefix.
- [ ] Blobs are written **before** tickets are sent; tickets use deterministic message IDs with **duplicate detection** on.
- [ ] Unprocessed payloads are retained **longer** than ticket TTL + dead-letter triage + replay window. Lifecycle rules are tag-driven and mutually exclusive, and a reconciliation job finds untagged orphans.
- [ ] Long-running consumers stream payloads, checkpoint progress, and renew locks for longer than their slowest job.
- [ ] Every asynchronous job has a deterministic ID from an **idempotency key**, its own deadline, and a retention period with purging.
- [ ] Status endpoints check **ownership** on every request, are cheap point reads, send `Retry-After`, and are rate-limited per caller at the gateway.
- [ ] Polling is always available; push notifications and webhooks are nudges, never the only path to a result. Webhooks are signed, retried, and sent only to allow-listed URLs.
- [ ] Durable activities exchange **references**, not large payloads, and orchestration history is purged on a schedule.

## War stories

> **Production war story: the orphan farm.** For the first year of claim checks, nobody wrote lifecycle rules: "we'll clean up later". Every catalogue import, every re-upload after a validation error, and every test upload from staging pointed at production storage stayed forever. Himani found it in a cost review: **38 TB** of CSV files, 90% of them never read again after the import finished, including supplier price files nobody had a reason to keep. **Fix:** tag-driven lifecycle rules (imported, pending, rejected), a nightly reconciliation for untagged blobs, retention agreed with Himani (13 months for imported originals, because of price disputes), and separate storage accounts per environment.

> **Production war story: the link in the support ticket.** Before the valet keys were tightened, price-list download links lasted **7 days** "so buyers could come back to them". A buyer's analyst pasted one into a ticket on a public support forum, asking why the file wouldn't open in their spreadsheet tool. The link exposed that buyer's contract prices to anyone who read the thread for the rest of the week. The only fast fix was revoking every user delegation key on the account, which also broke every supplier upload in progress that afternoon. **Fix:** 10-minute download links issued on each click, a separate account and signing identity for downloads, the correlation ID on every SAS so storage logs show exactly which issued link was used, and a support process that never asks for links.

> **Production war story: the poll storm.** A buyer's integration team wrote a script that requested a price list and then polled the status URL **in a tight loop** with no delay, ignoring `Retry-After`. Forty of their scheduled jobs started at 06:00 on the same Monday. The status endpoint saw about 3,000 requests per second for six minutes, all answering "Running". It survived only because each status call was a single point read. **Fix:** the per-buyer `rate-limit-by-key` policy in API Management (abusive loops now get `429` with `Retry-After`, while every other buyer is unaffected), a published client sample that honours the header, and signed webhooks for buyers' systems so they don't need to poll at all.

## Interview corner

1. **What problem does the claim-check pattern solve, and what new problems does it create?** It moves payloads that are too large (or too sensitive) for the broker into Blob Storage and sends a small reference instead. It creates two-system consistency (orphans and dangling references), retention that must outlive every copy of the message, reference validation (the confused deputy), and cleanup that no single consumer owns. More in the [junior and mid-level bank](#dp-interview-junior).
2. **Design an API for a job that takes 4 minutes.** `POST` returns `202 Accepted` with `Location` and `Retry-After`; the job ID comes from an idempotency key; the status endpoint is a cheap, owner-checked read returning progress, then `303 See Other` to the result; failures are `200` with a failed state; push or webhooks are optional nudges; results expire. Durable Functions can be the engine, behind a facade. See the [senior bank](#dp-interview-senior).
3. **How do you let users upload 200 MB files without them passing through your API?** A valet key: the API authorises the user, chooses the blob name and signs a user delegation SAS for that one blob (create and write, HTTPS, 30 minutes). The client uploads blocks directly. Event Grid tells the backend on commit, and the backend verifies size, format and malware scan before processing.
4. **A SAS URL leaked. What are your options?** Let it expire if it's short (the main defence). Move or delete the blob. Remove the signing identity's data role. As a last resort, revoke all user delegation keys on the account, accepting that every outstanding user delegation SAS breaks. Stored access policies don't help with user delegation SAS. The trade-offs are in the [principal bank](#dp-interview-principal).
5. **When would you not use a claim check?** When the payload is small; when Premium's large-message support comfortably covers occasional few-megabyte messages (check the limits); when the data already lives in a system of record and an ID is enough; or on latency-critical paths where the extra round trip matters.

## Key takeaways

- **Keep the fast lanes small.** Messages carry references, HTTP requests carry intentions, and Storage carries bytes.
- **A claim check moves responsibility along with the payload:** the blob needs an owner, a lifetime longer than every copy of the ticket, and cleanup by tag and age.
- **Write the blob first, then the ticket** (or let the blob commit be the event), and use deterministic message IDs with duplicate detection.
- **References are instructions:** no secrets inside, validate them against the expected prefix, and pin the version.
- **Asynchronous request-reply is a contract:** `202` with `Location` and `Retry-After`, a cheap owner-checked status endpoint, `303` to the result, failures as states, idempotent job creation and expiry.
- **Polling is the source of truth;** push and webhooks are nudges on top.
- **Wrap Durable Functions' built-in HTTP API in a facade** for external callers, and keep activity outputs small with claim checks.
- **A valet key is one blob, minimum permissions, minutes, HTTPS,** signed by a managed identity whose own roles cap what the SAS can do.
- **Short expiry is the real revocation.** Account-wide key revocation is a last resort that breaks honest clients too.
- **Storage enforces access; your backend still enforces trust:** size, format and malware scanning happen after every upload.

## Sources

- Microsoft Azure Architecture Center, *Cloud design patterns*: [learn.microsoft.com/azure/architecture/patterns](https://learn.microsoft.com/azure/architecture/patterns/), including the *Claim Check*, *Asynchronous Request-Reply* and *Valet Key* pattern pages.
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns* (Addison-Wesley), the Claim Check pattern: [enterpriseintegrationpatterns.com](https://www.enterpriseintegrationpatterns.com/).
- Microsoft Learn, *Azure Service Bus quotas and limits* and *Service Bus Premium messaging* (large message support): [learn.microsoft.com/azure/service-bus-messaging](https://learn.microsoft.com/azure/service-bus-messaging/).
- Microsoft Learn, *Create a user delegation SAS* and *Grant limited access with shared access signatures*: [learn.microsoft.com/rest/api/storageservices](https://learn.microsoft.com/rest/api/storageservices/) and [learn.microsoft.com/azure/storage](https://learn.microsoft.com/azure/storage/).
- Microsoft Learn, *Blob Storage lifecycle management* and *Blob index tags*: [learn.microsoft.com/azure/storage/blobs](https://learn.microsoft.com/azure/storage/blobs/).
- Microsoft Learn, *Reacting to Blob Storage events* (Event Grid): [learn.microsoft.com/azure/event-grid](https://learn.microsoft.com/azure/event-grid/).
- Microsoft Learn, *Durable Functions HTTP features*, *Durable Functions overview* (isolated worker) and *Durable Task Scheduler*: [learn.microsoft.com/azure/azure-functions/durable](https://learn.microsoft.com/azure/azure-functions/durable/).
- Microsoft Learn, *Azure Web PubSub* documentation: [learn.microsoft.com/azure/azure-web-pubsub](https://learn.microsoft.com/azure/azure-web-pubsub/).
- Microsoft Learn, *Microsoft Defender for Storage* (malware scanning): [learn.microsoft.com/azure/defender-for-cloud](https://learn.microsoft.com/azure/defender-for-cloud/).
- Microsoft Learn, *API Management policy reference* (`rate-limit-by-key`): [learn.microsoft.com/azure/api-management](https://learn.microsoft.com/azure/api-management/).
- IETF, RFC 9110 *HTTP Semantics* (`202 Accepted`, `303 See Other`, `Retry-After`): [rfc-editor.org/rfc/rfc9110](https://www.rfc-editor.org/rfc/rfc9110).
- Chris Richardson, *Microservices Patterns* (Manning) and [microservices.io](https://microservices.io/).
