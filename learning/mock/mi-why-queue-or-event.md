---
title: A job, a piece of news or a stream?
topic: Architecture
level: Senior
minutes: 25
interviewer: Amit
role: Senior developer
read: why-messaging, why-events
summary: Service Bus, Storage queue, Event Grid, Event Hubs or just a table. Choose for each message, and know what happens when nobody listens.
---

## Intro

Hi, I am Amit. In my first years I used one service for every kind of message, and I had some long nights. So I like to hear how you decide. Tell me what happens to the message when the receiver is away.

## Q1 · A parking company has three messages: "a car has arrived", "charge this card", and the temperature of the machine room, ten times a second. Which Azure service gets which one, and why?

seconds: 120

### Points

- "Charge this card" is a job for Service Bus
- "A car has arrived" is news for Event Grid
- The temperature is a stream for Event Hubs
- Asks what happens if one message is lost
- One service for all would be possible, but wrong for two

### Good answer

I ask for each message: what is lost, if nobody listens for an hour?

"Charge this card" is a job. If it is lost, we lose money. If it runs twice, a customer is angry. So I take Service Bus. It keeps the message until a worker says "done", it tries again, and it puts broken ones aside.

"A car has arrived" is news. The display wants to know it, maybe the statistics too, and the sender doesn't care who listens. Event Grid sends it to all of them. I must remember that it tries for a limited time. If this news decides about the bill, it isn't only news any more, and I put a queue behind it.

The temperature comes ten times a second. One value means nothing, the line means something. Event Hubs stores the line, and several programs can read it again.

Could one service do all three? Service Bus could. But for the temperature, I'd pay for care that nobody needs.

### Many people say

"Service Bus for everything, then we have only one service to learn." For a small company, this can be a fair choice. But then say it with the price: the stream makes many operations, and nobody can read yesterday's values again.

### Follow-up

The temperature now comes once an hour, and only when it is too high, somebody must drive there. Is it still a stream?

### Follow-up answer

No. One value in an hour is no stream, and Event Hubs would cost money all day for nothing. The device can send only the alarm. The alarm is a job, because a person must go there, so it belongs in a queue. The same data can change its kind when we use it in another way.

## Q2 · A photo studio makes a small preview for ten million customer photos a month. Somebody chose Service Bus Premium, "the professional one". The order doesn't matter, and doing it twice is harmless. Do you keep it?

seconds: 120

### Points

- The message is tiny, simple and may be repeated
- A Storage queue is enough and much simpler
- Premium is paid by the hour, also when nothing happens
- A Storage queue itself doesn't put broken messages aside
- Would stay on Premium if the company pays for it anyway

### Good answer

I would take a Storage queue here.

The message only says "make a preview of photo so-and-so". It is small. The order doesn't matter. If it runs twice, we write the same picture again. So we need no sessions, no transactions and no check for duplicates. These are the things that make Service Bus worth its price.

Ten million a month is about four in a second on average. That is easy.

Premium is paid by the hour. The studio pays for it at night too.

I lose one comfortable thing. A Storage queue doesn't put a broken message aside by itself. So I look at the counter. After five tries, the message must go to a second queue, with an alert. Azure Functions does this move for us, other workers need some code. If we want it in the queue itself, Service Bus Standard is a fair choice too.

If the company already has a Premium namespace for other work, I'd leave the previews there. An extra queue costs nothing then.

### Many people say

"Storage queues are only for tests." No, they run in big systems every day. They do less, and here less is enough. "Professional" isn't a reason. A reason would be: we need this function, and only Service Bus has it.

### Follow-up

The studio starts to sell prints. Each photo in the queue is now a paid order, and customers must get exactly one print. Same service?

### Follow-up answer

Now I move the print orders to Service Bus. A lost message is a customer who has paid and gets nothing. I want the dead-letter queue. But no broker promises exactly one print. So the order number is also a unique key in our database, and a second message finds the first print. The previews stay in the simple queue.

## Q3 · Contracts arrive as files in Blob Storage, and Event Grid calls our service directly for each one. On the last day of the quarter, nine thousand files come in ten minutes. Our service answers with errors. What do you put in between, and why?

seconds: 120

### Points

- Event Grid pushes as fast as the files come
- Puts a Service Bus queue between Event Grid and the service
- The worker then decides about its own speed
- Calculates how long the queue needs to get empty
- Failed files wait in the dead-letter queue

### Good answer

Nine thousand in ten minutes are fifteen a second. Event Grid doesn't wait until we have time. It calls us as fast as the files arrive.

So I put a queue in between. Event Grid is still good at the first part. It notices the new file, and we don't have to search. But it gives the news to a Service Bus queue. The queue takes everything in seconds. Our workers take the next file when they are ready.

Then I calculate. Say one file needs two seconds, and we run ten workers. That is five files a second, so nine thousand files need thirty minutes. I ask the department if this is fine. If not, I take more workers, as many as the database can carry.

Another gain: a broken file goes aside after some tries, and the others go on.

The price is one more part and a small delay. And both services can deliver twice, so the worker checks if the contract is already there.

### Many people say

"We scale the service to fifty copies on that day." Then the service survives, and the database gets the push in its place. The files don't have to be ready in ten minutes. A queue uses exactly this fact, and more copies ignore it.

### Follow-up

Another customer has twenty files a day, and each one needs one second. Do you build the same queue for them?

### Follow-up answer

No. For twenty files, Event Grid can call the function directly. I switch on the place for undelivered events, so that a bad hour doesn't lose a file. And once a day, a small check compares: files in the container against contracts in the database. This is simpler than a queue, and it also finds mistakes that a queue would not see.

## Q4 · Our application writes jobs into a table in SQL Server, and one worker reads them. Three hundred jobs a day, for years without trouble. The new architect wants Service Bus. You are in the meeting. What do you say?

seconds: 120

### Points

- Asks which problem the table causes today
- Job and business data are saved in one transaction
- With Service Bus, a lost message between both must be solved
- Three hundred a day is no load for the database
- Names the signs that would make a queue right

### Good answer

I ask the new architect which problem we have today. If nobody can name one, I'd keep the table.

It has one strong advantage. The application saves the order and the job in one transaction. Both are there, or none of them. With Service Bus, I save the order first and then send a message. If the program stops between the two steps, the job is lost. To repair that, I need an extra table for messages that must still be sent. So we would have a table and a queue.

Three hundred jobs a day are nothing. The worker can look every ten seconds, and the database doesn't feel it.

What must be right in our table? Two workers may never take the same job, failed jobs need a counter, and somebody must see old jobs.

I'd write down when we change: several systems want the same job, or the looking begins to hurt the database. Then Service Bus is the better place.

### Many people say

"A database is not a queue." You can read this sentence in many blogs. It is true for a thousand jobs a second. For three hundred a day, it takes a working system and replaces it with two parts that can fail separately.

### Follow-up

Next year, four other systems need each job too: billing, statistics, a partner and the warehouse. Each one works at its own speed. What do you do?

### Follow-up answer

This is my sign. Four systems should not read our table, because then we can never change it. I'd send one event to a Service Bus topic, and each system gets its own subscription. If the partner is down for a day, only this line grows. The table stays as the safe step before sending, so that no event is lost.

## Q5 · After a wrong change, our service answered Event Grid with "forbidden" for thirty minutes. We were relaxed, because Event Grid tries again for twenty-four hours. But eight hundred events never came. Why?

seconds: 120

### Points

- Not every error is tried again by Event Grid
- "Forbidden" stops the tries at once
- Without a dead-letter place, the event is dropped
- Finds the missing events by comparing with the source
- A queue as the target would have protected us

### Good answer

The twenty-four hours are only for errors that can get better, for example "I am busy" or no answer. Some answers mean "don't try again". "Forbidden" is one of them, and so is "bad request". Event Grid thinks: this will be the same in one hour. So it stops at once.

If we had set a place for undelivered events, they would be in a storage container now. We hadn't, so they are gone.

First I repair the damage. The events came from somewhere, for example from files. I compare all files of these thirty minutes with our results, and start the work for the missing ones.

Then I change the design. I switch on dead-lettering for each subscription, with an alert. And I let Event Grid deliver into a Service Bus queue. The queue nearly never says "forbidden", and our own mistakes happen behind it.

I'd also test permissions in the pipeline, because this small mistake will come again.

### Many people say

"Event Grid is not reliable." It did what its documentation says. The real problem is that we knew one number, twenty-four hours, and not the conditions around it. For each service, ask when it stops trying.

### Follow-up

Imagine the same wrong permission, but our worker reads from Service Bus. It can't read for thirty minutes. How many messages do we lose?

### Follow-up answer

None. The messages stay in the queue until their time to live ends, and we choose this time. The worker pulls, so a wrong permission only means that nobody comes. When we repair it, the work goes on. It can still go wrong if the time to live is very short, or if nobody notices the problem for weeks.

## Tips

- Use the same question each time: what is lost if nobody listens for an hour?
- Say who sets the speed: the sender, the broker or your worker.
- A simple table or a simple queue is a good answer, when you say its limit.
