---
title: Ch 18 · AWS for people who know Azure
track: Why This Service?
date: 2026-12-25
summary: The way of one request through AWS, each important service with its job and its twin on Azure, and the choices that interviewers ask for, such as EC2 or ECS or Lambda, SQS or SNS or EventBridge.
---

You know Azure, and the interviewer asks about AWS. You don't need to start from zero. Most services have a twin, and the reasons for a choice are the same. After this page, you can follow one request through AWS and defend each choice with a number.

## Learning objectives

After reading this page, you'll be able to:

- Draw the way of one request through AWS and explain each box
- Name the twin on Azure for the 25 AWS services that interviewers ask about
- Choose between EC2, ECS, EKS and Lambda with numbers
- Choose between SQS, SNS, EventBridge and Kinesis
- Connect private networks, other regions and your own data centre
- Answer any "how would you design..." question in 8 steps

## In short

**The choice in one sentence:** for a normal web application on AWS, start with CloudFront, an Application Load Balancer, ECS on Fargate, Aurora or RDS, S3 and SQS, spread over at least two Availability Zones.

**Not when:** short jobs that start from an event fit Lambda better. A team that already lives with Kubernetes takes EKS. Software that needs its own operating system settings takes EC2.

AWS and Azure solve the same problems with different borders between services. For example, Azure Service Bus has queues and topics in one product. AWS splits them into SQS and SNS. If you know the problem, you can find the service. If you only know the name, one "why?" is enough to stop you.

## The story

Rohan's interview invitation arrives on Monday morning. Rohan reads it twice.

"It says AWS," says Rohan. "I've worked on Azure for three years. Should I cancel?"

"No," says Kavita. "Tell me how a customer opens our shop on Azure."

"DNS. Then Front Door with the firewall rules. Then the app. Then the SQL database. Photos come from Blob Storage."

"Good. Now say it again, but every word is AWS."

Rohan goes to the whiteboard. "Route 53. CloudFront with WAF. A load balancer. The app runs on... EC2?"

"Why EC2?" asks Kavita.

"It's the one I know."

"That's honest, but it isn't a reason. Our festival sale has 6,000 requests a second for 20 minutes. Who starts the servers? Who patches them on Sunday night?"

Rohan crosses out EC2 and writes Lambda. "No servers. So nobody patches anything."

"Better," says Kavita. "One request takes 200 milliseconds. How many copies of your function run at the same time?"

Rohan calculates. "6,000 times 0.2. That's 1,200."

"And a normal AWS account allows 1,000 at first," says Kavita. "So, some customers get an error in the best 20 minutes of the year."

Rohan looks at the board. There are now two crossed-out words.

"So why not ECS?" asks Kavita. "And if ECS, why not EKS? You have three weeks. Start with the reasons, the names come later."

## What it is

**AWS** (Amazon Web Services) is a public cloud, like Azure. You rent computers, storage, databases and networks, and you pay for what you use or reserve.

Think of two supermarkets. Both sell rice, milk and soap, but the shelves have other names. You learn a new shop in a day, because you know what you want to cook. The comparison stops here: two services with a similar name can have different limits. So check the numbers, not only the name.

This diagram shows the layers of a normal application, with the Azure name you know.

```mermaid
flowchart TB
  U["Customer"] --> D["Route 53<br/>Azure DNS"]
  U --> C["CloudFront and WAF<br/>Front Door and WAF"]
  C --> L["Application Load Balancer<br/>Application Gateway"]
  L --> E["ECS on Fargate<br/>Container Apps"]
  E --> R["Aurora or RDS<br/>Azure SQL, PostgreSQL"]
  E --> K["ElastiCache<br/>Azure Managed Redis"]
  E --> Q["SQS<br/>Service Bus queue"]
  Q --> W["Lambda workers<br/>Functions"]
  W --> S["S3<br/>Blob Storage"]
  C --> S
```

Four words are the base for everything:

- A **Region** is a place such as Mumbai with several groups of data centres.
- An **Availability Zone** (AZ) is one of these groups, with its own power and network.
- A **VPC** (Virtual Private Cloud) is your own private network in one Region, like a VNet.
- A **subnet** is a part of the VPC. On AWS it lives in exactly one zone. On Azure, it covers all zones of the region.

## Words you need

These words come back in almost every AWS question.

| Word | Simple meaning |
|---|---|
| Internet gateway | The door between a VPC and the internet |
| Public subnet | A subnet with a route to the internet gateway |
| Private subnet | A subnet without that route |
| NAT gateway | Lets private servers call out, but nobody can call in |
| Security group | A firewall around one resource. It has only allow rules |
| Network ACL | A list of allow and deny rules around a subnet |
| IAM role | A set of permissions that a person or program takes for a short time |
| Task | One running copy of your containers in ECS |
| Fargate | Runs containers, and AWS owns the servers below |
| Target group | The list of servers or tasks behind a load balancer |
| Auto Scaling | Adds and removes servers or tasks by a rule |
| Multi-AZ | The same thing runs in two or more zones |
| Pre-signed URL | A link that allows one upload or download for a short time |

## The parts and settings

These settings decide if a normal application on AWS is safe and stays up. Limits are as of December 2026, and AWS changes them often.

| Setting | What it does | What I'd choose for Mango Basket, and why |
|---|---|---|
| Region | Where data and servers live | Mumbai, near the customers |
| Number of zones | How many zones can fail | 3 zones, so losing one costs only a third of the servers |
| Subnets | What can be reached from outside | Load balancer public or behind CloudFront. App and database private |
| Health check on the load balancer | Finds sick servers. Default: every 30 seconds, 2 failures | Every 10 seconds, 2 failures. A sick task leaves after about 20 seconds |
| Auto Scaling rule | Keeps one number near a target | Requests per task, with a higher minimum before the sale |
| Task role | What the app may do | Read and write one bucket, one queue, one secret |
| Database Multi-AZ | A standby copy in another zone | On. It protects, but it isn't a backup |
| S3 versioning and block public access | Keeps old versions, stops open buckets | Both on |
| Log retention | How long CloudWatch keeps logs | 30 days. Older logs go to S3 |

## The screens you should know

These pictures show where you find the most important settings.

<!-- shots:start -->

**Amazon VPC.** This form makes a private network with its subnets, routes and gateways.

<img src="shots/aws-vpc-create.svg" width="760" height="1026" loading="lazy" alt="Amazon VPC: This form makes a private network with its subnets, routes and gateways.">

- **Number of Availability Zones (AZs)**: two zones keep the app running.
- **Number of private subnets**: databases and app servers stay hidden there.
- **NAT gateways**: private servers reach the internet, but nobody reaches in.
- **VPC endpoints**: traffic to Amazon S3 does not use the internet.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/vpc/latest/userguide/create-vpc.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon VPC.** This form makes a firewall group and says which traffic may come in.

<img src="shots/aws-security-group-rule.svg" width="760" height="900" loading="lazy" alt="Amazon VPC: This form makes a firewall group and says which traffic may come in.">

- **Type**: choose the kind of traffic that the rule allows.
- **Port range**: open only the ports that the app needs.
- **Source**: Anywhere-IPv4 lets the whole internet connect, so be careful.
- **VPC**: a security group works only inside one VPC.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/vpc/latest/userguide/working-with-security-group-rules.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon EC2.** This form starts a virtual server.

<img src="shots/aws-ec2-launch.svg" width="760" height="1044" loading="lazy" alt="Amazon EC2: This form starts a virtual server.">

- **Instance type**: choose CPU and memory to match the work.
- **Subnet**: it decides the zone and public or private access.
- **IAM instance profile**: the server needs no stored access keys.
- **Firewall (security groups)**: controls which traffic reaches the server.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-launch-parameters.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon EC2 Auto Scaling.** This form keeps the right number of servers running and adds more under load.

<img src="shots/aws-asg-create.svg" width="760" height="978" loading="lazy" alt="Amazon EC2 Auto Scaling: This form keeps the right number of servers running and adds more under load.">

- **Availability Zones and subnets**: servers spread out and survive zone failure.
- **Min desired capacity**: this many servers always stay ready.
- **Max desired capacity**: a safety limit for growth and cost.
- **Target value**: the group adds or removes servers to hold it.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/autoscaling/ec2/userguide/create-asg-launch-template.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Elastic Load Balancing.** This form makes one front door that shares web requests between healthy targets.

<img src="shots/aws-alb-create.svg" width="760" height="1088" loading="lazy" alt="Elastic Load Balancing: This form makes one front door that shares web requests between healthy targets.">

- **Scheme**: public website or a private internal service.
- **Availability Zones and subnets**: traffic still flows if one zone fails.
- **Health check path**: unhealthy targets stop receiving requests.
- **Choose a target type**: servers, IP addresses or a Lambda function.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/elasticloadbalancing/latest/application/create-application-load-balancer.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## The way of one request through AWS

A customer types the address of the shop. This is what happens, step by step.

```mermaid
sequenceDiagram
  participant U as Customer
  participant R as Route 53
  participant C as CloudFront and WAF
  participant A as Load balancer
  participant T as ECS task
  participant D as Aurora
  U->>R: Where is the shop?
  R-->>U: Address of a CloudFront edge
  U->>C: HTTPS request
  C->>C: Check rules, look in the cache
  C->>A: Only if not in the cache
  A->>T: To a healthy task in any zone
  T->>D: Query over a private address
  D-->>T: Rows
  T-->>U: Answer, back the same way
```

1. **Route 53** is the DNS service. It turns the name into an address. It doesn't carry the request itself.
2. **CloudFront** is the CDN (a network of servers near the users). It answers from its cache when it can.
3. **AWS WAF** checks the web request against rules, for example against SQL injection.
4. The **Application Load Balancer** (ALB) picks a healthy target and can choose by path, such as `/api`.
5. The **ECS task** runs your .NET code in a private subnet.
6. **Aurora** or RDS holds the orders. Only the security group of the app may connect.

What if the page needs a photo? Then CloudFront reads it from **S3**, and your code isn't used at all.

## Every service with its job and its twin

Learn the second column first. It's the question that leads to the service.

| AWS service | Problem it solves | Why not, or watch out | Twin on Azure |
|---|---|---|---|
| Route 53 | Names, and sending users to a healthy region | Devices keep old answers for a while | Azure DNS, Traffic Manager |
| CloudFront | Far users wait too long | Personal pages can't be cached | Front Door |
| AWS WAF | Bad web requests | Doesn't repair unsafe code | Azure WAF |
| AWS Shield | Floods of traffic (DDoS) | The free level covers the basics only | DDoS Protection |
| ALB | HTTP to many servers | Only HTTP and gRPC | Application Gateway |
| NLB | TCP and UDP, fixed IP addresses | Can't route by URL path | Load Balancer |
| API Gateway | Keys, limits and login checks for APIs | 10 MB body, 29 seconds by default | API Management |
| EC2 | A full server of your own | You patch it | Virtual Machines |
| ECS with Fargate | Containers without servers | No GPU | Container Apps |
| EKS | Managed Kubernetes | Upgrades and add-ons are work | AKS |
| Lambda | Short code after an event | 30 minutes at most in the normal model | Functions |
| Elastic Beanstalk | Deploy a web app, AWS builds the parts | The servers are still in your account | App Service |
| S3 | Files, photos, backups | You can't change a part of a file | Blob Storage |
| EBS | Disk for one server | Normally one zone | Managed Disks |
| EFS | Folder shared by many servers | Linux and NFS, not Windows | Azure Files |
| RDS, Aurora | SQL databases | One primary takes the writes | Azure SQL, Azure Database for PostgreSQL |
| DynamoDB | Fast access by key, any size | No joins | Cosmos DB |
| ElastiCache | The same reads again and again | Data can be old | Azure Managed Redis |
| SQS | Work that can wait | One message for one worker group | Service Bus queue |
| SNS | One message for many receivers | A normal topic doesn't store messages | Service Bus topic, Event Grid |
| EventBridge | Route events by their content | Lower default rate than SQS | Event Grid |
| Kinesis, MSK | Streams of events, read again later | You plan shards or partitions | Event Hubs |
| IAM | Who may do what | Too wide roles | Entra ID and Azure RBAC |
| KMS | Keys for encryption | Not a place for passwords | Key Vault keys |
| Secrets Manager | Passwords, with rotation | You pay for each secret | Key Vault secrets |
| CloudWatch | Metrics, logs, alarms | Tells what, not who | Azure Monitor |
| CloudTrail | Who changed what | Object reads are off by default | Activity Log |
| GuardDuty | Suspicious activity | Finds it, doesn't block it | Defender for Cloud |

The full table with 45 rows is in [the duels](#why-cheatsheet).

## Why this one, and not that one

This table compares the four homes for your code. Numbers are from AWS pages, December 2026.

| | EC2 | ECS on Fargate | EKS | Lambda |
|---|---|---|---|---|
| Unit | Server | Task | Pod | Function |
| Largest size | Many server types | 32 vCPU, 244 GiB | As the nodes | 10,240 MB memory, about 6 vCPU |
| Time limit | None | None | None | 30 minutes. 15 in older texts |
| Scales by | Auto Scaling group | Number of tasks | Pods, then nodes | Each request or batch |
| Speed of scaling | Minutes | Up to 500 tasks in under a minute per service | Pod fast, node slower | 1,000 new copies every 10 seconds per function |
| Scale to zero | You build it | Yes, set to 0. No automatic start by a web request | With add-ons | Yes, built in |
| GPU | Yes | No | Yes, on nodes | No |
| Who patches the system | You | AWS | Shared. AWS with Auto Mode | AWS |
| You pay for | Server time | vCPU and memory per second | Cluster per hour plus compute | Requests and run time |

The Lambda column shows the normal model, where one copy handles one request at a time. AWS now has two more:

- **Lambda Managed Instances** run on EC2 servers that AWS looks after. They offer GPUs and up to 90 minutes for work that nobody waits for.
- **Lambda Web Functions** started in October 2026. One copy answers many requests. But they run Node.js and Python, not .NET, and Mumbai wasn't among the first five Regions.

### EC2 or ECS or Lambda?

**For the Mango Basket shop API: ECS on Fargate.** The API runs all day, so "pay only per request" isn't a big win. At 6,000 requests a second and 0.2 seconds each, Lambda needs about 1,200 copies. The default limit is 1,000 per account and Region, and new accounts start lower. You can raise it, but one Fargate task also handles many requests at once.

**For "make a small photo after each upload": Lambda.** The job takes 2 seconds and starts from an S3 event. Between uploads, you pay nothing for compute.

**For an old Windows program with its own driver: EC2.** Nothing else gives you the whole operating system.

What you pay in work: on EC2 you patch and build images. With Lambda you watch concurrency, cold starts and database connections. A cold start (the first start of a copy) takes from under 100 milliseconds to over 1 second. .NET is often in the slower group.

**I'd change my mind when** the API is quiet most of the day. Then Lambda is cheaper than tasks that wait. More on this in [Azure Functions](#why-functions).

### ECS or EKS?

**For Mango Basket: ECS.** Two platform engineers and no night shift are the deciding fact. ECS has no cluster version to upgrade. Kubernetes has about three small releases a year, and old versions run out of support.

EKS gives the open Kubernetes API, its tools and the same way of working on other clouds. You pay for that with a fee per cluster and with knowledge.

**I'd change my mind when** we have many teams, need Kubernetes operators, or run the same platform on two clouds. See [Kubernetes](#why-kubernetes).

### Fargate or EC2 under ECS?

**Fargate first.** AWS patches the servers, and each task gets its own network address. EC2 below ECS makes sense for GPU, for special server types, or for steady full load.

**I'd change my mind when** the servers are more than half full all day and somebody has time to look after them. ECS Managed Instances is the middle way: real EC2 types, but AWS patches them.

### S3 or EBS or EFS?

- **S3** stores objects over HTTPS. It's designed for 99.999999999% durability. The standard class keeps the data in at least three zones. One object can have up to 48.8 TiB.
- **EBS** is a disk for a server. A normal volume and its server must be in the same zone.
- **EFS** is a shared folder. Many Linux servers in several zones open the same files.

**For 180,000 invoice PDFs a day: S3.** With a server disk, the files die with the server, and the second server can't see them. S3 has no size to plan. Old PDFs move to a cheaper class by a lifecycle rule.

**I'd change my mind when** an old program can only write to a folder path. Then I'd take EFS, or FSx for Windows. More in [Storage](#why-storage).

### RDS or Aurora or DynamoDB?

**For orders and payments: a relational database.** One order touches order, stock and payment rows in one transaction. Finance also needs joins.

| | RDS | Aurora | DynamoDB |
|---|---|---|---|
| Engines | SQL Server, PostgreSQL, MySQL, Oracle, others | PostgreSQL and MySQL compatible | Own API |
| Read copies | Up to 15 | Up to 15, delay usually well under 100 ms | Not needed |
| Failover to another zone | Typically 60 to 120 seconds | Usually under 60 seconds with a replica | You don't see it |
| Read routing | Your app picks the replica | One reader endpoint | Automatic |
| Limit to remember | One primary for writes | One primary for writes | 400 KB per item. 1,000 writes of 1 KB a second per partition |

Aurora is my first look for PostgreSQL. RDS is right when we need SQL Server.

**For the shopping cart: DynamoDB.** The app always asks with the customer ID, and the item is small.

**I'd change my mind when** we can't list the queries before we build. DynamoDB needs them first. See [Cosmos DB](#why-cosmos) and [SQL or NoSQL](#why-sql).

### SQS or SNS or EventBridge or Kinesis?

Ask one question: what happens to the message if nobody is listening right now?

| | SQS | SNS | EventBridge | Kinesis |
|---|---|---|---|---|
| Idea | Queue, workers pull | Push to all subscribers | Route by rules | Stream, read by position |
| Keeps data | 4 days, up to 14 | No. A FIFO topic can have an archive | New bus: 1 to 365 days. Classic: only with an archive | 24 hours, up to 365 days |
| Order | FIFO queue | FIFO topic | New bus: inside an event group. Classic: no | Inside a shard |
| Largest message | 1 MiB | 256 KiB, can be set to 1 MiB | 1 MB for a whole request | 10 MiB |
| Read again | No | Only from the archive of a FIFO topic | New bus: yes. Classic: from the archive | Yes |
| Twin | Service Bus queue | Service Bus topic | Event Grid | Event Hubs |

"New bus" is the Custom Event Bus that AWS relaunched in September 2026. The older one is now called "Classic", and both stay available. The new bus isn't in every Region yet, but Mumbai has it. Many interviewers still mean the classic bus, so say which one you mean.

- **Order work for the pickers: SQS.** Each job must be done once by one worker, and it may wait.
- **"Order placed" for six receivers: SNS with one SQS queue per receiver.** This is called fan-out. If the invoice service is down, only its own queue grows.
- **"React to S3, partners and our own events by content": EventBridge.** It has many AWS sources and rules on the content.
- **1,800 rider positions a second: Kinesis.** Many events, in order for each rider, and readable again.

**I'd change my mind when** six receivers become sixty and each needs other filters. Then EventBridge is easier to manage than many SNS filters. The same choice on Azure is in [messaging](#why-messaging) and [events](#why-events).

### Why a queue between SNS and each system

SNS can post a message straight to a web address. That's easy, but the receiver must be up to take it. SNS tries again when a call fails, but only for a limited time: at most about an hour for a web address. A system that's down for a night misses the message. Longer retries aren't the answer, because the sender shouldn't have to wait for each receiver's repairs.

Put an **SQS queue** between SNS and each system. Think of a parcel locker: the driver drops the parcel, and you collect it when you're home. A ticket sale can go to the email system, the gate system and accounting. If the gate system is down, only its queue grows.

Then set up the queues with care:

- **How long a message waits.** The default is four days, the most is fourteen.
- **A dead-letter queue** for messages that fail several times, with an alarm on it.
- **Safe repeats.** A message can arrive twice, so each system checks the order number first.
- **An alarm on the age** of the oldest message, so you hear about a stopped reader early.

Messages lost before this change don't come back by themselves. Send them again from your own database. To prove the design, stop one reader in a test, send orders, start it again and count.

### ALB or API Gateway or NLB?

**For our own app and website: ALB.** It balances HTTP over tasks and zones, and it checks their health.

**For partners who call our API: API Gateway.** It adds API keys, usage plans, limits per client and a login check before your code. Remember its borders: 10,000 requests a second per account and Region by default, 10 MB body, 29 seconds for an answer.

**For TCP or a fixed IP address: NLB.** It works on layer 4 and can handle millions of requests a second.

**I'd change my mind when** partners upload big files. Then API Gateway only gives out a pre-signed URL, and the file goes directly to S3.

### Route 53 or CloudFront?

They aren't rivals. Route 53 answers "where is it?". CloudFront brings the content. A slow page for far users is a CloudFront question. A failed region is a Route 53 question. Most systems use both.

### VPC Peering or Transit Gateway?

**Peering for two or three VPCs.** It's a direct link between two networks, also between Regions. But it isn't transitive. If A knows B, and B knows C, then A still can't reach C.

Count the links: 4 VPCs need 6, and 10 VPCs need 45. The formula is n × (n − 1) ÷ 2.

**Transit Gateway for many.** It's a central router with up to 5,000 attachments by default. You pay for each attachment and for the data. For other Regions, you connect two transit gateways.

**I'd change my mind when** only one API must be reachable. Then AWS PrivateLink shares this one service, and no networks are joined.

### Site-to-Site VPN or Direct Connect?

| | Site-to-Site VPN | Direct Connect |
|---|---|---|
| Way | Internet, in an encrypted tunnel | Dedicated line |
| Speed | 1.25 Gbps per standard tunnel, 5 Gbps for a large one | Chosen when you order the line |
| Encrypted | Yes | Not by default |
| Start | Fast | Slow, a provider must build it |
| Twin | VPN Gateway | ExpressRoute |

**I'd start with VPN and change my mind when** the delay must be steady or terabytes move every day. Keep the VPN as a spare way. If data must be encrypted on Direct Connect, run the VPN over it or use MACsec.

### Secrets Manager or Parameter Store?

**Database password: Secrets Manager.** It can change the password by itself, and it holds up to 64 KB. **Normal settings, such as a page size: Parameter Store.** Standard values up to 4 KB cost nothing extra. It can also hold encrypted values, but it doesn't rotate them.

> **Mini-challenge:** the festival sale has 6,000 requests a second. Somebody makes the code faster, and one request takes 0.1 seconds in place of 0.2. Does Lambda now fit into the default limit of 1,000?

<details><summary>Answer</summary>

6,000 × 0.1 = 600 copies. Yes, on average it fits. But the limit is shared by all functions in the account and Region. So check what else runs, ask for a higher limit, and load test before the sale.

</details>

## Design any system on AWS in 8 steps

When you hear "how would you design...", go through these steps aloud. Say the reason in each step.

1. **How does the user reach it?** Route 53, CloudFront, WAF, then ALB or API Gateway.
2. **Where does the code run?** Lambda for short jobs, ECS for containers, EKS for Kubernetes, EC2 for full control.
3. **Where is the data?** Ask what type it is. Rows with relations: Aurora or RDS. Access by key: DynamoDB. Files: S3. Repeated reads: ElastiCache.
4. **Must the user wait for the answer?** Yes: a direct call. No: SQS. Many receivers: SNS or EventBridge.
5. **How does it scale?** Stateless tasks, Auto Scaling, cache, queue. The database is usually the hard part.
6. **What if something fails?** Several zones, health checks, timeouts, retries, dead-letter queue, backups.
7. **How do I secure it?** Roles, private subnets, security groups, WAF, encryption, secrets.
8. **How do I see problems?** CloudWatch for health, CloudTrail for changes, GuardDuty for threats.

> **Mini-challenge:** use the 8 steps for "users upload PDFs, and we send them back as Excel files". Which steps change most?

<details><summary>Answer</summary>

Step 1: the app gives a pre-signed URL, and the browser uploads directly to S3. Step 4: the user doesn't wait. S3 sends an event to SQS, and a worker reads the queue. Step 2: Lambda if one file needs less than 30 minutes, else a Fargate task. The result goes to a second bucket, because the same bucket can start an endless loop.

</details>

## When it breaks

| What if... | Look first | Do first | Lasting repair |
|---|---|---|---|
| One server or task is unhealthy? | Target health on the ALB | Nothing. The ALB stops sending traffic to it | Health check on a real path. ECS or Auto Scaling replaces it |
| One Availability Zone fails? | AWS Health Dashboard, errors by zone | Check that the other zones have enough capacity | 3 zones, Multi-AZ database, enough spare tasks |
| The whole Region fails? | Route 53 health checks, copy delay of the database | Decide on failover, promote the second database | Second Region that you tested. See [Staying up](#why-recovery) |
| Lambda is throttled? | Metrics Throttles and ConcurrentExecutions | Raise the limit, slow down the source | SQS in front, maximum concurrency, reserved concurrency |
| The queue grows? | Age of the oldest message | Add workers, if the database can take it | Scale on backlog per worker, dead-letter queue |
| The database is busy, but traffic is normal? | Slow queries, locks, connections, a new release | Stop the worst query, roll back | Index, cache, read replica |
| A private server can't reach the internet? | Route table of the private subnet | Add a route to the NAT gateway | Regional NAT gateway, and endpoints for S3 |
| Somebody deleted a bucket? | CloudTrail event history, `DeleteBucket` | Restore from the copy. AWS can't bring the bucket back | Fewer rights, versioning, copy in a second account |

## Questions they really ask

### The network and the way in

**What makes a subnet public or private?**

<details><summary>Answer</summary>

Only the route table. A public subnet has a route to the internet gateway. A private subnet hasn't. The name doesn't matter. In our design, only load balancers and NAT gateways are public. Tasks and databases are private.

</details>

**How does an application in a private subnet access the internet?**

<details><summary>Answer</summary>

Through a NAT gateway. The private subnet sends its outgoing traffic to the NAT gateway, and from there it goes to the internet gateway. Answers come back, but nobody outside can start a connection.

A zonal NAT gateway lives in one zone, so you need one per zone. A regional NAT gateway covers the zones by itself. For S3, use a gateway endpoint. It has no extra charge, and the traffic doesn't pass the NAT gateway.

</details>

**Security group or network ACL: what is the difference?**

<details><summary>Answer</summary>

A security group protects one resource. It's stateful, so the answer to an allowed request is allowed too. It has only allow rules. A network ACL protects a subnet. It's stateless, so you write rules for both directions. It can also deny. I do the daily work with security groups. A network ACL is an extra fence, for example to block an address range.

</details>

**How do two private VPCs communicate, in the same Region or in different Regions?**

<details><summary>Answer</summary>

For a few VPCs, VPC Peering, also between Regions. For many, a Transit Gateway in each Region, with peering between the gateways. In both cases you add routes on both sides and open the security groups. The address ranges must not overlap. If the services only need an API call, plain HTTPS or a queue is enough. Then you don't join networks at all.

</details>

**Our application runs in AWS, but the database is on-premises. How do you connect them?**

<details><summary>Answer</summary>

The app runs in private subnets. A Site-to-Site VPN or Direct Connect links the VPC with the data centre. Then I set routes on both sides and open only the database port for the app's addresses. My real worry is delay. 20 queries for one page at 30 milliseconds each are 600 milliseconds. So I'd make fewer calls, cache, or copy the data to AWS.

</details>

**Users in India are slow, but users in the US are fine. What do you check?**

<details><summary>Answer</summary>

First, where the time goes: DNS, connection, first byte or download. Then where the origin is. If it's in the US, each request that isn't cached crosses the world. Check the CloudFront hit rate for India and the cache headers. Quick help: cache more and use fewer round trips. Lasting help: a read copy or a second Region in Mumbai with latency routing in Route 53.

</details>

**Which AWS service provides DNS?**
<details><summary>Answer</summary>

Amazon Route 53; on Azure it's Azure DNS. It turns a name into an address, and its health checks can send users to a healthy Region. Remember: it only answers "where is it?", the request itself never passes through it.

</details>

**Which AWS service provides a CDN?**
<details><summary>Answer</summary>

Amazon CloudFront; on Azure it's Front Door. It keeps copies of pictures, scripts and pages near the users, so far users don't wait. Remember: personal pages shouldn't go into a shared cache.

</details>

**Which AWS service provides a WAF?**
<details><summary>Answer</summary>

AWS WAF; on Azure it's Azure WAF. It checks web requests against rules, for example for SQL injection or too many calls. Remember: you attach it to CloudFront, an Application Load Balancer or an API Gateway REST API.

</details>

**Which AWS service provides load balancing?**
<details><summary>Answer</summary>

Elastic Load Balancing; on Azure it's Application Gateway and Azure Load Balancer. Take the Application Load Balancer for HTTP, because it routes by path or host. Take the Network Load Balancer for TCP, UDP or a fixed IP address.

</details>

**Which AWS service provides API management?**
<details><summary>Answer</summary>

Amazon API Gateway; on Azure it's API Management. It checks logins, limits calls and gives each customer a usage plan with an API key. Remember: usage plans and keys belong to REST APIs, and HTTP APIs don't have them.

</details>

**Which AWS service provides private networking?**
<details><summary>Answer</summary>

Amazon VPC, your own private network; on Azure it's a virtual network. Apps and databases sit in private subnets without a route to the internet gateway. Remember: VPC endpoints and PrivateLink reach AWS services without the internet.

</details>

**Why use an Application Load Balancer on AWS?**
<details><summary>Answer</summary>

I use it to spread HTTP requests over many servers or containers and to send traffic only to healthy ones. It works on layer 7, so it can also choose the target by path or host name.

For example, `/api` goes to the API containers, and `/images` goes to another group. The targets can be EC2 servers, IP addresses or a Lambda function. It runs in several Availability Zones, so the address still works when one zone fails. It also ends the HTTPS connection, so the certificate lives in one place.

The limit: it's for HTTP and gRPC only. For plain TCP, UDP or a fixed IP address, I take a Network Load Balancer. On Azure, the twin is Application Gateway.

</details>

**How does a service communicate with other services on AWS?**
<details><summary>Answer</summary>

If the caller needs the answer now, it makes a direct call over HTTPS or gRPC. If the work can wait, it sends a message through SQS, SNS or EventBridge.

A direct call is simple, but both services must be up at the same time. So I set a short timeout, retry only safe calls and stop calling a sick service. A message makes the two sides independent. If the receiver is down, the message waits in its queue.

What decides is one question: must the user wait for this result? A price check is a direct call. An invoice or an email is a message. The price of messages: they can arrive twice, so the receiver must handle a repeat safely.

</details>

**How do you secure CloudFront?**

<details><summary>Answer</summary>

HTTPS only, and WAF on the distribution. Then close the back door. An S3 bucket stays private and accepts only this distribution, through origin access control (OAC). A load balancer can stay in a private subnet, with a CloudFront VPC origin. Otherwise attackers go around WAF and call the origin directly. For paid content, use signed URLs or signed cookies.

</details>

**What does an ALB health check do, and what does a Route 53 health check do?**

<details><summary>Answer</summary>

The ALB checks each target and decides which server gets the next request. By default it asks every 30 seconds. Route 53 checks an endpoint from many places in the world, every 30 or 10 seconds. It decides which address the DNS answer contains. So the ALB helps inside a Region, and Route 53 helps between Regions. CloudWatch only measures. It doesn't move traffic.

</details>

### Compute and scale

**How do you make an AWS application highly available with a Multi-AZ design?**

<details><summary>Answer</summary>

No single part may live in only one zone. The ALB uses three zones, and tasks run in all of them. Tasks keep no user data in memory, so any task can answer. The database has a standby or replica in another zone. S3 and SQS cover several zones by themselves. Keep enough capacity: with 9 tasks in 3 zones, 6 must carry the load. Then switch one zone off in a test.

</details>

**What happens if an AWS Availability Zone goes down?**
<details><summary>Answer</summary>

The load balancer stops sending requests to the failed zone, and the healthy zones take the traffic. A Multi-AZ database switches to its standby in another zone, usually within one or two minutes.

This works only if I prepared it. The tasks already run in at least two zones, better three, and they keep no user data in memory. Then Auto Scaling starts new tasks in the zones that are left. S3 and SQS cover several zones by themselves.

The limit is spare capacity. If three zones run at 90%, the other two can't carry the load of the third. So I plan enough reserve, and I switch one zone off in a test.

*Also asked as: "What happens when an entire Availability Zone goes down?" · "What if one Availability Zone goes down?" · "What happens if an Availability Zone fails?"*

</details>

**What if an entire AWS Region goes down?**
<details><summary>Answer</summary>

Only a second Region helps, with a copy of the app and the data. Route 53 health checks see the failure, and DNS sends the users to the second Region.

The data is the hard part. S3 can copy files to another Region, Aurora has a global database, and DynamoDB has global tables. These copies are normally a little behind, so the last changes can be lost. Then I promote the second database.

Two numbers decide how much I build. RTO says how fast we must be back, and RPO says how much data we may lose. If hours are fine, backups in a second Region are enough. If minutes are needed, a small copy always runs there.

*Also asked as: "What if the entire region goes down on AWS?"*

</details>

**In a system design, what happens when something fails?**
<details><summary>Answer</summary>

Each part has a second copy, and health checks take the sick one out. Calls have a timeout, and work that can wait stays in a queue until the receiver is back.

I go through the design box by box and ask what the user sees if this box is gone. A server: the load balancer uses the others. A zone: the other zones take over, and the database fails over. A slow partner: a timeout, a few retries with growing pauses, then a circuit breaker. A bad message: it goes to a dead-letter queue.

Copies don't help against a wrong delete, because the delete is copied too. For that, I need backups and a restore that somebody has tested.

*Also asked as: "Step 6: what happens when something fails?" · "What happens when something fails?"*

</details>

**How does AWS Auto Scaling work?**

<details><summary>Answer</summary>

You set a minimum, a maximum and a target, for example 50% CPU or 1,000 requests per target. CloudWatch measures. If the value is above the target, Auto Scaling adds servers or tasks. If it's below, it removes some, more slowly. It also replaces sick servers. It needs minutes, so a sudden sale needs a planned minimum. For workers, scale on the queue length, not on CPU.

</details>

**Which AWS service automatically scales EC2?**
<details><summary>Answer</summary>

Amazon EC2 Auto Scaling; on Azure it's Virtual Machine Scale Sets. An Auto Scaling group has a minimum, a maximum and a target, such as 50% CPU. Remember: a new server needs minutes, so scale before a known peak.

</details>

**How do you design a highly scalable application on AWS?**
<details><summary>Answer</summary>

I keep the app stateless, so Auto Scaling can add copies behind a load balancer. Then I take work away from the database with a cache, a queue and read replicas.

The steps follow the request. CloudFront answers pictures and scripts near the user. An Application Load Balancer spreads the rest over ECS tasks in three zones. Sessions live in ElastiCache or DynamoDB, not in the memory of a task. Repeated reads come from ElastiCache. Slow work goes to SQS, and workers scale with the queue.

The limit is nearly always the database, because one primary takes all writes. So I check its connections and slow queries first, and a load test shows which part stops first.

*Also asked as: "How would you design an AWS application that is highly scalable?"*

</details>

**Traffic jumps from 1,000 to 100,000 requests a minute. What would you do?**

<details><summary>Answer</summary>

First calculate: that's from about 17 to 1,667 requests a second. CloudFront takes the static part. The ALB and Auto Scaling add tasks. Slow work goes to SQS, so the user gets an answer fast. The database needs a connection pool, a cache and read replicas. For the first minutes, rate limits protect us until new tasks run. If we know the date, we scale before it.

</details>

**When do you use Lambda instead of EC2?**

<details><summary>Answer</summary>

When the work is short, starts from an event and comes irregularly. For example, a file arrives in S3, and Lambda makes a preview. One run may take up to 30 minutes, with up to 10,240 MB of memory. Many people still say 15 minutes, because that was the limit for years. For work all day, open connections or special software, I take containers or EC2.

</details>

**EC2 vs ECS vs Lambda: which one do you choose?**
<details><summary>Answer</summary>

EC2 is a full virtual server, ECS runs containers, and Lambda runs short code after an event. I start with ECS on Fargate for an API that is busy all day, and with Lambda for short jobs.

EC2 is right when the software needs its own operating system settings, a driver or a special server type. But I patch it myself. ECS on Fargate has no servers for me to patch and no time limit. Lambda starts by itself, scales to zero and suits traffic that comes and goes.

What decides is the shape of the load. Steady load fits containers, and rare or short work fits Lambda. The limit to remember: a normal Lambda run ends after 30 minutes at most.

*Also asked as: "EC2 vs ECS vs Lambda?"*

</details>

**ECS Fargate vs EC2: what is the difference?**
<details><summary>Answer</summary>

With Fargate, AWS runs and patches the servers below my containers. With EC2, I own the servers, so I have more control, but also more work.

I start with Fargate. I only say how much CPU and memory a task needs, and I pay while it runs. A small team doesn't lose time with server images and updates.

I take EC2 when a container needs a GPU, a special server type or its own system settings. It can also be cheaper for a high load that never stops, if the servers are well filled. A half-empty server costs the same as a full one. The middle way is ECS Managed Instances: EC2 types, but AWS patches them.

*Also asked as: "ECS Fargate vs EC2?" · "Fargate or EC2 for containers?"*

</details>

**Which AWS service runs containers?**
<details><summary>Answer</summary>

Amazon ECS, or Amazon EKS if you need Kubernetes; on Azure it's Container Apps and AKS. Both can run on Fargate, so you don't look after servers, or on EC2. Lambda can also start from a container image, but only for short work.

</details>

**Which AWS service runs serverless code?**
<details><summary>Answer</summary>

AWS Lambda; on Azure it's Azure Functions. It runs your code after an event, such as a new file or a message, and scales to zero. Remember: one normal run may take 30 minutes at most.

</details>

**Where do you store Docker images on AWS?**
<details><summary>Answer</summary>

In Amazon ECR, the private image store of AWS. The pipeline pushes each image there, and ECS or EKS pulls it with an IAM role, so no registry password is needed.

I switch on scanning, so each new image is checked for known weak spots. I give every build its own tag, for example the number of the commit, and I don't let anybody overwrite a tag. Then I always know which code runs, and I can go back to the last good image.

One thing is easy to forget: old images stay until somebody removes them. A lifecycle policy deletes them by a rule. On Azure, the twin is Azure Container Registry.

*Also asked as: "Which AWS service stores Docker images?"*

</details>

**How do you prevent Lambda from being overwhelmed, or from overwhelming the database?**

<details><summary>Answer</summary>

Put SQS in front, so the work waits safely. Set maximum concurrency on the queue trigger, for example 50. Reserved concurrency guarantees and limits copies for one function. Provisioned concurrency keeps copies warm against cold starts. RDS Proxy shares database connections. Failed messages go to a dead-letter queue. Without a limit, one queue can start up to 1,250 copies, and each opens a connection.

</details>

**How do you handle Lambda concurrency?**
<details><summary>Answer</summary>

Concurrency is the number of requests that Lambda works on at the same moment, and all functions in one account and Region share a limit. I give important functions reserved concurrency and put SQS in front of work that can wait.

First I calculate: requests a second times seconds for each request. 100 a second with 2 seconds each need 200 copies. The default limit is 1,000. Reserved concurrency keeps a part for one function and is also its maximum. Provisioned concurrency keeps copies warm against cold starts and costs extra.

The usual weak point is the database, because each copy can open a connection. So I set a maximum on the queue trigger and use RDS Proxy.

*Also asked as: "How would you handle Lambda concurrency?"*

</details>

**How would you design a serverless application?**

<details><summary>Answer</summary>

API Gateway, Lambda, DynamoDB, S3 for files and SQS for slow work. Step Functions coordinates several steps. It scales to zero and suits traffic that changes a lot. Not when the load is high and steady, because then containers are cheaper. Watch three things: the 29 seconds of API Gateway, the shared concurrency limit, and writes that run twice. So each write needs an idempotency key.

</details>

**How would you design for one million users?**

<details><summary>Answer</summary>

One million users isn't a load yet. I ask for requests a second. If 5% are active at once and send one request every 10 seconds, that's 5,000 a second. Then: CloudFront for static content, stateless tasks in three zones, ElastiCache for hot reads, queues for slow work, read replicas. Shard the database only when the primary can't take the writes. When it's still too much, drop less important requests first. That is load shedding.

</details>

**Which Spot rules do you know?**

<details><summary>Answer</summary>

Spot uses spare AWS capacity at a lower price. AWS can take it back with a warning of two minutes. This is true for EC2 and for Fargate Spot. So Spot suits batch jobs and queue workers that can start again. Don't run the only copy of an API on it. A common mix is a normal base and Spot for the extra workers.

</details>

### Files and data

**What happens if thousands of users upload large files at the same time?**

<details><summary>Answer</summary>

If files go through our servers, 1,000 users with 500 MB each push 500 GB through them. So the API checks the user and returns a pre-signed URL. The browser uploads directly to S3, in parts from about 100 MB.

S3 supports at least 3,500 writes and 11,000 reads a second per partitioned prefix (the start of the file name). Older texts say 5,500 reads. It grows gradually, and a 503 answer means "slow down and retry". Then an event starts the processing.

</details>

**Why use Amazon S3?**
<details><summary>Answer</summary>

S3 is a place for files of any kind, without a size to plan and without servers to look after. It keeps copies in at least three zones in the standard class, so losing a file is very unlikely.

I use it for photos, invoices, backups and logs. Every app reaches it over HTTPS, and a role decides who may read or write. Old files can move to a cheaper class by a rule, and versioning brings back a file that somebody replaced by mistake.

The limit: it's no normal disk. A program can't change a few bytes in the middle of a file; it writes the whole object again. On Azure, the twin is Blob Storage.

</details>

**Why S3 instead of an EC2 disk?**
<details><summary>Answer</summary>

Files in S3 don't belong to one server, so every server can read them, and they stay when a server dies. A disk on EC2, called an EBS volume, normally lives in one zone and belongs to one server.

This matters as soon as I have two servers. A user uploads a photo to server 1, and the next request goes to server 2, which doesn't have it. With S3, both see the same photo. I also don't plan a disk size.

The EC2 disk is still right for the operating system, for a database on the server and for programs that change small parts of a file quickly. If many Linux servers need one shared folder, I take EFS.

</details>

**A file arrives in S3, and three things must happen. How?**

<details><summary>Answer</summary>

S3 sends an event to EventBridge or SNS, and each receiver has its own SQS queue. The virus check, the preview and the search index work alone and can fail alone. Events come at least once, so the same file can appear twice. Each worker uses bucket, key and version as its idempotency key. Never write the result into the same bucket and prefix, or the function starts itself again.

</details>

**How do you design an application using S3 events?**
<details><summary>Answer</summary>

The user uploads a file to S3, S3 sends an event to an SQS queue, and Lambda reads the queue and does the work. The result goes to a second bucket, and the status goes to a database.

The queue in the middle protects us. If a thousand files arrive, they wait, and I limit the Lambda copies. A file that fails several times goes to a dead-letter queue. For work over 30 minutes, the queue feeds a Fargate task.

Two rules decide if it's safe. S3 can send the same event twice, so the worker checks first if this file version is already done. And the result never goes back to the same folder, or it runs forever.

</details>

**The database gets too many reads. How do you scale it, and what if one replica fails?**

<details><summary>Answer</summary>

First the slow queries and indexes. Then ElastiCache for repeated reads. Then read replicas, which are a bit behind. So read your own new order from the primary. If one of three replicas fails, Aurora's reader endpoint sends new connections to the others. With plain RDS, your app or a proxy must do that. CloudWatch shows the failure, but it doesn't route queries. Can two replicas carry the load of three? Test it.

</details>

**What if one read replica goes down on AWS?**
<details><summary>Answer</summary>

The primary database keeps working, so writes aren't touched. With Aurora, the reader endpoint sends new connections to the replicas that are left; with plain RDS, my app or a proxy must do that.

Open connections to the lost replica break, so the app must connect again and repeat the read. Then I look at the load: can the other replicas carry it? If not, I send less traffic, for example with a cache, and add a new replica. If no Aurora replica is left, the reader endpoint uses the primary.

The danger is the second failure. The remaining replicas get slow, users retry, and the load grows. So I plan one replica more than I need.

</details>

**Which AWS service provides a relational database, such as SQL Server, PostgreSQL or MySQL?**
<details><summary>Answer</summary>

Amazon RDS runs all three; on Azure it's Azure SQL and Azure Database for PostgreSQL or MySQL. For PostgreSQL and MySQL, I also look at Amazon Aurora, which speaks the same language and fails over faster.

AWS makes the backups, installs updates and can keep a standby in another zone. My team still owns the tables, the indexes and the slow queries.

What decides is the engine. SQL Server means RDS, because Aurora doesn't offer it. For PostgreSQL with many reads, Aurora is my first look, because one reader endpoint covers all replicas. I install a database on EC2 myself only when I need control of the operating system.

*Also asked as: "An application needs SQL Server, PostgreSQL or MySQL. Which AWS service would you choose?"*

</details>

**Which AWS service provides a NoSQL database?**
<details><summary>Answer</summary>

Amazon DynamoDB; on Azure it's Cosmos DB. It finds an item by its key in a few milliseconds, also with very much data. Remember: it has no joins, so list your queries before you design the table.

</details>

**Which AWS service provides caching?**
<details><summary>Answer</summary>

Amazon ElastiCache; on Azure it's Azure Managed Redis. It keeps repeated answers in memory, with Valkey, Redis or Memcached. Remember: CloudFront is the cache near the user for files and pages, and ElastiCache is the cache near the database.

</details>

**Which AWS service provides queues?**
<details><summary>Answer</summary>

Amazon SQS; on Azure it's a Service Bus queue. A message waits until one worker takes it, does the job and deletes it. Remember: a standard queue can deliver a message twice, so the worker must handle repeats.

</details>

**Which AWS service provides pub/sub?**
<details><summary>Answer</summary>

Amazon SNS; on Azure it's a Service Bus topic or Event Grid. One message goes to all subscribers at once. Remember: a normal topic doesn't store messages, so put one SQS queue behind it for each receiver.

</details>

**Which AWS service provides event routing?**
<details><summary>Answer</summary>

Amazon EventBridge; on Azure it's Event Grid. Rules look at the content of each event and send it to the right target. Remember: SNS tells many receivers the same thing, and EventBridge chooses who gets what.

</details>

**When would you use Amazon EventBridge?**
<details><summary>Answer</summary>

I use EventBridge when events must go to different receivers because of their content. It's also my choice when events come from AWS services or from other companies' software, because those connections are ready.

For example, a rule sends only orders above a certain value to the fraud check, and all orders to the reports. The sender knows none of the receivers. A new team adds its own rule, and nobody changes the order service.

I don't use it for everything. One job for one group of workers is SQS. The same message for a few receivers with high speed is SNS. EventBridge can deliver an event more than once, so receivers must handle repeats. On Azure, the twin is Event Grid.

</details>

**Is a Multi-AZ standby the same as a read replica?**

<details><summary>Answer</summary>

No. The standby in an RDS Multi-AZ instance gets every write synchronously and waits for a failure. You can't read from it. A read replica gets changes a bit later and takes read traffic. There is also a Multi-AZ DB cluster with two standbys that you can read. Neither is a backup. A wrong `DELETE` arrives in all copies.

</details>

**Which kinds of sharding do you know?**

<details><summary>Answer</summary>

Range: customers 1 to 1 million on the first database. Simple, but new customers all hit the last one. Hash: calculate the shard from the key. Even load, but adding a shard moves data. Directory: a table says where each customer lives. Flexible, but this table must be fast and always up. By geography: near the users. Details are in [SQL or NoSQL](#why-sql).

</details>

**How do you scale Kafka on AWS?**

<details><summary>Answer</summary>

Amazon MSK runs Kafka for you. More partitions allow more consumers in parallel. In one consumer group, only one consumer reads a partition. So 12 partitions feed at most 12 consumers. More brokers (Kafka servers) spread the load. Be careful: more partitions change where a key goes, so the order of old and new events can mix. Choose MSK for Kafka tools, and Kinesis for less work. See [events](#why-events).

</details>

### Security

**How would you secure an AWS application?**

<details><summary>Answer</summary>

Layer by layer. Who may act: IAM roles with few rights, MFA for people. Who can connect: private subnets and security groups. Bad web requests: WAF and rate limits. Data on disk: encryption with KMS. Data on the way: TLS. Passwords: Secrets Manager. Who did what: CloudTrail. Threats: GuardDuty, and Inspector for weak software. And if all fails: backups in another account.

</details>

**Why use AWS IAM?**
<details><summary>Answer</summary>

IAM decides who may do what on which AWS resource. Without it, every person and every program with access to the account could read or delete everything.

I give rights to roles, not to single people. A developer signs in and takes a role for a short time. A program gets a role too, so there's no access key in the code. Each role gets only the rights that its job needs. That's called least privilege.

One rule to remember: nothing is allowed until a policy allows it, and one deny is stronger than any allow. The common mistake is a role with full rights "for now" that nobody makes smaller. On Azure, this is Entra ID with Azure RBAC.

</details>

**What if someone gets access to your S3 storage?**
<details><summary>Answer</summary>

One mistake shouldn't open everything: the buckets block public access, each role reaches only its own bucket path, and the data is encrypted with a KMS key. Versioning brings back files that somebody changed or deleted.

If it happens, I first stop the access: I take the rights away from the role or key. Then CloudTrail shows who did what and from which address. After that, I restore the files and change every secret that was stored there.

Two things must be ready before. CloudTrail doesn't record reads of single files by default, so I switch on data events for important buckets. And a backup lives in a second account, because a person with full rights can also delete old versions.

*Also asked as: "What if someone gets access to storage with your data?"*

</details>

**How would you encrypt sensitive data on AWS?**
<details><summary>Answer</summary>

Stored data is encrypted with keys from AWS KMS: S3, RDS, EBS disks and the backups. Data on the way uses TLS, from the browser to the load balancer and from the app to the database.

S3 encrypts new files by itself, but with a key that Amazon manages. For sensitive data, I choose my own KMS key, because then I decide who may use it. Very sensitive fields can be encrypted in the app before they're stored.

The limit: encryption doesn't stop a role that may read the data and use the key. So keep the rights on the key small. For RDS, switch it on when you create the database, because later you need a new instance.

</details>

**IAM user or IAM role? And why not access keys?**

<details><summary>Answer</summary>

A user is a permanent identity with long-term credentials. A role is taken for a short time and gives temporary ones. People should sign in through IAM Identity Center and get a role. Programs always use a role. An access key in a config file works until somebody deletes it. If it leaks, the thief can use it just as long. On Azure, the closest thing to a role is a managed identity.

</details>

**How does an EC2 server or a container access S3 securely?**

<details><summary>Answer</summary>

With a role, not with a key. EC2 gets an instance role, and an ECS task gets a task role. The AWS SDK finds the temporary credentials by itself. The policy allows only `s3:GetObject` and `s3:PutObject` on one bucket path. That's least privilege: only the rights that the job needs. A gateway endpoint keeps the traffic away from the internet.

</details>

**Secrets Manager or KMS?**

<details><summary>Answer</summary>

KMS manages keys and encrypts with them. The main key never leaves its protected hardware. Secrets Manager stores a secret, such as a password, and uses a KMS key to encrypt it. So "where is the password?" is Secrets Manager. "Who can read the encrypted data?" is KMS. On Azure, Key Vault does both.

</details>

**Which AWS service keeps secrets?**
<details><summary>Answer</summary>

AWS Secrets Manager; on Azure it's Key Vault. It stores passwords and keys in encrypted form and can change them by a timetable. Remember: Parameter Store is fine for normal settings, but it doesn't rotate a password.

*Also asked as: "Which AWS service provides secrets?"*

</details>

**An attacker sends thousands of requests to our API. What do you do?**

<details><summary>Answer</summary>

Work from outside to inside. Shield covers network floods. A rate-based rule in WAF blocks an address that sends too much, counted over 1, 2, 5 or 10 minutes. API Gateway limits each client. The app checks the login before it does expensive work. A maximum on scaling keeps the bill under control. Many addresses together need bot rules and not only a limit per address.

</details>

### Watching and proving

**CloudWatch, CloudTrail or GuardDuty?**

<details><summary>Answer</summary>

CloudWatch says what is happening: CPU, errors, logs, alarms. CloudTrail says who did what: which role deleted the bucket, when and from which address. GuardDuty reads CloudTrail, network and DNS logs and reports suspicious activity. AWS Health Dashboard tells you if AWS itself has a problem. Security Hub collects the security findings in one place.

</details>

**Someone changed a configuration last night. How do you find out who did it?**

<details><summary>Answer</summary>

Open the CloudTrail event history. It's on by default and keeps 90 days of management events for each Region. Filter by resource or event name. You see the role, the time and the address. For longer, create a trail that writes to S3 in a security account. Reading or deleting single S3 objects are data events. They're off by default, so switch them on before you need them.

</details>

**How do you monitor an application on AWS?**

<details><summary>Answer</summary>

Start with the user: error rate and slow requests on the ALB. Then the parts: CPU, connections and ReplicaLag for the database, and the age of the oldest message for SQS. For Lambda, watch errors, throttles and duration. Memory of an EC2 server needs the CloudWatch agent. Each alarm needs one person and one next step. More in [Monitoring](#why-monitor).

</details>

**Which AWS service monitors AWS resources?**
<details><summary>Answer</summary>

Amazon CloudWatch; on Azure it's Azure Monitor. It collects metrics and logs and sends an alarm when a value passes your limit. Remember: CloudWatch says what is happening, and CloudTrail says who changed something.

</details>

**Which AWS service monitors RDS metrics?**
<details><summary>Answer</summary>

Amazon CloudWatch, with CPU, connections and free storage; on Azure it's Azure Monitor. For slow queries, open CloudWatch Database Insights, which replaced Performance Insights in 2026. Enhanced Monitoring adds the values of the operating system.

</details>

## Say it in an interview

**1. "EC2, ECS or Lambda for our API?"**

> "I'd start with ECS on Fargate. The API runs all day, and we have a peak of 6,000 requests a second for about 20 minutes. With 200 milliseconds per request, normal Lambda would need around 1,200 copies at the same time. The default limit is 1,000 for the account. We could raise it, but steady load is usually cheaper on containers. I don't take EC2, because nobody in the team wants to patch servers. I'd use Lambda next to it for short jobs, like image previews after an upload. If the API were quiet most of the day, I'd choose Lambda for it too. If we needed GPUs, I'd look at EC2."

Put your own example here: a service where you calculated the load before you chose the platform.

**2. "SQS, SNS or EventBridge?"**

> "I ask who needs the message and if it can wait. One job for one worker group is SQS. It keeps messages for up to 14 days, so a slow service doesn't hurt the others. One message for many receivers is SNS, but a normal topic doesn't store it. So I put one SQS queue behind SNS for each receiver. EventBridge is my choice when I route by content, or when events come from AWS services and partners. For an order, I'd use SNS with six queues. If the invoice service stops, only its own queue grows. I'd move to EventBridge when the number of receivers and rules gets hard to manage."

Put your own example here: a place where one slow receiver blocked the others.

**3. "You've worked on Azure. How will you manage on AWS?"**

> "The questions stay the same, and I know them well. How does the user reach us, where does the code run, what happens if a zone fails? I also know the differences that can hurt. On AWS a subnet is in one zone, so I plan subnets for each zone. Queues and topics are two services. Permissions sit in IAM policies on roles, and one deny is stronger than any allow. For the rest, I check the limits page before I promise a number. In my first weeks, I'd build one small service from start to end, with infrastructure as code, and let an AWS colleague review it."

Put your own example here: a technology that you learned quickly in a real project.

## Check your understanding

**1. A nightly job reads 200 GB and needs 3 hours. Lambda, Fargate or EC2?**

<details><summary>Answer</summary>

Fargate. Lambda stops after 30 minutes. Fargate has no time limit, and you pay only while the task runs. EC2 works too, but then you own a server for one job. AWS Batch can start and queue such jobs on Fargate.

</details>

**2. Ten VPCs must reach each other and the data centre. Which connection?**

<details><summary>Answer</summary>

Transit Gateway. Peering would need 45 links, and it isn't transitive, so each VPC would need its own way to the data centre. Connect the VPN or Direct Connect once to the Transit Gateway.

</details>

**3. The product page is slow in Kochi. The team wants more ECS tasks. Is that right?**

<details><summary>Answer</summary>

First measure. If CPU is low, more tasks change nothing. If the photos are slow, it's CloudFront: the hit rate, the size of the photos or missing cache headers. If the first byte is slow, look at the query. More tasks help only if the tasks are busy.

</details>

**4. An order event must reach stock, invoice and message service. One of them is often down. SQS alone?**

<details><summary>Answer</summary>

No. In one SQS queue, each message goes to only one worker. So one service would take messages that the others need. Use SNS with three SQS queues, one for each service. Each queue holds the messages while its service is down.

</details>

**5. A colleague stores the database password in an environment variable of the task definition. What do you say?**

<details><summary>Answer</summary>

Everybody who can read the task definition sees it, and it's hard to change. Put it in Secrets Manager and let the task definition point to it. Or read it in the code with the task role. Then switch on rotation. Even better is IAM login for the database, where it's supported.

</details>

## Key takeaways

- Learn **problem → service → number**. The name alone doesn't survive the first "why?".
- ECS on Fargate is a good default. Lambda is for short event work, EKS for real Kubernetes needs, EC2 for full control.
- **SQS** holds work, **SNS** tells many, **EventBridge** routes by content, **Kinesis** keeps a stream.
- On AWS, a subnet belongs to one zone. So high availability starts with the subnets.
- Programs use **IAM roles**, never access keys.
- CloudWatch: what happens. CloudTrail: who did it. GuardDuty: is it suspicious.

## What next?

- [Staying up](#why-recovery): zones, regions and the 4 recovery styles, also for AWS
- [The way in](#why-network): load balancers, CDN and private networks in depth
- [The duels](#why-cheatsheet): 60 short choices and the big Azure to AWS table
- [Design questions](#why-architecture): the same 8 steps with larger systems

## Sources

- AWS, [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html): 30 minutes, 10,240 MB, 1,000 concurrent runs, 1,000 new copies in 10 seconds
- AWS, [Lambda Managed Instances](https://docs.aws.amazon.com/lambda/latest/dg/lambda-managed-instances.html), [Lambda Web Functions](https://docs.aws.amazon.com/lambda/latest/dg/web-functions.html) and [their start](https://aws.amazon.com/blogs/aws/announcing-aws-lambda-web-functions-for-fast-consistent-web-app-performance-anywhere/): GPU, 90 minutes, many requests per copy, languages, Regions
- AWS, [Lambda with SQS, scaling](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-scaling.html): up to 1,250 copies, maximum concurrency
- AWS, [Fargate or Lambda](https://docs.aws.amazon.com/decision-guides/latest/fargate-or-lambda/fargate-or-lambda.html): sizes, cold start, 500 tasks a minute, how you pay. This page still names 15 minutes for Lambda
- AWS, [Choosing a container service](https://docs.aws.amazon.com/decision-guides/latest/containers-on-aws-how-to-choose/choosing-aws-container-service.html): ECS, EKS, Fargate, Managed Instances
- AWS, [SQS message quotas](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html): 1 MiB, 4 and 14 days
- AWS, [SQS, SNS or EventBridge](https://docs.aws.amazon.com/decision-guides/latest/sns-or-sqs-or-eventbridge/sns-or-sqs-or-eventbridge.html): storage, order, filters
- AWS, [SNS quotas](https://docs.aws.amazon.com/general/latest/gr/sns.html): message size. [Archive of FIFO topics](https://docs.aws.amazon.com/sns/latest/dg/fifo-message-archiving-replay.html)
- AWS, [EventBridge quotas](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-quota.html) and [Custom Event Bus](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-custom-bus.html): the new bus keeps and orders events. [Start in September 2026](https://aws.amazon.com/about-aws/whats-new/2026/09/eventbridge-relaunches-custom-event-buses/): Regions. [Archive of the classic bus](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-archive.html)
- AWS, [Kinesis quotas](https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html): keeping time and record size
- AWS, [API Gateway limits for REST APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-execution-service-limits-table.html) and [account limits](https://docs.aws.amazon.com/apigateway/latest/developerguide/limits.html): 29 seconds, 10 MB, 10,000 requests a second
- AWS, [S3 durability](https://docs.aws.amazon.com/AmazonS3/latest/userguide/DataDurability.html), [S3 performance](https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html), [upload limits](https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html), [events](https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html)
- AWS, [EBS volumes](https://docs.aws.amazon.com/ebs/latest/userguide/ebs-volumes.html): one zone by default
- AWS, [RDS failover](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html), [Multi-AZ standby](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html), [Aurora availability](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.AuroraHighAvailability.html), [Aurora replicas](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Replication.html)
- AWS, [DynamoDB partition limits](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html) and [item size](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Constraints.html)
- AWS, [VPC Peering](https://docs.aws.amazon.com/vpc/latest/peering/vpc-peering-basics.html), [Transit Gateway quotas](https://docs.aws.amazon.com/vpc/latest/tgw/transit-gateway-quotas.html), [VPN quotas](https://docs.aws.amazon.com/vpn/latest/s2svpn/vpn-limits.html), [Direct Connect encryption](https://docs.aws.amazon.com/directconnect/latest/UserGuide/encryption-in-transit.html)
- AWS, [NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html), [regional NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateways-regional.html), [S3 gateway endpoint](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html)
- AWS, [IAM best practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html), [how policies are evaluated](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html), [Secrets Manager quotas](https://docs.aws.amazon.com/secretsmanager/latest/userguide/reference_limits.html), [Parameter Store tiers](https://docs.aws.amazon.com/systems-manager/latest/userguide/parameter-store-advanced-parameters.html)
- AWS, [CloudTrail event history](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/view-cloudtrail-events.html), [GuardDuty](https://docs.aws.amazon.com/guardduty/latest/ug/what-is-guardduty.html), [WAF rate rules](https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based-high-level-settings.html)
- The numbers of Mango Basket are numbers of the story.
