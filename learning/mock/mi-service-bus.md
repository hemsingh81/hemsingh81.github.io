---
title: Where did my message go?
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Amit
role: Backend developer
read: messaging-service-bus, messaging-operations, why-messaging
summary: Locks that end too early, a busy session, messages for later, and orders that disappear without an error.
---

## Intro

Hello, I am Amit, a backend developer. We use Azure Service Bus for almost everything that may happen a little later. It is a reliable service, and still we lost some nights with it, mostly through our own settings. So I will tell you some of these stories, and you tell me what you would do.

## Q1 · Service Bus can delete a message at the moment when you read it. That is simpler and faster than lock and complete. When is this fine for you, and when never?

seconds: 90

### Points

- Delete on read: a crash after reading loses the message
- Fine when a lost message does no harm
- Never for orders, payments or anything a customer waits for
- With a lock, a crash brings the message back
- The price of the lock is that work can happen twice

### Good answer

It is fine when I can lose a message and nobody is hurt. For example, a bus sends its position every five seconds. If one is lost, the next one comes soon.

I never use it for orders or payments. If my worker reads the message and crashes one second later, the message is already deleted. Nobody has it any more, and we also see no error.

With lock and complete, the message stays in the queue, but it is hidden from the others for a time. When my work is done, I say "complete", and then it is deleted. If I crash, the lock ends, and another worker gets it.

This safety has a price that many people forget. The worker can finish the work and crash just before "complete". Then the message comes again, and the work is done twice. So my handler must be safe for a second run.

The real choice is: do I accept a loss, or do I handle a double? For business data I take the double.

### Many people say

"We always use the lock, because then every message is processed exactly once." The first half is a good default. The second half is wrong. The lock protects against a loss, but after a crash the same message comes again. The handler must expect that.

### Follow-up

The bus company now wants to calculate the fuel cost from these positions. Do you still delete on read?

### Follow-up answer

Now a missing position changes a number that somebody pays for, so I would switch to the lock. But I would also ask how exact it must be. If one lost position in ten thousand changes nothing important, the simple way can stay. I would write this decision down together with the finance person.

## Q2 · Our invoice worker needs about ten seconds per message, and the lock is one minute. No worker crashes. Still, some customers get the same invoice twice. What do you suspect?

seconds: 150

### Points

- The lock starts when the message arrives at the worker's machine
- Messages loaded in advance wait there with a running lock
- Fifty waiting messages of ten seconds are too long
- The lock ends, and a second worker gets the same message
- Turns loading in advance off, or makes it very small
- Makes the invoice safe for a second run anyway

### Good answer

Ten seconds and one minute look safe, so I ask about one setting: prefetch. That means that the client loads messages in advance and keeps them in memory.

The lock of a message doesn't start when my code begins to work. It starts when the message leaves the queue. Suppose the client loads fifty messages, and my worker takes them one after the other. The tenth message already waits ninety seconds. Its lock is over, Service Bus gives it to another worker, and both create the invoice. The automatic renewal of the lock doesn't help here, because it starts only when my handler gets the message.

So I set prefetch to zero. For work of ten seconds, loading in advance saves almost nothing. It is made for very short work.

The error "lock lost" in our logs would prove my idea.

And I make the invoice safe: the order number is unique in the invoice table, so a second run finds the first invoice and stops. I do this in any case, because a short network problem can also end a lock.

### Many people say

"I raise the lock to five minutes." The double invoices become fewer, so it looks repaired. But messages still wait with a running lock. And after a real crash, the message is now hidden for five minutes before somebody else can take it.

### Follow-up

Now some invoices have a thousand lines and need eight minutes. The longest lock is shorter than that. What do you do?

### Follow-up answer

The client can renew the lock while my handler works, so I set the renewal time longer than the longest invoice. But a renewal can fail, so the work must still be safe for a second run. For such long work I prefer to cut it: one message for each part, and the last one puts the invoice together.

## Q3 · Orders of one shop must stay in order, so we use sessions, with the shop as the session. One big shop makes half of all orders. We went from five to twenty workers, and it is not faster. Why?

seconds: 120

### Points

- One session is handled by only one worker at a time
- The big shop is one session, so one worker does half
- More workers only help when there are more sessions
- Asks which order is really needed: shop or single order
- Uses the order number as the session, if this is enough

### Good answer

A session has a strict rule: only one worker at a time may handle it. This is how the order is kept. So the big shop is one session, and one single worker does half of all the work. The other nineteen share the rest, and many of them have nothing to do.

I would not add workers. I would question the session. Why must all orders of a shop stay in order? In most cases, only the steps of one order matter: created, paid, sent. Two different orders don't care about each other.

If the business agrees, I use the order number as the session. Then we have thousands of small sessions, and twenty workers can really work in parallel.

This has a price. If something depends on the whole shop, like "the last ten products in stock", the order in the queue doesn't protect it any more. Then the database must check it at the moment of the sale.

### Many people say

"Then we need more partitions or a bigger tier." A bigger tier gives more power to Service Bus, but the rule stays: one session, one worker. The limit comes from our own choice of the key. Hardware can't repair that.

### Follow-up

You use the order number now. The message "order created" fails again and again, and behind it waits "order paid". What happens?

### Follow-up answer

After the last try, the first message goes to the dead-letter queue, and the session continues with "order paid". So the handler meets a payment for an order it doesn't know. It must notice this and put the message aside too, with a clear reason. After the repair, I send both again in the correct order.

## Q4 · A restaurant must accept an order within five minutes, or we cancel it and tell the guest. A colleague sends a Service Bus message that is scheduled for five minutes later. What do you check in this design?

seconds: 120

### Points

- The idea is good: no worker has to ask all the time
- The message must check the current state before it cancels
- Accept and cancel can come in the same second
- Only one change may win, decided in the database
- Five minutes is the earliest time, not an exact time
- Handles a crash between saving the order and sending

### Good answer

I like the idea. We don't need a job that looks through all orders every few seconds. But I check four things.

First, the message is only a reminder, not an order to cancel. When it arrives, the handler reads the current state. If the restaurant has accepted, it does nothing.

Second, both can happen in the same second. The restaurant presses "accept", and the reminder arrives. So the database decides: change the state to "cancelled" only if it is still "waiting". The same rule is there for "accept". One of them changes a row, the other one changes nothing and tells its user.

Third, the time. Five minutes later, the message becomes visible in the queue. If the workers are busy, it takes longer.

Fourth, the start. We save the order and then crash before we send the reminder. Then this order waits for ever. So I write the reminder in the same transaction, in an outbox, or a small job looks once an hour for old waiting orders.

### Many people say

"When the restaurant accepts, we delete the scheduled message, so nothing can go wrong." Deleting it is polite, but it can fail or come too late. The safe place is the check in the database. If the check is there, an old reminder does no harm.

### Follow-up

The business now wants a different time for each city, and wants to change it during the day. What happens with messages that are already scheduled?

### Follow-up answer

They keep their old time, because it is fixed in the message. So I save the end time in the order and use the message only as a wake-up call. If the message comes too early for the new time, the handler schedules a new one and stops. If the new time is shorter, I need the small regular job too.

## Q5 · On Saturday our worker was down for three hours. Now it runs again. The queue is empty, and the dead-letter queue is empty too. But three hundred orders are missing. Where are they?

seconds: 150

### Points

- The messages had an end time and got too old
- By default, expired messages are deleted without an error
- The shorter end time wins: message or queue
- Turns on dead-lettering for expired messages
- Finds the missing orders by comparing with the database
- Sets an alert on the age of waiting messages

### Good answer

I think they got too old. Every message can have an end time, called time to live. The shorter one wins, message or queue. Suppose it was two hours, and the worker was down for three.

Now the surprise: normally an expired message does not go to the dead-letter queue. It is simply removed. There is a setting for it, and it is off by default. So there is no error, and all queues look clean.

First I repair the damage. The orders are still in our order table. I compare: which orders from Saturday have no result? Those I send again.

Then I change three things. I turn on dead-lettering for expired messages. I ask what the end time was for. A price update may get old, an order may not. And I set an alert when no worker takes messages, or when the oldest one waits too long.

If it was a topic, I would also check the filters. A message that fits no subscription disappears quietly too.

### Many people say

"Service Bus must have lost them, I open a ticket with Microsoft." It is possible to ask, but it is very rarely the reason. The broker did what the setting told it. When messages disappear without an error, look first at end time, filters and receivers that you forgot.

### Follow-up

You send the three hundred orders again. How do you make sure that nobody gets two deliveries?

### Follow-up answer

Some of them were maybe processed, only the result is missing. So the handler checks by order number if a delivery exists, before it creates one. The duplicate detection of Service Bus doesn't help me here. It compares message ids only for a limited time, and Saturday is probably too long ago.

## Tips

- For each message, say what happens after a crash: before the work, during the work and after the work.
- Name the setting and its default. Many surprises in Service Bus are defaults.
- Say what the database protects and what the queue protects. A queue alone is never the whole answer.
