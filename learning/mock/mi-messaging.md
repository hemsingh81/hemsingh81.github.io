---
title: Queues, topics and Kafka
topic: Architecture
level: Senior
minutes: 25
interviewer: Amit
role: Senior backend developer
read: messaging-delivery, messaging-choosing, messaging-kafka, messaging-failures
summary: Choose between a queue, a topic and a log, keep order, and handle messages that fail.
---

## Intro

Hello, I am Amit, and I work on the order system here. We send a lot of messages between services, so today I want to hear how you think about them. Please talk to me like a colleague, and ask me if a question is not clear.

## Q1 · What is the difference between a queue and a topic? Give me one example of each from a shop.

seconds: 90

### Points

- In a queue, each message is processed by one consumer
- In a topic, every subscription gets its own copy
- Gives a queue example, such as making an invoice
- Gives a topic example, such as "order placed"
- Says a command fits a queue and an event fits a topic

### Good answer

A queue gives each message to one worker. A topic gives a copy of each message to every subscription. In a shop, making the invoice PDF is a good job for a queue. I can start ten workers, they compete for the messages, and each invoice is made by one of them. "Order placed" is good for a topic. The stock service, the email service and the reporting team all want to know about it, and each one gets its own copy. If one of them is slow, the others are not affected. My simple rule is this. If I say "please do this", it is a command, it has one receiver, and I use a queue. If I say "this has happened", it is an event, and I use a topic, because I don't need to know who listens. Next month a new team can add a subscription, and I don't change my code.

### Many people say
"A queue is point to point, and a topic is publish and subscribe." These are the right names, but they don't show when to use which one. Think of the mistake: if stock and email read "order placed" from the same queue, each one gets only some of the orders, and nobody sees an error.

### Follow-up

The email service was down for one hour. What happens to its copies of the messages?

### Follow-up answer

They wait in its own subscription, if that subscription existed before the messages were sent and the messages have not expired. When the service comes back, it reads them all. So I check the time to live, and I make sure the service can handle a big group of old messages without sending emails that no longer make sense.

## Q2 · You are starting a new order platform on Azure. Kafka or Service Bus: how do you decide?

seconds: 120

### Points

- Asks first what the messages are used for
- Service Bus fits work items, with locks, retries and dead letters
- Kafka fits big event streams that many teams read
- Kafka keeps events after reading, so consumers can read them again
- Considers the skill and effort needed to run it
- Gives a clear choice for this order platform

### Good answer

I first ask what we do with the messages. If each message is a piece of work, like "charge this order", I choose Service Bus. It locks one message for one worker, tries again when the work fails, and moves a bad message to a dead-letter queue. I get this without writing it myself. If we have a very large stream of events, like clicks or prices, and many teams want to read it, I choose Kafka. Kafka is a log. Reading does not remove an event. It stays for the time we set, so a new team can start from the beginning and read it all again. I also look at the people. Kafka needs more knowledge about partitions, offsets and consumer groups, even when a cloud service runs it. For this order platform I would start with Service Bus, because orders are work items and the team is new. If analytics later needs a stream, I can add Event Hubs, which supports the Kafka protocol.

### Many people say
"Kafka, because it is faster and all the big companies use it." For very large streams, Kafka is a strong choice. But a new order platform seldom has a problem with the speed of its broker. It has problems with orders that fail, and there the team would have to build a lot itself.

### Follow-up

Is it wrong to use both in one company?

### Follow-up answer

No. Many companies use Service Bus for business commands and Kafka for event streams. It is wrong only when nobody decided it. Two brokers mean two things to learn, watch and pay for. So I would write a short rule that says which one to use, and why.

## Q3 · All updates for one customer must stay in order, but we also want to process many messages at the same time. How do you do that?

seconds: 120

### Points

- Order is needed per customer, not for all messages
- In Kafka, uses the customer id as the message key
- Same key goes to same partition, read by one consumer
- In Service Bus, uses sessions with the customer id
- Adds a version number so old updates can be ignored
- Says one bad message can block the others behind it

### Good answer

I don't need order for everything. I need order for each customer. So I group by customer and run the groups in parallel. In Kafka, I use the customer id as the key. All messages with the same key go to the same partition, and inside one consumer group only one consumer reads that partition. So one customer stays in order, and many partitions work at the same time. In Service Bus, I use sessions, with the customer id as the session id. One receiver holds the session, and other receivers take other customers. I also put a version number on each update. If version four arrives after version five, I ignore it. This protects me when a message is sent again. There is one danger. If one message of a customer fails again and again, the next ones must wait. In Kafka the whole partition waits, so other customers wait too. So I decide early what happens to a failed message.

### Many people say
"I use only one consumer, then the order is safe." This is correct for a small system. But all customers now wait for one slow message. And even one consumer doesn't always protect the order: if it puts a failed message back at the end of the queue, newer updates go first.

### Follow-up

You add more partitions to the Kafka topic next year. What happens to the order?

### Follow-up answer

With the normal key rule, the partition is calculated from the key and the number of partitions. So a customer can move to another partition. Old messages are in one place and new ones in another, and order can break for some time. I plan enough partitions at the start, or I move to a new topic carefully.

## Q4 · It is Monday morning, and you find forty thousand messages in the dead-letter queue. What do you do?

seconds: 150

### Points

- Does not send all messages back immediately
- Groups the messages by error reason and start time
- Checks what changed, such as a release or a slow service
- Repairs the cause first, then tests with a few messages
- Replays slowly, and only if the consumer handles duplicates
- Adds an alert, so it is found early next time

### Good answer

First, I don't press "send everything back". If the cause is still there, all forty thousand will fail again. I look at the messages in groups. What is the error reason, which message type, and when did it start? Usually there are only two or three groups. Then I compare the start time with our releases and with the health of the services we call. Maybe a new field arrived on Saturday, and our code can't read it. At the same time, I tell the business which orders are waiting. Then I repair the cause and send back ten messages. If they work, I replay the rest slowly, so I don't overload the database. Before that, I check that the consumer is safe when the same message comes twice. Some messages are too old, for example a price offer from Saturday. I ask the business before I drop them. Finally, I add an alert on the number and age of dead letters. We should know on Saturday, not on Monday.

### Many people say
"I send them all back. Often it was only a short network problem." Sometimes this is really the reason, and then it works. But the normal orders of Monday morning would now wait behind forty thousand old messages. So even with a good reason, sending everything at once makes a second problem.

### Follow-up

How do you decide which errors go to the dead-letter queue at once, and which ones you try again?

### Follow-up answer

If waiting can help, I try again, for example after a timeout or when a service is busy. If waiting can't help, I move it at once, for example when the message has a missing field or a wrong format. Retrying a broken message only wastes time and blocks good messages.

## Q5 · A developer says: "Our broker promises exactly-once, so we don't have to think about duplicates." Do you agree?

seconds: 120

### Points

- Does not agree, or agrees only inside clear limits
- The promise ends at the border of the broker
- A consumer can finish work and crash before it confirms
- Duplicate detection in Service Bus works only inside a time window
- Makes the consumer idempotent, using a stored message id
- Saves the id and the change in the same transaction

### Good answer

No, I don't agree. The promise is real, but it is smaller than people think. Kafka has transactions, and they work well when I read from Kafka and write back to Kafka. Service Bus can find duplicates that the sender sends twice, but only with the same message id and inside a time window. My own database and the payment company are outside these promises. Think about this case. My consumer saves the payment in the database. Then it crashes, before it tells the broker "I am done". The broker gives the message again, and that is correct behaviour. Now I pay twice. So I make the consumer idempotent, which means that running it twice gives the same result as once. I store the message id in a table, in the same transaction as the payment row. If the id is already there, I skip the work and confirm the message. So I plan for at-least-once delivery, and I make the result happen once.

### Many people say
"Yes, we only have to switch on duplicate detection in Service Bus." The setting is real, and it helps when a sender sends the same message twice. But if our consumer crashes before it confirms, the broker delivers the one message again. For the broker this is no duplicate, so the setting doesn't help.

### Follow-up

What if the work is sending an email, so there is no database transaction?

### Follow-up answer

Then I can't make it perfect. I save a record that says "sending", send the email with a stable key if the email service supports one, and then mark it as sent. After a crash, a small risk stays. For an email, one rare duplicate is usually better than no email.

## Tips

- Say what the message is, a command or an event, before you name a product.
- Always say what happens when a message comes twice, comes late or fails.
- For order questions, ask "order inside which group?" It shows real experience.
