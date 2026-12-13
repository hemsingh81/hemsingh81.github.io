---
title: Chapter 4 · Serverless architecture
track: Architecture Patterns on Azure
date: 2026-12-06
summary: How MelaPass moves ticket PDFs, refund batches and nightly venue payouts to Azure Functions on Flex Consumption, runs refunds as a Durable Functions workflow, and learns triggers, bindings, scale to zero and cold starts, with Container Apps and Logic Apps as serverless siblings, explained for beginners.
---

## In short

**Serverless** does not mean "no servers". It means **you do not look after the servers**. You hand Azure a small piece of code and say "run this when *that* happens". Azure finds a machine, runs your code, adds more machines when work piles up and, when there is nothing to do, runs **nothing at all**, so you pay nothing for idle time.

In [Chapter 3](#arch-event-driven), MelaPass learned to announce events instead of making calls. Events are the natural fuel for serverless: a message arrives, a file lands, the clock strikes two, and a function wakes up to deal with it.

This chapter follows MelaPass in **month 13** as three awkward jobs move to **Azure Functions** on the **Flex Consumption** plan: rendering ticket PDFs, refunding a cancelled show and paying venues every night. The refunds become a **Durable Functions** workflow that survives crashes and waits patiently for the card payment partner. You will also see when serverless is the wrong tool, and meet its two siblings: **Azure Container Apps** scaling to zero, and **Azure Logic Apps**.

**You will learn:**

- What serverless means in plain English, and what it does not mean.
- How **triggers** (what starts a function) and **bindings** (what it reads and writes without plumbing code) work.
- What **scale to zero** and **cold starts** are, and how to live with them.
- Why **Flex Consumption** is the plan to start with for new function apps, and what happened to Linux Consumption.
- How **Durable Functions** runs a long, multi-step workflow, like a refund, without losing its place.
- When to pick Azure Functions, Container Apps or Logic Apps for a serverless job, and when to avoid serverless altogether.

## The MelaPass moment

At 06:40 on a grey Tuesday, Ganesh opens his laptop on the kitchen table. The terminal has stopped. The last line reads `Refunding order 4,112 of 9,000...` and the cursor blinks after it. Did 4,112 go through? Did 4,113 start? The laptop fell asleep in the night and left no note. By nine, a finance analyst is asking the question nobody can answer: "Which fans have their money back?"

That morning is where this chapter starts.

It is **month 13**. The `OrderPlaced` fan-out from [Chapter 3](#arch-event-driven) is working. Checkout is fast. `catalogue-api` has just moved to Container Apps, and `booking-api` follows next month; this chapter draws `booking-api` as it runs once it has. But three jobs keep Rajendra Vaidya, the on-call engineer, awake.

**Job 1: ticket PDFs.** Since [Chapter 2](#arch-microservices), `tickets-worker` does two jobs for every order. It **issues** the ticket, which is a quick database write and a `TicketIssued` event. Then it **draws** the PDF with the fan's name, seat and QR code, which is heavy work: lots of memory and CPU for about a second per ticket. Because of the drawing, every `tickets-worker` replica needs a lot of memory, and its container image carries a large PDF library. At this year's **Holi Colour Run** drop, about 30,000 fans arrive in the first minute. `tickets-worker` scales out to its limit of 30 replicas, and the `tickets` subscription still backs up for several minutes. Fans wait for tickets that take milliseconds to issue, because the PDFs in front of them take seconds to draw. And the drawing code is the same kind of code that leaked memory and took down checkout back in month 9. Rajendra would like it to fail on its own, away from ticket issuing.

**Job 2: refunds.** Storm damage closes the venue for one **Monsoon Beats** date in Manchester, and the show is cancelled. 9,000 orders need refunds. Today, refunds are a script that Ganesh runs from his laptop, overnight, one order at a time. At order 4,112, his laptop goes to sleep. In the morning, nobody is sure which orders were refunded and which were not. It takes finance two days to check every one against the card payment partner's records. No fan is refunded twice, but only because finance was careful, not because the system was.

**Job 3: nightly venue payouts.** Every night at 02:00, MelaPass works out what it owes each venue for yesterday's sales and sends payout instructions to the card payment partner. Ganesh wrote this as a background timer inside the monolith's App Service app, `app-melapass-web-prod-uks`, which was a sensible shortcut in the early days. By month 12, that app runs on three instances. One morning, finance spots **three** identical payout instructions for every venue. They are caught before any money moves. Nobody did anything wrong: the timer simply ran in every copy of the app, exactly as written.

Ujwala Sabnis, the CEO, sums it up in the Monday review: "Our ticket workers are sized for drawing pictures, our payouts run three times, and our refunds depend on someone's laptop staying awake."

Pournima Lele, the junior developer, asks the obvious question: "Why not just add a bigger server for PDFs, and a separate small server for the payouts?"

Sudhir Karnik, the principal cloud architect, answers with a question. "How often is that bigger server busy?"

"During drops," says Pournima. "A few hours a month."

"So you would pay for it all month, to use it for a few hours. And you would still have to patch it, watch it, and decide how big 'big enough' is before every drop. What if the server only existed while there was work, and there were as many of them as the work needed?"

He writes three lines on the whiteboard:

- **Ticket PDFs:** a function that wakes up when ticket data lands, renders one PDF and goes back to sleep.
- **Refunds:** a workflow that remembers every step it has done, so a crash means "carry on", not "start again".
- **Payouts:** a timer that runs **once** per night, however many other things are running.

"That is serverless," he says. "It depends, and here's on what: it fits jobs that are **short**, **spiky** or **scheduled**. It does not fit checkout, which must answer in milliseconds all day. We are not moving checkout."

```mermaid
flowchart LR
  subgraph before["Month 12: always-on workers"]
    TW1["tickets-worker<br/>issues tickets and draws PDFs"]
    BA1["Monolith on App Service<br/>payout timer in every instance"]
    LAP["A laptop<br/>refund script"]
  end
  subgraph after["Month 13: serverless jobs"]
    PDF["Function<br/>RenderTicketPdf"]
    REF["Durable Functions<br/>refund workflow"]
    PAY["Function<br/>NightlyVenuePayouts"]
  end
  TW1 --> PDF
  BA1 --> PAY
  LAP --> REF
```

On the left, three jobs that run on machines MelaPass pays for all day, or on a laptop. On the right, the same jobs as functions in one function app, `func-melapass-tickets-prod-uks`, which only uses machines while there is work.

## The Simple Concept

Think of the **motion-sensor lights** in an office corridor.

Nobody flicks a switch. When someone walks in, the sensor notices and the lights come on. When the corridor has been empty for a while, they turn off by themselves. The building pays only for the electricity used while someone was there. When a crowd walks through, every light in the corridor comes on. The facilities team looks after the wiring, the bulbs and the sensors; the people walking through never think about any of it.

There is one small annoyance. The **first** person into a dark corridor waits a moment for the lights to flicker on. Everyone after them walks into a lit corridor. Some buildings leave **one lamp always on** in the lobby, so nobody ever walks into total darkness.

That is **serverless**: code that runs **when something happens**, scales with the crowd, switches off when nobody is there, and is billed by use, while the cloud provider looks after the machines.

| In the corridor | In serverless | At MelaPass |
|---|---|---|
| The motion sensor | A **trigger**: the thing that starts the code | "A ticket data file landed", "02:00 every night" |
| The light | A **function**: one small piece of code for one job | `RenderTicketPdf`, `NightlyVenuePayouts` |
| More lights for a crowd | **Scale out**: more instances when work piles up | Many PDF renderers during a drop |
| Lights off in an empty corridor | **Scale to zero**: no instances, no idle cost | Nothing running on a quiet night |
| The flicker before the light comes on | A **cold start**: the delay while a new instance starts | The first PDF after a quiet spell is a little slower |
| The lamp always on in the lobby | An **always-ready instance** | One warm instance kept for the functions that need it |
| The electricity meter | **Pay per use** billing | Billed for executions and the memory they use |
| The facilities team | The **platform** (Azure) | Patching, machines, scaling |

> **In plain English:** serverless means "run my code when this happens, as many copies as needed, and none when nothing is happening".

**Where the analogy breaks:** corridor lights never talk to anything else. Functions do. A crowd that switches on a hundred lights also sends a hundred instances knocking on the same database door.

**A worked example: one night of payouts** (illustrative numbers). In the monolith, the payout job ran three times on machines that were on all day. As a function: at 01:59, zero instances. At 02:00 the timer fires and one instance starts, a cold start of a second or two. By 02:03 it has paid 138 venues. A few minutes later the instance is reclaimed and the count is zero again. MelaPass is billed for the run, not the night (check the current docs for how Flex Consumption meters it), and the cold start costs two seconds nobody is waiting on.

> **Boundary check:** scale to zero saves money only when the work is idle most of the time. A job busy 20 hours a day gains little from switching off for four. Serverless also doesn't shrink the work: a slow render is just as slow; you stop paying only for the gaps.

### What serverless is, and what it is not

Serverless is a **way of running code**, not a product. On Azure, three products offer it:

- **Azure Functions**: small pieces of code started by triggers. The main subject of this chapter.
- **Azure Container Apps**: whole containers that can **scale to zero** when idle and wake up on HTTP traffic or a queue.
- **Azure Logic Apps**: workflows you draw in a designer, using ready-made connectors, with little or no code.

Serverless is **not** "free", "infinitely fast" or "no operations". You still own your code, its logs, its alerts, its security and its bill. You just stop owning the machines.

**The everyday analogy:** taking a taxi instead of owning a car. No servicing, insurance or parking, but you still choose the destination and pay the fare. Where the analogy breaks: no taxi firm sends 500 cabs because 500 friends texted at once. Functions will, unless you cap it.

A real example of what you still own: the Azure Functions in-process model reached end of support on 10 November 2026, so any team still on it had to move to the isolated worker model that MelaPass uses. "Serverless" never meant "upgrade-free".

> **Boundary check:** "serverless" describes who runs the machines, not how your code behaves. It doesn't make code stateless, fast or safe to retry; that is still your design.

### Triggers and bindings, the two ideas that make Functions feel easy

**A trigger** is what starts a function. Every function has **exactly one**. Common ones:

| Trigger | Starts the function when... | MelaPass example |
|---|---|---|
| **HTTP** | A web request arrives | The refund confirmation from `payments-api` |
| **Timer** | A schedule says so | Nightly venue payouts at 02:00 |
| **Service Bus** | A message lands on a queue or subscription | An `OrderPlaced` copy (possible, not used here) |
| **Event Grid** | An Event Grid event arrives | A blob is created in the storage account |
| **Blob** | A file lands in a storage container | Ticket data arrives in `ticket-data` |
| **Cosmos DB** | New items appear in the change feed | A new seat event in `seat-events` |
| **Durable orchestration** | A workflow is started or resumed | The refund workflow |

**A binding** is a way to read or write data **without writing the connection code yourself**. Think of it as an **in-tray** (input binding: the data is handed to you when you start) and an **out-tray** (output binding: you drop the result in it, and the platform delivers it). A function can have several bindings, or none.

For example, `RenderTicketPdf` is started by a **blob trigger**, which hands it the ticket data. It returns the PDF bytes, and a **blob output binding** saves them to the `tickets` blob container. The function body contains **only** the rendering code. No storage client, no upload code, no retry loop.

**Where the analogy breaks:** a real in-tray never hands you the same letter twice. Triggers can. Most deliver **at least once**, so the same file or message can start your function twice. Write every function as if it might.

**A worked example: one ticket through the bindings** (shape only — check the current docs for binding syntax). `tickets-worker` writes `ticket-data/T-7781-1.json`. The trigger's path pattern, `ticket-data/{ticketId}.json`, sets `ticketId` to `T-7781-1`. The function returns PDF bytes, and the output path `tickets/{ticketId}.pdf` saves them as `tickets/T-7781-1.pdf`. The name flows from in-tray to out-tray without a line of plumbing.

> **Aha!** Bindings are why a function can be ten lines long. But they are also a trap for beginners: if you need fine control (custom retries, batching, transactions), use the SDK client directly instead. Bindings are for the simple path.

> **Boundary check:** a binding is one read or one write with the platform's default behaviour. It gives you no transaction across two bindings: if the PDF output succeeds and a second output fails, the first is not rolled back. When two writes must agree, or you need conditional writes, batching or your own retry rules, use the SDK client.

**Edge cases and exceptions:**

- **Writing into the container you watch.** Every output becomes a new input and starts another run. Keep inputs and outputs in separate containers, as MelaPass does with `ticket-data` and `tickets`, and filter the event subscription to the input container.
- **Overwrites fire again.** If a fan corrects their name and `tickets-worker` rewrites `T-7781-1.json`, a new "blob created" event arrives and the PDF is re-rendered. MelaPass wants that. If you don't, compare a version or hash in the file before doing the work.

> **Mini-challenge:** Pournima writes a practice function. Trigger path: `ticket-data/{name}`. Output binding path: `ticket-data/{name}.pdf`, "so everything for one ticket sits together". In the test, the poison queue fills up as fast as tickets arrive. Why?

<details><summary>Answer</summary>

Each PDF is a new blob in the watched container, and `{name}` matches anything, so every PDF triggers the function again. It tries to read `T-7781-1.json.pdf` as ticket JSON, fails, retries and lands in the poison queue. Had the code been lenient, it would loop for ever. The fix: separate containers, a narrow path such as `ticket-data/{ticketId}.json`, and an Event Grid filter on the input container.

</details>

## How It Works (The Flow)

MelaPass has three serverless flows. Each one shows a different idea.

### Flow 1: a ticket PDF (trigger, binding, scale out)

1. A fan's order is placed. `tickets-worker` receives the `OrderPlaced` copy from the `tickets` subscription, as in [Chapter 3](#arch-event-driven), and issues the ticket.
2. `tickets-worker` saves a small JSON file with the ticket details (fan name, event, seat, QR code data) into the `ticket-data` container in the storage account `stmelapassproduks`. Then it publishes `TicketIssued`. The app can already show the QR code.
3. Azure Storage raises a "blob created" event. The **Event Grid system topic** on the storage account delivers it to the function app `func-melapass-tickets-prod-uks`.
4. The platform starts `RenderTicketPdf`, or reuses a warm instance. If thousands of files arrive at once, it starts **many** instances in parallel.
5. The **blob trigger** hands the function the ticket JSON. The function renders the PDF.
6. The function returns the PDF bytes. The **blob output binding** saves them as `tickets/{ticketId}.pdf` in the `tickets` blob container, where [Chapter 2](#arch-microservices) already kept them.
7. The fan taps "Download PDF" in the app and gets the file.
8. When the files stop arriving, the instances go idle and, after a while, the app **scales to zero**.

```text
 +----------------+ (2) ticket JSON  +-------------------+
 | tickets-worker | ---------------> | stmelapassproduks |
 +----------------+                  | [ticket-data]     |
                                     +-------------------+
                                              |
                                   (3) blob created event
                                              v
                                     +-----------------+
                                     | Event Grid      |
                                     | system topic    |
                                     +-----------------+
                                              |
                                          (4) | start
                                              v
            +--------------------------------------------+
            | func-melapass-tickets-prod-uks             |
            |  (5) trigger in -> RenderTicketPdf -> (6)  |
            |  [inst 1] [inst 2] ... [inst N]            |
            +--------------------------------------------+
                                              |
                                  (6) output binding
                                              v
                                     +-----------------+
                                     | [tickets]       |
                                     +-----------------+
```

The diagram reads top to bottom. `tickets-worker` drops the ticket data in step (2) and moves on; it no longer renders anything. Event Grid rings the doorbell in step (3). The function app starts as many instances as the backlog needs in step (4), each one renders a PDF in step (5), and the output binding stores it in step (6). On Flex Consumption, the blob trigger uses Event Grid to learn about new files, which is why the Event Grid system topic sits in the middle; check the current docs for the exact setting.

**In plain English:** the issuer drops a note in a tray and walks away; as many temporary helpers as there are notes turn them into PDFs.

**The everyday analogy:** a wedding photographer snaps each guest at the door in a second, then sends the memory cards to a studio that prints the albums later. Nobody queues at the door for their prints. Where the analogy breaks: a studio has a fixed number of printers; the function app adds renderers by the dozen, up to the cap you set.

> **Boundary check:** Event Grid gives you speed, not order and not uniqueness. PDFs finish in any order, and an event may arrive twice. The design also leans on the PDF being background work: if a fan had to wait for it at the gate, cold starts would matter again.

**Edge cases and exceptions:**

- **The same file, twice.** Event Grid delivers at least once. Rendering to a fixed name, `tickets/{ticketId}.pdf`, means a second run overwrites the file with identical bytes instead of creating a second ticket.
- **The fan is faster than the renderer.** A fan who taps "Download PDF" at 10:00:05 may beat the file. The app shows "Your PDF is on its way", not a 404 page.
- **Event Grid can't reach the function.** It retries with backoff for a limited time, then drops the event or sends it to a dead-letter destination if you configured one (check the current docs for the limits). A nightly sweep that compares `ticket-data` with `tickets` catches any ticket without a PDF.

### Flow 2: scale to zero and the cold start

Here is a whole day of `RenderTicketPdf` instances, drawn as a rough chart.

```text
 instances
   40 |              ##
      |              ##
   20 |              ####
      |              ####
    5 |            # #####       #
    1 |         #  # ##### #     #  #
    0 +-----+-----+-----+-----+-----+-----+--> time
      00    04    08    12    16    20
      quiet night    ^ drop at 10:00
```

At night, the count is **zero**: no PDFs, no instances, no cost for idle time. A few tickets trickle in during the morning, so one instance wakes up now and then. At 10:00, the drop arrives and the platform adds instances quickly. By lunchtime, it is back to one or none.

That "wakes up" has a price: the **cold start**.

```text
 Cold (no instance running):
 |--start machine--|--load runtime--|--load code--|--run--|
 <------------------- fan waits for all of it ----------->

 Warm (instance already running):
                                                  |--run--|
```

A cold start is the time it takes to find a machine, start the Functions runtime, load your code and open connections, **before** your code runs. For a PDF that nobody is staring at, a second or two does not matter. For an HTTP endpoint that a fan is waiting on, it can.

There are four simple ways to soften it:

- **Keep instances ready.** Flex Consumption lets you keep a number of **always-ready instances** for chosen functions. They are the lamp left on in the lobby. You pay for them even when idle, so keep the number small.
- **Start light.** Keep the deployment package small, avoid heavy work at start-up and create clients (Service Bus, Cosmos DB, HTTP) **once**, then reuse them.
- **Choose the right job.** Put latency-critical, always-busy endpoints like checkout on Container Apps with a minimum number of replicas, not on a function that may be cold.
- **Pre-warm before a known spike.** Before a big drop, Rajendra raises the always-ready count for the functions on the hot path, and lowers it afterwards.

> **Watch out!** "Scale to zero" and "always fast" pull in opposite directions. Every always-ready instance makes the first request faster and the bill bigger. Decide per function, not per app.

**A worked example: sizing the lobby lamp** (illustrative numbers). Rajendra measures the refund webhook: about 1.8 seconds cold, most of it creating clients, and 40 ms warm. One always-ready instance for the HTTP group keeps `payments-api` off the slow path, at the price of one instance alive all month. He buys it for HTTP, and not for PDFs, where nobody is waiting.

> **Boundary check:** always-ready instances remove cold starts only up to their count: if 50 requests arrive at once and one instance is ready, the rest may wait. Pre-warming helps only for spikes you can predict.

**Edge cases and exceptions:**

- **Functions scale in groups.** On Flex Consumption, HTTP functions in one app scale together, as do blob (Event Grid) functions and Durable functions; other triggers scale on their own. So `http=1` covers every HTTP function in the app (check the current docs for the group names).
- **The cold start is often your own code.** Loading a big font set or fetching ten secrets at start-up all count. Measure start-up time in Application Insights before paying for always-ready instances.

### Flow 3: the nightly payout (timer that runs once)

1. At 02:00 UTC, the **timer trigger** on `NightlyVenuePayouts` fires. The schedule is written as an NCRONTAB expression, `0 0 2 * * *` (seconds, minutes, hours, day, month, day of week).
2. The Functions host makes sure that **only one instance** runs a given timer at a time, using a lock (a lease) in the app's storage account. However many instances the app has, the payout runs once.
3. The function reads yesterday's completed orders from `sqldb-booking`, totals them per venue and writes a payout file to storage.
4. It asks `payments-api` to send one payout instruction per venue to the card payment partner, with the **venue ID plus the date** as an idempotency key, so a retry can never pay twice.
5. If the function app was down at 02:00, the timer notices the missed run when it starts again and runs it once (check the current docs for the exact behaviour).

```csharp
// NightlyVenuePayouts.cs: runs once a night, however many instances exist.
public class NightlyVenuePayouts(IPayoutService payouts, ILogger<NightlyVenuePayouts> log)
{
    [Function(nameof(NightlyVenuePayouts))]
    public async Task Run([TimerTrigger("0 0 2 * * *")] TimerInfo timer)   // 02:00 UTC
    {
        var day = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1));
        var count = await payouts.SendForDayAsync(day);   // idempotency key: venue + day
        log.LogInformation("Sent {Count} venue payouts for {Day}", count, day);
    }
}
```

The fix for Ganesh's triple payout was not "be more careful". It was moving the timer out of a service that scales and into a trigger that is designed to run once.

**In plain English:** a scheduled job should run once per scheduled time, not once per copy of the app, and an idempotency key is the safety net if it ever runs twice anyway.

**The everyday analogy:** a hotel's wake-up call desk. Three receptionists are on shift, but only the one holding the call book rings room 214 at 06:00. Without the book, all three ring, as the monolith did to the venues. Where the analogy breaks: the lock is a lease with a time limit. If the holder freezes rather than handing over, another instance can take the lease once it expires, so two runs can briefly overlap. That is why the idempotency key is not optional; [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) shows the full fencing story.

```mermaid
sequenceDiagram
  participant I1 as Instance 1
  participant I2 as Instance 2
  participant LK as Lock blob in storage
  participant PA as payments-api
  I1->>LK: Take the 02:00 lock
  LK-->>I1: Granted
  I2->>LK: Take the 02:00 lock
  LK-->>I2: Already held, skip this run
  I1->>PA: Pay venue 17, key venue 17 plus date
  PA-->>I1: Accepted
  I1->>LK: Record the run and release
```

Both instances wake at 02:00. Only the one that wins the lock runs the job. The other skips quietly, and `payments-api` still checks the key on every payout.

> **Boundary check:** the lock makes the **trigger** fire once per schedule within one function app. It doesn't stop a manual re-run or a second app sending the same payout; exactly-once money movement comes from the idempotency key. And a timer is the wrong tool for "run as soon as the last one finishes": that is a queue.

**Edge cases and exceptions:**

- **British Summer Time.** `0 0 2 * * *` is 02:00 UTC, which is 03:00 in London from late March to late October. Some plans support a time zone setting; check the current docs before relying on it on Linux.
- **A catch-up run covers one missed day, not many.** The code works out "yesterday" from the clock, so a two-night outage can skip a day. Keep a record of days paid, and pay every unpaid day up to yesterday.
- **`RunOnStartup` in production.** It runs the timer whenever the runtime starts, including restarts and scale-out. That is the monolith bug reborn. Keep it for local testing.

> **Mini-challenge:** the function app is down for maintenance from 01:30 to 04:00 on Sunday. What happens to Sunday's 02:00 payout? Now suppose the outage runs on until 03:00 on Monday. Whose money goes missing?

<details><summary>Answer</summary>

Sunday: when the app comes back at 04:00, the timer sees a missed occurrence and runs once, paying Saturday's sales. Late, but correct. The long outage is the trap: Sunday's and Monday's 02:00 runs are both missed, the catch-up runs once on Monday at 03:00, and the code computes "yesterday" as Sunday. Saturday's sales are never paid, for every venue, and nothing errors. The fix is the "days paid" record: the job pays every unpaid day, and the idempotency key (venue plus date) makes paying a day twice impossible.

</details>

### What happens when something goes wrong

**Failure 1: a PDF render crashes.** One ticket has a fan name with characters the PDF library cannot draw, and the function throws. The blob trigger retries the file a few times. If it keeps failing, it is set aside on a **poison queue** rather than retried for ever (for the blob trigger, a storage queue called `webjobs-blobtrigger-poison`; check the current docs). Rajendra gets an alert, the library is patched and the file is re-sent. Every other PDF carried on normally.

**Failure 2: the whole app is cold when the drop starts.** At 10:00:00 the first few hundred PDFs wait a couple of extra seconds while instances start. Fans do not notice, because the QR code is already in the app from step (2). This is exactly why the PDF is a **background** job: a cold start there costs nothing that a fan can see.

**Failure 3: a function runs too long.** Functions are for **short** work. A refund that has to wait hours for the card payment partner does **not** fit in a single function call; it will hit the time limit or waste money waiting. That problem has its own answer: **Durable Functions**, in Flow 4.

> **Boundary check:** retries and poison queues protect you from **bad inputs** and **brief** blips. They do nothing for a dependency that is down for an hour: every file retries, fails and lands in the poison queue together. Alert on the poison queue's length, not just its existence, and keep a one-command way to re-send everything once the cause is fixed. A poison file can be innocent, too: if someone removes the app's role on the storage account, every file fails at once. [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison) covers how to tell the two apart.

### Flow 4: the refund workflow with Durable Functions

Plain functions forget everything when they finish. A refund needs **memory**: "I asked the partner, I am waiting for an answer, then I must release the seats and email the fan". **Durable Functions** adds that memory.

Think of a **careful manager with a diary**. Before each step, they write in the diary what they are about to do; after it, what happened. If they are called away mid-task, the next person opens the diary, reads it from the top, skips every step already marked "done" and carries on from the first unfinished line.

| In the diary story | In Durable Functions |
|---|---|
| The manager deciding what to do next | The **orchestrator** function |
| The people who do each task | **Activity** functions |
| The diary | The **history**, stored by Durable Functions |
| Re-reading the diary after an interruption | **Replay** |
| "Wake me in 24 hours" | A **durable timer** |
| "Tell me when the partner phones back" | An **external event** |

Here is one order's refund:

1. Finance marks the Monsoon Beats Manchester date as cancelled. An HTTP function starts one **orchestration** per order, with the instance ID `refund-{orderId}`. The function first checks whether `refund-{orderId}` already exists and only starts it if not, so a double-clicked button or a retried request does not create a second refund (and a completed refund is never started again).
2. The orchestrator records `RefundRequested` and calls the activity `RequestRefund`, which asks `payments-api` to refund the card. `payments-api` asks the card payment partner, using the order ID as the idempotency key.
3. The orchestrator then **waits** for an external event, `RefundConfirmed`, with a **durable timer** of 24 hours as a deadline. While it waits, **nothing is running** and nothing is billed for compute. The state sits in storage.
4. The partner confirms the refund to `payments-api`, which calls a small HTTP-triggered **webhook function** in the function app. The webhook **raises** `RefundConfirmed` on the instance `refund-{orderId}`.
5. The orchestrator wakes up, **replays** its history to rebuild where it was, and moves on.
6. It calls `ReleaseSeats`, which asks `booking-api` to append `SeatReleased` for each seat (the seat ledger from [Chapter 3](#arch-event-driven)), so the seats can be sold again.
7. It calls `EmailFan`, which asks `notify-worker` to tell the fan.
8. It records `RefundCompleted` and finishes. If the timer fires first, it stops at "needs a human" and finance looks at that order.

```text
  (1) start refund-7781
        |
        v
 +------------------+   (2)    +---------------------+
 | Orchestrator     | -------> | RequestRefund       |
 | refund-7781      |          | (activity) ->       |
 |                  |          | payments-api ->     |
 |                  |          | card payment partner|
 |  history:        |          +---------------------+
 |  [x] requested   |
 |  [ ] confirmed   |   (3) wait, max 24 h, no cost
 |  [ ] seats       |
 |  [ ] email       |  <-- (4) RefundConfirmed
 +------------------+       (payments-api calls the
                             webhook function)
        |  (5) replay history, carry on
        v
 +------------------+   (6)    +---------------------+
 | ReleaseSeats     | -------> | booking-api         |
 +------------------+          | SeatReleased        |
        |                      +---------------------+
        v  (7)
 +------------------+
 | EmailFan         | ---> (8) RefundCompleted
 +------------------+
```

The orchestrator on the left keeps a checklist, its history. Each tick in the box is a step that will **not** run again after a crash. The long wait in step (3) costs nothing, because no instance is held while waiting. When the webhook raises the event in step (4), the orchestrator replays, sees "requested" already ticked and goes straight to releasing the seats.

**The one rule beginners must learn.** Because the orchestrator replays its code from the top every time it wakes up, its code must make **the same decisions every time**. So inside an orchestrator:

- Do not read the clock with `DateTime.UtcNow`; use `context.CurrentUtcDateTime`.
- Do not create random numbers or new GUIDs directly; use the context's helpers.
- Do not call databases or HTTP APIs directly; put that work in an **activity**.

> **In plain English:** the orchestrator only decides what happens next; activities do the actual work.

> **Watch out!** Breaking the replay rule does not fail loudly on day one. It fails weeks later, when an orchestration replays and takes a different path from the first time. Most teams add the Durable Functions code analyser to the build to catch it early (check the current docs for the package name).

**Where the diary analogy breaks:** a manager reads the diary once after an interruption. The orchestrator re-reads it **every time it wakes**, so a very long diary is slow to re-read. An orchestration that loops for ever must start a fresh diary now and then; Durable Functions calls this `ContinueAsNew`.

**A worked example: refund-7781, wake-up by wake-up.** Each row is one time the orchestrator runs its code from the top.

| Wake-up | Why it woke | What replay finds in the history | What it does next |
|---|---|---|---|
| 1 | The starter function started it | Nothing | Schedules `RequestRefund`, then sleeps |
| 2 | `RequestRefund` finished | Refund requested | Starts the 24-hour timer and the wait for `RefundConfirmed`, then sleeps |
| 3 | `RefundConfirmed` raised, six hours later (illustrative) | Requested, confirmed | Cancels the timer, schedules `ReleaseSeats`, sleeps |
| 4 | `ReleaseSeats` finished | Requested, confirmed, seats released | Schedules `EmailFan`, sleeps |
| 5 | `EmailFan` finished | Every step done | Returns `RefundCompleted` |

The orchestrator's code runs five times. Each activity normally runs once. Between wake-ups, nothing runs at all.

> **Boundary check:** Durable Functions makes the **orchestration** survive crashes; it doesn't make **activities** run exactly once. An activity can run again if a worker crashes after doing the work but before its result is saved. So `RequestRefund` carries the order ID as an idempotency key, and `payments-api` honours it.

**Edge cases and exceptions:**

- **The confirmation arrives before the orchestrator waits.** A quick partner can raise `RefundConfirmed` while the orchestrator is still on step 2. Durable Functions buffers the event and delivers it when the wait starts.
- **Starting an ID that already finished.** Fixed instance IDs stop a second run while the first is going. Once `refund-7781` has completed, starting it again may begin a fresh run, depending on settings (check the current docs). So the starter checks the status first, and the key at `payments-api` is the backstop.
- **Changing the code while 9,000 orchestrations wait.** Replay runs the **new** code against the **old** history. Inserting or reordering activity calls breaks every instance in flight. Deploy breaking changes side by side, under a new orchestrator name or in a new app, or let the old ones drain first.

> **Mini-challenge:** to be kind to fans, someone adds three lines to `RefundOrder`, just before the email. A refund is confirmed at 21:58 UTC. What happens next?

```csharp
// Added to RefundOrder: don't email fans late at night
if (DateTime.UtcNow.Hour >= 22)
    await ctx.CreateTimer(ctx.CurrentUtcDateTime.AddHours(9), CancellationToken.None);
await ctx.CallActivityAsync("EmailFan", orderId, retry);
```

<details><summary>Answer</summary>

At 21:58 the hour is 21, so the orchestrator skips the timer and schedules `EmailFan`. When `EmailFan` finishes at, say, 22:00:30, the orchestrator wakes and replays from the top. Now `DateTime.UtcNow.Hour` is 22, so the replay takes the timer branch, which doesn't match the history ("next came `EmailFan`"). Durable Functions reports a non-deterministic orchestration and the instance fails. Use `ctx.CurrentUtcDateTime`, which returns the same recorded time on every replay. [Q38 on asynchronous request-reply with Durable Functions](#dp-interview-senior/h-q38-how-do-you-implement-asynchronous-request-reply-with-durable-functions-and-what-are-the-edge-cases) collects more edge cases like this one.

</details>

## The Microsoft / Azure Stack

### Every component, mapped

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Function host | **Azure Functions**, **Flex Consumption** plan, app `func-melapass-tickets-prod-uks` | Scale to zero, fast scale-out, always-ready instances, virtual network support | Functions Premium plan; Azure Container Apps |
| Language and model | **.NET 10**, isolated worker model | Current LTS; your code runs in its own process, separate from the host | Node.js, Python, Java |
| Ticket data and PDFs | **Azure Storage**, `stmelapassproduks`, blob containers `ticket-data` and `tickets` | Cheap, durable files; blob events built in | Cosmos DB for the data, storage for the PDFs |
| "A file arrived" | **Azure Event Grid** system topic on the storage account | Pushes blob events to the function quickly | Polling (slow, and not offered on Flex) |
| Refund workflow | **Durable Functions** extension | Checkpoints, durable timers, external events, retries | **Azure Logic Apps** for a drawn workflow |
| Workflow state | Durable Functions storage back end (an Azure Storage account by default) | Keeps the history that replay reads | The managed **Durable Task Scheduler** back end (check the current docs) |
| Payout schedule | **Timer trigger** | Runs once per schedule across all instances | **Container Apps job** on a schedule |
| Refund confirmation | **HTTP trigger**, called by `payments-api` | Turns the confirmation into a raised event | The Durable Functions built-in HTTP API for raising events |
| Card refunds | `payments-api` on **Azure Container Apps** | Only `payments-api` talks to the card payment partner, through its own refunds compartment ([Chapter 7](#arch-resilience)) | None: keep card calls in one service |
| Seat release | `booking-api` on **Azure Container Apps** | Only booking writes to `seat-events` | None: keep one writer |
| Secrets and identity | **Managed identity**, **Key Vault** `kv-melapass-prod-uks` | Identity-based connections, no keys in settings | Connection strings (avoid) |
| Monitoring | **Application Insights** `appi-melapass-prod-uks` | Traces each function run and each orchestration | Any OpenTelemetry back end |

**Why one function app for three jobs?** A function app is the unit you deploy and secure: its functions share one identity, one set of settings and one release. One small team owns all three jobs, so they live together.

> **Boundary check:** one app means one blast radius for releases and one identity holding the union of every function's permissions: the PDF renderer could, in principle, read `sqldb-booking`, because the payout job needs to. When a job gets a different owner, security need or release rhythm, give it its own app.

### The hosting plans, in plain English

Azure Functions can run on several **plans**. A plan decides how your functions get machines and how you pay. These are the facts that matter for a new app today:

| Plan | Scale to zero? | Idle cost | Good for | Notes |
|---|---|---|---|---|
| **Flex Consumption** | Yes | None, unless you keep always-ready instances | Most new event-driven and spiky apps | Generally available; **Linux only**; virtual network support; per-function scaling; always-ready instances (check the current docs for limits and memory sizes) |
| **Premium** (Elastic Premium) | No: at least one warm instance | You pay for warm instances all the time | Steady load that must never be cold | No cold starts on the warm instances |
| **Dedicated** (App Service plan) | No | You pay for the plan | Apps that share an existing App Service plan | Scales like a web app |
| **Consumption on Windows** | Yes | None | Existing Windows function apps | Unaffected by the Linux change below |
| **Consumption on Linux** (legacy) | Yes | None | Nothing new | **No new features** since 2025-09-30; **retires after 2028-09-30**. Do not start new apps here |

> **Watch out!** Many tutorials online still create Linux apps on the old Consumption plan. For a new app, choose **Flex Consumption**. If you inherit a Linux Consumption app, put its migration on the roadmap well before 2028-09-30.

MelaPass picks **Flex Consumption** for `func-melapass-tickets-prod-uks`: its three jobs are spiky (PDFs), rare (refunds) and scheduled (payouts), which is exactly the "mostly idle, sometimes very busy" shape that scale to zero rewards. Rajendra keeps a single always-ready instance only for the HTTP functions, so `payments-api` never waits on a cold start when it reports a refund.

**The everyday analogy:** mobile phone deals. Flex Consumption is pay as you go, with an optional bolt-on (always-ready instances). Premium is a contract with a minimum monthly spend. Dedicated is the family plan you already pay for. Linux Consumption is a tariff no longer sold. Where the analogy breaks: a tariff never changes how your calls behave, but a plan changes networking, scaling and limits, so test on the plan you'll run on.

**Choosing for two candidates** (the second is hypothetical):

| Candidate | Load shape | Plan | Why |
|---|---|---|---|
| `func-melapass-tickets-prod-uks` | Idle most of the day, huge spikes at drops | Flex Consumption | Scale to zero, fast scale-out, always-ready only for HTTP |
| A seat-availability feed that partners poll every second, all day | Steady, never idle | Container Apps with a warm minimum, or Premium | It would never reach zero, so it would only pay the cold-start tax |

**Edge cases and exceptions:**

- **Linux only means Linux libraries.** A PDF library that depends on `System.Drawing` (Windows-only on modern .NET) won't render on Flex Consumption. Pick a cross-platform library before the move, and test on the plan, not on a Windows laptop.

### The serverless siblings: Container Apps and Logic Apps

Azure Functions is not the only serverless option. Sudhir walks the team through the two siblings, because the right answer depends on the job.

**Azure Container Apps, scaled to zero.** A container app can set its **minimum replicas to 0**. It then scales out on HTTP traffic or on **KEDA scale rules** (for example, "one replica per 100 messages waiting on a Service Bus subscription") and back down to zero when idle (check the current docs for scale rule settings). That makes any container, in any language, behave in a serverless way. Container Apps also has **jobs**: containers that run to completion on a schedule, on demand or per event. At MelaPass:

- `tickets-worker` has scaled to zero since [Chapter 2](#arch-microservices), and the **analytics loader** from [Chapter 3](#arch-event-driven) does the same: minimum replicas 0. It sleeps overnight and wakes on the first `OrderPlaced` copy in the `analytics` subscription.
- `booking-api` and `catalogue-api` keep a **minimum of two replicas**, because a fan should never meet a cold start at checkout.

**Azure Logic Apps.** A workflow you design in a visual designer, built from **connectors** to hundreds of services (email, Teams, SharePoint, SQL, Service Bus and more). It comes in two flavours:

- **Consumption**: multi-tenant, one workflow per resource, pay per run. Serverless in the full sense.
- **Standard**: single-tenant, many workflows in one app, can run in your own network or on hybrid infrastructure.

At MelaPass, the venue partnerships team uses a Consumption logic app for **venue onboarding**: when a signed contract lands in a shared folder, it creates the venue record, posts in the team's channel and emails the venue a welcome pack. Nobody wrote any code, and the team changes the steps themselves.

**How to choose between the three:**

| Question | Azure Functions | Container Apps (scale to zero) | Logic Apps |
|---|---|---|---|
| What do you write? | Small functions in C#, JavaScript, Python, Java | Any container | A drawn workflow, little or no code |
| Best for | Event handlers, short jobs, code workflows (Durable) | Whole services and workers that idle a lot; scheduled or event jobs | Integrations between SaaS systems; approvals; business-owned flows |
| Long-running workflows | Durable Functions | Your own code, or Dapr workflow (check the current docs) | Built in |
| Who maintains it | Developers | Developers and platform team | Developers or trained business users |
| MelaPass example | PDFs, refunds, payouts | Analytics loader | Venue onboarding |

```mermaid
flowchart LR
  subgraph triggers["What wakes things up"]
    TW["Azure Container Apps<br/>tickets-worker"]
    ST["Storage Account<br/>stmelapassproduks"]
    EG["Azure Event Grid<br/>system topic"]
    PAYAPI["Azure Container Apps<br/>payments-api"]
  end
  subgraph func["func-melapass-tickets-prod-uks, Flex Consumption"]
    PDF["Azure Functions<br/>RenderTicketPdf"]
    REF["Durable Functions<br/>refund orchestrator"]
    HOOK["Azure Functions<br/>refund webhook"]
    PAY["Azure Functions<br/>NightlyVenuePayouts"]
  end
  BOOK["Azure Container Apps<br/>booking-api"]
  SQL["Azure SQL Database<br/>sqldb-booking"]
  KV["Key Vault<br/>kv-melapass-prod-uks"]
  AI["Application Insights<br/>appi-melapass-prod-uks"]
  TW -- "ticket JSON" --> ST
  ST -- "blob created" --> EG
  EG --> PDF
  PDF -- "PDF" --> ST
  PAYAPI -- "refund confirmed" --> HOOK
  REF -- "request refund" --> PAYAPI
  HOOK -- "raise RefundConfirmed" --> REF
  REF -- "release seats" --> BOOK
  PAY -- "read orders" --> SQL
  func --> KV
  func --> AI
```

One function app holds all three jobs. The PDF path runs from `tickets-worker` through storage and Event Grid into `RenderTicketPdf` and back to storage. The refund path runs from the orchestrator to `payments-api` for the card refund, back through the webhook when the refund is confirmed, and on to `booking-api` to release the seats. The payout timer reads orders from `sqldb-booking`. Every function signs in with the app's managed identity, reads secrets from Key Vault and reports to Application Insights.

**In plain English:** Functions runs small pieces of your code, Container Apps runs whole containers that can sleep, and Logic Apps runs workflows you assemble from ready-made parts.

**The everyday analogy:** feeding a wedding. Functions is a team of chefs who each cook one dish the moment it's ordered. Container Apps is a hired kitchen: bring your own equipment and recipes, and it shuts when empty. Logic Apps is a caterer with a fixed menu: quick to book, easy to change, but only what's on the menu.

> **Boundary check:** Logic Apps connectors are someone else's code, with their own throttling limits, and a workflow that fans out to 9,000 orders will meet them. Container Apps at zero replicas has a cold start too, often longer than a function's, because a whole container must start. Business-owned flows still need an owner, run history and an exported definition in source control.

> **Mini-challenge:** pick Functions, Container Apps or Logic Apps for each of three requests. (a) Every Friday, post a sales summary to the partnerships team's channel; the team wants to change the wording itself. (b) A Python service that re-scores fraud risk for every order: busy at drops, idle overnight, with a 1.5 GB model to load at start-up. (c) When a fan uploads a profile photo, make a small thumbnail.

<details><summary>Answer</summary>

(a) **Logic Apps**, Consumption: a schedule, a query and a post are all connectors, and the team can edit it. (b) **Container Apps**, with a KEDA rule on a Service Bus subscription. Zero replicas overnight is fine, because messages wait in the queue, but a 1.5 GB model is a slow cold start, so Rajendra raises the minimum to 1 before a drop. (c) **Functions** with a blob trigger through Event Grid: the same shape as `RenderTicketPdf`.

</details>

### Build it: a Flex Consumption function app with the Azure CLI

Shape only — check the current docs for exact flag names and supported runtime versions.

```bash
RG=rg-melapass-prod-uks
APP=func-melapass-tickets-prod-uks

# 1. Create the app on Flex Consumption (Linux only), .NET 10 isolated worker,
#    with a system-assigned managed identity instead of keys.
az functionapp create -g $RG -n $APP \
  --storage-account stmelapassproduks \
  --flexconsumption-location uksouth \
  --runtime dotnet-isolated --runtime-version 10.0 \
  --assign-identity '[system]'

# 2. Cap how far it can scale, so a runaway drop cannot flood the database.
az functionapp scale config set -g $RG -n $APP --maximum-instance-count 100

# 3. Keep one always-ready instance for the HTTP webhook only (the lobby lamp).
az functionapp scale config always-ready set -g $RG -n $APP --settings http=1

# 4. Identity-based connection to Service Bus: no connection string anywhere.
az functionapp config appsettings set -g $RG -n $APP --settings \
  "ServiceBus__fullyQualifiedNamespace=sb-melapass-prod-uks.servicebus.windows.net"

# 5. Then grant the app's identity the roles it needs (Storage Blob Data
#    Contributor on the storage account, Service Bus Data Receiver, and so on).
```

Step 2 is easy to forget. Serverless scales **out** happily, but whatever it talks to (a database, a partner API) may not. A maximum instance count is a cheap seatbelt. In production, MelaPass keeps all of this in Bicep, not in a script.

**A worked example: sizing the seatbelt** (illustrative numbers). If each instance's pool may open 10 connections to `sqldb-booking`, the cap of 100 instances allows 1,000 connections, far more than a small tier accepts (check the current docs for your tier's limit). Rajendra works backwards from what the database can spare. The cap is a number you derive, not one you guess.

> **Boundary check:** the maximum instance count limits instances, not executions. One instance can run several executions at once, so limit per-instance concurrency too where the trigger allows it, and keep rate limits inside `payments-api` to protect the partner.

## Real-World Use Case

**The Monsoon Beats Manchester refunds.**

The cancelled show from the start of this chapter becomes the first real job for the refund workflow. Three weeks after the laptop incident, it is ready, and Milind Dabholkar, the product manager, has a deadline: "Every fan refunded within 48 hours, and every fan told."

Pournima asks the question that matters. "If the function app crashes halfway through 9,000 refunds, how do we know where we got to?"

"We don't have to know," says Sudhir. "The orchestrator does. Every step it finishes is written to its history. After a crash it replays the history and carries on. That is the whole point."

Ganesh builds it in a week. The heart of it is one orchestrator per order:

```csharp
// RefundOrder.cs: one durable orchestration per order (isolated worker, Durable Functions).
// Shape only — check the current docs for exact API names.
[Function(nameof(RefundOrder))]
public static async Task<string> RefundOrder([OrchestrationTrigger] TaskOrchestrationContext ctx)
{
    string orderId = ctx.GetInput<string>()!;
    var retry = TaskOptions.FromRetryPolicy(
        new RetryPolicy(maxNumberOfAttempts: 5, firstRetryInterval: TimeSpan.FromSeconds(10)));

    // 1. RefundRequested: ask payments-api to refund the card (idempotency key = orderId).
    await ctx.CallActivityAsync("RequestRefund", orderId, retry);

    // 2. Wait for the confirmation webhook, but no longer than 24 hours.
    using var cts = new CancellationTokenSource();
    Task confirmed = ctx.WaitForExternalEvent<bool>("RefundConfirmed", cts.Token);
    Task deadline  = ctx.CreateTimer(ctx.CurrentUtcDateTime.AddHours(24), cts.Token);
    if (await Task.WhenAny(confirmed, deadline) == deadline)
        return "needs-human";            // finance checks this order by hand
    cts.Cancel();                        // confirmation won: stop the timer

    // 3. Put the seats back on sale, then tell the fan.
    await ctx.CallActivityAsync("ReleaseSeats", orderId, retry);   // SeatReleased
    await ctx.CallActivityAsync("EmailFan", orderId, retry);
    return "RefundCompleted";
}
```

Notice what is **not** in the code: no database of "where am I", no loop that checks every order, no try-again-tomorrow script. The orchestrator uses `ctx.CurrentUtcDateTime`, never the real clock, so replay always makes the same decision. Every real-world action lives in an activity, with a retry policy.

A small "starter" function reads the 9,000 cancelled orders and starts one orchestration each, with instance ID `refund-{orderId}`, in batches of 50 so the card payment partner is not flooded.

```mermaid
sequenceDiagram
  participant FIN as Finance
  participant ST as Starter function
  participant OR as RefundOrder orchestrator
  participant PA as payments-api
  participant CP as Card payment partner
  participant WH as Webhook function
  participant BK as booking-api
  FIN->>ST: Cancel the Manchester date
  ST->>OR: Start refund-7781
  OR->>PA: RequestRefund, key 7781
  PA->>CP: Refund the card, key 7781
  Note over OR: History saved, instance unloaded, no compute used while waiting
  CP-->>PA: Refund 7781 confirmed
  PA->>WH: Refund 7781 confirmed
  WH->>OR: Raise RefundConfirmed
  OR->>OR: Replay history, skip finished steps
  OR->>BK: ReleaseSeats for order 7781
  BK-->>OR: SeatReleased appended
  OR->>OR: EmailFan, then RefundCompleted
```

The sequence shows the moment that makes Durable Functions worth learning: between asking for the refund and hearing back, the orchestrator is **not running**. Its history is saved, and it uses no compute while it waits. When the webhook raises the event, it replays, skips what it has done and finishes.

**What happened on the night** (illustrative numbers):

| Measure | Laptop script (before) | Durable Functions (after) |
|---|---|---|
| Orders to refund | 9,000 | 9,000 |
| Time to request every refund | One night, then stopped at 4,112 | 41 minutes |
| Refunds confirmed within 48 hours | Unknown for two days | 8,977 |
| Orders needing a human | Every one, checked by finance | 23 (partner timeouts), listed automatically |
| Double refunds | None, thanks to finance | None, thanks to idempotency keys and instance IDs |
| Recovery after a crash | Start again and hope | The platform restarted twice during the run; nobody noticed |

That last row is the one Rajendra puts on a slide. The platform recycled instances twice during the run. Each time, orchestrations picked up from their last checkpoint. Nobody was paged.

The PDFs and payouts tell the same story more quietly. At the next drop, `RenderTicketPdf` scales out to dozens of instances in the first minutes and back to zero by mid-afternoon. `tickets-worker` shrinks to a small size, because it no longer renders anything. The payout timer runs **once** a night, and finance stops checking for triplicates. Ujwala's question in the next review is simply, "Why didn't we do this earlier?" Sudhir's answer: "Because in month 2 we had one service and one job. Serverless earns its keep when you have many small, spiky jobs. Now we do."

**Elsewhere in industry:** most photo-sharing and document apps use the same shape for thumbnails and previews: a file lands in storage, an event fires, a function makes the small version and goes back to sleep, so the app pays for image processing only when people upload.

> **Boundary check:** the 41 minutes was a choice: batches of 50 kept the card payment partner comfortable. The partner's rate limit, not the platform, sets the pace. And the workflow guaranteed that every order ended in a **known** state, not that every refund succeeded: 23 still needed a person.

**Edge cases and exceptions:**

- **The partner confirms twice.** Partners retry their callbacks, so `RefundConfirmed` may be raised twice. Once the orchestrator is past the wait, the extra event is never used (check the current docs for your version). The webhook still returns success, or the partner keeps retrying.
- **A late confirmation after "needs-human".** A few of the 23 confirm on day two, after their orchestrations have finished. Finance reconciles the partner's records against the "needs-human" list, so those fans are marked refunded, not refunded twice. See [Idempotency keys: making "pay" safe to retry](#fin-payments/h-idempotency-keys-making-pay-safe-to-retry).

> **Mini-challenge:** halfway through the run, Rajendra restarts the function app to apply a setting. About 4,000 orchestrations are waiting for `RefundConfirmed`, and about 300 are in the middle of `RequestRefund`. What happens to each group?

<details><summary>Answer</summary>

The 4,000 waiting ones notice nothing: their state is in storage and they wake when their events arrive. The 300 are the interesting group. Any `RequestRefund` whose result wasn't saved runs again after the restart, so `payments-api` may be asked twice for one order. The idempotency key (the order ID) makes the partner return the first result instead of refunding again. That is the "nobody noticed" row in the table, and it works only because the key was there.

</details>

## Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| **Scale to zero**: no cost for idle time on spiky or rare jobs | **Cold starts**: the first request after a quiet spell is slower |
| Scales out quickly and automatically for spikes like a ticket drop | Scales out so well it can flood a database or partner API unless you cap it |
| No machines to patch, size or watch | Less control over the machine, runtime versions and network details |
| Triggers and bindings remove plumbing code | Bindings hide details; complex cases still need the SDK |
| Durable Functions makes long workflows crash-safe | Durable orchestrators have replay rules that surprise beginners |
| Each job is isolated: a PDF bug cannot take down checkout | Many small functions are harder to trace and reason about as a whole |
| Cheap at low volume | At steady, high volume, an always-on service can be cheaper |
| Timer triggers run once, however many instances exist | Execution time limits make very long single runs a poor fit |

**Use it when:**

- The work is **event-driven**: a file lands, a message arrives, a webhook calls.
- The load is **spiky** or **mostly idle**, so scale to zero saves real **cost**.
- The job is **short** and **stateless**, like rendering one PDF or resizing one image.
- The job runs on a **schedule** and must run exactly once per schedule.
- You need a **long-running workflow** with waits, retries and human steps, and want it in code (Durable Functions).
- Your **team** wants to spend its time on business code, not on running machines (**operations**).

**Avoid it when:**

- The endpoint is **latency-critical** and user-facing all day, like checkout. A cold start there is a fan staring at a spinner. Use Container Apps or App Service with warm minimum replicas.
- The load is **steady and high**, around the clock. You are paying per use for something that is always in use, and an always-on service is often cheaper and simpler.
- A single run needs to go on for a **very long time** in one piece (long video encodes, big batch transforms). Use a Container Apps job or a batch service instead.
- You need **full control** of the runtime, the operating system or unusual network set-ups.
- Your team is new to events and the **complexity** of many tiny functions, each with its own trigger, would be harder to run than one well-built worker.
- Your downstream systems cannot cope with sudden **scale-out**, and you cannot cap it.

**Rule of thumb:** go serverless for work that is spiky, short or scheduled; keep always-busy, user-facing paths on always-on compute.

> **Boundary check:** these pros and cons are about the **shape of the load**, not fashion. The same function can be right in month 13 and wrong in year three, when a spiky job becomes constant. Scale to zero saves money only when there is a zero to scale to, so review the plan when the load shape changes, not only when the bill does.

> **Mini-challenge:** Rupali has two image jobs: (a) resize a venue's uploaded logo, a few times a week; (b) draw a seat-map image on every event page view, tens of thousands a minute at a drop. Which belongs in a function, and what would you do with the other?

<details><summary>Answer</summary>

(a) is a textbook function: rare, short, and nobody waits on it. (b) is user-facing, constant during a drop, and draws the same map again and again. Don't render per view at all: render when seats change and serve the stored image from a cache. [Chapter 5](#arch-cqrs) applies the same "build the read once" idea to availability.

</details>

> 🔗 **Deep dive:** [2. Azure Functions: the taxi](#services-compute/h-2-azure-functions-the-taxi) places Functions among the other compute options, [Azure Functions](#azs-compute/h-azure-functions) gives the production configuration, and [Workflows: Logic Apps vs Functions vs Data Factory vs Fabric Data Factory](#azs-integration/h-workflows-logic-apps-vs-functions-vs-data-factory-vs-fabric-data-factory) compares the workflow tools side by side.

## Common mistakes

1. **Starting new Linux apps on the old Consumption plan.** Copied tutorials still do it. **Fix:** use **Flex Consumption** for new apps; plan migrations for Linux Consumption apps before it retires after 2028-09-30.
2. **Putting a timer inside a service that scales.** Every replica runs the timer, as MelaPass's triple payout showed. **Fix:** use a Functions **timer trigger** (one run per schedule) or a scheduled Container Apps job, and make the job idempotent anyway.
3. **No maximum instance count.** A drop scales the function to hundreds of instances, which then open hundreds of database connections. **Fix:** cap the instance count, and size it against what your database and partners can take.
4. **Putting checkout on a cold-starting function.** The first fan after a quiet spell waits. **Fix:** keep latency-critical paths on always-on compute, or keep always-ready instances for those functions only.
5. **Doing real work inside a Durable orchestrator.** Calling a database or `DateTime.UtcNow` in the orchestrator breaks replay, sometimes weeks later. **Fix:** orchestrators decide, activities do; use `context.CurrentUtcDateTime`.
6. **Creating a new client on every run.** A new HTTP, Service Bus or Cosmos DB client per execution slows every call and can exhaust connections. **Fix:** create clients once, through dependency injection, and reuse them.
7. **Treating "serverless" as "no operations".** Functions still fail, poison messages still pile up, costs still surprise. **Fix:** alerts on failures and poison queues, Application Insights on every app, and a budget alert on the resource group.
8. **Forgetting idempotency.** Triggers retry, partners retry, people press buttons twice. **Fix:** give every external action an idempotency key (order ID, venue plus date) and use fixed orchestration instance IDs.
9. **Writing a function's output into the container that triggers it.** Every output starts another run. **Fix:** separate input and output containers, narrow path patterns and an Event Grid filter on the input container.

## Key takeaways

- **Serverless means you do not manage the servers**, the platform scales your code with demand, and you pay by use, including **nothing for idle time** when it scales to zero.
- Every function has **one trigger** (what starts it) and any number of **bindings** (what it reads and writes without plumbing code).
- **Cold starts** are the price of scale to zero. Soften them with always-ready instances, light start-up and by keeping latency-critical paths elsewhere.
- **Flex Consumption** is the plan to start with for new function apps. It is Linux only. **Linux Consumption** gets no new features and retires after 2028-09-30; Windows Consumption is unaffected.
- At MelaPass in month 13, `func-melapass-tickets-prod-uks` runs three jobs: **ticket PDFs** (blob trigger via Event Grid), **refunds** (Durable Functions) and **nightly venue payouts** (timer trigger).
- **Durable Functions** gives code workflows a memory: an orchestrator that checkpoints every step, waits for free with **durable timers** and **external events**, and replays after a crash.
- The orchestrator's golden rule: **orchestrators decide, activities do**. Keep orchestrator code deterministic.
- **Container Apps** scaled to zero and **Logic Apps** are serverless siblings: pick Container Apps for whole services and jobs in any language, and Logic Apps for connector-heavy, business-owned workflows.
- Serverless fits **spiky, short or scheduled** work. It does not fit always-busy, latency-critical paths like checkout.

## Check yourself

1. Pournima's new function needs to run every 15 minutes, read new venue records and post them to the analytics team. What trigger does it need, and how many triggers can it have?

<details><summary>Answer</summary>

A **timer trigger**, with an NCRONTAB schedule such as `0 */15 * * * *`. Every function has **exactly one** trigger. It can have several **bindings** for the data it reads and writes.

</details>

2. Why did the payout timer inside the monolith run three times, and why does the Functions timer trigger not?

<details><summary>Answer</summary>

The timer was ordinary code inside the web app, so each of the three App Service instances ran its own copy. The Functions timer trigger takes a lock in the app's storage account so **only one instance** runs each scheduled occurrence, however many instances exist.

</details>

3. Rupali Gadre, the mobile developer, wants the app's "find my tickets" endpoint to move to a Flex Consumption function to save money. What should Sudhir warn her about, and what are her options?

<details><summary>Answer</summary>

**Cold starts.** After a quiet spell, the first fan would wait while an instance starts. Options: keep the endpoint on Container Apps with a warm minimum of replicas; or, if it moves to Functions, keep **always-ready instances** for that function (which costs money while idle) and keep its start-up light.

</details>

4. In the refund orchestrator, why must the code use `ctx.CurrentUtcDateTime` instead of `DateTime.UtcNow`?

<details><summary>Answer</summary>

Because the orchestrator **replays** its code from the start each time it wakes up. `DateTime.UtcNow` would return a different time on each replay and could take a different path. `ctx.CurrentUtcDateTime` returns the same recorded value on every replay, so the decisions stay the same.

</details>

5. The venue partnerships team wants to change their onboarding steps every few weeks without asking developers. Functions, Container Apps or Logic Apps?

<details><summary>Answer</summary>

**Logic Apps**, probably on the Consumption plan. The steps are mostly connectors (files, email, Teams, a database), the team can change them in the visual designer, and it is billed per run. Functions or Container Apps would need developers for every change.

</details>

## Where to go deeper

- [2. Azure Functions: the taxi](#services-compute/h-2-azure-functions-the-taxi): where Functions sits among App Service, Container Apps and AKS.
- [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment): the Container Apps side of the story, including scale to zero.
- [Azure Functions](#azs-compute/h-azure-functions): production settings, plans and checklists from the Azure Services Field Guide.
- [Azure Logic Apps](#azs-integration/h-azure-logic-apps): Consumption vs Standard and agent workflows in depth.
- [Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in): how scale to zero behaves for message consumers.
- [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum): KEDA rules and minimum replicas from the System Design track.
- [Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions): a longer Durable Functions workflow with compensations.
- Next in this track: [Chapter 5 · CQRS](#arch-cqrs), where the event page's 50,000 views a minute get their own read model.

## Sources

- Azure Functions hosting options: https://learn.microsoft.com/azure/azure-functions/functions-scale
- Flex Consumption plan: https://learn.microsoft.com/azure/azure-functions/flex-consumption-plan
- Triggers and bindings concepts: https://learn.microsoft.com/azure/azure-functions/functions-triggers-bindings
- Event-driven scaling in Azure Functions: https://learn.microsoft.com/azure/azure-functions/event-driven-scaling
- Timer trigger for Azure Functions: https://learn.microsoft.com/azure/azure-functions/functions-bindings-timer
- Trigger Azure Functions on blob containers using an event subscription: https://learn.microsoft.com/azure/azure-functions/functions-event-grid-blob-trigger
- .NET isolated worker model guide: https://learn.microsoft.com/azure/azure-functions/dotnet-isolated-process-guide
- Durable Functions overview: https://learn.microsoft.com/azure/azure-functions/durable/durable-functions-overview
- Durable orchestrator code constraints: https://learn.microsoft.com/azure/azure-functions/durable/durable-functions-code-constraints
- Azure Functions best practices: https://learn.microsoft.com/azure/azure-functions/functions-best-practices
- Scaling in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/scale-app
- Jobs in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/jobs
- Logic Apps, single-tenant vs multitenant: https://learn.microsoft.com/azure/logic-apps/single-tenant-overview-compare
