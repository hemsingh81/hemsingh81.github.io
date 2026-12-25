---
title: Design it on AWS, and defend it
topic: Architecture
level: Architect
minutes: 25
interviewer: Vikram
role: CTO
read: why-aws, why-messaging
summary: EC2, ECS or Lambda. SQS, SNS or EventBridge. RDS, Aurora or DynamoDB. Each choice with the number behind it and the point where it turns.
---

## Intro

Hello, I am Vikram, the CTO. On AWS, there are always three services for one job. I will interrupt you with "why not the other one?". Please don't take it personally. Our clients ask me the same.

## Q1 · We turn recorded lectures into text. A short lecture needs three minutes of computing, a long one fifty. They arrive at any time of the day. Lambda, containers on Fargate, or our own EC2 servers?

seconds: 120

### Points

- A normal Lambda run ends after thirty minutes at the latest
- The long lectures decide, not the average
- Chooses Fargate tasks behind an SQS queue
- Tasks go down to zero when no lecture waits
- EC2 brings servers to update, without a need today

### Good answer

The longest lecture decides. A normal Lambda run may take thirty minutes at most today. Older texts even say fifteen. Fifty minutes don't fit. A newer type, Lambda Managed Instances, allows ninety, but it needs servers in our account.

I could send short lectures to Lambda and long ones to containers. But then we have two ways for one job, and two places for errors.

So I take Fargate. A new recording puts a message into SQS. The number of tasks follows the queue. When nothing waits, we set it to zero and pay nothing. A task has no time limit, and AWS looks after the servers below.

EC2 could do it too. But then we install updates, build machine images and plan the size.

The price of Fargate: a task needs maybe a minute to start. And a task can be stopped after forty minutes of work. So it saves its progress in S3, and the next one doesn't begin at zero.

### Many people say

"Lambda, because the work comes irregularly." The thought is good, and for the three-minute lectures it is right. But a design must carry the worst case. Always ask for the longest run, not only for the usual one.

### Follow-up

A new speech model is five times better, but it needs a graphics card. Do you stay on Fargate?

### Follow-up answer

No, Fargate has no graphics cards. I keep ECS, so queue, image and deployment stay nearly the same. Below it, I take ECS Managed Instances: real EC2 machines with graphics cards, but AWS updates them. My own EC2 machines come only if I need something special. Such machines are expensive, so they must go away when the queue is empty.

## Q2 · When a hotel booking is made, five systems must hear about it. We send it with SNS directly to their web addresses. The housekeeping system was down for a whole night, and its bookings are gone. What do you change, and why not only longer retries?

seconds: 120

### Points

- SNS pushes and doesn't store messages for later
- Retries to a web address end after one hour at most
- Puts one SQS queue in front of each receiver
- Only the queue of the sick system grows
- The queue keeps messages for days, the time is a setting
- Each queue gets a dead-letter queue and an alert

### Good answer

SNS is like a speaker in a hall. It says the message to everybody who is there. It repeats it for some time, and then it goes on. Housekeeping was not in the hall that night.

Longer retries can't save us. For a web address, SNS repeats for one hour at most, and nobody can raise this limit.

So I put a queue between. SNS sends each booking to five SQS queues, one for each system. If housekeeping is down, only its queue gets longer, and the other four don't feel it. In the morning, the system reads everything in peace.

I set the time that a message can wait. The default is four days, the most is fourteen. I take the longest.

If a message fails several times, it goes to a dead-letter queue, and somebody gets an alert.

The price: each system must now read its queue, and accept a booking twice without damage. And we watch five queues. For last night, I'd send the lost bookings again from our database.

### Many people say

"We call the five systems one after the other from our code." Then a guest waits until housekeeping has answered. And if system three fails, what about four and five? We'd build a small and bad SNS inside our booking code.

### Follow-up

In two years, there are sixty receivers. Each wants other bookings: only cancelled ones, only groups, only one city. Is SNS still your choice?

### Follow-up answer

Now I look at EventBridge. It is made for rules on the content of an event, and there is one place where I see who gets what. SNS has filters too, but with sixty receivers, they are spread over sixty subscriptions. What stays is the queue behind each important receiver. The router may change, but the waiting room is still needed.

## Q3 · We build a booking system for sports halls. Nobody may book the same hour twice, and people search freely by city, sport, day and price. The lead developer wants DynamoDB, "because then there are no servers". Do you agree?

seconds: 120

### Points

- Free search over many fields doesn't fit DynamoDB
- Chooses a relational database, Aurora or RDS
- A unique rule in the database stops double bookings
- "No servers" is a wish for less work, not a data reason
- DynamoDB is strong with known questions by key

### Good answer

I'd take a relational database, and I take the wish of the lead seriously.

The search decides. People combine city, sport, day and price in any way. SQL is made for this. DynamoDB wants to know the questions before we begin. It finds an item by its key very quickly. For each other question, we must build another index or a copy.

The rule against double bookings works in both. In SQL, I put a unique rule on hall and hour. The second booking gets an error, and that's all. In DynamoDB, a condition on the write can do it too. So this fact doesn't decide.

Then the servers. With Aurora, we don't look after a machine either. AWS installs the updates, and there is a version that changes its size by itself. So the lead gets most of the wish.

We pay with one limit: one place takes all writes. For sports halls, I calculate maybe ten bookings a second at the peak. That is no problem for years.

### Many people say

"DynamoDB can't do transactions, so no." It can, for a limited number of items. If you say no with a wrong reason, a good developer stops believing the rest. The free search is the honest reason.

### Follow-up

Now the same company builds a service that only remembers where each user stopped in a training video. Ten million users, always asked by user number, with very high peaks in the evening. What do you take?

### Follow-up answer

Here the lead is right, DynamoDB. There is one question, one key, small items, no join and no report. It carries the evening without planning, and in the quiet night we pay little. The user number spreads the load well. And if the last write of one user is lost, they see ten seconds of a video again.

## Q4 · Our API runs on Lambda. It has four thousand requests a second, day and night, and each one needs half a second. Now some calls fail with "too many requests", and the bill is high. What is your calculation, and what do you change?

seconds: 150

### Points

- Four thousand times half a second is two thousand runs at once
- The default limit for an account is one thousand
- Asks for a higher limit as a first help
- One container can handle many requests at the same time
- Steady load all day belongs on Fargate, not on Lambda

### Good answer

I multiply. Four thousand requests a second, half a second each: at any moment, two thousand are running. One normal Lambda copy does one request at a time. So we need two thousand copies. The default limit is one thousand for all functions of the account in one region. That explains the errors.

The quick help is a higher limit. AWS can raise it. I'd also ask why a request needs half a second. If the function waits for a database, we pay for waiting.

But the real point is the load. Lambda is cheap when there are breaks. We have none.

A container works differently. While one request waits for the database, it can serve fifty others. Maybe thirty Fargate tasks can do this work. I'd test one task and then calculate.

So I'd move this API to Fargate. The move costs some weeks. AWS also has newer Lambda types that serve many requests in one copy. I'd check first if they support our language.

### Many people say

"Lambda scales automatically, so it must be a mistake of AWS." It does scale automatically, up to a limit that protects you and others. The number two thousand isn't written in any error message. You find it only when you multiply.

### Follow-up

Turn it around. The same API is only used on Saturday for two hours, for ticket sales. The rest of the week, nearly nothing happens. Your decision?

### Follow-up answer

Then Lambda is a good home. We pay for two hours and not for one hundred and sixty-eight. I ask for a higher limit some weeks before, and I keep some copies warm for the first minute. But two thousand copies can open two thousand database connections. So a proxy in front of the database, or a queue for slow work, protects it.

## Q5 · A client has an old SQL Server application with four hundred stored procedures. It must be on AWS in five months. In the proposal, a colleague has written, "Database: Aurora, because it is better than RDS." The meeting is in one hour. What do you change?

seconds: 120

### Points

- Aurora is PostgreSQL or MySQL inside, not SQL Server
- Four hundred procedures would need changes and many tests
- Chooses RDS for SQL Server for the five months
- Aurora is a goal for later, with its own plan
- SQL Server on EC2 only if a function is missing in RDS

### Good answer

I change the line to "RDS for SQL Server", and I tell the colleague why.

Aurora is a very good database, but it is made for PostgreSQL and MySQL. Our client has four hundred procedures in the language of SQL Server. Aurora has an addition called Babelfish, which understands a large part of this language, but not all. So we must check each procedure and rewrite some. In five months, together with the move, this risk is too big. And if a number is wrong after the move, we don't know if the move did it or the new code.

RDS runs a real SQL Server. AWS makes the backups and can keep a second copy in another zone. The procedures stay as they are.

I'd check the special things: jobs, links to other servers, small programs inside the database. If RDS doesn't allow one that we need, the way out is SQL Server on EC2. There we look after everything.

In the proposal, I'd write one more sentence: "After the move, we look at the licence costs."

### Many people say

"Aurora is only for new projects." No, many old PostgreSQL applications move there without trouble. "Better" is the word that is wrong here. A database can only be better for something, and first it must understand the application.

### Follow-up

The client reads your line and says, "Within three years, we want to stop paying for SQL Server licences." Does this bring Aurora back?

### Follow-up answer

Yes, as the second step. We move to RDS in five months. Then we count which procedures are still used, maybe only half. We test how many run on Aurora with Babelfish, and rewrite the others part by part. We compare the results of old and new. Three years are realistic. The client sees one goal, two steps, and a price for each.

## Tips

- Multiply requests and seconds. This number chooses between Lambda and containers.
- Ask of each messaging service: who keeps the message if the receiver sleeps?
- "Better" needs a second half: better for which work?
