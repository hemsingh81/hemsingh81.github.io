---
title: The duels · 60 choices on one page
track: Why This Service?
date: 2026-12-25
summary: Sixty choices of the form A or B, each with the pick, the number or fact that decides, and the point where the answer turns. Plus 45 Azure and AWS pairs and the numbers worth remembering.
---

"App Service or AKS?" "SQS or SNS?" "Private endpoint or service endpoint?" Interviews are full of such pairs. Here are 60 of them, short enough to say aloud.

This page doesn't replace the chapters. It's for the last days before an interview, and for five minutes on a train.

## Learning objectives

After reading this page, you'll be able to:

- Choose between two similar services and give the fact that decides
- Name the point where you'd change your mind
- Translate 45 services between Azure and AWS
- Remember the few numbers that come up again and again

## In short

Most choices come down to six questions. Who starts the work? Who waits for it? How is the data found? What happens when something fails? Who looks after it? What do you pay for when nobody uses it?

The picks here are for **Mango Basket**, the invented grocery shop of this track. It has 14 developers, 2 platform engineers and no night shift. For another company, the other side of a duel can win. That's why each row has the column "I'd change when".

## How to use this page for training

1. **Cover the right side** with your hand or a sheet of paper. Only the question stays visible.
2. **Say the pick and the reason aloud.** One sentence each. Thinking it isn't enough.
3. Uncover the row. Did you name the *fact*, or only the service?
4. Put a small mark on each row that you missed. Tomorrow, do only the marked rows.
5. Take 10 to 15 rows at a time. Then stop.

Each question is a link to the full answer in its chapter. The five steps of a strong answer are on the [start page](#why-story/h-the-five-steps).

> **Note:** limits, tiers and names are as of December 2026. They change, so check the official page before you design close to a limit.

## Where your code runs: duels 1 to 14

This small tree finds the usual starting point. The duels then test it.

```mermaid
flowchart TB
  A["What starts the work?"] -->|"A message, file or timer"| B["Is one run short?"]
  A -->|"People, all day"| C["How many services?"]
  B -->|"Yes"| F["Azure Functions"]
  B -->|"No, or a special tool"| J["Container Apps job"]
  C -->|"One or two"| S["App Service"]
  C -->|"Many, each scales alone"| K["Need the Kubernetes API,<br/>and have a team for it?"]
  K -->|"No"| P["Container Apps"]
  K -->|"Yes"| X["AKS"]
```

| A or B? | Pick | What decides | I'd change when |
|---|---|---|---|
| **1.** [App Service or a virtual machine?](#why-app-service/h-app-service-or-a-virtual-machine) For the product API | App Service | On a VM, you patch the system and build scaling, slots and certificates yourself | The software needs control of the operating system |
| **2.** [App Service or Functions?](#why-app-service/h-app-service-or-azure-functions) For an API with 300 requests a second all day | App Service | It never sleeps, so scale to zero saves nothing | The API has long quiet times, such as 200 calls a day |
| **3.** [App Service or Container Apps?](#why-app-service/h-app-service-or-container-apps) For one web app | App Service | Plain code and slots. But all apps in a plan normally scale together | Many services need their own scaling, or workers must go to zero |
| **4.** [App Service or AKS?](#why-app-service/h-app-service-or-kubernetes-aks) For one API with 24 instances | App Service | Premium goes to 30 instances, and nobody needs the Kubernetes API | Something exists only for Kubernetes, and a team can run it |
| **5.** [Container Apps or AKS?](#why-container-apps/h-container-apps-or-aks) For many services and two platform engineers | Container Apps | Scaling by queue, canary and private calls are built in, with no cluster to upgrade | You need operators, a DaemonSet or special nodes |
| **6.** [Container Apps or Container Instances?](#why-container-apps/h-container-apps-or-container-instances) For a service that must stay up | Container Apps | Container Instances has no scaling, no load balancer and no certificates | It's one quick container, such as a ten-minute test |
| **7.** [Container Apps or Functions?](#why-container-apps/h-container-apps-or-functions) For a worker that's busy all day | Container Apps | It keeps a cache in memory and works like a service. Functions would bring the trigger code | The work is small and rare |
| **8.** [Functions or Logic Apps?](#why-functions/h-functions-or-logic-apps) For 180,000 invoices a day | Functions | Logic Apps on Consumption counts each action: 10 actions are 1.8 million a day | The flow joins foreign systems and runs rarely. Logic Apps has over 1,400 connectors |
| **9.** [Functions or a Container Apps job?](#why-functions/h-functions-or-a-container-apps-job) For a report of 3 hours with a special tool | A job | It runs any container. A Flex instance has at most 4,096 MB, and a platform update leaves 10 minutes to finish | The report can be cut into small steps |
| **10.** [A WebJob or a separate worker?](#why-app-service/h-a-webjob-or-a-separate-worker) For 180,000 messages in the evening | A separate worker | A WebJob shares CPU with the website and scales only with the plan | It's a small job at night. A WebJob has no extra price |
| **11.** [A container or a virtual machine?](#why-docker/h-a-container-or-a-virtual-machine) For a service released several times a week | A container | It starts a process, not a whole system: usually seconds, not minutes | You need your own kernel or a strong wall between strangers |
| **12.** [Azure Container Registry or Docker Hub?](#why-docker/h-azure-container-registry-docker-hub-or-amazon-ecr) For private images | Azure Container Registry | Managed identity, so no password. Docker Hub allows 100 pulls in 6 hours for each address without login | You publish an open-source tool |
| **13.** [ECS on Fargate or Lambda?](#why-aws/h-ec2-or-ecs-or-lambda) For 6,000 requests a second at 0.2 seconds | ECS on Fargate | 6,000 × 0.2 = 1,200 copies. The default limit of Lambda is 1,000 for an account in a Region | The work is short, starts from an event, or is rare |
| **14.** [ECS or EKS?](#why-aws/h-ecs-or-eks) For two platform engineers | ECS | No cluster version to upgrade. Kubernetes has about three small releases a year | You need operators, or one platform on two clouds |

## Messages and events: duels 15 to 23

Ask first what the message is. The rest follows from that.

```mermaid
flowchart TB
  A["Does the caller need<br/>the answer now?"] -->|"Yes"| D["Direct call"]
  A -->|"No"| B["What is the message?"]
  B -->|"A job that must be done"| S["Service Bus"]
  B -->|"News: something happened"| G["Event Grid"]
  B -->|"A stream of events"| H["Event Hubs"]
```

| A or B? | Pick | What decides | I'd change when |
|---|---|---|---|
| **15.** [Service Bus or a direct call?](#why-messaging/h-service-bus-or-a-direct-call) For five of the six jobs after an order | Service Bus | Six services in a row at 99.9% each give about 99.4%. A queue lets the line grow in place of an error | The user needs the result on the same screen |
| **16.** [Service Bus or a table in SQL?](#why-messaging/h-service-bus-or-a-table-in-sql-server) For the order peak and several receivers | Service Bus | With a table, every worker asks the database again and again. Locks and retries are your code | One program, one database, some thousand jobs a day |
| **17.** [Service Bus or Storage queues?](#why-messaging/h-service-bus-or-storage-queues) For orders | Service Bus | Storage queues have 64 KB for a message, no topics, no sessions and no automatic dead-letter queue | Millions of simple jobs, or more than 80 GB waiting |
| **18.** [Service Bus or RabbitMQ?](#why-messaging/h-service-bus-or-rabbitmq) On Azure with a small team | Service Bus | A safe RabbitMQ queue has copies on several servers, and you patch them | It must also run in a store without internet, or on another cloud |
| **19.** [Event Grid or Service Bus?](#why-events/h-event-grid-or-service-bus) For orders | Service Bus | Event Grid pushes at its own speed and gives up after 24 hours at most. A pushed event has no lock and no sessions | The event is small news and a repeat does no harm |
| **20.** [Event Hubs or Service Bus?](#why-events/h-event-hubs-or-service-bus) For 1,800 rider positions a second | Event Hubs | One unit takes in 1,000 events a second, and all readers share the stored stream | Each message has its own result: done, failed, again |
| **21.** [Event Hubs or Event Grid?](#why-events/h-event-hubs-or-event-grid) For the same positions | Event Hubs | It keeps events up to 7 days on Standard, 90 on Premium. Event Grid forgets them after delivery | There are only a few events a minute |
| **22.** [Event Hubs or your own Kafka?](#why-events/h-event-hubs-or-your-own-kafka) With two platform engineers | Event Hubs | Kafka clients from version 1.0 can connect, and you run no servers | You need Kafka Streams in full, or the same system in three clouds |
| **23.** [SQS or SNS?](#why-aws/h-sqs-or-sns-or-eventbridge-or-kinesis) For "order placed" and six receivers | Both: SNS, then one SQS queue for each receiver | SNS tells many, and a normal topic keeps nothing. SQS keeps a message for 4 days, up to 14 | There's only one receiver. Then SQS alone |

## Data: duels 24 to 36

Two questions sort this group. Do you know the key, or do people ask new questions? And is this the original, or only a copy?

| A or B? | Pick | What decides | I'd change when |
|---|---|---|---|
| **24.** [Blob Storage or the database?](#why-storage/h-blob-storage-or-the-database) For 180,000 PDFs a day | Blob Storage | 36 GB a day would go through the log and backups of SQL. One SQL value ends at 2 GB | The files are few and small, and must change together with their row |
| **25.** [Blob Storage or Azure Files?](#why-storage/h-blob-storage-or-azure-files) For invoices in the browser | Blob Storage | A blob has a URL, and a signed link opens exactly one | An old program needs a drive letter or a folder path |
| **26.** [Blob Storage or a managed disk?](#why-storage/h-blob-storage-or-a-managed-disk) For photos | Blob Storage | A disk normally belongs to one VM, and you pay for its full size also when it's empty | You install a database engine yourself |
| **27.** [Cosmos DB or Azure SQL?](#why-cosmos/h-cosmos-db-or-azure-sql) For carts | Cosmos DB | Always read by customer, and the peak is 20 times the normal hour. The carts leave the orders in peace | The team is new to it and time is short. Azure SQL can carry 2,800 small requests a second too |
| **28.** [Cosmos DB or PostgreSQL?](#why-cosmos/h-cosmos-db-or-postgresql) For flexible fields **and** joins | PostgreSQL | `jsonb` has indexes, so flexible fields alone are no reason for Cosmos DB | Reads go by one key, with sharp peaks or several write regions |
| **29.** [SQL or NoSQL?](#why-sql/h-sql-or-nosql) For orders | SQL | One order changes stock, payment and invoice together. In Cosmos DB, a normal transaction ends at one partition key value. Wider ones are a preview | One server can't take the writes after all other steps |
| **30.** [Azure SQL Database or Managed Instance?](#why-sql/h-azure-sql-database-or-managed-instance) For an old system with 14 Agent jobs and a linked server | Managed Instance | Azure SQL Database has no SQL Agent and no linked servers | It's a new app, or only a few jobs must be rewritten |
| **31.** [Azure SQL or SQL Server on a VM?](#why-sql/h-a-managed-service-or-sql-server-on-a-vm) For a small platform team | Azure SQL | On a VM, you patch two systems and build the availability group | A vendor needs a certain version, or software on the same machine |
| **32.** [Azure SQL or PostgreSQL?](#why-sql/h-azure-sql-or-postgresql) For a team that knows T-SQL | Azure SQL | Skills decide. Azure SQL grows to 128 TB with Hyperscale | The company wants two clouds, or an extension such as PostGIS |
| **33.** [Read replica or sharding?](#why-sql/h-read-replica-or-sharding) For many reads | Read replica | A replica is a full copy for reads. Every copy must repeat every write, so it doesn't help writes | Writes are the limit, and a bigger server isn't enough |
| **34.** [Redis or a better query?](#why-redis/h-redis-or-a-better-query) For a slow page | The query first | A bad query stays slow at each miss, and at a restart all misses come together | The query is good, and the same answer is read thousands of times |
| **35.** [Redis or the memory of the server?](#why-redis/h-redis-or-the-memory-of-the-server) For prices on 12 servers | Both, in two levels | 12 servers have 12 copies, and each gets old at another moment | One or two servers, and data may be a minute old |
| **36.** [Redis or Cosmos DB?](#why-redis/h-redis-or-cosmos-db) For carts | Cosmos DB | It saves a write with several copies before it says yes. Redis copies later, so it can lose the last seconds | The carts are small and live for one hour only |

## The way in and the network: duels 37 to 45

Ask of each box: does it read the web request, and does it work in one region or worldwide?

| A or B? | Pick | What decides | I'd change when |
|---|---|---|---|
| **37.** [Front Door or Application Gateway?](#why-network/h-front-door-or-application-gateway) For a public web shop | Front Door | It works worldwide, has a cache, and stays up when a region fails. A gateway in that region fails with it | The app is only for staff in a private network |
| **38.** [Front Door or Traffic Manager?](#why-network/h-front-door-or-traffic-manager) For a website in two regions | Front Door | Traffic Manager only answers DNS. A switch can take about 3 minutes with default checks and a TTL of 60 seconds | The traffic isn't HTTP |
| **39.** [Load Balancer or Application Gateway?](#why-network/h-load-balancer-or-application-gateway) For `/pay` and `/photos` | Application Gateway | Layer 7 reads the path. Load Balancer is layer 4 and sees only address and port | It's another protocol, or TLS must end only on the server |
| **40.** [NSG, Azure Firewall or WAF?](#why-network/h-nsg-azure-firewall-or-waf) For a shop with few ways out | NSG and WAF | NSG checks ports, WAF reads web requests, Firewall checks names on the way out | An auditor wants a list of all websites that your servers may call |
| **41.** [Private endpoint or service endpoint?](#why-network/h-private-endpoint-or-service-endpoint) For the database | Private endpoint | It has an address in your subnet and works over VPN. A service endpoint keeps the public address | Unimportant data from one subnet, no access from outside Azure |
| **42.** [VPN or ExpressRoute?](#why-network/h-peering-vpn-or-expressroute) For a few megabytes each night | VPN | A VPN can be ready in hours, and it's encrypted. ExpressRoute needs a provider to build the line, and isn't encrypted by itself | Large amounts each day, or a stable response time matters |
| **43.** [API Management or Application Gateway?](#why-apim/h-api-management-or-application-gateway) For three partners | API Management | It knows callers, products and versions. The gateway's firewall counts by address | One web app, one team, no outside callers |
| **44.** [API Management or YARP?](#why-apim/h-api-management-or-our-own-gateway-with-yarp) For partners | API Management | Keys, limits and a portal are ready. With YARP, you build and patch them | You need special logic in C#, such as a BFF for one website |
| **45.** [VPC peering or Transit Gateway?](#why-aws/h-vpc-peering-or-transit-gateway) For ten networks | Transit Gateway | Peering isn't transitive. 10 networks need 45 links: 10 × 9 ÷ 2 | There are only two or three networks |

## Identity and secrets: duels 46 to 52

One idea stands behind all seven: a secret that doesn't exist can't be stolen.

| A or B? | Pick | What decides | I'd change when |
|---|---|---|---|
| **46.** [Managed identity or a client secret?](#why-identity/h-managed-identity-or-service-principal-with-a-secret) For an API that opens Key Vault | Managed identity | Azure looks after the credential. Nobody can copy it or forget its end date | The program runs outside Azure. Then a federated credential |
| **47.** [System-assigned or user-assigned?](#why-identity/h-system-assigned-or-user-assigned) For services with many deployments | User-assigned | Its rights exist before the first deployment, and slots can share it | Rights must disappear together with the resource |
| **48.** [Tokens in the browser or a BFF?](#why-identity/h-token-in-the-browser-or-a-bff-with-a-cookie) For the shop website | BFF with a cookie | JavaScript can read localStorage, but not an HttpOnly cookie | It's a small internal tool without sensitive data |
| **49.** [Key Vault or app settings?](#why-identity/h-key-vault-or-app-settings) For a partner's API key | Key Vault | It has versions, its own rights and, if you switch it on, a log of each read. Limit: 4,000 reads in 10 seconds for each vault | The value isn't secret, such as a page size |
| **50.** [RBAC or ABAC?](#why-identity/h-rbac-or-abac) For "refund only in your own city" | RBAC, plus one attribute | 11 cities × 4 kinds of manager are 44 roles. With an attribute, it's 4 roles and one rule | The right comes from a relation, such as a shared basket |
| **51.** [Entra or our own login?](#why-identity/h-entra-okta-or-our-own-login) For customers | Entra External ID | Your own login means password storage, reset, MFA and lockout. B2C is closed to new customers since May 2025 | The company already runs Okta for everything |
| **52.** [Secrets Manager or Parameter Store?](#why-aws/h-secrets-manager-or-parameter-store) For a database password on AWS | Secrets Manager | It can change the password by itself. Parameter Store doesn't rotate | It's a plain setting up to 4 KB. The standard tier has no extra charge |

## Running it: duels 53 to 56

These four come when the interviewer asks: "And what happens after the release?"

| A or B? | Pick | What decides | I'd change when |
|---|---|---|---|
| **53.** [Application Insights or Log Analytics?](#why-monitor/h-application-insights-or-log-analytics) For a slow checkout | Application Insights first | It has ready views for slow requests and failures. Log Analytics is for questions over all systems | The question crosses borders, such as firewall and app together |
| **54.** [Slot swap or canary?](#why-monitor/h-slots-rolling-blue-green-or-canary) For a risky release | Canary: 10% first | With a swap, all users see a mistake at once | There are only 20 requests an hour. Then 10% proves nothing |
| **55.** [More zones or a second region?](#why-recovery/h-more-zones-or-a-second-region) For every important system | Zones first | Zones are close, so no data is lost, and it's mostly a setting. A region copy is always a bit late | One hour down costs more than a second region for a year |
| **56.** [Backup or replica?](#why-recovery/h-backup-or-replica) For payments | Both | A replica copies the wrong delete too. Only a backup goes back in time | The data can be built again, such as a search index |

## AI: duels 57 to 60

First check if AI search is needed at all. "Where is my order?" is an API call, and a sales total is an SQL query.

| A or B? | Pick | What decides | I'd change when |
|---|---|---|---|
| **57.** [RAG or fine-tuning?](#why-ai/h-rag-or-fine-tuning) For 100,000 contracts | RAG | 500 contracts change each week, sellers have different rights, and answers need a source | The facts are right, but the form is always wrong |
| **58.** [AI Search or a vector database?](#why-ai/h-ai-search-or-a-vector-database) For the seller assistant | AI Search | Words, meaning and a reranker in one call. People type numbers such as MB-20417 | The data is in PostgreSQL already, with a few hundred thousand chunks. Then pgvector |
| **59.** [Vector or hybrid search?](#why-ai/h-keyword-vector-or-hybrid) For contracts | Hybrid, then rerank | Vectors often miss codes and names. Keywords miss other words for the same thing | People search only codes. Then keywords alone |
| **60.** [Standard or PTU?](#why-ai/h-standard-or-provisioned-throughput-ptu) For a peak on Sunday evening | Standard | PTU costs per hour, also at 4 in the morning | The load is high and steady for most hours |

> **Mini-challenge:** take duel 27 and argue for the *other* side. You must defend Azure SQL for the carts, in four sentences.

<details><summary>Answer</summary>

"The peak is 2,800 small requests a second, and Azure SQL can do that. The team knows SQL, and the sale is in five weeks. I'd take a *separate* database, so the carts can't take CPU from the orders. I'd look at Cosmos DB again when the peak grows or a second write region is needed."

If you can defend both sides, you understand the choice. Try the same with duels 5, 22 and 37.

</details>

## Azure and AWS, 45 pairs

A pair means "the same job", not "the same service". The third column is the part that interviewers ask about.

### Code and containers

| Azure | AWS | The difference to know |
|---|---|---|
| Virtual Machines | EC2 | Spot warning: up to 30 seconds on Azure, two minutes on AWS |
| Virtual Machine Scale Sets | EC2 Auto Scaling group | Same idea |
| App Service | Elastic Beanstalk, or ECS Express Mode for containers | With Beanstalk, the servers are in your account. App Runner is closed to new customers |
| Functions | Lambda | Lambda stops after 30 minutes. One copy normally serves one call at a time |
| Durable Functions | Step Functions, Lambda durable functions | Steps with a memory |
| Container Apps | ECS with Fargate | On ECS, you normally add the load balancer and scaling yourself. ECS Express Mode does it for you |
| Azure Kubernetes Service (AKS) | EKS | On EKS, each pod normally takes a real address of your network |
| Azure Container Registry | ECR | In ECR, each image name needs its own repository before the first push, or a template |

### APIs, messages and events

| Azure | AWS | The difference to know |
|---|---|---|
| API Management | API Gateway | You size units on Azure. On AWS you pay per call and share an account limit |
| Service Bus queue | SQS | On SQS, you connect the dead-letter queue yourself |
| Service Bus sessions | SQS FIFO with a message group | SQS removes duplicates in a fixed window of 5 minutes |
| Service Bus topic | SNS with SQS queues behind it | A normal SNS topic doesn't store messages |
| Event Grid | EventBridge | EventBridge can keep events and replay them. The new Custom Event Bus stores them, the classic one needs an archive |
| Event Hubs | Kinesis Data Streams | Partitions are called shards. Events can stay 365 days |
| Event Hubs with Kafka endpoint | Amazon MSK | MSK runs the real Kafka software |
| Event Hubs Capture | Data Firehose | A service of its own on AWS |

### Files and databases

| Azure | AWS | The difference to know |
|---|---|---|
| Blob Storage | S3 | S3 Standard keeps data in at least three zones without a setting. On Azure, you choose ZRS |
| Archive tier | S3 Glacier classes | One Glacier class answers in milliseconds |
| Azure Files | EFS, or FSx for Windows | EFS speaks only NFS |
| Managed Disks | EBS | A normal EBS volume lives in one zone |
| Azure SQL Database | RDS for SQL Server | The standby of RDS Multi-AZ doesn't answer reads |
| Azure SQL Hyperscale | Aurora | Aurora speaks MySQL and PostgreSQL, not SQL Server |
| Azure Database for PostgreSQL | RDS for PostgreSQL | Up to 5 read replicas for each source on Azure, 15 on AWS |
| Cosmos DB | DynamoDB | An item has at most 2 MB on Azure, 400 KB on AWS. DynamoDB transactions can cover several keys |
| Azure Managed Redis | ElastiCache | AWS offers Valkey, Redis OSS and Memcached |

### Network

| Azure | AWS | The difference to know |
|---|---|---|
| Virtual Network | VPC | An Azure subnet covers all zones. An AWS subnet lives in one |
| Azure DNS and Traffic Manager | Route 53 | One service does both jobs on AWS |
| Front Door | CloudFront with AWS WAF | For the choice of region, you add Route 53 |
| Application Gateway | Application Load Balancer | ALB can also call a Lambda function |
| Load Balancer | Network Load Balancer | NLB gives a fixed address for each zone |
| Network security group | Security group | An AWS security group has only allow rules |
| Private endpoint | Interface endpoint (PrivateLink) | S3 and DynamoDB also have a gateway endpoint without extra charge |
| Virtual WAN, or a hub that you build | Transit Gateway | One centre for many networks |
| ExpressRoute | Direct Connect | Neither one encrypts by default |

### Identity and secrets

| Azure | AWS | The difference to know |
|---|---|---|
| Managed identity | IAM role | An AWS role has a trust policy: who may take it on |
| Azure RBAC | IAM policies | IAM policies are JSON, and they can also forbid |
| Entra External ID | Cognito user pool | A Cognito identity pool also gives AWS credentials |
| Key Vault secrets | Secrets Manager | Rotation is built in on AWS |
| App Configuration | Parameter Store | 4 KB for a value in the standard tier |
| Key Vault keys | KMS | KMS holds only keys, no passwords |

### Watching and AI

| Azure | AWS | The difference to know |
|---|---|---|
| Azure Monitor with Application Insights | CloudWatch with Application Signals and X-Ray | CloudWatch keeps logs forever until you set a limit |
| Activity log | CloudTrail | Who changed what |
| Defender for Cloud | GuardDuty | GuardDuty finds suspicious behaviour. It doesn't block it |
| Microsoft Foundry | Amazon Bedrock | Many models behind one service. The catalogues differ by region |
| Foundry IQ (Azure AI Search) | Bedrock Knowledge Bases | AWS can manage the vector store, or you bring your own. On Azure, the search service is the store |

## Numbers worth remembering

Don't learn all of them. Take the ones that belong to your own project, and learn what each one *decides*. The last column leads to the official page.

### Code

| Number | What it is | Source |
|---|---|---|
| 3, 10, 30 | Most instances of an App Service plan: Basic, Standard, Premium v2 to v4 | [Azure limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits) |
| 230 seconds | An HTTP function must answer in this time. For longer work: 202 and a queue | [Functions hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale) |
| 100 and 1,000 | Default and highest instance limit on Flex Consumption | [Functions scaling](https://learn.microsoft.com/en-us/azure/azure-functions/event-driven-scaling) |
| 16 | Service Bus messages at once on one function instance, by default. With 2 CPU cores, it's 32 | [Service Bus trigger](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-service-bus) |
| 10 and 1,000 | Default and highest number of copies in Container Apps | [Container Apps scaling](https://learn.microsoft.com/en-us/azure/container-apps/scale-app) |
| 3 | Minor Kubernetes versions that AKS supports at a time | [AKS versions](https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions) |
| 30 minutes, 1,000 | Longest Lambda run, and default runs at once for an account in a Region. Old texts say 15 minutes | [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html) |

### Messages

| Number | What it is | Source |
|---|---|---|
| 256 KB, 100 MB | Largest Service Bus message: Standard, Premium | [Service Bus quotas](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-quotas) |
| 10 | Deliveries until a message goes to the dead-letter queue, by default | [Dead-letter queues](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues) |
| 1 and 5 minutes | Default and longest lock in Service Bus. You can renew it | [Locks](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-transfers-locks-settlement) |
| 24 hours, 30 tries | When Event Grid stops trying | [Event Grid retry](https://learn.microsoft.com/en-us/azure/event-grid/delivery-and-retry) |
| 1 MB or 1,000 events | What one Event Hubs throughput unit takes in each second | [Event Hubs scalability](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability) |
| 1 MiB, 14 days | Largest SQS message, and the longest time it's kept | [SQS quotas](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html) |

### Data

| Number | What it is | Source |
|---|---|---|
| 1 RU | Reading 1 KB by key in Cosmos DB | [Request units](https://learn.microsoft.com/en-us/azure/cosmos-db/request-units) |
| 20 GB, 10,000 RU/s | The most for one partition key value | [Cosmos DB limits](https://learn.microsoft.com/en-us/azure/cosmos-db/concepts-limits) |
| 4 TB, 128 TB | Largest Azure SQL database: General Purpose, Hyperscale | [Hyperscale](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale?view=azuresql) |
| 7 and 35 days | Default and longest point-in-time backup of Azure SQL | [Automated backups](https://learn.microsoft.com/en-us/azure/azure-sql/database/automated-backups-overview) |
| 30, 90, 180 days | Minimum stay in Cool, Cold and Archive | [Access tiers](https://learn.microsoft.com/en-us/azure/storage/blobs/access-tiers-overview) |
| 15 hours | A blob can need this long to come back from Archive | [Archive](https://learn.microsoft.com/en-us/azure/storage/blobs/archive-rehydrate-overview) |
| 75% | Memory use of Redis at which you think about a bigger size | [Redis memory](https://learn.microsoft.com/en-us/azure/redis/best-practices-memory-management) |

### Network, identity and running

| Number | What it is | Source |
|---|---|---|
| 5 | Addresses that Azure keeps in each subnet. A /24 has 251 for you | [Virtual network FAQ](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-faq) |
| 60 to 90 minutes | Normal life of an Entra access token | [Token lifetimes](https://learn.microsoft.com/en-us/entra/identity-platform/configurable-token-lifetimes) |
| 4,000 in 10 seconds | Reads of secrets from one Key Vault | [Key Vault limits](https://learn.microsoft.com/en-us/azure/key-vault/general/service-limits) |
| 429 and 403 | Answers of API Management: too fast, quota used up | [rate-limit](https://learn.microsoft.com/en-us/azure/api-management/rate-limit-policy), [quota](https://learn.microsoft.com/en-us/azure/api-management/quota-policy) |
| Under 30 seconds | Typical zone failover of Azure SQL, without data loss | [Azure SQL continuity](https://learn.microsoft.com/en-us/azure/azure-sql/database/business-continuity-high-availability-disaster-recover-hadr-overview) |
| 43 minutes | What 99.9% allows in a month of 30 days: 43,200 × 0.001 | Your own sum |
| 86,400 | Seconds in a day. 180,000 orders a day are about 2 a second | Your own sum |

> **Mini-challenge:** pick five numbers from these tables. For each one, say the sentence: "If we need more than this, I'd ...". Which one has no good ending?

<details><summary>Answer</summary>

Two examples. "If we need more than 30 instances in App Service, I'd split the app over two plans, or look at Container Apps." "If one partition key value needs more than 10,000 RU a second, more money doesn't help. I'd choose a better key."

A number without an ending is only a fact. With the ending, it's a design decision. If one of your five had no ending, open its chapter.

</details>

## Key takeaways

- Say the **fact that decides**, not only the name of the service.
- Each pick has a turning point. If you can't name it, you've learned a rule, not a reason.
- **Skills and people are facts too.** Two platform engineers decide several of these duels.
- AWS and Azure have the same jobs with other borders. Learn the difference, not only the pair.
- Few numbers are enough, if you know what each one decides.

## What next?

- Missed more than five rows in one group? Read "Why this one, and not that one" in that chapter.
- Practise with pictures in the [screen album](#why-screens).
- Say a hundred [short questions](#why-short) aloud, each in 30 seconds.
- Train the short [follow-up questions](#why-half), such as "Why this design?"
- Use the duels in whole designs: [design questions](#why-architecture) and [27 situations](#why-scenarios).
- For Azure choices outside this track, see the [service chooser](#azs-chooser).

## Sources

All limits were compared with the chapters of this track in December 2026. The tables above link the page for each number. These pages support the duels and pairs:

- Microsoft Learn, [Container Apps compared with other options](https://learn.microsoft.com/en-us/azure/container-apps/compare-options) and [Container Instances questions](https://learn.microsoft.com/en-us/azure/container-instances/container-instances-faq): duels 3 to 7
- Microsoft Learn, [Logic Apps billing](https://learn.microsoft.com/en-us/azure/logic-apps/logic-apps-pricing) and [Flex Consumption plan](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan): duels 8 and 9
- Docker, [Docker Hub pull limits](https://docs.docker.com/docker-hub/usage/pulls/): duel 12
- Microsoft Learn, [Compare messaging services](https://learn.microsoft.com/en-us/azure/service-bus-messaging/compare-messaging-services) and [Storage queues and Service Bus queues compared](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-azure-and-service-bus-queues-compared-contrasted): duels 17 to 21
- Microsoft Learn, [Event Hubs quotas](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas) and [Event Hubs and Kafka](https://learn.microsoft.com/en-us/azure/event-hubs/azure-event-hubs-apache-kafka-overview): duels 21 and 22
- Microsoft Learn, [Azure SQL features compared](https://learn.microsoft.com/en-us/azure/azure-sql/database/features-comparison?view=azuresql) and [transactional batch in Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/transactional-batch): duels 29 to 31
- Microsoft Learn, [Load balancing options](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/load-balancing-overview), [Traffic Manager monitoring](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-monitoring) and [private endpoints](https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-overview): duels 37 to 41
- Microsoft Learn, [ExpressRoute encryption](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-about-encryption) and [API Management tiers](https://learn.microsoft.com/en-us/azure/api-management/api-management-features): duels 42 and 43
- Microsoft Learn, [Managed identity best practices](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/managed-identity-best-practice-recommendations): duels 46 and 47
- Microsoft Learn, [Hybrid search](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking) and [provisioned throughput](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/provisioned-throughput): duels 58 to 60
- AWS, [SQS, SNS or EventBridge](https://docs.aws.amazon.com/decision-guides/latest/sns-or-sqs-or-eventbridge/sns-or-sqs-or-eventbridge.html), [Fargate or Lambda](https://docs.aws.amazon.com/decision-guides/latest/fargate-or-lambda/fargate-or-lambda.html) and [VPC peering](https://docs.aws.amazon.com/vpc/latest/peering/vpc-peering-basics.html): duels 13, 14, 23 and 45
- Microsoft Learn, [AWS to Azure services comparison](https://learn.microsoft.com/en-us/azure/architecture/aws-professional/): the pairs
- Mango Basket and its numbers are invented.
