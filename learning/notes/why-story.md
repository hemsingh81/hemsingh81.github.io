---
title: Start here · Why this one, and not that one
track: Why This Service?
date: 2026-12-25
summary: How to answer every "why this service?" in a cloud interview. Five steps, three full examples, the numbers to ask for first, a map with one hard question for each chapter, and four reading orders.
---

"Which service would you use?" That question is easy. Then comes the next one: "And why not the other one?" Many good engineers lose the round there. They know the right service, but they can't defend it.

After this page, you have one way to answer both questions. You also know which chapter you need first.

## Learning objectives

After reading this page, you'll be able to:

- Answer "why this service?" in five steps and about one minute
- Ask for the numbers that decide, before you name a service
- Repair a weak answer such as "because it scales"
- Say honestly at which point you'd change your mind
- Choose the reading order that fits the time you have

## In short

A strong answer has five steps: **need, choice, why, why not the second one, and when I'd change.** Most people stop after step two.

Interviewers want to hear how you decide. A good reason for a simple service beats a famous name without a reason.

This track has 20 chapters for that. Chapters 1 to 18 each take a group of services, put the rivals side by side and name the number that decides. The AWS twin is there too. Chapters 19 and 20 use the services in whole designs.

## Twenty seconds in an interview

Rohan has an interview in three weeks. Kavita, who holds many interviews, plays the other side.

"We must tell a customer that the order is on its way. What do you use?"

"Service Bus," says Rohan at once.

"Good. Why?"

"It's reliable. And it scales."

"Event Grid is reliable too, and it also scales. Why not Event Grid?"

Rohan is silent. Service Bus was the right answer. But it doesn't feel right any more.

"You knew the service," says Kavita. "But you gave me two words that fit every service in the catalogue. What did you want to say?"

"That the message must not get lost."

"Better. And how long may the customer wait for it? And what if it comes twice?"

"You didn't tell me that," says Rohan.

"No," says Kavita. "You didn't ask."

(Mango Basket, its people and its numbers are invented.)

## The five steps

The picture shows the whole answer. Look at the last arrow: a new number can start the round again.

```mermaid
flowchart TB
  A["1. Need<br/>What must happen, with a number?"] --> B["2. Choice<br/>One service, one sentence"]
  B --> C["3. Why<br/>Two facts that decide"]
  C --> D["4. Why not the second one<br/>Its strength, then its price"]
  D --> E["5. When I'd change<br/>A clear point"]
  E -->|"The number is different"| A
```

These beginnings work for every service.

| Step | How you begin | What the interviewer hears |
|---|---|---|
| 1. Need | "The need is ..., at about ... a second." | This person listens before building |
| 2. Choice | "I'd take ..." | A clear decision |
| 3. Why | "Two facts decide: ..." | Knowledge, not a feeling |
| 4. Why not | "The closest rival is .... It's better at ..., but here ..." | Fair, and has compared |
| 5. Change | "I'd change my mind when ..." | Has seen real systems |

> **Tip:** step 4 begins with something good about the rival. "Kafka is bad" is a warning sign. "Kafka can read last week again, and nobody here needs that" is an answer.

## Ask for the numbers first

Don't name a service before you have two or three numbers. You need only the ones that can change the choice. This table shows what to ask and what the answer decides.

| Ask this | It decides | At Mango Basket |
|---|---|---|
| How many requests a second, normal and at the peak? | Size, tier, limits | 300 normal, 1,200 on Sunday evening, 6,000 in the sale |
| How long is the peak? | Autoscale, or capacity prepared before | 20 minutes |
| Does somebody wait for the result? | Direct call or queue | For the payment yes, for the invoice no |
| How do you find the data: by one key, or with new questions? | NoSQL or SQL | Carts by customer, finance asks something new each week |
| How big is one item? | Message, database or file | An invoice PDF has about 200 KB |
| May something get lost, come twice or in the wrong order? | Queue, stream, sessions | One rider position may get lost, a payment never |
| How long may it be down, and how much data may be lost? | Zones, second region, backup | Orders: 30 minutes, and under one minute of data |
| Who runs it at night? | Managed service or own servers | 2 platform engineers, no night shift |

You often get a number for a day, not for a second. Do this sum aloud: a day has 86,400 seconds. So 180,000 orders ÷ 86,400 are about **2 orders a second**. For a quick guess, divide by 100,000 in your head.

Then ask about the peak. The average hides it. In the sale, 40,000 orders come in 20 minutes, and that's 33 a second.

## Example 1: invoice PDFs

"Each paid order needs an invoice PDF. Where does this code run?" Here are the five steps, one by one.

| Step | The answer |
|---|---|
| Need | "180,000 PDFs a day, 33 a second in the sale. One takes 2 seconds. Nobody waits for it." |
| Choice | "Azure Functions on Flex Consumption, started from a Service Bus queue." |
| Why | "The work starts from a message, so I write no loop. And I can set a brake: 20 instances with 4 messages each are at most 80 runs at once. The database can carry that." |
| Why not the second one | "The API could make the PDF itself, with one part less. But then PDF work and customers share the same CPU, in the busiest minutes of the year." |
| When I'd change | "When a run needs hours or a special tool. Then I'd take a Container Apps job." |

Check the brake as an interviewer would. 80 runs of 2 seconds finish 40 PDFs each second. 33 new ones arrive. So the queue doesn't grow. More in [Functions and the database](#why-functions/h-how-it-scales-and-how-the-database-survives).

## Example 2: riders on the map

"9,000 riders send their position every 5 seconds. Three teams need the data." This is the weak answer first:

"I'd use Service Bus, because it's reliable and we know it."

Now the strong one, as you'd speak it:

"9,000 riders every 5 seconds are 1,800 events a second. One lost position is no problem, because the next one comes soon. Three teams read the same data, and one of them wants last month too. So I'd take Event Hubs. One throughput unit takes in 1,000 events a second, so I'd start with three units. All three teams read the same stored events.

Service Bus is better for jobs, with a lock and a dead-letter queue. But here, each position would be sent, locked and completed for three readers. That's about 12,600 operations a second for data that nobody confirms.

I'd change my mind when each message has its own result, such as done or failed. Then it's a job, not a stream."

One hard question is still open. Try it before you open the answer.

> **Mini-challenge:** "Event Hubs Standard keeps events for at most 7 days," says the interviewer. "And you promised last month." What do you say?

<details><summary>Answer</summary>

"Right, the stream alone isn't enough. I'd switch on Capture. It writes the events as files to storage, and the analysis reads these files. The map and the routes read from the stream."

You accept the point, repair the design and keep the choice. That's worth more than a perfect first answer. More in [Event Hubs or Service Bus](#why-events/h-event-hubs-or-service-bus).

</details>

## Example 3: your turn

"We expect 420,000 orders on the festival day. Our CTO wants Cosmos DB for the orders, because it scales without a limit. What do you think?"

These facts help you. An order changes stock, payment and invoice rows together. Finance asks new questions every week. Even in the worst minutes there are about 50 orders a second. Say all five steps aloud, then compare.

<details><summary>Answer</summary>

**Need:** "420,000 orders are 5 a second on average, and about 50 in the worst minutes. All changes of one order must succeed together."

**Choice:** "Azure SQL Database for the orders."

**Why:** "One transaction covers stock, payment and invoice. And finance gets joins for new questions."

**Why not Cosmos DB:** "It's strong when small documents are read by a known key, many times a second. But a normal transaction there ends at one partition key value. Stock and orders have different keys."

**When I'd change:** "When one server can't take the writes any more, after better queries, indexes, a cache and a bigger size. The carts are another case. There, Cosmos DB is a real candidate."

Did you say something good about Cosmos DB, and name a point for the change? More in [SQL or NoSQL](#why-sql/h-sql-or-nosql).

</details>

## Weak answers and how to repair them

You'll hear yourself say these sentences. That's normal. Learn the question behind each one.

| Weak answer | What the interviewer thinks | Repair |
|---|---|---|
| "It scales." | "To how many? And what's behind it?" | Name the peak and the limit |
| "It's cheaper." | "At which load?" | Say what you pay for: per hour, per message, per gigabyte |
| "Microsoft recommends it." | "For whom?" | Name the need behind the recommendation |
| "We used it in my last project." | "Was it right there?" | Say what was good and what hurt |
| "It depends." | "On what?" | "It depends on two things: ..." |
| "Everybody uses Kubernetes." | "Do they have your team?" | Compare the need with the people who run it |

And if you don't know a limit? Say so, and show how you'd go on: "I don't know the exact number. I'd check the quota page before I decide, and I'd test at twice our peak." An invented number is worse than none.

## The world: Mango Basket

All chapters use the same invented shop. **Mango Basket** sells groceries online in 11 cities. It has small warehouses, called dark stores, and 2 million registered customers. 14 developers and 2 platform engineers look after it.

Follow one order from the top. The numbers in the boxes are the chapters.

```mermaid
flowchart TB
  P["Phone of the customer"] --> N["The way in<br/>Ch 13"]
  H["Partner"] --> G["Rules for partners<br/>Ch 6"]
  N --> A["The shop API<br/>Ch 1, 3, 4 and 5"]
  G --> A
  A --> C["Fast copies<br/>Ch 12"]
  A --> D["Orders and carts<br/>Ch 10 and 11"]
  A --> Q["Work that can wait<br/>Ch 7"]
  Q --> F["Invoice function<br/>Ch 2"]
  F --> B["PDF files<br/>Ch 9"]
  R["Phones of the riders"] --> E["Stream of positions<br/>Ch 8"]
```

Three topics touch every box: identity (Ch 14), monitoring (Ch 15) and staying up (Ch 16).

You'll meet **Rohan**, who asks "why not?", and **Kavita**, who asks back. **Arjun** is the architect, **Ritu** runs the platform and **Suresh** is on call. Other colleagues come when their topic comes.

## The map: one hard question for each chapter

Read a question and give yourself 30 seconds. If you have no answer with a number in it, mark the chapter. Begin with the marked ones.

| Chapter | The hard question |
|---|---|
| 1 · [App Service](#why-app-service) | 6,000 requests a second, and your tier stops at 10 instances. Why is Kubernetes still not the answer? |
| 2 · [Azure Functions](#why-functions) | A hundred copies start in a minute. What happens to your database? |
| 3 · [Container Apps](#why-container-apps) | You have many services, queues and canary releases. Why don't you need a cluster? |
| 4 · [Docker](#why-docker) | A container is so much lighter. Why does anybody still pay for virtual machines? |
| 5 · [Kubernetes](#why-kubernetes) | What do you get *only* from Kubernetes, and who does the upgrade in March? |
| 6 · [API Management](#why-apim) | You already pay for a gateway with a firewall. Why a second one? |
| 7 · [Service Bus](#why-messaging) | Why not a simple table in the database that you already have? |
| 8 · [Event Grid, Event Hubs, Kafka](#why-events) | Three services "send events". Which one can still read last Sunday? |
| 9 · [Storage](#why-storage) | A shared folder works. So why not that one? |
| 10 · [Cosmos DB](#why-cosmos) | Azure SQL can also do 2,800 small requests a second. Why Cosmos DB for the carts? |
| 11 · [SQL or NoSQL](#why-sql) | 90 million rows, 19 seconds. Why is sharding the wrong first idea? |
| 12 · [Redis](#why-redis) | Every server has free memory. Why pay for Redis? |
| 13 · [DNS, CDN, load balancers](#why-network) | Four Azure services spread traffic. Which one never sees your traffic? |
| 14 · [Identity](#why-identity) | The password is in Key Vault now. What does your API show to open the vault? |
| 15 · [Monitoring and releases](#why-monitor) | CPU is low, the average is fine, and customers say "slow". Where do you look? |
| 16 · [Zones, regions, cost](#why-recovery) | Two regions sell the last mango box in the same second. Who gets it? |
| 17 · [Foundry and AI Search](#why-ai) | New models read a million tokens. Why not put every document into the prompt? |
| 18 · [AWS](#why-aws) | 6,000 requests a second, 0.2 seconds each. Does Lambda fit into the default limit? |
| 19 · [Design questions](#why-architecture) | The payment worked, but the order failed. What does your system do now? |
| 20 · [The money dashboard](#why-scenarios) | The queue is empty at last, and now the database is at 100%. What did you forget? |
| 21 · [Short questions, straight answers](#why-short) | Can GPT read our database? Say it in 30 seconds, with the reason. |
| 22 · [Half a question, a whole answer](#why-half) | "Why this design?" You explain all eight boxes. What did you forget? |

Two pages are for training. [The duels](#why-cheatsheet) has 60 choices on one page. [The screen album](#why-screens) shows all service screens and has a memory test: you see the picture, and you name the service and its settings.

## Four reading orders

A full chapter takes about 30 to 45 minutes. If you have less time, read only three parts of it: "In short", "Why this one, and not that one" and "Say it in an interview".

**Three days.** Read the three parts only, and speak more than you read.

| Day | Read | Then do this aloud |
|---|---|---|
| 1 | This page, [1](#why-app-service), [2](#why-functions), [3](#why-container-apps), [7](#why-messaging), [8](#why-events) | The [duels](#why-cheatsheet) about code and messages |
| 2 | [11](#why-sql), [10](#why-cosmos), [12](#why-redis), [13](#why-network), [14](#why-identity) | The duels about data, network and identity |
| 3 | [16](#why-recovery), [19](#why-architecture) | Two designs on paper, then the test in the [screen album](#why-screens) |

**Two weeks.** Read whole chapters, and leave days for repeating.

| Days | Read | Practise |
|---|---|---|
| 1 to 3 | This page, chapters 1 to 5 | Album: where your code runs |
| 4 to 5 | Chapters 6 to 8 | Duels 1 to 23 |
| 6 | Nothing new | Say six answers aloud, and record two |
| 7 to 9 | Chapters 9 to 14 | Duels 24 to 52 |
| 10 to 11 | Chapters 15 to 18 | Duels 53 to 60, and the AWS table |
| 12 to 13 | Chapters 19 and 20 | Ten situations: answer first, then read |
| 14 | Nothing new | Album test, then an early evening |

**You know AWS and learn Azure.**

1. Read [chapter 18](#why-aws) from right to left: first your AWS service, then the Azure twin.
2. Look at the [45 pairs](#why-cheatsheet/h-azure-and-aws-45-pairs), and mark each "different" that surprises you.
3. Read [14](#why-identity) next. Roles and rights work in another way on Azure.
4. Go on with [3](#why-container-apps), [7](#why-messaging), [10](#why-cosmos) and [13](#why-network).
5. Use the [screen album](#why-screens) often. The portal is the part that you've never seen.

**Only containers.**

1. Read [4](#why-docker), then [3](#why-container-apps), then [5](#why-kubernetes). Keep this order, because each one shows why you'd need the next.
2. Read [1](#why-app-service) as the honest rival: do you need containers at all?
3. Add [13](#why-network) for the way in, [14](#why-identity) for passwords and [15](#why-monitor) for releases.
4. Train duels 3 to 14 and the first group of the [screen album](#why-screens).

## Your own card

Reading makes you nod. Speaking shows what's missing. Take one service from your own project and fill this card today.

```text
MY SERVICE:
1. The need, with one number:
2. My choice, in one sentence:
3. Two facts that decided:
4. The closest rival, and one thing it does better:
5. I'd change my mind when:
What I had to look up:
```

Lines 4 and 5 take the longest. They're also the two that the interviewer asks for.

## Key takeaways

- Five steps: **need, choice, why, why not the second one, when I'd change.**
- Ask for **numbers first**: the peak, who waits, how data is found, who runs it.
- A day has 86,400 seconds. Turn "a day" into "a second", then ask for the peak.
- Say something **good about the rival**. Then say why it doesn't fit here.
- "I'd check that limit" is a good sentence. An invented number isn't.

## What next?

- Begin with [App Service](#why-app-service), or with the chapter whose question had no answer.
- If you have ten minutes, try the first group of [the duels](#why-cheatsheet).
- Tired of reading? Open the [screen album](#why-screens) and press **Test me**.

## Sources

The limits are as of December 2026. They change, so check them before you design close to one.

- Microsoft Learn, [Functions scale and hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale): plans and instances for example 1
- Microsoft Learn, [Service Bus trigger for Functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-service-bus): messages at once on one instance
- Microsoft Learn, [Event Hubs quotas](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas) and [scalability](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability): 7 days on Standard, 1,000 events a second for each unit
- Microsoft Learn, [Event Hubs Capture](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-capture-overview): events as files
- Microsoft Learn, [Compare messaging services](https://learn.microsoft.com/en-us/azure/service-bus-messaging/compare-messaging-services): jobs, news and streams
- Microsoft Learn, [Transactional batch in Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/transactional-batch): one partition key value
- AWS, [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html): the default limit behind question 18
- Mango Basket, its people and its numbers are invented.
