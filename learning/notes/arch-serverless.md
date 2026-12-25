---
title: Chapter 4 · Serverless architecture
track: Architecture Patterns on Azure
date: 2026-12-06
summary: How MelaPass moves ticket PDFs, refund batches and nightly venue payments to Azure Functions on Flex Consumption, runs refunds as a Durable Functions workflow, and learns triggers, bindings, scale to zero and cold starts, with Container Apps and Logic Apps as other serverless options, explained for beginners.
---

Which lamp in your home or office is on right now, with nobody in the room? You pay for it all the same. After this page, you can run small jobs on machines that exist only while there is work. And you know which jobs don't belong there.

## Learning objectives

After reading this page, you'll be able to:

- Explain what serverless means, and what it doesn't mean.
- Choose a trigger and binding for a small job.
- Describe scale to zero and cold starts.
- Explain how Durable Functions keeps its place in a long process.
- Choose when not to use serverless.

## In short

**Serverless** does not mean "no servers". It means **you do not look after the servers**. You give Azure a small piece of code and say "run this when *that* happens".

Azure finds a machine and runs your code. It adds more machines when work piles up. When there is nothing to do, it runs **nothing at all**, so you pay nothing for idle (waiting) time.

In [Chapter 3](#arch-event-driven), MelaPass learned to announce events instead of calling other services directly. Events suit serverless very well. A message arrives, a file is saved, or the clock shows 2:00. Then a function (a small piece of code) wakes up to handle it.

This chapter follows MelaPass in **month 13**. Three difficult jobs move to **Azure Functions** on the **Flex Consumption** plan:

- making ticket PDFs;
- refunding a cancelled show;
- paying venues every night.

The refunds become a **Durable Functions** workflow (a series of steps). It survives crashes and waits patiently for the card payment partner. You will also see when serverless is the wrong tool. And you will meet two other serverless options: **Azure Container Apps** that can reduce to zero copies, and **Azure Logic Apps**.

## Words you need

| Word | Simple meaning |
|---|---|
| Serverless | Azure looks after the servers. You only give it code |
| Function | A small piece of code that does one job |
| Trigger | The thing that starts a function |
| Binding | A ready-made way to read or write data |
| Instance | One running copy of your function app |
| Scale out | Add more copies when there is more work |
| Scale to zero | Run no copies when there is no work |
| Cold start | The delay while a new copy starts |
| Orchestrator | The function that decides the next step in a workflow |
| Activity | A function that does one step of the real work |
| Replay | Run the code again from the top, skipping finished steps |
| Idempotency key | A unique label that stops an action happening twice |
| Poison queue | A place for messages that keep failing |
| Lease | A lock that ends after a set time |

## The MelaPass moment

It is 06:40 on a grey Tuesday. Amit opens his laptop on the kitchen table. The terminal (command window) has stopped.

The last line says `Refunding order 4,112 of 9,000...` and the cursor blinks after it. Did 4,112 go through? Did 4,113 start?

The laptop went to sleep in the night and left no note. By nine, a finance analyst is asking the question nobody can answer: "Which fans have their money back?"

That morning is where this chapter starts.

It is **month 13**. The `OrderPlaced` fan-out (one event sent to many readers) from [Chapter 3](#arch-event-driven) is working. Checkout is fast. `catalogue-api` has just moved to Container Apps, and `booking-api` follows next month. This chapter draws `booking-api` as it runs after the move. But three jobs keep Suresh, the on-call engineer, awake.

**Job 1: ticket PDFs.** Since [Chapter 2](#arch-microservices), `tickets-worker` does two jobs for every order:

- It **issues** the ticket. This is a quick database write and a `TicketIssued` event.
- It then **draws** the PDF with the fan's name, seat and QR code. This is heavy work: lots of memory and CPU for about a second per ticket.

Because of the drawing, every `tickets-worker` replica (running copy) needs a lot of memory. Its container image also carries a large PDF library.

At this year's **Holi Colour Run** drop, about 30,000 fans arrive in the first minute. `tickets-worker` grows to its limit of 30 replicas, and the `tickets` subscription still has a queue for several minutes. A ticket takes milliseconds to issue. But fans wait, because the PDFs in front of them take seconds to draw.

The drawing code is also the same kind of code that leaked memory and broke checkout in month 9. Suresh wants it to be able to fail on its own, away from ticket issuing.

**Job 2: refunds.** Storm damage closes the venue for one **Monsoon Beats** date in Manchester, and the show is cancelled. 9,000 orders need refunds. Today, refunds are a script that Amit runs from his laptop, at night, one order at a time.

At order 4,112, his laptop goes to sleep. In the morning, nobody is sure which orders were refunded. Finance needs two days to check every one against the card payment partner's records.

No fan is refunded twice, but only because finance was careful, not because the system was.

**Job 3: nightly venue payouts (payments).** Every night at 02:00, MelaPass works out what it owes each venue for yesterday's sales. Then it sends payout instructions to the card payment partner. Amit wrote this as a background timer inside the App Service app of the monolith (one big program), `app-melapass-web-prod-uks`. That was a sensible shortcut in the early days.

By month 12, that app runs on three instances (copies). One morning, finance sees **three** identical payout instructions for every venue. They stop them before any money moves. Nobody did anything wrong. The timer just ran in every copy of the app, exactly as written.

Sunita, the CEO, says it clearly in the Monday review. "Our ticket workers are sized for drawing pictures, our payouts run three times, and our refunds need someone's laptop to stay awake."

Neha, the junior developer, asks the simple question: "Why not just add a bigger server for PDFs, and a separate small server for the payouts?"

Arjun, the principal cloud architect, answers with a question. "How often is that bigger server busy?"

"During drops," says Neha. "A few hours a month."

"So you would pay for it all month, to use it for a few hours. You would still have to update it and watch it. And before every drop you must decide how big is 'big enough'. What if the server existed only while there was work? And what if there were as many servers as the work needed?"

He writes three lines on the whiteboard:

- **Ticket PDFs:** a function that wakes up when ticket data arrives, makes one PDF and goes back to sleep.
- **Refunds:** a workflow that remembers every step it has done. So after a crash it means "carry on", not "start again".
- **Payouts:** a timer that runs **once** per night, however many other things are running.

"That is serverless," he says. "It depends, and here is on what. It fits jobs that are **short**, **spiky** (sudden bursts) or **scheduled**. It does not fit checkout, which must answer in milliseconds all day. We are not moving checkout."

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

On the left are three jobs that run on machines MelaPass pays for all day, or on a laptop. On the right are the same jobs as functions in one function app, `func-melapass-tickets-prod-uks`. It uses machines only while there is work.

## The Simple Concept

Think of the **motion-sensor lights** in an office corridor.

Nobody presses a switch. When someone walks in, the sensor notices and the lights come on. When the corridor has been empty for a while, they turn off by themselves.

The building pays only for the electricity used while someone was there. When a crowd walks through, every light comes on. The building team looks after the wires, the bulbs and the sensors. The people walking through never think about them.

There is one small problem. The **first** person into a dark corridor waits a moment for the lights to come on. Everyone after them walks into a lit corridor. Some buildings leave **one lamp always on** near the entrance, so nobody ever walks into total darkness.

That is **serverless**:

- Code runs **when something happens**.
- It grows with the crowd.
- It switches off when nobody is there.
- You pay for what you use.
- The cloud company looks after the machines.

| In the corridor | In serverless | At MelaPass |
|---|---|---|
| The motion sensor | A **trigger**: the thing that starts the code | "A ticket data file arrived", "02:00 every night" |
| The light | A **function**: one small piece of code for one job | `RenderTicketPdf`, `NightlyVenuePayouts` |
| More lights for a crowd | **Scale out**: more instances when work piles up | Many PDF makers during a drop |
| Lights off in an empty corridor | **Scale to zero**: no instances, no idle cost | Nothing running on a quiet night |
| The flicker before the light comes on | A **cold start**: the delay while a new instance starts | The first PDF after a quiet spell is a little slower |
| The lamp always on in the lobby | An **always-ready instance** | One warm instance kept for the functions that need it |
| The electricity meter | **Pay per use** billing | Billed for executions and the memory they use |
| The building team | The **platform** (Azure) | Updates, machines, scaling |

> **In plain English:** serverless means "run my code when this happens, as many copies as needed, and none when nothing is happening".

Corridor lights never talk to anything else. But functions do. A crowd that switches on a hundred lights also sends a hundred instances to the same database at once.

**A worked example: one night of payouts** (illustrative numbers). In the monolith, the payout job ran three times, on machines that were on all day. As a function, it works like this:

- At 01:59, there are zero instances.
- At 02:00 the timer fires and one instance starts. The cold start takes a second or two.
- By 02:03 it has paid 138 venues.
- A few minutes later Azure removes the instance, and the count is zero again.

MelaPass pays for the run, not for the whole night (check the current docs for how Flex Consumption measures it). The cold start costs two seconds that nobody is waiting for.

> **Boundary check:** scale to zero saves money only when the work is idle most of the time. A job that is busy 20 hours a day gains little from switching off for four. Serverless also does not make the work smaller. A slow PDF is just as slow. You only stop paying for the gaps.

### What serverless is, and what it is not

Serverless is a **way of running code**, not one product. On Azure, three products offer it:

- **Azure Functions**: small pieces of code started by triggers. This is the main subject of this chapter.
- **Azure Container Apps**: whole containers that can **scale to zero** when idle. They wake up on HTTP traffic or a queue.
- **Azure Logic Apps**: workflows you draw on screen, using ready-made connectors (links to other services), with little or no code.

Serverless is **not** "free", "infinitely fast" or "no operations" (no running work). You still own your code, its logs, its alerts, its security and its bill. For example, when a PDF fails at night, the alert still goes to Suresh. You only stop owning the machines.

**An everyday example:** taking a taxi instead of owning a car. You have no servicing, insurance or parking, but you still choose where to go and pay the fare. No taxi company sends 500 cabs because 500 friends sent a text at once. But Functions will, unless you set a limit.

Here is a real example of what you still own. The Azure Functions in-process model (your code runs inside Azure's own process) reached end of support on 10 November 2026. Any team still on it had to move to the isolated worker model, which MelaPass uses. "Serverless" never meant "no upgrades".

> **Boundary check:** "serverless" describes who runs the machines, not how your code behaves. It does not make code stateless (keeping no memory), fast or safe to retry. That is still your design job.

### Triggers and bindings, the two ideas that make Functions feel easy

**A trigger** is what starts a function. Every function has **exactly one**. Common ones are:

| Trigger | Starts the function when... | MelaPass example |
|---|---|---|
| **HTTP** | A web request arrives | The refund confirmation from `payments-api` |
| **Timer** | A schedule says so | Nightly venue payouts at 02:00 |
| **Service Bus** | A message lands on a queue or subscription | An `OrderPlaced` copy (possible, not used here) |
| **Event Grid** | An Event Grid event arrives | A blob (file) is created in the storage account |
| **Blob** | A file lands in a storage container | Ticket data arrives in `ticket-data` |
| **Cosmos DB** | New items appear in the change feed (list of changes) | A new seat event in `seat-events` |
| **Durable orchestration** | A workflow is started or resumed | The refund workflow |

**A binding** is a way to read or write data **without writing the connection code yourself**. Think of an **in-tray** and an **out-tray**. With an input binding, the data is given to you when you start.

With an output binding, you put the result in the tray and the platform delivers it. A function can have several bindings, or none.

For example, a **blob trigger** starts `RenderTicketPdf` and gives it the ticket data. The function returns the PDF bytes, and a **blob output binding** saves them to the `tickets` blob container (folder). The function contains **only** the PDF drawing code. It has no storage client, no upload code and no retry loop.

A real in-tray never gives you the same letter twice. But a trigger can. Most triggers deliver **at least once**, so the same file or message can start your function twice. Write every function as if this can happen.

**A worked example: one ticket through the bindings** (this shows the shape only, so check the current docs for binding syntax):

- `tickets-worker` writes `ticket-data/T-7781-1.json`.
- The trigger's path pattern, `ticket-data/{ticketId}.json`, sets `ticketId` to `T-7781-1`.
- The function returns PDF bytes.
- The output path `tickets/{ticketId}.pdf` saves them as `tickets/T-7781-1.pdf`.

The name passes from in-tray to out-tray without any connection code.

> **Aha!** Bindings are why a function can be ten lines long. But they can also trap beginners. If you need full control (your own retries, batching, transactions), use the SDK client (the Azure code library) directly. Bindings are for the simple path.

> **Boundary check:** a binding is one read or one write with the platform's default behaviour. It gives you no transaction across two bindings. If the PDF output succeeds and a second output fails, the first is not undone. For example, the file is saved, but the message "PDF ready" never goes out. Use the SDK client when two writes must agree, or when you need conditional writes, batching or your own retry rules.

**Edge cases and exceptions:**

- **Writing into the container you watch.** Every output becomes a new input and starts another run. Keep inputs and outputs in separate containers, as MelaPass does with `ticket-data` and `tickets`. Also filter the event subscription to the input container.
- **Overwrites start it again.** A fan corrects their name, and `tickets-worker` writes `T-7781-1.json` again. A new "blob created" event arrives and the PDF is made again. MelaPass wants that. If you do not, compare a version or hash (short fingerprint) in the file before doing the work.

> **Mini-challenge:** Neha writes a practice function. The trigger path is `ticket-data/{name}`. The output path is `ticket-data/{name}.pdf`, "so everything for one ticket stays together". In the test, the poison queue fills up as fast as tickets arrive. Why?

<details><summary>Answer</summary>

Each PDF is a new blob in the watched container. `{name}` matches anything, so every PDF starts the function again. It tries to read `T-7781-1.json.pdf` as ticket JSON, fails, retries and ends up in the poison queue.

If the code had accepted it, it would loop for ever. The fix: separate containers, a narrow path such as `ticket-data/{ticketId}.json`, and an Event Grid filter on the input container.

</details>

## How It Works (The Flow)

Three jobs move to functions, one after the other. The refunds come last, because they need a memory.

> [!TIP]
> Start with the first flow. A **trigger** is what starts a function, and most of the other ideas build on it.

### Flow 1: a ticket PDF (trigger, binding, scale out)

1. A fan places an order. `tickets-worker` receives the `OrderPlaced` copy from the `tickets` subscription, as in [Chapter 3](#arch-event-driven), and issues the ticket.
2. `tickets-worker` saves a small JSON file with the ticket details (fan name, event, seat, QR code data). It goes into the `ticket-data` container in the storage account `stmelapassproduks`. Then it publishes `TicketIssued`. The app can already show the QR code.
3. Azure Storage raises a "blob created" event. The **Event Grid system topic** (event channel) on the storage account delivers it to the function app `func-melapass-tickets-prod-uks`.
4. The platform starts `RenderTicketPdf`, or reuses a warm (already running) instance. If thousands of files arrive at once, it starts **many** instances at the same time.
5. The **blob trigger** gives the function the ticket JSON. The function draws the PDF.
6. The function returns the PDF bytes. The **blob output binding** saves them as `tickets/{ticketId}.pdf` in the `tickets` blob container, where [Chapter 2](#arch-microservices) already kept them.
7. The fan taps "Download PDF" in the app and gets the file.
8. When files stop arriving, the instances become idle. After a while, the app **scales to zero**.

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

Read it from top to bottom. The ticket worker is free again after step (2):

- In step (2), `tickets-worker` saves the ticket data and moves on. It no longer makes any PDF.
- In step (3), Event Grid announces the new file.
- In step (4), the function app starts as many instances as the waiting work needs.
- In step (5), each one makes a PDF.
- In step (6), the output binding saves it.

On Flex Consumption, the blob trigger uses Event Grid to learn about new files. That is why the Event Grid system topic is in the middle. Check the current docs for the exact setting.

**In plain English:** the ticket worker drops a note in a tray and walks away. As many temporary helpers as there are notes turn them into PDFs.

**An everyday example:** a wedding photographer takes a quick photo of each guest at the door. Then the memory cards go to a studio that prints the albums later. Nobody waits at the door for their prints.

But a studio has a fixed number of printers. The function app adds more PDF makers, many at a time, up to the limit you set.

> **Boundary check:** Event Grid gives you speed. It does not keep the order, and it does not promise only one delivery. PDFs finish in any order, and an event may arrive twice. For example, the ticket from 10:00:05 may be ready before the ticket from 10:00:01. The design also depends on the PDF being background work. If a fan had to wait for it at the gate, cold starts would matter again.

**Edge cases and exceptions:**

- **The same file, twice.** Event Grid delivers at least once. The PDF is saved under a fixed name, `tickets/{ticketId}.pdf`. So a second run replaces the file with the same content and does not make a second ticket.
- **The fan is faster than the PDF maker.** A fan who taps "Download PDF" at 10:00:05 may be too early. The app shows "Your PDF is on its way", not a "404 not found" page.
- **Event Grid cannot reach the function.** It retries with longer waits for a limited time. Then it drops the event, or sends it to a dead-letter place (for failed messages) if you set one up (check the current docs for the limits). A nightly check compares `ticket-data` with `tickets` and finds any ticket without a PDF.

### Flow 2: scale to zero and the cold start

Look at the night first, and then at 10:00. This is one whole day of `RenderTicketPdf` instances, as a rough chart.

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

At night, the count is **zero**: no PDFs, no instances, no cost for idle time. A few tickets arrive slowly in the morning, so one instance wakes up now and then. At 10:00, the drop arrives and the platform adds instances quickly. By lunchtime, it is back to one or none.

Waking up has a price: the **cold start**.

```text
 Cold (no instance running):
 |--start machine--|--load runtime--|--load code--|--run--|
 <------------------- fan waits for all of it ----------->

 Warm (instance already running):
                                                  |--run--|
```

A cold start is the time needed **before** your code runs. Azure must find a machine, start the Functions runtime (the engine), load your code and open connections. For a PDF that nobody is waiting for, a second or two does not matter.

For a web address that a fan is waiting on, it can matter.

There are four simple ways to reduce it:

- **Keep instances ready.** Flex Consumption lets you keep a number of **always-ready instances** for chosen functions. This is the lamp left on near the entrance. You pay for them even when idle, so keep the number small.
- **Start light.** Keep the deployment package small and avoid heavy work at start-up. Create clients (Service Bus, Cosmos DB, HTTP) **once**, then reuse them.
- **Choose the right job.** Put very busy, speed-sensitive services like checkout on Container Apps with a minimum number of replicas. Do not put them on a function that may be cold.
- **Warm up before a known rush.** Before a big drop, Suresh raises the always-ready count for the functions that fans depend on. He lowers it afterwards.

> **Watch out!** "Scale to zero" and "always fast" work against each other. Every always-ready instance makes the first request faster and the bill bigger. Decide for each function, not for the whole app.

**A worked example: how many instances to keep ready** (illustrative numbers). Suresh measures the refund webhook (a web address that another system calls). It takes about 1.8 seconds cold, mostly creating clients, and 40 ms warm.

One always-ready instance for the HTTP group keeps `payments-api` away from the slow path. The price is one instance running all month. He pays it for HTTP, and not for PDFs, where nobody is waiting.

> **Boundary check:** always-ready instances remove cold starts only up to their number. If 50 requests arrive at once and one instance is ready, the rest may wait. Warming up early helps only for rushes you can predict.

**Edge cases and exceptions:**

- **Functions scale in groups.** On Flex Consumption, all HTTP functions in one app scale together. So do the blob (Event Grid) functions, and so do the Durable functions. Other triggers scale on their own. So `http=1` covers every HTTP function in the app (check the current docs for the group names).
- **The cold start is often caused by your own code.** Loading a big set of fonts or reading ten secrets at start-up all add time. Measure start-up time in Application Insights before you pay for always-ready instances.

### Flow 3: the nightly payout (timer that runs once)

1. At 02:00 UTC, the **timer trigger** on `NightlyVenuePayouts` fires. The schedule is written as an NCRONTAB expression (a short text format for times), `0 0 2 * * *` (seconds, minutes, hours, day, month, day of week).
2. The Functions host makes sure that **only one instance** runs a timer at a time. It uses a lock (a lease) in the app's storage account. However many instances the app has, the payout runs once.
3. The function reads yesterday's completed orders from `sqldb-booking`, totals them per venue and writes a payout file to storage.
4. It asks `payments-api` to send one payout instruction for each venue to the card payment partner. The **venue ID plus the date** is the idempotency key, so a retry can never pay twice.
5. The function app may be down at 02:00. Then the timer sees the missed run when it starts again, and runs it once (check the current docs for the exact behaviour).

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

Amit's triple payout was not fixed by "be more careful". It was fixed by moving the timer out of a service that makes copies, into a trigger that is designed to run once.

**In plain English:** a scheduled job should run once for each scheduled time, not once for each copy of the app. An idempotency key protects you if it ever runs twice anyway.

**An everyday example:** a hotel's wake-up call desk. Three receptionists are working, but only the one holding the call book rings room 214 at 06:00. Without the book, all three ring, just as the monolith did to the venues.

But the lock is a lease with a time limit. Suppose the holder freezes and does not hand it over. Another instance can take the lease after it ends, so two runs can briefly happen together.

That is why you must have the idempotency key. [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) shows the full story.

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

Both instances wake at 02:00. Only the one that gets the lock runs the job. The other one skips it quietly. `payments-api` still checks the key on every payout.

> **Boundary check:** the lock makes the **trigger** fire once per schedule inside one function app. It does not stop someone running it again by hand, or a second app sending the same payout. Only the idempotency key makes sure money moves exactly once. A timer is also the wrong tool for "run as soon as the last one finishes": use a queue for that.

**Edge cases and exceptions:**

- **British Summer Time.** `0 0 2 * * *` is 02:00 UTC, which is 03:00 in London from late March to late October. Some plans support a time zone setting. Check the current docs before relying on it on Linux.
- **A catch-up run covers one missed day, not many.** The code works out "yesterday" from the clock, so a two-night outage can skip a day. Keep a record of the days paid, and pay every unpaid day up to yesterday.
- **`RunOnStartup` in the live system.** It runs the timer every time the runtime starts, including restarts and scale-out. That brings back the monolith bug. Use it only for local testing.

> **Mini-challenge:** the function app is down for maintenance from 01:30 to 04:00 on Sunday. What happens to Sunday's 02:00 payout? Now suppose the outage continues until 03:00 on Monday. Whose money goes missing?

<details><summary>Answer</summary>

Sunday: when the app comes back at 04:00, the timer sees a missed run and runs once, paying Saturday's sales. It is late, but correct.

The long outage is the trap. Sunday's and Monday's 02:00 runs are both missed. The catch-up runs once, on Monday at 03:00, and the code works out "yesterday" as Sunday.

Saturday's sales are never paid, for every venue, and no error appears. The fix is the "days paid" record. The job pays every unpaid day, and the idempotency key (venue plus date) stops any day being paid twice.

</details>

### What happens when something goes wrong

**Failure 1: making a PDF crashes.** One ticket has a fan name with characters the PDF library cannot draw, and the function throws an error. The blob trigger retries the file a few times. If it keeps failing, it is put on a **poison queue** and not retried for ever.

For the blob trigger, this is a storage queue called `webjobs-blobtrigger-poison` (check the current docs). Suresh gets an alert, the library is fixed and the file is sent again. All other PDFs continued as normal.

**Failure 2: the whole app is cold when the drop starts.** At 10:00:00 the first few hundred PDFs wait a couple of extra seconds while instances start.

"So hundreds of fans stand in the dark corridor," says Neha.

"They don't even notice," says Pooja. "The QR code is in the app since step (2). Only the PDF comes a little later."

This is why the PDF is a **background** job.

**Failure 3: a function runs too long.** Functions are for **short** work. A refund that must wait hours for the card payment partner does **not** fit in one function call. It will hit the time limit, or waste money while waiting. **Durable Functions** solves this problem, in Flow 4.

Then there is the morning when the poison queue is full.

"Do we have so many fans with difficult names?" asks Neha.

"One bad name is one file," says Suresh. "When every file fails at once, the files are fine. Maybe somebody removed the app's access to the storage account."

> **Boundary check:** retries and poison queues protect you from **bad inputs** and **short** problems. They do nothing when a service is down for an hour. Then every file retries, fails and goes to the poison queue together. Set an alert on the length of the poison queue, not only on its existence. Keep a single command that sends everything again after the cause is fixed. [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison) explains how to tell the two cases apart.

### Flow 4: the refund workflow with Durable Functions

Plain functions forget everything when they finish. A refund needs **memory**: "I asked the partner. I am waiting for an answer. Then I must release the seats and email the fan". **Durable Functions** adds that memory.

Think of a **careful manager with a diary**. Before each step, they write what they are about to do. After it, they write what happened. If they are called away, the next person reads the diary from the top. That person skips every step marked "done" and continues from the first unfinished line.

| In the diary story | In Durable Functions |
|---|---|
| The manager deciding what to do next | The **orchestrator** function |
| The people who do each task | **Activity** functions |
| The diary | The **history**, stored by Durable Functions |
| Re-reading the diary after an interruption | **Replay** |
| "Wake me in 24 hours" | A **durable timer** |
| "Tell me when the partner phones back" | An **external event** |

Here is one order's refund:

1. Finance marks the Monsoon Beats Manchester date as cancelled. An HTTP function starts one **orchestration** (one workflow run) per order, with the instance ID `refund-{orderId}`. It first checks whether `refund-{orderId}` already exists, and starts it only if not. So a double click or a repeated request does not create a second refund, and a finished refund is never started again.
2. The orchestrator records `RefundRequested`. It calls the activity `RequestRefund`, which asks `payments-api` to refund the card. `payments-api` asks the card payment partner, using the order ID as the idempotency key.
3. The orchestrator then **waits** for an external event (a message from outside), `RefundConfirmed`. A **durable timer** of 24 hours is the deadline. While it waits, **nothing is running** and you pay nothing for compute (machine time). The state is kept in storage.
4. The partner confirms the refund to `payments-api`. That calls a small HTTP-triggered **webhook function** in the function app. The webhook **raises** (sends) `RefundConfirmed` to the instance `refund-{orderId}`.
5. The orchestrator wakes up, **replays** its history to rebuild where it was, and moves on.
6. It calls `ReleaseSeats`. This asks `booking-api` to add `SeatReleased` for each seat (in the seat ledger from [Chapter 3](#arch-event-driven)), so the seats can be sold again.
7. It calls `EmailFan`, which asks `notify-worker` to tell the fan.
8. It records `RefundCompleted` and finishes. If the timer ends first, it stops at "needs a human", and finance checks that order.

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

The orchestrator on the left keeps a checklist, its history. Each tick means a step that will **not** run again after a crash. The long wait in step (3) costs nothing, because no instance is held while waiting.

When the webhook sends the event in step (4), the orchestrator replays. It sees "requested" already ticked and goes straight to releasing the seats.

**The one rule beginners must learn.** The orchestrator runs its code again from the top every time it wakes up. So its code must make **the same decisions every time**. Inside an orchestrator:

- Do not read the clock with `DateTime.UtcNow`. Use `context.CurrentUtcDateTime`.
- Do not create random numbers or new GUIDs (unique IDs) directly. Use the context's helpers.
- Do not call databases or HTTP APIs directly. Put that work in an **activity**.

> **In plain English:** the orchestrator only decides what happens next. Activities do the real work.

> **Watch out!** If you break the replay rule, nothing fails on day one. It fails weeks later, when a workflow replays and takes a different path from the first time. Most teams add the Durable Functions code analyser (a code checking tool) to the build to catch this early (check the current docs for the package name).

A manager reads the diary once after an interruption. But the orchestrator reads it again **every time it wakes**. So a very long diary is slow to read. A workflow that loops for ever must start a new diary now and then. Durable Functions calls this `ContinueAsNew`.

**A worked example: refund-7781, one wake-up at a time.** Each row is one time the orchestrator runs its code from the top.

| Wake-up | Why it woke | What replay finds in the history | What it does next |
|---|---|---|---|
| 1 | The starter function started it | Nothing | Schedules `RequestRefund`, then sleeps |
| 2 | `RequestRefund` finished | Refund requested | Starts the 24-hour timer and the wait for `RefundConfirmed`, then sleeps |
| 3 | `RefundConfirmed` raised, six hours later (illustrative) | Requested, confirmed | Cancels the timer, schedules `ReleaseSeats`, sleeps |
| 4 | `ReleaseSeats` finished | Requested, confirmed, seats released | Schedules `EmailFan`, sleeps |
| 5 | `EmailFan` finished | Every step done | Returns `RefundCompleted` |

The orchestrator's code runs five times. Each activity normally runs once. Between wake-ups, nothing runs at all.

> **Boundary check:** Durable Functions helps the **orchestration** survive crashes. It does not make **activities** run exactly once. An activity can run again if a machine crashes after doing the work but before saving the result. So `RequestRefund` sends the order ID as an idempotency key, and `payments-api` checks it.

**Edge cases and exceptions:**

- **The confirmation arrives before the orchestrator waits.** A fast partner can send `RefundConfirmed` while the orchestrator is still on step 2. Durable Functions keeps the event and delivers it when the wait starts.
- **Starting an ID that already finished.** Fixed instance IDs stop a second run while the first is still going. After `refund-7781` has finished, starting it again may begin a new run, depending on settings (check the current docs). So the starter checks the status first, and the key at `payments-api` is the last protection.
- **Changing the code while 9,000 workflows are waiting.** Replay runs the **new** code against the **old** history. Adding or reordering activity calls breaks every running instance. Release breaking changes side by side, under a new orchestrator name or in a new app, or let the old ones finish first.

> **Mini-challenge:** to be kind to fans, someone adds three lines to `RefundOrder`, just before the email. A refund is confirmed at 21:58 UTC. What happens next?

```csharp
// Added to RefundOrder: don't email fans late at night
if (DateTime.UtcNow.Hour >= 22)
    await ctx.CreateTimer(ctx.CurrentUtcDateTime.AddHours(9), CancellationToken.None);
await ctx.CallActivityAsync("EmailFan", orderId, retry);
```

<details><summary>Answer</summary>

At 21:58 the hour is 21, so the orchestrator skips the timer and schedules `EmailFan`. `EmailFan` finishes at, say, 22:00:30. The orchestrator wakes and replays from the top.

Now `DateTime.UtcNow.Hour` is 22, so the replay takes the timer branch. That does not match the history ("next came `EmailFan`"). Durable Functions reports a non-deterministic orchestration (it made a different decision) and the instance fails.

Use `ctx.CurrentUtcDateTime`, which returns the same recorded time on every replay. [Q38 on asynchronous request-reply with Durable Functions](#dp-interview-senior/h-q38-how-do-you-implement-asynchronous-request-reply-with-durable-functions-and-what-are-the-edge-cases) has more cases like this one.

</details>

### Durable entities: one writer, one queue

A **durable entity** is a small stored object with a name, such as `SeatStock@show42`. It runs its operations one at a time. So two buyers can never change the same number at once, and you write no locks.

That strength is also the limit. One entity is one queue. Adding more function instances doesn't help, because they can't share the work of that one name. If a popular show sends requests faster than the entity can finish them, the queue grows and buyers wait. A large state makes it worse, because it's loaded and saved again and again. A slow database or web call inside an operation makes everyone behind it wait.

The usual repair is **sharding**: you split one thing into several parts, each with its own entity. MelaPass could keep one entity for each seat block, such as `SeatStock@show42-blockF`. Buyers of block F no longer wait for buyers of block A.

Sharding has a price. A request for seats in two blocks now touches two entities, and no single one knows the total. So keep a rough total somewhere else for the screen. Choose a split so that almost every booking stays in one shard. If one block is still too busy, split it into fixed seat ranges.

To see that it works, load test with one very popular show. Watch the time between a request and its result, and the length of the queue. Both should stay flat when you add buyers. Check the current limits for your storage provider before you pick the number of shards.

### Live connections without a server of your own

A function runs for one event and stops. A live screen needs a connection that **stays open**. So something else must hold it.

Think of a phone switchboard. It keeps the lines open and calls you only when someone speaks.

Azure SignalR Service can do this. In **Serverless mode**, the service holds the client connections, and you don't run a long-lived hub server (the class that normally receives SignalR calls).

```mermaid
flowchart LR
  C["Fan app"] -->|"ask where to connect"| F["Functions app"]
  C <-->|"open connection"| S["SignalR Service"]
  S -->|"events and messages"| F
  F -->|"send to users or groups"| S
```

This changes your code:

- The client first calls an HTTP function, which returns the address and a token.
- Messages from clients reach your functions through **upstream endpoints** (web calls made by the service).
- You send with an output binding or the management SDK.
- Don't keep state about a connection in memory. The next call may run elsewhere.

The other mode, **Default**, keeps your ASP.NET Core hub servers and uses the service as a relay.

**Moving from Default to Serverless is a redesign,** not a setting. Server connections are refused in Serverless mode. List what your hub does today, such as groups and calls from clients, and plan each one. Test with a second resource, move clients in steps, and make sure they reconnect cleanly.

Choose Default if you have much hub logic or very frequent client messages. Choose Serverless if messages mostly go from server to client.

## The Microsoft / Azure Stack

A refund looks like one small function. Count how many services stand behind it.

### Every component, mapped

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Function host | **Azure Functions**, **Flex Consumption** plan, app `func-melapass-tickets-prod-uks` | Scale to zero, fast scale-out, always-ready instances, private network support | Functions Premium plan; Azure Container Apps |
| Language and model | **.NET 10**, isolated worker model | Current long-term support version. Your code runs in its own process, separate from the host | Node.js, Python, Java |
| Ticket data and PDFs | **Azure Storage**, `stmelapassproduks`, blob containers `ticket-data` and `tickets` | Cheap, safe file storage, with file events built in | Cosmos DB for the data, storage for the PDFs |
| "A file arrived" | **Azure Event Grid** system topic on the storage account | Sends file events to the function quickly | Checking again and again (slow, and not offered on Flex) |
| Refund workflow | **Durable Functions** extension | Saved progress points, durable timers, external events, retries | **Azure Logic Apps** for a drawn workflow |
| Workflow state | Durable Functions storage system (an Azure Storage account by default) | Keeps the history that replay reads | The managed **Durable Task Scheduler** storage system (check the current docs) |
| Payout schedule | **Timer trigger** | Runs once per schedule, across all instances | **Container Apps job** on a schedule |
| Refund confirmation | **HTTP trigger**, called by `payments-api` | Turns the confirmation into an event for the workflow | The built-in HTTP API of Durable Functions for sending events |
| Card refunds | `payments-api` on **Azure Container Apps** | Only `payments-api` talks to the card payment partner, using its own refunds compartment (separate limit) ([Chapter 7](#arch-resilience)) | None: keep card calls in one service |
| Seat release | `booking-api` on **Azure Container Apps** | Only booking writes to `seat-events` | None: keep one writer |
| Secrets and identity | **Managed identity** (an Azure login for the app), **Key Vault** `kv-melapass-prod-uks` | Sign-in by identity, with no keys in settings | Connection strings (avoid) |
| Monitoring | **Application Insights** `appi-melapass-prod-uks` | Records each function run and each workflow | Any OpenTelemetry tool |

> **Why Functions, and not Container Apps?** A ticket PDF takes about a second and starts from one file. Functions brings the trigger, so nobody builds an image or writes a scaling rule. Container Apps could run the same job, with more parts in the team's hands. **I'd change when** the PDF tool needs a special image, or one job needs more than 4,096 MB of memory. [Duel in detail](#why-container-apps/h-container-apps-or-functions)

**Why one function app for three jobs?** A function app is the unit you release and protect. Its functions share one identity, one set of settings and one release. One small team owns all three jobs, so they live together.

> **Boundary check:** one app means one release affects everything. It also means one identity with all the permissions of every function. The PDF maker could, in theory, read `sqldb-booking`, because the payout job needs to. When a job gets a different owner, security need or release timing, give it its own app.

### The hosting plans, in plain English

Azure Functions can run on several **plans**. A plan decides how your functions get machines and how you pay. These are the facts that matter for a new app today:

| Plan | Scale to zero? | Idle cost | Good for | Notes |
|---|---|---|---|---|
| **Flex Consumption** | Yes | None, unless you keep always-ready instances | Most new apps that react to events and have sudden rushes | Generally available (fully released). **Linux only**. Private network support. Scaling for each function. Always-ready instances (check the current docs for limits and memory sizes) |
| **Premium** (Elastic Premium) | No: at least one warm instance | You pay for warm instances all the time | Steady load that must never be cold | No cold starts on the warm instances |
| **Dedicated** (App Service plan) | No | You pay for the plan | Apps that share an existing App Service plan | Scales like a web app |
| **Consumption on Windows** | Yes | None | Existing Windows function apps | Unaffected by the Linux change below |
| **Consumption on Linux** (old) | Yes | None | Nothing new | **No new features** since 2025-09-30. **Retires after 2028-09-30**. Do not start new apps here |

> **Watch out!** Many online guides still create Linux apps on the old Consumption plan. For a new app, choose **Flex Consumption**. If you take over a Linux Consumption app, plan its move well before 2028-09-30.

MelaPass chooses **Flex Consumption** for `func-melapass-tickets-prod-uks`. Its three jobs are spiky (PDFs), rare (refunds) and scheduled (payouts). That is "mostly idle, sometimes very busy", which is exactly where scale to zero helps. Suresh keeps one always-ready instance only for the HTTP functions.

"I thought we pay nothing when nothing happens," says Sunita. "Why does this one never sleep?"

"That's the lamp in the lobby," says Suresh. "With it, `payments-api` never waits for a cold start when it reports a refund."

**An everyday example:** mobile phone plans. Flex Consumption is pay as you go, with an optional extra pack (always-ready instances). Premium is a contract with a minimum monthly payment.

Dedicated is the family plan you already pay for. Linux Consumption is a plan no longer sold.

A phone plan never changes how your calls behave. But a hosting plan changes networking, scaling and limits, so test on the plan you will use.

**Choosing for two candidates** (the second is not real):

| Candidate | Load shape | Plan | Why |
|---|---|---|---|
| `func-melapass-tickets-prod-uks` | Idle most of the day, huge spikes at drops | Flex Consumption | Scale to zero, fast scale-out, always-ready only for HTTP |
| A seat-availability feed that partners ask for every second, all day | Steady, never idle | Container Apps with a warm minimum, or Premium | It would never reach zero, so it would only suffer cold starts with no saving |

**Edge cases and exceptions:**

- **Linux only means Linux libraries.** A PDF library that needs `System.Drawing` (Windows only on modern .NET) will not work on Flex Consumption. Choose a library that works on Linux before the move. Test on the plan, not on a Windows laptop.

### The serverless siblings: Container Apps and Logic Apps

Azure Functions is not the only serverless option. Arjun shows the team the other two, because the right answer depends on the job.

**Azure Container Apps, scaled to zero.** A container app can set its **minimum replicas to 0**. It then adds copies for HTTP traffic or for **KEDA scale rules** (KEDA is a tool that scales by events).

One example rule is "one replica per 100 messages waiting on a Service Bus subscription". When idle, it goes back to zero (check the current docs for scale rule settings). So any container, in any language, can behave in a serverless way.

Container Apps also has **jobs**: containers that run until they finish, on a schedule, on demand or for each event. At MelaPass:

- `tickets-worker` has scaled to zero since [Chapter 2](#arch-microservices). The **analytics loader** from [Chapter 3](#arch-event-driven) does the same, with minimum replicas 0. It sleeps at night and wakes on the first `OrderPlaced` copy in the `analytics` subscription.
- `booking-api` and `catalogue-api` keep a **minimum of two replicas**, because a fan should never wait for a cold start at checkout.

**Azure Logic Apps.** This is a workflow that you design on screen. It is built from **connectors** to hundreds of services (email, Teams, SharePoint, SQL, Service Bus and more). It has two types:

- **Consumption**: shared platform (multi-tenant), one workflow per resource, pay per run. It is fully serverless.
- **Standard**: your own platform (single-tenant), many workflows in one app. It can run in your own network or on your own machines together with the cloud.

At MelaPass, the venue partnerships team uses a Consumption logic app for **venue onboarding** (setting up a new venue). When a signed contract arrives in a shared folder, it creates the venue record. It then posts in the team's channel and emails the venue a welcome pack.

Nobody wrote any code, and the team changes the steps themselves.

**How to choose between the three:**

| Question | Azure Functions | Container Apps (scale to zero) | Logic Apps |
|---|---|---|---|
| What do you write? | Small functions in C#, JavaScript, Python, Java | Any container | A drawn workflow, little or no code |
| Best for | Handling events, short jobs, code workflows (Durable) | Whole services and workers that are often idle; scheduled or event jobs | Connecting online services; approvals; flows owned by business teams |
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

One function app holds all three jobs:

- **PDF path:** from `tickets-worker`, through storage and Event Grid, into `RenderTicketPdf` and back to storage.
- **Refund path:** from the orchestrator to `payments-api` for the card refund. Back through the webhook when the refund is confirmed. Then on to `booking-api` to release the seats.
- **Payout path:** the timer reads orders from `sqldb-booking`.

Every function signs in with the app's managed identity, reads secrets from Key Vault and reports to Application Insights.

**In plain English:** Functions runs small pieces of your code. Container Apps runs whole containers that can sleep. Logic Apps runs workflows that you build from ready-made parts.

**An everyday example:** food for a wedding. Functions is a team of chefs who each cook one dish when it is ordered. Container Apps is a rented kitchen: you bring your own equipment and recipes, and it closes when not used.

Logic Apps is a caterer with a fixed menu: quick to book and easy to change, but you get only what is on the menu.

> **Boundary check:** Logic Apps connectors are someone else's code, with their own speed limits. A workflow that splits into 9,000 orders will hit them. Container Apps at zero replicas has a cold start too, often longer than a function's, because a whole container must start. Flows owned by business teams still need an owner, run history and an exported copy kept in source control.

> **Mini-challenge:** choose Functions, Container Apps or Logic Apps for each of three requests. (a) Every Friday, post a sales summary to the partnerships team's channel. The team wants to change the wording itself. (b) A Python service that gives a new fraud risk score to every order. It is busy at drops, idle at night, and loads a 1.5 GB model at start-up. (c) When a fan uploads a profile photo, make a small thumbnail (small copy).

<details><summary>Answer</summary>

(a) **Logic Apps**, Consumption. A schedule, a query and a post are all connectors, and the team can edit it. (b) **Container Apps**, with a KEDA rule on a Service Bus subscription. Zero replicas at night is fine, because messages wait in the queue.

But a 1.5 GB model means a slow cold start, so Suresh raises the minimum to 1 before a drop. (c) **Functions** with a blob trigger through Event Grid: the same shape as `RenderTicketPdf`.

</details>

### Build it: a Flex Consumption function app with the Azure CLI

This shows the shape only. Check the current docs for exact option names and supported versions.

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

Step 2 is easy to forget. Serverless adds copies very easily, but the things it talks to (a database, a partner API) may not cope. A maximum instance count is a cheap safety limit. In the live system, MelaPass keeps all of this in Bicep (Azure's language for describing resources), not in a script.

**A worked example: choosing the limit** (illustrative numbers). Suppose each instance may open 10 connections to `sqldb-booking`. A limit of 100 instances then allows 1,000 connections, far more than a small database size accepts (check the current docs for your limit).

"Why do we need a limit at all?" asks Neha. "More instances, faster PDFs."

"And 1,000 connections at one small database," says Suresh. "I start from what the database can spare, and work backwards."

You calculate the limit. You do not guess it.

> **Boundary check:** the maximum instance count limits instances, not runs. One instance can do several runs at once. So also limit runs per instance where the trigger allows it. Keep rate limits inside `payments-api` to protect the partner.

## Real-World Use Case

9,000 orders again. This time, nobody's laptop has to stay awake.

**The Monsoon Beats Manchester refunds.**

The cancelled show from the start of this chapter becomes the first real job for the refund workflow. Three weeks after the laptop problem, it is ready. Mohan, the product manager, has a deadline: "Every fan refunded within 48 hours, and every fan told."

Neha asks the important question. "If the function app crashes halfway through 9,000 refunds, how do we know where we got to?"

"We don't need to know," says Arjun. "The orchestrator knows. It writes every finished step in its history. After a crash it replays the history and continues. That is the whole point."

Amit builds it in a week. The main part is one orchestrator per order:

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

Notice what is **not** in the code. There is no database of "where am I". There is no loop that checks every order, and no "try again tomorrow" script. The orchestrator uses `ctx.CurrentUtcDateTime`, never the real clock, so replay always makes the same decision. Every real action is in an activity, with a retry policy.

A small "starter" function reads the 9,000 cancelled orders and starts one workflow for each, with instance ID `refund-{orderId}`. It works in batches of 50, so the card payment partner is not overloaded.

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

Look at the long pause in the middle. Between asking for the refund and hearing back, the orchestrator is **not running**. Its history is saved, and it uses no compute while it waits. When the webhook sends the event, it replays, skips what it has done and finishes.

**What happened on the night** (illustrative numbers):

| Measure | Laptop script (before) | Durable Functions (after) |
|---|---|---|
| Orders to refund | 9,000 | 9,000 |
| Time to request every refund | One night, then stopped at 4,112 | 41 minutes |
| Refunds confirmed within 48 hours | Unknown for two days | 8,977 |
| Orders needing a human | Every one, checked by finance | 23 (partner timeouts), listed automatically |
| Double refunds | None, thanks to finance | None, thanks to idempotency keys and instance IDs |
| Recovery after a crash | Start again and hope | The platform restarted twice during the run. Nobody noticed |

Suresh puts that last row on a slide. The platform restarted instances twice during the run. Each time, the workflows continued from their last saved point. Nobody was called.

The PDFs and payouts show the same result more quietly. At the next drop, `RenderTicketPdf` grows to dozens of instances in the first minutes and goes back to zero by mid-afternoon. `tickets-worker` becomes small, because it no longer makes PDFs. The payout timer runs **once** a night, and finance stops checking for triple payments.

At the next review, Sunita simply asks, "Why didn't we do this earlier?" Arjun answers: "Because in month 2 we had one service and one job. Serverless is worth it when you have many small, spiky jobs. Now we do."

**Elsewhere in industry:** most photo sharing and document apps use the same shape for small preview images. A file is saved, an event is sent, a function makes the small version and goes back to sleep. So the app pays for image work only when people upload.

> **Boundary check:** the 41 minutes was a choice. Batches of 50 kept the card payment partner comfortable. The partner's rate limit, not the platform, sets the speed. The workflow also did not promise that every refund would succeed. It promised that every order ended in a **known** state: 23 still needed a person.

**Edge cases and exceptions:**

- **The partner confirms twice.** Partners retry their calls to us, so `RefundConfirmed` may arrive twice. After the orchestrator has passed the wait, the extra event is never used (check the current docs for your version). The webhook still answers "success", or the partner keeps retrying.
- **A late confirmation after "needs-human".** A few of the 23 confirm on day two, after their workflows have finished. Finance compares the partner's records with the "needs-human" list. So those fans are marked as refunded, and are not refunded twice. See [Idempotency keys: making "pay" safe to retry](#fin-payments/h-idempotency-keys-making-pay-safe-to-retry).

> **Mini-challenge:** halfway through the run, Suresh restarts the function app to apply a setting. About 4,000 workflows are waiting for `RefundConfirmed`, and about 300 are in the middle of `RequestRefund`. What happens to each group?

<details><summary>Answer</summary>

The 4,000 waiting ones notice nothing. Their state is in storage, and they wake when their events arrive. The 300 are the interesting group.

Any `RequestRefund` whose result was not saved runs again after the restart. So `payments-api` may be asked twice for one order. The idempotency key (the order ID) makes the partner return the first result and not refund again.

That is the "nobody noticed" row in the table, and it works only because the key was there.

</details>

## Trade-offs (Pros & Cons)

Serverless saves you work and idle cost, but you give up some control.

"So checkout moves next?" asks Mohan. "Then we pay only when somebody buys."

"And who buys first after a quiet hour?" asks Arjun. "That fan waits until a machine has started. Checkout stays where it is."

> [!CAUTION]
> Functions can grow very fast and overload your database or a partner's API. Always set a maximum instance count.

| Pros | Cons |
|---|---|
| **Scale to zero**: no cost for idle time on spiky or rare jobs | **Cold starts**: the first request after a quiet time is slower |
| Grows quickly and automatically for rushes like a ticket drop | Grows so well that it can overload a database or partner API unless you set a limit |
| No machines to update, size or watch | Less control over the machine, runtime versions and network details |
| Triggers and bindings remove connection code | Bindings hide details. Harder cases still need the SDK |
| Durable Functions makes long workflows safe from crashes | Durable orchestrators have replay rules that surprise beginners |
| Each job is separate: a PDF bug cannot break checkout | Many small functions are harder to follow and understand as a whole |
| Cheap when there is little work | With steady, heavy work, an always-on service can be cheaper |
| Timer triggers run once, however many instances exist | Time limits make very long single runs a poor fit |

**Use it when:**

- The work **reacts to events**: a file arrives, a message arrives, a webhook calls.
- The load is **spiky** or **mostly idle**, so scale to zero really saves **money**.
- The job is **short** and **stateless** (keeps no memory), like making one PDF or resizing one image.
- The job runs on a **schedule** and must run exactly once per schedule. For example, the venue payouts at 02:00.
- You need a **long workflow** with waits, retries and human steps, and you want it in code (Durable Functions). For example, a refund that waits six hours for the card payment partner.
- Your **team** wants to spend time on business code, not on running machines (**operations**).

**Avoid it when:**

- The service is **very sensitive to delay** and used by people all day, like checkout. A cold start there means a fan looking at a spinner. Use Container Apps or App Service with warm minimum replicas.
- The load is **steady and high**, all day and night. For example, a feed that partners ask for every second. You pay per use for something that is always in use. An always-on service is often cheaper and simpler.
- One run must continue for a **very long time** without stopping (long video conversion, big batch jobs). Use a Container Apps job or a batch service.
- You need **full control** of the runtime, the operating system or unusual network setups.
- Your team is new to events. The **complexity** of many tiny functions, each with its own trigger, would be harder to run than one well-built worker.
- The systems behind it cannot cope with sudden **scale-out**, and you cannot limit it.

**Rule of thumb:** use serverless for work that is spiky, short or scheduled. Keep busy paths that users wait on running all the time.

> **Boundary check:** these pros and cons depend on the **shape of the load**, not on fashion. The same function can be right in month 13 and wrong in year three, when a spiky job becomes constant. Scale to zero saves money only when there are quiet times with zero work. So check the plan when the load shape changes, not only when the bill changes.

> **Mini-challenge:** Pooja has two image jobs. (a) Resize a venue's uploaded logo, a few times a week. (b) Draw a seat map image on every event page view, tens of thousands a minute at a drop. Which one belongs in a function, and what would you do with the other?

<details><summary>Answer</summary>

(a) is a perfect function: rare, short, and nobody waits for it. (b) is seen by users, constant during a drop, and draws the same map again and again. Do not draw it for each view.

Draw it when seats change and serve the saved image from a cache. [Chapter 5](#arch-cqrs) uses the same "build the read copy once" idea for seat availability.

</details>

> 🔗 **Deep dive:** [2. Azure Functions: the taxi](#services-compute/h-2-azure-functions-the-taxi) compares Functions with other ways to run code. [Azure Functions](#azs-compute/h-azure-functions) gives the live-system setup. [Workflows: Logic Apps vs Functions vs Data Factory vs Fabric Data Factory](#azs-integration/h-workflows-logic-apps-vs-functions-vs-data-factory-vs-fabric-data-factory) compares the workflow tools side by side.

## Common mistakes

You already know number 2. It almost paid every venue three times.

1. **Starting new Linux apps on the old Consumption plan.** Copied guides still do it. **Fix:** use **Flex Consumption** for new apps. Plan to move Linux Consumption apps before it retires after 2028-09-30.
2. **Putting a timer inside a service that makes copies.** Every replica runs the timer, as MelaPass's triple payout showed. **Fix:** use a Functions **timer trigger** (one run per schedule) or a scheduled Container Apps job. Make the job idempotent anyway.
3. **No maximum instance count.** A drop grows the function to hundreds of instances, which then open hundreds of database connections. **Fix:** limit the instance count, based on what your database and partners can handle.
4. **Putting checkout on a function that starts cold.** The first fan after a quiet time waits. **Fix:** keep speed-sensitive paths running all the time, or keep always-ready instances for those functions only.
5. **Doing real work inside a Durable orchestrator.** Calling a database or `DateTime.UtcNow` in the orchestrator breaks replay, sometimes weeks later. **Fix:** orchestrators decide and activities do. Use `context.CurrentUtcDateTime`.
6. **Creating a new client on every run.** A new HTTP, Service Bus or Cosmos DB client for each run slows every call and can use up all connections. **Fix:** create clients once, through dependency injection (the framework gives them to your code), and reuse them.
7. **Thinking "serverless" means "no operations".** Functions still fail, bad messages still pile up, and costs can still surprise you. **Fix:** set alerts on failures and poison queues, use Application Insights on every app, and set a budget alert on the resource group.
8. **Forgetting idempotency.** Triggers retry, partners retry, and people press buttons twice. **Fix:** give every outside action an idempotency key (order ID, venue plus date) and use fixed workflow instance IDs.
9. **Writing a function's output into the container that starts it.** Every output starts another run. **Fix:** separate input and output containers, narrow path patterns and an Event Grid filter on the input container.

## Key takeaways

- **Serverless means you do not manage the servers.** The platform grows your code with the work, and you pay for what you use. When it scales to zero, you pay **nothing for idle time**.
- Every function has **one trigger** (what starts it) and any number of **bindings** (what it reads and writes without connection code).
- **Cold starts** are the price of scale to zero. Reduce them with always-ready instances and light start-up, and keep speed-sensitive paths somewhere else.
- Start new function apps on **Flex Consumption**. It is Linux only. **Linux Consumption** gets no new features and retires after 2028-09-30. Windows Consumption is not affected.
- At MelaPass in month 13, `func-melapass-tickets-prod-uks` runs three jobs: **ticket PDFs** (blob trigger through Event Grid), **refunds** (Durable Functions) and **nightly venue payouts** (timer trigger).
- **Durable Functions** gives code workflows a memory. An orchestrator saves every step, waits for free with **durable timers** and **external events**, and replays after a crash.
- The golden rule: **orchestrators decide, activities do**. Orchestrator code must be deterministic (same decisions every time).
- **Container Apps** scaled to zero and **Logic Apps** are other serverless options. Choose Container Apps for whole services and jobs in any language. Choose Logic Apps for business-owned flows that use many connectors.
- Serverless fits **spiky, short or scheduled** work. It does not fit busy paths that must be fast all the time, like checkout.

## Check yourself

1. Neha's new function must run every 15 minutes, read new venue records and post them to the analytics team. What trigger does it need, and how many triggers can it have?

<details><summary>Answer</summary>

A **timer trigger**, with an NCRONTAB schedule such as `0 */15 * * * *`. Every function has **exactly one** trigger. It can have several **bindings** for the data it reads and writes.

</details>

2. Why did the payout timer inside the monolith run three times, and why does the Functions timer trigger not?

<details><summary>Answer</summary>

The timer was normal code inside the web app, so each of the three App Service instances ran its own copy. The Functions timer trigger takes a lock in the app's storage account. So **only one instance** does each scheduled run, however many instances exist.

</details>

3. Pooja, the mobile developer, wants to move the app's "find my tickets" endpoint to a Flex Consumption function to save money. What should Arjun warn her about, and what are her options?

<details><summary>Answer</summary>

**Cold starts.** After a quiet time, the first fan would wait while an instance starts. Options: keep the endpoint on Container Apps with a warm minimum of replicas. Or, if it moves to Functions, keep **always-ready instances** for that function (which costs money while idle) and keep its start-up light.

</details>

4. In the refund orchestrator, why must the code use `ctx.CurrentUtcDateTime` and not `DateTime.UtcNow`?

<details><summary>Answer</summary>

The orchestrator **replays** its code from the start each time it wakes up. `DateTime.UtcNow` would return a different time on each replay and could take a different path. `ctx.CurrentUtcDateTime` returns the same recorded value on every replay, so the decisions stay the same.

</details>

5. The venue partnerships team wants to change their onboarding steps every few weeks without asking developers. Functions, Container Apps or Logic Apps?

<details><summary>Answer</summary>

**Logic Apps**, probably on the Consumption plan. The steps are mostly connectors (files, email, Teams, a database). The team can change them on screen, and they pay per run. Functions or Container Apps would need developers for every change.

</details>

## Where to go deeper

These links are optional. They give you more detail when you need it.

- [2. Azure Functions: the taxi](#services-compute/h-2-azure-functions-the-taxi): where Functions fits among App Service, Container Apps and AKS.
- [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment): the Container Apps side, including scale to zero.
- [Azure Functions](#azs-compute/h-azure-functions): live-system settings, plans and checklists from the Azure Services Field Guide.
- [Azure Logic Apps](#azs-integration/h-azure-logic-apps): Consumption compared with Standard, and agent workflows, in detail.
- [Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in): how scale to zero behaves for message readers.
- [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum): KEDA rules and minimum replicas, from the System Design track.
- [Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions): a longer Durable Functions workflow with undo steps.
- Next in this track is [Chapter 5 · CQRS](#arch-cqrs). There the event page's 50,000 views a minute get their own read model (a copy of data made for reading).

## Next steps

- [Chapter 5 · CQRS, separating reads from writes](#arch-cqrs)
- [Chapter 3 · Event-driven architecture](#arch-event-driven)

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
