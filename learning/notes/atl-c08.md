---
title: Dak Express · Ch 8 · The parcel that heard everything
track: The Architecture Atlas
date: 2026-12-23
summary: A clockmaker gets 14 friendly messages about his parcel. The parcel still stands in his shop, and it crows every ten minutes. Why does nobody at the parcel company know?
guess: C
decide: C
---

A parcel company lets its services talk through events, and it works beautifully, until a step doesn't happen. This chapter teaches event-driven architecture: its two main forms, its kinds of events, and its hardest question. How do you notice something that did *not* happen? A plastic rooster will help.

## Learning objectives

After reading this page, you'll be able to:

- Tell an event from a command, and choose between three kinds of events.
- Compare the two forms, broker and mediator, and say which one a journey needs.
- Handle repeats, wrong order, lost sends and failed messages.
- Build an alarm for things that did not happen.
- Say when events make a system worse, and what to use then.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

At Dak Express, each service announces what it has done, and others listen. A new kind of order, "gift", starts on Monday. The Pickup service listens only for "normal" and "express". So no courier is sent for gifts.

No error appears, because nothing has failed. A message that nobody wanted makes no noise. On the same day, a slow phone partner makes the Messages service send its texts again and again. So one customer gets 14 messages about a parcel that nobody collects. The loud fault hides the silent one.

**Nobody owns the whole journey of a parcel.** Each service knows its own step. No one knows that a step is missing.

The fix: a Journey service conducts the steps that must happen, and gives each one a deadline. All other listeners stay free. A missing pickup is now noticed in four working hours, not in five days.

This card sums up the shape.

| Card | Event-driven |
|---|---|
| What it is | Services announce facts ("payment taken"), and others react without being asked |
| Best for | One thing happens and many parts of the company care about it |
| Avoid it when | The user needs a yes or no at once, or the whole system is one small program |
| Team it suits | Two or more teams, with some practice in finding faults across services |
| Where it runs | Services around a message broker or an event log |
| Hard part | Seeing the whole flow, and noticing what didn't happen |
| First sign you've outgrown it | Nobody can say what happens after an event without searching the code |
| Simple to build | 2 of 5 |
| Easy to change | 4 of 5 |
| Easy to test | 2 of 5 |
| Grows with load | 5 of 5 |
| Stays up | 4 of 5 |
| Fast for the user | 4 of 5 |
| Low cost | 3 of 5 |

The marks are the team's own judgement for a normal case: 1 is weak and 5 is strong.

> **Related tracks:** [Events, pub/sub and event sourcing on Azure](#arch-event-driven) · [Saga in depth](#dp-saga) · [The outbox](#messaging-outbox) · [Delivery promises](#messaging-delivery)

## Words you need

Most fights about events are fights about words. So here they are.

| Word | Simple meaning |
|---|---|
| Event | A fact from the past: "PaymentTaken". Nobody is told what to do |
| Command | A wish with an address: "PlanPickup". Somebody must do it |
| Broker | The post office for messages: it takes them in and gives them to the listeners |
| Topic and subscription | A topic is one channel of news; each listener has its own subscription to it |
| Filter | A rule on a subscription: "only give me messages like this" |
| Choreography | Each service reacts to the others; there's no conductor |
| Orchestration | One part, the conductor, tells the others what to do next |
| At least once | The message arrives, perhaps more than once |
| Idempotent | Doing it twice has the same result as doing it once |
| Outbox and inbox | Two small tables: messages still to send, and messages already handled |
| Dead-letter queue | The side line for messages that failed too often |
| Correlation ID | One number that all messages of the same journey carry |
| Eventually consistent | All parts will agree, but not in this very second |

## 1 · The client at the door

**Saturday, 15:00. The sorting hall of Dak Express, near Bhopal.**

*Dak* means post. In the old days, a dak runner carried letters through the forest, with a small bell on his stick. When people heard the bell, they knew that the post was coming.

John, head of operations, is on a video call. On the screen is a clockmaker in Jabalpur, in his shop, between a hundred clocks. On his table stands a parcel.

The parcel says: *"KUKDOO-KOO!"*

"Every ten minutes," says the clockmaker. He looks like a man who hasn't slept since Monday. "It's an alarm clock. A rooster. It's for a girl who starts her first job, on the early shift. I closed the box, and the tape sits on the wrong button."

"Can't you open it?" asks Suresh.

The clockmaker turns the parcel. On it is a big yellow label: *DAK EXPRESS. SEALED. PLEASE DO NOT OPEN.*

"I'm an honest man," he says.

He ordered the pickup on Monday at 16:20. Then his phone rang. *We have your order! Thank you for your payment! Your label is ready!* It rang 14 times. Everybody told him that everything was wonderful. But no courier has come.

"The parcel heard everything from you," he says. "And I heard everything from the parcel."

John closes his eyes for a moment. "All my screens are green," he says to Sunita. "I've got six services, and each one says that it has done its work. And it's true! They *have*."

"Then who does the work that nobody has?" asks Sunita.

He opens his mouth, and the parcel answers for him.

Nisha asks for the numbers.

| Metric | Value |
|---|---|
| Parcels | 38,000 a day |
| Services | 6: Orders, Payments, Pickup, Tracking, Messages, Invoices |
| Events | 9 for a normal parcel, so 38,000 × 9 = **342,000 a day** |
| Listeners | 3 for each event on average, so about 1,026,000 deliveries a day |
| Repeats on a normal day | About 1 in 1,000 deliveries, so about 1,000 |
| Promise to customers | A courier comes within one working day |
| This parcel | 14 texts, 0 couriers, 5 days |

Shweta writes four sentences on the back of a delivery form.

| When... | the system must... | measured by... |
|---|---|---|
| a paid parcel has no pickup | tell a person | 4 working hours after the payment, at the latest |
| the same event arrives twice | send only one text | fewer than 1 repeated text in 10,000 |
| the Messages service is down for two hours | still collect and deliver | 0 parcels late because of it |
| a customer asks "where is it?" | show the whole journey on one page | an answer in 10 seconds |

"The first one is strange," says Rohan. "The others are about something that happens. This one is about something that *doesn't*."

"Yes," says Shweta. "Underline it."

**Your guess.** The payment was taken, the label was printed, and no courier was ever sent. Why does nobody at Dak Express know?

- **A.** The message broker lost the event in a busy hour, so the Pickup service never had a chance to see it.
- **B.** The courier got the job on his phone, but his app had a fault, and the job was closed without a pickup.
- **C.** Each service watches only its own step, so a step that never starts doesn't look like a fault to anyone.

## 2 · The shape, drawn slowly

Three years ago, Orders called every other service itself. When the phone partner was slow, customers couldn't order. So Dak Express changed the direction: Orders only *announces*, and the others listen.

This is the **broker** form. There's no conductor. Architects call it **choreography**: each dancer watches the others.

```mermaid
flowchart TD
  orders["Orders"]
  topic["Topic: parcel news<br/>on the message broker"]
  pay["Payments"]
  pick["Pickup<br/>filter: normal, express"]
  track["Tracking"]
  msg["Messages"]
  inv["Invoices"]
  orders -- "OrderPlaced" --> topic
  topic --> pay
  topic --> pick
  topic --> track
  topic --> msg
  topic --> inv
  pay -- "PaymentTaken" --> topic
  pick -- "PickupPlanned" --> topic
```

- **Producers** announce a fact. They don't know who listens, and they don't wait.
- **The broker** keeps a copy for each subscription. If a listener is away, its copies wait.
- **Consumers** react in their own time, and may announce something new.

The second form is the **mediator**. One part knows the plan, sends commands and waits for answers. This is **orchestration**.

```mermaid
flowchart TD
  m["Conductor<br/>knows the plan and the state"]
  a["Payments"]
  b["Pickup"]
  c["Delivery"]
  m -- "TakePayment" --> a
  a -- "PaymentTaken" --> m
  m -- "PlanPickup" --> b
  b -- "PickupPlanned" --> m
  m -- "DeliverParcel" --> c
  c -- "Delivered" --> m
```

Neither form is better. In the first one, it's easy to add a listener and hard to see the whole. In the second one, it's easy to see the whole, but the conductor must be changed for each new step, and it must stay up.

### One request, step by step

This is how a normal parcel travels through the broker form.

```mermaid
sequenceDiagram
  participant C as Customer
  participant O as Orders
  participant B as Broker
  participant P as Payments
  participant K as Pickup
  participant M as Messages
  C->>O: Please collect my parcel
  O->>O: Save the order
  O-->>C: Accepted
  O->>B: OrderPlaced
  B->>P: OrderPlaced
  B->>M: OrderPlaced
  M->>C: We have your order
  P->>B: PaymentTaken
  B->>K: PaymentTaken
  B->>M: PaymentTaken
  K->>K: Find a courier for tomorrow
  K->>B: PickupPlanned
  B->>M: PickupPlanned
  M->>C: The courier comes on Tuesday
```

Now cover the lines with *Pickup* with your hand. What does the customer see? Everything looks fine. Remember this.

Not all events are the same either. There are three kinds, and teams often mix them without noticing.

| Kind | What it carries | Good | Price |
|---|---|---|---|
| **Notification** | Only "parcel 7731 was paid" | Small, few secrets, few reasons to change | Each listener comes back and asks for details |
| **State transfer** | The fact and the data that others need | Listeners work even when the sender is down | Many copies of the data, some of them old |
| **Event sourcing** | Every change, kept for ever; the state is the sum of all events | Full history, and you can replay it | Harder to build, to query and to change later |

The first two are ways to *talk*. The third is a way to *store*. You can use events between services for years and never need event sourcing.

### Its rules

Four rules hang on the wall at Dak Express. Not every service follows all of them, as you'll see. The fifth will be written with a rooster in the room, below the root cause.

1. **An event is a fact.** Its name is in the past. If you mean "please do this", send a command and be honest about it.
2. **The producer doesn't depend on its listeners.** It never waits for them.
3. **Every consumer accepts repeats and wrong order.** Both will happen on some normal Tuesday.
4. **The change and its event are saved together.** Otherwise one of them can get lost.

### Its family

Here are the relatives, with the difference in one line.

| Relative | The difference in one line |
|---|---|
| Queue with workers | One job, one worker; see [Chapter 6](#atl-c06). An event can have many listeners |
| Broker form (choreography) | No conductor; best for short flows and side effects |
| Mediator form (orchestration) | A conductor with a memory; best for long journeys with money or promises |
| Saga | A long journey in small transactions, with an "undo" step for each; works in both forms |
| Event log | Events stay for days or longer, and listeners can read them again; the order is safe only inside one part of the log (a partition) |
| Event sourcing | The log of changes *is* the data |
| Events inside one program | Modules listen to each other in memory; useful and cheap, no broker needed |

## 3 · The day it went wrong

The day was Monday. It just took until Saturday for anyone to hear it.

### Why it looked right

Marketing had an idea: gift wrapping for a small fee. In a system with direct calls, five teams would have been busy for weeks. Here, the Orders team added one new value to its event, `service: gift`. The Invoices team added one line for the price. It took three days.

It was a great example of what events are good at. The team even had cake.

But two years earlier, someone had written this filter for Pickup, for a good reason. Letters and test orders shouldn't wake a courier.

```yaml
# broker/subscriptions.yaml
topic: parcel-news
subscriptions:
  - name: pickup
    filter: "event = 'PaymentTaken' AND service IN ('normal', 'express')"
  - name: messages
    filter: "1 = 1"        # everything
  - name: invoices
    filter: "event = 'PaymentTaken'"
```

A message that doesn't match the filter isn't copied into that subscription. For the broker, that isn't a fault. It's exactly what somebody asked for.

### What happened

Two things went wrong on the same day. One of them was loud.

| Time | Event |
|---|---|
| Monday 10:00 | Gift orders go live |
| 16:00 | The phone partner gets slow. One text takes up to 70 seconds, not 1 |
| 16:20 | The clockmaker orders a pickup, as a gift |
| 16:21 | The payment is taken. For the pickup, **nothing happens** |
| 16:21 to 17:20 | The clockmaker gets 14 texts |
| 17:30 | The phone partner is fast again. By now, 2,300 customers have got repeated texts |
| Tuesday | The help desk answers 640 calls about the texts. Nobody calls about pickups yet |
| Wednesday | The Messages team repairs its time limit. Everybody is relieved |
| Saturday 11:30 | The clockmaker reaches John himself |

### The war room

They sit at a packing table. The video call stays open, because nobody dares to hang up on the clockmaker.

```plaintext
#parcel-7731                                          Saturday

john        15:20  Orders: green. Payments: green. Pickup: green
suresh      15:21  who gets a call when a parcel isn't collected?
john        15:21  the customer calls us
suresh      15:22  so the customer is the alarm
manoj       15:24  14 texts. I'd like to see the price of that
rohan       15:26  the texts are the fault! something runs in a circle
rohan       15:26  stop the circle, and the pickup comes back
nisha       15:29  why would it? texts don't send couriers
shweta      15:31  is it one parcel, or is it one parcel that crows?
john        15:31  ...
shweta      15:32  the others may be quiet
sunita      15:35  what did Pickup say about 7731?
john        15:41  nothing. no entry. no error. it has never heard of it
sunita      15:42  and who would be surprised by that?
clockmaker  15:43  KUKDOO-KOO (sorry)
john        15:44  only him
```

### You decide

It's 15:50 on Saturday. The couriers finish at 19:00. You can do one thing first.

- **A.** Switch off all texts and repair the repeats, because 2,300 customers have already complained about them.
- **B.** Send all events since Monday through the broker again, so that each service can do what it has missed.
- **C.** Ask the database which paid parcels have no pickup, and send couriers to those by hand tonight.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** The phones get quiet, but the parcels don't move. You've repaired the loud fault, which was already half repaired on Wednesday. The silent one goes on, and now nobody complains at all. That's worse than before.

**B.** This is dangerous. About 228,000 parcels have been ordered since Monday, and their customers would get their texts once more. Invoices might be written twice. And the gifts? They still don't match the filter. You'd make a lot of noise, and no courier would come.

**C.** This is the best choice. It's one query, and it asks about the promise, not about the machines. It finds **62 parcels**, all of them gifts. Their senders get a call and a courier. After that, there's time to repair the filter and the shape.

</details>

## 4 · Finding the cause

At 16:30, the clockmaker holds the parcel up to the camera. A courier in a yellow jacket takes it. It crows once more from the bag on his motorbike, and then the shop is very quiet. "Thank you," whispers the clockmaker, and sits down.

Now the team can think.

### Step 1 · Follow one parcel through all services

All events carry the parcel number. So one query over the archive of events shows everything the system said about it.

```sql
SELECT event, count(DISTINCT event_id) AS events,
       sum(texts_sent) AS texts, max(deliveries) AS deliveries_to_messages
FROM   event_archive
WHERE  parcel = 7731
GROUP  BY event ORDER BY min(happened_at);
```

| event | events | texts | deliveries_to_messages |
|---|---|---|---|
| OrderPlaced | 1 | 5 | 5 |
| PaymentTaken | 1 | 4 | 4 |
| LabelPrinted | 1 | 3 | 3 |
| InvoiceReady | 1 | 2 | 2 |

"That's 5 + 4 + 3 + 2 = 14," says Manoj. "The events happened once. The *deliveries* happened many times."

Why? Messages holds each event under a lock for 60 seconds. On Monday, a text often took 70. So the lock ended, the broker gave the event out again, and the next copy sent another text. It stopped only when one copy was quick enough.

- That's normal behaviour for a broker that promises "at least once".
- The Messages service wasn't built for it. It didn't check whether this event had been handled already.

But look at the table once more. Read the names of the events slowly. One is missing.

### Step 2 · Ask Pickup what it didn't see

For a normal parcel, there's a PickupPlanned after PaymentTaken. For 7731, there isn't.

```plaintext
subscription  pickup
  messages waiting        0
  dead letters            0
  errors, last 7 days     0
  handled on Monday       37,988
search "7731"             nothing found
```

This is the most frightening screen of the week, because it's perfect. Zero, zero, zero. A service that isn't asked can't fail.

The Payments log shows that PaymentTaken was sent, with `service: gift`. And the filter of Pickup says: `normal`, `express`.

### Step 3 · Ask for what isn't there

Most queries look for things. This one looks for a hole.

```sql
SELECT p.service, count(*) AS paid_without_pickup
FROM   event_archive p
LEFT JOIN event_archive k
       ON k.parcel = p.parcel AND k.event = 'PickupPlanned'
WHERE  p.event = 'PaymentTaken'
  AND  p.happened_at < now() - INTERVAL '4 hours'
  AND  k.parcel IS NULL
GROUP  BY p.service;
```

One row comes back: `gift, 62`. "Sixty-two," says John. "And only one of them had a rooster."

### Step 4 · Walk from desk to desk

Nisha takes her name tags and asks each team the same question: *whose job is it that a paid parcel gets collected?*

| Team | Answer |
|---|---|
| Orders | "We announce the order. Then it's Payments" |
| Payments | "We announce the payment. Then it's Pickup" |
| Pickup | "We plan everything we're told about" |
| Tracking | "We show what the others report" |
| Messages | "We tell the customer what happened" |

Every answer is right. She comes back with one name tag left over. On it, she had written *the journey*.

### Red herring: "The 14 messages are the real trouble"

It looks convincing. Both faults were on Monday afternoon, on the same parcel. Rohan believes that a circle of events kept the services so busy that Pickup missed its turn. It has happened in other systems.

So Shweta compares two groups. The first is the 2,300 customers with repeated texts. Of their parcels, 2,299 were collected on time. The one that wasn't is the clockmaker's. The second is the 62 gifts. Of those senders, 61 got a normal number of texts.

If repeats stopped pickups, thousands of parcels would still be standing around. And 61 parcels are missing a pickup without any repeats. **Ruled out.** They're two separate faults that met in one shop. The repeats are real, and they'll be repaired too. But they only got the attention, because they rang.

### The root cause

**Nobody owned the whole journey. With only events, a missing step makes no noise.**

- The new word "gift" and the old filter didn't fit together. That was the *trigger*. Next time it'll be something else.
- Each service watched its own work: errors, waiting messages, dead letters. All of that is about things that *arrived*.
- The plan "first payment, then pickup, then delivery" stood in no code and on no screen. It lived in John's head.
- So the first one to notice was a customer, after five days.

Martin Fowler has described this danger: events make it easy to separate services, and then you lose sight of the larger flow. Nobody here was careless. Every team kept its promise. **The promise between the teams had no owner.**

The old dak runner had a bell. But a bell only tells you that the post is coming. It can't tell you that the runner never left.

So John writes rule 5 under the other four: *each journey that must reach an end has one owner.* The owner knows what comes next, and until when.

## 5 · The better shape

"So we need a rooster," says John. "One that crows when *nothing* happens."

It's meant as a joke. Sunita writes it down.

### Phase A · Stop the pain

These steps are done by Sunday evening.

| Action | Side effect |
|---|---|
| Plan the 62 pickups by hand and call the senders | Four people work on Saturday night. There are sweets |
| Add `gift` to Pickup's filter | It repairs this word, not the next one |
| Run the "paid without pickup" query every hour, with a call to the person on duty | It only guards one step of the journey |
| Messages remembers each event ID and sends each text once | One more table, and somebody must clean it |
| Add one more subscription: paid parcels with a service word that Pickup's filter doesn't know go to a list | The list needs a reader every morning |

### Phase B · Change the shape

This takes six weeks. The aim isn't to remove the events. It's to give one thing a conductor, and to leave the rest free.

**1. Separate "must happen" from "nice to know".**

The team writes all reactions on cards and makes two groups.

| Reaction | If it doesn't happen... | So it's... |
|---|---|---|
| Take the payment, plan the pickup, collect, deliver | We break our promise to the customer | Part of the **journey**, with a conductor |
| Send a text, update the map, write statistics | It's a pity | A **free listener**, with events as before |

The invoice is somewhere in between. It must happen, but it may be a day late. It goes into the journey as the last step.

**2. Give the journey an owner.**

A small new service, Journey, keeps one row for each parcel: what happened last, what must come next, and until when. This is its heart, in TypeScript.

```typescript
type Name = "OrderPlaced" | "PaymentTaken" | "PickupPlanned" | "Collected" | "Delivered";
type Journey = { parcel: number; last: Name; due: number | null };

const order: Name[] =
  ["OrderPlaced", "PaymentTaken", "PickupPlanned", "Collected", "Delivered"];

// After this event: which command do we send, and how many hours may it take?
// (The last step, the invoice, is left out here to keep the code short.)
const plan: Partial<Record<Name, { command: string; hours: number }>> = {
  OrderPlaced:   { command: "TakePayment",   hours: 1 },
  PaymentTaken:  { command: "PlanPickup",    hours: 4 },
  PickupPlanned: { command: "CollectParcel", hours: 24 },
  Collected:     { command: "DeliverParcel", hours: 96 },
};

export function onEvent(j: Journey | undefined, parcel: number, name: Name, now: number) {
  if (j && order.indexOf(name) <= order.indexOf(j.last)) {
    return { journey: j, command: null };       // a repeat, or an old event: ignore it
  }
  const step = plan[name];
  return {
    journey: { parcel, last: name, due: step ? now + step.hours : null },
    command: step ? step.command : null,        // sent through the outbox
  };
}

export function overdue(all: Journey[], now: number): string[] {
  return all.filter(j => j.due !== null && j.due < now)
            .map(j => `${j.parcel}: nothing since ${j.last}`);
}
```

- The plan is now *written down*. A new colleague can read it in a minute.
- Repeats and late events change nothing, because the journey only moves forward.
- `PlanPickup` is a command. If Pickup can't do it, it must answer "no", and it can't stay silent.
- Two events can arrive at once. So the row and its command are saved in one transaction, with a version number that stops the slower one.
- The hours are working hours in the real version. You'll soon see why.

**3. Build the rooster.**

An event-driven system reacts to events. But "nothing came" isn't an event. So you make one, with a clock. Every ten minutes, a timer reads the journeys whose deadline has passed.

```sql
UPDATE journeys
SET    alarmed_at = now()
WHERE  due < now() AND alarmed_at IS NULL
RETURNING parcel, last_event, owner_team;
-- each row becomes "StepIsLate", through the outbox, in the same transaction
-- each new step sets alarmed_at back to NULL, so the next one can be late too
```

`StepIsLate` is a normal event. The team that's responsible gets it, and the customer gets an honest text: "We're late. We've noticed."

And who notices when the rooster itself is silent? After each round, the timer reports "I've looked" to a separate monitoring system. If two reports are missing, the person on duty gets a call.

This picture shows the states of a journey. A late step can be repaired by a person at any point; only one such way back is drawn.

```mermaid
stateDiagram-v2
  [*] --> Ordered
  Ordered --> Paid: PaymentTaken
  Paid --> Planned: PickupPlanned
  Planned --> Collected: Collected
  Collected --> Delivered: Delivered
  Delivered --> [*]
  Ordered --> Late: 1 hour, nothing
  Paid --> Late: 4 hours, nothing
  Planned --> Late: 24 hours, nothing
  Collected --> Late: 96 hours, nothing
  Late --> Planned: a person helps
  Late --> Cancelled: money back
  Cancelled --> [*]
```

**4. Make repeats harmless, with an inbox.**

Every consumer keeps a small table of handled event IDs. The ID and the work are saved in one transaction. A second copy finds its own ID there and does nothing.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox (event_id TEXT PRIMARY KEY);
CREATE TABLE texts_to_send (event_id TEXT, phone TEXT, body TEXT);
""")

def handle(event):
    with db:                                    # one transaction: both or nothing
        new = db.execute("INSERT OR IGNORE INTO inbox VALUES (?)", (event["id"],)).rowcount
        if new == 0:
            return "seen before"
        db.execute("INSERT INTO texts_to_send VALUES (?, ?, ?)",
                   (event["id"], event["phone"], "We have your order"))
    return "accepted"

order_placed = {"id": "e-901", "phone": "clock shop"}
print([handle(order_placed) for _ in range(5)])
print(db.execute("SELECT count(*) FROM texts_to_send").fetchone()[0], "text to send")
```

It prints one "accepted", four times "seen before", and "1 text to send". The slow phone call now happens later, from the second table, outside the lock.

Be honest about the last step. If the program stops right after the phone partner accepts a text, that text may go out twice. Send the event ID along, and let the partner refuse the second one if it can.

**5. Close the small holes.**

Four more holes are known in every event-driven system. Each has a short answer, and the links go deeper.

| Hole | Answer |
|---|---|
| The order is saved, but the program stops before it sends the event | An [outbox](#messaging-outbox): save the event in the same transaction, and send it from there |
| "Delivered" arrives before "Collected" | A counter for each parcel in the event; only move forward, or keep one parcel's events in one ordered line |
| An event fails again and again | A dead-letter queue with an owner, an alert and a button "try again" |
| A producer changes the form of an event | Only add fields; keep a list of event types and test each listener against it, see [schemas](#messaging-schemas) |

> **Wait, why this?** Rohan asks: *"If the conductor is so good, why don't all services obey it? Then we'd see everything!"*
>
> **Reasons and costs** (Nisha, with a name tag on each finger):
> - Then Journey would know texts, maps and statistics. Every team would have to ask the Journey team for every small change.
> - If the conductor stops, everything stops. So it should conduct as little as possible.
> - *When a conductor for everything is better:* in a strict process with ten steps, money and an audit, where each step must be proved.
> - *When no conductor is needed:* if a flow has two or three steps, and a missing one is only a pity.

### The design after

The journey has a conductor. The rest still listens freely.

```mermaid
flowchart TD
  orders["Orders"]
  journey["Journey<br/>plan, state, deadlines"]
  timer["Timer<br/>the rooster"]
  pay["Payments"]
  pick["Pickup"]
  deliver["Delivery<br/>the courier app"]
  topic["Topic: parcel news"]
  msg["Messages<br/>with inbox"]
  track["Tracking"]
  rest["Everything else<br/>read each morning"]
  orders --> journey
  journey -- "command" --> pay
  journey -- "command" --> pick
  journey -- "command" --> deliver
  timer --> journey
  journey -- "all news" --> topic
  topic --> msg
  topic --> track
  topic --> rest
```

The services answer Journey, and Journey publishes the news. So the topic still carries all facts, and a new listener needs nobody's permission.

### Did it work?

These are the numbers after six more weeks.

| Measure | Before | After |
|---|---|---|
| A missing pickup is noticed | After 5 days, by a customer | After 4 working hours, by the rooster |
| Paid parcels without a pickup that nobody knew about, worst week | 62 | 0 |
| Customers with repeated texts | 2,300 in one afternoon | 11 in six weeks |
| "Where is my parcel?" | 25 min, four logs | 10 s, one page |
| Days to add a new free listener | 3 | 3 |
| Days to add a new step to the journey | 3 | 5 |

And what got worse?

- **The first night was loud.** The rooster crowed 480 times. The deadline had counted the hours of the night, when no courier works. Now it counts working hours.
- **Journey is a new important box.** Once, it was down for 20 minutes. No parcel was lost, but no new pickup was planned either. It now runs in two copies, and Suresh has a phone number for it.
- **The inbox tables grow** by about a million rows a day. A job deletes rows after 14 days. No event may be repeated later than that.
- **New steps need the Journey team.** That's the price for a plan that you can read.

## 6 · Same shape, five other places

Events are everywhere, and so is the missing step. One of these five places should use something else.

### Scenario 1 · Factory: the machine that stopped talking

A factory for steel cups has 140 machines. Each one sends an event for every finished cup, about 200 a second in total. Quality, stock and maintenance all listen.

Events fit perfectly. A new dashboard can listen without touching a machine. An event log keeps a few days, so a repaired program can read them again.

Change one thing: number the events of each machine. If 501 follows 498, two are missing, and stock is wrong. A gap in the numbers is a rooster too.

Watch the silent machine. "No faults from line 7" can mean that line 7 is fine. It can also mean that its cable is out. So each machine sends "I'm alive" every 30 seconds, and the *absence* of it is the alarm. Good factories knew this long before software did.

### Scenario 2 · Health: the result that nobody opened

A hospital laboratory finishes 3,000 blood tests a day. When a result is ready, an event goes to the patient's file, to the ward, and to the bill.

The side effects can stay free listeners. But one thing is a promise: a doctor must *see* an unusual result. "ResultReady" isn't the end of that journey. "ResultOpened" is.

So there's an owner for this journey, with a deadline of 30 minutes for urgent tests. If nobody has opened the result, the ward gets a call from a person.

Watch the difference between *delivered* and *noticed*. The message was in the ward's system, and all lights were green. Also keep names and values out of the event. A notification with a number is enough, and the ward's system asks for the rest, with its own access check.

### Scenario 3 · Media: one article, nine listeners

A news site publishes 250 articles a day. When an article goes live, the website, the app, search, the newsletter and five others must know.

This is the best home for the plain **broker** form. There's one short step, many listeners, and no order between them. No conductor is needed. If the newsletter misses an article, it's a pity, not a broken promise.

Change one thing: send the state, not only a note. If nine systems come back at once and ask for the article, the editors' system gets nine questions for each click on *Publish*.

Watch corrections. An article is changed four times in an hour, and the events may arrive in the wrong order. So each event carries the version of the article, and a listener ignores a version that's older than its own. Otherwise yesterday's mistake returns to the front page.

### Scenario 4 · Loyalty points: the balance that must explain itself

A chain of petrol stations gives points to 2 million drivers. A customer says: "I had 900 points, and now there are 400." The table has one number, and no story.

Here, **event sourcing** earns its price. The system stores each change: earned 40, spent 550, corrected by 10. That's 900 + 40 − 550 + 10 = 400. The balance is the sum. Every question has an answer, and a wrong rule can be found and repaired with a new correcting event.

Change one thing: customers don't want to wait for a long sum. So a second table holds the current balance, and it's built from the events.

Watch two things. Old events stay for ever, so your code must understand the form they had in the first year. And personal data in a log that never forgets is a legal question. Store only a customer number in the event, and keep the name somewhere where it can be deleted.

### Scenario 5 · Cinema: seat G7, twice

A start-up sells cinema tickets. Its first design is full of events: the app announces "SeatRequested", a seat service listens, and later the app hears "SeatTaken" or "SeatRefused".

On paper, it's elegant. On Friday evening, two people tap on seat G7. Both see "we're checking". One of them has already bought popcorn when the refusal comes.

This looks right, because many parts care about a sold ticket. But the seat itself needs a **yes or no, now**, and exactly one winner. The better choice is a normal request to one program with one database. A unique rule on show and seat lets the first one win, in a few milliseconds.

After that, "TicketSold" can go out as an event, for the receipt and the statistics. Watch the order of things: first the decision, in one place. Then the news.

## 7 · A new page in the Atlas

**Two months later, a Tuesday. Naksha House.**

A parcel stands on the big table. Nobody touches it, because it's ticking. On the label it says: *From a clock shop in Jabalpur. This one has a switch.*

Inside is a plastic rooster, green and orange. Suresh puts it on top of the "it depends" jar, where it looks very important.

"So what do I write?" asks Nisha, with the pencil over the Atlas. "Conductor or no conductor?"

"It depends," says Manoj.

*Kukdoo-koo*, says the rooster. Suresh has his finger on the button.

"I wasn't finished," says Manoj, with dignity. "It depends on the price of silence. If a step is missing and it's only a pity, let them listen freely. If a step is missing and somebody stands in a shop for five days, then pay for a conductor and a clock. And if the user needs the answer now, don't send an event at all. Ask."

Nobody asks him for a rupee.

The new page shows a row of dancers, and beside them a small person with a clock. Under it are three lines:

- *Announce what happened. Command what must happen.*
- *A repeat is normal. Be ready for it.*
- *Somebody must notice the silence.*

John has sent a photo as well. It's from a girl in Bhopal, at 05:10 in the morning, in a new work jacket. In her hand there's a rooster. She was on time every day this month.

Then the phone rings. This time it's Sunita who takes it. She holds it a little away from her ear, and everybody can hear it: wind, laughter, and thousands of people shouting.

"Where are you calling from?" she asks.

"From my desk!" shouts a woman. "It's a *game*! And in four weeks there's a festival!"

**→ Next: [Chapter 9 · The kite festival with a million strings](#atl-c09)**

## When to choose it, and when not

Before you choose events, answer these questions for one real flow.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| How many parts care about one fact? | Three or more, and the list grows | One: a call, or a [queue with a worker](#atl-c06) |
| When does the user need the answer? | Later is fine | Now: a direct request |
| Must several things change in one moment? | No, seconds later is fine | Yes: one database, one [modular monolith](#atl-c04) |
| How many teams? | Several, with their own releases | One: events inside one program, in memory |
| Can you follow one journey across services? | Yes, with one number and one page | Not yet: build that first |
| Is the load uneven? | Yes, the broker takes the waves | Even and small: keep it simple |
| Must other companies' old systems take part? | A few, through adapters | Many: an [integration hub](#atl-c12) |

These are the first signs that your events are out of control:

- Somebody asks "what happens after this event?", and the answer is a search through seven code bases. Next step: a written journey with an owner.
- An event is called "PleaseSendInvoice". Next step: make it a command, with one receiver.
- Two services answer each other in a circle. Next step: draw the flow, and cut one arrow.
- Customers find missing steps before you do. Next step: deadlines.

## Use it in your own project

This list for Monday starts with the thing that nobody watches.

- [ ] Choose your most important journey. Write its steps on one page, from the first click to the last promise.
- [ ] For each step, ask: if it doesn't start, who notices, and after how many hours?
- [ ] Write one query that finds journeys that are stuck. Run it today. The number may surprise you.
- [ ] Send the same event twice to each consumer, in a test system. What happens twice?
- [ ] List all filters and routing rules. Which messages match none of them?
- [ ] Look at the names of your events. Which of them are really commands?

Here's the decision record, ready to copy.

```markdown
# ADR 008: One owner for the parcel journey, free events for the rest

## Status
Accepted

## Context
- Six services react to each other's events. No service knows the whole journey.
- 62 paid gift parcels were not collected. No alarm, no error, five days.
- Messages can arrive more than once and in the wrong order.

## Decision
- A Journey service sends commands for payment, pickup, delivery and invoice.
- Every step has a deadline. A late step becomes the event "StepIsLate".
- Texts, tracking and statistics stay free listeners on the topic.
- Every consumer keeps an inbox. Every producer uses an outbox.

## Consequences
- Good: a missing step is seen within 4 working hours. The plan can be read.
- Bad: Journey is one more important service, and new steps need its team.

## When we look again
- Journey changes more than twice a month for reasons that aren't about the journey.
- More than 20 false alarms a day.
```

This **fitness function** (an automatic check of one quality of the architecture) runs before each release. It would have found the gift problem on Monday at 09:55. It asks: does each kind of order reach everyone who must hear about it?

```python
SERVICES = {"normal", "express", "gift"}                # from the list of event types

MUST_HEAR = {                                           # event -> listeners that must get it
    "PaymentTaken": {"pickup", "invoices"},
    "Collected": {"tracking"},
}
FILTERS = {                                             # read from subscriptions.yaml
    "pickup": lambda m: m["event"] == "PaymentTaken" and m["service"] in {"normal", "express"},
    "invoices": lambda m: m["event"] == "PaymentTaken",
    "tracking": lambda m: True,
}

def holes():
    for event, listeners in MUST_HEAR.items():
        for service in sorted(SERVICES):
            for name in sorted(listeners):
                if not FILTERS[name]({"event": event, "service": service}):
                    yield f"{name} never hears {event} for '{service}'"

print(list(holes()))
```

It prints `["pickup never hears PaymentTaken for 'gift'"]`. In the real pipeline, any line stops the release.

- The test costs almost nothing, because it needs no broker.
- It doesn't replace the deadlines. It finds the holes that you can think of. The rooster finds the others.

These tools fit the shape. Check the current docs, because products change.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Topic with subscriptions | Service Bus, Event Grid | RabbitMQ, NATS | An outbox table that several programs read |
| Event log | Event Hubs | Kafka | A table that only grows, with a number for each row |
| Conductor with a memory | Durable Functions, Logic Apps | Temporal | One table and one timer, as in this chapter |
| See the flow | Application Insights | OpenTelemetry with Jaeger | A page that lists all events of one parcel |
| List of event types | Schema Registry in Event Hubs | AsyncAPI, Apicurio | A folder with examples, checked in the build |

> **Why Service Bus, and not Event Grid?** Behind each event stands a parcel that somebody has paid for. Service Bus keeps the message until Pickup has finished it, and shows the ones that failed. Event Grid is quick and simple, but after 24 hours it stops trying. **I'd change when** the listener only draws the map or counts parcels. A lost point on the map is a pity, not a broken promise. [Duel in detail](#why-events/h-event-grid-or-service-bus)

> **Why Durable Functions, and not Logic Apps?** The conductor handles every parcel, with deadlines and special cases. In the Consumption plan, Logic Apps counts each action, and 342,000 events a day make a long list. Code also gets tests for the strange cases. **I'd change when** the journey is rare, has few rules, and the office wants to read it as a drawing. [Duel in detail](#why-functions/h-functions-or-logic-apps)

## In plain English

Think of a wedding in a large family.

In the first form, nobody is in charge. An aunt calls out, "The guests have arrived!" The cook hears it and lights the fire. The musicians hear it and begin to play. A cousin hears it and takes photos. It's lively and quick, and a new cousin can join at any time.

But nobody has said "fetch the grandmother from the station". Everyone thinks that somebody else has gone. No one notices, because nobody shouts, "I have *not* gone to the station!" She's sitting there on her suitcase, with a box of sweets.

So a good family has one person with a list. She doesn't tell the musicians what to play. She has only five lines on her paper, with a time next to each. At six o'clock, she looks at line three and asks, "Where's grandmother?"

**Where this example does not fit.** People notice an empty chair, even without a list. Software never does. If you don't write down who should be there, the party goes on.

## How to use this in an interview

These sentences show that you've lived with events, and not only drawn them.

- "An event says what happened. A command says what should happen. I don't hide commands in events."
- "I use choreography for side effects, and orchestration for journeys that carry money or a promise."
- "Brokers usually deliver at least once, so each consumer has an inbox or another check for repeats."
- "I ask who notices when a step doesn't start. That needs a deadline and an owner."
- "I'd save the state and the event in one transaction, with an outbox."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "Events make everything loosely coupled" | "The senders are free, but the form of the event and its meaning still couple us" |
| "The dead-letter queue is empty, so all is fine" | "It only shows messages that arrived and then failed or got too old. I also look for steps that never began" |
| "We have exactly-once delivery" | "I make the effect happen once, with an ID and a transaction" |
| "We use event sourcing, because we use Kafka" | "Those are two decisions. One is about talking, one is about storing" |
| "The conductor is a single point of failure, so never" | "It runs in copies with its state in a database, and it conducts only what must happen" |

**Follow-up question:** *"Your conductor sent PlanPickup, and no answer came. What now?"*

A good answer: I don't know if the command got lost, if the work failed, or if only the answer is missing. So I ask again with the same ID. Pickup is idempotent: if it has already planned, it sends the same answer. After the deadline, the step is marked as late and a person sees it. If we have to give up, we undo what's already done, such as the payment.

## Check your understanding

Eight questions, and no rooster.

1. Is "SendWelcomeEmail" an event or a command? Why does it matter?

<details><summary>Answer</summary>

It's a command: it says what should happen, and someone must do it. If you publish it as an event, nobody is really responsible, and nobody notices when no one listens. An event would be "CustomerRegistered".

</details>

2. Why was Pickup's dead-letter queue empty, although 62 parcels were forgotten?

<details><summary>Answer</summary>

The events never entered Pickup's subscription, because the filter didn't match. A dead-letter queue holds messages that arrived and then failed or got too old. A message that wasn't wanted leaves no trace there.

</details>

3. An online course platform wants to do four things when a student finishes a course: update statistics, send a congratulation, propose the next course, and issue a legal certificate. Which form would you pick, and why?

<details><summary>Answer</summary>

Use "CourseFinished" with free listeners for the first three. If one is missing, it's a pity. The certificate is a promise, so give it an owner and a deadline: "finished, but no certificate after one hour" raises an alarm.

</details>

4. A listener gets "Delivered" before "Collected". What are two ways to handle it?

<details><summary>Answer</summary>

Give each parcel's events a number, and only move forward, so a late "Collected" can't pull the state back. Or let the broker keep all events of one parcel in one ordered line. The second way is stricter, and one stuck message can hold up the ones behind it.

</details>

5. A team of three has one program and one database. They want to add a message broker, "to be ready for later". What do you say?

<details><summary>Answer</summary>

Start with events inside the program, in memory or with a small outbox table. You get clear modules without a new system to run. Add a broker when a second program really needs the news.

</details>

6. A bank transfer moves money between two accounts in the same database. Should it use events and a saga?

<details><summary>Answer</summary>

No. One database transaction does it safely: both changes or none. A saga is for journeys that cross several systems, where such a transaction isn't possible. Events can tell others afterwards.

</details>

7. The rooster crowed 480 times in the first night. What was wrong, and what's the danger?

<details><summary>Answer</summary>

The deadline counted hours in which nobody works. The danger is that people get used to the alarm and stop listening. An alarm must mean "do something now". So tune the deadlines, and count false alarms.

</details>

8. Why does Journey send commands, but still publish events?

<details><summary>Answer</summary>

Commands are for the steps that must happen, with one responsible receiver and an answer. Events are for everyone else who's interested. So the promise is safe, and new listeners can still join without a change to Journey.

</details>

## Key takeaways

- **A missing step makes no noise.** Give each journey with a promise one owner and a deadline.
- **Events for what happened, commands for what must happen.** Don't give one the name of the other.
- **Free listeners for side effects, a conductor for promises.** Most systems need both.
- **Repeats and wrong order are normal.** An inbox, an outbox and a number for each journey make them harmless.
- **Green screens only tell you about work that arrived.** Also ask for what isn't there.
- **The loud fault isn't always the important one.** Check it with two groups and a count.
- **If the user needs a yes or no now, ask directly.** Send the news afterwards.

## What next?

Go on with the story, or go deeper into one part:

- Next chapter: [The kite festival with a million strings](#atl-c09)
- [Messages, commands and events, slowly](#arch-event-driven/h-messages-commands-and-events)
- [Orchestration and undo steps in C#](#dp-saga/h-pattern-orchestration)
- [What to do with messages that fail](#messaging-failures)
- [Traces through queues](#sre-async-tracing)
- [The map of all shapes](#atl-story)

Two questions for your team:

1. Which step of our most important journey could be missing right now, without anyone knowing?
2. Who is our clockmaker: the customer who always tells us before our screens do?

## Sources

- Martin Fowler, What do you mean by "Event-Driven"?: https://martinfowler.com/articles/201701-event-driven.html
- Event-driven architecture style, with broker and mediator: https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven
- Choreography pattern: https://learn.microsoft.com/en-us/azure/architecture/patterns/choreography
- Service Bus topic filters: https://learn.microsoft.com/en-us/azure/service-bus-messaging/topic-filters
- Service Bus locks and repeated delivery: https://learn.microsoft.com/azure/service-bus-messaging/message-transfers-locks-settlement
- Service Bus dead-letter queues: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-dead-letter-queues
- Fundamentals of Software Architecture, 2nd edition: https://nealford.com/books/SAF2e.html
- Fitness functions, InfoQ: https://www.infoq.com/articles/fitness-functions-architecture/
