---
title: Our own Kafka, or Event Hubs?
topic: Data
level: Architect
minutes: 25
interviewer: Rahul
role: Data engineer
read: why-events, why-messaging
summary: Streams on Azure. Who runs them, how many units you need, why more readers don't always help, and when a queue is better.
---

## Intro

Hello, I am Rahul, and I work with data that never stops coming. Many people choose a streaming tool because they like it. I like some of them too. But today I want reasons that also convince a finance person.

## Q1 · We start with event streaming on Azure, and we have two platform engineers. A new colleague wants our own Kafka on three servers, "because then we have the real thing". What do you recommend?

seconds: 120

### Points

- Chooses Event Hubs, which Kafka programs can talk to
- Own Kafka means servers, disks, upgrades and night work
- Existing Kafka programs mostly change address and sign-in
- Checks which Kafka functions are missing or only in preview
- Two people can't cover nights and holidays

### Good answer

I recommend Event Hubs, and I tell the colleague that they can keep most of what they know.

Event Hubs understands the Kafka protocol. A normal Kafka program can write and read there. Usually we change the address and the sign-in, and not the code. So we get the way of working without the servers.

What decides is people. Three servers sound small. But disks get full, versions must be updated, and one day a server is lost at three in the morning. With two engineers, somebody is always on holiday. I want these two to help our teams, not to look after disks.

The honest price: Event Hubs isn't all of Kafka. Kafka Streams and Kafka transactions are only in preview, and only in the higher tiers. I'd check the current docs. Also, on the Standard tier, the number of partitions can't be changed later.

So before we decide, I ask the colleague for a list: which functions do you need in the first year? If it is only writing and reading, the case is clear.

### Many people say

"Kafka is open source, so it is free." The program is free, and the servers and the nights aren't. The finance person will ask who is on call at night, and then this sentence has no answer.

### Follow-up

The colleague opens the code of the old company, which we have bought. Kafka Streams is used in twelve programs, and it works well. Still Event Hubs?

### Follow-up answer

Now the list has a real point on it. I would not rewrite twelve working programs, and I would not put them on a preview. I'd look for full Kafka as a managed service, so that somebody else runs the servers. Our own servers are my last choice. New, simple streams can still go to Event Hubs, if two systems aren't too many for us.

## Q2 · An airport has a queue for baggage jobs. Each bag must be moved, and each move ends with "done" or "failed". A team wants to change to Event Hubs, "because it is much faster". Do you support this?

seconds: 120

### Points

- Each bag has its own result, so it is a job
- In a stream, one broken event can block those behind it
- Event Hubs has no lock and no dead-letter queue for one event
- Stays with Service Bus, speed isn't the problem here
- A stream fits for many readers and reading again

### Good answer

No. A stream is faster, but it doesn't answer the question of this work.

Each bag has its own story: open, taken by a worker, done or failed. Service Bus knows this for each message. If a worker dies, the job comes back. If a job fails ten times, it goes aside, and the other bags move on.

A stream works differently. A reader goes through the events like through a book and remembers the page. There is no "this one failed, please come back". If event five hundred is broken, my code must stop there, or skip it and save it somewhere.

And is speed a problem? A big airport has maybe thirty bags a second at the peak. A queue does that easily. So we would solve a problem that we don't have.

A stream is right when many readers want the same data, or want to read it again. Here, I'd ask the team what is slow today. I guess it is the work itself, and not the broker.

### Many people say

"Event Hubs can take millions of events, so it is the better one." It is made for another kind of data. A truck isn't better than a taxi because it carries more. The question is what must happen when one single bag fails.

### Follow-up

Now each bag sends its position every few seconds. Six applications read all positions, and the planners want to read last week again. Same service?

### Follow-up answer

No, for this I take Event Hubs. One lost position doesn't matter. Six readers can read the same stored events, each at its own place. Last week can be read again, if we keep the events long enough. On the Standard tier, seven days is the maximum, so I also save the stream as files. The jobs stay in Service Bus.

## Q3 · A wind farm sends two thousand small events a second. Six applications read all of them. The team orders two throughput units, because that is enough for writing. What did they forget, and what do you order?

seconds: 120

### Points

- Reading needs capacity too, not only writing
- Six readers make twelve thousand events a second
- One unit gives about four thousand reads a second
- Orders three units at least, better four with reserve
- Asks if all six really need every event

### Good answer

They forgot the readers.

For writing, the calculation is right. One unit on the Standard tier takes a thousand events a second. Two thousand need two units.

But all six applications read all events. That makes six times two thousand, so twelve thousand a second on the way out. One unit gives about four thousand for reading. I need nearly three units for the reading alone. So two are too few. The writing works perfectly, and the applications fall further and further behind. Nobody understands why, because the sending side is green.

I'd order four, so that we have some room when a reader was away and must catch up. Then it reads faster than normal. There is also a setting that raises the units by itself.

Before I pay, I ask one more question. Do all six need every event? Maybe one application wants only one value per minute. A small program can make this once for all of them.

### Many people say

"Two units, and if it is slow, we add more." It is easy to raise the number, that is true. But first somebody must notice the delay and find the reason. I calculate both directions at the start. It takes one minute.

### Follow-up

The company now wants to connect half a million small devices directly, in the houses of customers. If one device is stolen, only this one must be switched off. Does your design still work?

### Follow-up answer

Not at the door. Event Hubs has no list of devices to manage. I put IoT Hub in front. There, each device has its own identity, and I can switch off exactly one. It can also send a command back to a device. Behind this door, the stream and the six readers can stay. The door is for devices, the stream is for data.

## Q4 · The live map of our city buses is late. One partition is eight minutes behind, the other seven are fine. The team asks for money for the Premium tier. Do you sign it?

seconds: 150

### Points

- One slow partition points to an uneven key
- Asks which key is used, and how events are spread
- One partition has one reader, so more power elsewhere doesn't help
- Chooses a key with many values, like the bus number
- Premium is right when all partitions are full

### Good answer

I don't sign it yet. If the service were too small, all partitions would be late, and Premium could help. Here one is late and seven are fine. So the work isn't spread well.

I ask for the partition key. Maybe it is the bus company. If one company runs half of all buses, all its events go into one partition. And one partition has one reader in a group. This reader has too much to do, while the others wait for work.

The better key is the bus number. There are many, and each bus sends about the same. The positions of one bus still stay in order, and that is the only order that we need.

For tonight, I make the slow reader faster. It can write two hundred positions with one database call, not one by one.

Changing the key has a price. Around the change, old and new events of one bus are in different partitions. So the reader must ignore an older position. It should do that anyway.

### Many people say

"More partitions, then it is spread better." The key decides where an event goes. If half of all events have the same key, they still go together into one partition, no matter if we have eight or thirty-two.

### Follow-up

You have changed the key. A year later, all partitions are equally late, and the database behind them has nothing to do. What now?

### Follow-up answer

Now it is really a question of size. First I check that we have as many readers as partitions, and that each one works in batches. If yes, I need more partitions. On the Standard tier, I can't change the number later, so I'd need a new event hub or a higher tier. This time I'd sign the paper.

## Q5 · We moved from Service Bus to a stream. At night, one broken event arrived. Since then, no event has been processed, and each restart ends at the same place. Before, one broken message never stopped us. What did we lose with the change?

seconds: 120

### Points

- The queue put broken messages aside, a stream doesn't
- After a restart, the reader begins at the last saved place
- The reader meets the same broken event again and again
- Saves the broken event elsewhere and moves on
- An alert on the delay would have shown it at night

### Good answer

We lost somebody who worked for us without a word. In Service Bus, a message that fails ten times goes to the dead-letter queue by itself. The others go on. A stream doesn't have this. The reader is responsible.

What happens now is a circle. The reader takes the event, the code throws an error, the program stops. After the restart, it begins at the last saved place, and that is just before the broken event.

Now I need the shop to run. I save this one event as a file, move the place behind it, and start.

Then I build what we have lost. If an event can't be read, the code writes it into its own store, with the reason, and goes on. If the database is down, it must not go on, because then all events are "broken". It waits and tries again. This difference is the important part.

And I set an alert on the delay of the readers. A silent night should wake somebody up.

### Many people say

"We catch every error and continue." Then nothing stops any more, and that looks good. But when the database is away for ten minutes, we throw away ten minutes of good events. The code must know which kind of error it has.

### Follow-up

The stream keeps events for one day only. It broke on Friday evening, and somebody noticed it on Monday morning. What is left?

### Follow-up answer

Only the last day. Everything between Friday evening and Sunday morning has left the stream, without an error. If we had switched on the copy to storage, called Capture, we could load the gap from the files. If not, we must ask the sender again. So I keep events longer than our longest weekend. And the alert comes after some minutes of delay, not after days.

## Tips

- For streams, always calculate two directions: what comes in, and what all readers take out.
- One late partition is a key problem. All late partitions are a size problem.
- Say what the queue did for you before you give it up.
