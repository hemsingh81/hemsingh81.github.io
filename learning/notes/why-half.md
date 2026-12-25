---
title: Ch 22 · Half a question, a whole answer
track: Why This Service?
date: 2026-12-25
summary: Why this design? What would you do? How does it work? Interviewers often ask only half a question, because the other half is what you've just said. This page shows what each of these short follow-ups really wants, with a situation and a full answer.
---

Some questions make no sense alone. "Why this design?" "What would you do?" "What about files?" The missing half is the drawing on the board, or the sentence before.

These follow-ups decide many interviews. The first question tests if you know a service. The follow-up tests if you understand it.

## Learning objectives

After reading this page, you'll be able to:

- Hear what a short follow-up really asks for
- Answer in four steps: the situation, the choice, the reason, the limit
- Explain a drawing box by box, without a long speech
- Tell step by step how a login without a password works
- Ask back politely when a question can mean two things

## In short

A follow-up is **half a question**. The other half is the situation. So say the situation first, in one short sentence. Then give your choice, one reason and one limit.

"We have orders that must not get lost, and news for three teams. So the orders go through a queue, and the news goes through an event service. The price is one more service to watch."

## The story

Rohan practises with Kavita. On the board are eight boxes: a shop, a queue, an event service, three workers and two databases.

"Why this design?" asks Kavita.

Rohan takes a breath and explains all eight boxes, from left to right. It takes four minutes.

"You told me **what** is on the board," says Kavita. "I can see that. I asked **why**."

"But which box did you mean?"

"That was a good question. Why didn't you ask it four minutes ago?"

Rohan looks at the board again. What should the first sentence have been?

## The four steps

This picture shows the way from half a question to a whole answer.

```mermaid
flowchart TB
  A["Half a question<br/>Why this design?"] --> B{"Do I know which<br/>situation is meant?"}
  B -->|"no"| C["Ask back<br/>The queue, or<br/>the whole drawing?"]
  C --> D
  B -->|"yes"| D["1 · Say the situation<br/>in one sentence"]
  D --> E["2 · Say the choice"]
  E --> F["3 · One reason,<br/>from this situation"]
  F --> G["4 · One limit,<br/>and when I'd change"]
```

The first step looks useless, because everybody knows the situation. It isn't. It shows which part you think is important, and it gives you five seconds to think.

This table shows what the short words ask for.

| They say | They want | Start with |
|---|---|---|
| "What would you do?" | An order of steps, not a list of products | "First I'd check..." |
| "What would you choose?" | One choice, and what decides it | "For this team, ..." |
| "Why this design?" | The one need that made the drawing | "The hard part here is..." |
| "Why is this better?" | A comparison with the other way | "The other way has one problem: ..." |
| "How does it work?" | Three to five steps in the right order | "It starts when..." |
| "Why does it happen?" | The cause, not the repair | "Because..." |
| "What about files?" | A gap in your answer. You forgot something | "Good point. Until now I only spoke about..." |

## When they ask for a decision

### What would you do?

**The site normally gets 1,000 requests a minute, and suddenly 100,000. What would you do?**

<details><summary>Answer</summary>

First I'd check if these are customers or an attack. Real customers open many different pages. An attack often hits one address again and again, and a WAF with a rate limit slows it down.

If they're customers, I take the work away step by step. A CDN answers for pictures and pages that are the same for all. A cache answers for prices and product texts. The web servers grow by a rule, behind a load balancer. Orders go into a queue, so the database gets them at its own speed.

The limit: new servers need minutes, and this jump takes seconds. So for a planned sale, I start the servers before. And if it's still too much, I show some users a waiting page. That's better than an error for everybody.

*Also asked as: "What would you do?" · "Traffic grows a hundred times in one minute. What would you do?" · "How do you handle a sudden traffic spike?"*

</details>

If somebody only says "What would you do?", use this order: **protect** the customers, **find** the cause, **repair** it, and **prevent** it next time. It fits nearly every bad day.

### What is your approach?

**The management wants an old application from the office in the cloud, with nearly no downtime. What is your approach?**

<details><summary>Answer</summary>

I start with questions, not with a service. What does the application need around it: sign-in, folders, other programs? How long may it stand still, and how much data may be lost?

Then I build the new home beside the old one, and test it with a copy of the data. The database is the slow part. So I copy it while the old system still runs, and send all new changes after it. On the evening of the move, only the last few changes are missing. I stop the writing, wait for them, check the numbers, and send the users to the new address.

The old system stays ready for some days. The limit: going back is easy only until customers have written new data in the new system. So I decide before, until which hour we may go back.

*Also asked as: "What is your approach?" · "How do you move an on-premises application to the cloud with minimum downtime?"*

</details>

### What would you choose?

**There are three ways to bring an old application to the cloud: move it as it is, change a little, or build it new. What would you choose?**

<details><summary>Answer</summary>

It depends on two facts: how much time we have, and how often the application must change.

- Must we leave the data centre in three months? Then I move it nearly as it is, for example to App Service with a managed SQL database.
- Does the business want something new every week, and the old code makes that hard? Then I move it first, and rebuild the parts that change most.
- Is only one part under heavy load? Then I take out only that part.

I rarely choose "everything new at once". For a long time you pay for two systems, and customers see nothing. I'd change my mind for a small application with good tests.

*Also asked as: "What would I choose?" · "What would you choose?"*

</details>

### How would you prevent this?

**A payment is saved in the database. Then the program crashes before it sends the message to Service Bus. The summary table never hears about this payment. How would you prevent it?**

<details><summary>Answer</summary>

The problem: two systems, and no common transaction. So I write the message into the same database first. In one transaction I save the payment and a row in an **outbox** table. Both are there, or none.

A second small program reads the outbox, sends each row to Service Bus and marks it as sent. If it crashes in between, it sends the same row again. So a message can arrive twice, and the reader must know messages that it has done already.

The limit: the message comes a little later, and the outbox needs somebody who watches it. And once a day I compare the summary with the payments, because the outbox program can have a mistake too. More in [the outbox chapter](#messaging-outbox).

*Also asked as: "How would you prevent this inconsistency?" · "How do you prevent this?" · "The data is saved, but the event was never published. What do you do?"*

</details>

The picture shows why nothing can get lost between the two systems.

```mermaid
sequenceDiagram
  participant P as Payment program
  participant D as Database
  participant S as Sender
  participant B as Service Bus
  P->>D: one transaction - payment and outbox row
  Note over P: may crash now, nothing is lost
  S->>D: read rows that aren't sent
  S->>B: send the message
  S->>D: mark the row as sent
  Note over S,B: crash before the mark means it's sent twice
```

### How would you modernise it?

**An application keeps its product pictures inside SQL Server. The database grows and grows. How would you modernise it?**

<details><summary>Answer</summary>

The pictures go to Blob Storage. In the database stays one small row for each picture: its name, its owner and its path. The reason: a picture is only read as a whole, and nobody searches inside it. In the database it makes each backup bigger and slower, and it uses the most expensive storage.

I do it in small steps. New pictures go to Blob Storage from today. A job copies the old ones and checks each copy. While it runs, the program looks in Blob Storage first and then in the database. The old column goes away only at the end. Then I rebuild the table, because dropping a column doesn't free the space by itself.

The limit: row and picture are no longer saved in one transaction. So I save the picture first and the row second. A picture without a row does no harm, and a job deletes it later.

*Also asked as: "How would you modernize it?" · "How would you modernise it?" · "How do you move images out of SQL Server?"*

</details>

> **Mini-challenge:** your colleague shows a drawing with one web server and one database, and asks: "What would you do?" Nothing else. What is your first sentence?

<details><summary>One possible answer</summary>

"What is the problem that we want to solve?" Two boxes can be a perfect design for 50 users. Without a problem, each change only adds work.

</details>

## When they ask for the reason

### Why each service?

**On the board: Route 53, CloudFront, WAF, a load balancer, containers and a database. Why each service?**

<details><summary>Answer</summary>

I follow one request and say one job for each box.

- **Route 53** finds the address behind the name.
- **CloudFront** answers from a place near the user, if it has a copy.
- **WAF** stops known bad requests. It's attached to CloudFront, so it checks before the shop sees them.
- **The load balancer** gives each request to a healthy server.
- **The containers** do the work of the shop, and there are always at least two of them.
- **The database** keeps the truth, with a second copy in another zone.

Then comes the important sentence: which box would I leave out? For an internal tool with 30 users in one city, CloudFront brings little. A box needs a reason, also in a drawing that looks like all the others.

*Also asked as: "Why each service?" · "Why do we use each service in this architecture?"*

</details>

### Why this design?

**An order goes through Service Bus to payment and stock. After that, Event Grid tells three other systems. Why this design?**

<details><summary>Answer</summary>

Because there are two different kinds of messages. "Take the payment for this order" is a **job**. It must be done, it may take time, and a failed one must wait somewhere. That's Service Bus, with its dead-letter queue.

"This order is paid" is **news**. The shop doesn't care who listens. Mail, audit and analytics can each react, and next month a fourth system joins without a change in the shop. That's Event Grid.

The limit: two services are two things to watch. If only one system listens to the news, a Service Bus topic does both jobs. I'd add Event Hubs only for a stream, for example clicks or places of riders.

*Also asked as: "Why this design?" · "Why did you design it like this?"*

</details>

### Why this combination?

**A customer uploads a photo to Blob Storage. Event Grid notices it and puts a message into Service Bus, and workers make small versions. Why this combination?**

<details><summary>Answer</summary>

Each one closes a gap of the other. Blob Storage keeps the photo, but it can't work with it. Event Grid notices the upload at once, so nobody has to look every minute. But it pushes events at the speed of the uploads.

Service Bus stands in between, because the workers are slower. They take one photo after the other. A broken photo is tried a few times and then goes to the dead-letter queue, where somebody can look at it.

The limit: for a few photos a day, a function that starts directly from Event Grid is enough. The queue pays off when uploads come in waves, or when each photo takes long.

*Also asked as: "Why this combination?" · "Why these services together?"*

</details>

### Why is this better?

**The application used an API key for Azure OpenAI. Now it uses a managed identity. Why is this better?**

<details><summary>Answer</summary>

Because there's no secret any more that somebody could copy. A key can end up in a config file, in Git or in a chat. Whoever has it can use it from anywhere, and nobody sees who it was. And somebody must change it regularly.

A managed identity belongs to the Azure resource that runs the application, for example the App Service. Azure gives it a token that ends by itself. I can give it only the rights it needs, and take them away without changing the program. Such a change needs some minutes, and with groups up to a day.

The limit: it works for programs that run in Azure. My laptop uses my own sign-in, and a system outside needs another way, such as federation. And a program with too many rights stays dangerous, also without a key.

*Also asked as: "Why is this better?" · "Why is a managed identity better than an API key?" · "Why use a managed identity with Azure Functions?"*

</details>

## When they ask how it works

### How does it work?

**A user asks "How long can I stay at home with my new baby?", and the search finds the page about parental leave. No word is the same. How does it work?**

<details><summary>Answer</summary>

It starts before the question. A program cuts the documents into pieces. An embedding model turns each piece into a long list of numbers that stands for its meaning. Texts with a similar meaning get similar numbers. The search service keeps the numbers and the text together.

When the question comes, the same model turns it into numbers too. The search looks for the pieces whose numbers are nearest. Only these few pieces go to the language model, together with the question.

The limit: "nearest" doesn't mean "right". If no page fits, there's still a nearest one. And for exact things, such as an order number, the search by words is better. So good systems use both.

*Also asked as: "How does it work?" · "How does vector search work?" · "How much time off can a mother take after a baby is born?"*

</details>

### How does it actually happen?

**The order service opens Key Vault, and there's no password anywhere. How does the login actually happen?**

<details><summary>Answer</summary>

There are five steps, and the program itself does nearly nothing.

1. The program asks a local address, which only exists inside its own Azure host: "I need a token for Key Vault."
2. Azure knows which identity belongs to this host. It proves this to Microsoft Entra ID.
3. Entra ID gives back a token. It's signed, it's only for Key Vault, and it ends after a while.
4. The program sends the token with its request.
5. Key Vault checks the signature and the time, then looks up the rights: may this identity read this secret?

In .NET, `DefaultAzureCredential` gets the token and renews it in time, and the Key Vault client sends it. The limit: the login only says **who** it is. Without a role on the Key Vault, step 5 answers 403.

*Also asked as: "How does authentication actually happen?" · "How does a managed identity get its token?"*

</details>

This picture shows the same five steps.

```mermaid
sequenceDiagram
  participant O as Order service
  participant H as Local address of the host
  participant E as Entra ID
  participant K as Key Vault
  O->>H: token for Key Vault, please
  H->>E: this is the identity of the order service
  E-->>H: signed token, with an end time
  H-->>O: token
  O->>K: read the secret, with the token
  K->>K: check signature, time and role
  K-->>O: the secret
```

### Why does it happen?

**The document says 26 weeks, and the chatbot answers 30. Why does it happen?**

<details><summary>Answer</summary>

Because a language model writes the words that fit best, and it doesn't look anything up by itself. There are four usual causes.

- The right piece of the document was never found, so the model fills the gap from what it learned earlier.
- The search found an old version, or a page for another country.
- Many long pieces were sent, and the right sentence got lost between them.
- The instructions don't say what to do when the answer isn't there.

So I look at one bad answer and check first: which pieces did the model get? If the right one is missing, I repair the search, not the prompt. The limit: it never goes to zero. For a number that matters, the program shows the source or reads the value from the system itself.

*Also asked as: "Why does it happen?" · "Why does the model hallucinate?"*

</details>

### How do we implement this in .NET?

**The design for the question-and-answer assistant is ready. How do we implement this in .NET?**

<details><summary>Answer</summary>

I split it by speed. Reading documents is slow and runs in the background. Answering must be fast and is an API.

- **Ingestion**, a worker: reads new documents, cuts them, makes the embeddings and writes them into the search index.
- **Search**, a small service class: takes the question and the rights of the user, and returns the best pieces.
- **Answer**, the API: builds the prompt, calls the model and sends the words to the browser as they come.

In the code, I use the interfaces of `Microsoft.Extensions.AI`, such as `IChatClient`, and register them once at the start. So a test can use a fake model, and another model later is a small change. Sign-in goes with a managed identity.

The limit: three parts, but not three services from day one. For a small company, one API and one worker are enough.

*Also asked as: "How do we implement this in .NET?" · "How do you build RAG in .NET?"*

</details>

## When they ask you to look again

These questions help you. The interviewer has seen a gap, and gives you a second chance.

### Do you notice something?

**One answer of the chatbot costs these tokens: rules 300, question 40, documents 4,200, earlier talk 900, answer 400. Do you notice something?**

<details><summary>Answer</summary>

The question is the smallest part. 5,440 tokens go in, and only 40 of them are from the user. The documents alone are 4,200, about 77%.

So shorter questions save nothing. I'd send fewer and better pieces: search for 20, sort them again, and send the best 3. And I'd shorten the earlier talk to a summary.

The limit: with too few pieces, the right one may be missing. So I change the number, and then test with real questions if the answers are still right. One more thing: output tokens usually cost more each than input tokens. So a long answer counts too.

*Also asked as: "Do you notice something important?" · "Notice something important?" · "Which part of the prompt uses the most tokens?"*

</details>

### Do you see the difference?

**Prompt A says: "How many days can I return shoes?" Prompt B adds a role, a rule, the page about returns, and what to do when nothing fits. Do you see the difference?**

<details><summary>Answer</summary>

Prompt A lets the model answer from what it learned somewhere. It may say 14 or 30 days, and both sound right. Prompt B gives it the page of our shop, and the rule "answer only from this text".

Four things are new in B: **who** the assistant is, **what it may use**, **the text itself**, and **what to say if the answer isn't there**. The last one is easy to forget. Without it, the model prefers to guess.

The limit: a prompt is a request, not a lock. The model can still make a mistake. So the program decides who may see which page, and it checks a number before it acts on it.

*Also asked as: "Notice the difference?" · "What is the difference between a weak and a good prompt?"*

</details>

### What about files?

**You've said that the API servers keep nothing in memory, and the cart is in Redis. What about files?**

<details><summary>Answer</summary>

I'd forgotten them. If server 1 writes an invoice to its own disk, server 3 can't see it. And when server 1 is replaced, the file is gone. So files go to a place that all servers share: Blob Storage.

The database keeps the path, not the file. The user gets a link that is valid for a short time, and loads the file directly from the storage. So the API doesn't carry large files.

The limit: temporary files may stay on the local disk, if losing them hurts nobody. For example, a PDF that is made, uploaded and deleted in the same request.

*Also asked as: "What about files?" · "What about uploaded files?"*

</details>

### Who keeps the truth?

**The order is in the database and also in Redis, and they say different things. Which one is right?**

<details><summary>Answer</summary>

The database. It answers "What really happened?" Redis answers "What do I need quickly now?" So the database keeps orders, payments and customers. Redis keeps copies and things that may get lost, such as a price text or a cart.

The test is simple: may Redis be empty tomorrow morning? If the answer is no, something is in the wrong place. After a change, I write to the database first and then delete the copy in Redis. The next reader brings a fresh one.

The limit: for a moment, the copy can be old. For the stock at checkout, I read the database.

*Also asked as: "Database: what actually happened?" · "Redis: what is needed quickly?" · "Where should we store the state?"*

</details>

### Is it the query design?

**The database is at 95%. Somebody says "Let's add Redis". You want to look at the queries first. What do you look for?**

<details><summary>Answer</summary>

I look for the few queries that take most of the time. Azure SQL shows them in Query Store. Then I ask for each one: does it miss an index? Does it read a whole table for ten rows? Does the program ask the same thing a hundred times in a loop? Do too many connections wait for each other?

The reason for this order: a cache hides a bad query, and it comes back when the cache is empty. A good index often repairs it in an hour.

The limit: if the queries are fine and simply many people read the same thing, then Redis is right. I'd say the number: how many reads ask for the same value in one minute?

*Also asked as: "Is it poor query design?" · "The database is overloaded. Do you add a cache at once?"*

</details>

### Are they on the same network?

**Two containers can't talk to each other. The first question is: are they on the same network? Why, and what comes next?**

<details><summary>Answer</summary>

Because Docker containers find each other by name only when they share a network that you created. So I list the networks with `docker network ls`, and look inside one with `docker network inspect`. Both containers must be in the list.

Then I check the address. Inside a container, `localhost` means this container itself, not the neighbour. So the web app calls `http://api:8080`, with the name of the other container and its inner port. Last, does the other program listen on all addresses, `0.0.0.0`, or only on its own `localhost`?

The limit: in Kubernetes, the same trouble looks different. There I check the Service, its labels and the network policies.

*Also asked as: "Are they on the same network?" · "Containers cannot communicate with each other. How do you troubleshoot it?" · "How do containers find each other?"*

</details>

> **Mini-challenge:** you've explained a design with a queue. The interviewer says only: "And if it's full?" Which half is missing, and what do you say first?

<details><summary>One possible answer</summary>

The missing half is the size: how long do the workers stand still, and how many messages come in that time? First sentence: "Then the sender gets an error, so we must notice it much earlier." After that come the alarm on the length of the queue, more workers, and a rule for what the shop does in the meantime.

</details>

## One word, one question

Some people learn services as a list of names. It's easier to keep one question for each name. In an interview, the question brings the name back.

### Security in nine questions

**IAM: who can access?** Identities and roles decide who may do what. On AWS that's IAM, on Azure it's Entra ID with role assignments. Start with nothing, and give only what's needed.

**VPC: who can connect?** The private network decides who can reach a server at all. The database sits in a private subnet without a public address. On Azure, it's a virtual network with a private endpoint.

**WAF: who can attack?** Everybody on the internet can try. A web application firewall reads each web request and blocks known bad ones, before they reach your code. It doesn't replace safe code.

**Encryption: can they read data?** Not without the key. TLS protects the data on its way, and encryption at rest protects the disks and backups. The keys are in KMS or Key Vault, and not everybody may use them.

**Secrets: where are passwords?** In Secrets Manager or Key Vault, never in the code or in Git. Better still, use a role or a managed identity. Then there's no password at all.

**CloudTrail: who did what?** It writes down the calls to AWS: who, when, from where. Reading a file in S3 is only logged if you switch that on. On Azure, that's the Activity Log for changes, and resource logs for reading data.

**CloudWatch: what is happening?** It collects metrics and logs, and sends an alarm when a number is bad. On Azure, that's Azure Monitor.

**GuardDuty: is something suspicious?** It reads logs and looks for strange behaviour, then warns. On Azure, that's Defender for Cloud. Somebody must react to the warning.

**Backup: can I recover?** Only if you've tried it. A backup without a test is a guess. Keep one copy where the same admin can't delete it.

### Sharding in three questions

**Range-based: which range?** With sharding by range, customers 1 to 1 million are on server A, the next million on server B. Easy to read in order, but the newest customers all land on the last server, and it gets hot.

**Hash-based: what does the calculation say?** With sharding by hash, the program calculates the server from the key. The load is even. But reading a range asks all servers, and a new server means moving data.

**Directory-based: what does the list say?** With a directory, a small table says where each customer lives. You can move one big customer alone. But every request needs this list, so it must be fast and must never fail.

## When you should ask back

Sometimes you really can't know which half is missing. Then ask, but ask well.

| Weak | Better |
|---|---|
| "What do you mean?" | "Do you mean the queue, or the whole drawing?" |
| "Can you repeat that?" | "Should I speak about speed or about cost first?" |
| Silence | "I'll assume that no order may get lost. Is that right?" |

A good question back has **two choices** in it. The interviewer can answer with one word, and you've shown that you see both. Do it once or twice in an interview, not at every question.

The third form is the strongest: you say what you assume, and you go on. Nobody has to wait for you.

## Check your understanding

**1. The interviewer points at your drawing and says "Why?" You explain what each box does. What's missing?**

<details><summary>Answer</summary>

The reason. "What" can be seen on the board. Say the one need that made this box necessary: "Payments must not get lost when the service is down, so there's a queue." Then say what you'd do without this need.

</details>

**2. You've explained how the managed identity gets a token. "And now the program can read the secret?" asks the interviewer. Yes or no?**

<details><summary>Answer</summary>

Not yet. The token only says who the program is. It also needs a role on the Key Vault that allows reading secrets. And if the vault is only open in the private network, the program must be able to reach it.

</details>

**3. "What about the pictures?" asks the interviewer, after you've planned the move of a 900 GB database. What did you forget, probably?**

<details><summary>Answer</summary>

That many of the 900 GB may be pictures or PDFs. Then they should go to Blob Storage, and the database that must move gets much smaller. So the first question is: how much of it is rows, and how much is files?

</details>

**4. A colleague always answers "What would you do?" with three products. What would you tell them?**

<details><summary>Answer</summary>

Start with a check or a step, not with a product. "First I'd see since when it's slow, and for whom." The products come later, each with a reason. An interviewer wants to see how you think when you don't know everything yet.

</details>

## Key takeaways

- A follow-up is half a question. The other half is the **situation**, and you say it first.
- "What would you do?" wants steps. "Why?" wants a reason. "What about...?" shows a gap.
- For a drawing, say which **need** made each box, and which box you'd leave out.
- The four parts are always the same: situation, choice, reason, limit.
- If two things can be meant, ask back with **two choices**, or say what you assume.

## What next?

- Train the other kind of short question in [Short questions, straight answers](#why-short).
- Say whole designs aloud in [Design questions](#why-architecture).
- Practise the follow-ups with a clock in the mock interviews. Each question there has one.

## Sources

- Microsoft Learn, [How managed identities work](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/how-managed-identities-work-vm): the local address and the token
- Microsoft Learn, [Choose between Azure messaging services](https://learn.microsoft.com/en-us/azure/service-bus-messaging/compare-messaging-services): jobs, news and streams
- Microsoft Learn, [Vector search in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/vector-search-overview): meaning as numbers, nearest pieces
- Microsoft Learn, [Microsoft.Extensions.AI](https://learn.microsoft.com/en-us/dotnet/ai/microsoft-extensions-ai): `IChatClient` and dependency injection
- Microsoft Learn, [Sharding pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding): lookup, range and hash
- Microsoft Learn, [Query Store](https://learn.microsoft.com/en-us/sql/relational-databases/performance/monitoring-performance-by-using-the-query-store): the queries that take the most time
- Docker, [Bridge network driver](https://docs.docker.com/engine/network/drivers/bridge/): names on networks that you create
- Microsoft Learn, [ALTER TABLE](https://learn.microsoft.com/en-us/sql/t-sql/statements/alter-table-transact-sql): dropping a column doesn't free the space
- Microsoft Learn, [Managed identity recommendations](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/managed-identity-best-practice-recommendations): tokens stay in a cache for about 24 hours
- AWS, [CloudTrail data events](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/logging-data-events-with-cloudtrail.html): what isn't logged by default
- AWS, [What is GuardDuty?](https://docs.aws.amazon.com/guardduty/latest/ug/what-is-guardduty.html): it watches and reports
- Mango Basket, its people and the token numbers are invented.
