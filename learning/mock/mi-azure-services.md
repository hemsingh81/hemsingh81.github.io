---
title: Choosing the right Azure service
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Manoj
role: Cloud engineer
read: azs-compute, azs-chooser, azs-storage, k8s-aks-vs-aca
summary: Where should the code run and where should the data live? Choose between App Service, Functions, Container Apps, AKS and storage, and defend it.
---

## Intro

Hello, I am Manoj, and I run the cloud platform team here. Today I will give you some workloads, and you tell me where you would put them in Azure. I care more about your reasons than about the name of the service.

## Q1 · A team gives you a normal .NET web API and asks where to host it in Azure. How do you decide?

seconds: 90

### Points

- Asks about traffic, team skills and special needs first
- Starts with the simplest managed service that fits
- Names App Service as a good default for a web API
- Moves to Container Apps for many small containers or scale to zero
- Says what would make them change the choice later

### Good answer

I start with questions, not with a service. How much traffic comes, and is it steady? Does the app need a special container or network? What does the team already know?

Then I take the simplest managed service that fits. For one normal web API, my default is App Service. The platform looks after the servers, and I get deployment slots, scaling and easy sign-in. The team only looks after the code.

I would choose Container Apps if we have many small services in containers, or if some of them are quiet and can scale to zero.

For example, one internal order API with steady office traffic goes on App Service. I would also write down what can change my mind. If we grow to fifteen services with queues between them, we look at Container Apps again. The app is in a container already, so the move is not very hard.

### Many people say
"AKS, because it's the standard today, and then we're ready for everything." Kubernetes can run this API, no doubt. But a team with one API now also plans cluster upgrades. And the candidate asked nothing about traffic or skills, so they would give the same answer for every application.

### Follow-up

Why not put it in a container on Container Apps from the first day?

### Follow-up answer

It is also a fair choice. If the company already builds containers and has a registry and scanning, I would do it. For a small team with one API, it adds an image to build, patch and scan. App Service gives the same result with less daily work.

## Q2 · When do you say yes to AKS, and when do you stop a team that wants it?

seconds: 120

### Points

- Yes when they need the Kubernetes API, operators or special control
- Yes when many services can share one platform team
- Says AKS still needs people for upgrades, security and node care
- Stops a small team with few services and no Kubernetes skill
- Offers Container Apps as the middle way

### Good answer

I say yes when the team really needs Kubernetes itself. For example, they need custom operators, a service mesh of their choice, special node types such as GPU, or tools that talk to the Kubernetes API. I also say yes when there are many services and a platform team that can run the cluster for everybody.

But managed does not mean no work. Azure runs the control plane. We still plan version upgrades, choose node sizes, set network rules, watch security and repair bad deployments. Somebody must own that every week.

So I stop a team of five people with four APIs and no Kubernetes experience. They would spend their time on the cluster and not on the product.

For them I offer Container Apps. It runs containers, scales on events and can go to zero, and we never touch the cluster below. If they later need the Kubernetes API, the same container images can move to AKS.

### Many people say
"AKS for big systems, Container Apps for small ones." Size is a useful first sign, but it isn't the reason. A big system of simple APIs can run well on Container Apps, and a small one with a special operator can't. It's better to ask who will look after the cluster next year.

### Follow-up

The team says AKS will avoid lock-in to one cloud. Do you agree?

### Follow-up answer

Only partly. The containers and most of the YAML can move. But identity, load balancers, storage, monitoring and the database are still Azure parts. I would ask how likely a move really is. If it is not likely, the team pays for that freedom every week and never uses it.

## Q3 · We must store scanned customer documents, order records, and files that an old application writes to a network drive. Which storage do you use for each one, and why?

seconds: 120

### Points

- Documents go to Blob Storage
- Order records go to a database, not to files
- The old application gets Azure Files as a shared drive
- Uses lifecycle rules to move old documents to cheaper tiers
- Gives access with managed identity, not with account keys

### Good answer

These are three different needs, so I use three different stores.

The scanned documents go to Blob Storage. It is made for large files, it is cheap, and it can hold a very big number of them. I keep only the blob name and the owner in the database.

The order records go to a database, normally Azure SQL. We need transactions, relations and searches, for example all open orders of one customer.

The old application expects a network drive, and we can't change its code now. So I give it Azure Files, which it can mount like a normal shared folder.

For cost, I add lifecycle rules on the blobs. After some months, documents that nobody reads move to a cooler tier. Storage gets cheaper there, but reading costs more.

For access, our apps use a managed identity with a small role. I don't want account keys in configuration, because one key opens the whole account.

### Many people say
"I put everything in Blob Storage, because it's the cheapest." For the scans, this is right. But the old application wants to open a file on a drive, not call a web API. And "all open orders of this customer" is one short query in a database. With files, we'd have to build this search ourselves.

### Follow-up

Can we put the old documents in the archive tier?

### Follow-up answer

Yes, if nobody needs them quickly. An archived blob is offline. We must first bring it back to an online tier, and that can take hours. There is also a minimum storage time. So archive is good for legal copies, but not for a document that support opens during a customer call.

## Q4 · Every night an Azure Function on the Consumption plan reads one large file and imports it. The file has grown, and now the job stops in the middle. What do you do?

seconds: 120

### Points

- Checks logs first to see if it is time or memory
- Knows the Consumption plan has a limit on running time
- Splits the file into small pieces with queue messages
- Makes each piece safe to run two times
- Names another host for truly long work

### Good answer

First I look at the logs. Does it always stop after the same number of minutes, or does the memory go up until it fails? The Consumption plan has a maximum running time of some minutes, so I expect a timeout. I would check the exact limit in the current docs.

For tonight, I can raise the timeout setting if we are still below the maximum, so the business gets its data.

The real repair is to stop doing everything in one run. One function reads the file as a stream and puts a message on a queue for every thousand rows. Another function imports one piece. Many pieces run at the same time, and if one fails, only that piece is tried again.

Because of retries, each piece must be safe to run two times. I use the file name and row number as a unique key.

If the work can't be split, I move it to a Container Apps job or a plan without this short limit.

### Many people say
"I move it to the Premium plan, there it can run longer." This is true, and a good first help. But the file has grown once and will grow again. Azure can also stop a long run, for example during a platform update. The next run then starts from row one, and many rows may be imported twice.

### Follow-up

After the change, the database is very slow at night. Why?

### Follow-up answer

Now many function instances write at the same time, and the database can't keep up. I limit how many pieces run together, with the concurrency and scale-out settings. I also write rows in batches. The queue holds the rest, so nothing is lost. It only takes a little longer.

## Q5 · A developer says, let us move everything to serverless, because we pay only for what we use, so it is always cheaper. Is he right?

seconds: 90

### Points

- Says no, it depends on the shape of the traffic
- Serverless is cheap for quiet or uneven work
- Steady high traffic is often cheaper on reserved capacity
- Mentions cold start when the app scales to zero
- Compares with real numbers before deciding

### Good answer

No, not always. He is right that we pay for use. But that helps only when there are many hours with little use.

For a report that runs ten minutes a day, serverless is a very good fit. A server would wait for the other twenty-three hours, and we would pay for it.

For an API that is busy all day and all night, it is different. We pay for every execution, and the total can be more than a fixed plan. With steady traffic, I can also reserve capacity for a long time and get a lower price.

There is one more cost, and it is time. If the app goes to zero, the next user waits for a cold start. We can keep some instances ready, but then we pay for them all the time.

So I take last month's real traffic, put it in the pricing calculator for both options, and then decide for each service, not for everything.

### Many people say
"Yes, because we pay nothing when nobody uses it." This is a good reason for test systems and night jobs. But it only tells us about the quiet hours. The developer said "everything" and "always", and a good candidate hears these two words. One API that is busy day and night is enough to show the mistake.

### Follow-up

Is there a cost that the pricing calculator does not show?

### Follow-up answer

Yes, people's time. A fixed server needs patching, scaling rules and somebody to look after it. On the other side, a hundred small functions are harder to test and to follow. Also, logs can cost a lot when every small call writes many lines. I add these to the comparison.

## Tips

- Ask two short questions before you name a service. It shows you choose by need.
- Always say one thing you lose with your choice. An answer with no cost sounds like marketing.
- Do not guess limits and prices. Say the idea, then say you would check the current docs.
