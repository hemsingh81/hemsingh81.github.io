---
title: You know Azure. Now the client is on AWS
topic: Architecture
level: Senior
minutes: 25
interviewer: Ritu
role: Cloud engineer
read: why-aws, why-network
summary: The first AWS interview for an Azure person. Find the twin services, follow one request, and see where the twins are not the same.
---

## Intro

Hi, I am Ritu. You have worked with Azure, and our new client uses only AWS. That is no problem for me. I want to see if you can think across the two, and if you know where the names look alike but the behaviour is different.

## Q1 · The client shows you a drawing with four names: Application Load Balancer, ECS on Fargate, SQS and RDS. You have only used Azure. Tell me what you recognise, and where you would be careful.

seconds: 120

### Points

- The load balancer is like Application Gateway, it reads web requests
- ECS on Fargate is close to Container Apps
- SQS is a queue, similar to a Service Bus queue
- RDS runs databases like Azure SQL or PostgreSQL
- Is careful with limits and defaults, they differ

### Good answer

I read it like a sentence. A web request comes in, a container answers, slow work goes into a queue, and the data is in a relational database. I have built this on Azure many times.

The Application Load Balancer is close to Application Gateway. ECS on Fargate runs containers without servers, like Container Apps. SQS is a queue, so I think of Service Bus. RDS is a managed database.

But I am careful with twins. For example, Container Apps can go to zero and wake up with a web request. ECS can run zero copies too, but no web request starts one again. An SQS queue keeps a message for four days, if nobody changes the setting. I must know that before a long weekend.

So my rule is: I trust the idea and I check the numbers. For each service, I'd read the limits and the defaults first, not the marketing page.

I'd also say it openly to the client. "I know the pattern, and I'll verify the details."

### Many people say

"I have no AWS experience, but I learn fast." It is honest, but it hides your strongest point. Your years with queues, databases and networks don't disappear because the names change. Show what you know, and then what you'd check.

### Follow-up

The client is happy: "Then you can simply take your last Azure design and change the names." Do you agree?

### Follow-up answer

For the first drawing, yes. For the building, no. Rights work with roles and policies here, and the network has its own rules for subnets. Some services that are one product in Azure are two on AWS. Key Vault, for example, becomes Secrets Manager for passwords and KMS for keys. So I'd take the reasons of my old design, and choose again for each box.

## Q2 · A travel website runs in Mumbai. Visitors in Australia wait four seconds for each page, with many pictures. One colleague says, "We need Route 53 with latency routing." Another one says, "No, CloudFront." Who is right?

seconds: 120

### Points

- CloudFront keeps pictures near the visitor
- Route 53 only answers where the website is
- With one region, Route 53 has nothing to choose
- CloudFront also makes the start of the connection shorter
- Checks first where the four seconds are lost

### Good answer

Today, the colleague with CloudFront is right.

Route 53 is the address book. It tells the browser where the website is. Latency routing chooses the nearest region. But there is only Mumbai. So the address book can choose between one address and the same address.

CloudFront brings the content nearer. It has places in many countries, also in Australia. The first visitor there waits, and then the pictures stay in this place for the next ones. Even a page that can't be kept gets faster. The secure connection starts with a server near the visitor, and only one request makes the long way.

I'd measure first. If three of four seconds are pictures, CloudFront solves nearly everything. If the time is lost in our own code, both colleagues are wrong.

What do we pay? Traffic and requests at CloudFront, and care about old content. When a picture changes, it needs a new name.

### Many people say

"Both, then we are safe." Most websites do use both, that is true. But the question was who is right today. An interviewer wants to hear that you know the job of each one. One gives an address, and the other one brings the page.

### Follow-up

The company now opens a second copy of the website in Sydney, with its own database for reading. Is the first colleague still wrong?

### Follow-up answer

No, now Route 53 has a choice. Latency routing sends a visitor in Australia to Sydney and a visitor in India to Mumbai. With a health check, it also leaves out a region that is down. CloudFront stays in front for the pictures. The open question is the bookings. If they are written only in Mumbai, this step still makes the long way.

## Q3 · A customer clicks on "my orders". Take me with you on the way through AWS, from the browser to the database. And at each station, tell me if a small internal tool would need it too.

seconds: 150

### Points

- Route 53 gives the address, CloudFront and WAF receive the request
- The load balancer picks a healthy container in a private subnet
- The container checks the user and asks the database
- Personal pages don't come from the cache
- An internal tool needs no CloudFront, but still two zones

### Good answer

The browser asks Route 53 for the address. It gets the address of CloudFront. There the secure connection starts, and WAF checks the request for known attacks. "My orders" is personal, so it doesn't come from the cache. CloudFront sends it on.

Next is the Application Load Balancer. It knows which containers are healthy, in two or three zones, and picks one. The container runs in a private subnet, so nobody can call it from the internet. It checks who the user is, and then it asks the database for this user's orders. The database accepts connections only from the containers.

Now the internal tool. An address in Route 53, yes, maybe a private one. CloudFront, no: the users sit in our own network. WAF, perhaps not at the start. The load balancer, yes, but an internal one. And two zones for the containers, yes, because a tool that is down stops people from working.

So the inner part is the same. Only the outer door changes.

### Many people say

"The request goes to the load balancer, then to the server, then to the database." This isn't wrong, but it has been true for any system for many years. Three facts are missing: where the encryption ends, what is private, and what happens when one station is sick.

### Follow-up

Now twenty business partners will read orders with their own programs. Would you change one station for them?

### Follow-up answer

Yes, the door. For partners, I'd use API Gateway in place of the load balancer. It gives each partner a key and a limit, and it can check the sign-in before our code runs. I note its borders: large files don't fit through, and an answer must come within about half a minute by default. Our own website can keep the load balancer.

## Q4 · Our containers run in a private subnet. They must read files from S3 and call a payment partner on the internet. Both fail with a timeout. A colleague says, "Put them in the public subnet, then it works." What do you do?

seconds: 120

### Points

- The private subnet has no way out to the internet
- Keeps the containers private, nobody should reach them
- A NAT gateway opens the way to the partner
- S3 gets a gateway endpoint and doesn't need the internet
- A timeout is the network, "access denied" would be the role

### Good answer

It would work, if each container also gets a public address. But then our containers stand one step nearer to the internet. I don't want this only to solve a problem with the way out.

A private subnet has no route to the internet. That is its meaning. But "nobody can come in" and "we can call out" are two different wishes. The NAT gateway does exactly this. Our containers can start a call to the payment partner, and the answer comes back. Nobody outside can start one. The partner also sees one fixed address, and partners like that for their firewall.

For S3, I use another way: a gateway endpoint. The traffic stays inside AWS, and it costs nothing extra. If all files went through the NAT gateway, we'd pay for each gigabyte.

I'd also look at the kind of error. A timeout tells me that the network is the problem. If it said "access denied", I'd look at the role of the container.

### Many people say

"For a test, public is fine, we change it later." I have seen many systems where "later" never came. The right way takes maybe half an hour. And a test in the wrong subnet doesn't show if the real one works.

### Follow-up

The payment partner is gone from the project. The containers only read and write S3 now. Do you still need the NAT gateway?

### Follow-up answer

Not for S3, the endpoint is enough. But I check what else leaves the network: loading the container image, writing logs, reading a password. Each of these also needs a way. AWS has private endpoints for them, but they cost money by the hour. So I compare: a few endpoints or one NAT gateway. If only S3 is left, it is clear.

## Q5 · Our database on RDS has the option Multi-AZ, so there is a second copy in another zone. A colleague from the Azure world says, "It does nothing all day, let us run the reports there." What do you tell them?

seconds: 120

### Points

- In a normal Multi-AZ instance, nobody can read the standby
- It waits only for a failure and gets every write at once
- Reports need a read replica, which is a different option
- A read replica is a little behind
- Neither of the two is a backup

### Good answer

It is a logical idea, but the door is locked. With a normal Multi-AZ instance on RDS, the second copy is called standby. It receives every write at the same time, and it takes over when the first zone fails. Until then, nobody can connect to it.

I understand where the idea comes from. In some tiers of Azure SQL, such a copy can be read. And AWS has other forms too, for example a cluster with two copies that are readable. So the word "copy" isn't enough. I ask each time: can I read it, and how old is the data?

For the reports, we need a read replica. It is a separate option with its own price. It gets the data a moment later, and that is fine for reports.

So we have two copies with two jobs. The standby is there for bad days. The replica is there for load. I wouldn't mix them. If the reports fill the only spare copy, it is slow on the day when we need it.

### Many people say

"A copy is a copy, so reading must work." The name in the console doesn't tell you. Many people learn this difference only when the connection fails. It is a common interview question about RDS, because one word hides two very different things.

### Follow-up

The client moves the same data to Aurora. There is one writer and two readers in other zones. Is your answer to the colleague still the same?

### Follow-up answer

No, now the colleague gets their wish. In Aurora, a reader can answer queries, and it can also become the writer after a failure. So the reports can run there. I'd still keep some power free, because on the bad day one of the readers gets the full work. And a wrong delete arrives in all of them, so backups stay.

## Tips

- Say the job of a service first, then its twin on Azure, then one difference.
- For each network box, ask two questions: who can come in, and who can go out?
- "I'd check this default" is a strong sentence. Say which one.
