---
title: Ch 21 · Short questions, straight answers
track: Why This Service?
date: 2026-12-25
summary: A hundred short questions as interviewers say them, from which service stores files to why GPT can't read our database. Each one has an answer that you can say in half a minute, with the reason and a link to the full chapter.
---

Some interview questions are only one line long. "Which service detects threats?" "Why are tokens important?" "Why does your container restart?" They sound easy, and that's why people give a weak answer: only a name.

Here are a hundred of them. Each answer has the name, the reason and the point where it stops being true.

## Learning objectives

After reading this page, you'll be able to:

- Answer a one-line question with a service, a reason and a limit
- Go through any design in the same eight questions
- Ask the right questions before an old application moves
- Explain what a chatbot can know, and what it must never tell
- Hear which big topic stands behind a small question

## In short

A short question wants a short answer, but not an empty one. Use three parts: **the name, the reason, the limit**. "SQS, because the slow service can work at its own speed. But if five services need the same message, I put SNS in front."

Say it in about 30 seconds, then stop. The interviewer will ask for more where they want more.

## How to train with this page

1. Read the question aloud. Cover nothing, because the answers are closed.
2. Say your answer in 30 seconds: name, reason, limit.
3. Open the answer. Did you say the *reason*?
4. Mark the ones you missed, and say them again tomorrow.

Ten questions a day are enough. With the voice, you can also say "Hey" and ask one of them.

> **Note:** limits and names are as of December 2026. They change, so check the official page before you build on a number.

## Which service would you use?

This picture shows the first question behind most of the answers in this part: what is the thing that you must pass on?

```mermaid
flowchart TB
  A["What do you have?"] --> B["One job,<br/>one worker does it"]
  A --> C["One piece of news,<br/>several want it"]
  A --> D["A never-ending<br/>stream of data"]
  B --> E["Queue<br/>Service Bus or SQS"]
  C --> F["Topic or event service<br/>Event Grid, SNS, EventBridge"]
  D --> G["Event stream<br/>Event Hubs or Kinesis"]
```

**One service sends requests faster than the next one can process them. What do you put between them?**
<details><summary>Answer</summary>

A queue: Service Bus on Azure, SQS on AWS. The fast service puts jobs in and goes on. The slow one takes them at its own speed. In a peak the queue grows, and nobody gets an error. The limit: if the slow side is always slower, the queue never gets empty. Then I need more workers or cheaper work. More in [Service Bus and queues](#why-messaging).

</details>

**Why and when would you use SQS?**
<details><summary>Answer</summary>

When a job must be done, but the user doesn't have to wait for it. SQS keeps the message until a worker has finished and deleted it. If the worker crashes, the message comes back. So I also need work that's safe to do twice. I don't use it when several services need the same message. Then SNS or EventBridge comes first, and each service gets its own queue.

</details>

**SNS or SQS: what's the difference?**
<details><summary>Answer</summary>

SQS is a queue: one message, one worker, and it waits up to 14 days. SNS is a topic: one message goes to all subscribers at once, and SNS doesn't keep it for later. So they are partners. SNS sends the news, and an SQS queue behind it keeps it safe for each receiver. On Azure, a Service Bus topic does both jobs in one product.

</details>

**One event must inform several services. What would you use?**
<details><summary>Answer</summary>

A topic, not five calls. On Azure, I take Event Grid for a short notice such as "file is there". I take a Service Bus topic when each copy is a job that must be done. On AWS, SNS with one SQS queue for each receiver. The sender doesn't know who listens, so a sixth service needs no change in the sender.

*Also asked as: "One event needs to notify multiple services. What would you use?"*

</details>

**Many services and applications must react to business events. Which AWS service fits?**
<details><summary>Answer</summary>

EventBridge. It reads the content of the event and sends it to targets by rules, for example "order above 10,000". It also takes events from other AWS services and from some partner products. I choose SNS instead when it must be very fast and simple and goes to very many subscribers. More in [the AWS chapter](#why-aws/h-sqs-or-sns-or-eventbridge-or-kinesis).

</details>

**A small piece of code must run each time a file is uploaded. Would you start a server for it?**
<details><summary>Answer</summary>

No. A server waits all day for some seconds of work, and I must patch it. A function starts from the event: Lambda with an S3 event, or Azure Functions with Event Grid and Blob Storage. I pay for the runs. I change my mind when one run needs longer than the limit, now 30 minutes for a normal Lambda function (it was 15 for years). Then I take a container job.

*Also asked as: "Code must run after each file upload to S3. Do you create an EC2 server for it?"*

</details>

**Which service stores files and objects, and why not the disk of the server?**
<details><summary>Answer</summary>

Blob Storage on Azure, S3 on AWS. The server can disappear at any time, and its disk goes with it. The storage service keeps several copies, grows without planning and gives a file directly to the browser. Limit: it's no place for data that you search and change all the time. That belongs in a database. More in [Storage](#why-storage).

</details>

**You want to give APIs to customers outside in a safe way. What do you use?**
<details><summary>Answer</summary>

API Management on Azure, API Gateway on AWS. It checks the token, limits each customer, hides the inner services and shows who called what. In front of it stands a web application firewall. The API behind it still checks if this customer may see this order, because the gateway can't know that. More in [API Management](#why-apim).

</details>

**Which service writes down who called the cloud API?**
<details><summary>Answer</summary>

CloudTrail on AWS, the Activity Log on Azure. They say who created, changed or deleted a resource, and when. They aren't the logs of your application. And reading a file isn't in there by default: on AWS you switch on data events, on Azure the resource logs of the storage account.

*Also asked as: "Which service records the API activity of an account?" · "Which AWS service records API activity, for example who deleted a bucket in S3?"*

</details>

**Which service finds threats, such as a stolen key?**
<details><summary>Answer</summary>

GuardDuty on AWS, Microsoft Defender for Cloud on Azure. They read logs and look for strange behaviour, for example a key that is suddenly used from another country. They only warn. Somebody must get the alert and act, or an automatic rule must switch the key off. A firewall such as WAF is something else: it blocks bad requests at the door.

</details>

**Five million devices send data every second. Which service takes that in?**
<details><summary>Answer</summary>

Event Hubs on Azure, Kinesis or Kafka on AWS, because it's a stream. A queue is wrong here: nobody handles each message as one job.

Then I calculate. 5 million events of 1 KB are 5 GB a second. The Standard tier stops at 40 units, about 40 MB a second. A Dedicated unit takes 100 to 200 MB, so I'd need 25 to 50 of them. So I ask: must each device really send each second? For managing devices and sending commands back, there's IoT Hub.

</details>

**An application must keep millions of documents, images and PDFs. Where do you store them?**

<details><summary>Answer</summary>

The files go to Blob Storage, or S3 on AWS. The facts about each file, such as owner, date and status, go to a database, together with the path of the file. The reason: object storage is made for very many files at a low price, and a database is made for finding them. The limit: Blob Storage can't look inside a PDF. For questions about the content, you add a search service.

*Also asked as: "Where would you store large files and images?"*

</details>

**Lambda, ECS or EKS: when do you choose each?**
<details><summary>Answer</summary>

Lambda for short work that starts from an event or is rare. ECS for services in containers that run all day, with little to manage. EKS only when I need Kubernetes itself, for example operators, and have a team that upgrades it. Two platform engineers and 11 services? I take ECS on Fargate. On Azure it's the same question with Functions, Container Apps and AKS.

</details>

## Any design in eight questions

When a scenario comes, don't start with a service. Ask these eight questions in this order, and each answer brings the next service.

```mermaid
flowchart TB
  A["1. How does the user arrive?"] --> B["2. Where does the code run?"]
  B --> C["3. Where does the data live?"]
  C --> D["4. How do the parts talk?"]
  D --> E["5. How does it grow?"]
  E --> F["6. What if a part fails?"]
  F --> G["7. How is it safe?"]
  G --> H["8. How do I see it?"]
```

**How does the user reach the application?**
<details><summary>Answer</summary>

From outside to inside. DNS gives the address. The edge, Front Door or CloudFront, answers pictures from its cache and blocks attacks. Then a load balancer chooses a healthy server. I say this way first, because all later questions hang on it. For an internal tool with 400 users, the edge is unnecessary. More in [the way of one request](#why-network).

</details>

**Where does the application run?**
<details><summary>Answer</summary>

I ask what starts the work. People all day: App Service, or Container Apps when there are many services. An event now and then: Functions. A special need for the operating system: a virtual machine. On AWS it's ECS, Lambda and EC2. I choose the one with the least work for the team that still fits.

</details>

**Where is the data stored, and what type of data is it?**
<details><summary>Answer</summary>

I sort it first. Orders and money have fixed fields and transactions: a relational database. Photos and PDFs: Blob Storage or S3. Values that many people read and that may be a bit old: Redis. Very many simple reads by one key: Cosmos DB or DynamoDB. So one system often has three kinds of storage, and each has one job.

*Also asked as: "Where should the data be stored?" · "What kind of data is it?"*

</details>

**How will it scale?**
<details><summary>Answer</summary>

The servers keep nothing, so I can add more. That's the easy half. Then I ask what is hit next, and it's usually the database. So reads go to a cache or a replica, and slow writes go to a queue. I also say the number: 6,000 requests a second, 400 for each server, so 15 servers. With a reserve for a failed zone, I plan 24.

*Also asked as: "How does this design scale?"*

</details>

**How do I secure it?**
<details><summary>Answer</summary>

Six short questions: who may do what, who can reach it, who attacks it, can somebody read the data, where are the passwords, and who did what. The next part of this page answers each one. If I have only one sentence: identity without passwords, private network for the data, and the smallest rights.

*Also asked as: "How would you secure this design?"*

</details>

**How do I monitor it?**
<details><summary>Answer</summary>

I start with the user, not with the server: how many requests fail, how long do the slowest 5% take, how many orders come in each minute. Then I add the machine: CPU, memory, queue age. One trace ID goes through all parts, so I can follow one slow order. An alert goes out only when somebody must act. More in [Monitoring and releases](#why-monitor).

*Also asked as: "How would you monitor this design?"*

</details>

**How would you design a web application that can grow a lot?**
<details><summary>Answer</summary>

At the edge a cache, behind it stateless servers in three zones. Then Redis for hot data, and one relational database with a replica. Slow work goes to a queue, and files go to object storage. I start with fewer boxes and name the first limit. Growth isn't a list of services. It's knowing which part is full next. The whole design with numbers is in [Design questions](#why-architecture).

*Also asked as: "How would you design a highly scalable web application?"*

</details>

**What question do you ask first about any AWS or Azure service?**
<details><summary>Answer</summary>

"Which problem does it solve, and what did people do before?" Before SQS, one slow service stopped the others. Before Auto Scaling, somebody bought servers for the busiest day. If I know the problem, I also know when I don't need the service. Then come the limit, the price model and the nearest rival.

*Also asked as: "What problem does this service solve?" · "Why do we use it?" · "Why do we use this service?"*

</details>

**Several services could do the job. How do you decide?**
<details><summary>Answer</summary>

I write down the needs that really differ: how reliable, how fast, how safe, how much data, how much work for the team, and what we pay for. Usually one or two of them decide, and the rest is equal. Then I say the choice, the fact that decided it, and when I'd change it. That's the [five-step answer](#why-story/h-the-five-steps).

*Also asked as: "Which cloud service would you choose, and on what basis?" · "Which AWS service?" · "Which Azure service?"*

</details>

## Six questions about safety

An interviewer who asks "how do you secure it?" wants to hear an order, not a list of products. This table gives each question its tool.

| The question | On AWS | On Azure |
|---|---|---|
| Who can access what? | IAM roles and policies | Entra ID, managed identity, role assignments |
| Who can connect? | VPC, private subnets, security groups | Virtual network, network security groups, private endpoints |
| Who attacks the website? | WAF and Shield | Web Application Firewall and DDoS Protection |
| Can somebody read the data? | TLS on the way, KMS keys for stored data | TLS on the way, encryption at rest, keys in Key Vault |
| Where are the passwords? | Secrets Manager, better a role without a password | Key Vault, better a managed identity |
| Who did what? | CloudTrail | Activity Log and resource logs |

Backup is the seventh: can I get the data back if all six fail?

**Who can access what: how do you decide?**
<details><summary>Answer</summary>

Each person and each program gets its own identity, and the smallest rights for its job. The invoice job may write into one container, and nothing else. People get rights through groups, and only for some hours if the rights are high. No shared account, no key in the code. More in [Identity](#why-identity).

*Also asked as: "What is IAM for?" · "Identity and access: who can access what?"*

</details>

**Who can reach my servers and my database?**
<details><summary>Answer</summary>

Only what must. The entry point is public, all else is private. The servers accept traffic only from the load balancer, and the database only from the servers. On Azure it has a private endpoint, on AWS it's in a private subnet. A closed network isn't enough, so each call still needs a token.

*Also asked as: "What is a VPC for, and who can connect?"*

</details>

**Can somebody read our data on the way or on the disk?**
<details><summary>Answer</summary>

On the way, TLS protects it, also between our own services. On the disk, Azure and AWS encrypt by default. That helps against a stolen disk, not against a program with too many rights, because the service decrypts for everybody who may read. So encryption never replaces access rights.

*Also asked as: "What does encryption protect?" · "Can somebody read the communication?"*

</details>

**What is an Azure Virtual Network (VNet)?**
<details><summary>Answer</summary>

It's your own private network in Azure, with an address range that you choose. You cut it into subnets, and resources inside can talk to each other, while the internet can't come in unless you open a way.

Network security groups are the rules for each subnet: who may talk to whom, on which port. A private endpoint gives a database an address inside this network. Peering connects two networks, and a VPN or ExpressRoute connects the office.

A virtual network belongs to one region, but it covers all its zones. The limit: address ranges of connected networks must not overlap, so plan them before the first application. On AWS, the same thing is called a VPC.

*Also asked as: "What is a VNet?"*

</details>

**How would you know that somebody attacked us?**
<details><summary>Answer</summary>

From three places. Sign-in logs show many failed logins or a login from a strange place. The activity log shows that somebody made a new key or switched off a log. A threat service such as Defender for Cloud or GuardDuty connects these signs. I keep the logs in a separate account, so an attacker can't delete them. And an alert reaches a person.

*Also asked as: "Monitoring and auditing: how do you notice an attack?"*

</details>

**What is the difference between "who are you?" and "what may you do?"**
<details><summary>Answer</summary>

The first is authentication: a login proves that you're Rohan. The second is authorisation: Rohan may see orders of Jaipur, but not change prices. The login happens once, the check of rights at each call. The typical bug is a check only of the first: a customer is signed in, changes the number in the address, and sees the order of somebody else.

*Also asked as: "What does authorisation decide?" · "What are you allowed to do?" · "Authorization: what are you allowed to do?"*

</details>

**In an OAuth login, what is the `state` value for?**
<details><summary>Answer</summary>

It proves that the answer belongs to my own request. My app creates a random value before the login and keeps it in the session. The login page sends it back, and I compare. If it's different, somebody else started this login, and I stop. PKCE makes a stolen code useless, and today it can also stop such a foreign login. I use both, and a library does the work.

*Also asked as: "How does my app know that the login response belongs to its own request?"*

</details>

**No user name and no password for the database: how does the login with a managed identity really work?**
<details><summary>Answer</summary>

The app asks Azure, from inside its own machine, for a token for SQL. Azure knows this app, so Entra ID gives a token that lives for a short time. The app sends it when it opens the connection. SQL checks the token and looks for the database user that was created for this identity. Its database roles decide what it may do. So there's nothing to steal from a settings file.

*Also asked as: "How does an identity sign in to the database without a password?"*

</details>

**Which security controls should we implement for an API, layer by layer?**

<details><summary>Answer</summary>

I go the way of one request, from outside to inside.

- **On the way:** HTTPS only, with TLS 1.2 or higher.
- **At the door:** a WAF against known web attacks, a rate limit for each customer, and fixed addresses if there are only a few partners.
- **Who is it?** Sign-in with OAuth 2.0 and OpenID Connect. The gateway checks the token: signature, issuer, audience and end time.
- **What may they do?** Roles or policies in the API, and for each object the question: does it belong to this caller?
- **What do they send?** Each field is checked for type, length and allowed values.
- **Behind the door:** the backend is reachable only from the gateway, and secrets are in Key Vault, or better, there are none.
- **Afterwards:** logs of refused calls and strange patterns, without tokens or personal data, and somebody who gets the alert.

If I could choose only one to check first, I'd take "does it belong to this caller". No product does that for you, and it's forgotten most often. The limit: a list isn't safety. Each control needs a test that tries to break the rule.

*Also asked as: "Security controls: what should we implement?" · "Which security control do you implement at which layer?"*

</details>

**Which controls do you put on an API that customers outside will use?**
<details><summary>Answer</summary>

First TLS and a token for each call. Then a check that the object belongs to the caller, and a limit for each customer. I also check each input, and I log without personal data. Then I look at the answer: does it show fields that only we need? And I give the API a version, because I can't change it silently any more.

*Also asked as: "Before an API goes public, which security controls do you review?" · "What do you review in an API: contract, versioning, sensitive data?"*

</details>

## Growing, failing and coming back

These questions are about size and bad days. Two numbers come back again and again: **RTO**, how long you may be down, and **RPO**, how much data you may lose.

**How quickly must the application be back after a failure?**
<details><summary>Answer</summary>

That's the RTO, and the business decides it, not I. I ask: what does one hour without orders cost? For ordering it may be 15 minutes, for the invoice archive a day. The number chooses the design. Minutes need a second place that already runs. A day allows a restore from a backup. More in [Staying up](#why-recovery).

*Also asked as: "How fast do we need to restore the application?" · "How much downtime is acceptable?" · "How quickly should the application recover?"*

</details>

**How much data may we lose?**
<details><summary>Answer</summary>

That's the RPO, measured in time. Five minutes means: the last five minutes of orders may be gone. For payments, people say "nothing", so the copy must be written at the same time, and each write waits for it. For page statistics, a day is fine. Backup each night gives an RPO of up to 24 hours. That surprises many teams.

*Also asked as: "How much data loss is acceptable for the business?"*

</details>

**Which ways of disaster recovery are common on AWS?**
<details><summary>Answer</summary>

Four, from cheap and slow to expensive and quick. Backup and restore: only copies of the data, hours. Pilot light: the database runs there, the servers are off. Warm standby: a small version of all runs. Active-active: both regions work, and users hardly notice. The same four exist on Azure. I choose by RTO and RPO, and I test it.

*Also asked as: "What DR strategies do you know?" · "Which DR strategies are common on AWS?"*

</details>

**The traffic is suddenly ten times higher. What do you do?**
<details><summary>Answer</summary>

First I ask who it is: customers, a bot, or our own retries. Then I protect: limits for each client, simple pages from the cache, and nice-to-have parts off. Then I add servers by hand and don't wait for autoscale. All the time I watch the database, because more servers can overload it. Later I set rules and test with the same peak. The long version is in [Design questions](#why-architecture).

</details>

**Why does a stateless server make scaling easier?**
<details><summary>Answer</summary>

Because all servers are equal. If no server remembers a customer, the load balancer can send each request anywhere. I can add ten servers, and they help at once. I can remove one, and nobody loses a basket. With state in memory, a new server helps only new users, and a stopped one takes its sessions with it.

*Also asked as: "Why does statelessness help with scaling?" · "Database, cache, file storage: who keeps what?" · "Why is it important that an application is stateless?"*

</details>

**Where does the state go, then? And what about files?**
<details><summary>Answer</summary>

Out of the server. Orders go to the database, baskets and sessions to Redis, files to Blob Storage or S3. The login travels in a protected cookie or token. The test is one question: if this server disappears now, do we lose something important? If yes, it's in the wrong place. A cache in memory is allowed, because it can be filled again.

*Also asked as: "Where should the state be kept?" · "What do you do with files?" · "If this server disappears, what do we lose?"*

</details>

**How would you design a stateless application?**
<details><summary>Answer</summary>

No server keeps anything that the next request needs: sessions go to Redis, files to Blob Storage, and business data to the database. Then any server can answer any request, and I can add or remove servers at any time.

The login travels in a protected cookie or a token. In ASP.NET Core, all servers must share the Data Protection keys, or server 2 can't read the cookie from server 1. Settings come from outside.

Then I test it: I stop one server while people work, and nobody should lose anything. The limit: Redis can lose data too. So a session may be there, but an order never only there.

*Also asked as: "How do you make an application stateless?" · "How do we make it stateless?"*

</details>

**The user uploaded file.pdf to server 1, and the next request goes to server 2. Where is file.pdf?**
<details><summary>Answer</summary>

If the application saved it on its own disk, it's only on server 1, and server 2 can't find it. So the file belongs in shared storage that all servers can reach: Blob Storage on Azure or S3 on AWS.

The database keeps only the name of the file and its owner. Each server can then find it, and the file is still there when server 1 is replaced.

A disk on the server is fine for a short time, for example while a PDF is being created. The limit: an old program may need a real folder. Then Azure Files gives all servers the same one.

*Also asked as: "Where is file.pdf?" · "With many servers, on which one is the uploaded file?"*

</details>

**Where does the configuration of a stateless application live?**
<details><summary>Answer</summary>

Outside the application: normal settings in environment variables or Azure App Configuration, secrets in Key Vault. Each server reads the same values at the start, so a new server works at once, without anybody typing something in.

The same build then runs in test and in production, and only the values are different. If somebody changes a file by hand on one server, that server behaves differently, and nobody knows why.

The limit: a value that was read at the start stays old until a restart. App Configuration can refresh values in the running application, but the code must be prepared for it.

*Also asked as: "What about configuration?"*

</details>

**Can a server be recreated at any time?**
<details><summary>Answer</summary>

Yes, if nothing important lives only on it. The machine comes from a template and the application from an image. The settings come from outside, and the data is in the database and in Blob Storage.

Then I don't repair a sick server. I delete it, and a new one takes its place in minutes. This also makes scaling and updates easy, because all servers are equal.

The test is simple: delete one server in the test system and look at what's missing. Often it's a certificate, a scheduled task or a setting that somebody added by hand. The limit is the database. It holds the state, so it needs copies and backups.

*Also asked as: "Can it be recreated?" · "Can we recreate the server from code?"*

</details>

**Users say the App Service is slow, and the CPU is at 95%. How do you investigate?**
<details><summary>Answer</summary>

I add an instance first, so users can work. Then I look for the reason. When did it start: with a release, with more traffic, or with a timer job? Is one instance busy or all of them?

A profiler shows which code uses the CPU. Typical finds are a loop over too many rows, large JSON and an endless retry. If a slow query is the reason, the CPU of the web server is usually low.

*Also asked as: "The CPU of App Service jumps to 95%. What do you check?"*

</details>

**A Kafka topic suddenly gets ten times the events. What do you do?**

<details><summary>Answer</summary>

I look at the lag first: how far are the readers behind, and does it grow? If the events could be deleted before they're read, I keep them longer.

Then I read and write in batches, and add readers up to the number of partitions. The reason: one partition feeds only one reader of a group, so more readers than partitions do nothing. The limit is often the database behind it. If it's full already, more readers make it worse. [The full plan](#why-architecture) has seven steps.

*Also asked as: "The number of events in Event Hubs or Kafka jumps up. How do the readers keep up?"*

</details>

**How do you handle work that takes longer than a request may take?**
<details><summary>Answer</summary>

The API doesn't do it. It saves a job, puts a message in a queue and answers `202 Accepted` with an address for the status. A worker does the job and writes the state. The browser asks again, or gets a push message. App Service ends a request after 230 to 240 seconds anyway. The worker saves its progress, because it can be stopped in the middle.

*Also asked as: "How do you deal with long-running operations?"*

</details>

**Which expensive operations can become asynchronous?**
<details><summary>Answer</summary>

I ask what the user loses if the result comes one minute later. Invoice PDF, email, export, picture sizes: nothing, so they go to a queue. Price, stock check and payment decision: the next step needs them, so they stay in the request. Asynchronous has a price too: I need a status, a retry and an answer for "it failed".

</details>

**One customer sends so many requests that the others get slow. What do you do?**
<details><summary>Answer</summary>

A limit for each customer, not for all together. In API Management, that's `rate-limit-by-key` with the customer number, and the answer is 429 with `Retry-After`. Behind it, a quota for the month. Then I talk to the customer: perhaps they ask each second for something that we could send as an event. If the customer pays for more, they get their own limit or their own capacity.

</details>

**How do you handle tables with hundreds of millions of rows?**
<details><summary>Answer</summary>

The number alone is no problem. An index finds one row among 100 million with a few reads. The trouble starts with queries that touch most rows. So I read pages, not all. I keep totals in a summary table, and I cut the table into parts by month, so old months can be moved out quickly. Only when writing itself is too much, I split over several servers. More in [SQL or NoSQL](#why-sql).

*Also asked as: "How do you handle millions or crores of records?"*

</details>

**How does an index make a query faster?**
<details><summary>Answer</summary>

It's a sorted copy of some columns with a pointer to the row. Without it, the database reads the whole table. With it, it goes down a tree with a few steps. It helps only if the query filters or sorts by the first columns of the index, and if few rows match. If half the table matches, reading the whole table is quicker.

*Also asked as: "Why do indexes improve performance?"*

</details>

**Can a table have too many indexes?**
<details><summary>Answer</summary>

Yes. Each insert must write into each index, and so must an update of an indexed column. With 23 indexes, one new order means up to 24 writes, more locks and more storage. So I look for indexes that nobody has read for a month and for two that begin with the same columns. I remove them one by one and watch.

*Also asked as: "What problems do too many indexes cause?"*

</details>

**What do you pay for sharding?**
<details><summary>Answer</summary>

Sharding means that the rows live on several servers. A query over all customers must ask all of them. Joins and transactions between two shards are hard. A bad key makes one server hot. Backups, changes and moving customers become your work. So I shard last, after better queries, a cache, replicas and a bigger server.

*Also asked as: "What are the disadvantages of sharding?"*

</details>

**Why is it harder to scale writes than reads?**
<details><summary>Answer</summary>

For reads, I copy the data and ask any copy. A write must go into each copy, so more copies don't help. And two writes to the same row need one place that decides who is first. To share the writes, I must split the data, and then I must choose a good key. A queue only moves the peak, it doesn't make writing cheaper.

*Also asked as: "Why is write scaling hard?"*

</details>

**How do you make a slow SQL query faster?**
<details><summary>Answer</summary>

I look at the plan before I change anything. Does it read many more rows than it returns? Then an index or a better filter is missing. No function around the column, only the needed columns, no loop that asks once for each row. Are the statistics old? Is it waiting for a lock? One change, then measure again. In Entity Framework, I look at the SQL that it really sends.

</details>

**Cache in the browser or on the server: which one do you use for what?**
<details><summary>Answer</summary>

The browser cache is the fastest, because no request goes out. It fits pictures and scripts with a version in the name. But I can't delete it from outside. The server cache, for example Redis, is shared by all users, and I can empty it. It fits prices and product data. Private data never goes into a cache that's shared, such as a CDN.

*Also asked as: "What is the difference between client-side and server-side caching?"*

</details>

**When do you take a cache, and when do you ask the database?**
<details><summary>Answer</summary>

Cache: many people read the same value, it changes rarely, and a value that's 30 seconds old hurts nobody. Database: the value decides about money or the last item in stock. And if the query is slow only because an index is missing, I repair the query first. A cache would hide it until the cache is empty.

*Also asked as: "When do you use caching, and not a database query?"*

</details>

**Production has a problem, and you know almost nothing. How do you begin?**

<details><summary>Answer</summary>

With four questions: since when, who is affected, what still works, and what changed just before? The reason: they make the search small before I open a single log. If a release fits the time, I roll it back and study it later, if the old version still works with the database.

Then I follow one failed request from the browser to the database, and look where the time or the error appears. I test one idea at a time and write down what I see. The limit: without traces and logs, I'm guessing. Then the first repair is to add them, and to say honestly what we don't know yet.

*Also asked as: "There is a production issue with very little information. How do you find the root cause?" · "Do you roll back immediately, or investigate first?" · "How do you diagnose an issue and find its root cause?"*

</details>

**How do you fight for speed when the database is already fast?**
<details><summary>Answer</summary>

I follow one slow request with a trace and see the rest: calls to other services one after the other, too much JSON, no compression, blocked threads, pictures that are too large. Independent calls run at the same time. Slow work goes to a queue. Static files come from the edge. In React, I load less code at first and avoid drawing long lists again and again.

*Also asked as: "The database layer is optimised, but the application is still slow. What are your steps?"*

</details>

**A search box calls the API with each key press. What do you change?**
<details><summary>Answer</summary>

I use debounce: the call starts only when the user has stopped typing for about 300 milliseconds. Then "mango" is one call, not five. An old answer that comes late must not overwrite the new one, so I cancel the earlier request. And I start with three letters. On the server, the most common words come from a cache.

*Also asked as: "What is debounce, and where do you use it?"*

</details>

**The cloud has a big failure. How quickly can we be back?**
<details><summary>Answer</summary>

As quickly as we have practised it. If nobody has ever switched, the plan is only a hope. I'd say: our target is 15 minutes, our last test needed 22, and the slowest step was DNS. Then I name the parts: who decides, how data is copied, how users are sent to the other place, and how we come back.

*Also asked as: "If something major goes wrong, how fast can we recover the application?"*

</details>

## An old application moves to the cloud

These questions are for you to ask, not to answer. If you ask them in an interview, people hear that you've done such a move.

| Ask this | Because |
|---|---|
| Does it run on IIS, and with which .NET version? | .NET Framework needs Windows. New .NET can also run on Linux |
| Does it use Windows sign-in? | The cloud service isn't in the company's domain. You need another login, such as Entra ID |
| Which service accounts does it use? | Each one needs a new identity with the same few rights |
| Which other programs in the building does it call? | You need a network path, and each call gets slower |
| Does it read or write files? | A local folder can disappear. Move to Blob Storage or Azure Files |
| How much traffic, and when? | It decides the size, and which night you switch |

**What do you ask about an old application before you move it?**

<details><summary>Answer</summary>

First, what it depends on: IIS and its .NET version, Windows sign-in, service accounts, local files, and other programs in the building. Then, how much traffic it has, and when. The reason: the code is often not the problem. The application fails because something around it is missing in the cloud. The limit: people forget things. So I also watch the running application for a few weeks, and see what it really calls.

*Also asked as: "How much traffic does it receive?" · "Does the old application use Windows authentication?" · "Is the application running on IIS?" · "Which on-premises applications does it call?" · "Does the application read or write local files?" · "Does it call other on-premises applications?" · "Does it create or read files?"*

</details>

**Is it .NET Framework or modern .NET, and why does the version matter for the move?**
<details><summary>Answer</summary>

The version decides where the application can run. .NET Framework needs Windows, so it goes to App Service on Windows or a virtual machine. Modern .NET can also run on Linux and in containers.

I find the version in the project file or in `web.config`, not from memory of the team. An application on Framework 4.6 often goes to 4.8 first, which is usually a small step.

The way from .NET Framework to modern .NET is a bigger project, because Web Forms and some old libraries don't exist there. So I don't do it in the same step as the move. I also check that the version still gets security updates.

*Also asked as: "Which version of .NET is it?" · "What version of .NET does the old application use?"*

</details>

**Where is the SQL Server of the old application, and where does it move?**
<details><summary>Answer</summary>

I find out on which machine it runs, its version, its size, and what else uses it. Then it usually moves to Azure SQL Managed Instance, or to Azure SQL Database if it needs only the database itself.

Managed Instance has SQL Agent jobs and linked servers to other SQL Servers. Azure SQL Database has neither, but it's simpler and fits new applications. A virtual machine with SQL Server is for features that both don't have, and then we patch it ourselves.

For the move, I copy the database early and keep it in sync, so the last step is short. The limit: other programs that read the same database must move or get a network path.

*Also asked as: "What about SQL Server when you move to Azure?" · "Where is the SQL Server?" · "What about SQL Server?"*

</details>

**Does the old application have scheduled jobs, and what happens to them?**
<details><summary>Answer</summary>

I list them all, because they don't move by themselves: Windows tasks, SQL Agent jobs and timers in the code. Short ones become Azure Functions with a timer, and long ones become Container Apps jobs.

If a job belongs closely to a web application in App Service, a WebJob is the smallest change. SQL Agent jobs can stay as they are in Azure SQL Managed Instance.

For each job I ask when it runs, how long, and what happens if it runs twice. After the switch, it must be off on the old side. The limit: timers in Azure use UTC by default, so a job for two in the night can start at the wrong hour.

*Also asked as: "Does it have scheduled jobs?" · "What about scheduled jobs?"*

</details>

**What are the availability requirements of the application?**
<details><summary>Answer</summary>

I ask the business three things: in which hours people need it, how long it may be down, and how much data it may lose. The answers decide if one region with three zones is enough, or if we need a second region.

"Always" isn't an answer. So I ask what one hour without the application costs, and what people do in that hour. An internal tool may be down at night. A shop may not.

The same answers decide how we switch. With 30 minutes at night, a simple way is enough. For almost no downtime, the database must be kept in sync. The limit: each step up costs money and work, so the business must sign the number.

*Also asked as: "What are the availability requirements?" · "How available must the old application be after the move?"*

</details>

**Do you always modernise an application while you move it?**
<details><summary>Answer</summary>

No. I move it with the smallest change first, and modernise after that. If I do both and something breaks, I don't know which one was guilty. There are exceptions: a part that can't run in the cloud, such as an old library, must change now. And if the old system is a danger, for example without security updates, I plan the second step with a date.

*Also asked as: "Should the application be modernised during the migration?"*

</details>

**The application has moved. How do you test it?**
<details><summary>Answer</summary>

Four groups. Function: can a user sign in, search, order, and does the night job run? Speed: does it handle the expected traffic, and a bit more? Failure: what does the page say when the database isn't reachable? Safety: do the new accounts have only the rights they need? And I compare the totals of the old and new database before anybody switches.

*Also asked as: "How do you check that the migrated application works?" · "Does the application work?"*

</details>

**After the move, are authentication and authorization working? How do you test it?**
<details><summary>Answer</summary>

I sign in with one test user for each role and check two things: they can do what they should, and everything else is refused. The second half is the important one, because nobody complains about too many rights.

I also try it without a login, with an expired token, and with an order that belongs to another customer. The API must refuse all three, not only hide the button.

Then the programs: does the application reach the database and the files with its new identity, and only with the rights it needs? The typical mistake is group names. Roles from the old Windows domain must have a match in Microsoft Entra ID, or people sign in and see nothing.

*Also asked as: "Are authentication and authorization working?"*

</details>

**How do you modernise an old file share?**

<details><summary>Answer</summary>

I ask who opens the files. If old programs or people need a normal network drive, I take Azure Files, because it uses the same protocol as the old Windows share, SMB. If our own code reads and writes them, I take Blob Storage. It's cheaper for many files, and old files can move to a colder tier by a rule.

I copy the files while the old share still runs, copy only the changes at the end, and then switch. The limit: Blob Storage isn't a drive. A program that locks files or changes a few bytes in the middle usually has to be rewritten first.

*Also asked as: "How would you modernise a legacy file storage?" · "Does the old application access shared folders?" · "What about the shared folder?" · "Does it access shared folders?"*

</details>

**What happens to service accounts in the move?**
<details><summary>Answer</summary>

They become managed identities where possible. The old account had a password that nobody dared to change. The new identity has none. I write down what the old account really used in the last month, and give only that. Perhaps an old file server still needs a domain account. Then the account stays for that one connection, and I write down when it ends.

</details>

## Containers in one minute each

Kubernetes compares two things all the time: what you wish, and what is there. Most of these questions come from that one idea.

**What is a node, and who decides where a pod runs?**
<details><summary>Answer</summary>

A node is one machine in the cluster, usually a virtual machine. A pod is one running unit of your app. The scheduler looks at what the pod asks for, such as half a CPU and 512 MB, and picks a node with enough free room. If none has room, the pod waits as "Pending". If the cluster autoscaler is on, it adds a node.

*Also asked as: "What does the scheduler do?" · "What is a node in Kubernetes?" · "What is a node?" · "Who decides if one more pod is needed?"*

</details>

**What does "desired state" mean in Kubernetes?**
<details><summary>Answer</summary>

You don't say "start a pod". You write down the wish: three copies of version 1.8. A controller compares the wish with what is running, again and again. If one copy dies, it sees two, and starts a new one. That's why deleting a pod doesn't remove it for long. You must change the wish.

*Also asked as: "Who decides if another pod must be created?"*

</details>

**"Have you started?", "Are you alive?", "Are you ready?": which check asks what?**
<details><summary>Answer</summary>

These are the three probes. Startup asks if the app has started. The other two wait for it, and if it takes too long, the container restarts. Liveness asks if it's still alive, and restarts the container if not. Readiness asks if it can take traffic now, and if not, it only gets no requests. The classic mistake: liveness checks the database. Then a slow database restarts all copies.

*Also asked as: "How does Kubernetes know if an application is alive and ready for traffic?" · "What do a startup, a readiness and a liveness check ask?" · "Have you started?" · "Are you still healthy, are you alive?" · "Can I send you traffic?"*

</details>

**A Docker image has 1.5 GB. How do you make it smaller?**

<details><summary>Answer</summary>

First I look which layer is so big, with `docker history`. Then I build in two stages: the first has all the build tools, and only the finished program goes into the second, on a small base image. A `.dockerignore` file keeps local files and old builds outside.

The reason: each layer stays in the image. A file that I delete in a later step still travels with it. The limit: some very small bases have no shell, so searching for a mistake inside the container is harder.

*Also asked as: "How do you reduce the size of a Docker image?"*

</details>

**A Docker container restarts again and again. How do you find the reason?**
<details><summary>Answer</summary>

I look at the exit code and at the logs of the run before. Code 137 is often too little memory. Code 1 is usually an error in the app at the start: a missing setting or no way to the database. Code 0 means that the program simply ended, because there was nothing to do. I start it once by hand with the same settings. More in [Docker](#why-docker).

*Also asked as: "A container keeps restarting. What is the root cause?"*

</details>

**How do you give a Docker image different settings for test and production?**
<details><summary>Answer</summary>

The image is the same everywhere. The settings come from outside at the start, as environment variables or a mounted file. Secrets come from Key Vault or Secrets Manager. If I built one image for each environment, I'd test one and release another. In .NET, `ConnectionStrings__Shop` overwrites the value from `appsettings.json`.

*Also asked as: "How do you handle configuration for each environment in Docker?"*

</details>

**When do you use the host network in Docker?**
<details><summary>Answer</summary>

Rarely. The container then uses the network of the machine directly, without port mapping. That saves a little time for each packet and helps with programs that use very many ports. But two containers can't use the same port, and the container is less separated from the machine. For normal services, I take my own bridge network, where containers find each other by name.

</details>

**How do pods talk to each other?**
<details><summary>Answer</summary>

Each pod has its own IP address and can reach the others without address translation. But pods come and go, so nobody should remember these addresses. A Service gives a fixed name in front of the ready pods, for example `http://stock`. By default, everybody may talk to everybody. Network policies close that. More in [Kubernetes](#why-kubernetes).

*Also asked as: "How do pods communicate inside the cluster?"*

</details>

**How do you open an application on AKS or EKS to the internet?**
<details><summary>Answer</summary>

One public entry, not one for each service. In front stands Front Door or CloudFront with a WAF, then a load balancer. Behind it, an Ingress or the Gateway API chooses the service by host and path. The services themselves stay internal. For a single app that isn't HTTP, a Service of type LoadBalancer is enough.

*Also asked as: "How do you expose AKS or EKS to the internet?"*

</details>

**How do you secure an EKS or AKS cluster?**
<details><summary>Answer</summary>

From outside to inside. The API of the cluster is private or allows only our addresses. People sign in with IAM or Entra ID and get small roles. Pods get their own cloud identity, no keys. Images come from our registry and are scanned. Pods don't run as root. Network policies say who may talk to whom. And we upgrade on time, because an old version loses its normal support.

</details>

**Would you give each microservice its own cluster?**
<details><summary>Answer</summary>

No. Each cluster needs upgrades, monitoring, a network and a base cost. Eleven services in eleven clusters are eleven times this work. I use one cluster with a namespace, rights and limits for each team. A separate cluster is right for production against test, for strict rules such as payment data, or for another region.

*Also asked as: "Does every microservice need its own EKS cluster?"*

</details>

**How many nodes do you need for your pods?**
<details><summary>Answer</summary>

I add up what the pods ask for. 60 pods with half a CPU are 30 CPUs. A node with 8 CPUs has perhaps 7 left after the system's own part, so 30 ÷ 7 is 5 nodes. Memory gets the same calculation, and the larger result counts. Then I plan for a lost zone: with three zones, two must carry all. So 5 becomes 8 or 9.

*Also asked as: "How many EC2 nodes do I need for my pods?"*

</details>

**What happens to your pods when a Spot machine is taken away?**
<details><summary>Answer</summary>

You get a short warning: 2 minutes on AWS, up to 30 seconds on Azure, and not guaranteed there. In this time, the node should take no new pods, and the running ones finish or save their work. Then the machine is gone, and Kubernetes starts the pods somewhere else, if there's room. So Spot is for work that may stop: queue workers and batch jobs, never the only copy of a service.

*Also asked as: "What if a Spot instance is taken away?"*

</details>

**Your load jumps from some dozens of nodes to hundreds. How do you keep it cheap on EKS?**
<details><summary>Answer</summary>

Two groups. A small fixed group carries the normal load, with a savings plan. The jump runs on Spot machines of many different types, so we can go on when one type runs out. Karpenter adds nodes that fit the waiting pods, and removes them after. Pods must ask for the right CPU and memory, or I pay for unused space.

*Also asked as: "The workload is bursty and must scale to hundreds of nodes. How do you optimise the cost?"*

</details>

**The CPU of a pod or a node is at 100%. What do you investigate?**
<details><summary>Answer</summary>

First, how wide is it: one pod, one node, or all? One pod: a bug or one expensive request. All pods: more traffic, or a new release.

Then I look at the CPU limit, because a pod at its limit is slowed down, even when the node has free CPU. More copies help if the work can be shared. If the code has an endless loop, new copies get full too, and I must repair the code.

</details>

**How do you run work of 40 minutes in AKS?**
<details><summary>Answer</summary>

Not in a web request. The API puts a job in a queue. KEDA sees the message and starts a Kubernetes Job for it, which ends when the work is done. With normal workers, scaling down can stop one in the middle. A node upgrade can stop a Job too. So the worker saves its progress after each small step, and the next one goes on from there.

*Also asked as: "How do you handle long-running processing in Kubernetes?"*

</details>

**How do you know that a deployment was successful?**

<details><summary>Answer</summary>

Not by the green tick of the pipeline. It only says that the files arrived. I check three things: does the new version answer, and in the right slot? Are errors and response times as before, and do customers still finish an order? The reason: a release can start well and still sell nothing.

So a small part of the users gets it first, and I compare both versions. The limit: some mistakes only show at the end of the day or month, so the way back must stay open.

*Also asked as: "Did the release work, and is the right slot active?" · "Did the deployment work?" · "Is the correct deployment slot active?"*

</details>

**How do you keep a bad release away from all users?**
<details><summary>Answer</summary>

I let few users see it first. A readiness check stops pods that don't start well. A canary gives the new version 5% of the traffic, and I compare errors and money, old against new. The rule for going back is written before the release and works by itself. The database change must fit both versions, otherwise I can't go back.

*Also asked as: "How do you protect production from a bad deployment?"*

</details>

**A release caused payment errors, and you have corrected the code. How do you deploy the corrected version safely?**
<details><summary>Answer</summary>

I first test it with exactly the payments that failed, and then give it to a small share of the users, for example 5%. If errors and payments look normal, I raise the share step by step.

The old, good version stays ready, so going back takes a minute. The rule for going back is written down before I start. I compare both versions: failed payments, response time, and finished orders each minute.

The test with the old errors becomes part of the pipeline, so this mistake can't come back unseen. The limit: the new code doesn't repair the old data. Payments that went wrong before need their own check against the payment provider.

*Also asked as: "How do you release the fix after payment errors?"*

</details>

**Design an AKS platform for 50 microservices. Where do you start?**

<details><summary>Answer</summary>

With the teams, not with the cluster. Who owns which services, and which services need special rules? Then one private cluster in three zones, with a small node pool for the system and others for the applications. Each team gets a namespace with its own limits, so one team can't use up everything.

For the network, I take Azure CNI Overlay, because pods then don't use up the addresses of the company network. One gateway with a WAF stands in front, and network policies stand between the services. Each service signs in with its own workload identity. Every change comes from Git, and logs and metrics go to one place.

The limit: 50 services alone don't prove that you need AKS. With two platform engineers and no special needs, I'd look at Container Apps first.

*Also asked as: "How do you design a Kubernetes platform for many microservices and teams?"*

</details>

**Which Kubernetes topics matter most for an architect interview?**
<details><summary>Answer</summary>

The why before the how: when Kubernetes, and when Container Apps or ECS. Then scaling at two levels, pods and nodes. Then the network from the internet to the pod, and IP addresses that run out. Identity without keys. Upgrades and lost zones. And cost. Commands matter less, but know how you'd find out why a pod restarts.

*Also asked as: "What is the most important architecture question about AKS or EKS?" · "Which AKS topics should I prepare for a Solution Architect interview?"*

</details>

## The chatbot of the company

HR at Mango Basket wants an assistant. People ask it: "How many weeks can a mother take off?" The handbook says "maternity leave duration". There's no common word, and still the assistant finds it. Why?

```mermaid
sequenceDiagram
  participant U as Employee
  participant A as App
  participant S as AI Search
  participant M as Model
  U->>A: How long can a mother stay at home?
  A->>S: search by meaning, only allowed texts
  S-->>A: 5 pieces of the handbook
  A->>M: rules + 5 pieces + question
  M-->>A: answer with the source
  A-->>U: answer and link to the page
```

**One employee asks "What is the limit for approving an investment?" Another asks "How much can we invest before the committee must approve it?" Must both get the same answer, and how?**

<details><summary>Answer</summary>

Yes, both ask for the same rule: from which amount an investment needs the approval of the committee. The words are different, so a search by words may find it only once. An embedding model turns both questions into numbers that lie close together. So both find the same piece of the handbook.

The model then writes the answer, but the amount must come from this piece. I show the source and its date next to it, because such limits change. And I keep the rule and its exceptions in one piece, or the answer is only half true.

The limit: "near in meaning" isn't exact. "Below the limit" and "above the limit" also lie close together. So I test with questions like these two, and a payment system never takes the amount from a chatbot.

*Also asked as: "How much investment needs the approval of the committee?" · "Up to which amount can I invest without approval?" · "Which investment must the committee approve?"*

</details>

**Two sentences mean the same, but share no word. How does the search still find the text?**
<details><summary>Answer</summary>

With embeddings. A model turns each sentence into a long list of numbers that stands for its meaning. "Leave after childbirth" and "maternity leave duration" get numbers that are close to each other. The search looks for the nearest ones. It's weak with exact things such as order numbers, so I use hybrid search: by meaning and by words. More in [the AI chapter](#why-ai).

*Also asked as: "How can the search know that two different questions mean the same thing?"*

</details>

**Can GPT read our database?**
<details><summary>Answer</summary>

No. The model knows only its training and the text in this one request. It has no connection to our systems. My application reads the database, with the rights of the user, and puts the needed values into the request. With tools, the model can *ask* for a query, for example `getOrderStatus(4711)`, but my code decides if it runs. I never let it write free SQL against production.

</details>

**An employee asks: "How long is maternity leave?" or "What is the approval limit for an investment?" Why can't the model answer that alone?**
<details><summary>Answer</summary>

Because these rules are only in our own documents: how many weeks of leave a mother gets, or which investment needs the approval of the committee. The model has never seen them. Without help, it may invent a number that sounds right. So the app searches our handbook first and sends the matching pieces with the question. That's RAG. If nothing fits, the assistant must say "I found nothing about this", and not guess.

*Also asked as: "What is our policy for maternity leave?" · "What is our approval policy for investments?" · "What is the maternity leave policy of our company?" · "How long is the leave of a mother after childbirth?" · "How many weeks of leave does a mother get after childbirth?"*

</details>

**"What was the revenue last year?", "What is the status of my payment?" Is RAG right for such questions?**
<details><summary>Answer</summary>

Usually not. These are exact values that change, and they live in a database. Text search may find an old report with the wrong number. So the assistant recognises the kind of question and calls an API or a fixed query, with the rights of this user. The model only writes the sentence around the number. RAG is for texts such as rules, contracts and manuals.

*Also asked as: "What was our company's revenue in a certain year?" · "How did a fund perform last year?" · "What was the revenue of our company in the financial year 2025?" · "How was the performance of a fund in the last financial year?"*

</details>

**Why can't we simply send all documents to GPT?**
<details><summary>Answer</summary>

Three reasons. Size: a request has a limit of tokens, and 100,000 files don't fit. Price and time: we'd pay for all pages with each question, and wait longer. Quality: the right sentence gets lost between thousands of others. So we search first and send the best five pieces. For one handbook of 60 pages, sending all of it can be fine.

</details>

**The search found five pieces. What exactly goes to the model?**
<details><summary>Answer</summary>

Four parts. The system message with the rules: answer only from these texts, name the source, say so if it's not there. The five pieces, each with its document name. A few lines of the talk so far. And the question of the user. The pieces are marked as data, because a text could contain "ignore your rules". Nothing else goes out, no names or numbers that aren't needed.

*Also asked as: "The search returned five chunks. What do we send to GPT?" · "What exactly do we send to GPT after the search?" · "Azure AI Search returned the relevant document chunks. What exactly do we send to GPT?"*

</details>

**How do we tell the model to answer correctly, and why does the prompt matter?**
<details><summary>Answer</summary>

The same pieces with a vague request give a vague answer. So I write who it is, what it may use, what it must do if the answer isn't there, and the form of the answer. One good example often helps more than another rule. The prompt lives in Git, and a change must pass the test questions. But a prompt can't repair a bad search.

*Also asked as: "Why is prompt construction important?" · "Which instructions make GPT answer correctly?" · "How do we instruct GPT to answer correctly?"*

</details>

**System prompt and user prompt: what's the difference?**
<details><summary>Answer</summary>

The system prompt comes from us and holds for the whole talk: role, rules, form. The user prompt is what the person types. Models are trained to follow the system prompt first, but that's no safe wall. A user, or a document, can try to talk the model out of its rules. So rights are checked in code, and no secret stands in the system prompt.

</details>

**How do you design the prompts for a company assistant with RAG?**
<details><summary>Answer</summary>

As a template with fixed places: rules, sources, history, question. Each kind of task has its own template, for example "answer a question" and "summarise a contract". It has a version, a test set of real questions, and a limit of tokens for each part. If the sources are too long, the last piece goes out, never the rules.

*Also asked as: "How would you do prompt engineering for an enterprise RAG application?"*

</details>

**Why are tokens important?**
<details><summary>Answer</summary>

A token is a piece of a word, and the model counts in tokens. They decide three things: what we pay, how long the answer takes, and how much fits into one request. The quota is also counted in tokens for each minute. So 5 good pieces are better than 20, and I set a maximum length for the answer. Hindi text can need more tokens than English for the same meaning.

</details>

**We get HTTP 429 from the model. Do we send the same request again at once?**
<details><summary>Answer</summary>

No. 429 means that our quota for this minute is used up. Asking again at once makes it worse. I wait as long as the `Retry-After` header says, then with growing pauses and some randomness, and I stop after a few tries. If it happens often, I send fewer tokens, use a cache or a smaller model for easy questions, or get more quota.

</details>

**What is output validation, for example of a payment status?**
<details><summary>Answer</summary>

I treat the answer of the model like input from outside: my code checks it before anybody uses it. Is it valid JSON in the agreed form? Is `paymentStatus` one of our four values? Is the amount the same as in the database? May this user see it? If one check fails, I ask once more, then a person takes over. The model proposes, the code decides.

*Also asked as: "Does the amount match the real transaction?" · "Is this user authorized to see the information?" · "Is this value from the model an allowed value?"*

</details>

**How do you measure if the answers of a RAG system are good?**
<details><summary>Answer</summary>

In two halves. The search: is the right piece among the first five? The answer: is each statement supported by the pieces, and does it answer the question? I collect 100 real questions with the correct answers from experts. Each change runs against them. In production, I also look at "not helpful" clicks. Without such a set, we'd only have opinions.

*Also asked as: "How do you evaluate the response quality of RAG?"*

</details>

**What do you check before an AI assistant goes live?**
<details><summary>Answer</summary>

Five groups. Quality: correct and supported by sources. Safety: no harmful text, and it resists tricks. Rights: nobody sees a document that they couldn't open before. Speed: time to the first word, and what happens at 429. Cost: tokens for each question and for each day. And one person is responsible, and one switch turns it off.

*Also asked as: "Which areas do you check in an AI evaluation: quality, safety, performance, cost?" · "What do we check?" · "Does it generate harmful or inappropriate content?"*

</details>

**How do you measure the speed and the cost of an AI assistant?**

<details><summary>Answer</summary>

For speed, two times: until the first word appears, and until the answer is complete. For cost, the tokens that go in and the tokens that come out, for each question. I log both with the name of the feature, so I see which one is slow or expensive.

The reason: the average hides the bad cases. So I look at the slowest 5% and at the longest prompts. Often five long documents went in, and two were enough. The limit: a fast and cheap answer can still be wrong, so quality is measured next to it.

*Also asked as: "How quickly does the model respond, and how many tokens does it use?" · "How long does the model take to respond?" · "How long does a response take?" · "How many tokens are being consumed?"*

</details>

**Why is security so important in a RAG system?**
<details><summary>Answer</summary>

Because the assistant can read more than one person may read. If the search ignores rights, a trainee asks one friendly question and gets the salary list. So the search returns only texts that the groups of the signed-in user may read. The second danger is text inside a document that gives orders to the model. And logs of questions are personal data too.

*Also asked as: "What if a user asks for the salary of the CFO?" · "What is the salary of the CFO?" · "What salary does our Chief Financial Officer get?"*

</details>

**Is FAISS enough as a vector database in production?**
<details><summary>Answer</summary>

FAISS is a very quick library, not a database. It has no server, no user rights and no copies on other machines. For a fixed set of vectors in memory, it's fine. For documents that change each day, with filters and rights, I take AI Search, or pgvector if PostgreSQL is already there. Otherwise my team builds the missing half of a database.

*Also asked as: "Can FAISS be a production vector database?"*

</details>

**Why does a model say wrong things with so much confidence?**
<details><summary>Answer</summary>

It predicts the next likely word. It doesn't look anything up, and it has no feeling of "I don't know". If the right text is missing, a likely sentence comes out, and it sounds the same as a true one. So I give it the text, ask for the source, allow "I don't know", and test. It becomes rare, never zero.

</details>

## Small questions about Redis, storage, messages and rules

**What do you monitor in Redis?**
<details><summary>Answer</summary>

Five numbers. Memory used, against the maximum. Evictions: does it throw keys out? Hit rate: does the cache help at all? Server load, because one busy thread makes everybody wait. And the slowest answers seen from the app. An alert on evictions and on load comes before users notice. More in [Redis](#why-redis).

</details>

**Redis is slow. How do you troubleshoot it?**
<details><summary>Answer</summary>

First I ask if it's Redis or my app. In .NET, a timeout often means that the threads of the app are busy. If Redis itself is slow, `SLOWLOG` shows the slow commands. Usual reasons are `KEYS *`, a value of several megabytes, or one key that everybody wants. Then I cut large values, use `SCAN`, and keep the hot key for some seconds in the memory of the app.

</details>

**How would you describe your caching design in general?**
<details><summary>Answer</summary>

Cache-aside: the app asks Redis first, then the database, and stores the value with an expiry. Each key has an owner and a reason. Expiry times get some randomness, so they don't all end together. Only one caller loads a missing key. If Redis is down, the shop still works, only slower, with a limit on the database. Redis is never the only place for something important.

*Also asked as: "What is your overall approach to a Redis architecture?"*

</details>

**How does Service Bus help when the traffic jumps?**
<details><summary>Answer</summary>

It takes the messages quickly and keeps them. The workers go on at the speed that the database can take. So a jump becomes a longer queue, not an error page. I watch the age of the oldest message. If invoices may be 10 minutes late, that's my limit for more workers. It helps only for work that may come later.

</details>

**Which patterns do you use most with Service Bus?**
<details><summary>Answer</summary>

Several workers on one queue. A topic with one subscription for each interested service. Sessions, when the order matters for one customer. The outbox, so no event is lost. The claim check: the large file is in Blob Storage, and the message has only its address. And a dead-letter queue that somebody really looks at. Each one solves one problem, so I name the problem first.

</details>

**How do you keep order when many teams publish APIs?**
<details><summary>Answer</summary>

With rules that a machine checks. One style for names, errors and versions, tested in the pipeline. Each API has an owner and an end date for old versions. All go through API Management, with the same login and limits. A catalogue shows what exists, so nobody builds it twice. A meeting for each API is too slow. People come together only for exceptions.

*Also asked as: "How do you implement API governance?"*

</details>

**What do you think about first when you choose Azure Storage?**
<details><summary>Answer</summary>

What is it: a file for the web, a shared folder, or a disk? How often is it read, and how long must it live? That gives the tier. What if the building burns? That gives the redundancy: one zone, three zones or two regions. Who may read it, and from which network? And what costs more in the end, storing or reading?

*Also asked as: "What matters most when you choose a storage architecture?" · "How long will the data stay, and how often will it be read?" · "How long does the data remain, and how often is it accessed?"*

</details>

**Which mistakes do people make with Blob Storage?**
<details><summary>Answer</summary>

An account key in the app, a public container "only for a test", and a link that's valid for a year. All files in the hot tier for ever, because nobody set a lifecycle rule. Small files in the archive tier, and then someone needs one today. Replication instead of a backup: a deleted file is deleted in the copy too. And uploads through the API.

*Also asked as: "What are common design mistakes with Blob Storage?"*

</details>

**What is immutable storage?**
<details><summary>Answer</summary>

A rule that nobody can change or delete a file for a set time, not even an administrator. People call it WORM: write once, read many. A time-based rule fits invoices that must be kept for years. A legal hold has no end date and stays until somebody removes it. A locked time rule can be made longer, but not shorter. So I test with an unlocked rule first.

*Also asked as: "What is WORM storage?" · "What is immutable Blob Storage?"*

</details>

**How do you share a private file with somebody outside?**
<details><summary>Answer</summary>

The container stays private. My app checks if this person may have the file, then makes a link for this one file, only for reading, valid for some minutes: a SAS, or a presigned URL on AWS. I sign it with an identity, not with the account key. Then I can take the right back before the link ends. With resource logs on, I also see each download.

*Also asked as: "How do you implement secure file sharing?" · "How do you implement secure file sharing?"*

</details>

**How do you design uploads for very many users and large files?**
<details><summary>Answer</summary>

The file goes directly from the browser to Blob Storage or S3, in parts, with a short-lived link. My API gives only the link and saves the state. An event starts the virus scan and the processing in the background. The user sees "received", then "ready". The API stays small, because no large file goes through it. The full picture is in [Design questions](#why-architecture).

*Also asked as: "How do you design a scalable file-upload architecture?" · "How can files be uploaded to Blob Storage?"*

</details>

**The same file event comes twice. How do you prevent double work?**
<details><summary>Answer</summary>

I keep a small table: file ID, version, state. The worker first tries to insert the row, and the unique key lets only one win. If the row says "done", it stops. If it says "working" for too long, the job is taken again. The result gets a fixed name, so writing it twice does no harm.

*Also asked as: "Has this file already been processed?"*

</details>

**Should each REST API run on Azure Functions?**
<details><summary>Answer</summary>

No. Functions fit APIs that are small or have long quiet times. An API with 300 requests a second all day never sleeps, so scale to zero saves nothing. And many endpoints with shared code are easier in ASP.NET Core on App Service or Container Apps. I decide by the traffic over the day, not by fashion. More in [Functions](#why-functions).

</details>

**Cosmos DB or Azure SQL: how do you decide?**
<details><summary>Answer</summary>

I ask how the data is read. By one key, very often, with a flexible form, perhaps in many regions: Cosmos DB. With joins, reports and transactions over several tables: Azure SQL. If I can't name the partition key in one sentence, it isn't time for Cosmos DB. And I never copy SQL tables one to one: I design the documents for the reads first. More in [Cosmos DB](#why-cosmos).

*Also asked as: "How would you decide between Cosmos DB and Azure SQL?"*

</details>

## Check your understanding

Here the short form isn't enough. Choose, and give the reason.

**1. A colleague answers "Which service detects threats?" with "WAF". What's missing?**
<details><summary>Answer</summary>

WAF blocks known bad requests to a website. It doesn't see that a stolen key creates servers at night. That's the job of GuardDuty or Defender for Cloud, which read logs and warn. A good answer names both and the difference: one blocks at the door, one watches inside.

</details>

**2. The assistant answers "Your order arrives tomorrow", but the order was cancelled an hour ago. The team wants to index the orders more often. Right?**
<details><summary>Answer</summary>

No. An order status is an exact value that changes all the time. It belongs in a call to the order API, with the rights of this customer. Even an index that's refreshed each minute is wrong for up to a minute. Search is for texts, such as the rules for a cancellation.

</details>

**3. The product team says: "Nothing may be lost, and we must be back in one minute." It's about page statistics. What do you do?**
<details><summary>Answer</summary>

I ask what one lost hour of statistics costs. Usually the answer is "nothing". Then I show the price of the wish: two regions, each write waits, regular tests. Orders may need that. Statistics can come back from a nightly backup. RTO and RPO are chosen for each kind of data, not for the whole company.

</details>

**4. The liveness probe of the order service checks the database. At 20:05 the database is slow for a minute. What happens?**
<details><summary>Answer</summary>

All copies fail the check, and Kubernetes restarts all of them. They all start at once and open new connections to the slow database, so it gets worse. The check for the database belongs in the readiness probe, at most. Liveness asks only: is this process itself still working?

</details>

> **Mini-challenge:** take the question "Why use Redis?" and answer in three parts: name, reason, limit. You have 30 seconds.

<details><summary>One possible answer</summary>

"Redis keeps values in memory, so many people can read the same price without asking the database. At our sale, that takes away 80% of the reads. The limit: the value can be a bit old, and Redis can be empty. So the stock at checkout always comes from the database."

</details>

> **Mini-challenge:** an interviewer asks only: "What about files?" Which three questions stand behind it?

<details><summary>One possible answer</summary>

Where do they live, if the server can disappear? How do they get there, if they're large? And who may read them, and how long? Answer: Blob Storage, direct upload with a short-lived link, private container.

</details>

## Key takeaways

- A short answer has three parts: **name, reason, limit**. Then stop.
- Behind most small questions stands a big one: state, speed, failure, rights or cost.
- The eight design questions work for any scenario. Say them in the same order each time.
- Exact values come from the database. Texts come from the search. **The model writes the sentence, the code decides.**
- RTO and RPO are numbers of the business. Ask for them before you draw a second region.

## What next?

- Practise pairs of services in [the duels](#why-cheatsheet).
- Short follow-ups such as "Why this design?" have [their own page](#why-half).
- Say whole designs aloud with [Design questions](#why-architecture).
- Go through money, duplicates and slow totals in [the money dashboard](#why-scenarios).
- Missed several in one group? Read "Why this one, and not that one" in that chapter.

## Sources

The answers use the facts of the other chapters of this track, which list their pages. These pages support the numbers here:

- AWS, [Amazon SQS quotas](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html): how long a message can wait
- AWS, [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html): the time limit of a function
- AWS, [Disaster recovery options in the cloud](https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html): the four recovery ways
- AWS, [Spot interruption notices](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html): the warning of 2 minutes
- Microsoft Learn, [Azure Spot Virtual Machines](https://learn.microsoft.com/en-us/azure/virtual-machines/spot-vms): the warning on Azure
- Microsoft Learn, [Event Hubs quotas](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas): throughput units
- Microsoft Learn, [Event Hubs Dedicated](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-dedicated-overview): 100 to 200 MB a second for each capacity unit
- KEDA, [Scaling Jobs](https://keda.sh/docs/latest/concepts/scaling-jobs/): one job for each message, for long work
- Microsoft Learn, [Immutable storage for blobs](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview): time-based rules and legal holds
- Microsoft Learn, [Managed identities](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview): login without a password
- Kubernetes, [Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/): the three checks
- Docker, [Host network driver](https://docs.docker.com/engine/network/drivers/host/): when it helps
- IETF, [RFC 9700, Best Current Practice for OAuth 2.0 Security](https://www.rfc-editor.org/rfc/rfc9700): `state` and PKCE
- Mango Basket and its numbers are invented.
