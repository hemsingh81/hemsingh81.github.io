---
title: Sagas, outbox and safe retries
topic: Architecture
level: Architect
minutes: 25
interviewer: Arjun
role: Architect
read: arch-data-workflow-patterns, dp-saga, messaging-outbox, services-resilience
summary: Keep data correct across many services when there is no single transaction.
---

## Intro

Hi, I am Arjun, one of the architects. Today we talk about business steps that go through many services, and what happens when one step fails. I like honest answers about failure, so please tell me also what your design can't do.

## Q1 · Inside one database a transaction keeps everything correct. Why don't we simply use one transaction across five services?

seconds: 90

### Points

- Each service has its own database, so no shared transaction
- Two-phase commit exists, but holds locks while it waits
- If the coordinator fails, the others can stay blocked
- Many modern brokers and web APIs don't support it
- Uses local transactions with messages and compensation instead

### Good answer

Because each service owns its own database, and a normal transaction lives inside one database. There is a way to do it across databases. It is called two-phase commit. First a coordinator asks everybody "are you ready?", and then it says "commit". The problem is the waiting time. Between the two steps, every database holds its locks. If one service is slow, all are slow. If the coordinator stops at the wrong moment, the others can stay blocked and not know what to do. Also, many message brokers and outside APIs, like a payment provider, don't support it at all. So I accept a different way of working. Each service does its own small local transaction and then tells the next one with a message. If a later step fails, we run an extra action to correct the earlier steps. The data is not the same everywhere at each second, but it becomes correct in the end. I tell the business about this at the beginning.

### Many people say
"Distributed transactions are slow and old, today we use a saga." The direction is right. But it sounds like fashion, and the interviewer will ask what we lose. With a saga, other users can see half-finished work, and we must write code for every undo. A choice without its price is only half an answer.

### Follow-up

Is there a case where you put the two parts back into one service?

### Follow-up answer

Yes. If two parts must always change together, and the business can't accept even a short difference, maybe they belong together. One service with one database is simpler and safer than a clever saga. A wrong border between services is a common reason for too many sagas.

## Q2 · The order service saves an order and then publishes an event. Where can this go wrong, and how do you make it safe?

seconds: 120

### Points

- The save can work while the publish fails, or the opposite
- Changing the order of the two steps doesn't solve it
- Outbox: saves the order and event in one transaction
- A separate process reads the outbox and publishes the event
- The event can be sent twice, so consumers handle duplicates
- Watches the age of the oldest event not sent

### Good answer

These are two different systems, so one can work and the other can fail. If I save first and then crash, the order exists but nobody hears about it. If I publish first and the save fails, everybody hears about an order that doesn't exist. Changing the order only changes the type of the mistake. This is called the dual-write problem. My answer is the outbox pattern. In the same database transaction, I save the order and also a row in an outbox table with the event. Both are saved, or none. Then a separate process reads the outbox and sends the events to the broker. It can read the table every second, or follow the database log with a change data capture tool. If it crashes after sending, but before marking the row, it sends the event again. So consumers must handle a duplicate. I also watch the age of the oldest event that is not sent. If this process stops, the orders still look fine, and nobody notices.

### Many people say
"I put the publish into a try-catch, and if it fails, I delete the order." This handles an error, but not a crash. If the process stops between the two lines, no catch block runs. The delete can fail too. And after a timeout, the event may already be out, while the order is gone.

### Follow-up

The outbox table has two hundred million rows now. What did we forget?

### Follow-up answer

We forgot to clean it. Sent rows should be deleted after a short time, in small groups, or by dropping old partitions. I also want a small index only on rows that are not sent, so the reader stays fast. If we need the history, it belongs in another store.

## Q3 · A trip has a flight, a hotel and a payment. Do the services listen to each other, or does one part lead them? What do you choose?

seconds: 120

### Points

- Names choreography and orchestration and explains both simply
- Choreography is fine for few steps and simple flows
- With many steps, nobody can see the full flow
- Chooses an orchestrator for this trip, and says why
- The orchestrator saves its state and survives a restart
- Keeps business rules of each service inside that service

### Good answer

For this trip I choose one part that leads. This is called orchestration. The other way is choreography, where each service listens to events and reacts. Choreography is good for two or three simple steps, because there is no central part. But a trip has more. The hotel can be full, the payment can wait for the customer, and then we must cancel the flight. With only events, this flow is hidden in many services, and nobody can answer "where is trip number seven now?". With an orchestrator, I can see each step, the timeouts and the corrections in one place. It must save its state after each step, so it continues after a restart. I would use a ready tool for this, for example Durable Functions or Temporal, and not write my own. One warning. The orchestrator only decides which step is next. The rules for hotel prices stay in the hotel service. If not, we build a new monolith in the middle.

### Many people say
"Choreography, because events make the services independent." They are less connected in the code, that is right. But the trip is still one process with an order of steps. Each service must know which event comes before its own work. If the hotel step gets a new rule, several teams must change something.

### Follow-up

In which order do you put the three steps?

### Follow-up answer

I put steps that are easy to undo first, and the step that is hard to undo last. So I hold the flight and the hotel, then I take the payment, and then I confirm both. Best is to reserve the money first and capture it only when everything is confirmed.

## Q4 · A customer pressed Pay, saw a timeout, pressed Pay again, and was charged two times. Lead me through your answer, from today until it can't happen again.

seconds: 150

### Points

- First helps the customer: refund, and find others affected
- A timeout means we don't know the result, not failure
- The client creates one idempotency key for each payment attempt
- The server stores the key with a unique constraint
- The same key returns the first result again
- Passes a key to the payment provider and reconciles daily

### Good answer

Today, I refund the second payment, and I search for other customers with two payments for one order. Then the cause. A timeout does not mean "it failed". It means "we don't know". The first payment worked, but the answer was lost. So the repair is an idempotency key. When the customer opens the payment page, the client creates one unique key for this payment. A second click sends the same key. The server saves the key in a table with a unique constraint before it calls the bank. If the key already exists, the server does not charge again. It gives the first result, or says "still in progress". I also send a stable key to the payment provider, because our own call to them can time out too. Many providers support this. Finally, each day I compare our orders with the provider's list. If one difference stays, we find it before the customer does. A disabled button in the page is nice, but it is not the protection.

### Many people say
"I disable the button after the first click and show a spinner." It is good for the user, and it stops a nervous double click. But this customer pressed again after a timeout, when the page had already given up. The app can also be opened again on another device. The server must recognise the same payment.

### Follow-up

The second request arrives while the first is still running. What do you return?

### Follow-up answer

The key is already saved with the state "in progress". So I don't start a new payment. I return a conflict answer, or an accepted answer with a link where the client can ask for the status. The client waits and asks again. Both requests finally see the same one payment.

## Q5 · Someone in your team says: "A compensation is just a rollback." Is that right?

seconds: 120

### Points

- No, a rollback hides the change, a compensation is new
- Other people could already see and use the first result
- Some actions can't be undone, like a sent email
- A compensation can also fail, so it needs retries
- After many failures, a person must get the case
- Uses a "pending" state to protect against early use

### Good answer

No, and this mistake causes real problems. With a rollback, nobody ever sees the change. In a saga, each step is already saved, so other people can see it. If I reserve the last room and later cancel it, another guest was already told "no room". So a compensation is a new business action, like a refund. The customer sees two lines on the bank statement, not zero. Some things can't be undone. I can't take back an email. I can only send a second one that says sorry. So I put such steps at the end. A compensation can also fail. The refund service can be down. So it must be safe to repeat, and we try again for some time. If it still fails, a person gets the case with all details. I never just write an error in the log. And because others can see half-finished work, I use a clear state, like "pending", so no other service uses the order too early.

### Many people say
"Yes, the saga calls the undo method of every service in the opposite order." The opposite order is often a good plan. But the word "undo" promises too much. Between the step and its undo, the world continues: goods leave, prices change, a guest goes home. The business must decide what a fair correction is.

### Follow-up

How do you test all this before production?

### Follow-up answer

I test each step with a failure on purpose. For every step, I stop the service before the work, after the work, and before the answer. Then I check that the final state is correct, or that a person got the case. I also send every message two times in the tests.

## Tips

- Say what happens after a crash between two steps. This is the heart of the topic.
- Use business words such as refund and cancel, not only pattern names.
- Tell the interviewer when you would avoid a saga. It shows good judgement.
