---
title: Who is listening to this event?
topic: Architecture
level: Senior
minutes: 25
interviewer: Amit
role: Senior developer
read: arch-event-driven, messaging-why, messaging-outbox
summary: Events in daily work - good names, the right content, hidden dependencies, lost events and new listeners.
---

## Intro

Hello, I am Amit, a senior developer. We have used events between our services for some years, and we have made most of the mistakes ourselves. I will tell you about a few of them, and I'd like to hear how you see it.

## Q1 · In our code I found an event with the name "send invoice email". The developer says it is an event because it goes over the topic. What do you say to them?

seconds: 90

### Points

- It is a command, because it tells somebody what to do
- An event says what happened, in the past tense
- With this name, the sender must know that an email service exists
- A command has one receiver, an event has none or many
- Asks who is responsible when nothing happens
- Suggests a name like "invoice created"

### Good answer

I'd say that the way of transport doesn't make it an event. This is a command. It tells one receiver what to do.

An event says what happened: "invoice created". The sender is finished. It doesn't know who listens. Maybe nobody, maybe five services.

This is not only about words. With "send invoice email", the invoice service knows that emails exist. If the business wants an SMS tomorrow, the invoice team must change its code. With "invoice created", the message team changes its own part, and the invoice team has nothing to do.

I use one simple test question: if nobody reacts, is it the sender's problem? If yes, it's a command, and then I want one clear receiver, and an answer or an error. If no, it's an event.

Commands are not bad. "Charge this card" should be a command, because it must happen exactly there, and it can be refused. I only want the name to tell the truth.

### Many people say

"Events are asynchronous and commands are synchronous." This sounds right, but a command can also wait in a queue. The real difference is the meaning: who knows whom, and who must act when nothing happens.

### Follow-up

The legal team says that every invoice email must be sent, always. Do you still use an event?

### Follow-up answer

Yes, it can stay an event, but now the duty needs an owner. The message team owns it. It saves which invoices were mailed and compares them each day with all invoices. An event alone gives no such promise, because the sender doesn't know if anybody listened.

## Q2 · A cinema system sends an event that says only, "booking 812 has changed". Eleven services receive it, and all of them ask the booking service for the details. On Saturday evening the booking service falls over. What do you change?

seconds: 150

### Points

- One change creates eleven calls back, just at the busiest time
- Puts the fields that most listeners need into the event
- The call back can also return a newer state than the event
- A version number helps to ignore old events
- Big events also cost: more fields to keep, private data in many places
- Stays small when data is secret or very large

### Good answer

I'd put the most needed data into the event. Now each change creates eleven extra calls, and on Saturday evening there are thousands of changes. We wanted services that are independent, but all of them need the booking service in the same second.

There is a second problem that people often miss. When a slow listener asks for the details, it gets the state of now, not the state of the event. Perhaps the booking was changed again, or it is already cancelled. So the listener can miss a step.

So I'd send the booking id, a version number, the film, the time, the seats and the new status. With the version, a listener can ignore an event that is older than what it already knows.

But I don't put everything inside. Each field is a promise for years. And the phone number of the guest should not lie in eleven databases. For such data, the few services that need it make a call, with the right permission.

### Many people say

"We add more servers for the booking service." This helps until the next good film. The load comes from our design: each new listener adds one more call for each change. Eleven today, twenty next year.

### Follow-up

The event now has forty fields, because each team asked for one more. Is that better?

### Follow-up answer

No, now nobody dares to change it. I look at which fields are really read. Facts about the booking stay. Fields that belong to others, like film ratings, go out, and those listeners get them from the owner. If two groups need very different things, I'd rather send two events with clear names.

## Q3 · The team is proud and says, "We have no direct calls any more, only events, so our services are independent." But every release still needs four teams. How can both be true?

seconds: 120

### Points

- Events remove the waiting, not every dependency
- Listeners depend on the fields and on their meaning
- An event that waits for an answer event is a hidden call
- A shared library with event classes forces common releases
- Test: can we release or stop one service alone?
- Writes down who listens to what

### Good answer

Because events take away only one kind of dependency: the waiting. The others are only harder to see.

First, the content. If four services read the same event, they all depend on its fields and their meaning. Second, a hidden conversation. Service A sends "price needed" and then waits for "price calculated". This is a normal call, only slower and harder to follow. Third, and I see this often, all services use one shared library with the event classes. If it changes, everybody must build and release.

So I first write down who listens to what. Then I'd often remove the shared library, and each listener reads only the few fields it needs. For the hidden conversation, a direct call may be more honest.

My test is simple: stop one service for an hour. If the others go on and it catches up later, then they are independent.

### Many people say

"Then the events are not done correctly, we need better tools." Tools show the messages, but the problem is in the design. If four teams must always change together, they share one business process, and no broker can separate that.

### Follow-up

And if all four teams really must change together each time?

### Follow-up answer

Then perhaps the border between the services is in the wrong place. If one business rule lives in four services, each change of the rule needs four teams. I'd ask if this rule can move into one service. That often helps more than any work on the events.

## Q4 · A passenger paid for a train ticket but never got a seat. All services say, "Not our fault", and there is nothing in any error queue. Somewhere an event was lost. How do you find it?

seconds: 150

### Points

- Helps the passenger first and counts how many others there are
- Follows one booking id from the start to the end
- Sender: was the payment saved, but the event never sent?
- Broker: a filter or an expired message can remove it silently
- Listener: said "done" too early, or hid an error
- Later: a check that finds "paid but no seat" within minutes

### Good answer

First the passenger gets a seat by hand. Then one query: how many payments of this week have no seat?

Then I take one booking id and walk through the chain.

First stop, the sender. Is the payment in its database, but the event was never sent? This happens if the service stops between saving and sending. An outbox table solves it: event and payment are saved together.

Second stop, the broker. An empty error queue proves little. A subscription with a filter drops messages that don't match, normally without any error. And a message can expire. In Service Bus, expired messages go to the dead-letter queue only if we switch this on.

Third stop, the listener. Maybe it told the broker "done" before the work was finished, and then it crashed. Or the code caught an error and only wrote a log line.

Then I send the missing events again. And I add a small job that looks every five minutes for payments without a seat.

### Many people say

"I look into the dead-letter queue, and if it is empty, the broker did its work." The dead-letter queue shows only messages that failed in a known way. An event that was never sent, or was filtered out, is not there.

### Follow-up

You send three hundred missing events again. What do you check before you press the button?

### Follow-up answer

That a listener who already has the event does nothing the second time. It must know the event id. I also check the age: a seat for yesterday's train makes no sense, so those people get their money back. Then I send five events first, look at the result, and then the rest.

## Q5 · A new team builds bonus points. They need all orders of the last two years. Their lead says, "Just send all old events again on the topic." What can go wrong?

seconds: 150

### Points

- All other listeners would get the old events again too
- Customers could get old emails or parcels a second time
- Many brokers don't keep events after they were read
- Loads the past from an export, not from the live topic
- Starts listening first, then loads the past, then removes doubles
- Even a private replay contains old versions of the event

### Good answer

The biggest danger is the other listeners. The topic is not only for the new team. The email service, the warehouse and finance would see two years of orders again. Customers could get old emails, or worse.

Also, the old events are perhaps not there. Service Bus doesn't keep a message after it was handled. Kafka can keep them for a long time, and there a new group can read from the start without disturbing others. But then they meet all old forms of the event.

I'd do it in another way. The order team gives an export of the past, for example as files. The order of the steps is important. First the new team starts to collect live events, but doesn't process them yet. Then they load the export. Then they process the collected events and skip each order version they already have. If they do it the other way round, the orders between export and start are missing.

The price is one export that somebody must build.

### Many people say

"No problem, all our listeners are idempotent." That means doing it twice has the same effect as once. But many services remember event ids only for some days. After two years, an old order looks completely new to them.

### Follow-up

The new team made a mistake and must calculate all points again. Do they need the export again?

### Follow-up answer

Not if they planned for it. They should keep their own copy of the orders, with only the fields they need. Then they can delete the points and calculate again from their own data, without asking the order team. The price is some storage, and one more place to clean when a customer is deleted.

## Tips

- When you name an event, use the past tense and ask, "Who has a problem if nobody listens?"
- An empty error queue is not proof. Say how you count from the start of the process to its end.
- Always name one price of events. For example, it is harder to see who depends on whom.
